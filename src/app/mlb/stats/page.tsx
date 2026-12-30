// /mlb/stats: Full-width MLB Leaderboards Command Desk (Batting, Pitching, Statcast, Advanced).
// Aligned to the rebuilt Apple-white Lab shell: 176px left vertical section rail, dual-tint
// orange/blue ambient header, Top-3 Spotlight Podium, and 5 alternative views of the leaders
// (Table, Cards, Distribution, By Club, and Chart Studio).

import { Suspense } from 'react'
import Link from 'next/link'
import SiteHeader from '@/components/SiteHeader'
import PlayerSearch from '@/components/PlayerSearch'
import LeaderboardTable from '@/components/stats/LeaderboardTable'
import StatsFilters from '@/components/stats/StatsFilters'
import { StatsGroupSwitcher, StatsSpotlightPodium, type PodiumEntry } from '@/components/stats/StatsSpotlightPodium'
import { C, DISPLAY, SANS } from '@/components/team/ui'
import { getCurrentSubscriber } from '@/lib/auth'
import { getPlayerFollows } from '@/lib/follows'
import { pageMeta } from '@/lib/seo'
import { BreadcrumbSchema, DatasetSchema, ItemListSchema } from '@/components/StructuredData'
import { labPath } from '@/lib/player-slug'
import Breadcrumbs from '@/components/Breadcrumbs'
import {
  getBattingBoardFor,
  getPitchingBoardFor,
  LEVELS,
  GAME_TYPES,
  ctxLabel,
  type StatsCtx,
  getStatcastBatters,
  getStatcastPitchers,
  getAdvancedBatters,
  getAdvancedPitchers,
  type Board,
  type BoardRow,
} from '@/lib/stats-leaderboards'

export const metadata = pageMeta({
  title: 'MLB Stats & Leaderboards',
  description: 'MLB leaderboards for batting, pitching, Statcast and advanced rates with sample-size qualification rules, percentiles, visual views, and multi-year comparisons.',
  path: '/mlb/stats',
})

const TABS = [
  { id: 'batting', label: 'Batting' },
  { id: 'pitching', label: 'Pitching' },
  { id: 'statcast', label: 'Statcast' },
  { id: 'advanced', label: 'Advanced' },
] as const

function fmtStat(v: number | null, c: Board['cols'][number]): string {
  if (v == null) return '-'
  const body = c.digits === 3 ? Math.abs(v).toFixed(3).replace(/^0/, '') : Math.abs(v).toFixed(c.digits ?? 0)
  const sign = c.signed ? (v > 0 ? '+' : v < 0 ? '-' : '') : v < 0 ? '-' : ''
  return sign + body + (c.pct ? '%' : '')
}

function buildPodium(b: Board, qualifiable: boolean): PodiumEntry[] {
  const pool = qualifiable ? b.rows.filter(r => r.qualified) : b.rows
  const primaryCol = b.cols.find(c => c.key === b.sortKey) ?? b.cols[0]
  const secondaryCol = b.cols.find(c => c.key !== primaryCol?.key)
  if (!primaryCol) return []
  const sorted = [...pool].sort((a, bRow) => {
    const x = a.v[primaryCol.key]
    const y = bRow.v[primaryCol.key]
    if (x == null && y == null) return 0
    if (x == null) return 1
    if (y == null) return -1
    return b.sortAsc ? x - y : y - x
  })
  return sorted.slice(0, 3).map(r => ({
    id: r.id,
    name: r.name,
    team: r.team,
    n: b.n.key === 'ip' ? Math.round(r.n * 10) / 10 : Math.round(r.n),
    nLabel: b.n.label,
    primaryLabel: primaryCol.label,
    primaryDisplay: fmtStat(r.v[primaryCol.key], primaryCol),
    secondaryLabel: secondaryCol?.label,
    secondaryDisplay: secondaryCol ? fmtStat(r.v[secondaryCol.key], secondaryCol) : undefined,
  }))
}

function BoardCard({
  b,
  qualifiable,
  signedIn,
  followedIds,
  name,
  group,
  ctx,
  freeRowLimit,
  gateTitle,
  gateSource,
}: {
  b: Board
  qualifiable: boolean
  signedIn: boolean
  followedIds: number[]
  name: string
  group?: 'batting' | 'pitching'
  ctx?: StatsCtx
  freeRowLimit?: number
  gateTitle?: string
  gateSource?: string
}) {
  const qualifiedCount = qualifiable ? b.rows.filter(r => r.qualified).length : b.rows.length
  const podium = buildPodium(b, qualifiable)
  const seasons = Array.from({ length: new Date().getFullYear() - 1989 }, (_, i) => new Date().getFullYear() - i)

  return (
    <div>
      <StatsSpotlightPodium
        entries={podium}
        qualifiedCount={qualifiedCount}
        totalCount={b.rows.length}
        minText={b.minText}
        initialFollowedIds={followedIds}
      />
      <div
        style={{
          background: C.card,
          border: `1px solid ${C.line}`,
          borderRadius: 6,
          padding: '16px 18px 20px',
          boxShadow: '0 1px 2px rgba(35, 31, 27, 0.03)',
          minWidth: 0,
          maxWidth: '100%',
          boxSizing: 'border-box',
        }}
      >
        <LeaderboardTable
          group={group}
          ctx={ctx}
          seasons={seasons}
          signedIn={signedIn}
          initialFollowedIds={followedIds}
          exportName={name}
          moreCols={b.moreCols}
          rows={b.rows}
          cols={b.cols}
          nLabel={b.n.label}
          nDigits={b.n.key === 'ip' ? 1 : 0}
          sortKey={b.sortKey}
          sortAsc={b.sortAsc}
          canFilter={qualifiable}
          minText={b.minText}
          freeRowLimit={freeRowLimit}
          gateTitle={gateTitle}
          gateSource={gateSource}
        />
      </div>
    </div>
  )
}

export default async function MLBStatsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; season?: string; level?: string; type?: string }>
}) {
  const sp = await searchParams
  const asked = sp.tab
  const tab = TABS.some(t => t.id === asked) ? (asked as string) : 'batting'
  const thisYear = new Date().getFullYear()
  const season = Number(sp.season) >= 1990 && Number(sp.season) <= thisYear ? Number(sp.season) : thisYear
  const sportId = LEVELS.some(l => l.id === Number(sp.level)) ? Number(sp.level) : 1
  const gameType = (GAME_TYPES.find(g => g.id === sp.type)?.id ?? 'R') as StatsCtx['gameType']
  const ctx: StatsCtx = { season, sportId, gameType }
  const mlbRegular = sportId === 1 && gameType === 'R'
  const name = `x9lab-${tab}-${season}-${sportId === 1 ? 'mlb' : 'milb' + sportId}-${gameType}`
  const sub = await getCurrentSubscriber()
  const signedIn = sub !== null
  const followedIds = sub ? (await getPlayerFollows(sub.id)).map(f => f.player_id) : []

  const tabHref = (nextTab: string) => {
    const q = new URLSearchParams()
    if (nextTab !== 'batting') q.set('tab', nextTab)
    if (season !== thisYear) q.set('season', String(season))
    if (sportId !== 1) q.set('level', String(sportId))
    if (gameType !== 'R') q.set('type', gameType)
    const qs = q.toString()
    return qs ? `/mlb/stats?${qs}` : '/mlb/stats'
  }

  let body: React.ReactNode = null
  let listed: { b: Board; kind: 'batting' | 'pitching'; n: number } | null = null
  const only = (what: string) => (
    <div style={{ background: C.card, border: `1px solid ${C.line}`, borderRadius: 6, padding: 20, fontSize: 14, color: C.body }}>
      {what} is MLB regular-season data only. Switch Level to MLB and Games to Regular season to view it. Selected: <b>{ctxLabel(ctx)}</b>.
    </div>
  )

  if (tab === 'batting') {
    const b = await getBattingBoardFor(ctx)
    listed = { b, kind: 'batting', n: 15 }
    body = b.rows.length ? (
      <BoardCard
        b={b}
        qualifiable
        signedIn={signedIn}
        followedIds={followedIds}
        name={name}
        group="batting"
        ctx={ctx}
        freeRowLimit={signedIn ? undefined : 15}
        gateSource="stats_batting_gate"
      />
    ) : (
      <div style={{ background: C.card, border: `1px solid ${C.line}`, borderRadius: 6, padding: 20, color: C.mute }}>
        No batting stats loaded for {ctxLabel(ctx)}.
      </div>
    )
  } else if (tab === 'pitching') {
    const b = await getPitchingBoardFor(ctx)
    listed = { b, kind: 'pitching', n: 15 }
    body = b.rows.length ? (
      <BoardCard
        b={b}
        qualifiable
        signedIn={signedIn}
        followedIds={followedIds}
        name={name}
        group="pitching"
        ctx={ctx}
        freeRowLimit={signedIn ? undefined : 15}
        gateSource="stats_pitching_gate"
      />
    ) : (
      <div style={{ background: C.card, border: `1px solid ${C.line}`, borderRadius: 6, padding: 20, color: C.mute }}>
        No pitching stats loaded for {ctxLabel(ctx)}.
      </div>
    )
  } else if ((tab === 'statcast' || tab === 'advanced') && !mlbRegular) {
    body = only(tab === 'statcast' ? 'Statcast' : 'Advanced stats')
  } else if (tab === 'statcast') {
    const [bat, pit] = await Promise.all([getStatcastBatters(season), getStatcastPitchers(season)])
    listed = { b: bat, kind: 'batting', n: 5 }
    body = (
      <StatsGroupSwitcher
        battersCount={bat.rows.length}
        pitchersCount={pit.rows.length}
        battersSlot={
          <BoardCard
            b={bat}
            qualifiable={false}
            signedIn={signedIn}
            followedIds={followedIds}
            name={`${name}-batters`}
            freeRowLimit={signedIn ? undefined : 5}
            gateTitle="Unlock full Statcast Batters (xwOBA, Barrel%, Exit Velocity)"
            gateSource="stats_statcast_bat_gate"
          />
        }
        pitchersSlot={
          <BoardCard
            b={pit}
            qualifiable={false}
            signedIn={signedIn}
            followedIds={followedIds}
            name={`${name}-pitchers`}
            freeRowLimit={signedIn ? undefined : 5}
            gateTitle="Unlock full Statcast Pitchers (xERA, Whiff%, Chase%)"
            gateSource="stats_statcast_pit_gate"
          />
        }
        footnote={`Baseball Savant expected stats and batted-ball metrics, ${season} regular season, through the latest game stored.`}
      />
    )
  } else if (tab === 'advanced') {
    const [bat, pit] = await Promise.all([getAdvancedBatters(season), getAdvancedPitchers(season)])
    listed = { b: bat, kind: 'batting', n: 5 }
    body = (
      <StatsGroupSwitcher
        battersCount={bat.rows.length}
        pitchersCount={pit.rows.length}
        battersSlot={
          <BoardCard
            b={bat}
            qualifiable
            signedIn={signedIn}
            followedIds={followedIds}
            name={`${name}-batters`}
            freeRowLimit={signedIn ? undefined : 5}
            gateTitle="Unlock full Advanced Batting Rates (ISO, BB%, K%, BABIP)"
            gateSource="stats_adv_bat_gate"
          />
        }
        pitchersSlot={
          <BoardCard
            b={pit}
            qualifiable
            signedIn={signedIn}
            followedIds={followedIds}
            name={`${name}-pitchers`}
            freeRowLimit={signedIn ? undefined : 5}
            gateTitle="Unlock full Advanced Pitching Rates (FIP, K%, BB%, K-BB%)"
            gateSource="stats_adv_pit_gate"
          />
        }
        footnote="Rates are computed from season totals. Hover any figure in the table to see its exact league percentile."
      />
    )
  }

  const tabLabel = TABS.find(t => t.id === tab)?.label ?? 'Batting'
  const listRows: BoardRow[] = listed
    ? [...listed.b.rows]
        .filter(r => r.v[listed!.b.sortKey] != null)
        .sort((x, y) => ((x.v[listed!.b.sortKey] as number) - (y.v[listed!.b.sortKey] as number)) * (listed!.b.sortAsc ? 1 : -1))
        .slice(0, listed.n)
    : []
  const dataLd = (
    <>
      <DatasetSchema
        name={`MLB ${tabLabel.toLowerCase()} leaderboard, ${ctxLabel(ctx)}`}
        description={`MLB ${tabLabel.toLowerCase()} leaderboard for the ${ctxLabel(ctx)}, with qualification rules, league percentiles and the sample size beside every figure.`}
        path="/mlb/stats"
        dateModified={null}
        temporalCoverage={String(season)}
        keywords={['MLB leaderboards', 'Statcast', 'batting stats', 'pitching stats', 'xwOBA', 'pitch shape']}
      />
      {listed && listRows.length > 0 && (
        <ItemListSchema name={`${ctxLabel(ctx)} ${tabLabel.toLowerCase()} leaders`} items={listRows.map(r => ({ name: r.name, path: labPath(listed!.kind, r.id, r.name) }))} />
      )}
    </>
  )

  const crumbs = [{ name: 'Home', path: '/' }, { name: 'MLB', path: '/mlb' }, { name: 'Stats', path: '/mlb/stats' }]

  return (
    <main style={{ minHeight: '100vh', background: C.cream, color: C.ink, overflowX: 'clip', fontFamily: SANS }}>
      <BreadcrumbSchema items={crumbs} />
      {dataLd}
      <SiteHeader variant="page" />
      <Breadcrumbs items={crumbs} />

      <div className="st-shell">
        <style>{`
          .st-shell {
            width: 100%;
            box-sizing: border-box;
            margin: 0 auto;
            padding: 16px 16px 72px;
            font-variant-numeric: tabular-nums;
          }
          .st-shell * { box-sizing: border-box; }
          .st-head {
            background: ${C.card};
            border: 1px solid ${C.line};
            border-top: 2px solid ${C.orange};
            border-radius: 6px;
            box-shadow: 0 1px 2px rgba(35, 31, 27, 0.03);
            overflow: hidden;
          }
          .st-head-top {
            padding: 20px 20px 18px;
            background: linear-gradient(105deg, color-mix(in srgb, ${C.orangeTint} 60%, ${C.card}) 0%, ${C.card} 52%, color-mix(in srgb, ${C.blueTint} 52%, ${C.card}) 100%);
            display: flex;
            flex-direction: column;
            gap: 14px;
          }
          .st-row {
            display: flex;
            flex-wrap: wrap;
            align-items: flex-end;
            justify-content: space-between;
            gap: 14px 20px;
          }
          .st-search {
            flex: 1 1 240px;
            max-width: 340px;
            min-width: 200px;
          }
          .st-search > div { max-width: none !important; margin: 0 !important; }
          .st-search input {
            height: 44px !important;
            border: 1px solid ${C.lineStrong} !important;
            border-radius: 6px !important;
            font-size: 13.5px !important;
            background: ${C.card} !important;
          }
          .st-filter-strip {
            padding: 12px 20px;
            border-top: 1px solid ${C.lineStrong};
            background: color-mix(in srgb, ${C.blueTint} 26%, ${C.card});
          }
          .st-desk {
            margin-top: 16px;
            display: grid;
            grid-template-columns: minmax(0, 1fr);
            gap: 16px;
            align-items: start;
          }
          .st-desk > * { min-width: 0; max-width: 100%; }
          .st-nav {
            background: ${C.card};
            border: 1px solid ${C.line};
            border-radius: 6px;
            padding: 8px;
            min-width: 0;
            box-shadow: 0 1px 2px rgba(35, 31, 27, 0.03);
          }
          .st-nav h2 {
            margin: 12px 8px 4px;
            font-size: 10px;
            font-weight: 800;
            letter-spacing: 0.14em;
            text-transform: uppercase;
            color: ${C.orangeText};
          }
          .st-nav > div:nth-child(2) h2 { color: ${C.blueText}; }
          .st-nav > div:first-child h2 { margin-top: 4px; }
          .st-nav a,
          .st-nav span.st-disabled {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 6px;
            min-height: 36px;
            padding: 0 8px;
            border-radius: 6px;
            border: 1px solid transparent;
            font-size: 13px;
            font-weight: 600;
            color: ${C.ink};
            text-decoration: none;
            white-space: nowrap;
            transition: background 150ms ease, transform 100ms ease-out;
          }
          .st-nav span.st-disabled {
            color: ${C.faint};
            opacity: 0.6;
            cursor: not-allowed;
          }
          .st-nav a:hover { background: ${C.sand}; }
          .st-nav a:active { transform: scale(0.985); }
          .st-nav a[aria-current="page"] {
            background: ${C.orangeTint};
            border-color: ${C.orangeBorder};
            color: ${C.orangeText};
            font-weight: 800;
          }
          .st-ask-btn {
            display: inline-flex;
            align-items: center;
            min-height: 44px;
            padding: 0 14px;
            border-radius: 6px;
            border: 1px solid ${C.orangeBorder};
            background: ${C.orangeTint};
            color: ${C.orangeText};
            font-size: 13px;
            font-weight: 700;
            text-decoration: none;
            white-space: nowrap;
            transition: background 150ms ease, color 150ms ease, transform 100ms ease-out;
          }
          .st-ask-btn:hover { background: ${C.orange}; border-color: ${C.orange}; color: #FFFFFF; }
          .st-ask-btn:active { transform: scale(0.98); }
          @media (prefers-reduced-motion: reduce) {
            .st-nav a, .st-ask-btn { transition: none; transform: none; }
          }
          @media (max-width: 899px) {
            .st-nav {
              display: flex;
              overflow-x: auto;
              gap: 4px;
              scroll-snap-type: x proximity;
              scrollbar-width: none;
            }
            .st-nav::-webkit-scrollbar { display: none; }
            .st-nav > div { display: flex; gap: 4px; flex: 0 0 auto; }
            .st-nav h2 { display: none; }
            .st-nav a { min-height: 44px; padding: 0 12px; scroll-snap-align: start; }
            .st-search { max-width: none; }
          }
          @media (min-width: 640px) {
            .st-shell { padding: 20px 24px 88px; }
            .st-head-top { padding: 22px 24px 18px; }
            .st-filter-strip { padding: 12px 24px; }
          }
          @media (min-width: 900px) {
            .st-desk { grid-template-columns: 176px minmax(0, 1fr); gap: 16px; }
            .st-nav { position: sticky; top: 76px; }
          }
          @media (min-width: 1360px) {
            .st-shell { padding: 24px 32px 96px; }
            .st-desk { gap: 20px; }
          }
        `}</style>

        {/* Full-Width Apple-White Command Header */}
        <header className="st-head">
          <div className="st-head-top">
            <div className="st-row">
              <div>
                <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.14em', textTransform: 'uppercase', color: C.orangeText }}>
                  MLB Leaderboards · {ctxLabel(ctx)}
                </div>
                <h1 style={{ margin: '4px 0 0', fontFamily: DISPLAY, fontSize: 'clamp(28px, 3.2vw, 38px)', fontWeight: 800, letterSpacing: '-0.02em', lineHeight: 1.05, color: C.ink }}>
                  Stats &amp; Leaderboards
                </h1>
                <p style={{ margin: '6px 0 0', maxWidth: 820, fontSize: 13.5, lineHeight: 1.5, color: C.body }}>
                  Batting, pitching, Statcast, and advanced leaderboards with qualification rules, MLB percentiles, and five views (table, player cards, league distribution, club breakdown, and chart studio).
                </p>
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
                <div className="st-search">
                  <PlayerSearch header sport="MLB" labLinks placeholder="Jump to any player…" />
                </div>
                <span
                  aria-disabled="true"
                  title="Connecting GCP AI engine"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    minHeight: 44,
                    padding: '0 14px',
                    borderRadius: 6,
                    border: `1px solid ${C.line}`,
                    background: C.sand,
                    color: C.faint,
                    fontSize: 13,
                    fontWeight: 700,
                    whiteSpace: 'nowrap',
                    opacity: 0.65,
                    cursor: 'not-allowed',
                    userSelect: 'none',
                  }}
                >
                  Ask the Stats · Soon
                </span>
              </div>
            </div>
          </div>

          <div className="st-filter-strip">
            <Suspense fallback={null}>
              <StatsFilters
                seasons={Array.from({ length: thisYear - 1989 }, (_, i) => thisYear - i)}
                levels={LEVELS}
                types={GAME_TYPES}
              />
            </Suspense>
          </div>
        </header>

        {/* 2-Zone Lab Workspace: 176px left rail + full-width fluid leaderboard stage */}
        <div className="st-desk">
          <nav className="st-nav" aria-label="Leaderboard sections">
            <div>
              <h2>Leaderboards</h2>
              {TABS.map(t => (
                <Link key={t.id} href={tabHref(t.id)} scroll={false} aria-current={tab === t.id ? 'page' : undefined}>
                  <span>{t.label}</span>
                  {!signedIn && (t.id === 'statcast' || t.id === 'advanced') && (
                    <span style={{ fontSize: 9.5, fontWeight: 800, color: C.mute, textTransform: 'uppercase' }}>Free</span>
                  )}
                </Link>
              ))}
            </div>
            <div>
              <h2>Labs &amp; League</h2>
              <span className="st-disabled" aria-disabled="true" title="Connecting GCP AI engine">
                <span>Ask the Stats</span>
                <span style={{ fontSize: 9.5, fontWeight: 800, textTransform: 'uppercase' }}>Soon</span>
              </span>
              <Link href="/mlb/lab/pitch-shape">Pitch Shape Lab</Link>
              <Link href="/mlb">MLB overview</Link>
              <Link href="/mlb/scores">Scores</Link>
            </div>
          </nav>

          <div style={{ minWidth: 0 }}>{body}</div>
        </div>
      </div>
    </main>
  )
}
