// /mlb/scores: Out-of-Town Scoreboard & live MLB scores command center.
// Server-rendered in the rebuilt Pitching/Batting Lab shell (left 176px vertical rail, hairline command header,
// unified sand-tray controls, 6px hairline cards). Canonical URL carries no query string; ?date=YYYY-MM-DD picks the day.

import Link from 'next/link'
import SiteHeader from '@/components/SiteHeader'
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

const SCORES_SHELL_CSS = `
.sc-root{min-height:100vh;background:${C.cream};color:${C.ink};font-family:${SANS};font-variant-numeric:tabular-nums}
.sc-root *{box-sizing:border-box}
.sc-shell{width:100%;margin:0 auto;padding:16px 16px 72px}
.sc-head{background:linear-gradient(105deg,color-mix(in srgb,${C.orangeTint} 65%,${C.card}) 0%,${C.card} 52%,color-mix(in srgb,${C.blueTint} 55%,${C.card}) 100%);border:1px solid ${C.line};border-top:2px solid ${C.orange};border-radius:6px;padding:20px 20px 18px;display:flex;flex-wrap:wrap;align-items:flex-end;justify-content:space-between;gap:14px 24px;box-shadow:0 1px 2px rgba(35,31,27,.03)}
.sc-kick{font-size:10px;font-weight:800;letter-spacing:.14em;text-transform:uppercase;color:${C.orangeText}}
.sc-title{margin:4px 0 0;font-family:${DISPLAY};font-size:clamp(28px,3.2vw,38px);font-weight:800;letter-spacing:-.02em;line-height:1.05;color:${C.ink}}
.sc-sub{font-size:13px;color:${C.mute};margin-top:6px;line-height:1.45}
.sc-sub strong{color:${C.ink};font-weight:700}
.sc-dates{display:flex;flex-wrap:wrap;align-items:center;gap:6px}
.sc-btn{display:inline-flex;align-items:center;justify-content:center;min-height:44px;padding:0 13px;border:1px solid ${C.lineStrong};border-radius:6px;background:${C.card};color:${C.ink};font:inherit;font-size:13px;font-weight:700;text-decoration:none;cursor:pointer;white-space:nowrap;transition:background .15s,border-color .15s,transform .1s ease-out}
.sc-btn:hover{background:${C.sand};border-color:${C.stone}}
.sc-btn:active{transform:scale(.98)}
.sc-btn.pri{border-color:${C.orangeBorder};background:${C.orangeTint};color:${C.orangeText}}
.sc-btn.pri:hover{background:${C.orange};border-color:${C.orange};color:#FFFFFF}
.sc-input{height:44px;border:1px solid ${C.lineStrong};border-radius:6px;padding:0 10px;background:${C.card};font:inherit;font-size:13px;font-weight:600;color:${C.ink}}
.sc-desk{margin-top:16px;display:grid;grid-template-columns:minmax(0,1fr);gap:16px;align-items:start}
.sc-desk>*{min-width:0;max-width:100%}
.sc-nav{background:${C.card};border:1px solid ${C.line};border-radius:6px;padding:8px;min-width:0;box-shadow:0 1px 2px rgba(35,31,27,.03)}
.sc-nav h2{margin:12px 8px 4px;font-size:10px;font-weight:800;letter-spacing:.14em;text-transform:uppercase;color:${C.orangeText}}
.sc-nav>div:nth-child(2) h2{color:${C.blueText}}
.sc-nav>div:first-child h2{margin-top:4px}
.sc-nav a{display:flex;align-items:center;min-height:36px;padding:0 8px;border-radius:6px;border:1px solid transparent;font-size:13px;font-weight:600;color:${C.ink};text-decoration:none;white-space:nowrap;transition:background .15s,transform .1s ease-out}
.sc-nav a:hover{background:${C.sand}}
.sc-nav a:active{transform:scale(.985)}
.sc-nav a[aria-current="page"]{background:${C.orangeTint};border-color:${C.orangeBorder};color:${C.orangeText};font-weight:800}
.sc-nav a:focus-visible,.sc-btn:focus-visible,.sc-input:focus-visible{outline:2px solid ${C.orange};outline-offset:-2px}
.sc-main{min-width:0;display:flex;flex-direction:column;gap:14px}
.sc-foot{font-size:11.5px;color:${C.faint};margin:4px 0 0;line-height:1.5}
@media (prefers-reduced-motion:reduce){.sc-btn,.sc-nav a{transition:none;transform:none}}
@media (max-width:899px){
  .sc-nav{display:flex;overflow-x:auto;gap:4px;scroll-snap-type:x proximity;scrollbar-width:none}
  .sc-nav::-webkit-scrollbar{display:none}
  .sc-nav>div{display:flex;gap:4px;flex:0 0 auto}
  .sc-nav h2{display:none}
  .sc-nav a{min-height:44px;padding:0 12px;scroll-snap-align:start}
}
@media (min-width:640px){
  .sc-shell{padding:20px 24px 88px}
  .sc-head{padding:24px 24px 20px}
}
@media (min-width:900px){
  .sc-desk{grid-template-columns:176px minmax(0,1fr);gap:16px}
  .sc-nav{position:sticky;top:76px}
}
@media (min-width:1360px){
  .sc-shell{padding:24px 32px 96px}
}
`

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
    <main className="sc-root">
      <style>{SCORES_SHELL_CSS}</style>
      <BreadcrumbSchema
        items={[
          { name: 'Home', path: '/' },
          { name: 'MLB', path: '/mlb' },
          { name: 'Scores', path: '/mlb/scores' },
        ]}
      />
      <SiteHeader variant="page" />

      <div className="sc-shell">
        {/* Lab Command Header + Date Controls */}
        <header className="sc-head">
          <div style={{ minWidth: 0 }}>
            <div className="sc-kick">Major League Baseball · Out-of-Town Scoreboard</div>
            <h1 className="sc-title">MLB Scores</h1>
            <div className="sc-sub">
              <strong>{longDay(date)}</strong>
              {games.length > 0 ? ` · ${games.length} game${games.length === 1 ? '' : 's'} on slate` : ''}
            </div>
          </div>

          <div className="sc-dates">
            <Link href={`/mlb/scores?date=${shiftDay(date, -1)}`} aria-label="Previous day" className="sc-btn">
              ← Prev
            </Link>
            <Link href={`/mlb/scores?date=${shiftDay(date, 1)}`} aria-label="Next day" className="sc-btn">
              Next →
            </Link>
            <form method="get" action="/mlb/scores" style={{ display: 'flex', gap: 6 }}>
              <input
                type="date"
                name="date"
                defaultValue={date}
                aria-label="Choose a date"
                className="sc-input"
              />
              <button type="submit" className="sc-btn pri">
                Go
              </button>
            </form>
          </div>
        </header>

        {/* 2-Zone Lab Shell: 176px left navigation rail + scoreboard canvas */}
        <div className="sc-desk">
          <nav className="sc-nav" aria-label="MLB sections">
            <div>
              <h2>MLB</h2>
              <Link href="/mlb">Overview</Link>
              <Link href="/mlb/scores" aria-current="page">Scores</Link>
              <Link href="/mlb?tab=leaders">Leaders</Link>
              <Link href="/mlb?tab=standings">Standings</Link>
              <Link href="/mlb?tab=clubs">Every club</Link>
            </div>
            <div>
              <h2>Environment</h2>
              <Link href="/mlb?tab=scoring">Scoring</Link>
              <Link href="/mlb?tab=pitching">Pitching</Link>
              <Link href="/mlb?tab=batted-balls">Batted balls</Link>
              <Link href="/mlb?tab=abs">ABS challenges</Link>
            </div>
            <div>
              <h2>Labs</h2>
              <Link href="/mlb/lab/pitching-lab">Pitching Lab</Link>
              <Link href="/mlb/lab/batting-lab">Batting Lab</Link>
              <Link href="/mlb/lab/pitch-shape">Pitch Shape</Link>
              <Link href="/mlb/stats">Leaderboards</Link>
            </div>
          </nav>

          <div className="sc-main">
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

            <p className="sc-foot">
              {anyIfNeeded ? '* Played only if necessary. ' : ''}
              Live linescores, base runners, and decisions powered by the MLB Stats API. Full Statcast box scores live on each game&apos;s postgame page.
            </p>
          </div>
        </div>
      </div>
    </main>
  )
}
