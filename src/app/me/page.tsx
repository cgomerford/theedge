// src/app/me/page.tsx
//
// My x9Lab Overview: the signed-in nerve centre. Private, never cached; signed-out visitors go to /signup.
// Deep analytical boards (Player trends, Compare follows, League & graphs, Watchlist rules, Settings) live on their own /me/* subpages in the left sidebar.

import { redirect } from 'next/navigation'
import SiteHeader from '@/components/SiteHeader'
import { initialsOf } from '@/components/ui/InitialsChip'
import EmptyState, { type Suggestion } from '@/components/me/EmptyState'
import DashboardV2, { type MeWatchAlert } from '@/components/me/v2/DashboardV2'
import { buildCockpit } from '@/lib/gm/cockpit'
import { isProViewer } from '@/lib/require-pro'
import { rulesDigest } from '@/lib/watch-rules'
import { SIGNAL_BY_ID, type WatchSignal } from '@/lib/watch-catalog'
import { PITCH_NAMES } from '@/lib/pitch-shape/model'
import { getJumpBack, RECENT_KINDS } from '@/lib/mlb-hub/recent'
import type { JumpBackKind } from '@/lib/mlb-hub/types'
import { C, SANS, dateShort } from '@/components/me/ui'
import { getCurrentSubscriber } from '@/lib/auth'
import { getPlayerFollows } from '@/lib/follows'
import { getFollowFeed } from '@/lib/follows/feed'
import { getLastGameShape } from '@/lib/follows/last-game-shape'
import { labPath, playerPath } from '@/lib/player-slug'
import { getFollowedPlayers, getFollowedTeams } from '@/lib/follows/me-data'
import { getPercentileBlocks } from '@/lib/follows/percentiles'
import { getTrendData, type TrendData } from '@/lib/follows/trend-data'
import { getRegressionWatch } from '@/lib/regression-watch'
import { getSeasonState } from '@/lib/mlb-home-dashboard'
import { getAllRecentTransactions, getTeamTransactions } from '@/lib/team-transactions'
import { createAdminClient } from '@/lib/supabase'
import { logOnce } from '@/lib/log'
import { MLB_TEAMS } from '@/lib/teams'
import { noindex } from '@/lib/seo'
import { signupHref } from '@/lib/site'
import { isAdmin } from '@/lib/admin'
import { FREE_LIMITS } from '@/lib/follows/config'
import { WorkspaceProvider } from '@/store/workspaceStore'
import { NerveCenterTop, SeasonalSchedule } from '@/components/me/v3/NerveCenter'
import { detectSeasonalMode } from '@/lib/me-workspace/season-mode'
import { buildLiveContent } from '@/lib/me-workspace/live'
import { buildFixtures } from '@/lib/me-workspace/fixtures'
import { SEASONAL_MODES, type SeasonalMode, type WorkspaceBoot } from '@/lib/me-workspace/types'
import { buildInbox, type InboxBuild } from '@/lib/me-workspace/inbox'
import { buildInboxFixtures, buildRuleFixtures, FIXTURE_PLAYERS } from '@/lib/me-workspace/inbox-fixtures'
import { listRules } from '@/lib/watch-rules'
import SignalInbox from '@/components/me/v3/SignalInbox'
import CrossFilterCanvas from '@/components/me/v3/CrossFilterCanvas'
import RulesRail, { type RailRule } from '@/components/me/v3/RulesRail'

export const metadata = { title: 'My x9Lab', ...noindex() }
export const dynamic = 'force-dynamic'
export const revalidate = 0

const FREE_RECENT: readonly JumpBackKind[] = RECENT_KINDS.filter(k => k !== 'saved_view' && k !== 'farm_board')
const sgn = (n: number, d = 1) => `${n >= 0 ? '+' : '−'}${Math.abs(n).toFixed(d)}`
const thirtyDaysAgo = () => new Date(Date.now() - 30 * 86_400_000).toISOString().slice(0, 10)
const todayIso = () => new Date().toISOString().slice(0, 10)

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

type SearchParams = Promise<Record<string, string | string[] | undefined>>
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)

export default async function MePage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams
  // /me?v=3 is the Nerve Center (Section 1). Without it the page is unchanged.
  // Tolerant: a pasted link often carries trailing punctuation ("?v=3,"), which used to silently show v1.
  const v3 = /^3\b/.test(one(sp.v) ?? '')
  const sub = await getCurrentSubscriber()
  if (!sub) redirect(signupHref('me'))
  const isPro = sub.is_pro === true

  const [
    seasonState,
    follows,
    proView,
    teams,
    rules,
    jumpBack,
    aroundRaw,
    regressionWatch,
    v3RulesRaw,
  ] = await Promise.all([
    getSeasonState(),
    getPlayerFollows(sub.id),
    isProViewer(),
    getFollowedTeams(sub.teams),
    rulesDigest(sub.id, 5),
    getJumpBack(sub.id, 6, isPro ? RECENT_KINDS : FREE_RECENT),
    getAllRecentTransactions(7, ['TRADE', 'SIGNING', 'DFA', 'RELEASE', 'SUSPENSION', 'IL']),
    getRegressionWatch(todayIso()).catch(() => null),
    v3 ? listRules(sub.id) : Promise.resolve(null),
  ])
  const inSeason = seasonState.state === 'regular' || seasonState.state === 'postseason'
  const statsSeason = !inSeason && seasonState.nextStart && seasonState.nextStart.slice(0, 4) === String(seasonState.year)
    ? seasonState.year - 1
    : seasonState.year

  const nameById = new Map(follows.map(f => [f.player_id, f.player_name]))
  const hasFollows = follows.length > 0 || teams.length > 0

  const [players, feed, moves, watchAlerts, rawTrends] = await Promise.all([
    getFollowedPlayers(follows, statsSeason),
    !hasFollows
      ? Promise.resolve([])
      : getFollowFeed(
          teams.map(t => ({ id: t.id, short: MLB_TEAMS.find(x => x.slug === t.slug)?.short ?? t.name })),
          follows.map(f => ({ id: f.player_id, name: f.player_name })),
        ),
    teams.length === 0 ? Promise.resolve([]) : Promise.all(teams.map(t => getTeamTransactions(t.id, 30))),
    loadWatchAlerts(sub.id, proView, nameById),
    follows.length === 0
      ? Promise.resolve([] as (TrendData | null)[])
      : Promise.all(follows.slice(0, 5).map(f => getTrendData(f.player_id, f.player_name, statsSeason).catch(() => null))),
  ])
  const empty = players.length === 0 && teams.length === 0
  const pickHref = sub.preferences_token ? `/preferences/${sub.preferences_token}` : null
  const initials = initialsOf(sub.email.split('@')[0])

  let suggestions: Suggestion[] = []
  if (empty) {
    const [sTeams, sPlayers] = await Promise.all([
      getFollowedTeams(['phillies']),
      getFollowedPlayers(
        [
          { player_id: 547180, player_name: 'Bryce Harper' },
          { player_id: 681082, player_name: 'Bryson Stott' },
        ],
        statsSeason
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

  const [blocks, allShapes] = await Promise.all([
    empty ? Promise.resolve(new Map()) : getPercentileBlocks(players.map(p => ({ id: p.id, isPitcher: p.isPitcher, n: p.seasonN })), statsSeason, isPro),
    empty ? Promise.resolve([]) : getLastGameShape(players.filter(p => p.isPitcher).map(p => ({ id: p.id, name: p.name })), statsSeason),
  ])
  const playerTrends = rawTrends.filter((t): t is TrendData => t !== null && t.games.length >= 2)

  const firstTeam = teams[0]
  const teamLine = firstTeam ? `${MLB_TEAMS.find(x => x.slug === firstTeam.slug)?.short ?? firstTeam.name} ${firstTeam.record ?? 'pending'}` : null
  const nextAny = (firstTeam?.next ?? players.find(p => p.next)?.next) ?? null

  const shapes = proView ? allShapes : allShapes.map(x => ({ ...x, rows: x.rows.slice(0, 1), extension: null, moved: [] }))
  const lockedRows = Object.fromEntries(allShapes.map(x => [x.pitcherId, proView ? 0 : Math.max(0, x.rows.length - 1)]))
  const fantasyLines = players
    .filter(p => p.lastGame)
    .map(p => ({
      id: p.id,
      name: p.name,
      date: p.lastGame!.date,
      line: p.lastGame!.line,
      kind: p.lastGame!.kind,
      pts: p.lastGame!.fantasy,
      href: playerPath(p.id, p.name),
    }))
    .sort((a, b) => b.date.localeCompare(a.date))

  const cockpit = empty
    ? { members: [], flags: [], gauges: { rating: null, rated: 0, heating: 0, cooling: 0, flags: 0 } }
    : await buildCockpit(players, blocks, feed, isPro)

  const around = aroundRaw.filter(t => !t.is_milb_move).slice(0, 40)

  // ── v3 Nerve Center boot (separate from the Promise.all above so nothing there shifts) ──
  let boot: WorkspaceBoot | null = null
  if (v3) {
    const today = seasonState.today
    const detectedMode = detectSeasonalMode(seasonState.state, today)
    // Fixtures and the mode switcher: next dev, or an admin who adds ?preview=<mode>. Never anyone else.
    const previewAllowed = process.env.NODE_ENV === 'development' || (await isAdmin())
    const previewParam = one(sp.preview)
    const preview = previewAllowed && SEASONAL_MODES.includes(previewParam as SeasonalMode)
    // getSeasonState already read next season's calendar (no extra request).
    const calendar = detectedMode === 'offseason_lockout' ? { springStart: seasonState.nextSpringStart ?? null, openingDay: seasonState.nextStart } : null
    const games = [
      ...players.filter(p => p.next).map(p => ({ id: `p${p.id}`, who: p.name, g: p.next! })),
      ...teams.filter(t => t.next).map(t => ({ id: `t${t.id}`, who: t.name, g: t.next! })),
    ]
      .sort((a, b) => a.g.date.localeCompare(b.g.date))
      .slice(0, 6)
      .map(x => ({ id: x.id, date: x.g.date, title: x.who, detail: x.g.label, href: `/mlb/${x.g.slug}/game-preview` }))
    boot = {
      today,
      detectedMode,
      preview,
      previewAllowed,
      modes: preview
        ? buildFixtures(today)
        : {
            [detectedMode]: buildLiveContent(detectedMode, {
              today,
              isPro: proView,
              players: players.length,
              pitchers: players.filter(p => p.isPitcher).length,
              teams: teams.length,
              freeLimits: FREE_LIMITS,
              gauges: cockpit.gauges,
              watchAlerts14d: watchAlerts.length,
              statFlags: cockpit.flags.length,
              roster30d: moves.flat().length,
              games,
              calendar,
            }),
          },
      clubs: teams.map(t => ({ id: t.slug, label: t.name })),
    }
  }

  // ── v3 Section 2: triage inbox, canvas and rules rail (separate awaits; nothing above shifts) ──
  let inbox: InboxBuild | null = null
  let railRules: RailRule[] = []
  if (boot) {
    const previewMode = one(sp.preview) as SeasonalMode
    if (boot.preview) {
      inbox = buildInboxFixtures(previewMode, boot.today)
      railRules = buildRuleFixtures()
    } else {
      inbox = buildInbox({
        mode: boot.detectedMode,
        today: boot.today,
        shapes: shapes.map(x => ({ ...x, href: `${labPath('pitching', x.pitcherId, x.name)}/shape` })),
        alerts: watchAlerts.map(a => ({
          id: a.id, playerId: a.playerId, who: a.who, signal: a.signal ?? '', title: a.title, detail: a.detail, date: a.date, href: a.href,
          pitchType: a.pitchType ?? null, baseline: a.baseline ?? null, recent: a.recent ?? null, nRecent: a.nRecent ?? null,
        })),
        flags: cockpit.flags.map(f => ({ ...f, href: f.playerId != null ? playerPath(f.playerId, f.player) : null })),
        wire: [
          ...cockpit.flags.filter(f => f.id.startsWith('tx-')).map(f => ({ id: f.id, who: f.player, kind: 'player' as const, text: f.title, date: f.date, href: f.playerId != null ? playerPath(f.playerId, f.player) : null, tag: 'Roster move' })),
          ...feed.map((r, i) => ({ id: `feed-${r.date}-${i}-${r.who}`, who: r.who, kind: r.kind, text: r.text, date: r.date, href: null, tag: r.kind === 'team' ? 'Club' : 'Player' })),
        ],
      })
      const all = v3RulesRaw ?? (await listRules(sub.id))
      railRules = (all ?? []).map(r => ({ id: r.id, scope: r.scope, playerId: r.playerId, playerName: r.playerName, signal: r.signal, pitchType: r.pitchType, param: r.param, active: r.active, delivery: r.delivery, firedLast30: r.firedLast30 }))
    }
  }
  const builderPlayers = boot?.preview ? FIXTURE_PLAYERS : players.map(p => ({ id: p.id, name: p.name, isPitcher: p.isPitcher }))

  const dashboard = (
    <DashboardV2
      cockpit={cockpit}
      players={players}
      teams={teams}
      moves={moves}
      feed={feed}
      isPro={proView}
      inSeason={inSeason}
      statsSeason={statsSeason}
      nextLine={nextAny ? `Next: ${dateShort(nextAny.date)} ${nextAny.label}` : null}
      teamLine={teamLine}
      name={sub.email.split('@')[0]}
      initials={initials}
      pickHref={pickHref}
      shapes={shapes}
      lockedRows={lockedRows}
      fantasyLines={fantasyLines}
      followingPitchers={players.filter(p => p.isPitcher).length}
      rules={rules}
      jumpBack={jumpBack}
      watchAlerts={watchAlerts}
      cutoffDate={thirtyDaysAgo()}
      playerTrends={playerTrends}
      regressionWatch={regressionWatch}
      emptyNode={empty ? <EmptyState items={suggestions} isPro={isPro} /> : null}
      around={around}
      v3Top={
        boot ? (
          <NerveCenterTop boot={boot} isPro={proView} name={sub.email.split('@')[0]} initials={initials} pickHref={pickHref} jumpBack={jumpBack} />
        ) : null
      }
      v3Schedule={boot ? <SeasonalSchedule boot={boot} /> : null}
      v3Alerts={
        inbox ? (
          <>
            <SignalInbox items={inbox.items} hiddenFormSwings={inbox.hiddenFormSwings} preview={boot?.preview ?? false} />
            <CrossFilterCanvas items={inbox.items} />
          </>
        ) : null
      }
      v3Rules={
        boot ? (
          <RulesRail initialRules={railRules} followIds={builderPlayers.map(p => p.id)} players={builderPlayers} isPro={proView} preview={boot.preview} />
        ) : null
      }
    />
  )

  return (
    <main style={{ minHeight: '100vh', background: C.cream, color: C.ink, fontFamily: SANS }}>
      <SiteHeader variant="page" />
      <div style={{ maxWidth: 1800, margin: '0 auto', padding: '20px 16px 70px' }}>
        {boot ? (
          <WorkspaceProvider
            detectedMode={boot.detectedMode}
            previewAllowed={boot.preview}
            initialQuery={new URLSearchParams(Object.entries(sp).flatMap(([k, v]) => (v == null ? [] : (Array.isArray(v) ? v : [v]).map(x => [k, x])))).toString()}
          >
            {dashboard}
          </WorkspaceProvider>
        ) : (
          dashboard
        )}
      </div>
    </main>
  )
}
