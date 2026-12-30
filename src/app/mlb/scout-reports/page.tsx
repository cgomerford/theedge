// src/app/mlb/scout-reports/page.tsx
//
// Advance Scouting Dossier Hub: browse every MLB scout report of the season by Day, Club (30), or League Month.
// In dev mode only (NODE_ENV === 'development'), passes isDev=true so the pre-game scouting preview toggle is available.

import SiteHeader from '@/components/SiteHeader'
import Breadcrumbs from '@/components/Breadcrumbs'
import { BreadcrumbSchema } from '@/components/StructuredData'
import { pageMeta } from '@/lib/seo'
import { MLB_TEAMS } from '@/lib/teams'
import { getSeasonGames, recordsOf } from '@/lib/scout-index'
import { todayET } from '@/lib/scores-page'
import ScoutReportsHubClient from '@/components/scout/ScoutReportsHubClient'
import { C, DISPLAY, SANS } from '@/components/team/ui'

export const metadata = pageMeta({
  title: 'MLB Scout Reports & Advance Scouting Dossiers',
  description:
    'Pre-game MLB scout reports for every matchup of the season: probable pitcher pitch shapes, H2H matchups, bullpen leverage, ballpark factors, and box scores.',
  path: '/mlb/scout-reports',
})

export const revalidate = 600

type Q = { view?: string; month?: string; team?: string; date?: string; year?: string }

function defaultYear(): number {
  const t = todayET()
  return Number(t.slice(5, 7)) < 3 ? Number(t.slice(0, 4)) - 1 : Number(t.slice(0, 4))
}

export default async function ScoutReportsPage({ searchParams }: { searchParams: Promise<Q> }) {
  const q = await searchParams
  const yr = Number(q.year)
  const year = Number.isInteger(yr) && yr >= 2015 && yr <= defaultYear() ? yr : defaultYear()
  const initialView: 'day' | 'team' | 'league' =
    q.view === 'team' || q.view === 'league' || q.view === 'day' ? q.view : 'day'

  const games = await getSeasonGames(year)
  const today = todayET()
  const days = [...new Set(games.map(g => g.date))].sort()
  const fallbackDay = days.filter(d => d <= today).pop() ?? days[0] ?? null
  const initialDate = q.date && /^\d{4}-\d{2}-\d{2}$/.test(q.date) ? q.date : fallbackDay
  const months = [...new Set(days.map(d => d.slice(0, 7)))]
  const initialMonth = q.month && months.includes(q.month) ? q.month : (initialDate ? initialDate.slice(0, 7) : null)
  const team = MLB_TEAMS.find(t => t.abbrev === (q.team ?? '').toUpperCase()) ?? null
  const recordsMap = recordsOf(games)
  const recordsObj: Record<number, { w: number; l: number }> = {}
  for (const [id, rec] of recordsMap.entries()) recordsObj[id] = rec
  const isDev = process.env.NODE_ENV === 'development'

  return (
    <main style={{ minHeight: '100vh', background: C.cream, color: C.ink, fontFamily: SANS }}>
      <BreadcrumbSchema
        items={[
          { name: 'Home', path: '/' },
          { name: 'MLB', path: '/mlb' },
          { name: 'Scout Reports', path: '/mlb/scout-reports' },
        ]}
      />
      <SiteHeader variant="page" />
      <Breadcrumbs
        items={[
          { name: 'Home', path: '/' },
          { name: 'MLB', path: '/mlb' },
          { name: 'Scout Reports', path: '/mlb/scout-reports' },
        ]}
      />

      <div className="x9-wrap" style={{ paddingTop: 18, paddingBottom: 72 }}>
        <header
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'flex-end',
            justifyContent: 'space-between',
            gap: '12px 24px',
            padding: '20px 24px 18px',
            background: `linear-gradient(105deg, color-mix(in srgb, ${C.orangeTint} 60%, ${C.card}) 0%, ${C.card} 52%, color-mix(in srgb, ${C.blueTint} 52%, ${C.card}) 100%)`,
            border: `1px solid ${C.line}`,
            borderTop: `2px solid ${C.orange}`,
            borderRadius: 6,
            boxShadow: '0 1px 2px rgba(35, 31, 27, 0.03)',
            marginBottom: 16,
          }}
        >
          <div>
            <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.11em', textTransform: 'uppercase', color: C.orangeText }}>
              MLB Advance Scouting Desk · {year}
            </div>
            <h1
              style={{
                margin: '3px 0 4px',
                fontFamily: DISPLAY,
                fontSize: 'clamp(28px, 3.6vw, 40px)',
                fontWeight: 900,
                letterSpacing: '-0.025em',
                lineHeight: 1.05,
                color: C.ink,
              }}
            >
              MLB Scout Reports
            </h1>
            <p style={{ margin: 0, fontSize: 14, color: C.body, maxWidth: 740 }}>
              Every pre-game scouting dossier of the {year} season: probable pitcher shapes, H2H matchups, bullpen leverage, ballpark factors, and post-game box scores.
            </p>
          </div>
        </header>

        <ScoutReportsHubClient
          year={year}
          initialView={initialView}
          initialDate={initialDate}
          initialMonth={initialMonth}
          initialTeamAbbr={team?.abbrev ?? null}
          games={games}
          records={recordsObj}
          todayIso={today}
          isDev={isDev}
        />
      </div>
    </main>
  )
}
