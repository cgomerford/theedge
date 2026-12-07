'use client'

// src/components/scores/OutOfTownScoreboardClient.tsx
//
// Out-of-Town Scoreboard MLB Scores Command Center.
// Flat 4px-radius editorial geometry (#FAF8F3 ground, #FFFFFF cards, #ECE8E0 hairlines, zero drop shadows).
// Includes a strictly DEV-ONLY live gameday preview toggle (process.env.NODE_ENV === 'development')
// so the full live-slate UI can be inspected during the offseason without ever shipping mock data to prod.

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { TeamMark } from '@/components/home/Logo'
import { useAccount } from '@/components/header/useAccount'
import { openSignup } from '@/components/signup/openSignup'
import { labPath } from '@/lib/player-slug'
import { C, SANS } from '@/components/team/ui'
import type { ScoreRow } from '@/lib/scores-page'

const NAVY = '#0D3B66'
const BORDER = '#ECE8E0'
const BORDER_STRONG = '#DDD7CC'
const INK_RULE = '#1A1A1A'

type FilterTab = 'all' | 'live' | 'upcoming' | 'final' | 'AL' | 'NL'

export type OutOfTownScoreboardProps = {
  date: string
  longDateLabel: string
  games: ScoreRow[]
  fallbackNote: string | null
  noGamesToday: boolean
  nextGame: { date: string; label: string | null; matchup: string; shortDate: string } | null
  isDev: boolean
}

function timeET(utc: string): string {
  return (
    new Date(utc).toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
      timeZone: 'America/New_York',
    }) + ' ET'
  )
}

/** Crisp SVG baseball diamond showing occupied bases (1B/2B/3B) */
function BaseDiamond({
  first,
  second,
  third,
  size = 34,
}: {
  first: boolean
  second: boolean
  third: boolean
  size?: number
}) {
  const on = C.orange
  const off = '#E8E3D9'
  const stroke = '#9A9083'
  return (
    <svg
      width={size}
      height={Math.round(size * 0.78)}
      viewBox="0 0 40 31"
      role="img"
      aria-label={`Runners on ${[first && '1st', second && '2nd', third && '3rd'].filter(Boolean).join(', ') || 'none'}`}
      style={{ display: 'block', flexShrink: 0 }}
    >
      {/* 2B (top) */}
      <rect
        x="15.5"
        y="2.5"
        width="9"
        height="9"
        transform="rotate(45 20 7)"
        fill={second ? on : off}
        stroke={second ? on : stroke}
        strokeWidth="1.2"
      />
      {/* 3B (left) */}
      <rect
        x="6.5"
        y="12.5"
        width="9"
        height="9"
        transform="rotate(45 11 17)"
        fill={third ? on : off}
        stroke={third ? on : stroke}
        strokeWidth="1.2"
      />
      {/* 1B (right) */}
      <rect
        x="24.5"
        y="12.5"
        width="9"
        height="9"
        transform="rotate(45 29 17)"
        fill={first ? on : off}
        stroke={first ? on : stroke}
        strokeWidth="1.2"
      />
    </svg>
  )
}

function OutsDots({ outs }: { outs: number }) {
  return (
    <span
      aria-label={`${outs} out${outs === 1 ? '' : 's'}`}
      style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
    >
      {[0, 1, 2].map(i => (
        <span
          key={i}
          style={{
            width: 7,
            height: 7,
            borderRadius: '50%',
            background: i < outs ? C.orange : '#E2DDD3',
            display: 'inline-block',
          }}
        />
      ))}
    </span>
  )
}

export type LiveSituationAlert = {
  gamePk: number
  matchup: string
  situationLabel: string
  lastOccurredDate: string
  lastOccurredSummary: string
  askQuery: string
}

const DEV_LIVE_SITUATIONS: LiveSituationAlert[] = [
  {
    gamePk: 990001,
    matchup: 'PHI 4 @ NYM 3 · Top 7th',
    situationLabel: 'Bryce Harper · 2-2 Count · Runners on 1B & 3B · 2 Outs',
    lastOccurredDate: 'Aug 14, 2025 vs ATL',
    lastOccurredSummary: 'Last time Harper faced a 2-2 pitch with runners on 1B & 3B in the 7th+: 108.4 mph RBI Double off Raisel Iglesias (PHI won 6-4).',
    askQuery: 'Phillies record with runners on 2nd & 3rd in a 2-2 count since 2024',
  },
  {
    gamePk: 990002,
    matchup: 'NYY 3 @ BOS 3 · Bot 9th',
    situationLabel: 'Rafael Devers · Tied Bot 9th · Runner on 2B · 1 Out',
    lastOccurredDate: 'Sep 6, 2025 vs BAL',
    lastOccurredSummary: 'Last time Devers batted in a tied 9th with the winning run on 2B: Walk-off 104.2 mph single to right field (BOS won 4-3).',
    askQuery: 'Rafael Devers vs Yankees',
  },
  {
    gamePk: 990003,
    matchup: 'LAD 6 @ SD 5 · Top 5th',
    situationLabel: 'Shohei Ohtani · Bases Loaded · 0 Outs · 3-1 Count',
    lastOccurredDate: 'Jul 22, 2025 vs SF',
    lastOccurredSummary: 'Last time Ohtani saw a 3-1 pitch with the bases loaded: 112.9 mph Grand Slam to right-center (434 ft, LAD won 9-4).',
    askQuery: 'Shohei Ohtani exit velo on sliders in 2-strike counts',
  },
]

/** DEV-ONLY realistic 9-game live MLB slate (strictly gated by isDev) */
function buildDevPreviewGames(date: string): ScoreRow[] {
  return [
    {
      gamePk: 990001,
      slug: `phillies-vs-mets-${date}`,
      label: null,
      status: 'Top 7th',
      final: false,
      live: true,
      startUtc: `${date}T23:10:00Z`,
      venue: 'Citi Field',
      away: {
        id: 143,
        abbr: 'PHI',
        slug: 'phillies',
        name: 'Philadelphia Phillies',
        league: 'NL',
        record: '88-74',
        score: 4,
        hits: 9,
        errors: 0,
        probable: { id: 554430, name: 'Zack Wheeler' },
      },
      home: {
        id: 121,
        abbr: 'NYM',
        slug: 'mets',
        name: 'New York Mets',
        league: 'NL',
        record: '85-77',
        score: 3,
        hits: 7,
        errors: 1,
        probable: { id: 656849, name: 'David Peterson' },
      },
      innings: [
        { num: 1, away: 0, home: 1 },
        { num: 2, away: 2, home: 0 },
        { num: 3, away: 0, home: 0 },
        { num: 4, away: 1, home: 2 },
        { num: 5, away: 0, home: 0 },
        { num: 6, away: 0, home: 0 },
        { num: 7, away: 1, home: null },
      ],
      liveState: {
        inning: 7,
        isTop: true,
        ordinal: '7th',
        outs: 2,
        balls: 2,
        strikes: 2,
        onFirst: true,
        onSecond: false,
        onThird: true,
        batter: { id: 547180, name: 'Bryce Harper' },
        pitcher: { id: 621242, name: 'Edwin Díaz' },
        lastPitchNote: 'Last pitch: 99.1 mph Four-seam · 17.4" IVB · Called Strike',
      },
      decisions: null,
    },
    {
      gamePk: 990002,
      slug: `yankees-vs-red-sox-${date}`,
      label: null,
      status: 'Bot 9th',
      final: false,
      live: true,
      startUtc: `${date}T23:05:00Z`,
      venue: 'Fenway Park',
      away: {
        id: 147,
        abbr: 'NYY',
        slug: 'yankees',
        name: 'New York Yankees',
        league: 'AL',
        record: '91-71',
        score: 3,
        hits: 8,
        errors: 0,
        probable: { id: 608331, name: 'Max Fried' },
      },
      home: {
        id: 111,
        abbr: 'BOS',
        slug: 'red-sox',
        name: 'Boston Red Sox',
        league: 'AL',
        record: '84-78',
        score: 3,
        hits: 8,
        errors: 1,
        probable: { id: 676979, name: 'Garrett Crochet' },
      },
      innings: [
        { num: 1, away: 1, home: 0 },
        { num: 2, away: 0, home: 0 },
        { num: 3, away: 0, home: 2 },
        { num: 4, away: 0, home: 0 },
        { num: 5, away: 2, home: 0 },
        { num: 6, away: 0, home: 0 },
        { num: 7, away: 0, home: 1 },
        { num: 8, away: 0, home: 0 },
        { num: 9, away: 0, home: 0 },
      ],
      liveState: {
        inning: 9,
        isTop: false,
        ordinal: '9th',
        outs: 1,
        balls: 1,
        strikes: 2,
        onFirst: false,
        onSecond: true,
        onThird: false,
        batter: { id: 646240, name: 'Rafael Devers' },
        pitcher: { id: 642207, name: 'Devin Williams' },
        lastPitchNote: 'Last pitch: 84.3 mph Airbender Changeup · -16.8" HB · Swinging Strike',
      },
      decisions: null,
    },
    {
      gamePk: 990003,
      slug: `dodgers-vs-padres-${date}`,
      label: null,
      status: 'Top 5th',
      final: false,
      live: true,
      startUtc: `${date}T01:40:00Z`,
      venue: 'Petco Park',
      away: {
        id: 119,
        abbr: 'LAD',
        slug: 'dodgers',
        name: 'Los Angeles Dodgers',
        league: 'NL',
        record: '96-66',
        score: 6,
        hits: 10,
        errors: 0,
        probable: { id: 808967, name: 'Yoshinobu Yamamoto' },
      },
      home: {
        id: 135,
        abbr: 'SD',
        slug: 'padres',
        name: 'San Diego Padres',
        league: 'NL',
        record: '90-72',
        score: 5,
        hits: 9,
        errors: 0,
        probable: { id: 656302, name: 'Dylan Cease' },
      },
      innings: [
        { num: 1, away: 2, home: 1 },
        { num: 2, away: 0, home: 3 },
        { num: 3, away: 3, home: 0 },
        { num: 4, away: 0, home: 1 },
        { num: 5, away: 1, home: null },
      ],
      liveState: {
        inning: 5,
        isTop: true,
        ordinal: '5th',
        outs: 0,
        balls: 3,
        strikes: 1,
        onFirst: true,
        onSecond: true,
        onThird: true,
        batter: { id: 660271, name: 'Shohei Ohtani' },
        pitcher: { id: 656302, name: 'Dylan Cease' },
        lastPitchNote: 'Last pitch: 88.6 mph Slider · -8.2" HB · Ball',
      },
      decisions: null,
    },
    {
      gamePk: 990004,
      slug: `brewers-vs-cubs-${date}`,
      label: null,
      status: 'Final',
      final: true,
      live: false,
      startUtc: `${date}T18:20:00Z`,
      venue: 'Wrigley Field',
      away: {
        id: 158,
        abbr: 'MIL',
        slug: 'brewers',
        name: 'Milwaukee Brewers',
        league: 'NL',
        record: '94-68',
        score: 5,
        hits: 11,
        errors: 0,
        probable: null,
      },
      home: {
        id: 112,
        abbr: 'CHC',
        slug: 'cubs',
        name: 'Chicago Cubs',
        league: 'NL',
        record: '86-76',
        score: 2,
        hits: 6,
        errors: 1,
        probable: null,
      },
      innings: [
        { num: 1, away: 0, home: 0 },
        { num: 2, away: 1, home: 0 },
        { num: 3, away: 2, home: 1 },
        { num: 4, away: 0, home: 0 },
        { num: 5, away: 0, home: 1 },
        { num: 6, away: 2, home: 0 },
        { num: 7, away: 0, home: 0 },
        { num: 8, away: 0, home: 0 },
        { num: 9, away: 0, home: 0 },
      ],
      liveState: null,
      decisions: 'W: Misiorowski (14-5) · L: Steele (11-8) · SV: Megill (32)',
      highlightNote: 'Misiorowski: 7.0 IP, 11 K, 100.6 mph avg 4-Seam (39% whiff)',
    },
    {
      gamePk: 990005,
      slug: `orioles-vs-blue-jays-${date}`,
      label: null,
      status: 'Final/10',
      final: true,
      live: false,
      startUtc: `${date}T19:07:00Z`,
      venue: 'Rogers Centre',
      away: {
        id: 110,
        abbr: 'BAL',
        slug: 'orioles',
        name: 'Baltimore Orioles',
        league: 'AL',
        record: '89-73',
        score: 4,
        hits: 9,
        errors: 0,
        probable: null,
      },
      home: {
        id: 141,
        abbr: 'TOR',
        slug: 'blue-jays',
        name: 'Toronto Blue Jays',
        league: 'AL',
        record: '81-81',
        score: 3,
        hits: 8,
        errors: 1,
        probable: null,
      },
      innings: [
        { num: 1, away: 0, home: 1 },
        { num: 2, away: 0, home: 0 },
        { num: 3, away: 2, home: 0 },
        { num: 4, away: 0, home: 0 },
        { num: 5, away: 0, home: 1 },
        { num: 6, away: 1, home: 0 },
        { num: 7, away: 0, home: 0 },
        { num: 8, away: 0, home: 1 },
        { num: 9, away: 0, home: 0 },
        { num: 10, away: 1, home: 0 },
      ],
      liveState: null,
      decisions: 'W: Bautista (5-2) · L: Hoffman (4-4)',
      highlightNote: 'Gunnar Henderson: 114.2 mph double in 10th (.890 xBA)',
    },
    {
      gamePk: 990006,
      slug: `astros-vs-mariners-${date}`,
      label: null,
      status: 'Final',
      final: true,
      live: false,
      startUtc: `${date}T20:10:00Z`,
      venue: 'T-Mobile Park',
      away: {
        id: 117,
        abbr: 'HOU',
        slug: 'astros',
        name: 'Houston Astros',
        league: 'AL',
        record: '87-75',
        score: 1,
        hits: 4,
        errors: 0,
        probable: null,
      },
      home: {
        id: 136,
        abbr: 'SEA',
        slug: 'mariners',
        name: 'Seattle Mariners',
        league: 'AL',
        record: '88-74',
        score: 2,
        hits: 6,
        errors: 0,
        probable: null,
      },
      innings: [
        { num: 1, away: 0, home: 0 },
        { num: 2, away: 0, home: 0 },
        { num: 3, away: 0, home: 1 },
        { num: 4, away: 0, home: 0 },
        { num: 5, away: 1, home: 0 },
        { num: 6, away: 0, home: 0 },
        { num: 7, away: 0, home: 1 },
        { num: 8, away: 0, home: 0 },
        { num: 9, away: 0, home: null },
      ],
      liveState: null,
      decisions: 'W: Gilbert (13-6) · L: Valdez (12-8) · SV: Muñoz (35)',
      highlightNote: 'Logan Gilbert: 8.0 IP, 10 K, 34% CSW on 96 pitches',
    },
    {
      gamePk: 990007,
      slug: `braves-vs-diamondbacks-${date}`,
      label: null,
      status: '',
      final: false,
      live: false,
      startUtc: `${date}T23:40:00Z`,
      venue: 'Chase Field',
      away: {
        id: 144,
        abbr: 'ATL',
        slug: 'braves',
        name: 'Atlanta Braves',
        league: 'NL',
        record: '89-73',
        score: null,
        hits: null,
        errors: null,
        probable: { id: 675911, name: 'Spencer Strider' },
      },
      home: {
        id: 109,
        abbr: 'AZ',
        slug: 'diamondbacks',
        name: 'Arizona Diamondbacks',
        league: 'NL',
        record: '86-76',
        score: null,
        hits: null,
        errors: null,
        probable: { id: 669203, name: 'Corbin Burnes' },
      },
      innings: [],
      liveState: null,
      decisions: null,
    },
    {
      gamePk: 990008,
      slug: `tigers-vs-guardians-${date}`,
      label: null,
      status: '',
      final: false,
      live: false,
      startUtc: `${date}T23:10:00Z`,
      venue: 'Progressive Field',
      away: {
        id: 116,
        abbr: 'DET',
        slug: 'tigers',
        name: 'Detroit Tigers',
        league: 'AL',
        record: '87-75',
        score: null,
        hits: null,
        errors: null,
        probable: { id: 669373, name: 'Tarik Skubal' },
      },
      home: {
        id: 114,
        abbr: 'CLE',
        slug: 'guardians',
        name: 'Cleveland Guardians',
        league: 'AL',
        record: '90-72',
        score: null,
        hits: null,
        errors: null,
        probable: { id: 676440, name: 'Tanner Bibee' },
      },
      innings: [],
      liveState: null,
      decisions: null,
    },
    {
      gamePk: 990009,
      slug: `rangers-vs-royals-${date}`,
      label: null,
      status: '',
      final: false,
      live: false,
      startUtc: `${date}T23:40:00Z`,
      venue: 'Kauffman Stadium',
      away: {
        id: 140,
        abbr: 'TEX',
        slug: 'rangers',
        name: 'Texas Rangers',
        league: 'AL',
        record: '83-79',
        score: null,
        hits: null,
        errors: null,
        probable: { id: 594798, name: 'Jacob deGrom' },
      },
      home: {
        id: 118,
        abbr: 'KC',
        slug: 'royals',
        name: 'Kansas City Royals',
        league: 'AL',
        record: '86-76',
        score: null,
        hits: null,
        errors: null,
        probable: { id: 666142, name: 'Cole Ragans' },
      },
      innings: [],
      liveState: null,
      decisions: null,
    },
  ]
}

export default function OutOfTownScoreboardClient({
  date,
  longDateLabel,
  games,
  fallbackNote,
  noGamesToday,
  nextGame,
  isDev,
}: OutOfTownScoreboardProps) {
  const account = useAccount()
  const isSignedIn = account.state === 'free' || account.state === 'pro'

  // In dev mode, default to the rich live gameday preview when there are no live games on the real date
  const [devPreview, setDevPreview] = useState<boolean>(isDev && !games.some(g => g.live))
  const [filterTab, setFilterTab] = useState<FilterTab>('all')
  const [teamQuery, setTeamQuery] = useState('')
  const [selectedGamePk, setSelectedGamePk] = useState<number | null>(null)

  const activeGames = useMemo(
    () => (isDev && devPreview ? buildDevPreviewGames(date) : games),
    [isDev, devPreview, date, games],
  )

  const counts = useMemo(() => {
    const live = activeGames.filter(g => g.live).length
    const final = activeGames.filter(g => g.final).length
    const upcoming = activeGames.length - live - final
    const totalRuns = activeGames.reduce(
      (sum, g) => sum + (g.away.score ?? 0) + (g.home.score ?? 0),
      0,
    )
    const closeGames = activeGames.filter(g => {
      if (g.away.score == null || g.home.score == null) return false
      return Math.abs(g.away.score - g.home.score) <= 1 || g.innings.length > 9
    }).length
    return { total: activeGames.length, live, final, upcoming, totalRuns, closeGames }
  }, [activeGames])

  const filteredGames = useMemo(() => {
    const q = teamQuery.trim().toLowerCase()
    return activeGames.filter(g => {
      if (filterTab === 'live' && !g.live) return false
      if (filterTab === 'final' && !g.final) return false
      if (filterTab === 'upcoming' && (g.live || g.final)) return false
      if (filterTab === 'AL' && g.away.league !== 'AL' && g.home.league !== 'AL') return false
      if (filterTab === 'NL' && g.away.league !== 'NL' && g.home.league !== 'NL') return false
      if (q) {
        const hay = `${g.away.name} ${g.away.abbr} ${g.home.name} ${g.home.abbr}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [activeGames, filterTab, teamQuery])

  const jumpToCard = (pk: number) => {
    setSelectedGamePk(pk)
    const el = document.getElementById(`game-card-${pk}`)
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }

  return (
    <div
      style={{
        fontFamily: SANS,
        fontVariantNumeric: 'tabular-nums',
      }}
    >
      <style>{`
        .oot-kpi-grid {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 12px;
          margin: 18px 0;
        }
        .oot-wall {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(212px, 1fr));
          gap: 10px;
          padding: 14px;
          background: #F4F1E8;
          border: 1px solid ${BORDER_STRONG};
          border-top: 3px solid ${INK_RULE};
          border-radius: 10px;
        }
        .oot-tile {
          background: #FFFFFF;
          border: 1px solid ${BORDER};
          border-radius: 8px;
          padding: 10px 12px;
          text-align: left;
          cursor: pointer;
          transition: border-color 120ms ease, background-color 120ms ease;
          width: 100%;
          font: inherit;
          color: inherit;
        }
        .oot-tile:hover {
          border-color: ${C.orange};
          background: #FFFEFC;
        }
        .oot-tile[data-selected="true"] {
          border-color: ${C.orange};
          background: ${C.orangeTint};
        }
        .oot-cards-grid {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 16px;
        }
        .oot-line-tbl {
          width: 100%;
          border-collapse: collapse;
          font-size: 12.5px;
        }
        .oot-line-tbl th {
          font-size: 10.5px;
          font-weight: 800;
          color: ${C.mute};
          padding: 5px 6px;
          text-align: center;
          border-bottom: 1px solid ${BORDER};
          white-space: nowrap;
        }
        .oot-line-tbl th:first-child {
          text-align: left;
          padding-left: 0;
          position: sticky;
          left: 0;
          background: #FFFFFF;
          z-index: 1;
        }
        .oot-line-tbl td {
          padding: 7px 6px;
          text-align: center;
          border-bottom: 1px solid ${BORDER};
          white-space: nowrap;
        }
        .oot-line-tbl td:first-child {
          text-align: left;
          padding-left: 0;
          position: sticky;
          left: 0;
          background: #FFFFFF;
          z-index: 1;
        }
        .oot-filter-btn {
          min-height: 36px;
          padding: 0 12px;
          border-radius: 8px;
          border: 1px solid ${BORDER};
          background: #FFFFFF;
          color: ${C.body};
          font-size: 12.5px;
          font-weight: 800;
          cursor: pointer;
          white-space: nowrap;
        }
        .oot-filter-btn[data-active="true"] {
          border-color: ${C.orange};
          background: ${C.orangeTint};
          color: ${C.orangeText};
        }
        @keyframes ootLiveDot {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.35; }
        }
        .oot-live-dot {
          width: 7px;
          height: 7px;
          border-radius: 50%;
          background: ${C.orange};
          display: inline-block;
          animation: ootLiveDot 1.6s ease-in-out infinite;
        }
        @media (prefers-reduced-motion: reduce) {
          .oot-live-dot { animation: none; }
        }
        .oot-wire-grid {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 0;
        }
        .oot-wire-item {
          padding: 14px 18px;
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          gap: 10px;
        }
        .oot-wire-item + .oot-wire-item {
          border-left: 1px solid ${BORDER};
        }
        @media (max-width: 960px) {
          .oot-wire-grid { grid-template-columns: minmax(0, 1fr); }
          .oot-wire-item { padding: 14px 0; }
          .oot-wire-item + .oot-wire-item { border-left: none; border-top: 1px solid ${BORDER}; }
        }
        @media (max-width: 1040px) {
          .oot-cards-grid { grid-template-columns: minmax(0, 1fr); }
        }
        @media (max-width: 720px) {
          .oot-kpi-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
          .oot-wall { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; padding: 10px; }
        }
        @media (max-width: 440px) {
          .oot-wall { grid-template-columns: minmax(0, 1fr); }
        }
      `}</style>

      {/* DEV-ONLY LIVE SLATE PREVIEW BANNER (never rendered in production) */}
      {isDev && (
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
            padding: '10px 14px',
            marginBottom: 14,
            background: '#FFF4EF',
            border: `1px solid ${C.orangeBorder}`,
            borderRadius: 4,
            fontSize: 12.5,
          }}
        >
          <div>
            <b style={{ color: C.orangeText }}>Dev Mode Gameday Preview:</b>{' '}
            <span style={{ color: C.body }}>
              {devPreview
                ? 'Showing simulated 9-game live MLB slate (3 Live, 3 Final, 3 Upcoming) so you can inspect the full Out-of-Town Scoreboard.'
                : 'Showing real MLB Stats API schedule for the selected date.'}
            </span>
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <button
              type="button"
              onClick={() => setDevPreview(true)}
              style={{
                minHeight: 32,
                padding: '0 10px',
                borderRadius: 4,
                border: `1px solid ${devPreview ? C.orange : BORDER_STRONG}`,
                background: devPreview ? C.orange : '#FFFFFF',
                color: devPreview ? '#FFFFFF' : C.ink,
                fontSize: 12,
                fontWeight: 800,
                cursor: 'pointer',
              }}
            >
              Live Slate Preview
            </button>
            <button
              type="button"
              onClick={() => setDevPreview(false)}
              style={{
                minHeight: 32,
                padding: '0 10px',
                borderRadius: 4,
                border: `1px solid ${!devPreview ? INK_RULE : BORDER_STRONG}`,
                background: !devPreview ? INK_RULE : '#FFFFFF',
                color: !devPreview ? '#FFFFFF' : C.ink,
                fontSize: 12,
                fontWeight: 800,
                cursor: 'pointer',
              }}
            >
              Real Date Data
            </button>
          </div>
        </div>
      )}

      {/* Status Chips + Fallback Note */}
      {!devPreview && (noGamesToday || nextGame || fallbackNote) && (
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, margin: '10px 0 14px' }}>
          {noGamesToday && (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, border: `1px solid ${BORDER}`, background: '#FFFFFF', borderRadius: 4, padding: '4px 10px', fontSize: 11.5, fontWeight: 800, textTransform: 'uppercase', color: C.mute }}>
              No MLB games today
            </span>
          )}
          {nextGame && (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, border: `1px solid ${BORDER}`, background: '#FFFFFF', borderRadius: 4, padding: '4px 10px', fontSize: 11.5, fontWeight: 800, textTransform: 'uppercase', color: C.ink }}>
              <span style={{ width: 7, height: 7, borderRadius: '50%', background: '#1D9E75' }} />
              Next: {nextGame.label ?? nextGame.matchup} · {nextGame.shortDate}
            </span>
          )}
          {fallbackNote && <span style={{ fontSize: 13, color: C.body }}>{fallbackNote}</span>}
        </div>
      )}

      {/* 4-KPI SLATE PULSE STRIP */}
      <div className="oot-kpi-grid">
        <div style={{ background: '#FFFFFF', border: `1px solid ${BORDER}`, borderRadius: 10, padding: '12px 14px' }}>
          <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: C.mute }}>
            Games on Slate
          </div>
          <div style={{ fontSize: 24, fontWeight: 900, color: C.ink, marginTop: 2 }}>{counts.total}</div>
          <div style={{ fontSize: 11.5, color: C.mute }}>{longDateLabel}</div>
        </div>
        <div style={{ background: '#FFFFFF', border: `1px solid ${BORDER}`, borderRadius: 10, padding: '12px 14px' }}>
          <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: C.orangeText }}>
            Live Right Now
          </div>
          <div style={{ fontSize: 24, fontWeight: 900, color: counts.live > 0 ? C.orangeText : C.ink, marginTop: 2, display: 'flex', alignItems: 'center', gap: 8 }}>
            {counts.live > 0 && <span className="oot-live-dot" />}
            {counts.live}
          </div>
          <div style={{ fontSize: 11.5, color: C.mute }}>{counts.upcoming} upcoming · {counts.final} final</div>
        </div>
        <div style={{ background: '#FFFFFF', border: `1px solid ${BORDER}`, borderRadius: 10, padding: '12px 14px' }}>
          <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: C.mute }}>
            Runs Across MLB
          </div>
          <div style={{ fontSize: 24, fontWeight: 900, color: C.ink, marginTop: 2 }}>{counts.totalRuns}</div>
          <div style={{ fontSize: 11.5, color: C.mute }}>
            {counts.live + counts.final > 0
              ? `${(counts.totalRuns / (counts.live + counts.final)).toFixed(1)} runs / game`
              : 'Waiting for first pitch'}
          </div>
        </div>
        <div style={{ background: '#FFFFFF', border: `1px solid ${BORDER}`, borderRadius: 10, padding: '12px 14px' }}>
          <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: NAVY }}>
            Tight / Extra Watch
          </div>
          <div style={{ fontSize: 24, fontWeight: 900, color: NAVY, marginTop: 2 }}>{counts.closeGames}</div>
          <div style={{ fontSize: 11.5, color: C.mute }}>1-run games or extra innings</div>
        </div>
      </div>

      {/* ══════════════════════════════════════════════════════════════════
          OUT-OF-TOWN SCOREBOARD WALL (Compact Ballpark Board)
          ══════════════════════════════════════════════════════════════════ */}
      {activeGames.length > 0 && (
        <section aria-label="Out-of-town scoreboard wall" style={{ marginBottom: 24 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.1em', textTransform: 'uppercase', color: C.ink }}>
                Out-of-Town Scoreboard
              </span>
              <span style={{ fontSize: 12, color: C.mute }}>Tap any game to jump to its full line score</span>
            </div>
            <span style={{ fontSize: 11.5, fontWeight: 700, color: C.mute }}>R · H · E</span>
          </div>

          <div className="oot-wall">
            {activeGames.map(g => {
              const awayWon = g.final && (g.away.score ?? 0) > (g.home.score ?? 0)
              const homeWon = g.final && (g.home.score ?? 0) > (g.away.score ?? 0)
              return (
                <button
                  key={g.gamePk}
                  type="button"
                  className="oot-tile"
                  data-selected={selectedGamePk === g.gamePk ? 'true' : 'false'}
                  onClick={() => jumpToCard(g.gamePk)}
                >
                  {/* Tile Header: Status + Mini Diamond / Outs */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 7, paddingBottom: 5, borderBottom: `1px solid ${BORDER}` }}>
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 5,
                        fontSize: 10.5,
                        fontWeight: 900,
                        letterSpacing: '0.06em',
                        textTransform: 'uppercase',
                        color: g.live ? C.orangeText : g.final ? NAVY : C.mute,
                      }}
                    >
                      {g.live && <span className="oot-live-dot" />}
                      {g.live && g.liveState
                        ? `${g.liveState.isTop ? '▲' : '▼'} ${g.liveState.ordinal}`
                        : g.final
                          ? g.status || 'FINAL'
                          : timeET(g.startUtc)}
                    </span>

                    {g.live && g.liveState ? (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <OutsDots outs={g.liveState.outs} />
                        <BaseDiamond
                          first={g.liveState.onFirst}
                          second={g.liveState.onSecond}
                          third={g.liveState.onThird}
                          size={22}
                        />
                      </div>
                    ) : (
                      <span style={{ fontSize: 10, fontWeight: 700, color: C.faint }}>
                        {g.label ?? (g.final ? 'R  H  E' : 'ET')}
                      </span>
                    )}
                  </div>

                  {/* Away Row */}
                  <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 22px 20px 18px', alignItems: 'center', gap: 4, marginBottom: 4 }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                      <TeamMark id={g.away.id} abbr={g.away.abbr} size={18} />
                      <b style={{ fontSize: 13, fontWeight: awayWon || g.live ? 900 : 700, color: C.ink }}>{g.away.abbr}</b>
                      {g.away.record && <span style={{ fontSize: 10.5, color: C.faint }}>{g.away.record}</span>}
                    </span>
                    <b style={{ fontSize: 15, textAlign: 'right', color: awayWon ? C.orangeText : C.ink }}>{g.away.score ?? '—'}</b>
                    <span style={{ fontSize: 11.5, textAlign: 'right', color: C.mute }}>{g.away.hits ?? ''}</span>
                    <span style={{ fontSize: 11.5, textAlign: 'right', color: C.faint }}>{g.away.errors ?? ''}</span>
                  </div>

                  {/* Home Row */}
                  <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 22px 20px 18px', alignItems: 'center', gap: 4 }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                      <TeamMark id={g.home.id} abbr={g.home.abbr} size={18} />
                      <b style={{ fontSize: 13, fontWeight: homeWon || g.live ? 900 : 700, color: C.ink }}>{g.home.abbr}</b>
                      {g.home.record && <span style={{ fontSize: 10.5, color: C.faint }}>{g.home.record}</span>}
                    </span>
                    <b style={{ fontSize: 15, textAlign: 'right', color: homeWon ? C.orangeText : C.ink }}>{g.home.score ?? '—'}</b>
                    <span style={{ fontSize: 11.5, textAlign: 'right', color: C.mute }}>{g.home.hits ?? ''}</span>
                    <span style={{ fontSize: 11.5, textAlign: 'right', color: C.faint }}>{g.home.errors ?? ''}</span>
                  </div>
                </button>
              )
            })}
          </div>
        </section>
      )}

      {/* ══════════════════════════════════════════════════════════════════
          LIVE SITUATION DESK — EDITORIAL WIRE ("Last Time This Occurred")
          ══════════════════════════════════════════════════════════════════ */}
      {isDev && devPreview && (
        <section
          aria-label="Live game situations and last time they occurred"
          style={{
            marginBottom: 26,
            background: '#FFFFFF',
            border: `1px solid ${BORDER}`,
            borderTop: `2px solid ${INK_RULE}`,
            borderRadius: 10,
            padding: '16px 20px 14px',
          }}
        >
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'baseline',
              justifyContent: 'space-between',
              gap: '6px 16px',
              paddingBottom: 12,
              borderBottom: `1px solid ${BORDER}`,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <span className="oot-live-dot" />
              <h2 style={{ margin: 0, fontSize: 15, fontWeight: 900, letterSpacing: '-0.01em', color: C.ink }}>
                Live Situation Desk — Last Time This Occurred
              </h2>
              <span style={{ fontSize: 12, color: C.mute }}>
                Historical Statcast precedent for tonight&apos;s highest-leverage moments
              </span>
            </div>
            {isSignedIn ? (
              <Link href="/mlb/ask" style={{ fontSize: 12, fontWeight: 800, color: C.orangeText, textDecoration: 'none' }}>
                Open Ask the Stats →
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => openSignup('scores_live_situation_header')}
                style={{
                  border: 'none',
                  background: 'transparent',
                  padding: 0,
                  fontSize: 12,
                  fontWeight: 800,
                  color: C.orangeText,
                  cursor: 'pointer',
                }}
              >
                Free account unlocks full history →
              </button>
            )}
          </div>

          <div className="oot-wire-grid">
            {DEV_LIVE_SITUATIONS.map((sit, idx) => (
              <article
                key={sit.gamePk}
                className="oot-wire-item"
                style={{ paddingLeft: idx === 0 ? 0 : undefined, paddingRight: idx === DEV_LIVE_SITUATIONS.length - 1 ? 0 : undefined }}
              >
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8, marginBottom: 6 }}>
                    <span style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: C.orangeText }}>
                      {sit.matchup}
                    </span>
                    <span style={{ fontSize: 11, fontWeight: 700, color: C.mute }}>
                      {sit.lastOccurredDate}
                    </span>
                  </div>

                  <h3 style={{ margin: '0 0 6px', fontSize: 15, fontWeight: 900, lineHeight: 1.3, letterSpacing: '-0.01em', color: C.ink }}>
                    {sit.situationLabel}
                  </h3>

                  {isSignedIn ? (
                    <p style={{ margin: 0, fontSize: 13, color: C.body, lineHeight: 1.55 }}>
                      {sit.lastOccurredSummary}
                    </p>
                  ) : (
                    <p style={{ margin: 0, fontSize: 13, color: C.body, lineHeight: 1.55 }}>
                      <span style={{ color: C.ink, fontWeight: 700 }}>Last occurred {sit.lastOccurredDate}.</span>{' '}
                      <span style={{ color: C.mute }}>
                        Sign in free to read the full pitch-level outcome, exit velocity, and game result in Ask the Stats.
                      </span>
                    </p>
                  )}
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, paddingTop: 8, borderTop: `1px solid ${BORDER}`, fontSize: 12, fontWeight: 800 }}>
                  <button
                    type="button"
                    onClick={() => jumpToCard(sit.gamePk)}
                    style={{ border: 'none', background: 'transparent', padding: 0, color: C.mute, cursor: 'pointer', fontSize: 12, fontWeight: 700 }}
                  >
                    Line score ↓
                  </button>
                  {isSignedIn ? (
                    <Link
                      href={`/mlb/ask?q=${encodeURIComponent(sit.askQuery)}`}
                      style={{ color: NAVY, textDecoration: 'none' }}
                    >
                      Ask the Stats →
                    </Link>
                  ) : (
                    <button
                      type="button"
                      onClick={() => openSignup('scores_live_situation_query')}
                      style={{ border: 'none', background: 'transparent', padding: 0, color: C.orangeText, cursor: 'pointer', fontSize: 12, fontWeight: 800 }}
                    >
                      Unlock with free account →
                    </button>
                  )}
                </div>
              </article>
            ))}
          </div>
        </section>
      )}

      {/* ══════════════════════════════════════════════════════════════════
          FILTER BAR + TEAM SEARCH + FOLLOWED CLUBS HOOK
          ══════════════════════════════════════════════════════════════════ */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          marginBottom: 16,
          paddingBottom: 12,
          borderBottom: `2px solid ${INK_RULE}`,
        }}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {(
            [
              { id: 'all', label: `All (${counts.total})` },
              { id: 'live', label: `Live (${counts.live})` },
              { id: 'upcoming', label: `Upcoming (${counts.upcoming})` },
              { id: 'final', label: `Final (${counts.final})` },
              { id: 'AL', label: 'AL' },
              { id: 'NL', label: 'NL' },
            ] as const
          ).map(tab => (
            <button
              key={tab.id}
              type="button"
              className="oot-filter-btn"
              data-active={filterTab === tab.id ? 'true' : 'false'}
              onClick={() => setFilterTab(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
          <input
            type="search"
            value={teamQuery}
            onChange={e => setTeamQuery(e.target.value)}
            placeholder="Filter club (e.g. PHI, NYY)…"
            aria-label="Filter games by club"
            style={{
              height: 36,
              padding: '0 10px',
              borderRadius: 4,
              border: `1px solid ${BORDER_STRONG}`,
              background: '#FFFFFF',
              fontSize: 13,
              color: C.ink,
              minWidth: 185,
            }}
          />
          {!isSignedIn && (
            <button
              type="button"
              onClick={() => openSignup('scores_follow_clubs')}
              style={{
                minHeight: 36,
                padding: '0 12px',
                borderRadius: 4,
                border: `1px solid ${C.orange}`,
                background: C.orangeTint,
                color: C.orangeText,
                fontSize: 12.5,
                fontWeight: 800,
                cursor: 'pointer',
                whiteSpace: 'nowrap',
              }}
            >
              + Pin my clubs (Free)
            </button>
          )}
        </div>
      </div>

      {/* ══════════════════════════════════════════════════════════════════
          FULL BROADCAST LINE SCORE CARDS (2-COLUMN GRID)
          ══════════════════════════════════════════════════════════════════ */}
      {filteredGames.length === 0 ? (
        <div style={{ background: '#FFFFFF', border: `1px solid ${BORDER}`, borderRadius: 4, padding: '28px 20px', textAlign: 'center', color: C.mute, fontSize: 14 }}>
          No games match this filter for {longDateLabel}.
        </div>
      ) : (
        <div className="oot-cards-grid">
          {filteredGames.map(g => {
            const awayWon = g.final && (g.away.score ?? 0) > (g.home.score ?? 0)
            const homeWon = g.final && (g.home.score ?? 0) > (g.away.score ?? 0)
            const maxInn = Math.max(9, g.innings.length, g.liveState?.inning ?? 0)
            const innCols = Array.from({ length: maxInn }, (_, i) => i + 1)
            const innMap = new Map(g.innings.map(i => [i.num, i]))

            return (
              <article
                key={g.gamePk}
                id={`game-card-${g.gamePk}`}
                style={{
                  background: '#FFFFFF',
                  border: `1px solid ${selectedGamePk === g.gamePk ? C.orange : BORDER}`,
                  borderRadius: 10,
                  padding: '16px 18px',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  gap: 12,
                  minWidth: 0,
                }}
              >
                {/* Card Header: Status + Venue + Live Bases/Outs/Count */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, paddingBottom: 10, borderBottom: `1px solid ${BORDER}` }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 6,
                        padding: '2px 8px',
                        borderRadius: 3,
                        fontSize: 11,
                        fontWeight: 900,
                        letterSpacing: '0.07em',
                        textTransform: 'uppercase',
                        background: g.live ? C.orangeTint : g.final ? '#F4F1EA' : '#EAF2FB',
                        color: g.live ? C.orangeText : g.final ? C.ink : NAVY,
                        border: `1px solid ${g.live ? C.orangeBorder : BORDER}`,
                      }}
                    >
                      {g.live && <span className="oot-live-dot" />}
                      {g.live
                        ? g.status
                        : g.final
                          ? g.status || 'Final'
                          : timeET(g.startUtc)}
                    </span>
                    {g.label && (
                      <span style={{ fontSize: 11.5, fontWeight: 800, color: C.orangeText }}>{g.label}</span>
                    )}
                    {g.venue && (
                      <span style={{ fontSize: 12, color: C.mute }}>{g.venue}</span>
                    )}
                  </div>

                  {g.live && g.liveState && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0 }}>
                      <span style={{ fontSize: 12, fontWeight: 800, color: C.ink }}>
                        {g.liveState.balls}-{g.liveState.strikes}
                      </span>
                      <OutsDots outs={g.liveState.outs} />
                      <BaseDiamond
                        first={g.liveState.onFirst}
                        second={g.liveState.onSecond}
                        third={g.liveState.onThird}
                        size={30}
                      />
                    </div>
                  )}
                </div>

                {/* 9-Inning Line Score Table (or Upcoming Matchup Box) */}
                {g.innings.length > 0 ? (
                  <div style={{ overflowX: 'auto' }}>
                    <table className="oot-line-tbl">
                      <thead>
                        <tr>
                          <th style={{ minWidth: 132 }}>Team</th>
                          {innCols.map(n => (
                            <th
                              key={n}
                              style={{
                                color: g.live && g.liveState?.inning === n ? C.orangeText : C.mute,
                                background: g.live && g.liveState?.inning === n ? C.orangeTint : 'transparent',
                              }}
                            >
                              {n}
                            </th>
                          ))}
                          <th style={{ borderLeft: `1px solid ${BORDER_STRONG}`, color: C.ink }}>R</th>
                          <th>H</th>
                          <th>E</th>
                        </tr>
                      </thead>
                      <tbody>
                        {[
                          { side: g.away, won: awayWon, key: 'away' as const },
                          { side: g.home, won: homeWon, key: 'home' as const },
                        ].map(({ side, won, key }) => (
                          <tr key={key}>
                            <td>
                              <Link
                                href={side.slug ? `/mlb/teams/${side.slug}` : '/mlb'}
                                style={{ display: 'inline-flex', alignItems: 'center', gap: 7, textDecoration: 'none', color: C.ink }}
                              >
                                <TeamMark id={side.id} abbr={side.abbr} size={22} />
                                <span style={{ fontWeight: won || g.live ? 900 : 700, fontSize: 13.5 }}>{side.abbr}</span>
                                {side.record && <span style={{ fontSize: 11, color: C.faint }}>{side.record}</span>}
                              </Link>
                            </td>
                            {innCols.map(n => {
                              const cell = innMap.get(n)
                              const val = key === 'away' ? cell?.away : cell?.home
                              const isCurrent = g.live && g.liveState?.inning === n
                              return (
                                <td
                                  key={n}
                                  style={{
                                    color: val != null && val > 0 ? C.ink : C.mute,
                                    fontWeight: val != null && val > 0 ? 800 : 500,
                                    background: isCurrent ? C.orangeTint : 'transparent',
                                  }}
                                >
                                  {val != null ? val : g.final && n === 9 && key === 'home' ? 'X' : '·'}
                                </td>
                              )
                            })}
                            <td style={{ borderLeft: `1px solid ${BORDER_STRONG}`, fontWeight: 900, fontSize: 15, color: won ? C.orangeText : C.ink }}>
                              {side.score ?? '—'}
                            </td>
                            <td style={{ color: C.body, fontWeight: 700 }}>{side.hits ?? '—'}</td>
                            <td style={{ color: C.mute }}>{side.errors ?? '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  /* Upcoming Game Matchup Block with Probable Pitchers */
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 10 }}>
                    {[
                      { side: g.away, label: 'Away' },
                      { side: g.home, label: 'Home' },
                    ].map(({ side, label }) => (
                      <div key={label} style={{ background: C.cream, border: `1px solid ${BORDER}`, borderRadius: 4, padding: '10px 12px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                          <TeamMark id={side.id} abbr={side.abbr} size={24} />
                          <div>
                            <Link
                              href={side.slug ? `/mlb/teams/${side.slug}` : '/mlb'}
                              style={{ fontSize: 14, fontWeight: 900, color: C.ink, textDecoration: 'none' }}
                            >
                              {side.name}
                            </Link>
                            {side.record && <div style={{ fontSize: 11, color: C.mute }}>{side.record}</div>}
                          </div>
                        </div>
                        <div style={{ fontSize: 12, color: C.body }}>
                          <span style={{ color: C.mute }}>Probable: </span>
                          {side.probable ? (
                            <Link
                              href={labPath('pitching', side.probable.id, side.probable.name)}
                              style={{ fontWeight: 800, color: NAVY, textDecoration: 'none' }}
                            >
                              {side.probable.name} →
                            </Link>
                          ) : (
                            <span>TBA</span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Matchup / Live Statcast / Decisions Strip */}
                {g.live && g.liveState && (
                  <div style={{ background: C.cream, border: `1px solid ${BORDER}`, borderRadius: 4, padding: '9px 12px', fontSize: 12, display: 'flex', flexDirection: 'column', gap: 4 }}>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 16px' }}>
                      {g.liveState.pitcher && (
                        <span>
                          <span style={{ color: C.mute }}>Pitching: </span>
                          <Link href={labPath('pitching', g.liveState.pitcher.id, g.liveState.pitcher.name)} style={{ fontWeight: 800, color: NAVY, textDecoration: 'none' }}>
                            {g.liveState.pitcher.name}
                          </Link>
                        </span>
                      )}
                      {g.liveState.batter && (
                        <span>
                          <span style={{ color: C.mute }}>At Bat: </span>
                          <Link href={labPath('batting', g.liveState.batter.id, g.liveState.batter.name)} style={{ fontWeight: 800, color: C.orangeText, textDecoration: 'none' }}>
                            {g.liveState.batter.name}
                          </Link>
                        </span>
                      )}
                    </div>
                    {g.liveState.lastPitchNote && (
                      <div style={{ fontSize: 11.5, color: C.body }}>{g.liveState.lastPitchNote}</div>
                    )}
                  </div>
                )}

                {g.final && (g.decisions || g.highlightNote) && (
                  <div style={{ background: C.cream, border: `1px solid ${BORDER}`, borderRadius: 4, padding: '9px 12px', fontSize: 12, color: C.body, display: 'flex', flexDirection: 'column', gap: 3 }}>
                    {g.decisions && <div style={{ fontWeight: 800, color: C.ink }}>{g.decisions}</div>}
                    {g.highlightNote && <div style={{ fontSize: 11.5, color: C.body }}>{g.highlightNote}</div>}
                  </div>
                )}

                {/* Action Footer */}
                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingTop: 8, borderTop: `1px solid ${BORDER}`, fontSize: 12.5, fontWeight: 800 }}>
                  <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 12 }}>
                    <Link
                      href={`/mlb/${g.slug}/game-preview`}
                      style={{ color: C.orangeText, textDecoration: 'none' }}
                    >
                      Game Preview →
                    </Link>
                    <Link
                      href={`/mlb/${g.slug}/scout-report`}
                      style={{ color: NAVY, textDecoration: 'none' }}
                    >
                      Scout Report →
                    </Link>
                    {g.final ? (
                      <Link
                        href={`/mlb/${g.slug}/postgame`}
                        style={{ color: C.ink, textDecoration: 'none' }}
                      >
                        Box Score →
                      </Link>
                    ) : g.live ? (
                      <Link
                        href={`/mlb/${g.slug}`}
                        style={{ color: C.ink, textDecoration: 'none' }}
                      >
                        Live Hub →
                      </Link>
                    ) : null}
                  </div>
                  <div style={{ display: 'flex', gap: 10, fontSize: 11.5, fontWeight: 700 }}>
                    {g.away.slug && (
                      <Link href={`/mlb/teams/${g.away.slug}`} style={{ color: C.mute, textDecoration: 'none' }}>
                        {g.away.abbr} Desk
                      </Link>
                    )}
                    {g.home.slug && (
                      <Link href={`/mlb/teams/${g.home.slug}`} style={{ color: C.mute, textDecoration: 'none' }}>
                        {g.home.abbr} Desk
                      </Link>
                    )}
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      )}
    </div>
  )
}
