// /mlb/stats: MLB Leaderboards Command Desk (Batting, Pitching, Statcast, Advanced).
// Mirrors the elevated 1800px x9Lab Command Header used on /mlb and /mlb/teams/[slug],
// adds a Top-3 Spotlight Podium with hover/tap Follow conversion hooks, and uses a
// clean Batters/Pitchers switcher on Statcast & Advanced tabs to eliminate scroll walls.

import { Suspense } from 'react'
import Link from 'next/link'
import SiteHeader from '@/components/SiteHeader'
import Tabs from '@/components/ui/Tabs'
import PlayerSearch from '@/components/PlayerSearch'
import LeaderboardTable from '@/components/stats/LeaderboardTable'
import StatsFilters from '@/components/stats/StatsFilters'
import { StatsGroupSwitcher, StatsSpotlightPodium, type PodiumEntry } from '@/components/stats/StatsSpotlightPodium'
import { isSignedIn } from '@/lib/require-signup'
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
  description: 'MLB leaderboards for batting, pitching, Statcast and advanced rates with sample-size qualification rules, percentiles, chart mode and multi-year comparisons.',
  path: '/mlb/stats',
})

const TABS = [
  { id: 'batting', label: 'Batting' },
  { id: 'pitching', label: 'Pitching' },
  { id: 'statcast', label: 'Statcast' },
  { id: 'advanced', label: 'Advanced' },
]

function fmtStat(v: number | null, c: Board['cols'][number]): string {
  if (v == null) return '—'
  const body = c.digits === 3 ? Math.abs(v).toFixed(3).replace(/^0/, '') : Math.abs(v).toFixed(c.digits ?? 0)
  const sign = c.signed ? (v > 0 ? '+' : v < 0 ? '−' : '') : v < 0 ? '−' : ''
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
      />
      <div
        style={{
          background: '#FFFFFF',
          border: '1px solid #E7E2D8',
          borderRadius: 12,
          padding: '16px 18px 20px',
          boxShadow: '0 6px 22px rgba(92, 68, 42, 0.04)',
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
  const signedIn = await isSignedIn()

  let body: React.ReactNode = null
  // the board whose first rows go into the page's ItemList JSON-LD (the rows a visitor can see without an account): batting and pitching list their own board, Statcast and Advanced list batters
  let listed: { b: Board; kind: 'batting' | 'pitching'; n: number } | null = null
  const only = (what: string) => (
    <div style={{ background: '#FFFFFF', border: '1px solid #E7E2D8', borderRadius: 12, padding: 20, fontSize: 14.5, color: '#5B5347' }}>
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
        name={name}
        group="batting"
        ctx={ctx}
        freeRowLimit={signedIn ? undefined : 15}
        gateSource="stats_batting_gate"
      />
    ) : (
      <div style={{ background: '#FFFFFF', border: '1px solid #E7E2D8', borderRadius: 12, padding: 20, color: '#7B7266' }}>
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
        name={name}
        group="pitching"
        ctx={ctx}
        freeRowLimit={signedIn ? undefined : 15}
        gateSource="stats_pitching_gate"
      />
    ) : (
      <div style={{ background: '#FFFFFF', border: '1px solid #E7E2D8', borderRadius: 12, padding: 20, color: '#7B7266' }}>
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

  // JSON-LD for the board on screen: a Dataset naming it, and an ItemList of its first rows in the board's own sort order (each links to that player's lab page)
  const tabLabel = TABS.find(t => t.id === tab)?.label ?? 'Batting'
  const listRows: BoardRow[] = listed
    ? [...listed.b.rows].filter(r => r.v[listed!.b.sortKey] != null)
        .sort((x, y) => ((x.v[listed!.b.sortKey] as number) - (y.v[listed!.b.sortKey] as number)) * (listed!.b.sortAsc ? 1 : -1)).slice(0, listed.n)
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

  // one list feeds both the BreadcrumbList JSON-LD and the visible trail, so they cannot disagree
  const crumbs = [{ name: 'Home', path: '/' }, { name: 'MLB', path: '/mlb' }, { name: 'Stats', path: '/mlb/stats' }]

  const displayTabs = signedIn
    ? TABS
    : [
        { id: 'batting', label: 'Batting' },
        { id: 'pitching', label: 'Pitching' },
        { id: 'statcast', label: 'Statcast · Free' },
        { id: 'advanced', label: 'Advanced · Free' },
      ]

  return (
    <main style={{ minHeight: '100vh', background: '#FAF8F3', color: '#231F1B', overflowX: 'clip', fontFamily: 'var(--font-redhat), system-ui, sans-serif' }}>
      <BreadcrumbSchema items={crumbs} />
      {dataLd}
      <SiteHeader variant="page" />
      <Breadcrumbs items={crumbs} />

      <div className="st-shell">
        <style>{`
          .st-shell {
            max-width: 1800px;
            width: 100%;
            box-sizing: border-box;
            margin: 0 auto;
            padding: 18px 16px 80px;
          }
          .st-header-card {
            background: #FFFFFF;
            border: 1px solid #E7E2D8;
            border-radius: 12px;
            box-shadow: 0 8px 28px rgba(92, 68, 42, 0.06);
            overflow: hidden;
            margin-bottom: 18px;
          }
          .st-header-top {
            padding: 20px 22px 18px;
            background: linear-gradient(105deg, rgba(250, 248, 243, 0.96) 0%, rgba(255, 255, 255, 0.98) 55%, rgba(255, 242, 236, 0.55) 100%);
            display: flex;
            flex-direction: column;
            gap: 14px;
          }
          .st-row {
            display: flex;
            flex-wrap: wrap;
            align-items: center;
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
            height: 38px !important;
            border: 1px solid #D6CFC2 !important;
            border-radius: 7px !important;
            font-size: 13.5px !important;
            background: #FFFFFF !important;
          }
          .st-tabs {
            padding: 0 20px;
            border-top: 1px solid #E7E2D8;
            background: #FFFFFF;
          }
          .st-tabs .x9-tabs {
            background: #FFFFFF;
            border-bottom: 0;
          }
          @media (min-width: 1024px) {
            .st-shell { padding: 20px 28px 84px; }
          }
          @media (max-width: 720px) {
            .st-header-top { padding: 15px; }
            .st-search { max-width: none; }
          }
        `}</style>

        {/* Elevated Command Header */}
        <header className="st-header-card">
          <div className="st-header-top">
            <div className="st-row">
              <div>
                <div style={{ fontSize: 11.5, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: '#C83B0E' }}>
                  MLB Leaderboards · {ctxLabel(ctx)}
                </div>
                <h1 style={{ margin: '2px 0 0', fontSize: 'clamp(24px, 2.8vw, 36px)', fontWeight: 800, letterSpacing: '-0.025em', lineHeight: 1.08, color: '#231F1B' }}>
                  Stats &amp; Leaderboards
                </h1>
                <p style={{ margin: '8px 0 0', maxWidth: 760, fontSize: 14, lineHeight: 1.5, color: '#5B5347' }}>
                  MLB batting, pitching, Statcast and advanced leaderboards for any season and level, with qualification rules, league percentiles and the sample size beside every figure. Pitch-shape metrics and a stacked-filter search let you combine conditions to find the plate appearances behind a trend.
                </p>
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
                <div className="st-search">
                  <PlayerSearch header sport="MLB" labLinks placeholder="Jump to any player…" />
                </div>
                <Link
                  href="/mlb/ask"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    minHeight: 38,
                    padding: '0 13px',
                    borderRadius: 7,
                    border: '1px solid #FFD4C2',
                    background: '#FFF2EC',
                    color: '#C83B0E',
                    fontSize: 12.5,
                    fontWeight: 800,
                    textDecoration: 'none',
                    whiteSpace: 'nowrap',
                  }}
                >
                  Ask the Stats →
                </Link>
              </div>
            </div>

            <div style={{ paddingTop: 12, borderTop: '1px solid #E7E2D8' }}>
              <Suspense fallback={null}>
                <StatsFilters
                  seasons={Array.from({ length: thisYear - 1989 }, (_, i) => thisYear - i)}
                  levels={LEVELS}
                  types={GAME_TYPES}
                />
              </Suspense>
            </div>
          </div>

          <div className="st-tabs">
            <Suspense fallback={null}>
              <Tabs label="Stats sections" defaultTab="batting" tabs={displayTabs} sticky={false} />
            </Suspense>
          </div>
        </header>

        {/* Leaderboard Stage */}
        <div>{body}</div>
      </div>
    </main>
  )
}
