'use client'

// src/components/home/HomeDeskClient.tsx
//
// Baseball-first, Savant/FanGraphs-style live stats & explanation desk.
// Flat architectural geometry: max 1px radius, light #ECE8E0 hairlines, zero drop shadows,
// zero SaaS marketing slogans, zero hidden scroll chapters. Every live visual pairs
// directly with a plain-English stat explainer + glossary anchor + inline utility hooks.

import { useState, type ReactNode } from 'react'
import Link from 'next/link'
import PlayerSearch from '@/components/PlayerSearch'
import { useAccount } from '@/components/header/useAccount'
import { openSignup } from '@/components/signup/openSignup'
import HomeRedesignPitchMap from './HomeRedesignPitchMap'
import { Headshot } from './Logo'
import { pitchColor, pitchLabel } from '@/lib/lab/pitch-meta'
import { MLB_TEAMS } from '@/lib/teams'
import { C, SANS, DISPLAY } from '@/components/team/ui'
import type { SeasonDoor } from './SeasonDoors'
import type { StripGame } from '@/lib/mlb-homepage'
import type {
  HubFarm,
  HubFeatured,
  HubGame,
  HubKeyDate,
  HubLeaders,
  HubNews,
  HubShapeSpotlight,
  SeasonPhase,
} from '@/lib/mlb-hub/types'
import type {
  RedesignArticle,
  RedesignBatterPreview,
  RedesignPitcherPreview,
  RedesignSequencePreview,
} from './HomeRedesignClient'

const NAVY = '#0D3B66'
const HAIRLINE = '#ECE8E0'
const HAIRLINE_STRONG = '#DDD7CC'
const INK_RULE = '#1A1A1A'

export type HomeDeskClientProps = {
  year: number
  seasonPhase: SeasonPhase
  doors: SeasonDoor[]
  stripGames: StripGame[]
  stripNote: string | null
  hubGames: HubGame[]
  articles: RedesignArticle[]
  news: HubNews[]
  leaders: HubLeaders
  farm: HubFarm
  keyDates: HubKeyDate[]
  shapeSpotlight: HubShapeSpotlight | null
  statOfTheDay: NonNullable<HubFeatured>['statOfTheDay']
  pitcherPreview: RedesignPitcherPreview | null
  pitcherZoneGridSlot: ReactNode
  sequencePreview: RedesignSequencePreview | null
  batterPreview: RedesignBatterPreview | null
}

const LEVELS = [
  { label: 'MLB', href: '/mlb/lab/pitch-shape' },
  { label: 'Triple-A', href: '/mlb/lab/pitch-shape?level=aaa' },
  { label: 'FSL', href: '/mlb/lab/pitch-shape?level=fsl' },
  { label: 'AFL', href: '/mlb/lab/pitch-shape?level=afl' },
  { label: 'Spring', href: '/mlb/lab/pitch-shape?level=spring' },
] as const

const ASK_QUERIES = [
  '2 out home runs in the 5th inning',
  'Juan Soto vs Yankees',
  'ERA with runners in scoring position',
  'Last grand slam in a World Series',
] as const

const STAT_GLOSSARY_HINT: Record<string, { slug: string; note: string }> = {
  HR: { slug: 'home-runs', note: 'Pair HR totals with Barrel% & xSLG to separate true power from park luck.' },
  OPS: { slug: 'ops', note: 'On-base + slugging; fast shorthand for total offensive output (MLB avg ~.715).' },
  AVG: { slug: 'batting-average', note: 'Hits / AB; pair with xwOBA to separate batted-ball quality from BABIP noise.' },
  ERA: { slug: 'era', note: 'Earned runs per 9 IP; compare with FIP/xFIP to isolate pitcher skill from defense.' },
  SO: { slug: 'strikeout-rate', note: 'Strikeouts stabilize fastest (~60 PA) and anchor reliable pitcher evaluation.' },
  K: { slug: 'strikeout-rate', note: 'Strikeouts stabilize fastest (~60 PA) and anchor reliable pitcher evaluation.' },
  WHIP: { slug: 'whip', note: 'Walks + hits per inning pitched; tracks baserunner prevention.' },
}

function fmtDate(iso: string | null): string {
  if (!iso) return ''
  return new Date(iso).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'America/New_York',
  })
}

function fmt3(v: number | null | undefined): string {
  if (v == null) return '—'
  return v.toFixed(3).replace(/^0/, '')
}

function phaseLabel(phase: SeasonPhase, year: number): string {
  if (phase === 'regular') return `${year} Regular Season`
  if (phase === 'postseason') return `${year} Postseason`
  if (phase === 'spring') return `${year} Spring Training`
  return `${year} Season Archive`
}

export default function HomeDeskClient(props: HomeDeskClientProps) {
  const {
    year,
    seasonPhase,
    doors,
    stripGames,
    stripNote,
    hubGames,
    articles,
    news,
    leaders,
    farm,
    keyDates,
    shapeSpotlight,
    statOfTheDay,
    pitcherPreview,
    pitcherZoneGridSlot,
    sequencePreview,
    batterPreview,
  } = props

  const account = useAccount()
  const isSignedIn = account.state === 'free' || account.state === 'pro'

  const leaderGroups = leaders?.groups ?? []
  const [leaderIdx, setLeaderIdx] = useState(0)
  const [farmLevel, setFarmLevel] = useState<'aaa' | 'aa'>('aaa')
  const activeLeaderGroup = leaderGroups[leaderIdx] ?? leaderGroups[0] ?? null
  const activeFarmRows = farmLevel === 'aaa' ? farm.aaa : farm.aa

  const hasStrip = stripGames.length > 0
  const scoreboardGames = hasStrip
    ? stripGames.slice(0, 10).map(g => ({
        key: String(g.gamePk),
        href: `/mlb/games/${g.slug}`,
        away: g.away.abbr,
        home: g.home.abbr,
        awayScore: g.away.score,
        homeScore: g.home.score,
        meta: g.label || g.dateLabel,
        sub: g.detail,
        live: g.state === 'live',
      }))
    : hubGames.slice(0, 8).map(g => ({
        key: String(g.gamePk),
        href: `/mlb/games/${g.slug}`,
        away: g.away.abbr,
        home: g.home.abbr,
        awayScore: g.final?.awayScore ?? null,
        homeScore: g.final?.homeScore ?? null,
        meta: g.final ? g.final.date : g.timeLabel.split('·')[0]?.trim() || 'Slate',
        sub:
          g.final?.note ||
          (g.probables.away || g.probables.home
            ? `${g.probables.away?.name.split(' ').slice(-1)[0] ?? 'TBA'} vs ${g.probables.home?.name.split(' ').slice(-1)[0] ?? 'TBA'}`
            : g.matchup_line || 'Game report'),
        live: false,
      }))

  const activeLeaderHint = activeLeaderGroup
    ? STAT_GLOSSARY_HINT[activeLeaderGroup.label.toUpperCase()] ?? null
    : null

  return (
    <div
      className="xd-root"
      style={{
        background: C.cream,
        color: C.ink,
        fontFamily: SANS,
        fontVariantNumeric: 'tabular-nums',
      }}
    >
      <style>{`
        .xd-wrap { max-width: 1400px; margin: 0 auto; padding: 0 20px; }
        .xd-score-strip {
          display: flex;
          overflow-x: auto;
          background: #FFFFFF;
          border-bottom: 1px solid ${HAIRLINE};
        }
        .xd-score-cell {
          flex: 0 0 auto;
          min-width: 148px;
          padding: 8px 12px;
          border-right: 1px solid ${HAIRLINE};
          text-decoration: none;
          color: inherit;
          display: flex;
          flex-direction: column;
          gap: 2px;
          transition: background-color 120ms ease;
        }
        .xd-score-cell:hover { background: #FAF8F3; }
        .xd-masthead {
          display: grid;
          grid-template-columns: minmax(0, 1fr) 400px;
          gap: 16px;
          align-items: center;
          padding: 14px 0;
          border-bottom: 2px solid ${INK_RULE};
        }
        .xd-search-box { width: 100%; }
        .xd-search-box input {
          height: 44px !important;
          border-radius: 1px !important;
          border: 1px solid ${HAIRLINE_STRONG} !important;
          background: #FFFFFF !important;
          font-size: 14px !important;
          color: ${C.ink} !important;
        }
        .xd-search-box input:focus {
          border-color: ${C.orange} !important;
        }
        .xd-proof-bar {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          gap: 10px 20px;
          padding: 8px 0;
          border-bottom: 1px solid ${HAIRLINE};
          font-size: 12.5px;
        }
        .xd-desk-3 {
          display: grid;
          grid-template-columns: 268px minmax(0, 1fr) 316px;
          border-bottom: 1px solid ${HAIRLINE};
          background: #FFFFFF;
          border-left: 1px solid ${HAIRLINE};
          border-right: 1px solid ${HAIRLINE};
        }
        .xd-desk-col {
          min-width: 0;
          padding: 16px 18px;
        }
        .xd-desk-col + .xd-desk-col {
          border-left: 1px solid ${HAIRLINE};
        }
        .xd-labs-3 {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          background: #FFFFFF;
          border: 1px solid ${HAIRLINE};
        }
        .xd-lab-cell {
          min-width: 0;
          padding: 18px;
          display: flex;
          flex-direction: column;
          justify-content: space-between;
        }
        .xd-lab-cell + .xd-lab-cell {
          border-left: 1px solid ${HAIRLINE};
        }
        .xd-bottom-3 {
          display: grid;
          grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr) 316px;
          background: #FFFFFF;
          border: 1px solid ${HAIRLINE};
        }
        .xd-bottom-col {
          min-width: 0;
          padding: 18px;
        }
        .xd-bottom-col + .xd-bottom-col {
          border-left: 1px solid ${HAIRLINE};
        }
        .xd-sec-head {
          display: flex;
          align-items: baseline;
          justify-content: space-between;
          gap: 12px;
          padding: 20px 0 8px;
          border-bottom: 2px solid ${INK_RULE};
          margin-bottom: 0;
        }
        .xd-row-link {
          text-decoration: none;
          color: inherit;
          transition: background-color 120ms ease;
        }
        .xd-row-link:hover { background: #FAF8F3; }
        .xd-follow-btn {
          min-height: 28px;
          padding: 2px 8px;
          font-size: 11px;
          font-weight: 700;
          border: 1px solid ${HAIRLINE_STRONG};
          background: #FFFFFF;
          color: ${C.body};
          cursor: pointer;
          white-space: nowrap;
        }
        .xd-follow-btn:hover {
          border-color: ${C.orange};
          color: ${C.orangeText};
          background: ${C.orangeTint};
        }
        .xd-tab-btn {
          padding: 6px 10px;
          min-height: 34px;
          font-size: 11.5px;
          font-weight: 800;
          letter-spacing: 0.04em;
          border: none;
          border-bottom: 2px solid transparent;
          background: transparent;
          color: ${C.mute};
          cursor: pointer;
          white-space: nowrap;
        }
        .xd-tab-btn[data-active="true"] {
          color: ${C.ink};
          border-bottom-color: ${C.orange};
        }
        .xd-club-grid {
          display: grid;
          grid-template-columns: repeat(5, minmax(0, 1fr));
          border-top: 1px solid ${HAIRLINE};
          border-left: 1px solid ${HAIRLINE};
        }
        .xd-club-cell {
          display: flex;
          align-items: center;
          justify-content: center;
          min-height: 36px;
          font-size: 11.5px;
          font-weight: 800;
          letter-spacing: 0.03em;
          color: ${C.ink};
          text-decoration: none;
          border-right: 1px solid ${HAIRLINE};
          border-bottom: 1px solid ${HAIRLINE};
          background: #FFFFFF;
        }
        .xd-club-cell:hover {
          background: ${C.orangeTint};
          color: ${C.orangeText};
        }
        @media (max-width: 1140px) {
          .xd-desk-3 { grid-template-columns: minmax(0, 1fr) 310px; }
          .xd-desk-doors {
            grid-column: 1 / -1;
            border-bottom: 1px solid ${HAIRLINE};
          }
          .xd-desk-col + .xd-desk-col { border-left: none; }
          .xd-desk-leaders { border-left: 1px solid ${HAIRLINE} !important; }
          .xd-bottom-3 { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); }
          .xd-bottom-clubs {
            grid-column: 1 / -1;
            border-left: none !important;
            border-top: 1px solid ${HAIRLINE};
          }
        }
        @media (max-width: 900px) {
          .xd-masthead { grid-template-columns: minmax(0, 1fr); gap: 10px; }
          .xd-desk-3 { grid-template-columns: minmax(0, 1fr); }
          .xd-desk-leaders { border-left: none !important; border-top: 1px solid ${HAIRLINE}; }
          .xd-labs-3 { grid-template-columns: minmax(0, 1fr); }
          .xd-lab-cell + .xd-lab-cell { border-left: none; border-top: 1px solid ${HAIRLINE}; }
          .xd-bottom-3 { grid-template-columns: minmax(0, 1fr); }
          .xd-bottom-col + .xd-bottom-col { border-left: none; border-top: 1px solid ${HAIRLINE}; }
        }
        @media (max-width: 600px) {
          .xd-wrap { padding: 0 12px; }
          .xd-club-grid { grid-template-columns: repeat(5, minmax(0, 1fr)); }
          .xd-follow-btn { min-height: 36px; }
        }
      `}</style>

      {/* ══════════════════════════════════════════════════════════════════
          BAND 1A — LIVE SCOREBOARD / SLATE STRIP
          ══════════════════════════════════════════════════════════════════ */}
      {scoreboardGames.length > 0 && (
        <div className="xd-score-strip" aria-label="MLB scoreboard and recent games">
          <div
            style={{
              flex: '0 0 auto',
              padding: '8px 14px',
              borderRight: `1px solid ${HAIRLINE}`,
              background: C.cream,
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'center',
            }}
          >
            <span style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.1em', textTransform: 'uppercase', color: C.orangeText }}>
              {hasStrip ? 'MLB Slate' : 'Recent MLB'}
            </span>
            <span style={{ fontSize: 11, color: C.mute, whiteSpace: 'nowrap' }}>
              {stripNote || phaseLabel(seasonPhase, year)}
            </span>
          </div>
          {scoreboardGames.map(g => (
            <Link key={g.key} href={g.href} className="xd-score-cell">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <span style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase', color: g.live ? C.orangeText : C.mute }}>
                  {g.live ? 'LIVE' : g.meta}
                </span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, fontWeight: 800, color: C.ink }}>
                <span>{g.away}</span>
                <span>{g.awayScore != null ? g.awayScore : '—'}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, fontWeight: 800, color: C.ink }}>
                <span>{g.home}</span>
                <span>{g.homeScore != null ? g.homeScore : '—'}</span>
              </div>
              <div style={{ fontSize: 10.5, color: C.mute, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 150 }}>
                {g.sub}
              </div>
            </Link>
          ))}
        </div>
      )}

      <div className="xd-wrap">
        {/* ════════════════════════════════════════════════════════════════
            BAND 1B — UTILITY MASTHEAD + INSTANT PLAYER / CLUB SEARCH
            ════════════════════════════════════════════════════════════════ */}
        <header className="xd-masthead">
          <div style={{ minWidth: 0 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: '4px 12px' }}>
              <h1
                style={{
                  margin: 0,
                  fontFamily: DISPLAY,
                  fontSize: 'clamp(22px, 2.2vw, 28px)',
                  fontWeight: 900,
                  letterSpacing: '-0.025em',
                  lineHeight: 1.1,
                  color: C.ink,
                }}
              >
                MLB &amp; MiLB Statcast Desk
              </h1>
              <span style={{ fontSize: 12.5, color: C.mute, fontWeight: 600 }}>
                {phaseLabel(seasonPhase, year)} · Pitch physics, strike zones, and batted-ball metrics explained in plain English
              </span>
            </div>
            <nav
              aria-label="Tracked levels and tools"
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                gap: '6px 14px',
                marginTop: 7,
                fontSize: 12,
                fontWeight: 700,
              }}
            >
              <span style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: C.faint }}>
                Tracked:
              </span>
              {LEVELS.map(lv => (
                <Link key={lv.label} href={lv.href} style={{ color: C.body, textDecoration: 'none' }}>
                  {lv.label}
                </Link>
              ))}
              <span style={{ color: HAIRLINE_STRONG }}>|</span>
              <Link href="/mlb" style={{ color: C.orangeText, textDecoration: 'none', fontWeight: 800 }}>
                League Hub
              </Link>
              <Link href="/mlb/stats" style={{ color: NAVY, textDecoration: 'none', fontWeight: 800 }}>
                Leaderboards
              </Link>
              <Link href="/mlb/glossary" style={{ color: C.body, textDecoration: 'none' }}>
                Stat Glossary
              </Link>
              <Link href="/ask" style={{ color: C.body, textDecoration: 'none' }}>
                Ask the Stats
              </Link>
            </nav>
          </div>

          <div className="xd-search-box">
            <PlayerSearch
              placeholder="Search any MLB / MiLB player or 30 clubs (e.g. Wheeler, Soto, Phillies)…"
            />
          </div>
        </header>

        {/* ════════════════════════════════════════════════════════════════
            DAILY STATCAST PROOF BAR (Hardest Hit + Longest HR when present)
            ════════════════════════════════════════════════════════════════ */}
        {statOfTheDay && (statOfTheDay.hardest || statOfTheDay.longestHr) && (
          <div className="xd-proof-bar">
            <span style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.09em', textTransform: 'uppercase', color: C.orangeText }}>
              Statcast Proof · {statOfTheDay.date}
            </span>
            {statOfTheDay.hardest && (
              <Link
                href={`/mlb/players/${statOfTheDay.hardest.batterId}`}
                style={{ color: C.ink, textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 6 }}
              >
                <span style={{ color: C.mute }}>Hardest hit:</span>
                <b style={{ color: C.orangeText }}>{statOfTheDay.hardest.mph.toFixed(1)} mph</b>
                <span>
                  {statOfTheDay.hardest.batter} ({statOfTheDay.hardest.team})
                  {statOfTheDay.hardest.feet ? ` · ${statOfTheDay.hardest.feet} ft` : ''}
                </span>
              </Link>
            )}
            {statOfTheDay.longestHr && (
              <Link
                href={`/mlb/players/${statOfTheDay.longestHr.batterId}`}
                style={{ color: C.ink, textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 6 }}
              >
                <span style={{ color: C.mute }}>Longest HR:</span>
                <b style={{ color: NAVY }}>{statOfTheDay.longestHr.feet} ft</b>
                <span>
                  {statOfTheDay.longestHr.batter} ({statOfTheDay.longestHr.team})
                  {statOfTheDay.longestHr.mph ? ` · ${statOfTheDay.longestHr.mph.toFixed(1)} mph EV` : ''}
                </span>
              </Link>
            )}
            <span style={{ marginLeft: 'auto', fontSize: 11.5, color: C.faint }}>
              {statOfTheDay.n.toLocaleString()} tracked pitches · {statOfTheDay.games} games
            </span>
          </div>
        )}

        {/* ════════════════════════════════════════════════════════════════
            BAND 2 — ABOVE-THE-FOLD 3-COLUMN DATA DESK
            Col 1: Season Pace Doors | Col 2: Live Pitch Shape Map + Explainer | Col 3: Live Leaders + Key Dates
            ════════════════════════════════════════════════════════════════ */}
        <section aria-label="Live MLB data desk" className="xd-desk-3" style={{ marginTop: 14 }}>
          {/* Col 1: Season Leaders / Doors */}
          <div className="xd-desk-col xd-desk-doors">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 10, paddingBottom: 6, borderBottom: `1px solid ${HAIRLINE}` }}>
              <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.09em', textTransform: 'uppercase', color: C.ink }}>
                {year} Pace Leaders
              </span>
              <Link href="/mlb/stats" style={{ fontSize: 11.5, fontWeight: 700, color: C.orangeText, textDecoration: 'none' }}>
                All boards →
              </Link>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column' }}>
              {doors.map((d, idx) => (
                <div
                  key={d.label}
                  style={{
                    padding: '10px 0',
                    borderBottom: idx < doors.length - 1 ? `1px solid ${HAIRLINE}` : 'none',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 4 }}>
                    <Link
                      href={d.boardHref}
                      style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: C.mute, textDecoration: 'none' }}
                    >
                      {d.label}
                    </Link>
                    <Link
                      href={d.boardHref}
                      style={{ fontSize: 22, fontWeight: 900, letterSpacing: '-0.02em', lineHeight: 1, color: C.ink, textDecoration: 'none' }}
                    >
                      {d.value}
                    </Link>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                    <Link
                      href={d.personHref}
                      style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, textDecoration: 'none', color: C.ink }}
                    >
                      <Headshot id={d.personId} name={d.name} size={26} />
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: 13, fontWeight: 800, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {d.name}
                        </div>
                        <div style={{ fontSize: 11, color: C.mute }}>{d.team}</div>
                      </div>
                    </Link>
                    {!isSignedIn && (
                      <button
                        type="button"
                        className="xd-follow-btn"
                        onClick={() => openSignup('home_follow_player')}
                        aria-label={`Follow ${d.name}`}
                      >
                        + Follow
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <div style={{ marginTop: 12, paddingTop: 10, borderTop: `1px solid ${HAIRLINE}`, fontSize: 11.5, color: C.mute, lineHeight: 1.45 }}>
              Click any player to open his full Statcast lab, or click the stat number to inspect the full league leaderboard with MLB percentiles.
            </div>
          </div>

          {/* Col 2: Center Hero — Live Pitch Shape Heatmap + Plain-English Explainer */}
          <div className="xd-desk-col">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 10, marginBottom: 10, paddingBottom: 6, borderBottom: `1px solid ${HAIRLINE}` }}>
              <div>
                <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.09em', textTransform: 'uppercase', color: C.orangeText }}>
                  Live Pitch Physics
                </span>
                <span style={{ fontSize: 12, color: C.mute, marginLeft: 8 }}>
                  League whiff-rate surface · Arm-side HB vs Induced Vertical Break
                </span>
              </div>
              <Link href="/mlb/lab/pitch-shape" style={{ fontSize: 12, fontWeight: 800, color: C.orangeText, textDecoration: 'none', whiteSpace: 'nowrap' }}>
                Pitch Shape Lab →
              </Link>
            </div>

            {shapeSpotlight ? (
              <>
                <HomeRedesignPitchMap spotlight={shapeSpotlight} />
                {/* Inline Stat Explainer Rail */}
                <div
                  style={{
                    marginTop: 12,
                    padding: '10px 12px',
                    background: C.cream,
                    border: `1px solid ${HAIRLINE}`,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 6,
                  }}
                >
                  <div style={{ fontSize: 12.5, color: C.body, lineHeight: 1.5 }}>
                    <b style={{ color: C.ink }}>How to read this chart:</b>{' '}
                    <b>IVB</b> measures vertical &ldquo;rise&rdquo; resisting gravity; <b>HB</b> measures arm-side run.
                    Warmer red cells mark movement shapes where MLB hitters swing and miss most often across{' '}
                    <b>{shapeSpotlight.map.leagueSwings.toLocaleString()}</b> league swings.
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '4px 14px', fontSize: 11.5, fontWeight: 700 }}>
                    <Link href="/mlb/glossary#induced-vertical-break" style={{ color: NAVY, textDecoration: 'none' }}>
                      What is IVB / Pitch Shape? →
                    </Link>
                    <Link href={`/mlb/players/${shapeSpotlight.pitcherId}`} style={{ color: C.ink, textDecoration: 'none' }}>
                      Open {shapeSpotlight.name} profile →
                    </Link>
                    {!isSignedIn && (
                      <button
                        type="button"
                        onClick={() => openSignup('home_watch_rule')}
                        style={{
                          marginLeft: 'auto',
                          border: 'none',
                          background: 'transparent',
                          padding: 0,
                          color: C.orangeText,
                          fontSize: 11.5,
                          fontWeight: 800,
                          cursor: 'pointer',
                        }}
                      >
                        Watch shape changes (Free) →
                      </button>
                    )}
                  </div>
                </div>
              </>
            ) : (
              <div style={{ padding: '24px 0', fontSize: 13.5, color: C.mute }}>
                Live pitch-shape surface loads from Statcast movement tables.{' '}
                <Link href="/mlb/lab/pitch-shape" style={{ color: C.orangeText, fontWeight: 700 }}>
                  Open Pitch Shape Lab →
                </Link>
              </div>
            )}
          </div>

          {/* Col 3: Compact Tabbed League Leaders + Key Dates */}
          <div className="xd-desk-col xd-desk-leaders">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 6, paddingBottom: 6, borderBottom: `1px solid ${HAIRLINE}` }}>
              <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.09em', textTransform: 'uppercase', color: C.ink }}>
                {leaders?.season ?? year} League Leaders
              </span>
              <Link href="/mlb/stats" style={{ fontSize: 11.5, fontWeight: 700, color: C.orangeText, textDecoration: 'none' }}>
                Full Top 100 →
              </Link>
            </div>

            {leaderGroups.length > 0 ? (
              <>
                <div
                  role="tablist"
                  aria-label="Leader categories"
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: 2,
                    borderBottom: `1px solid ${HAIRLINE}`,
                    marginBottom: 8,
                  }}
                >
                  {leaderGroups.slice(0, 6).map((grp, i) => (
                    <button
                      key={grp.label}
                      type="button"
                      role="tab"
                      aria-selected={i === leaderIdx}
                      data-active={i === leaderIdx ? 'true' : 'false'}
                      className="xd-tab-btn"
                      onClick={() => setLeaderIdx(i)}
                    >
                      {grp.label}
                    </button>
                  ))}
                </div>

                {activeLeaderGroup && (
                  <>
                    <div style={{ display: 'flex', flexDirection: 'column' }}>
                      {activeLeaderGroup.rows.slice(0, 5).map((row, rIdx) => (
                        <div
                          key={`${row.id}-${rIdx}`}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 8,
                            padding: '7px 0',
                            borderBottom: `1px solid ${HAIRLINE}`,
                            fontSize: 12.5,
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                            <span style={{ width: 14, fontSize: 11, fontWeight: 800, color: rIdx === 0 ? C.orangeText : C.faint }}>
                              {rIdx + 1}
                            </span>
                            <Headshot id={row.id} name={row.name} size={22} />
                            <Link
                              href={`/mlb/players/${row.id}`}
                              style={{
                                fontWeight: 800,
                                color: C.ink,
                                textDecoration: 'none',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {row.name}
                            </Link>
                            <span style={{ fontSize: 11, color: C.mute, flexShrink: 0 }}>{row.team}</span>
                          </div>
                          <b style={{ fontSize: 13.5, color: rIdx === 0 ? C.orangeText : C.ink, flexShrink: 0 }}>
                            {row.value}
                          </b>
                        </div>
                      ))}
                    </div>

                    {activeLeaderHint && (
                      <div style={{ marginTop: 8, fontSize: 11.5, color: C.mute, lineHeight: 1.45 }}>
                        <b style={{ color: C.ink }}>{activeLeaderGroup.label}:</b> {activeLeaderHint.note}{' '}
                        <Link href={`/mlb/glossary#${activeLeaderHint.slug}`} style={{ color: NAVY, fontWeight: 700, textDecoration: 'none' }}>
                          Glossary →
                        </Link>
                      </div>
                    )}
                  </>
                )}
              </>
            ) : (
              <div style={{ fontSize: 12.5, color: C.mute, padding: '12px 0' }}>
                Open{' '}
                <Link href="/mlb/stats" style={{ color: C.orangeText, fontWeight: 700 }}>
                  MLB Leaderboards →
                </Link>
              </div>
            )}

            {/* Key MLB Dates */}
            {keyDates.length > 0 && (
              <div style={{ marginTop: 14, paddingTop: 12, borderTop: `1px solid ${HAIRLINE}` }}>
                <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.09em', textTransform: 'uppercase', color: C.mute, marginBottom: 6 }}>
                  MLB Calendar
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                  {keyDates.slice(0, 4).map(kd => (
                    <div key={`${kd.date}-${kd.label}`} style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: 12 }}>
                      <span style={{ fontWeight: kd.star ? 800 : 600, color: C.ink, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {kd.label}
                      </span>
                      <span style={{ color: C.mute, flexShrink: 0 }}>{kd.date}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>

        {/* ════════════════════════════════════════════════════════════════
            BAND 3 — ALL 3 LIVE STATCAST LABS EXPOSED SIDE-BY-SIDE
            No scroll gimmicks: Location, Sequencing, Contact Quality + plain-English explainers
            ════════════════════════════════════════════════════════════════ */}
        <div className="xd-sec-head">
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: '4px 12px' }}>
            <h2 style={{ margin: 0, fontFamily: DISPLAY, fontSize: 17, fontWeight: 900, letterSpacing: '-0.015em', color: C.ink }}>
              Live Statcast Labs — Metrics Explained in Context
            </h2>
            <span style={{ fontSize: 12.5, color: C.mute }}>
              Real catcher&apos;s-view strike zones, 0-0 pitch plans, and batted-ball xwOBA heatmaps
            </span>
          </div>
          <Link href="/how-it-works" style={{ fontSize: 12, fontWeight: 800, color: NAVY, textDecoration: 'none', whiteSpace: 'nowrap' }}>
            Methodology &amp; Sample Rules →
          </Link>
        </div>

        <section aria-label="Live Statcast labs" className="xd-labs-3">
          {/* Lab 1: Pitcher 9-Zone Location */}
          <article className="xd-lab-cell">
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8, marginBottom: 10 }}>
                <div>
                  <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.09em', textTransform: 'uppercase', color: C.orangeText }}>
                    Pitching Lab · Strike Zone
                  </div>
                  <div style={{ fontSize: 15, fontWeight: 900, color: C.ink, marginTop: 2 }}>
                    {pitcherPreview ? `${pitcherPreview.name} (${pitcherPreview.team ?? 'MLB'})` : 'Catcher’s-View 9-Zone'}
                  </div>
                </div>
                {pitcherPreview && (
                  <span style={{ fontSize: 11.5, color: C.mute, whiteSpace: 'nowrap' }}>
                    n = {pitcherPreview.totalPitches.toLocaleString()}
                  </span>
                )}
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 12 }}>
                <div style={{ flexShrink: 0 }}>{pitcherZoneGridSlot}</div>
                {pitcherPreview && (
                  <div style={{ fontSize: 12.5, color: C.body, lineHeight: 1.5 }}>
                    <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: C.mute }}>
                      Most Attacked Zone
                    </div>
                    <div style={{ fontSize: 15, fontWeight: 900, color: C.ink, marginTop: 2 }}>
                      {pitcherPreview.spotName}
                    </div>
                    {pitcherPreview.spotUsage != null && (
                      <div style={{ fontSize: 12.5, fontWeight: 800, color: C.orangeText, marginTop: 2 }}>
                        {pitcherPreview.spotUsage.toFixed(1)}% of pitches
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div style={{ paddingTop: 10, borderTop: `1px solid ${HAIRLINE}` }}>
              <p style={{ margin: '0 0 8px', fontSize: 12, color: C.body, lineHeight: 1.5 }}>
                <b style={{ color: C.ink }}>Why it matters:</b> Darker cells show where an arm lives inside the 9-zone grid. Pair command location with whiff rate to separate pitch execution from luck.
              </p>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, fontWeight: 800 }}>
                <Link href="/mlb/glossary#zone-rate" style={{ color: NAVY, textDecoration: 'none' }}>
                  What is Zone%? →
                </Link>
                <Link href={pitcherPreview?.href ?? '/mlb/lab/pitching-lab'} style={{ color: C.orangeText, textDecoration: 'none' }}>
                  Open Pitching Lab →
                </Link>
              </div>
            </div>
          </article>

          {/* Lab 2: 0-0 Count Sequencing */}
          <article className="xd-lab-cell">
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8, marginBottom: 10 }}>
                <div>
                  <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.09em', textTransform: 'uppercase', color: NAVY }}>
                    Sequencing · Count Plan
                  </div>
                  <div style={{ fontSize: 15, fontWeight: 900, color: C.ink, marginTop: 2 }}>
                    {sequencePreview ? `${sequencePreview.name} · 0-0 Mix` : 'First-Pitch Sequencing'}
                  </div>
                </div>
                {sequencePreview && (
                  <span style={{ fontSize: 11.5, color: C.mute, whiteSpace: 'nowrap' }}>
                    {sequencePreview.total} first pitches
                  </span>
                )}
              </div>

              {sequencePreview ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 9, marginBottom: 14 }}>
                  {sequencePreview.pitches.slice(0, 5).map(m => (
                    <div key={m.code} style={{ display: 'grid', gridTemplateColumns: '96px minmax(0, 1fr) 44px', alignItems: 'center', gap: 8, fontSize: 12 }}>
                      <span style={{ fontWeight: 800, color: C.ink, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {pitchLabel(m.code)}
                      </span>
                      <div style={{ height: 10, background: C.cream, border: `1px solid ${HAIRLINE}` }}>
                        <div style={{ width: `${Math.min(100, m.pct)}%`, height: '100%', background: pitchColor(m.code) }} />
                      </div>
                      <b style={{ textAlign: 'right', color: C.ink }}>{m.pct.toFixed(1)}%</b>
                    </div>
                  ))}
                </div>
              ) : (
                <div style={{ fontSize: 12.5, color: C.mute, padding: '16px 0' }}>
                  Count-by-count sequencing loads from Statcast pitch logs.
                </div>
              )}
            </div>

            <div style={{ paddingTop: 10, borderTop: `1px solid ${HAIRLINE}` }}>
              <p style={{ margin: '0 0 8px', fontSize: 12, color: C.body, lineHeight: 1.5 }}>
                <b style={{ color: C.ink }}>Why it matters:</b> Getting ahead 0-1 drops MLB hitter wOBA by ~100 points. 0-0 pitch mix reveals how a pitcher earns strike one before expanding the zone.
              </p>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, fontWeight: 800 }}>
                <Link href="/mlb/glossary#csw" style={{ color: NAVY, textDecoration: 'none' }}>
                  What is CSW%? →
                </Link>
                <Link href={sequencePreview?.href ?? '/mlb/lab/pitching-lab'} style={{ color: C.orangeText, textDecoration: 'none' }}>
                  Inspect Count Splits →
                </Link>
              </div>
            </div>
          </article>

          {/* Lab 3: Batter 9-Zone xwOBA */}
          <article className="xd-lab-cell">
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8, marginBottom: 10 }}>
                <div>
                  <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.09em', textTransform: 'uppercase', color: C.orangeText }}>
                    Batting Lab · Contact Quality
                  </div>
                  <div style={{ fontSize: 15, fontWeight: 900, color: C.ink, marginTop: 2 }}>
                    {batterPreview ? `${batterPreview.name} · 9-Zone xwOBA` : '9-Zone xwOBA Map'}
                  </div>
                </div>
                {batterPreview && (
                  <span style={{ fontSize: 11.5, color: C.mute, whiteSpace: 'nowrap' }}>
                    n ≥ 30 / cell
                  </span>
                )}
              </div>

              {batterPreview ? (
                <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 12 }}>
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(3, 52px)',
                      gridTemplateRows: 'repeat(3, 44px)',
                      gap: 2,
                      flexShrink: 0,
                      border: `1px solid ${INK_RULE}`,
                      padding: 2,
                      background: '#FFFFFF',
                    }}
                  >
                    {batterPreview.cells.map(cell => (
                      <div
                        key={cell.key}
                        className={cell.className ?? 'bg-stone-100'}
                        style={{
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontSize: 11.5,
                          fontWeight: 900,
                          color: C.ink,
                        }}
                      >
                        <span>{fmt3(cell.xwoba)}</span>
                        <span style={{ fontSize: 9, fontWeight: 600, opacity: 0.7 }}>{cell.pitches}p</span>
                      </div>
                    ))}
                  </div>
                  <div style={{ fontSize: 12, color: C.body, lineHeight: 1.5, minWidth: 0 }}>
                    {batterPreview.spotName && (
                      <div style={{ marginBottom: 6 }}>
                        <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: C.orangeText }}>
                          Hot Zone
                        </div>
                        <div style={{ fontWeight: 800, color: C.ink }}>
                          {batterPreview.spotName} · {fmt3(batterPreview.spotXwoba)}
                        </div>
                      </div>
                    )}
                    {batterPreview.coldSpotName && (
                      <div>
                        <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: NAVY }}>
                          Cold Zone
                        </div>
                        <div style={{ fontWeight: 800, color: C.ink }}>
                          {batterPreview.coldSpotName} · {fmt3(batterPreview.coldSpotXwoba)}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div style={{ fontSize: 12.5, color: C.mute, padding: '16px 0' }}>
                  Batter 9-zone xwOBA heatmaps load from Statcast batted-ball events.
                </div>
              )}
            </div>

            <div style={{ paddingTop: 10, borderTop: `1px solid ${HAIRLINE}` }}>
              <p style={{ margin: '0 0 8px', fontSize: 12, color: C.body, lineHeight: 1.5 }}>
                <b style={{ color: C.ink }}>Why xwOBA beats AVG:</b> Grades exit velocity and launch angle before defense (MLB avg ≈ .315). Blank cells enforce the 30-pitch sample floor.
              </p>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, fontWeight: 800 }}>
                <Link href="/mlb/glossary#xwoba" style={{ color: NAVY, textDecoration: 'none' }}>
                  What is xwOBA? →
                </Link>
                <Link href={batterPreview?.href ?? '/mlb/lab/batting-lab'} style={{ color: C.orangeText, textDecoration: 'none' }}>
                  Open Batting Lab →
                </Link>
              </div>
            </div>
          </article>
        </section>

        {/* ════════════════════════════════════════════════════════════════
            BAND 4 — EDITORIAL DESK, FARM WATCH + WIRE, 30-CLUB DIRECTORY
            ════════════════════════════════════════════════════════════════ */}
        <div className="xd-sec-head">
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: '4px 12px' }}>
            <h2 style={{ margin: 0, fontFamily: DISPLAY, fontSize: 17, fontWeight: 900, letterSpacing: '-0.015em', color: C.ink }}>
              Analysis, Minor League Watch &amp; All 30 Clubs
            </h2>
            <span style={{ fontSize: 12.5, color: C.mute }}>
              Daily research notes, Triple-A / Double-A risers, and direct club front-office desks
            </span>
          </div>
          <Link href="/articles" style={{ fontSize: 12, fontWeight: 800, color: C.orangeText, textDecoration: 'none', whiteSpace: 'nowrap' }}>
            All Articles →
          </Link>
        </div>

        <section aria-label="Editorial, farm watch, and 30 club desks" className="xd-bottom-3">
          {/* Col 1: Latest x9Lab Editorial Articles */}
          <div className="xd-bottom-col">
            <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.09em', textTransform: 'uppercase', color: C.ink, paddingBottom: 8, borderBottom: `1px solid ${HAIRLINE}`, marginBottom: 12 }}>
              Latest Breakdowns
            </div>

            {articles.length > 0 ? (
              <>
                {/* Lead Story */}
                <Link
                  href={`/articles/${articles[0].slug}`}
                  style={{ display: 'block', textDecoration: 'none', color: 'inherit', paddingBottom: 14, borderBottom: `1px solid ${HAIRLINE}` }}
                >
                  {articles[0].hero_image && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={articles[0].hero_image}
                      alt={articles[0].title}
                      style={{
                        width: '100%',
                        height: 175,
                        objectFit: 'cover',
                        display: 'block',
                        border: `1px solid ${HAIRLINE}`,
                        marginBottom: 10,
                      }}
                    />
                  )}
                  <div style={{ fontSize: 11, fontWeight: 700, color: C.orangeText, marginBottom: 4 }}>
                    {fmtDate(articles[0].published_at)}
                    {articles[0].author ? ` · ${articles[0].author}` : ''}
                  </div>
                  <h3 style={{ margin: 0, fontSize: 18, fontWeight: 900, lineHeight: 1.25, letterSpacing: '-0.015em', color: C.ink }}>
                    {articles[0].title}
                  </h3>
                  {articles[0].excerpt && (
                    <p style={{ margin: '6px 0 0', fontSize: 13, color: C.body, lineHeight: 1.5 }}>
                      {articles[0].excerpt}
                    </p>
                  )}
                </Link>

                {/* Secondary Headlines */}
                <div style={{ display: 'flex', flexDirection: 'column' }}>
                  {articles.slice(1, 5).map(art => (
                    <Link
                      key={art.id}
                      href={`/articles/${art.slug}`}
                      className="xd-row-link"
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'baseline',
                        gap: 12,
                        padding: '10px 4px',
                        borderBottom: `1px solid ${HAIRLINE}`,
                      }}
                    >
                      <span style={{ fontSize: 13.5, fontWeight: 800, color: C.ink, lineHeight: 1.35 }}>
                        {art.title}
                      </span>
                      <span style={{ fontSize: 11, color: C.mute, flexShrink: 0 }}>
                        {fmtDate(art.published_at)}
                      </span>
                    </Link>
                  ))}
                </div>
              </>
            ) : (
              <div style={{ fontSize: 13, color: C.mute }}>
                Editorial research articles publish at{' '}
                <Link href="/articles" style={{ color: C.orangeText, fontWeight: 700 }}>/articles</Link>.
              </div>
            )}
          </div>

          {/* Col 2: Farm Watch (AAA / AA) + MLB Wire */}
          <div className="xd-bottom-col">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: 6, borderBottom: `1px solid ${HAIRLINE}`, marginBottom: 8 }}>
              <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.09em', textTransform: 'uppercase', color: NAVY }}>
                Farm Watch · OPS Leaders
              </span>
              <div style={{ display: 'flex', gap: 4 }}>
                <button
                  type="button"
                  className="xd-tab-btn"
                  data-active={farmLevel === 'aaa' ? 'true' : 'false'}
                  onClick={() => setFarmLevel('aaa')}
                  style={{ minHeight: 26, padding: '2px 8px' }}
                >
                  AAA
                </button>
                <button
                  type="button"
                  className="xd-tab-btn"
                  data-active={farmLevel === 'aa' ? 'true' : 'false'}
                  onClick={() => setFarmLevel('aa')}
                  style={{ minHeight: 26, padding: '2px 8px' }}
                >
                  AA
                </button>
              </div>
            </div>

            {activeFarmRows.length > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', marginBottom: 14 }}>
                {activeFarmRows.slice(0, 6).map((p, idx) => (
                  <Link
                    key={`${p.playerId}-${idx}`}
                    href={`/mlb/players/${p.playerId}`}
                    className="xd-row-link"
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 8,
                      padding: '7px 4px',
                      borderBottom: `1px solid ${HAIRLINE}`,
                      fontSize: 12.5,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                      <span style={{ width: 14, fontSize: 11, fontWeight: 800, color: C.faint }}>{idx + 1}</span>
                      <span style={{ fontWeight: 800, color: C.ink, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {p.name}
                      </span>
                      <span style={{ fontSize: 11, color: C.mute, flexShrink: 0 }}>{p.team}</span>
                    </div>
                    <b style={{ color: C.orangeText, flexShrink: 0 }}>{fmt3(p.ops)}</b>
                  </Link>
                ))}
                <div style={{ marginTop: 8, display: 'flex', justifyContent: 'space-between', fontSize: 11.5, fontWeight: 700 }}>
                  <Link href="/mlb/lab/mlb-test" style={{ color: NAVY, textDecoration: 'none' }}>
                    Grade prospects with The MLB Test →
                  </Link>
                  <Link href="/milb" style={{ color: C.mute, textDecoration: 'none' }}>
                    120 Affiliates →
                  </Link>
                </div>
              </div>
            ) : (
              <div style={{ fontSize: 12.5, color: C.mute, marginBottom: 14 }}>
                Minor-league leaderboards update nightly.{' '}
                <Link href="/milb" style={{ color: C.orangeText, fontWeight: 700 }}>Browse MiLB →</Link>
              </div>
            )}

            {/* MLB Wire */}
            {news.length > 0 && (
              <div style={{ paddingTop: 12, borderTop: `1px solid ${HAIRLINE}` }}>
                <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.09em', textTransform: 'uppercase', color: C.mute, marginBottom: 6 }}>
                  MLB News Wire
                </div>
                <div style={{ display: 'flex', flexDirection: 'column' }}>
                  {news.slice(0, 5).map((item, i) => (
                    <a
                      key={`${item.url}-${i}`}
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="xd-row-link"
                      style={{
                        display: 'block',
                        padding: '7px 4px',
                        borderBottom: `1px solid ${HAIRLINE}`,
                        fontSize: 12.5,
                      }}
                    >
                      <div style={{ fontWeight: 700, color: C.ink, lineHeight: 1.35 }}>{item.title}</div>
                      <div style={{ fontSize: 11, color: C.mute, marginTop: 2 }}>
                        {item.source}
                        {item.published_at ? ` · ${fmtDate(item.published_at)}` : ''}
                      </div>
                    </a>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Col 3: All 30 Club Desks + Ask the Stats + Savant-Style Account Utility */}
          <div className="xd-bottom-col xd-bottom-clubs">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', paddingBottom: 8, borderBottom: `1px solid ${HAIRLINE}`, marginBottom: 10 }}>
              <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.09em', textTransform: 'uppercase', color: C.ink }}>
                30 MLB Club Desks
              </span>
              <Link href="/mlb" style={{ fontSize: 11.5, fontWeight: 700, color: C.orangeText, textDecoration: 'none' }}>
                Standings →
              </Link>
            </div>

            <div className="xd-club-grid">
              {MLB_TEAMS.map(t => (
                <Link key={t.slug} href={`/mlb/teams/${t.slug}`} className="xd-club-cell" title={t.name}>
                  {t.abbrev}
                </Link>
              ))}
            </div>

            {/* Ask the Stats */}
            <div style={{ marginTop: 16, paddingTop: 12, borderTop: `1px solid ${HAIRLINE}` }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 6 }}>
                <span style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.09em', textTransform: 'uppercase', color: NAVY }}>
                  Ask the Stats
                </span>
                <Link href="/ask" style={{ fontSize: 11.5, fontWeight: 700, color: C.orangeText, textDecoration: 'none' }}>
                  Query tool →
                </Link>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column' }}>
                {ASK_QUERIES.map(q => (
                  <Link
                    key={q}
                    href={`/ask?q=${encodeURIComponent(q)}`}
                    className="xd-row-link"
                    style={{
                      padding: '7px 4px',
                      borderBottom: `1px solid ${HAIRLINE}`,
                      fontSize: 12,
                      fontWeight: 700,
                      color: C.body,
                    }}
                  >
                    &ldquo;{q}&rdquo;
                  </Link>
                ))}
              </div>
            </div>

            {/* Quiet Utility Account Hook (Savant / FanGraphs style — zero hype banner) */}
            <div style={{ marginTop: 16, padding: '12px', background: C.cream, border: `1px solid ${HAIRLINE}` }}>
              <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.09em', textTransform: 'uppercase', color: C.orangeText, marginBottom: 4 }}>
                My x9Lab Watchlist
              </div>
              <p style={{ margin: '0 0 10px', fontSize: 12, color: C.body, lineHeight: 1.5 }}>
                Follow players and clubs to track pitch-shape shifts, unlock full Statcast leaderboards, and save daily views.
              </p>
              {isSignedIn ? (
                <Link
                  href="/me"
                  style={{
                    display: 'inline-block',
                    padding: '8px 12px',
                    background: C.ink,
                    color: '#FFFFFF',
                    fontSize: 12,
                    fontWeight: 800,
                    textDecoration: 'none',
                  }}
                >
                  Open My x9Lab →
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={() => openSignup('home_desk_watchlist')}
                  style={{
                    padding: '8px 12px',
                    minHeight: 38,
                    background: C.orange,
                    color: '#FFFFFF',
                    border: 'none',
                    fontSize: 12,
                    fontWeight: 800,
                    cursor: 'pointer',
                  }}
                >
                  Create free account →
                </button>
              )}
            </div>
          </div>
        </section>

        {/* ════════════════════════════════════════════════════════════════
            BAND 5 — COLOPHON (Data Sources + Methodology)
            ════════════════════════════════════════════════════════════════ */}
        <footer
          style={{
            marginTop: 18,
            padding: '14px 0 28px',
            borderTop: `1px solid ${HAIRLINE}`,
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '8px 18px',
            fontSize: 12,
            color: C.mute,
          }}
        >
          <div>
            Data: MLB Stats API, Baseball Savant Statcast, and our data partnership with{' '}
            <Link href="/about" style={{ color: C.ink, fontWeight: 700, textDecoration: 'none' }}>
              MLB Data Warehouse
            </Link>
            . Every rate displays its pitch or plate-appearance sample.
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, fontWeight: 700 }}>
            <Link href="/mlb/glossary" style={{ color: C.body, textDecoration: 'none' }}>Glossary</Link>
            <Link href="/how-it-works" style={{ color: C.body, textDecoration: 'none' }}>How It Works</Link>
            <Link href="/why-edge" style={{ color: C.body, textDecoration: 'none' }}>Why x9Lab</Link>
            <Link href="/about" style={{ color: C.body, textDecoration: 'none' }}>About</Link>
          </div>
        </footer>
      </div>
    </div>
  )
}
