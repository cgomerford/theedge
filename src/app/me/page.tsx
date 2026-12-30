// src/app/me/page.tsx
//
// My x9Lab Nerve Centre: the signed-in MLB and minor league analytics desk.
// Built on the new Pitching Lab framework (5px top-bordered command header, 176px left rail,
// white hairline boards) with React <Suspense> streaming + SWR Cloud SQL caching so sign-in
// opens directly into the page without blocking on external API bursts.
// Legacy views remain available via ?v=legacy or ?v=3.

import { Suspense } from 'react'
import { redirect } from 'next/navigation'
import SavedCharts from '@/components/me/SavedCharts'
import { listSavedCharts } from '@/lib/saved-charts'
import { listAnalysisNotes } from '@/lib/me-notes'
import { listCardHoldings } from '@/lib/me-cards'
import { loadMeBundle } from '@/lib/follows/me-bundle'
import MeNerveShell from '@/components/me/nerve/MeNerveShell'
import MeNerveV2Shell from '@/components/me/nerve/MeNerveV2Shell'
import SiteHeader from '@/components/SiteHeader'
import { initialsOf } from '@/components/ui/InitialsChip'
import EmptyState, { type Suggestion } from '@/components/me/EmptyState'
import DashboardV2, { type MeWatchAlert } from '@/components/me/v2/DashboardV2'
import { buildCockpit } from '@/lib/gm/cockpit'
import { isProViewer } from '@/lib/require-pro'
import { rulesDigest, listRules } from '@/lib/watch-rules'
import { SIGNAL_BY_ID, type WatchSignal } from '@/lib/watch-catalog'
import { PITCH_NAMES } from '@/lib/pitch-shape/model'
import { getJumpBack, RECENT_KINDS } from '@/lib/mlb-hub/recent'
import type { JumpBackKind } from '@/lib/mlb-hub/types'
import { C, SANS, dateShort } from '@/components/me/ui'
import { getCurrentSubscriber, type AuthSubscriber } from '@/lib/auth'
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

function MeStreamFallback({ name, initials, isPro }: { name: string; initials: string; isPro: boolean }) {
  const block = { background: '#F5F5F7', borderRadius: 6 } as const
  return (
    <div style={{ width: '100%', boxSizing: 'border-box', margin: '0 auto', padding: '24px 16px 80px', fontFamily: SANS, background: '#FFFFFF' }}>
      <style>{`
        @media(min-width:640px){.msf-pad{padding-left:24px;padding-right:24px}}
        @media(min-width:1024px){.msf-pad{padding-left:32px;padding-right:32px}}
        .msf-grid{display:grid;grid-template-columns:196px minmax(0,1fr);gap:16px;align-items:start;margin-top:20px}
        @media(max-width:899px){.msf-grid{grid-template-columns:minmax(0,1fr)}.msf-rail{display:none}}
      `}</style>
      <div
        style={{
          background: '#FFFFFF',
          border: `1px solid ${C.line}`,
          borderTop: `2px solid ${C.orange}`,
          borderRadius: 8,
          padding: '20px 24px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <div style={{ width: 52, height: 52, borderRadius: 6, background: C.orange, color: '#fff', fontSize: 19, fontWeight: 800, display: 'grid', placeItems: 'center' }}>
            {initials || 'x9'}
          </div>
          <div>
            <h1 style={{ margin: 0, fontSize: 30, fontWeight: 800, letterSpacing: '-0.02em', color: C.ink }}>My x9Lab</h1>
            <div style={{ fontSize: 13, color: C.mute, marginTop: 4 }}>
              {name} · {isPro ? 'Founding Pro' : 'Free account'} · Loading live roster desk, map and pitch shape logs…
            </div>
          </div>
        </div>
      </div>
      <div className="msf-grid">
        <div className="msf-rail" style={{ background: '#FFFFFF', border: `1px solid ${C.line}`, borderRadius: 6, padding: 12, display: 'grid', gap: 10 }}>
          {[0, 1, 2, 3, 4, 5].map(i => (
            <div key={i} style={{ ...block, height: 22, width: i % 3 === 0 ? '55%' : '88%' }} />
          ))}
        </div>
        <div style={{ display: 'grid', gap: 16 }}>
          {[0, 1, 2].map(i => (
            <div key={i} style={{ background: '#FFFFFF', border: `1px solid ${C.line}`, borderRadius: 6, padding: 18, display: 'grid', gap: 12 }}>
              <div style={{ ...block, height: 12, width: '16%' }} />
              <div style={{ ...block, height: 20, width: '36%' }} />
              <div style={{ ...block, height: 88, width: '100%' }} />
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

async function MeNerveData({ sub, useV1 }: { sub: AuthSubscriber; useV1: boolean }) {
  const tStart = Date.now()
  const name = sub.email.split('@')[0]
  const initials = initialsOf(name)
  const pickHref = sub.preferences_token ? `/preferences/${sub.preferences_token}` : null
  const proView = await isProViewer()

  // Single-key SWR bundle (<5ms warm via globalThis RAM) + RAM-cached Cloud SQL artifacts in one parallel batch
  let bundleMs = 0
  let chartsMs = 0
  let notesMs = 0
  let cardsMs = 0
  const [bundle, savedChartsRaw, initialNotes, initialCards] = await Promise.all([
    loadMeBundle(sub, proView).then(v => { bundleMs = Date.now() - tStart; return v }),
    listSavedCharts(sub.id).then(v => { chartsMs = Date.now() - tStart; return v }),
    listAnalysisNotes(sub.id).then(v => { notesMs = Date.now() - tStart; return v }),
    listCardHoldings(sub.id).then(v => { cardsMs = Date.now() - tStart; return v }),
  ])
  if (process.env.NODE_ENV === 'development') {
    console.log(
      `[me-perf] total=${Date.now() - tStart}ms bundle=${bundleMs}ms charts=${chartsMs}ms notes=${notesMs}ms cards=${cardsMs}ms`,
    )
  }

  const {
    inSeason,
    statsSeason,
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
  } = bundle

  const primarySlug = sub.primary_team ?? teams[0]?.slug ?? null
  const primaryTeamObj = primarySlug ? MLB_TEAMS.find(t => t.slug === primarySlug) ?? null : null
  const primaryClub = primaryTeamObj
    ? { id: primaryTeamObj.id, slug: primaryTeamObj.slug, name: primaryTeamObj.name, primary_color: primaryTeamObj.primary_color }
    : null

  const firstTeam = teams[0]
  const nextAny = (firstTeam?.next ?? players.find(p => p.next)?.next) ?? null

  const sharedProps = {
    name,
    initials,
    isPro: proView,
    statsSeason,
    inSeason,
    nextLine: nextAny ? `Next: ${dateShort(nextAny.date)} ${nextAny.label}` : null,
    pickHref,
    primaryClub,
    cockpit,
    players,
    teams,
    feed,
    shapes,
    pitcherStudios,
    lockedRows,
    followingPitchers: players.filter(p => p.isPitcher).length,
    watchAlerts,
    rules,
    jumpBack,
    playerTrends,
    regressionWatch,
    savedCharts: savedChartsRaw ?? [],
    initialNotes,
    geoClusters,
    emptyNode: empty ? <EmptyState items={suggestions} isPro={proView} /> : null,
  }

  return useV1 ? <MeNerveShell {...sharedProps} /> : <MeNerveV2Shell {...sharedProps} initialCards={initialCards} />
}

type SearchParams = Promise<Record<string, string | string[] | undefined>>
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)

async function LegacyMeView({ sub, sp, v3 }: { sub: AuthSubscriber; sp: Record<string, string | string[] | undefined>; v3: boolean }) {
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
    savedCharts,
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
    listSavedCharts(sub.id),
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

  let boot: WorkspaceBoot | null = null
  if (v3) {
    const today = seasonState.today
    const detectedMode = detectSeasonalMode(seasonState.state, today)
    const previewAllowed = process.env.NODE_ENV === 'development' || (await isAdmin())
    const previewParam = one(sp.preview)
    const preview = previewAllowed && SEASONAL_MODES.includes(previewParam as SeasonalMode)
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
      emptyNode={null}
      around={around}
      v3Top={boot ? <NerveCenterTop boot={boot} isPro={proView} name={sub.email.split('@')[0]} initials={initials} pickHref={pickHref} jumpBack={jumpBack} /> : null}
      savedNode={savedCharts ? <SavedCharts initial={savedCharts} /> : null}
      v3Schedule={boot ? <SeasonalSchedule boot={boot} /> : null}
      v3Alerts={
        inbox ? (
          <>
            <SignalInbox items={inbox.items} hiddenFormSwings={inbox.hiddenFormSwings} preview={boot?.preview ?? false} />
            <CrossFilterCanvas items={inbox.items} />
          </>
        ) : null
      }
      v3Rules={boot ? <RulesRail initialRules={railRules} followIds={builderPlayers.map(p => p.id)} players={builderPlayers} isPro={proView} preview={boot.preview} /> : null}
    />
  )

  return (
    <div style={{ width: '100%', boxSizing: 'border-box', margin: '0 auto', padding: '20px 16px 70px' }}>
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
  )
}

export default async function MePage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams
  const vParam = one(sp.v) ?? ''
  const v3 = /^3\b/.test(vParam)
  const legacy = vParam === 'legacy' || v3
  const useV1 = vParam === '1'

  const sub = await getCurrentSubscriber()
  if (!sub) redirect(signupHref('me'))

  const name = sub.email.split('@')[0]
  const initials = initialsOf(name)

  return (
    <main style={{ minHeight: '100vh', background: C.cream, color: C.ink, fontFamily: SANS }}>
      <SiteHeader variant="page" />
      <Suspense fallback={<MeStreamFallback name={name} initials={initials} isPro={sub.is_pro === true} />}>
        {legacy ? <LegacyMeView sub={sub} sp={sp} v3={v3} /> : <MeNerveData sub={sub} useV1={useV1} />}
      </Suspense>
    </main>
  )
}
