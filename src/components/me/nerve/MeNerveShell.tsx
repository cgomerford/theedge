'use client'

// src/components/me/nerve/MeNerveShell.tsx
//
// Complete My x9Lab Nerve Centre workspace built on the new Pitching Lab framework:
// Top Command Header (5px club/orange border + two-group tap KPI strip) +
// 176px grouped left rail (Desk / Fantasy & Studio / Workspace / Deep labs) + modular boards:
//   - Daily Slate, Last Results & Upcoming Schedule Hub (MLB + MiLB + Fantasy points)
//   - Fantasy Baseball Command Desk (Points pace, Skill vs Results, MiLB stash radar, intent tags)
//   - Pitcher Heat Map & Shape Deviation Studio (13-zone Cloud SQL heat map + HB/IVB movement)
//   - Player Trading Desk (MLB & MiLB up/down + league process gaps)
//   - Geographic & Division Heatmap (Physical North America map + 6 divisions/levels)
//   - x9Lab SaaS Tool Workbench (contextualized to your followed roster)
//   - Rolling Curves & Alerts / Roster Wire
//   - Analysis Notebook (quote x9Lab tools + external links + Saved Trend Charts)
import { useState } from 'react'
import Link from 'next/link'
import { C } from '@/components/team/ui'
import { InteractiveRollingWidget } from '@/components/me/v2/MeCommandWidgets'
import WhereYouLeftOff from '@/components/me/v2/WhereYouLeftOff'
import { NERVE_CSS } from './nerveCss'
import MeNerveHeader, { type NerveHeaderKpi } from './MeNerveHeader'
import MeSlateHub from './MeSlateHub'
import MeGmFranchiseBoard from './MeGmFranchiseBoard'
import MeFantasyDesk from './MeFantasyDesk'
import MeTradingDesk from './MeTradingDesk'
import MeGeoMap from './MeGeoMap'
import MePitchShapePanel from './MePitchShapePanel'
import MeToolSuiteBar from './MeToolSuiteBar'
import MeAnalysisNotebook from './MeAnalysisNotebook'
import type { Cockpit } from '@/lib/gm/cockpit'
import type { FollowedPlayer, FollowedTeam } from '@/lib/follows/me-data'
import type { FeedRow } from '@/lib/follows/feed'
import type { LastGameShape } from '@/lib/follows/last-game-shape'
import type { PitcherStudioBundle } from '@/lib/follows/me-pitcher-studio'
import type { TrendData } from '@/lib/follows/trend-data'
import type { RegressionWatchData } from '@/lib/regression-watch'
import type { RulesDigest } from '@/lib/watch-rules'
import type { JumpBackItem } from '@/lib/mlb-hub/types'
import type { MeWatchAlert } from '@/components/me/v2/DashboardV2'
import type { SavedChart } from '@/lib/saved-charts'
import type { AnalysisNote } from '@/lib/me-notes'
import type { GeoClubCluster } from '@/lib/me-geo'

type RailAnchor = { id: string; label: string; href: string; external?: boolean; pro?: boolean }

const RAIL_GROUPS: { group: string; items: RailAnchor[] }[] = [
  {
    group: 'Desk',
    items: [
      { id: 'desk-overview', label: 'Slate and games', href: '#desk-overview' },
      { id: 'gm-franchise', label: 'GM franchise', href: '#gm-franchise' },
      { id: 'trading-desk', label: 'Trading desk', href: '#trading-desk' },
      { id: 'pitch-shape', label: 'Pitcher heatmap', href: '#pitch-shape' },
      { id: 'fantasy-desk', label: 'Fantasy desk', href: '#fantasy-desk' },
      { id: 'geo-map', label: 'Roster map', href: '#geo-map' },
    ],
  },
  {
    group: 'Workspace',
    items: [
      { id: 'tool-suite', label: 'x9Lab tools', href: '#tool-suite' },
      { id: 'alerts-wire', label: 'Alerts and wire', href: '#alerts-wire' },
      { id: 'notebook', label: 'Analysis notebook', href: '#notebook' },
      { id: 'saved-charts', label: 'Saved charts', href: '#saved-charts' },
    ],
  },
  {
    group: 'Deep labs',
    items: [
      { id: 'fantasy', label: 'Fantasy HQ', href: '/me/fantasy', external: true },
      { id: 'trends', label: 'Player trends', href: '/me/trends', external: true },
      { id: 'compare', label: 'Compare follows', href: '/me/compare', external: true, pro: true },
      { id: 'graphs', label: 'League and graphs', href: '/me/graphs', external: true },
      { id: 'rules', label: 'Watchlist rules', href: '/me/rules', external: true },
      { id: 'settings', label: 'Settings', href: '/me/settings', external: true },
    ],
  },
]

export type MeNerveProps = {
  name: string
  initials: string
  isPro: boolean
  statsSeason: number
  inSeason: boolean
  nextLine: string | null
  pickHref: string | null
  primaryClub: { id: number; slug: string; name: string; primary_color: string } | null
  cockpit: Cockpit
  players: FollowedPlayer[]
  teams: FollowedTeam[]
  feed: FeedRow[]
  shapes: LastGameShape[]
  pitcherStudios: PitcherStudioBundle[]
  lockedRows: Record<number, number>
  followingPitchers: number
  watchAlerts: MeWatchAlert[]
  rules: RulesDigest | null
  jumpBack: JumpBackItem[]
  playerTrends: TrendData[]
  regressionWatch: RegressionWatchData | null
  savedCharts: SavedChart[]
  initialNotes: AnalysisNote[]
  geoClusters: GeoClubCluster[]
  emptyNode: React.ReactNode
}

export default function MeNerveShell(props: MeNerveProps) {
  const {
    name,
    initials,
    isPro,
    statsSeason,
    inSeason,
    nextLine,
    pickHref,
    primaryClub,
    cockpit,
    players,
    teams,
    feed,
    shapes,
    pitcherStudios,
    lockedRows,
    followingPitchers,
    watchAlerts,
    rules,
    jumpBack,
    playerTrends,
    regressionWatch,
    savedCharts,
    initialNotes,
    geoClusters,
    emptyNode,
  } = props

  const [activeSection, setActiveSection] = useState<string>('desk-overview')

  const milbCount = players.filter(p => (p.level ?? 'MLB') !== 'MLB').length

  const kpis: NerveHeaderKpi[] = [
    {
      key: 'players',
      group: 0,
      label: 'Players',
      value: String(players.length),
      sub: milbCount > 0 ? `${players.length - milbCount} MLB · ${milbCount} MiLB` : `${followingPitchers} P · ${Math.max(0, players.length - followingPitchers)} H`,
      what: 'Total MLB and minor league players tracked across your Fantasy Desk, Pitcher Studio, and Roster Map.',
    },
    {
      key: 'clubs',
      group: 0,
      label: 'Clubs',
      value: String(teams.length),
      sub: teams.length > 0 ? teams.slice(0, 3).map(t => t.abbrev).join(', ') : 'None yet',
      what: 'Followed MLB organizations whose schedules, standings, and transaction wire feed your nerve centre.',
    },
    {
      key: 'up',
      group: 0,
      label: 'Heating up',
      value: String(cockpit.gauges.heating),
      sub: 'Form signals',
      tone: cockpit.gauges.heating > 0 ? 'good' : 'ink',
      what: 'Followed players with a positive recent form move on file in Cloud SQL player_form_signals.',
    },
    {
      key: 'down',
      group: 0,
      label: 'Cooling off',
      value: String(cockpit.gauges.cooling),
      sub: 'Watch closely',
      tone: cockpit.gauges.cooling > 0 ? 'blue' : 'ink',
      what: 'Followed players showing a downward move relative to their recent baseline.',
    },
    {
      key: 'alerts',
      group: 1,
      label: 'Alerts (14d)',
      value: String(watchAlerts.length + cockpit.flags.length),
      sub: `${watchAlerts.length} rule · ${cockpit.flags.length} desk`,
      tone: watchAlerts.length > 0 ? 'orange' : 'ink',
      what: 'Fired Watch Rules over the last 14 days combined with process-vs-results and roster flags.',
    },
    {
      key: 'shape',
      group: 1,
      label: 'Pitcher studios',
      value: String(Math.max(pitcherStudios.length, shapes.length)),
      sub: 'Zone & shape ready',
      what: 'Followed pitchers with Cloud SQL 13-zone strike-zone heat maps and Statcast pitch-shape baselines.',
    },
    {
      key: 'saved',
      group: 1,
      label: 'Saved work',
      value: String(savedCharts.length + initialNotes.length),
      sub: `${savedCharts.length} charts · ${initialNotes.length} notes`,
      what: 'Your saved Pitching Lab trend charts and private scouting analysis memos stored in Cloud SQL.',
    },
    {
      key: 'rules',
      group: 1,
      label: 'Watch rules',
      value: String(rules?.count ?? 0),
      sub: rules && rules.count > 0 ? 'Active monitors' : 'Set rules',
      what: 'Automated post-game rules watching velocity, pitch movement, and MLB transactions.',
    },
  ]

  const followSummary = `${players.length} ${players.length === 1 ? 'player' : 'players'} · ${teams.length} ${teams.length === 1 ? 'club' : 'clubs'}`

  return (
    <div className="mn-wrap">
      <style>{NERVE_CSS}</style>

      <MeNerveHeader
        name={name}
        initials={initials}
        isPro={isPro}
        statsSeason={statsSeason}
        inSeason={inSeason}
        primaryClub={primaryClub}
        followSummary={followSummary}
        nextLine={nextLine}
        pickHref={pickHref}
        kpis={kpis}
      />

      <div className="mn-grid">
        {/* Left Navigation Rail (1:1 parity with Pitching Lab LabRail) */}
        <nav className="mn-rail" aria-label="My x9Lab sections">
          {RAIL_GROUPS.map(grp => (
            <div key={grp.group}>
              <h2>{grp.group}</h2>
              {grp.items.map(item =>
                item.external ? (
                  <Link key={item.id} href={item.href}>
                    <span>{item.label}</span>
                    {item.pro && !isPro && <span className="pro">Pro</span>}
                  </Link>
                ) : (
                  <a
                    key={item.id}
                    href={item.href}
                    aria-current={activeSection === item.id ? 'page' : undefined}
                    onClick={() => setActiveSection(item.id)}
                  >
                    <span>{item.label}</span>
                  </a>
                ),
              )}
            </div>
          ))}
        </nav>

        <div className="mn-main">
          {emptyNode}

          {/* Module 1: Daily Slate, Just Played Results, Upcoming Games & Followed Clubs */}
          <MeSlateHub
            players={players}
            teams={teams}
            shapes={shapes}
            inSeason={inSeason}
            statsSeason={statsSeason}
            pickHref={pickHref}
          />

          {/* Quick Resume strip when history exists */}
          {jumpBack.length > 0 && (
            <section className="mn-card" style={{ paddingTop: 12, paddingBottom: 12 }} aria-label="Where you left off">
              <WhereYouLeftOff serverItems={jumpBack} variant="bar" bare />
            </section>
          )}

          {/* Module 2: GM Ultimate Team Franchise, Depth Chart & Skill-vs-Momentum Scatter */}
          <MeGmFranchiseBoard
            players={players}
            teams={teams}
            members={cockpit.members}
            trends={playerTrends}
            isPro={isPro}
          />

          {/* Module 3: Trading Desk (Movers Ticker, Inline Compare Dock, Inline Deep-Dive Charts) */}
          <MeTradingDesk
            members={cockpit.members}
            players={players}
            regressionWatch={regressionWatch}
            trends={playerTrends}
            pitcherStudios={pitcherStudios}
            isPro={isPro}
          />

          {/* Module 4: Pitcher Hot Zones & Shape Deviation Studio (Shared ZoneGrid + HB/IVB Movement) */}
          <MePitchShapePanel
            shapes={shapes}
            studios={pitcherStudios}
            lockedRows={lockedRows}
            followingPitchers={followingPitchers}
            isPro={isPro}
          />

          {/* Module 5: Fantasy Baseball Command Desk (Points pace, Skill vs Results, MiLB Prospects) */}
          <MeFantasyDesk
            players={players}
            members={cockpit.members}
            trends={playerTrends}
            isPro={isPro}
          />

          {/* Module 5: Geographic & Division Heatmap */}
          <MeGeoMap clusters={geoClusters} totalPlayers={players.length} />

          {/* Module 6: x9Lab SaaS Research Workbench */}
          <MeToolSuiteBar players={players} teams={teams} isPro={isPro} />

          {/* Module 7: Rolling Trends & Alerts Wire */}
          <div className="mn-two">
            <section className="mn-card" aria-label="Rolling player trends">
              <div className="mn-card-head">
                <div>
                  <p className="mn-kick">Rolling curves</p>
                  <h2>Form and velocity trajectories</h2>
                </div>
                <Link href="/me/trends" className="mn-link" style={{ minHeight: 36 }}>
                  Full Trend Explorer →
                </Link>
              </div>
              {playerTrends.length > 0 ? (
                <InteractiveRollingWidget trends={playerTrends} />
              ) : (
                <p className="mn-subtext">
                  Rolling 7-game and 15-game curves appear once your followed players have two or more logged games in {statsSeason}.
                </p>
              )}
            </section>

            <section id="alerts-wire" className="mn-card" aria-label="Alerts, flags, and roster wire">
              <div className="mn-card-head">
                <div>
                  <p className="mn-kick">Alerts and roster wire</p>
                  <h2>Signals worth a look</h2>
                </div>
                <Link href="/me/rules" className="mn-link" style={{ minHeight: 36 }}>
                  Configure rules →
                </Link>
              </div>

              {watchAlerts.length === 0 && cockpit.flags.length === 0 && feed.length === 0 ? (
                <p className="mn-subtext">No fired alerts or roster moves in the recent window. Create a Watch Rule to get notified on velocity, shape, or callups.</p>
              ) : (
                <div style={{ display: 'grid', gap: 8 }}>
                  {watchAlerts.slice(0, 5).map(a => (
                    <Link
                      key={a.id}
                      href={a.href}
                      style={{
                        display: 'block',
                        padding: '10px 12px',
                        borderRadius: 6,
                        border: `1px solid ${C.orangeBorder}`,
                        background: C.orangeTint,
                        textDecoration: 'none',
                      }}
                    >
                      <div style={{ fontSize: 13.5, fontWeight: 800, color: C.ink }}>{a.title}</div>
                      <div style={{ fontSize: 12, color: C.body, marginTop: 2 }}>
                        {a.detail} · {a.date}
                      </div>
                    </Link>
                  ))}

                  {cockpit.flags.slice(0, 6).map(f => (
                    <div
                      key={f.id}
                      style={{
                        padding: '10px 12px',
                        borderRadius: 6,
                        border: `1px solid ${C.line}`,
                        background: C.cream,
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'baseline' }}>
                        <b style={{ fontSize: 13.5, color: f.tone === 'good' ? C.goodText : f.tone === 'warn' ? C.blueText : C.ink }}>
                          {f.title}
                        </b>
                        {f.date && <span style={{ fontSize: 11, color: C.mute, flexShrink: 0 }}>{f.date}</span>}
                      </div>
                      <p style={{ margin: '3px 0 0', fontSize: 12, color: C.body, lineHeight: 1.45 }}>{f.detail}</p>
                    </div>
                  ))}

                  {feed.slice(0, 4).map((row, idx) => (
                    <div
                      key={`${row.date}-${idx}`}
                      style={{
                        padding: '8px 12px',
                        borderTop: `1px solid ${C.line}`,
                        fontSize: 12.5,
                        color: C.body,
                      }}
                    >
                      <b style={{ color: C.ink }}>{row.who}</b> · {row.text}{' '}
                      <span style={{ color: C.mute, fontSize: 11.5 }}>({row.date})</span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* Module 8: Analysis Notebook & Saved Charts */}
          <MeAnalysisNotebook
            initialNotes={initialNotes}
            savedCharts={savedCharts}
            players={players}
            teams={teams}
          />
        </div>
      </div>
    </div>
  )
}
