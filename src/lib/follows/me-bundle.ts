import 'server-only'
// src/lib/follows/me-bundle.ts
//
// Single-key Stale-While-Revalidate (SWR) snapshot builder for My x9Lab (/me, /me/fantasy, /me/compare).
// Instead of executing 35-50 separate queries across Cloud SQL, remote VM Postgres, and MLB Stats API
// on every page load, this collapses the entire subscriber analytics payload into ONE gzipped cache row
// (`me:bundle:v5:{sub.id}:{sig}`) in memory + Cloud SQL `savant_cache_gcp` (5 min fresh, 24h stale).
//
// Result:
//   - Warm loads & navigation between /me <-> /me/fantasy <-> /me/compare: ~1-30ms
//   - Stale loads (>5m, <24h): instant return + silent background refresh
//   - First-ever cold miss: bounded by fast per-branch timeouts so the app never stalls

import type { AuthSubscriber } from '@/lib/auth'
import { getPlayerFollows, type PlayerFollow } from '@/lib/follows'
import { getFollowedPlayers, getFollowedTeams, type FollowedPlayer, type FollowedTeam } from '@/lib/follows/me-data'
import { getFollowFeed, type FeedRow } from '@/lib/follows/feed'
import { getLastGameShape, type LastGameShape } from '@/lib/follows/last-game-shape'
import { getFollowedPitcherStudios, type PitcherStudioBundle } from '@/lib/follows/me-pitcher-studio'
import { getPercentileBlocks } from '@/lib/follows/percentiles'
import { getTrendData, type TrendData } from '@/lib/follows/trend-data'
import { buildCockpit, type Cockpit } from '@/lib/gm/cockpit'
import { getLeagueRows } from '@/lib/dashboard/data'
import { buildGeoClusters, type GeoClubCluster } from '@/lib/me-geo'
import { getRegressionWatch, type RegressionWatchData } from '@/lib/regression-watch'
import { getSeasonState } from '@/lib/mlb-home-dashboard'
import { listRules, rulesDigest, type RulesDigest, type WatchRule } from '@/lib/watch-rules'
import { getJumpBack, RECENT_KINDS } from '@/lib/mlb-hub/recent'
import type { JumpBackItem, JumpBackKind } from '@/lib/mlb-hub/types'
import { SIGNAL_BY_ID, type WatchSignal } from '@/lib/watch-catalog'
import { PITCH_NAMES } from '@/lib/pitch-shape/model'
import { createAdminClient } from '@/lib/supabase'
import { withStaleWhileRevalidate } from '@/lib/savant-cache'
import { labPath, playerPath } from '@/lib/player-slug'
import { MLB_TEAMS } from '@/lib/teams'
import { logOnce } from '@/lib/log'
import type { MeWatchAlert } from '@/components/me/v2/DashboardV2'
import type { Suggestion } from '@/components/me/EmptyState'

export type MeBundle = {
  inSeason: boolean
  statsSeason: number
  follows: PlayerFollow[]
  teams: FollowedTeam[]
  players: FollowedPlayer[]
  feed: FeedRow[]
  watchAlerts: MeWatchAlert[]
  rules: RulesDigest | null
  jumpBack: JumpBackItem[]
  playerTrends: TrendData[]
  shapes: LastGameShape[]
  pitcherStudios: PitcherStudioBundle[]
  lockedRows: Record<number, number>
  cockpit: Cockpit
  geoClusters: GeoClubCluster[]
  regressionWatch: RegressionWatchData | null
  suggestions: Suggestion[]
  empty: boolean
}

const FREE_RECENT: readonly JumpBackKind[] = RECENT_KINDS.filter(k => k !== 'saved_view' && k !== 'farm_board')
const sgn = (n: number, d = 1) => `${n >= 0 ? '+' : '−'}${Math.abs(n).toFixed(d)}`
const todayIso = () => new Date().toISOString().slice(0, 10)

/** Soft deadline wrapper so a slow cold external/VM call never blocks the whole page. */
function withTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  let timer: ReturnType<typeof setTimeout>
  return Promise.race([
    promise.catch(() => fallback),
    new Promise<T>(resolve => {
      timer = setTimeout(() => resolve(fallback), ms)
    }),
  ]).finally(() => clearTimeout(timer!))
}

async function loadWatchAlerts(subscriberId: string, isPro: boolean, nameById: Map<number, string>): Promise<MeWatchAlert[]> {
  const since = new Date(Date.now() - 14 * 86_400_000).toISOString().slice(0, 10)
  const { data, error } = await createAdminClient()
    .from('watch_alerts')
    .select('id, player_id, computed_date, pitch_type, signal, baseline_value, recent_value, delta, n_recent, n_baseline, detail')
    .eq('subscriber_id', subscriberId)
    .eq('state', 'fired')
    .gte('computed_date', since)
    .order('computed_date', { ascending: false })
    .limit(15)
  if (error) {
    logOnce('me:watch-alerts', 'watch_alerts not readable', error.message)
    return []
  }
  type Row = {
    id: string
    player_id: number
    computed_date: string
    pitch_type: string | null
    signal: string
    baseline_value: number | string | null
    recent_value: number | string | null
    delta: number | string | null
    n_recent: number
    n_baseline: number
    detail: string | null
  }
  const out: MeWatchAlert[] = []
  for (const r of (data ?? []) as unknown as Row[]) {
    const def = SIGNAL_BY_ID[r.signal as WatchSignal]
    if (def?.pro && !isPro) continue
    const name = nameById.get(r.player_id) ?? 'Followed player'
    const pitch = r.pitch_type ? `${PITCH_NAMES[r.pitch_type] ?? r.pitch_type} ` : ''
    const title =
      r.signal === 'roster_move' && r.detail
        ? `${name}: ${r.detail}`
        : r.signal === 'speed_drop' && r.recent_value != null && r.baseline_value != null
          ? `${name}: fastball ${Number(r.recent_value)} mph vs ${Number(r.baseline_value)} season (${sgn(Number(r.delta))} mph)`
          : `${name}: ${pitch}${(def?.label ?? r.signal).toLowerCase()}`
    const detail =
      r.signal === 'roster_move'
        ? 'Watch rule · MLB transactions'
        : `Watch rule · ${r.n_recent} thrown (${r.n_baseline} baseline)`
    const href =
      r.signal === 'roster_move'
        ? playerPath(r.player_id, name)
        : `${labPath('pitching', r.player_id, name)}/shape`
    out.push({
      id: `alert-${r.id}`,
      playerId: r.player_id,
      signal: r.signal,
      pitchType: r.pitch_type || null,
      baseline: r.baseline_value == null ? null : Number(r.baseline_value),
      recent: r.recent_value == null ? null : Number(r.recent_value),
      nRecent: r.n_recent == null ? null : Number(r.n_recent),
      who: name,
      tone: r.signal === 'speed_drop' ? 'warn' : 'good',
      title,
      detail,
      date: r.computed_date,
      href,
    })
  }
  return out
}

function hashSig(input: string): string {
  let h = 2166136261
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return (h >>> 0).toString(36)
}

const FASTBALL_CODES = new Set(['FF', 'SI', 'FC', 'FA'])

/**
 * Evaluate active Cloud SQL watch rules (speed_drop, new_pitch, shape_drift) directly against
 * the latest-outing shape rows so saved alerts surface live on My x9Lab for every user.
 */
function evaluateLiveRuleAlerts(rules: WatchRule[], shapes: LastGameShape[]): MeWatchAlert[] {
  const out: MeWatchAlert[] = []
  const seen = new Set<string>()
  const shapeByPitcher = new Map(shapes.map(s => [s.pitcherId, s]))

  for (const r of rules) {
    if (!r.active) continue
    const targets: LastGameShape[] =
      r.scope === 'player' && r.playerId != null
        ? shapeByPitcher.has(r.playerId)
          ? [shapeByPitcher.get(r.playerId)!]
          : []
        : r.scope === 'any_follow'
          ? shapes
          : []

    for (const st of targets) {
      if (r.signal === 'speed_drop') {
        const thresh = r.param ?? 1.5
        const fb = st.rows.find(x => FASTBALL_CODES.has(x.pitchType) && x.nGame >= 8 && x.velo.delta != null)
        if (!fb || fb.velo.delta == null) continue
        const dropped = -fb.velo.delta
        const key = `live-${r.id}-${st.pitcherId}-${fb.pitchType}`
        if (seen.has(key)) continue
        seen.add(key)
        if (dropped >= thresh) {
          out.push({
            id: key,
            playerId: st.pitcherId,
            signal: 'speed_drop',
            pitchType: fb.pitchType,
            baseline: fb.velo.season,
            recent: fb.velo.game,
            nRecent: fb.nGame,
            who: st.name,
            tone: 'warn',
            title: `${st.name}: ${fb.name} ${fb.velo.game?.toFixed(1)} mph vs ${fb.velo.season?.toFixed(1)} season (${sgn(fb.velo.delta)} mph)`,
            detail: `Rule triggered (>= ${thresh} mph drop) · ${fb.nGame} thrown`,
            date: st.gameDate,
            href: `${labPath('pitching', st.pitcherId, st.name)}/trends`,
          })
        }
      } else if (r.signal === 'new_pitch') {
        const added = st.rows.find(x => x.usage.game != null && x.usage.season != null && x.usage.game >= 5 && x.usage.season < 2)
        const dropped = st.rows.find(x => x.usage.game != null && x.usage.season != null && x.usage.season >= 8 && x.usage.game < 2)
        const hit = added ?? dropped
        if (!hit) continue
        const key = `live-${r.id}-${st.pitcherId}-${hit.pitchType}`
        if (seen.has(key)) continue
        seen.add(key)
        out.push({
          id: key,
          playerId: st.pitcherId,
          signal: 'new_pitch',
          pitchType: hit.pitchType,
          baseline: hit.usage.season,
          recent: hit.usage.game,
          nRecent: hit.nGame,
          who: st.name,
          tone: 'good',
          title: `${st.name}: ${hit.name} ${hit.usage.game?.toFixed(0)}% vs ${hit.usage.season?.toFixed(0)}% season`,
          detail: `Pitch mix rule · ${hit.nGame} thrown on ${st.gameDate}`,
          date: st.gameDate,
          href: `${labPath('pitching', st.pitcherId, st.name)}/trends?t=usage`,
        })
      } else if (r.signal === 'shape_drift') {
        const drifted = st.rows.find(
          x =>
            (!r.pitchType || x.pitchType === r.pitchType) &&
            x.nGame >= 10 &&
            ((x.ivb.delta != null && Math.abs(x.ivb.delta) >= 1.5) || (x.hb.delta != null && Math.abs(x.hb.delta) >= 1.5)),
        )
        if (!drifted) continue
        const key = `live-${r.id}-${st.pitcherId}-${drifted.pitchType}`
        if (seen.has(key)) continue
        seen.add(key)
        const useIvb = Math.abs(drifted.ivb.delta ?? 0) >= Math.abs(drifted.hb.delta ?? 0)
        const dVal = useIvb ? drifted.ivb.delta! : drifted.hb.delta!
        out.push({
          id: key,
          playerId: st.pitcherId,
          signal: 'shape_drift',
          pitchType: drifted.pitchType,
          baseline: useIvb ? drifted.ivb.season : drifted.hb.season,
          recent: useIvb ? drifted.ivb.game : drifted.hb.game,
          nRecent: drifted.nGame,
          who: st.name,
          tone: 'warn',
          title: `${st.name}: ${drifted.name} ${useIvb ? 'rise' : 'side break'} ${sgn(dVal)} in vs season`,
          detail: `Shape drift rule · ${drifted.nGame} thrown on ${st.gameDate}`,
          date: st.gameDate,
          href: `${labPath('pitching', st.pitcherId, st.name)}/trends?t=movement`,
        })
      }
    }
  }
  return out
}

async function buildBundleUncached(sub: AuthSubscriber, proView: boolean): Promise<MeBundle> {
  const t0 = Date.now()
  const isPro = sub.is_pro === true

  // Step 0: Resolve season state + player follows in parallel (sub-millisecond when warm)
  const [seasonState, follows] = await Promise.all([
    withTimeout(getSeasonState(), 1500, {
      state: 'regular' as const,
      year: new Date().getFullYear(),
      today: todayIso(),
      nextStart: null,
      lastFinal: null,
    }),
    getPlayerFollows(sub.id),
  ])
  const t0Done = Date.now()

  const inSeason = seasonState.state === 'regular' || seasonState.state === 'postseason'
  const statsSeason = !inSeason && seasonState.nextStart && seasonState.nextStart.slice(0, 4) === String(seasonState.year)
    ? seasonState.year - 1
    : seasonState.year

  const nameById = new Map(follows.map(f => [f.player_id, f.player_name]))
  const staticTeamRefs = sub.teams
    .map(slug => MLB_TEAMS.find(t => t.slug === slug))
    .filter((t): t is NonNullable<typeof t> => Boolean(t))
    .map(t => ({ id: t.id, short: t.short }))
  const hasFollows = follows.length > 0 || staticTeamRefs.length > 0

  // Wave 1: Fire EVERY independent data source + league-row pre-warm in ONE parallel burst
  // (No waiting on teams before players/feed/alerts/studios/trends/league rows!)
  const [
    teams,
    players,
    feed,
    rawWatchAlerts,
    rules,
    allRules,
    jumpBack,
    regressionWatch,
    rawTrends,
    pitcherStudios,
  ] = await Promise.all([
    withTimeout(getFollowedTeams(sub.teams), 2500, [] as FollowedTeam[]),
    withTimeout(getFollowedPlayers(follows, statsSeason), 3800, [] as FollowedPlayer[]),
    !hasFollows
      ? Promise.resolve([] as FeedRow[])
      : withTimeout(
          getFollowFeed(
            staticTeamRefs,
            follows.map(f => ({ id: f.player_id, name: f.player_name })),
          ),
          1800,
          [] as FeedRow[],
        ),
    withTimeout(loadWatchAlerts(sub.id, proView, nameById), 1800, [] as MeWatchAlert[]),
    withTimeout(rulesDigest(sub.id, 10), 1800, null as RulesDigest | null),
    withTimeout(listRules(sub.id), 1800, [] as WatchRule[] | null),
    withTimeout(getJumpBack(sub.id, 6, isPro ? RECENT_KINDS : FREE_RECENT), 1800, [] as JumpBackItem[]),
    withTimeout(getRegressionWatch(todayIso()), 2000, null as RegressionWatchData | null),
    follows.length === 0
      ? Promise.resolve([] as (TrendData | null)[])
      : withTimeout(
          // each player has his own limit, so one slow game log cannot blank the rest
          Promise.all(follows.slice(0, 12).map(f => withTimeout(getTrendData(f.player_id, f.player_name, statsSeason), 2800, null as TrendData | null))),
          3200,
          [] as (TrendData | null)[],
        ),
    follows.length === 0
      ? Promise.resolve([] as PitcherStudioBundle[])
      : withTimeout(
          getFollowedPitcherStudios(
            follows.map(f => ({ id: f.player_id, name: f.player_name })),
            statsSeason,
          ),
          2000,
          [] as PitcherStudioBundle[],
        ),
    // Pre-warm league rows in parallel with Wave 1 so buildCockpit in Wave 2 is instant
    follows.length === 0 ? Promise.resolve(null) : withTimeout(getLeagueRows('batter'), 2200, null),
    follows.length === 0 ? Promise.resolve(null) : withTimeout(getLeagueRows('pitcher'), 2200, null),
  ])
  const t1Done = Date.now()

  const empty = players.length === 0 && teams.length === 0

  let suggestions: Suggestion[] = []
  if (empty) {
    const [sTeams, sPlayers] = await Promise.all([
      withTimeout(getFollowedTeams(['phillies']), 2200, [] as FollowedTeam[]),
      withTimeout(
        getFollowedPlayers(
          [
            { player_id: 547180, player_name: 'Bryce Harper' },
            { player_id: 681082, player_name: 'Bryson Stott' },
          ],
          statsSeason,
        ),
        2500,
        [] as FollowedPlayer[],
      ),
    ])
    suggestions = [
      ...sTeams.map(t => ({
        kind: 'team' as const,
        refId: t.slug,
        name: t.name,
        id: t.id,
        abbr: t.abbrev,
        line: `Team · ${t.record ?? 'pending'} in ${statsSeason}`,
      })),
      ...sPlayers.map(p => ({
        kind: 'player' as const,
        refId: String(p.id),
        name: p.name,
        id: p.id,
        abbr: p.teamAbbrev ?? '',
        line: `${p.teamAbbrev ?? 'Team pending'} · ${p.raw.ops && p.raw.ops !== 'pending' ? `${p.raw.ops} OPS` : 'season line pending'}`,
      })),
    ]
  }

  // Wave 2: Include both followed MLB pitchers AND any pitcher named in an active watch rule
  const followedPitchers = players.filter(p => p.isPitcher && (p.level ?? 'MLB') === 'MLB').map(p => ({ id: p.id, name: p.name }))
  const rulePitchers = (allRules ?? [])
    .filter(r => r.active && r.scope === 'player' && r.playerId != null && !followedPitchers.some(fp => fp.id === r.playerId))
    .map(r => ({ id: r.playerId!, name: r.playerName ?? `Player #${r.playerId}` }))
  const shapeTargets = [...followedPitchers, ...rulePitchers]
  const [blocks, allShapes] = await Promise.all([
    empty
      ? Promise.resolve(new Map())
      : withTimeout(
          getPercentileBlocks(players.map(p => ({ id: p.id, isPitcher: p.isPitcher, n: p.seasonN })), statsSeason, isPro),
          1800,
          new Map(),
        ),
    shapeTargets.length === 0
      ? Promise.resolve([] as LastGameShape[])
      : withTimeout(getLastGameShape(shapeTargets, statsSeason), 4500, [] as LastGameShape[]),
  ])
  const liveRuleAlerts = evaluateLiveRuleAlerts(allRules ?? [], allShapes)
  const watchAlerts = [...liveRuleAlerts, ...rawWatchAlerts]
  const t2Done = Date.now()

  const cockpit = empty
    ? { members: [], flags: [], gauges: { rating: null, rated: 0, heating: 0, cooling: 0, flags: 0 } }
    : await withTimeout(buildCockpit(players, blocks, feed, proView), 1600, {
        members: players.map(p => ({
          id: p.id,
          name: p.name,
          team: p.teamAbbrev,
          pos: p.pos,
          isPitcher: p.isPitcher,
          rating: null,
          pct: [],
          lockedCount: 0,
          signal: null,
          ranks: [],
          tiles: p.stats.slice(0, 4),
          lastGame: p.lastGame ? `Last: ${p.lastGame.date} · ${p.lastGame.line}` : null,
          next: p.next ? `${p.next.date} ${p.next.label}` : null,
        })),
        flags: [],
        gauges: { rating: null, rated: 0, heating: 0, cooling: 0, flags: 0 },
      })
  const t3Done = Date.now()

  if (process.env.NODE_ENV === 'development') {
    console.log(
      `[me-bundle:cold] total=${t3Done - t0}ms season=${t0Done - t0}ms wave1=${t1Done - t0Done}ms wave2=${t2Done - t1Done}ms cockpit=${t3Done - t2Done}ms players=${players.length}`,
    )
  }

  const playerTrends = rawTrends.filter((t): t is TrendData => t !== null && t.games.length >= 2)
  const shapes = proView ? allShapes : allShapes.map(x => ({ ...x, rows: x.rows.slice(0, 1), extension: null, moved: [] }))
  const lockedRows = Object.fromEntries(allShapes.map(x => [x.pitcherId, proView ? 0 : Math.max(0, x.rows.length - 1)]))
  const geoClusters = buildGeoClusters(players, teams, cockpit.members, statsSeason)

  return {
    inSeason,
    statsSeason,
    follows,
    teams,
    players,
    feed,
    watchAlerts,
    rules,
    jumpBack,
    playerTrends,
    shapes,
    pitcherStudios,
    lockedRows,
    cockpit,
    geoClusters,
    regressionWatch,
    suggestions,
    empty,
  }
}

export async function loadMeBundle(sub: AuthSubscriber, proView: boolean): Promise<MeBundle> {
  // Key directly off sub.id + tier + sorted teams so warm and Cloud SQL hits
  // never pay a serial Supabase getPlayerFollows() round-trip before cache lookup.
  // toggleFollow() evicts `me:bundle:v5:${sub.id}:` immediately on any follow change.
  const teamSig = hashSig([...sub.teams].sort().join(','))
  const cacheKey = `me:bundle:v5:${sub.id}:${proView ? 'p' : 'f'}:${teamSig}`
  return withStaleWhileRevalidate(cacheKey, 5 * 60, 24 * 60 * 60, () => buildBundleUncached(sub, proView))
}
