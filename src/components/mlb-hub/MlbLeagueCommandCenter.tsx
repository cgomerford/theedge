'use client'

// src/components/mlb-hub/MlbLeagueCommandCenter.tsx
//
// Holistic MLB League Command Center (/mlb) mirroring /mlb/teams/[slug]:
//   - Elevated 1800px Command Header with Player Search, 30-Club Jump Switcher,
//     5-tile League KPI Strip, and integrated 7-tab rail
//   - Varied baseball-authentic visualizations across all 7 tabs (NOT scatter plots everywhere):
//       1. Overview          — Contender Quadrant + 6 Division Leaders + Today's Slate
//       2. Standings         — 6-Division Standings Cards + Run-Diff Diverging Bars + 30-Club Table
//       3. Pitching          — SP vs Bullpen Dumbbell Chart + ERA/FIP/K9 Leaders + Pitch Shape Spotlight
//       4. Offense & Running — Team OPS Bar Chart + OAA Diverging Bars + SB Efficiency Stacked Bars
//       5. Payroll & CBT     — 2026 Payroll vs $244M CBT Bar Chart + Over-CBT vs Efficiency + 30-Club Ledger
//       6. Farm & MiLB       — AAA/AA Prospect Leaders + 30-Club Affiliate Pipeline Directory
//       7. News & Labs       — x9Lab Articles + League News + Key Dates + Analytics Directory

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Check, Plus } from 'lucide-react'
import Tabs from '@/components/ui/Tabs'
import TeamTabStage from '@/components/team/TeamTabStage'
import PlayerSearch from '@/components/PlayerSearch'
import { useAccount } from '@/components/header/useAccount'
import { openSignup } from '@/components/signup/openSignup'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { signupHref } from '@/lib/site'
import { MLB_TEAMS } from '@/lib/teams'
import { affiliatesForOrg, milbTeamPath } from '@/lib/milb-teams'
import { teamLogoUrl } from '@/lib/mlb'
import { C, SANS, DISPLAY } from '@/components/team/ui'
import PitchShapeSnippet from './PitchShapeSnippet'
import ScoreStrip from './ScoreStrip'
import ViewerGames from './ViewerGames'
import GamesHeading from './GamesHeading'
import KeyDates from './KeyDates'
import XLabArticles from './XLabArticles'
import ViewerFarm from './ViewerFarm'
import LeagueNews from './LeagueNews'
import LeadersBox from './LeadersBox'
import type { HubSnapshot } from '@/lib/mlb-hub/types'
import type { LeagueClubRow, LeaguePulseData } from '@/lib/mlb-hub/league-pulse'

const TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'standings', label: 'Standings' },
  { id: 'pitching', label: 'Pitching' },
  { id: 'offense', label: 'Offense & Running' },
  { id: 'payroll', label: 'Payroll & CBT' },
  { id: 'farm', label: 'Farm & MiLB' },
  { id: 'news', label: 'News & Labs' },
]
const TAB_IDS = TABS.map(t => t.id)

const DIVISIONS = ['AL East', 'AL Central', 'AL West', 'NL East', 'NL Central', 'NL West'] as const
const NAVY = '#0D3B66'
const COOL_BLUE = '#3F7CC4'

const fmt3 = (v: number | null) => (v == null ? '—' : v.toFixed(3).replace(/^0/, ''))
const fmt2 = (v: number | null) => (v == null ? '—' : v.toFixed(2))
const fmtM = (v: number | null) => (v == null ? '—' : `$${Math.round(v)}M`)

const DOT_LABEL_STYLE = {
  fontSize: 10,
  fontWeight: 800,
  fill: C.ink,
  paintOrder: 'stroke' as const,
  stroke: '#FFFFFF',
  strokeWidth: 3,
  strokeLinejoin: 'round' as const,
  pointerEvents: 'none' as const,
}

const LAB_LINKS = [
  { href: '/mlb/lab/pitch-shape', label: 'Pitch Shape Lab', note: 'Velocity, ride, run & whiff maps across 5 levels' },
  { href: '/mlb/scout-reports', label: 'Pre-Game Scout Reports', note: 'Matchup breakdowns, bullpen availability & run game' },
  { href: '/mlb/lab/mlb-test', label: 'The MLB Test', note: 'MiLB prospect translation & readiness profiles' },
  { href: '/mlb/leaders', label: 'MLB Leaderboards', note: 'Full qualified batting, pitching & Statcast boards' },
  { href: '/mlb/scores', label: 'Scores & Postgame', note: 'Live scoreboard, box scores & postgame recaps' },
  { href: '/mlb/teams', label: 'All 30 MLB Club Desks', note: 'Deep club profiles, contracts & farm pipelines' },
]

export default function MlbLeagueCommandCenter({
  snap,
  leaguePulse,
}: {
  snap: HubSnapshot
  leaguePulse: LeaguePulseData | null
}) {
  const router = useRouter()
  const acct = useAccount()
  const signedIn = acct.state === 'free' || acct.state === 'pro'
  const [activeTab, setActiveTab] = useState<string>('overview')
  const [divFilter, setDivFilter] = useState<string>('All 30')
  const [followedClubs, setFollowedClubs] = useState<Set<number>>(() => {
    if (typeof window === 'undefined') return new Set()
    try {
      const raw = window.localStorage.getItem('x9lab_followed_clubs')
      return new Set(raw ? (JSON.parse(raw) as number[]) : [])
    } catch {
      return new Set()
    }
  })

  function toggleFollowClub(clubId: number, e: React.MouseEvent) {
    e.preventDefault()
    e.stopPropagation()
    if (!signedIn) {
      openSignup('mlb_hub_follow_club')
      return
    }
    setFollowedClubs(prev => {
      const next = new Set(prev)
      if (next.has(clubId)) next.delete(clubId)
      else next.add(clubId)
      try {
        window.localStorage.setItem('x9lab_followed_clubs', JSON.stringify([...next]))
      } catch {
        // ignore storage errors
      }
      return next
    })
  }

  const inSeason = snap.season_phase === 'regular' || snap.season_phase === 'postseason'
  const hasStrip = snap.games.some(g => !g.final)
  const season = leaguePulse?.season ?? new Date().getFullYear()
  const clubs = leaguePulse?.clubs ?? []

  // Division tables (all 6 divisions populated via `${league} ${division}`)
  const divisionGroups = DIVISIONS.map(div => {
    const rows = clubs.filter(c => c.division === div).sort((a, b) => b.pct - a.pct || b.runDiff - a.runDiff)
    return { division: div, rows, leader: rows[0] ?? null, second: rows[1] ?? null }
  })

  // Overview contender quadrant bounds
  const runRows = clubs.filter(c => c.rsPerG != null && c.raPerG != null)
  const rsMin = runRows.length ? Math.max(2.5, Math.floor((Math.min(...runRows.map(c => c.rsPerG as number)) - 0.3) * 2) / 2) : 3.5
  const rsMax = runRows.length ? Math.ceil((Math.max(...runRows.map(c => c.rsPerG as number)) + 0.3) * 2) / 2 : 5.5
  const raMin = runRows.length ? Math.max(2.5, Math.floor((Math.min(...runRows.map(c => c.raPerG as number)) - 0.3) * 2) / 2) : 3.5
  const raMax = runRows.length ? Math.ceil((Math.max(...runRows.map(c => c.raPerG as number)) + 0.3) * 2) / 2 : 5.5

  // Standings Run-Diff diverging bars (Top 8 vs Bottom 8)
  const byRd = [...clubs].sort((a, b) => b.runDiff - a.runDiff)
  const rdHighlights = [...byRd.slice(0, 7), ...byRd.slice(-7)]
  const maxAbsRd = Math.max(40, ...rdHighlights.map(c => Math.abs(c.runDiff)))

  // Pitching SP vs Bullpen Dumbbell (Top 12 staffs by overall ERA)
  const pitchDumbbell = [...clubs]
    .filter(c => c.spEra != null && c.bpEra != null && c.era != null)
    .sort((a, b) => (a.era ?? 99) - (b.era ?? 99))
    .slice(0, 12)
  const dumbbellMin = pitchDumbbell.length
    ? Math.max(2.2, Math.floor((Math.min(...pitchDumbbell.flatMap(c => [c.spEra as number, c.bpEra as number])) - 0.3) * 2) / 2)
    : 2.5
  const dumbbellMax = pitchDumbbell.length
    ? Math.ceil((Math.max(...pitchDumbbell.flatMap(c => [c.spEra as number, c.bpEra as number])) + 0.3) * 2) / 2
    : 5.5
  const eraToPct = (v: number) => Math.max(0, Math.min(100, ((v - dumbbellMin) / Math.max(0.5, dumbbellMax - dumbbellMin)) * 100))

  const topEraClubs = [...clubs].filter(c => c.era != null).sort((a, b) => (a.era ?? 99) - (b.era ?? 99)).slice(0, 8)
  const topFipClubs = [...clubs].filter(c => c.fip != null).sort((a, b) => (a.fip ?? 99) - (b.fip ?? 99)).slice(0, 8)
  const topK9Clubs = [...clubs].filter(c => c.k9 != null).sort((a, b) => (b.k9 ?? 0) - (a.k9 ?? 0)).slice(0, 8)

  // Offense & Running charts
  const topOpsBars = [...clubs].filter(c => c.ops != null).sort((a, b) => (b.ops ?? 0) - (a.ops ?? 0)).slice(0, 12)
  const byOaa = [...clubs].filter(c => c.oaa != null).sort((a, b) => (b.oaa ?? 0) - (a.oaa ?? 0))
  const oaaHighlights = [...byOaa.slice(0, 6), ...byOaa.slice(-6)]
  const maxAbsOaa = Math.max(15, ...oaaHighlights.map(c => Math.abs(c.oaa ?? 0)))
  const topSbClubs = [...clubs].sort((a, b) => b.sb - a.sb).slice(0, 10)
  const maxSb = Math.max(1, ...topSbClubs.map(c => c.sb + c.cs))

  // Payroll & CBT charts
  const payClubs = [...clubs].filter(c => c.payrollM != null).sort((a, b) => (b.payrollM ?? 0) - (a.payrollM ?? 0))
  const topPayBars = payClubs.slice(0, 14)
  const cbtOverClubs = payClubs.filter(c => (c.payrollM ?? 0) > 244)
  const bestCostPerWin = [...payClubs]
    .filter(c => c.w >= 20 && (c.payrollM ?? 0) > 0)
    .map(c => ({ ...c, costPerWinM: (c.payrollM as number) / c.w }))
    .sort((a, b) => a.costPerWinM - b.costPerWinM)
    .slice(0, 8)

  const boardRows = divFilter === 'All 30' ? clubs : clubs.filter(c => c.division === divFilter)
  const bestClub = clubs[0] ?? null

  const openClub = (payload: unknown) => {
    const row = payload as LeagueClubRow | undefined
    if (row?.slug) router.push(`/mlb/teams/${row.slug}`)
  }

  const th: React.CSSProperties = {
    padding: '8px 8px',
    fontSize: 10.5,
    fontWeight: 800,
    letterSpacing: '0.06em',
    textTransform: 'uppercase',
    color: C.mute,
    whiteSpace: 'nowrap',
  }

  return (
    <div className="mlb-shell">
      <style>{`
        .mlb-shell {
          max-width: 1800px;
          width: 100%;
          box-sizing: border-box;
          margin: 0 auto;
          padding: 18px 16px 80px;
          overflow-x: clip;
          font-family: ${SANS};
          font-variant-numeric: tabular-nums;
        }
        .mlb-header-card {
          background: ${C.surface};
          border: 1px solid ${C.line};
          border-radius: 12px;
          box-shadow: 0 8px 28px rgba(92, 68, 42, 0.06);
          overflow: hidden;
        }
        .mlb-header-top {
          padding: 20px 22px 18px;
          background: linear-gradient(105deg, rgba(250, 248, 243, 0.96) 0%, rgba(255, 255, 255, 0.98) 55%, rgba(255, 242, 236, 0.55) 100%);
          display: flex;
          flex-direction: column;
          gap: 16px;
        }
        .mlb-id-row {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          justify-content: space-between;
          gap: 14px 20px;
        }
        .mlb-controls {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          gap: 10px;
          flex: 1 1 360px;
          justify-content: flex-end;
        }
        .mlb-search-wrap {
          flex: 1 1 240px;
          max-width: 340px;
          min-width: 200px;
        }
        .mlb-search-wrap > div { max-width: none !important; margin: 0 !important; }
        .mlb-search-wrap input {
          height: 40px !important;
          border: 1px solid ${C.lineStrong} !important;
          border-radius: 7px !important;
          font-size: 13.5px !important;
          background: ${C.surface} !important;
        }
        .mlb-kpi-strip {
          display: grid;
          grid-template-columns: repeat(5, minmax(0, 1fr));
          gap: 10px;
        }
        .mlb-kpi-tile {
          background: ${C.surface};
          border: 1px solid ${C.line};
          border-radius: 8px;
          padding: 10px 13px;
        }
        .mlb-header-tabs {
          padding: 0 20px;
          border-top: 1px solid ${C.line};
          background: ${C.surface};
        }
        .mlb-header-tabs .x9-tabs {
          background: ${C.surface};
          border-bottom: 0;
        }
        .mlb-desk {
          margin-top: 20px;
          display: grid;
          grid-template-columns: minmax(0, 1fr) 340px;
          gap: 20px;
          align-items: start;
        }
        .mlb-main {
          display: grid;
          grid-template-columns: minmax(0, 1fr);
          gap: 18px;
          min-width: 0;
        }
        .mlb-rail {
          display: grid;
          grid-template-columns: minmax(0, 1fr);
          gap: 16px;
          min-width: 0;
        }
        .mlb-panel {
          background: ${C.surface};
          border: 1px solid ${C.line};
          border-radius: 12px;
          padding: 18px 20px;
          box-shadow: 0 6px 22px rgba(92, 68, 42, 0.04);
          min-width: 0;
          max-width: 100%;
          box-sizing: border-box;
        }
        .mlb-grid-2 {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 16px;
        }
        .mlb-grid-3 {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 14px;
        }
        .mlb-div-grid {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 10px;
        }
        .mlb-rail-link {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          padding: 8px 0;
          border-top: 1px solid ${C.line};
          text-decoration: none;
          color: ${C.ink};
        }
        .mlb-rail-link:hover b { color: ${C.orangeText}; }
        .mlb-lb-row {
          position: relative;
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 8px;
          font-size: 12.5px;
          text-decoration: none;
          color: ${C.ink};
          padding: 6px 9px;
          border-radius: 7px;
          background: ${C.cream};
          border: 1px solid ${C.line};
          overflow: hidden;
          transition: transform 150ms cubic-bezier(0.23, 1, 0.32, 1), border-color 150ms cubic-bezier(0.23, 1, 0.32, 1), background-color 150ms ease;
        }
        .mlb-lb-row:active { transform: scale(0.985); }
        .mlb-div-card {
          position: relative;
          background: ${C.cream};
          border: 1px solid ${C.line};
          border-radius: 9px;
          padding: 10px 12px;
          text-decoration: none;
          color: ${C.ink};
          display: grid;
          gap: 4px;
          transition: transform 160ms cubic-bezier(0.23, 1, 0.32, 1), border-color 160ms cubic-bezier(0.23, 1, 0.32, 1), box-shadow 160ms cubic-bezier(0.23, 1, 0.32, 1);
        }
        .mlb-div-card:active { transform: scale(0.985); }
        .mlb-club-follow {
          position: relative;
          z-index: 2;
          display: inline-flex;
          align-items: center;
          gap: 3px;
          padding: 2px 7px;
          min-height: 24px;
          border-radius: 999px;
          border: 1px solid ${C.orangeBorder};
          background: #FFFFFF;
          color: ${C.orangeText};
          font-family: ${SANS};
          font-size: 10px;
          font-weight: 800;
          cursor: pointer;
          transition: transform 120ms cubic-bezier(0.23, 1, 0.32, 1), opacity 140ms ease, background-color 140ms ease;
        }
        .mlb-club-follow[data-on="true"] {
          background: #E3F4EC;
          border-color: #B4E2CD;
          color: #137959;
        }
        .mlb-club-follow:active { transform: scale(0.95); }
        @media (hover: hover) {
          .mlb-lb-row:hover {
            border-color: ${C.orangeBorder};
            background: #FFFFFF;
            transform: translateX(2px);
          }
          .mlb-div-card:hover {
            border-color: ${C.orangeBorder};
            box-shadow: 0 6px 18px rgba(92, 68, 42, 0.08);
            transform: translateY(-2px);
          }
          .mlb-club-follow[data-on="false"] { opacity: 0; }
          .mlb-div-card:hover .mlb-club-follow,
          .mlb-div-card:focus-within .mlb-club-follow,
          .mlb-lb-row:hover .mlb-club-follow,
          .mlb-lb-row:focus-within .mlb-club-follow {
            opacity: 1;
          }
        }
        @media (min-width: 1024px) {
          .mlb-shell { padding: 20px 28px 84px; }
        }
        @media (max-width: 1120px) {
          .mlb-desk { grid-template-columns: minmax(0, 1fr); }
          .mlb-kpi-strip { grid-template-columns: repeat(3, minmax(0, 1fr)); }
          .mlb-grid-3 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
        }
        @media (max-width: 720px) {
          .mlb-kpi-strip { grid-template-columns: repeat(2, minmax(0, 1fr)); }
          .mlb-grid-2, .mlb-grid-3 { grid-template-columns: minmax(0, 1fr); }
          .mlb-div-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
          .mlb-header-top, .mlb-panel { padding: 15px; }
          .mlb-controls { justify-content: stretch; }
          .mlb-search-wrap { max-width: none; }
        }
      `}</style>

      {hasStrip && (
        <div style={{ marginBottom: 14 }}>
          <ScoreStrip games={snap.games} />
        </div>
      )}

      {/* ELEVATED MLB LEAGUE COMMAND HEADER */}
      <header className="mlb-header-card">
        <div className="mlb-header-top">
          <div className="mlb-id-row">
            <div style={{ display: 'flex', alignItems: 'center', gap: 14, minWidth: 0 }}>
              <div
                style={{
                  width: 56,
                  height: 56,
                  borderRadius: 12,
                  background: NAVY,
                  color: '#FFFFFF',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                  boxShadow: '0 4px 14px rgba(13, 59, 102, 0.22)',
                }}
              >
                <span style={{ fontFamily: DISPLAY, fontSize: 18, fontWeight: 900, letterSpacing: '-0.03em', lineHeight: 1 }}>MLB</span>
                <span style={{ fontSize: 10, fontWeight: 800, color: '#FFD4C2', marginTop: 2 }}>{season}</span>
              </div>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 11.5, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: C.orangeText }}>
                  Major League Baseball · 30 Clubs · League Command Desk
                </div>
                <h1
                  style={{
                    margin: '2px 0 0',
                    fontFamily: DISPLAY,
                    fontSize: 'clamp(24px, 2.8vw, 36px)',
                    fontWeight: 800,
                    letterSpacing: '-0.025em',
                    lineHeight: 1.08,
                    color: C.ink,
                  }}
                >
                  MLB League Landscape
                </h1>
              </div>
            </div>

            <div className="mlb-controls">
              <div className="mlb-search-wrap">
                <PlayerSearch header sport="MLB" labLinks placeholder="Search any MLB or MiLB player…" />
              </div>

              <select
                aria-label="Jump to MLB club desk"
                defaultValue=""
                onChange={e => {
                  if (e.target.value) router.push(`/mlb/teams/${e.target.value}`)
                }}
                style={{
                  minHeight: 40,
                  padding: '0 12px',
                  borderRadius: 7,
                  border: `1px solid ${C.lineStrong}`,
                  background: C.surface,
                  color: C.ink,
                  fontFamily: SANS,
                  fontSize: 13,
                  fontWeight: 800,
                  cursor: 'pointer',
                }}
              >
                <option value="" disabled>
                  Jump to club (30)…
                </option>
                {[...MLB_TEAMS]
                  .sort((a, b) => a.name.localeCompare(b.name))
                  .map(t => (
                    <option key={t.id} value={t.slug}>
                      {t.name}
                    </option>
                  ))}
              </select>
            </div>
          </div>

          {/* 5-Tile League Baseline KPI Strip */}
          <div className="mlb-kpi-strip">
            <div className="mlb-kpi-tile">
              <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase', color: C.mute }}>Best Record</div>
              <div style={{ fontSize: 21, fontWeight: 800, color: C.orangeText, marginTop: 2 }}>
                {bestClub ? `${bestClub.abbrev} ${bestClub.w}–${bestClub.l}` : '—'}
              </div>
              <div style={{ fontSize: 11.5, color: C.mute }}>
                {bestClub ? `${bestClub.runDiff > 0 ? `+${bestClub.runDiff}` : bestClub.runDiff} RD` : 'Standings'}
              </div>
            </div>

            <div className="mlb-kpi-tile">
              <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase', color: C.mute }}>MLB Avg R / G</div>
              <div style={{ fontSize: 21, fontWeight: 800, color: C.ink, marginTop: 2 }}>{fmt2(leaguePulse?.avgRsPerG ?? null)}</div>
              <div style={{ fontSize: 11.5, color: C.mute }}>League OPS {fmt3(leaguePulse?.avgOps ?? null)}</div>
            </div>

            <div className="mlb-kpi-tile">
              <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase', color: C.mute }}>MLB Avg ERA</div>
              <div style={{ fontSize: 21, fontWeight: 800, color: NAVY, marginTop: 2 }}>{fmt2(leaguePulse?.avgEra ?? null)}</div>
              <div style={{ fontSize: 11.5, color: C.mute }}>
                SP {fmt2(leaguePulse?.avgSpEra ?? null)} · BP {fmt2(leaguePulse?.avgBpEra ?? null)}
              </div>
            </div>

            <div className="mlb-kpi-tile">
              <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase', color: C.mute }}>Avg Stolen Bases</div>
              <div style={{ fontSize: 21, fontWeight: 800, color: C.ink, marginTop: 2 }}>{leaguePulse?.avgSb ?? '—'}</div>
              <div style={{ fontSize: 11.5, color: C.mute }}>Per club · {season}</div>
            </div>

            <div className="mlb-kpi-tile">
              <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase', color: C.mute }}>Over $244M CBT</div>
              <div style={{ fontSize: 21, fontWeight: 800, color: C.orangeText, marginTop: 2 }}>
                {payClubs.length > 0 ? `${leaguePulse?.cbtOverCount ?? 0} clubs` : '—'}
              </div>
              <div style={{ fontSize: 11.5, color: C.mute }}>
                {leaguePulse?.avgPayrollM != null ? `Avg ${fmtM(leaguePulse.avgPayrollM)} gtd` : 'Verified x9lab-db'}
              </div>
            </div>
          </div>
        </div>

        {/* Integrated 7-Tab Rail */}
        <div className="mlb-header-tabs">
          <Tabs
            label="MLB league sections"
            tabs={TABS}
            value={activeTab}
            onChange={setActiveTab}
            urlSync={false}
            sticky={false}
          />
        </div>
      </header>

      {/* ASYMMETRIC 2-COLUMN WORKSPACE */}
      <div className="mlb-desk">
        <div className="mlb-main">
          <TeamTabStage activeTab={activeTab} tabOrder={TAB_IDS}>
            {/* TAB 1: OVERVIEW */}
            {activeTab === 'overview' && (
              <div className="mlb-main">
                {/* 30-Club Contender Quadrant */}
                {runRows.length > 0 && (
                  <section className="mlb-panel" aria-label="MLB contender quadrant">
                    <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'baseline', gap: '4px 12px', marginBottom: 8 }}>
                      <div>
                        <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: C.orangeText }}>
                          Run creation vs run prevention · All 30 clubs
                        </div>
                        <h2 style={{ margin: '2px 0 0', fontFamily: DISPLAY, fontSize: 20, fontWeight: 800, color: C.ink }}>
                          Who owns the league right now
                        </h2>
                      </div>
                      <span style={{ fontSize: 12, color: C.mute }}>Click any club dot to open its desk</span>
                    </div>

                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, fontSize: 11, fontWeight: 700, color: C.mute, marginBottom: 6 }}>
                      <span>Top-Right: Contenders</span>
                      <span>·</span>
                      <span>Top-Left: Pitching-first</span>
                      <span>·</span>
                      <span>Bottom-Right: Sluggers</span>
                    </div>

                    <div style={{ width: '100%', height: 285 }}>
                      <ResponsiveContainer width="100%" height="100%">
                        <ScatterChart margin={{ top: 18, right: 18, bottom: 22, left: 0 }}>
                          <CartesianGrid stroke={C.line} strokeDasharray="3 3" />
                          <XAxis
                            type="number"
                            dataKey="rsPerG"
                            domain={[rsMin, rsMax]}
                            tick={{ fontSize: 11, fill: C.mute }}
                            tickFormatter={(v: number) => v.toFixed(1)}
                            label={{ value: 'Runs Scored / Game (higher →)', position: 'insideBottom', offset: -12, fontSize: 11, fill: C.mute }}
                          />
                          <YAxis
                            type="number"
                            dataKey="raPerG"
                            reversed
                            domain={[raMin, raMax]}
                            tick={{ fontSize: 11, fill: C.mute }}
                            width={42}
                            tickFormatter={(v: number) => v.toFixed(1)}
                            label={{ value: 'Runs Allowed / G (lower ↑)', angle: -90, position: 'insideLeft', offset: 12, fontSize: 11, fill: C.mute }}
                          />
                          {leaguePulse?.avgRsPerG != null && <ReferenceLine x={leaguePulse.avgRsPerG} stroke={C.mute} strokeDasharray="4 4" />}
                          {leaguePulse?.avgRsPerG != null && <ReferenceLine y={leaguePulse.avgRsPerG} stroke={C.mute} strokeDasharray="4 4" />}
                          <Tooltip
                            cursor={{ strokeDasharray: '3 3', stroke: C.orange }}
                            content={({ active, payload }) => {
                              if (!active || !payload?.length) return null
                              const c = payload[0].payload as LeagueClubRow
                              return (
                                <div style={{ background: C.surface, border: `1px solid ${C.line}`, borderRadius: 8, padding: '8px 10px', fontSize: 12, color: C.ink }}>
                                  <div style={{ fontWeight: 800 }}>{c.name} ({c.w}–{c.l})</div>
                                  <div style={{ marginTop: 3, fontSize: 11.5 }}>
                                    RS/G: <b>{fmt2(c.rsPerG)}</b> · RA/G: <b>{fmt2(c.raPerG)}</b> · RD: <b>{c.runDiff > 0 ? `+${c.runDiff}` : c.runDiff}</b>
                                  </div>
                                  <div style={{ fontSize: 11, color: C.mute }}>OPS {fmt3(c.ops)} · ERA {fmt2(c.era)} · Click to open</div>
                                </div>
                              )
                            }}
                          />
                          <Scatter data={runRows} fill={C.orange} fillOpacity={0.86} stroke={NAVY} strokeWidth={1.2} isAnimationActive={false} style={{ cursor: 'pointer' }} onClick={openClub}>
                            <LabelList dataKey="abbrev" position="top" offset={5} style={DOT_LABEL_STYLE} />
                          </Scatter>
                        </ScatterChart>
                      </ResponsiveContainer>
                    </div>
                  </section>
                )}

                {/* 6 Division Leaders Strip */}
                {clubs.length > 0 && (
                  <section className="mlb-panel" aria-label="Division leaders">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 12 }}>
                      <div>
                        <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: C.orangeText }}>
                          Division pace
                        </div>
                        <h2 style={{ margin: '2px 0 0', fontFamily: DISPLAY, fontSize: 19, fontWeight: 800, color: C.ink }}>
                          Six division leaders
                        </h2>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveTab('standings')}
                        style={{ border: 0, background: 'transparent', fontSize: 12.5, fontWeight: 800, color: C.orangeText, cursor: 'pointer', fontFamily: SANS }}
                      >
                        Full 30-club standings →
                      </button>
                    </div>
                    <div className="mlb-div-grid">
                      {divisionGroups.map(({ division, leader, second }) => {
                        const isTracked = leader ? signedIn && followedClubs.has(leader.id) : false
                        return (
                          <Link
                            key={division}
                            href={leader ? `/mlb/teams/${leader.slug}` : '/mlb/teams'}
                            className="mlb-div-card"
                          >
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                              <span style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase', color: C.mute }}>
                                {division}
                              </span>
                              {leader && (
                                <button
                                  type="button"
                                  className="mlb-club-follow"
                                  data-on={isTracked}
                                  aria-label={isTracked ? `Following ${leader.name}` : `Follow ${leader.name}`}
                                  onClick={e => toggleFollowClub(leader.id, e)}
                                >
                                  {isTracked ? <Check size={10} aria-hidden="true" /> : <Plus size={10} aria-hidden="true" />}
                                  <span>{isTracked ? 'Tracked' : 'Follow'}</span>
                                </button>
                              )}
                            </div>
                            {leader ? (
                              <>
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontWeight: 800, fontSize: 14 }}>
                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                    <img src={teamLogoUrl(leader.id)} alt="" width={20} height={20} style={{ width: 20, height: 20, objectFit: 'contain' }} />
                                    {leader.short}
                                  </span>
                                  <b style={{ fontSize: 14, color: C.orangeText }}>{leader.w}–{leader.l}</b>
                                </div>
                                <div style={{ fontSize: 11, color: C.mute }}>
                                  RD {leader.runDiff > 0 ? `+${leader.runDiff}` : leader.runDiff}
                                  {second ? ` · 2nd: ${second.abbrev} (${second.w}–${second.l})` : ''}
                                </div>
                              </>
                            ) : (
                              <span style={{ fontSize: 12, color: C.mute }}>—</span>
                            )}
                          </Link>
                        )
                      })}
                    </div>

                    {!signedIn && (
                      <div
                        style={{
                          marginTop: 12,
                          padding: '10px 14px',
                          borderRadius: 8,
                          background: C.orangeTint,
                          border: `1px solid ${C.orangeBorder}`,
                          display: 'flex',
                          flexWrap: 'wrap',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 10,
                        }}
                      >
                        <span style={{ fontSize: 12.5, fontWeight: 700, color: C.ink }}>
                          Follow up to <b>3 clubs</b> &amp; <b>10 players</b> for post-game velocity dips, streak alerts &amp; custom watch rules.
                        </span>
                        <button
                          type="button"
                          onClick={() => openSignup('mlb_hub_division_strip')}
                          style={{
                            border: 0,
                            borderRadius: 6,
                            padding: '7px 12px',
                            background: C.orange,
                            color: '#FFFFFF',
                            fontFamily: SANS,
                            fontSize: 12,
                            fontWeight: 800,
                            cursor: 'pointer',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          Create free account →
                        </button>
                      </div>
                    )}
                  </section>
                )}

                {/* Today's Slate / Recent Games */}
                <section className="mlb-panel" aria-label="MLB schedule and scout reports">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12, marginBottom: 12, flexWrap: 'wrap' }}>
                    <div>
                      <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: C.orangeText }}>
                        {inSeason ? 'Today’s slate' : 'Look back'}
                      </div>
                      <GamesHeading lookBack={!inSeason} />
                    </div>
                    <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap' }}>
                      <Link href="/mlb/scout-reports" style={{ fontSize: 13, fontWeight: 800, color: C.orangeText, textDecoration: 'none' }}>Scout reports →</Link>
                      <Link href="/mlb/scores" style={{ fontSize: 13, fontWeight: 800, color: C.ink, textDecoration: 'none' }}>All scores →</Link>
                    </div>
                  </div>
                  {snap.games.length > 0 ? (
                    <ViewerGames games={snap.games} />
                  ) : (
                    <p style={{ margin: 0, fontSize: 14, color: C.body }}>
                      No games scheduled today. <Link href="/mlb/scores" style={{ color: C.orangeText, fontWeight: 800 }}>See recent scores →</Link>
                    </p>
                  )}
                </section>
              </div>
            )}

            {/* TAB 2: STANDINGS (6-Division Grid + Run-Diff Diverging Bars + 30-Club Table) */}
            {activeTab === 'standings' && (
              <div className="mlb-main">
                {/* 6-Division Standings Grid */}
                <section className="mlb-panel" aria-label="Six division standings">
                  <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: C.orangeText }}>
                    {season} Division Standings
                  </div>
                  <h2 style={{ margin: '2px 0 12px', fontFamily: DISPLAY, fontSize: 20, fontWeight: 800, color: C.ink }}>
                    AL &amp; NL division tables
                  </h2>
                  <div className="mlb-grid-3">
                    {divisionGroups.map(({ division, rows }) => (
                      <div key={division} style={{ background: C.cream, border: `1px solid ${C.line}`, borderRadius: 10, padding: '10px 12px' }}>
                        <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase', color: NAVY, marginBottom: 6 }}>
                          {division}
                        </div>
                        <div style={{ display: 'grid', gap: 5 }}>
                          {rows.map((c, idx) => (
                            <Link
                              key={c.id}
                              href={`/mlb/teams/${c.slug}`}
                              style={{
                                display: 'grid',
                                gridTemplateColumns: 'minmax(0, 1fr) auto 40px',
                                gap: 8,
                                alignItems: 'center',
                                fontSize: 12.5,
                                color: C.ink,
                                textDecoration: 'none',
                                padding: '4px 0',
                                borderTop: idx === 0 ? 'none' : `1px solid ${C.line}`,
                              }}
                            >
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: idx === 0 ? 800 : 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img src={teamLogoUrl(c.id)} alt="" width={16} height={16} style={{ width: 16, height: 16, objectFit: 'contain', flexShrink: 0 }} />
                                {c.short}
                              </span>
                              <span style={{ fontWeight: 800, color: idx === 0 ? C.orangeText : C.ink }}>{c.w}–{c.l}</span>
                              <span style={{ textAlign: 'right', fontSize: 11, color: c.runDiff >= 0 ? C.goodText : COOL_BLUE, fontWeight: 700 }}>
                                {c.runDiff > 0 ? `+${c.runDiff}` : c.runDiff}
                              </span>
                            </Link>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </section>

                {/* Run Differential Diverging Bars */}
                <section className="mlb-panel" aria-label="Run differential extremes">
                  <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: C.orangeText }}>
                    Run differential · Top 7 vs Bottom 7
                  </div>
                  <h2 style={{ margin: '2px 0 12px', fontFamily: DISPLAY, fontSize: 19, fontWeight: 800, color: C.ink }}>
                    Widest run differentials in MLB
                  </h2>
                  <div style={{ display: 'grid', gap: 7 }}>
                    {rdHighlights.map(c => {
                      const pos = c.runDiff >= 0
                      const wPct = Math.max(4, (Math.abs(c.runDiff) / maxAbsRd) * 50)
                      return (
                        <Link
                          key={c.id}
                          href={`/mlb/teams/${c.slug}?tab=season`}
                          style={{
                            display: 'grid',
                            gridTemplateColumns: '112px minmax(0, 1fr) 54px',
                            gap: 10,
                            alignItems: 'center',
                            textDecoration: 'none',
                            color: C.ink,
                          }}
                        >
                          <span style={{ fontSize: 12.5, fontWeight: 800, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {c.short} <span style={{ color: C.mute, fontWeight: 600, fontSize: 11 }}>({c.w}–{c.l})</span>
                          </span>
                          <div style={{ position: 'relative', height: 14, background: C.cream, border: `1px solid ${C.line}`, borderRadius: 999 }}>
                            <div style={{ position: 'absolute', left: '50%', top: 0, bottom: 0, width: 1, background: C.lineStrong }} />
                            <div
                              style={{
                                position: 'absolute',
                                top: 2,
                                bottom: 2,
                                left: pos ? '50%' : `${50 - wPct}%`,
                                width: `${wPct}%`,
                                background: pos ? C.orange : COOL_BLUE,
                                borderRadius: 999,
                              }}
                            />
                          </div>
                          <span style={{ textAlign: 'right', fontSize: 12.5, fontWeight: 800, color: pos ? C.orangeText : COOL_BLUE }}>
                            {c.runDiff > 0 ? `+${c.runDiff}` : c.runDiff}
                          </span>
                        </Link>
                      )
                    })}
                  </div>
                </section>

                {/* Filterable 30-Club Table */}
                <section className="mlb-panel" aria-label="30-club standings and metrics">
                  <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'baseline', gap: 10, marginBottom: 10 }}>
                    <h2 style={{ margin: 0, fontFamily: DISPLAY, fontSize: 19, fontWeight: 800, color: C.ink }}>
                      All 30 clubs side by side
                    </h2>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                      {(['All 30', ...DIVISIONS] as const).map(d => (
                        <button
                          key={d}
                          type="button"
                          onClick={() => setDivFilter(d)}
                          style={{
                            border: `1px solid ${divFilter === d ? C.orangeBorder : C.line}`,
                            background: divFilter === d ? C.orangeTint : C.cream,
                            color: divFilter === d ? C.orangeText : C.body,
                            fontFamily: SANS,
                            fontSize: 11.5,
                            fontWeight: 800,
                            padding: '5px 9px',
                            minHeight: 34,
                            borderRadius: 6,
                            cursor: 'pointer',
                          }}
                        >
                          {d}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div style={{ overflowX: 'auto', maxWidth: '100%' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5, minWidth: 680 }}>
                      <thead>
                        <tr style={{ textAlign: 'right' }}>
                          <th style={{ ...th, textAlign: 'left', paddingLeft: 4 }}>Club</th>
                          <th style={th}>W–L</th>
                          <th style={th}>PCT</th>
                          <th style={th}>RD</th>
                          <th style={th}>OPS</th>
                          <th style={th}>ERA</th>
                          <th style={th}>OAA</th>
                          <th style={th}>SB</th>
                          <th style={th}>Payroll</th>
                          <th style={{ ...th, paddingRight: 4 }}>Desk</th>
                        </tr>
                      </thead>
                      <tbody>
                        {boardRows.map(c => (
                          <tr key={c.id} style={{ textAlign: 'right', borderTop: `1px solid ${C.line}` }}>
                            <td style={{ textAlign: 'left', padding: '8px 6px 8px 4px', whiteSpace: 'nowrap' }}>
                              <Link href={`/mlb/teams/${c.slug}`} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontWeight: 800, color: C.ink, textDecoration: 'none' }}>
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img src={teamLogoUrl(c.id)} alt="" width={18} height={18} style={{ width: 18, height: 18, objectFit: 'contain' }} />
                                {c.name}
                              </Link>
                              <span style={{ color: C.mute, fontSize: 10.5, marginLeft: 6 }}>{c.division}</span>
                            </td>
                            <td style={{ padding: '8px 8px', fontWeight: 800, color: C.ink }}>{c.w}–{c.l}</td>
                            <td style={{ padding: '8px 8px', color: C.mute }}>{fmt3(c.pct)}</td>
                            <td style={{ padding: '8px 8px', fontWeight: 800, color: c.runDiff >= 0 ? C.orangeText : COOL_BLUE }}>
                              {c.runDiff > 0 ? `+${c.runDiff}` : c.runDiff}
                            </td>
                            <td style={{ padding: '8px 8px', color: C.body }}>{fmt3(c.ops)}</td>
                            <td style={{ padding: '8px 8px', color: C.body }}>{fmt2(c.era)}</td>
                            <td style={{ padding: '8px 8px', color: c.oaa != null && c.oaa >= 0 ? C.ink : COOL_BLUE }}>
                              {c.oaa != null ? (c.oaa > 0 ? `+${c.oaa}` : c.oaa) : '—'}
                            </td>
                            <td style={{ padding: '8px 8px', color: C.body }}>{c.sb}</td>
                            <td style={{ padding: '8px 8px', color: c.payrollM != null && c.payrollM > 244 ? C.orangeText : C.body, fontWeight: 700 }}>
                              {fmtM(c.payrollM)}
                            </td>
                            <td style={{ padding: '8px 4px 8px 6px' }}>
                              <Link href={`/mlb/teams/${c.slug}`} style={{ fontSize: 11.5, fontWeight: 800, color: C.orangeText, textDecoration: 'none' }}>
                                Open →
                              </Link>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              </div>
            )}

            {/* TAB 3: PITCHING (SP vs Bullpen Dumbbell Chart + ERA/FIP/K9 Leaders + Pitch Shape) */}
            {activeTab === 'pitching' && (
              <div className="mlb-main">
                {/* SP vs Bullpen Dumbbell Chart */}
                <section className="mlb-panel" aria-label="Rotation vs bullpen ERA dumbbell">
                  <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'baseline', gap: 8, marginBottom: 10 }}>
                    <div>
                      <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: C.orangeText }}>
                        Staff structure · Top 12 pitching staffs by ERA
                      </div>
                      <h2 style={{ margin: '2px 0 0', fontFamily: DISPLAY, fontSize: 20, fontWeight: 800, color: C.ink }}>
                        Rotation ERA vs Bullpen ERA gap
                      </h2>
                    </div>
                    <div style={{ display: 'flex', gap: 12, fontSize: 11, fontWeight: 700, color: C.mute }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                        <span style={{ width: 9, height: 9, borderRadius: '50%', background: NAVY }} /> Starter ERA
                      </span>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                        <span style={{ width: 9, height: 9, borderRadius: '50%', background: C.orange }} /> Bullpen ERA
                      </span>
                    </div>
                  </div>

                  <div style={{ display: 'grid', gap: 8 }}>
                    {pitchDumbbell.map(c => {
                      const spP = eraToPct(c.spEra as number)
                      const bpP = eraToPct(c.bpEra as number)
                      const left = Math.min(spP, bpP)
                      const width = Math.max(1.5, Math.abs(bpP - spP))
                      const mlbP = leaguePulse?.avgEra != null ? eraToPct(leaguePulse.avgEra) : null
                      return (
                        <Link
                          key={c.id}
                          href={`/mlb/teams/${c.slug}?tab=pitching`}
                          style={{
                            display: 'grid',
                            gridTemplateColumns: '116px minmax(0, 1fr) 104px',
                            gap: 10,
                            alignItems: 'center',
                            textDecoration: 'none',
                            color: C.ink,
                            padding: '4px 0',
                            borderTop: `1px solid ${C.line}`,
                          }}
                        >
                          <span style={{ fontSize: 12.5, fontWeight: 800, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {c.short} <span style={{ color: C.mute, fontWeight: 600, fontSize: 11 }}>{fmt2(c.era)}</span>
                          </span>
                          <div style={{ position: 'relative', height: 18 }}>
                            <div style={{ position: 'absolute', left: 0, right: 0, top: 8, height: 2, background: C.sand }} />
                            {mlbP != null && (
                              <div title={`MLB avg ERA ${fmt2(leaguePulse?.avgEra ?? null)}`} style={{ position: 'absolute', left: `${mlbP}%`, top: 0, bottom: 0, borderLeft: `1.5px dashed ${C.mute}` }} />
                            )}
                            <div style={{ position: 'absolute', left: `${left}%`, width: `${width}%`, top: 7, height: 4, background: C.lineStrong, borderRadius: 2 }} />
                            <div title={`SP ERA ${fmt2(c.spEra)}`} style={{ position: 'absolute', left: `${spP}%`, top: 4, width: 10, height: 10, borderRadius: '50%', background: NAVY, transform: 'translateX(-50%)', border: '1.5px solid #FFFFFF' }} />
                            <div title={`BP ERA ${fmt2(c.bpEra)}`} style={{ position: 'absolute', left: `${bpP}%`, top: 4, width: 10, height: 10, borderRadius: '50%', background: C.orange, transform: 'translateX(-50%)', border: '1.5px solid #FFFFFF' }} />
                          </div>
                          <span style={{ textAlign: 'right', fontSize: 11.5, fontWeight: 700, color: C.body }}>
                            <b style={{ color: NAVY }}>{fmt2(c.spEra)}</b> / <b style={{ color: C.orangeText }}>{fmt2(c.bpEra)}</b>
                          </span>
                        </Link>
                      )
                    })}
                  </div>
                  <div style={{ fontSize: 11, color: C.mute, marginTop: 8 }}>
                    Scale runs {dumbbellMin.toFixed(1)} (left, better) to {dumbbellMax.toFixed(1)} ERA. Dashed line marks MLB average ERA ({fmt2(leaguePulse?.avgEra ?? null)}).
                  </div>
                </section>

                {/* 3-Col Pitching Leader Boards with proportional fill bars & follow hover */}
                <div className="mlb-grid-3">
                  <section className="mlb-panel">
                    <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase', color: C.mute, marginBottom: 8 }}>Lowest Team ERA</div>
                    <div style={{ display: 'grid', gap: 6 }}>
                      {topEraClubs.map((c, i) => {
                        const isTracked = signedIn && followedClubs.has(c.id)
                        const barW = Math.max(25, 100 - i * 9)
                        return (
                          <Link key={c.id} href={`/mlb/teams/${c.slug}?tab=pitching`} className="mlb-lb-row">
                            <span aria-hidden="true" style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${barW}%`, background: i === 0 ? 'rgba(255, 87, 34, 0.11)' : 'rgba(13, 59, 102, 0.05)', pointerEvents: 'none' }} />
                            <span style={{ position: 'relative', zIndex: 1, fontWeight: 800 }}>{i + 1}. {c.short}</span>
                            <span style={{ position: 'relative', zIndex: 1, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                              <button type="button" className="mlb-club-follow" data-on={isTracked} onClick={e => toggleFollowClub(c.id, e)}>
                                {isTracked ? <Check size={10} aria-hidden="true" /> : <Plus size={10} aria-hidden="true" />}
                                <span>{isTracked ? 'Tracked' : 'Follow'}</span>
                              </button>
                              <b style={{ color: i === 0 ? C.orangeText : NAVY }}>{fmt2(c.era)}</b>
                            </span>
                          </Link>
                        )
                      })}
                    </div>
                  </section>

                  <section className="mlb-panel">
                    <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase', color: C.mute, marginBottom: 8 }}>Best Team FIP</div>
                    <div style={{ display: 'grid', gap: 6 }}>
                      {topFipClubs.map((c, i) => {
                        const isTracked = signedIn && followedClubs.has(c.id)
                        const barW = Math.max(25, 100 - i * 9)
                        return (
                          <Link key={c.id} href={`/mlb/teams/${c.slug}?tab=pitching`} className="mlb-lb-row">
                            <span aria-hidden="true" style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${barW}%`, background: i === 0 ? 'rgba(255, 87, 34, 0.11)' : 'rgba(13, 59, 102, 0.05)', pointerEvents: 'none' }} />
                            <span style={{ position: 'relative', zIndex: 1, fontWeight: 800 }}>{i + 1}. {c.short}</span>
                            <span style={{ position: 'relative', zIndex: 1, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                              <button type="button" className="mlb-club-follow" data-on={isTracked} onClick={e => toggleFollowClub(c.id, e)}>
                                {isTracked ? <Check size={10} aria-hidden="true" /> : <Plus size={10} aria-hidden="true" />}
                                <span>{isTracked ? 'Tracked' : 'Follow'}</span>
                              </button>
                              <b style={{ color: C.orangeText }}>{fmt2(c.fip)}</b>
                            </span>
                          </Link>
                        )
                      })}
                    </div>
                  </section>

                  <section className="mlb-panel">
                    <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase', color: C.mute, marginBottom: 8 }}>Highest K / 9</div>
                    <div style={{ display: 'grid', gap: 6 }}>
                      {topK9Clubs.map((c, i) => {
                        const isTracked = signedIn && followedClubs.has(c.id)
                        const barW = Math.max(25, 100 - i * 9)
                        return (
                          <Link key={c.id} href={`/mlb/teams/${c.slug}?tab=pitching`} className="mlb-lb-row">
                            <span aria-hidden="true" style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${barW}%`, background: i === 0 ? 'rgba(63, 124, 196, 0.14)' : 'rgba(13, 59, 102, 0.05)', pointerEvents: 'none' }} />
                            <span style={{ position: 'relative', zIndex: 1, fontWeight: 800 }}>{i + 1}. {c.short}</span>
                            <span style={{ position: 'relative', zIndex: 1, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                              <button type="button" className="mlb-club-follow" data-on={isTracked} onClick={e => toggleFollowClub(c.id, e)}>
                                {isTracked ? <Check size={10} aria-hidden="true" /> : <Plus size={10} aria-hidden="true" />}
                                <span>{isTracked ? 'Tracked' : 'Follow'}</span>
                              </button>
                              <b style={{ color: COOL_BLUE }}>{c.k9?.toFixed(1) ?? '—'}</b>
                            </span>
                          </Link>
                        )
                      })}
                    </div>
                  </section>
                </div>

                {snap.featured?.shapeSpotlight && <PitchShapeSnippet spotlight={snap.featured.shapeSpotlight} />}
              </div>
            )}

            {/* TAB 4: OFFENSE & RUNNING (Team OPS Bar Chart + OAA Diverging Bars + SB Efficiency Bars) */}
            {activeTab === 'offense' && (
              <div className="mlb-main">
                {/* Top 12 Team Offenses BarChart */}
                <section className="mlb-panel" aria-label="Top 12 MLB offenses by OPS">
                  <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: C.orangeText }}>
                    League Offense · Top 12 lineups by OPS
                  </div>
                  <h2 style={{ margin: '2px 0 10px', fontFamily: DISPLAY, fontSize: 20, fontWeight: 800, color: C.ink }}>
                    Most productive offenses vs MLB average ({fmt3(leaguePulse?.avgOps ?? null)})
                  </h2>
                  <div style={{ width: '100%', height: 240 }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={topOpsBars} margin={{ top: 10, right: 12, left: -12, bottom: 4 }}>
                        <CartesianGrid stroke={C.line} vertical={false} />
                        <XAxis dataKey="abbrev" tick={{ fontSize: 11, fontWeight: 800, fill: C.ink }} axisLine={{ stroke: C.line }} tickLine={false} />
                        <YAxis domain={[0.68, 'auto']} tick={{ fontSize: 11, fill: C.mute }} tickFormatter={(v: number) => fmt3(v)} axisLine={false} tickLine={false} />
                        {leaguePulse?.avgOps != null && <ReferenceLine y={leaguePulse.avgOps} stroke={NAVY} strokeDasharray="4 4" />}
                        <Tooltip
                          contentStyle={{ background: C.surface, border: `1px solid ${C.line}`, borderRadius: 8, fontSize: 12 }}
                          formatter={(val: unknown) => [fmt3(Number(val)), 'Team OPS']}
                        />
                        <Bar dataKey="ops" radius={[5, 5, 0, 0]} isAnimationActive={false}>
                          {topOpsBars.map((entry, idx) => (
                            <Cell key={entry.id} fill={idx < 4 ? C.orange : NAVY} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </section>

                <div className="mlb-grid-2">
                  {/* OAA Diverging Bars */}
                  <section className="mlb-panel" aria-label="Team OAA diverging bars">
                    <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase', color: C.mute, marginBottom: 10 }}>
                      Outs Above Average · Best 6 vs Worst 6
                    </div>
                    <div style={{ display: 'grid', gap: 7 }}>
                      {oaaHighlights.map(c => {
                        const v = c.oaa ?? 0
                        const pos = v >= 0
                        const wPct = Math.max(4, (Math.abs(v) / maxAbsOaa) * 50)
                        return (
                          <Link key={c.id} href={`/mlb/teams/${c.slug}?tab=defense`} style={{ display: 'grid', gridTemplateColumns: '92px minmax(0, 1fr) 40px', gap: 8, alignItems: 'center', textDecoration: 'none', color: C.ink }}>
                            <span style={{ fontSize: 12, fontWeight: 800, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.short}</span>
                            <div style={{ position: 'relative', height: 12, background: C.cream, border: `1px solid ${C.line}`, borderRadius: 999 }}>
                              <div style={{ position: 'absolute', left: '50%', top: 0, bottom: 0, width: 1, background: C.lineStrong }} />
                              <div style={{ position: 'absolute', top: 2, bottom: 2, left: pos ? '50%' : `${50 - wPct}%`, width: `${wPct}%`, background: pos ? C.orange : COOL_BLUE, borderRadius: 999 }} />
                            </div>
                            <span style={{ textAlign: 'right', fontSize: 12, fontWeight: 800, color: pos ? C.orangeText : COOL_BLUE }}>{v > 0 ? `+${v}` : v}</span>
                          </Link>
                        )
                      })}
                    </div>
                  </section>

                  {/* Running Game Stacked SB/CS Efficiency Bars */}
                  <section className="mlb-panel" aria-label="Top stolen base clubs">
                    <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase', color: C.mute, marginBottom: 10 }}>
                      Running Game · Top 10 Clubs (Safe vs Caught)
                    </div>
                    <div style={{ display: 'grid', gap: 7 }}>
                      {topSbClubs.map(c => {
                        const att = c.sb + c.cs
                        const totalW = (att / maxSb) * 100
                        const safeW = att > 0 ? (c.sb / att) * 100 : 100
                        return (
                          <Link key={c.id} href={`/mlb/teams/${c.slug}?tab=defense`} style={{ display: 'grid', gridTemplateColumns: '92px minmax(0, 1fr) 74px', gap: 8, alignItems: 'center', textDecoration: 'none', color: C.ink }}>
                            <span style={{ fontSize: 12, fontWeight: 800, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.short}</span>
                            <div style={{ height: 11, background: C.sand, borderRadius: 999, overflow: 'hidden' }}>
                              <div style={{ width: `${totalW}%`, height: '100%', display: 'flex' }}>
                                <div style={{ width: `${safeW}%`, height: '100%', background: NAVY }} />
                                <div style={{ width: `${100 - safeW}%`, height: '100%', background: C.orange }} />
                              </div>
                            </div>
                            <span style={{ textAlign: 'right', fontSize: 11.5, fontWeight: 800, color: C.ink }}>
                              {c.sb} <span style={{ color: C.mute, fontWeight: 600 }}>{c.sbPct != null ? `(${Math.round(c.sbPct)}%)` : ''}</span>
                            </span>
                          </Link>
                        )
                      })}
                    </div>
                  </section>
                </div>
              </div>
            )}

            {/* TAB 5: PAYROLL & CBT (Horizontal CBT Bar Chart + Over-CBT vs Efficiency + 30-Club Ledger) */}
            {activeTab === 'payroll' && (
              <div className="mlb-main">
                <section className="mlb-panel" aria-label="Top 14 MLB payrolls vs CBT">
                  <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: C.orangeText }}>
                    Verified {season} Payrolls · x9lab-db · CBT Line: $244M
                  </div>
                  <h2 style={{ margin: '2px 0 10px', fontFamily: DISPLAY, fontSize: 20, fontWeight: 800, color: C.ink }}>
                    Top 14 guaranteed payrolls vs the $244M CBT threshold
                  </h2>
                  {topPayBars.length === 0 ? (
                    <div style={{ padding: 18, borderRadius: 8, background: C.cream, color: C.mute, fontSize: 13 }}>
                      Verified payroll rows are not connected in this environment yet.
                    </div>
                  ) : (
                    <div style={{ width: '100%', height: 340 }}>
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={topPayBars} layout="vertical" margin={{ top: 6, right: 24, left: 6, bottom: 6 }}>
                          <CartesianGrid stroke={C.line} horizontal={false} />
                          <XAxis type="number" tick={{ fontSize: 11, fill: C.mute }} tickFormatter={(v: number) => `$${v}M`} axisLine={{ stroke: C.line }} tickLine={false} />
                          <YAxis type="category" dataKey="abbrev" width={42} tick={{ fontSize: 11.5, fontWeight: 800, fill: C.ink }} axisLine={false} tickLine={false} />
                          <ReferenceLine x={244} stroke={C.orangeText} strokeDasharray="4 4" label={{ value: '$244M CBT', position: 'top', fontSize: 10.5, fill: C.orangeText }} />
                          <Tooltip
                            contentStyle={{ background: C.surface, border: `1px solid ${C.line}`, borderRadius: 8, fontSize: 12 }}
                            formatter={(val: unknown) => [`$${Math.round(Number(val))}M`, 'Guaranteed Payroll']}
                          />
                          <Bar dataKey="payrollM" radius={[0, 5, 5, 0]} isAnimationActive={false}>
                            {topPayBars.map(entry => (
                              <Cell key={entry.id} fill={(entry.payrollM ?? 0) > 244 ? C.orange : NAVY} />
                            ))}
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </section>

                <div className="mlb-grid-2">
                  <section className="mlb-panel">
                    <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase', color: C.orangeText, marginBottom: 8 }}>
                      Over $244M CBT Threshold ({cbtOverClubs.length} clubs)
                    </div>
                    <div style={{ display: 'grid', gap: 7 }}>
                      {cbtOverClubs.map(c => (
                        <Link key={c.id} href={`/mlb/teams/${c.slug}?tab=contracts`} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, textDecoration: 'none', color: C.ink, padding: '7px 10px', borderRadius: 7, background: C.orangeTint, border: `1px solid ${C.orangeBorder}` }}>
                          <span style={{ fontWeight: 800 }}>{c.name} <span style={{ color: C.mute, fontWeight: 600 }}>({c.w}–{c.l})</span></span>
                          <b style={{ color: C.orangeText }}>{fmtM(c.payrollM)}</b>
                        </Link>
                      ))}
                    </div>
                  </section>

                  <section className="mlb-panel">
                    <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase', color: NAVY, marginBottom: 8 }}>
                      Lowest Dollars per Win ({season})
                    </div>
                    <div style={{ display: 'grid', gap: 7 }}>
                      {bestCostPerWin.map((c, idx) => (
                        <Link key={c.id} href={`/mlb/teams/${c.slug}?tab=contracts`} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, textDecoration: 'none', color: C.ink, padding: '7px 10px', borderRadius: 7, background: C.cream, border: `1px solid ${C.line}` }}>
                          <span style={{ fontWeight: 800 }}>{idx + 1}. {c.short} <span style={{ color: C.mute, fontWeight: 600 }}>({c.w}–{c.l})</span></span>
                          <span style={{ fontWeight: 800, color: NAVY }}>${c.costPerWinM.toFixed(2)}M / W <span style={{ color: C.mute, fontWeight: 600 }}>({fmtM(c.payrollM)})</span></span>
                        </Link>
                      ))}
                    </div>
                  </section>
                </div>
              </div>
            )}

            {/* TAB 6: FARM & MILB */}
            {activeTab === 'farm' && (
              <div className="mlb-main">
                <section className="mlb-panel" aria-label="Farm and prospect pipeline">
                  <ViewerFarm farm={{ aaa: snap.farm.aaa, aa: snap.farm.aa }} />
                  <div style={{ marginTop: 14, paddingTop: 12, borderTop: `1px solid ${C.line}`, display: 'flex', gap: 16, flexWrap: 'wrap' }}>
                    <Link href="/mlb/lab/mlb-test" style={{ fontSize: 13, fontWeight: 800, color: C.orangeText, textDecoration: 'none' }}>The MLB Test →</Link>
                    <Link href="/mlb/lab/pitch-shape?level=aaa" style={{ fontSize: 13, fontWeight: 700, color: C.ink, textDecoration: 'none' }}>AAA Pitch Shape →</Link>
                    <Link href="/mlb/lab/pitch-shape?level=fsl" style={{ fontSize: 13, fontWeight: 700, color: C.ink, textDecoration: 'none' }}>FSL Pitch Shape →</Link>
                    <Link href="/mlb/lab/pitch-shape?level=afl" style={{ fontSize: 13, fontWeight: 700, color: C.ink, textDecoration: 'none' }}>AFL Pitch Shape →</Link>
                  </div>
                </section>

                <section className="mlb-panel" aria-label="All 30 MLB affiliate pipelines">
                  <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: C.orangeText }}>
                    120 Minor League Affiliates · AAA · AA · High-A · Low-A
                  </div>
                  <h2 style={{ margin: '2px 0 12px', fontFamily: DISPLAY, fontSize: 19, fontWeight: 800, color: C.ink }}>
                    Browse affiliate desks by parent club
                  </h2>
                  <div className="mlb-grid-3">
                    {divisionGroups.map(({ division, rows }) => (
                      <div key={division} style={{ background: C.cream, border: `1px solid ${C.line}`, borderRadius: 10, padding: '10px 12px' }}>
                        <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase', color: NAVY, marginBottom: 6 }}>
                          {division}
                        </div>
                        <div style={{ display: 'grid', gap: 7 }}>
                          {rows.map(c => {
                            const affs = affiliatesForOrg(c.id)
                            return (
                              <div key={c.id} style={{ borderTop: `1px solid ${C.line}`, paddingTop: 6 }}>
                                <Link href={`/mlb/teams/${c.slug}?tab=roster`} style={{ fontSize: 12.5, fontWeight: 800, color: C.ink, textDecoration: 'none' }}>
                                  {c.short}
                                </Link>
                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 3 }}>
                                  {affs.slice(0, 4).map(a => (
                                    <Link
                                      key={a.id}
                                      href={milbTeamPath(a.id)}
                                      style={{
                                        fontSize: 10,
                                        fontWeight: 800,
                                        padding: '2px 6px',
                                        borderRadius: 4,
                                        background: a.level === 'AAA' ? C.orangeTint : C.surface,
                                        color: a.level === 'AAA' ? C.orangeText : C.body,
                                        border: `1px solid ${a.level === 'AAA' ? C.orangeBorder : C.line}`,
                                        textDecoration: 'none',
                                      }}
                                    >
                                      {a.level}
                                    </Link>
                                  ))}
                                </div>
                              </div>
                            )
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              </div>
            )}

            {/* TAB 7: NEWS & LABS */}
            {activeTab === 'news' && (
              <div className="mlb-grid-2">
                <section className="mlb-panel">
                  <XLabArticles articles={snap.articles} count={6} />
                </section>
                <div style={{ display: 'grid', gap: 16, alignContent: 'start' }}>
                  <section className="mlb-panel">
                    <LeagueNews news={snap.news} count={6} />
                  </section>
                  <section className="mlb-panel">
                    <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase', color: C.mute, marginBottom: 6 }}>
                      x9Lab Analytics Directory
                    </div>
                    {LAB_LINKS.map(item => (
                      <Link key={item.href} href={item.href} className="mlb-rail-link">
                        <span style={{ minWidth: 0 }}>
                          <b style={{ display: 'block', fontSize: 13.5 }}>{item.label}</b>
                          <span style={{ display: 'block', fontSize: 11.5, color: C.mute }}>{item.note}</span>
                        </span>
                        <span style={{ color: C.orangeText, fontWeight: 800 }}>→</span>
                      </Link>
                    ))}
                  </section>
                </div>
              </div>
            )}
          </TeamTabStage>
        </div>

        {/* PERSISTENT 4-CARD RIGHT CONTEXT RAIL */}
        <aside className="mlb-rail" aria-label="League context rail">
          <section className="mlb-panel" style={{ background: C.cream, borderColor: C.orangeBorder }}>
            <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: C.orangeText }}>
              My x9Lab Desk
            </div>
            <h3 style={{ margin: '4px 0 6px', fontSize: 17, fontWeight: 800, color: C.ink, lineHeight: 1.2 }}>
              Follow clubs, prospects &amp; pitch-shape alerts
            </h3>
            <p style={{ margin: '0 0 12px', fontSize: 13, color: C.body, lineHeight: 1.45 }}>
              Pin league charts, track 10 players &amp; 3 clubs, and set post-game watch rules. Free account.
            </p>
            <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
              <Link
                href={signupHref('mlb_league_rail')}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  minHeight: 38,
                  padding: '0 14px',
                  borderRadius: 6,
                  background: C.orange,
                  color: '#FFFFFF',
                  fontSize: 13,
                  fontWeight: 800,
                  textDecoration: 'none',
                }}
              >
                Create free account →
              </Link>
              <Link href="/pricing" style={{ fontSize: 12.5, fontWeight: 800, color: C.ink, textDecoration: 'underline', textUnderlineOffset: 3 }}>
                Plans
              </Link>
            </div>
          </section>

          <LeadersBox leaders={snap.leaders} />

          <KeyDates items={snap.key_dates} today={snap.snapshot_date} placement="rail" />

          <div className="mlb-panel">
            <XLabArticles articles={snap.articles} count={4} />
          </div>
        </aside>
      </div>
    </div>
  )
}
