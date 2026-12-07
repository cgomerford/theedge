// /mlb/scores: Out-of-Town Scoreboard & live MLB scores command center.
// Server-rendered. Canonical URL carries no query string; ?date=YYYY-MM-DD picks the day.
// Off-season (or any day with no games and no date picked): shows the last day with games.
// In dev mode only (NODE_ENV === 'development'), passes isDev=true so the Out-of-Town live preview toggle is available.

import Link from 'next/link'
import SiteHeader from '@/components/SiteHeader'
import MLBSubNav from '@/components/MLBSubNav'
import { BreadcrumbSchema } from '@/components/StructuredData'
import { pageMeta } from '@/lib/seo'
import ScoresStrip from '@/components/scores/ScoresStrip'
import OutOfTownScoreboardClient from '@/components/scores/OutOfTownScoreboardClient'
import {
  getGamesOn,
  getStrip,
  lastDayWithGames,
  nextGameAfter,
  shiftDay,
  todayET,
} from '@/lib/scores-page'
import { C, DISPLAY, SANS } from '@/components/team/ui'

export const metadata = pageMeta({
  title: 'MLB Scores & Live Out-of-Town Scoreboard',
  description:
    'Live MLB scores, 9-inning line scores, base runners, probable pitchers, winning/losing/saving decisions, and direct links to every Statcast scout report and box score.',
  path: '/mlb/scores',
})

const BORDER = '#ECE8E0'
const BORDER_STRONG = '#DDD7CC'

const longDay = (d: string) =>
  new Date(`${d}T12:00:00`).toLocaleDateString('en-US', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })

const shortDay = (d: string) =>
  new Date(`${d}T12:00:00`).toLocaleDateString('en-US', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  })

export default async function ScoresPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string }>
}) {
  const { date: asked } = await searchParams
  const today = todayET()
  const picked = asked && /^\d{4}-\d{2}-\d{2}$/.test(asked) ? asked : null
  let date = picked ?? today
  let games = await getGamesOn(date)
  let fallbackNote: string | null = null

  if (!picked && games.length === 0) {
    const prev = await lastDayWithGames(today)
    if (prev) {
      date = prev
      games = await getGamesOn(prev)
      fallbackNote = `No MLB games today. Showing ${longDay(prev)}, the last day with games.`
    }
  }

  const [next, strip] = await Promise.all([nextGameAfter(date), getStrip(date)])
  const noGamesToday = fallbackNote != null || (!picked && date === today && games.length === 0)
  const anyIfNeeded = games.some(g => g.label?.endsWith('*'))
  const isDev = process.env.NODE_ENV === 'development'

  return (
    <main style={{ minHeight: '100vh', background: C.cream, color: C.ink, fontFamily: SANS }}>
      <BreadcrumbSchema
        items={[
          { name: 'Home', path: '/' },
          { name: 'MLB', path: '/mlb' },
          { name: 'Scores', path: '/mlb/scores' },
        ]}
      />
      <SiteHeader variant="page" />
      <MLBSubNav />

      <div className="x9-wrap" style={{ paddingTop: 24, paddingBottom: 72 }}>
        {/* Command Header + Date Navigator */}
        <header
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'flex-end',
            justifyContent: 'space-between',
            gap: '12px 24px',
            paddingBottom: 16,
            borderBottom: `2px solid ${C.ink}`,
            marginBottom: 14,
          }}
        >
          <div>
            <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.11em', textTransform: 'uppercase', color: C.orangeText }}>
              MLB Out-of-Town Scoreboard
            </div>
            <h1
              style={{
                margin: '3px 0 0',
                fontFamily: DISPLAY,
                fontSize: 'clamp(28px, 3.6vw, 40px)',
                fontWeight: 900,
                letterSpacing: '-0.025em',
                lineHeight: 1.05,
                color: C.ink,
              }}
            >
              MLB Scores
            </h1>
          </div>

          {/* Date Controls */}
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
            <Link
              href={`/mlb/scores?date=${shiftDay(date, -1)}`}
              aria-label="Previous day"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                minHeight: 38,
                padding: '0 12px',
                border: `1px solid ${BORDER}`,
                borderRadius: 8,
                background: '#FFFFFF',
                color: C.ink,
                fontSize: 13,
                fontWeight: 800,
                textDecoration: 'none',
              }}
            >
              ← Prev
            </Link>
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                minHeight: 38,
                padding: '0 14px',
                border: `1px solid ${BORDER}`,
                borderRadius: 8,
                background: '#FFFFFF',
                fontSize: 13.5,
                fontWeight: 900,
                color: C.ink,
              }}
            >
              {longDay(date)}
            </span>
            <Link
              href={`/mlb/scores?date=${shiftDay(date, 1)}`}
              aria-label="Next day"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                minHeight: 38,
                padding: '0 12px',
                border: `1px solid ${BORDER}`,
                borderRadius: 8,
                background: '#FFFFFF',
                color: C.ink,
                fontSize: 13,
                fontWeight: 800,
                textDecoration: 'none',
              }}
            >
              Next →
            </Link>
            <form method="get" action="/mlb/scores" style={{ display: 'flex', gap: 6 }}>
              <input
                type="date"
                name="date"
                defaultValue={date}
                aria-label="Choose a date"
                style={{
                  height: 38,
                  border: `1px solid ${BORDER_STRONG}`,
                  borderRadius: 8,
                  padding: '0 10px',
                  background: '#FFFFFF',
                  font: 'inherit',
                  fontSize: 13,
                  color: C.ink,
                }}
              />
              <button
                type="submit"
                style={{
                  height: 38,
                  border: `1px solid ${C.ink}`,
                  borderRadius: 8,
                  background: C.ink,
                  color: '#FFFFFF',
                  padding: '0 14px',
                  fontWeight: 800,
                  fontSize: 13,
                  cursor: 'pointer',
                  font: 'inherit',
                }}
              >
                Go
              </button>
            </form>
          </div>
        </header>

        <ScoresStrip days={strip} selected={date} />

        <OutOfTownScoreboardClient
          date={date}
          longDateLabel={longDay(date)}
          games={games}
          fallbackNote={fallbackNote}
          noGamesToday={noGamesToday}
          nextGame={
            next
              ? {
                  date: next.date,
                  label: next.label,
                  matchup: next.matchup,
                  shortDate: shortDay(next.date),
                }
              : null
          }
          isDev={isDev}
        />

        <p style={{ fontSize: 12, color: C.mute, marginTop: 18 }}>
          {anyIfNeeded ? '* Played only if necessary. ' : ''}
          Live linescores, base runners, and decisions powered by the MLB Stats API. Full Statcast box scores live on each game&apos;s postgame page.
        </p>
      </div>
    </main>
  )
}
