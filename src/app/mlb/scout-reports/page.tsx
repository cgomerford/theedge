// src/app/mlb/scout-reports/page.tsx
//
// Every scout report of the season in one place, three ways in: League (the whole league, one month at a time, grouped by day),
// Team (one club's whole season, game by game) and Day (one date). Plain links and query strings only, so it is server-rendered and
// cacheable: ?view=league|team|day, ?month=YYYY-MM, ?team=<abbrev>, ?date=YYYY-MM-DD, ?year=YYYY.
// Source: MLB Stats API schedule via src/lib/scout-index.ts. Each game links to /mlb/[slug]/scout-report; finished games also link to the box score.
import Link from 'next/link'
import SiteHeader from '@/components/SiteHeader'
import MLBSubNav from '@/components/MLBSubNav'
import { TeamMark } from '@/components/home/Logo'
import { BreadcrumbSchema } from '@/components/StructuredData'
import { pageMeta } from '@/lib/seo'
import { MLB_TEAMS } from '@/lib/teams'
import { getSeasonGames, recordsOf, type SeasonGame } from '@/lib/scout-index'
import { todayET } from '@/lib/scores-page'

export const metadata = pageMeta({
  title: 'MLB scout reports by league, team and day',
  description: "Every game's scout report for the season: browse the whole league by month, one club's full season, or a single day, with links to each game's box score.",
  path: '/mlb/scout-reports',
})

export const revalidate = 600

const MUTE = '#8a8275', LINE = '#e7e2d8', ORANGE = '#FF5722'
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const longDay = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('en-US', { weekday: 'long', day: 'numeric', month: 'long' })
const shortDay = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('en-US', { weekday: 'short', day: 'numeric', month: 'short' })
const timeET = (utc: string) => new Date(utc).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' }) + ' ET'
const shift = (d: string, by: number) => { const x = new Date(`${d}T12:00:00Z`); x.setUTCDate(x.getUTCDate() + by); return x.toISOString().slice(0, 10) }
const monthName = (ym: string) => MONTHS[Number(ym.slice(5, 7)) - 1]

type View = 'league' | 'team' | 'day'
type Q = { view?: string; month?: string; team?: string; date?: string; year?: string }

function href(year: number, q: { view: View; month?: string; team?: string; date?: string }): string {
  const p = new URLSearchParams({ view: q.view })
  if (q.month) p.set('month', q.month)
  if (q.team) p.set('team', q.team)
  if (q.date) p.set('date', q.date)
  if (year !== defaultYear()) p.set('year', String(year))
  return `/mlb/scout-reports?${p.toString()}`
}
function defaultYear(): number {
  const t = todayET()
  return Number(t.slice(5, 7)) < 3 ? Number(t.slice(0, 4)) - 1 : Number(t.slice(0, 4))
}

const pill = (on: boolean): React.CSSProperties => ({ display: 'inline-block', padding: '6px 12px', border: `1px solid ${on ? '#1A1A1A' : LINE}`, background: on ? '#1A1A1A' : '#fff', color: on ? '#FAF8F3' : '#1A1A1A', borderRadius: 6, fontSize: 13, fontWeight: 800, textDecoration: 'none', whiteSpace: 'nowrap' })
const linkStyle: React.CSSProperties = { color: ORANGE, fontWeight: 800, fontSize: 14, textDecoration: 'none', whiteSpace: 'nowrap' }

function Row({ g, focus, dateLabel }: { g: SeasonGame; focus?: number; dateLabel?: string }) {
  const hasScore = g.final && g.away.score != null && g.home.score != null
  const winner = hasScore ? (g.away.score! > g.home.score! ? g.away.id : g.home.id) : null
  const side = (t: SeasonGame['away']) => (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontWeight: winner === t.id || t.id === focus ? 800 : 500, fontSize: 16, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
      <TeamMark id={t.id} abbr={t.abbr} size={24} /><span>{hasScore ? t.score : ''}</span>
    </span>
  )
  const state = g.final ? g.status : /postponed|cancelled|suspended/i.test(g.status) ? g.status : timeET(g.startUtc)
  return (
    <li className="sr-row" style={{ borderTop: `1px solid ${LINE}`, padding: '10px 0', display: 'grid', gridTemplateColumns: `${dateLabel ? 96 : 64}px minmax(0,1fr) 120px auto`, gap: '6px 18px', alignItems: 'center' }}>
      <span style={{ fontSize: 13, display: 'flex', flexDirection: 'column' }}>{dateLabel && <span style={{ color: MUTE }}>{dateLabel}</span>}<b>{g.series ?? ''}</b></span>
      <span style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 22px' }}>{side(g.away)}{side(g.home)}</span>
      <span style={{ fontSize: 13, color: MUTE }}>{state}</span>
      <span style={{ display: 'flex', gap: 16 }}>
        <Link href={`/mlb/${g.slug}/scout-report`} style={linkStyle}>Scout report</Link>
        {g.final && <Link href={`/mlb/${g.slug}/postgame`} style={{ ...linkStyle, color: '#1A1A1A', fontWeight: 700 }}>Box score</Link>}
      </span>
    </li>
  )
}

const Empty = ({ children }: { children: React.ReactNode }) => <p style={{ fontSize: 15, color: MUTE, padding: '14px 0', borderTop: `1px solid ${LINE}` }}>{children}</p>

export default async function ScoutReportsPage({ searchParams }: { searchParams: Promise<Q> }) {
  const q = await searchParams
  const yr = Number(q.year)
  const year = Number.isInteger(yr) && yr >= 2015 && yr <= defaultYear() ? yr : defaultYear()
  const view: View = q.view === 'team' || q.view === 'day' ? q.view : 'league'
  const games = await getSeasonGames(year)
  const today = todayET()

  // Days that have games, newest-relevant default: today if it has games, else the last day on or before today, else the first day.
  const days = [...new Set(games.map(g => g.date))].sort()
  const fallbackDay = days.filter(d => d <= today).pop() ?? days[0] ?? null
  const date = q.date && /^\d{4}-\d{2}-\d{2}$/.test(q.date) ? q.date : fallbackDay
  const months = [...new Set(days.map(d => d.slice(0, 7)))]
  const month = q.month && months.includes(q.month) ? q.month : (date ? date.slice(0, 7) : null)
  const team = MLB_TEAMS.find(t => t.abbrev === (q.team ?? '').toUpperCase()) ?? null
  const records = recordsOf(games)

  const tabs: { v: View; label: string }[] = [{ v: 'league', label: 'League' }, { v: 'team', label: 'Team' }, { v: 'day', label: 'Day' }]

  return (
    <main style={{ minHeight: '100vh', background: '#FAF8F3', color: '#1A1A1A' }}>
      <BreadcrumbSchema items={[{ name: 'Home', path: '/' }, { name: 'MLB', path: '/mlb' }, { name: 'Scout reports', path: '/mlb/scout-reports' }]} />
      <SiteHeader variant="page" />
      <MLBSubNav />
      <style>{`@media (max-width:820px){.sr-row{grid-template-columns:minmax(0,1fr)!important}}`}</style>
      <div style={{ maxWidth: 1800, margin: '0 auto', padding: '28px 32px 80px' }}>
        <div style={{ fontSize: 12, fontWeight: 800, letterSpacing: '.14em', textTransform: 'uppercase', color: ORANGE }}>Scout reports</div>
        <h1 style={{ margin: '4px 0 6px', fontSize: 'clamp(34px, 6vw, 56px)', fontWeight: 800, letterSpacing: '-0.02em', lineHeight: 1.02 }}>Every {year} scout report</h1>
        <p style={{ margin: '0 0 18px', maxWidth: 1000, fontSize: 15, color: '#5b5347' }}>
          {games.length > 0 ? `${games.length.toLocaleString('en-US')} games` : 'No games loaded'}: browse the whole league, one club or one day. Each game has its own scout report; finished games also link to the box score.
        </p>

        <div role="tablist" aria-label="View" style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 18 }}>
          {tabs.map(t => <Link key={t.v} role="tab" aria-selected={view === t.v} href={href(year, { view: t.v, month: month ?? undefined, team: team?.abbrev, date: date ?? undefined })} style={pill(view === t.v)}>{t.label}</Link>)}
        </div>

        {games.length === 0 && <Empty>The {year} schedule is not available right now. Try again in a few minutes.</Empty>}

        {games.length > 0 && view === 'league' && month && (
          <>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 14 }}>
              {months.map(m => <Link key={m} href={href(year, { view: 'league', month: m })} style={pill(m === month)}>{monthName(m)}</Link>)}
            </div>
            {days.filter(d => d.startsWith(month)).map(d => {
              const dayGames = games.filter(g => g.date === d)
              return (
                <section key={d} style={{ marginBottom: 18 }}>
                  <h2 style={{ margin: '0 0 4px', fontSize: 18, fontWeight: 800, display: 'flex', gap: 12, alignItems: 'baseline' }}>
                    <Link href={href(year, { view: 'day', date: d })} style={{ color: 'inherit', textDecoration: 'none' }}>{longDay(d)}</Link>
                    <span style={{ fontSize: 13, fontWeight: 700, color: MUTE }}>{dayGames.length} {dayGames.length === 1 ? 'game' : 'games'}</span>
                  </h2>
                  <ul style={{ listStyle: 'none', margin: 0, padding: 0, borderBottom: `1px solid ${LINE}` }}>{dayGames.map(g => <Row key={g.gamePk} g={g} />)}</ul>
                </section>
              )
            })}
          </>
        )}

        {games.length > 0 && view === 'team' && (
          <>
            {(['AL', 'NL'] as const).map(lg => (
              <div key={lg} style={{ marginBottom: 12 }}>
                <div style={{ fontSize: 12, fontWeight: 800, letterSpacing: '.12em', color: MUTE, margin: '0 0 6px' }}>{lg === 'AL' ? 'AMERICAN LEAGUE' : 'NATIONAL LEAGUE'}</div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  {MLB_TEAMS.filter(t => t.league === lg).sort((a, b) => a.division.localeCompare(b.division) || a.name.localeCompare(b.name)).map(t => <Link key={t.id} href={href(year, { view: 'team', team: t.abbrev })} style={pill(team?.id === t.id)}>{t.abbrev}</Link>)}
                </div>
              </div>
            ))}
            {!team ? <Empty>Choose a club to see every scout report of its {year} season.</Empty> : (() => {
              const mine = games.filter(g => g.away.id === team.id || g.home.id === team.id)
              const rec = records.get(team.id)
              return (
                <>
                  <h2 style={{ margin: '18px 0 4px', fontSize: 26, fontWeight: 800, display: 'flex', alignItems: 'center', gap: 12 }}>
                    <TeamMark id={team.id} abbr={team.abbrev} size={32} />{team.name}
                    <span style={{ fontSize: 14, fontWeight: 700, color: MUTE }}>{rec ? `${rec.w}-${rec.l} regular season · ` : ''}{mine.length} {mine.length === 1 ? 'game' : 'games'}</span>
                  </h2>
                  {mine.length === 0 ? <Empty>No {year} games found for the {team.short}.</Empty> : months.map(m => {
                    const inMonth = mine.filter(g => g.date.startsWith(m))
                    if (inMonth.length === 0) return null
                    return (
                      <section key={m} style={{ marginBottom: 14 }}>
                        <h3 style={{ margin: '12px 0 4px', fontSize: 15, fontWeight: 800, color: ORANGE, textTransform: 'uppercase', letterSpacing: '.1em' }}>{monthName(m)}</h3>
                        <ul style={{ listStyle: 'none', margin: 0, padding: 0, borderBottom: `1px solid ${LINE}` }}>
                          {inMonth.map(g => <Row key={g.gamePk} g={g} focus={team.id} dateLabel={shortDay(g.date)} />)}
                        </ul>
                      </section>
                    )
                  })}
                </>
              )
            })()}
          </>
        )}

        {games.length > 0 && view === 'day' && date && (() => {
          const dayGames = games.filter(g => g.date === date)
          const mDays = days.filter(d => d.startsWith(date.slice(0, 7)))
          return (
            <>
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px 16px', marginBottom: 12 }}>
                <Link href={href(year, { view: 'day', date: shift(date, -1) })} style={{ fontWeight: 800, color: 'inherit', textDecoration: 'none' }}>← Previous day</Link>
                <b style={{ fontSize: 18 }}>{longDay(date)}</b>
                <Link href={href(year, { view: 'day', date: shift(date, 1) })} style={{ fontWeight: 800, color: 'inherit', textDecoration: 'none' }}>Next day →</Link>
                <form method="get" action="/mlb/scout-reports" style={{ display: 'flex', gap: 8, marginLeft: 'auto' }}>
                  <input type="hidden" name="view" value="day" />
                  {year !== defaultYear() && <input type="hidden" name="year" value={year} />}
                  <input type="date" name="date" defaultValue={date} aria-label="Choose a date" style={{ height: 36, border: `1px solid ${LINE}`, borderRadius: 6, padding: '0 8px', background: '#fff', font: 'inherit' }} />
                  <button type="submit" style={{ height: 36, border: '1px solid #1A1A1A', borderRadius: 6, background: '#fff', padding: '0 14px', fontWeight: 800, cursor: 'pointer', font: 'inherit' }}>Go</button>
                </form>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 14 }}>
                {mDays.map(d => <Link key={d} href={href(year, { view: 'day', date: d })} style={{ ...pill(d === date), padding: '4px 9px', fontSize: 12 }}>{Number(d.slice(8))}</Link>)}
              </div>
              {dayGames.length === 0 ? <Empty>No games on {shortDay(date)}.</Empty> : <ul style={{ listStyle: 'none', margin: 0, padding: 0, borderBottom: `1px solid ${LINE}` }}>{dayGames.map(g => <Row key={g.gamePk} g={g} />)}</ul>}
            </>
          )
        })()}

        <p style={{ fontSize: 12, color: MUTE, marginTop: 14 }}>Source: MLB Stats API schedule, regular season and postseason. Records count final regular-season games only.</p>
      </div>
    </main>
  )
}
