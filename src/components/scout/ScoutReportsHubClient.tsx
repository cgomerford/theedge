'use client'

// src/components/scout/ScoutReportsHubClient.tsx
//
// Advance Scouting Dossier Hub for /mlb/scout-reports.
// Flat 4px-radius editorial geometry (#FAF8F3 ground, #FFFFFF cards, #ECE8E0 hairlines, zero drop shadows).
// Includes a strictly DEV-ONLY live gameday scouting slate preview (process.env.NODE_ENV === 'development')
// so the full pre-game scouting board can be inspected during the offseason.

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { TeamMark } from '@/components/home/Logo'
import { useAccount } from '@/components/header/useAccount'
import { openSignup } from '@/components/signup/openSignup'
import { labPath } from '@/lib/player-slug'
import { MLB_TEAMS } from '@/lib/teams'
import { C, SANS } from '@/components/team/ui'
import type { SeasonGame } from '@/lib/scout-index'

const NAVY = '#0D3B66'
const BORDER = '#ECE8E0'
const BORDER_STRONG = '#DDD7CC'
const INK_RULE = '#1A1A1A'

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]

type ViewMode = 'day' | 'team' | 'league'

type DevScoutMatchup = {
  gamePk: number
  slug: string
  timeLabel: string
  venue: string
  parkIndex: number
  away: {
    id: number
    abbr: string
    slug: string
    name: string
    record: string
    pitcher: { id: number; name: string; hand: 'RHP' | 'LHP'; era: string; fip: string; kPct: string; pitchNote: string }
  }
  home: {
    id: number
    abbr: string
    slug: string
    name: string
    record: string
    pitcher: { id: number; name: string; hand: 'RHP' | 'LHP'; era: string; fip: string; kPct: string; pitchNote: string }
  }
  matchupAngle: string
  bullpenNote: string
}

export type ScoutReportsHubProps = {
  year: number
  initialView: ViewMode
  initialDate: string | null
  initialMonth: string | null
  initialTeamAbbr: string | null
  games: SeasonGame[]
  records: Record<number, { w: number; l: number }>
  todayIso: string
  isDev: boolean
}

function longDay(d: string): string {
  return new Date(`${d}T12:00:00`).toLocaleDateString('en-US', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  })
}

function shortDay(d: string): string {
  return new Date(`${d}T12:00:00`).toLocaleDateString('en-US', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  })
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

function monthName(ym: string): string {
  return MONTHS[Number(ym.slice(5, 7)) - 1] ?? ym
}

function buildDevScoutSlate(date: string): DevScoutMatchup[] {
  return [
    {
      gamePk: 880001,
      slug: `phillies-vs-mets-${date}`,
      timeLabel: '7:10 PM ET',
      venue: 'Citi Field',
      parkIndex: 96,
      away: {
        id: 143,
        abbr: 'PHI',
        slug: 'phillies',
        name: 'Philadelphia Phillies',
        record: '88-74',
        pitcher: {
          id: 554430,
          name: 'Zack Wheeler',
          hand: 'RHP',
          era: '2.57',
          fip: '2.84',
          kPct: '28.9%',
          pitchNote: '96.8 mph 4-Seam · 17.6" IVB',
        },
      },
      home: {
        id: 121,
        abbr: 'NYM',
        slug: 'mets',
        name: 'New York Mets',
        record: '85-77',
        pitcher: {
          id: 656849,
          name: 'David Peterson',
          hand: 'LHP',
          era: '3.12',
          fip: '3.48',
          kPct: '23.1%',
          pitchNote: '92.4 mph Sinker · +15.2" HB',
        },
      },
      matchupAngle: 'Wheeler attacks the upper third with 17.6" IVB ride against a Mets lineup chasing 31.4% above the zone.',
      bullpenNote: 'PHI leverage arms rested · NYM closer worked 2 of last 3 days',
    },
    {
      gamePk: 880002,
      slug: `tigers-vs-guardians-${date}`,
      timeLabel: '6:40 PM ET',
      venue: 'Progressive Field',
      parkIndex: 98,
      away: {
        id: 116,
        abbr: 'DET',
        slug: 'tigers',
        name: 'Detroit Tigers',
        record: '87-75',
        pitcher: {
          id: 669373,
          name: 'Tarik Skubal',
          hand: 'LHP',
          era: '2.39',
          fip: '2.51',
          kPct: '30.4%',
          pitchNote: '97.2 mph 4-Seam · 38% Changeup whiff',
        },
      },
      home: {
        id: 114,
        abbr: 'CLE',
        slug: 'guardians',
        name: 'Cleveland Guardians',
        record: '90-72',
        pitcher: {
          id: 676440,
          name: 'Tanner Bibee',
          hand: 'RHP',
          era: '3.31',
          fip: '3.42',
          kPct: '25.8%',
          pitchNote: '95.1 mph 4-Seam · 83.4 mph Slider',
        },
      },
      matchupAngle: 'Skubal’s changeup creates 11 mph separation off his fastball; Cleveland leads AL in contact rate (81.2%).',
      bullpenNote: 'CLE bullpen leads MLB in relief FIP (3.11) · Both pens full strength',
    },
    {
      gamePk: 880003,
      slug: `braves-vs-diamondbacks-${date}`,
      timeLabel: '9:40 PM ET',
      venue: 'Chase Field',
      parkIndex: 105,
      away: {
        id: 144,
        abbr: 'ATL',
        slug: 'braves',
        name: 'Atlanta Braves',
        record: '89-73',
        pitcher: {
          id: 675911,
          name: 'Spencer Strider',
          hand: 'RHP',
          era: '2.94',
          fip: '2.76',
          kPct: '34.2%',
          pitchNote: '98.1 mph 4-Seam · 18.4" IVB',
        },
      },
      home: {
        id: 109,
        abbr: 'AZ',
        slug: 'diamondbacks',
        name: 'Arizona Diamondbacks',
        record: '86-76',
        pitcher: {
          id: 669203,
          name: 'Corbin Burnes',
          hand: 'RHP',
          era: '2.92',
          fip: '3.18',
          kPct: '26.4%',
          pitchNote: '95.4 mph Cutter · 51% usage',
        },
      },
      matchupAngle: 'High-ride fastball vs heavy-cutter duel in a hitter-friendly Chase Field environment (105 Park Index).',
      bullpenNote: 'ATL setup bridge available · AZ high-leverage lefty threw 26 pitches yesterday',
    },
    {
      gamePk: 880004,
      slug: `dodgers-vs-padres-${date}`,
      timeLabel: '9:40 PM ET',
      venue: 'Petco Park',
      parkIndex: 94,
      away: {
        id: 119,
        abbr: 'LAD',
        slug: 'dodgers',
        name: 'Los Angeles Dodgers',
        record: '96-66',
        pitcher: {
          id: 808967,
          name: 'Yoshinobu Yamamoto',
          hand: 'RHP',
          era: '2.88',
          fip: '2.95',
          kPct: '28.1%',
          pitchNote: '95.6 mph 4-Seam · 90.2 mph Splitter',
        },
      },
      home: {
        id: 135,
        abbr: 'SD',
        slug: 'padres',
        name: 'San Diego Padres',
        record: '90-72',
        pitcher: {
          id: 656302,
          name: 'Dylan Cease',
          hand: 'RHP',
          era: '3.24',
          fip: '3.09',
          kPct: '29.7%',
          pitchNote: '97.0 mph 4-Seam · 88.2 mph Slider',
        },
      },
      matchupAngle: 'Two top-10 whiff arsenals meeting in pitcher-friendly Petco Park (94 Park Index); Dodgers hold .352 xwOBA vs RHP.',
      bullpenNote: 'SD back-end bullpen top-3 in K-BB% · LAD rested after off day',
    },
    {
      gamePk: 880005,
      slug: `yankees-vs-red-sox-${date}`,
      timeLabel: '7:05 PM ET',
      venue: 'Fenway Park',
      parkIndex: 109,
      away: {
        id: 147,
        abbr: 'NYY',
        slug: 'yankees',
        name: 'New York Yankees',
        record: '91-71',
        pitcher: {
          id: 608331,
          name: 'Max Fried',
          hand: 'LHP',
          era: '3.08',
          fip: '3.19',
          kPct: '24.6%',
          pitchNote: '59.2% GB% · 74.8 mph Curveball',
        },
      },
      home: {
        id: 111,
        abbr: 'BOS',
        slug: 'red-sox',
        name: 'Boston Red Sox',
        record: '84-78',
        pitcher: {
          id: 676979,
          name: 'Garrett Crochet',
          hand: 'LHP',
          era: '3.18',
          fip: '2.69',
          kPct: '33.1%',
          pitchNote: '97.4 mph 4-Seam · 91.8 mph Cutter',
        },
      },
      matchupAngle: 'Ground-ball suppression vs elite strikeout lefty at Fenway (109 Park Index); pull-side fly-ball risk elevated.',
      bullpenNote: 'NYY bullpen top-5 in whiff rate · BOS right-handed bridge fully rested',
    },
    {
      gamePk: 880006,
      slug: `rangers-vs-royals-${date}`,
      timeLabel: '7:40 PM ET',
      venue: 'Kauffman Stadium',
      parkIndex: 101,
      away: {
        id: 140,
        abbr: 'TEX',
        slug: 'rangers',
        name: 'Texas Rangers',
        record: '83-79',
        pitcher: {
          id: 594798,
          name: 'Jacob deGrom',
          hand: 'RHP',
          era: '2.64',
          fip: '2.48',
          kPct: '32.8%',
          pitchNote: '98.6 mph 4-Seam · 91.5 mph Slider',
        },
      },
      home: {
        id: 118,
        abbr: 'KC',
        slug: 'royals',
        name: 'Kansas City Royals',
        record: '86-76',
        pitcher: {
          id: 666142,
          name: 'Cole Ragans',
          hand: 'LHP',
          era: '3.05',
          fip: '2.91',
          kPct: '29.4%',
          pitchNote: '96.1 mph 4-Seam · 36% Changeup whiff',
        },
      },
      matchupAngle: 'Premier velocity & command matchup; both arms rank top-10 in CSW% across MLB (32%+).',
      bullpenNote: 'Both bullpens rested · Kauffman outfield favors gap power & speed',
    },
  ]
}

export default function ScoutReportsHubClient({
  year,
  initialView,
  initialDate,
  initialMonth,
  initialTeamAbbr,
  games,
  records,
  todayIso,
  isDev,
}: ScoutReportsHubProps) {
  const account = useAccount()
  const isSignedIn = account.state === 'free' || account.state === 'pro'

  const hasTodayGames = useMemo(() => games.some(g => g.date === todayIso), [games, todayIso])
  const [devPreview, setDevPreview] = useState<boolean>(isDev && !hasTodayGames)
  const [view, setView] = useState<ViewMode>(initialView)
  const [selectedTeamAbbr, setSelectedTeamAbbr] = useState<string>(initialTeamAbbr ?? 'PHI')
  const [clubSearch, setClubSearch] = useState('')
  const [postseasonOnly, setPostseasonOnly] = useState(false)

  const days = useMemo(() => [...new Set(games.map(g => g.date))].sort(), [games])
  const months = useMemo(() => [...new Set(days.map(d => d.slice(0, 7)))], [days])
  const [selectedDate, setSelectedDate] = useState<string>(
    initialDate ?? days[days.length - 1] ?? todayIso,
  )
  const [selectedMonth, setSelectedMonth] = useState<string>(
    initialMonth ?? months[months.length - 1] ?? `${year}-09`,
  )

  const devSlate = useMemo(() => (isDev ? buildDevScoutSlate(todayIso) : []), [isDev, todayIso])

  const filteredDevSlate = useMemo(() => {
    const q = clubSearch.trim().toLowerCase()
    if (!q) return devSlate
    return devSlate.filter(m =>
      `${m.away.name} ${m.away.abbr} ${m.home.name} ${m.home.abbr} ${m.away.pitcher.name} ${m.home.pitcher.name}`
        .toLowerCase()
        .includes(q),
    )
  }, [devSlate, clubSearch])

  const filteredArchive = useMemo(() => {
    const q = clubSearch.trim().toLowerCase()
    return games.filter(g => {
      if (postseasonOnly && !g.postseason) return false
      if (q) {
        const hay = `${g.away.name} ${g.away.abbr} ${g.home.name} ${g.home.abbr}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [games, postseasonOnly, clubSearch])

  const selectedTeam = useMemo(
    () => MLB_TEAMS.find(t => t.abbrev === selectedTeamAbbr) ?? MLB_TEAMS[0],
    [selectedTeamAbbr],
  )

  const dayGames = useMemo(
    () => filteredArchive.filter(g => g.date === selectedDate),
    [filteredArchive, selectedDate],
  )

  const teamGames = useMemo(
    () => filteredArchive.filter(g => g.away.id === selectedTeam.id || g.home.id === selectedTeam.id),
    [filteredArchive, selectedTeam.id],
  )

  const monthDays = useMemo(
    () => days.filter(d => d.startsWith(selectedMonth)).reverse(),
    [days, selectedMonth],
  )

  const postseasonCount = useMemo(() => games.filter(g => g.postseason).length, [games])

  return (
    <div style={{ fontFamily: SANS, fontVariantNumeric: 'tabular-nums' }}>
      <style>{`
        .srh-kpi-grid {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 12px;
          margin: 16px 0 20px;
        }
        .srh-dev-grid {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 16px;
        }
        .srh-archive-grid {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 12px;
        }
        .srh-pill {
          min-height: 36px;
          padding: 0 12px;
          border-radius: 4px;
          border: 1px solid ${BORDER};
          background: #FFFFFF;
          color: ${C.body};
          font-size: 12.5px;
          font-weight: 800;
          cursor: pointer;
          white-space: nowrap;
        }
        .srh-pill[data-active="true"] {
          border-color: ${C.orange};
          background: ${C.orangeTint};
          color: ${C.orangeText};
        }
        .srh-club-chip {
          min-height: 34px;
          padding: 0 10px;
          border-radius: 4px;
          border: 1px solid ${BORDER};
          background: #FFFFFF;
          color: ${C.ink};
          font-size: 12px;
          font-weight: 800;
          cursor: pointer;
        }
        .srh-club-chip[data-active="true"] {
          border-color: ${NAVY};
          background: #EAF2FB;
          color: ${NAVY};
        }
        @media (max-width: 1080px) {
          .srh-dev-grid { grid-template-columns: minmax(0, 1fr); }
          .srh-archive-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
        }
        @media (max-width: 720px) {
          .srh-kpi-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
          .srh-archive-grid { grid-template-columns: minmax(0, 1fr); }
        }
      `}</style>

      {/* DEV-ONLY LIVE SCOUTING SLATE BANNER (strictly disabled in production) */}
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
            <b style={{ color: C.orangeText }}>Dev Mode Pre-Game Scouting Preview:</b>{' '}
            <span style={{ color: C.body }}>
              {devPreview
                ? 'Showing 6 live gameday advance scouting dossiers with probable pitchers, pitch shapes, park factors, and bullpen leverage.'
                : `Showing real ${year} MLB season scout report archive (${games.length.toLocaleString('en-US')} games).`}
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
              Live Gameday Preview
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
              Real {year} Archive
            </button>
          </div>
        </div>
      )}

      {/* 4-KPI ADVANCE SCOUTING STRIP */}
      <div className="srh-kpi-grid">
        <div style={{ background: '#FFFFFF', border: `1px solid ${BORDER}`, borderRadius: 4, padding: '12px 14px' }}>
          <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: C.mute }}>
            {devPreview ? 'Today’s Scout Dossiers' : `${year} Season Reports`}
          </div>
          <div style={{ fontSize: 24, fontWeight: 900, color: C.ink, marginTop: 2 }}>
            {devPreview ? devSlate.length : games.length.toLocaleString('en-US')}
          </div>
          <div style={{ fontSize: 11.5, color: C.mute }}>
            {devPreview ? 'Pre-game matchups ready' : 'Regular + Postseason'}
          </div>
        </div>
        <div style={{ background: '#FFFFFF', border: `1px solid ${BORDER}`, borderRadius: 4, padding: '12px 14px' }}>
          <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: C.orangeText }}>
            Inside Every Report
          </div>
          <div style={{ fontSize: 20, fontWeight: 900, color: C.ink, marginTop: 4 }}>Shape · H2H · Park</div>
          <div style={{ fontSize: 11.5, color: C.mute }}>Probable pitchers + bullpen</div>
        </div>
        <div style={{ background: '#FFFFFF', border: `1px solid ${BORDER}`, borderRadius: 4, padding: '12px 14px' }}>
          <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: NAVY }}>
            Postseason Dossiers
          </div>
          <div style={{ fontSize: 24, fontWeight: 900, color: NAVY, marginTop: 2 }}>{postseasonCount}</div>
          <div style={{ fontSize: 11.5, color: C.mute }}>WC · DS · LCS · World Series</div>
        </div>
        <div style={{ background: '#FFFFFF', border: `1px solid ${BORDER}`, borderRadius: 4, padding: '12px 14px' }}>
          <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: C.mute }}>
            Sample Guardrail
          </div>
          <div style={{ fontSize: 20, fontWeight: 900, color: C.ink, marginTop: 4 }}>100% Anchored</div>
          <div style={{ fontSize: 11.5, color: C.mute }}>PA &amp; pitch counts on every rate</div>
        </div>
      </div>

      {/* FILTER & VIEW CONTROL BAR */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          paddingBottom: 12,
          marginBottom: 18,
          borderBottom: `2px solid ${INK_RULE}`,
        }}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
          {!devPreview && (
            <>
              {(
                [
                  { id: 'day', label: 'By Day' },
                  { id: 'team', label: 'By Club (30)' },
                  { id: 'league', label: 'League by Month' },
                ] as const
              ).map(t => (
                <button
                  key={t.id}
                  type="button"
                  className="srh-pill"
                  data-active={view === t.id ? 'true' : 'false'}
                  onClick={() => setView(t.id)}
                >
                  {t.label}
                </button>
              ))}
              {postseasonCount > 0 && (
                <button
                  type="button"
                  className="srh-pill"
                  data-active={postseasonOnly ? 'true' : 'false'}
                  onClick={() => setPostseasonOnly(v => !v)}
                >
                  Postseason ({postseasonCount})
                </button>
              )}
            </>
          )}
          {devPreview && (
            <span style={{ fontSize: 12.5, fontWeight: 800, color: C.ink }}>
              Live Pre-Game Advance Scouting Board · {filteredDevSlate.length} matchups
            </span>
          )}
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
          <input
            type="search"
            value={clubSearch}
            onChange={e => setClubSearch(e.target.value)}
            placeholder={devPreview ? 'Filter club or pitcher…' : 'Filter club (e.g. PHI, NYY)…'}
            aria-label="Filter scout reports"
            style={{
              height: 36,
              padding: '0 10px',
              borderRadius: 4,
              border: `1px solid ${BORDER_STRONG}`,
              background: '#FFFFFF',
              fontSize: 13,
              color: C.ink,
              minWidth: 195,
            }}
          />
          {!isSignedIn && (
            <button
              type="button"
              onClick={() => openSignup('scout_reports_follow')}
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
              + Get daily scout alerts (Free)
            </button>
          )}
        </div>
      </div>

      {/* ══════════════════════════════════════════════════════════════════
          DEV LIVE GAMEDAY ADVANCE SCOUTING CARDS
          ══════════════════════════════════════════════════════════════════ */}
      {isDev && devPreview ? (
        <div className="srh-dev-grid">
          {filteredDevSlate.map(m => (
            <article
              key={m.gamePk}
              style={{
                background: '#FFFFFF',
                border: `1px solid ${BORDER}`,
                borderRadius: 4,
                padding: '18px 20px',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                gap: 14,
              }}
            >
              {/* Matchup Header */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, paddingBottom: 10, borderBottom: `1px solid ${BORDER}` }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <span style={{ fontSize: 11, fontWeight: 900, letterSpacing: '0.07em', textTransform: 'uppercase', padding: '2px 8px', borderRadius: 3, background: '#EAF2FB', color: NAVY, border: `1px solid ${BORDER}` }}>
                    {m.timeLabel}
                  </span>
                  <span style={{ fontSize: 12.5, fontWeight: 700, color: C.body }}>{m.venue}</span>
                </div>
                <span
                  style={{
                    fontSize: 11,
                    fontWeight: 800,
                    padding: '2px 7px',
                    borderRadius: 3,
                    background: m.parkIndex >= 103 ? C.orangeTint : C.cream,
                    color: m.parkIndex >= 103 ? C.orangeText : C.body,
                    border: `1px solid ${m.parkIndex >= 103 ? C.orangeBorder : BORDER}`,
                  }}
                >
                  Park {m.parkIndex}
                </span>
              </div>

              {/* Head-to-Head Pitching Matchup Grid */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 10 }}>
                {[m.away, m.home].map(side => (
                  <div
                    key={side.abbr}
                    style={{
                      background: C.cream,
                      border: `1px solid ${BORDER}`,
                      borderRadius: 4,
                      padding: '12px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 6,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                      <Link
                        href={`/mlb/teams/${side.slug}`}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: 7, textDecoration: 'none', color: C.ink }}
                      >
                        <TeamMark id={side.id} abbr={side.abbr} size={22} />
                        <b style={{ fontSize: 14 }}>{side.abbr}</b>
                      </Link>
                      <span style={{ fontSize: 11, color: C.mute }}>{side.record}</span>
                    </div>

                    <div>
                      <Link
                        href={labPath('pitching', side.pitcher.id, side.pitcher.name)}
                        style={{ fontSize: 14, fontWeight: 900, color: NAVY, textDecoration: 'none' }}
                      >
                        {side.pitcher.name}
                      </Link>
                      <span style={{ fontSize: 11, color: C.mute, marginLeft: 5 }}>{side.pitcher.hand}</span>
                    </div>

                    <div style={{ display: 'flex', gap: 10, fontSize: 12, color: C.ink, fontWeight: 800 }}>
                      <span>{side.pitcher.era} ERA</span>
                      <span style={{ color: C.body }}>{side.pitcher.fip} FIP</span>
                      <span style={{ color: C.orangeText }}>{side.pitcher.kPct} K</span>
                    </div>

                    <div style={{ fontSize: 11.5, color: C.body }}>{side.pitcher.pitchNote}</div>
                  </div>
                ))}
              </div>

              {/* Key Statcast Matchup Angle + Bullpen Note */}
              <div style={{ background: C.cream, border: `1px solid ${BORDER}`, borderRadius: 4, padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: 4 }}>
                <div style={{ fontSize: 12.5, color: C.ink, lineHeight: 1.45 }}>
                  <b style={{ color: C.orangeText }}>Pitch-Shape Angle:</b> {m.matchupAngle}
                </div>
                <div style={{ fontSize: 11.5, color: C.mute }}>{m.bullpenNote}</div>
              </div>

              {/* Action Footer */}
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10, paddingTop: 8, borderTop: `1px solid ${BORDER}` }}>
                <Link
                  href={`/mlb/${m.slug}/scout-report`}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    minHeight: 36,
                    padding: '0 14px',
                    borderRadius: 4,
                    background: C.orange,
                    color: '#FFFFFF',
                    fontSize: 12.5,
                    fontWeight: 800,
                    textDecoration: 'none',
                  }}
                >
                  Open Full Scout Report →
                </Link>
                <div style={{ display: 'flex', gap: 12, fontSize: 12, fontWeight: 700 }}>
                  <Link href={`/mlb/teams/${m.away.slug}`} style={{ color: C.mute, textDecoration: 'none' }}>
                    {m.away.abbr} Desk
                  </Link>
                  <Link href={`/mlb/teams/${m.home.slug}`} style={{ color: C.mute, textDecoration: 'none' }}>
                    {m.home.abbr} Desk
                  </Link>
                </div>
              </div>
            </article>
          ))}
        </div>
      ) : (
        /* ════════════════════════════════════════════════════════════════
           REAL SEASON ARCHIVE (DAY / CLUB / LEAGUE BY MONTH)
           ════════════════════════════════════════════════════════════════ */
        <>
          {view === 'day' && (
            <div>
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10, marginBottom: 14 }}>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 800, color: C.ink }}>
                  Date:
                  <select
                    value={selectedDate}
                    onChange={e => setSelectedDate(e.target.value)}
                    style={{
                      height: 36,
                      padding: '0 10px',
                      borderRadius: 4,
                      border: `1px solid ${BORDER_STRONG}`,
                      background: '#FFFFFF',
                      font: 'inherit',
                      fontSize: 13,
                      color: C.ink,
                    }}
                  >
                    {[...days].reverse().map(d => (
                      <option key={d} value={d}>
                        {longDay(d)} ({d})
                      </option>
                    ))}
                  </select>
                </label>
                <span style={{ fontSize: 12.5, color: C.mute }}>
                  {dayGames.length} {dayGames.length === 1 ? 'scout report' : 'scout reports'}
                </span>
              </div>

              {dayGames.length === 0 ? (
                <div style={{ background: '#FFFFFF', border: `1px solid ${BORDER}`, borderRadius: 4, padding: 24, color: C.mute, fontSize: 14 }}>
                  No games found for {selectedDate}.
                </div>
              ) : (
                <div className="srh-archive-grid">
                  {dayGames.map(g => (
                    <ArchiveGameCard key={g.gamePk} g={g} />
                  ))}
                </div>
              )}
            </div>
          )}

          {view === 'team' && (
            <div>
              <div style={{ background: '#FFFFFF', border: `1px solid ${BORDER}`, borderRadius: 4, padding: 14, marginBottom: 16 }}>
                {(['AL', 'NL'] as const).map(leagueCode => (
                  <div key={leagueCode} style={{ marginBottom: leagueCode === 'AL' ? 10 : 0 }}>
                    <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.09em', textTransform: 'uppercase', color: C.mute, marginBottom: 6 }}>
                      {leagueCode === 'AL' ? 'American League' : 'National League'}
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                      {MLB_TEAMS.filter(t => t.league === leagueCode)
                        .sort((a, b) => a.division.localeCompare(b.division) || a.name.localeCompare(b.name))
                        .map(t => (
                          <button
                            key={t.id}
                            type="button"
                            className="srh-club-chip"
                            data-active={selectedTeam.id === t.id ? 'true' : 'false'}
                            onClick={() => setSelectedTeamAbbr(t.abbrev)}
                          >
                            {t.abbrev}
                          </button>
                        ))}
                    </div>
                  </div>
                ))}
              </div>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <TeamMark id={selectedTeam.id} abbr={selectedTeam.abbrev} size={30} />
                  <div>
                    <h2 style={{ margin: 0, fontSize: 20, fontWeight: 900, color: C.ink }}>{selectedTeam.name}</h2>
                    <div style={{ fontSize: 12.5, color: C.mute }}>
                      {records[selectedTeam.id] ? `${records[selectedTeam.id].w}-${records[selectedTeam.id].l} regular season · ` : ''}
                      {teamGames.length} scout reports
                    </div>
                  </div>
                </div>
                <Link href={`/mlb/teams/${selectedTeam.slug}`} style={{ fontSize: 13, fontWeight: 800, color: C.orangeText, textDecoration: 'none' }}>
                  Open {selectedTeam.short} Club Desk →
                </Link>
              </div>

              <div className="srh-archive-grid">
                {[...teamGames].reverse().slice(0, 48).map(g => (
                  <ArchiveGameCard key={g.gamePk} g={g} focusTeamId={selectedTeam.id} showDate />
                ))}
              </div>
            </div>
          )}

          {view === 'league' && (
            <div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 16 }}>
                {months.map(m => (
                  <button
                    key={m}
                    type="button"
                    className="srh-pill"
                    data-active={m === selectedMonth ? 'true' : 'false'}
                    onClick={() => setSelectedMonth(m)}
                  >
                    {monthName(m)}
                  </button>
                ))}
              </div>

              {monthDays.map(d => {
                const list = filteredArchive.filter(g => g.date === d)
                if (list.length === 0) return null
                return (
                  <section key={d} style={{ marginBottom: 22 }}>
                    <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, marginBottom: 10 }}>
                      <h2 style={{ margin: 0, fontSize: 16, fontWeight: 900, color: C.ink }}>{longDay(d)}</h2>
                      <span style={{ fontSize: 12, fontWeight: 700, color: C.mute }}>
                        {list.length} {list.length === 1 ? 'report' : 'reports'}
                      </span>
                    </div>
                    <div className="srh-archive-grid">
                      {list.map(g => (
                        <ArchiveGameCard key={g.gamePk} g={g} />
                      ))}
                    </div>
                  </section>
                )
              })}
            </div>
          )}
        </>
      )}
    </div>
  )
}

function ArchiveGameCard({
  g,
  focusTeamId,
  showDate,
}: {
  g: SeasonGame
  focusTeamId?: number
  showDate?: boolean
}) {
  const hasScore = g.final && g.away.score != null && g.home.score != null
  const awayWon = hasScore && g.away.score! > g.home.score!
  const homeWon = hasScore && g.home.score! > g.away.score!

  return (
    <article
      style={{
        background: '#FFFFFF',
        border: `1px solid ${BORDER}`,
        borderRadius: 4,
        padding: '12px 14px',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        gap: 10,
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11, fontWeight: 800, color: C.mute, paddingBottom: 6, borderBottom: `1px solid ${BORDER}` }}>
        <span>
          {showDate ? shortDay(g.date) : g.final ? g.status : timeET(g.startUtc)}
        </span>
        {g.series ? (
          <span style={{ color: C.orangeText }}>{g.series}</span>
        ) : (
          <span>{g.final ? 'FINAL' : 'SCHEDULED'}</span>
        )}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        {[
          { side: g.away, won: awayWon },
          { side: g.home, won: homeWon },
        ].map(({ side, won }) => (
          <div key={side.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7, minWidth: 0 }}>
              <TeamMark id={side.id} abbr={side.abbr} size={20} />
              <span
                style={{
                  fontSize: 13.5,
                  fontWeight: won || side.id === focusTeamId ? 900 : 700,
                  color: C.ink,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {side.abbr}
              </span>
            </span>
            <b style={{ fontSize: 15, color: won ? C.orangeText : C.ink }}>
              {hasScore ? side.score : '—'}
            </b>
          </div>
        ))}
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, paddingTop: 6, borderTop: `1px solid ${BORDER}`, fontSize: 12, fontWeight: 800 }}>
        <Link href={`/mlb/${g.slug}/scout-report`} style={{ color: C.orangeText, textDecoration: 'none' }}>
          Scout Report →
        </Link>
        {g.final && (
          <Link href={`/mlb/${g.slug}/postgame`} style={{ color: NAVY, textDecoration: 'none' }}>
            Box Score →
          </Link>
        )}
      </div>
    </article>
  )
}
