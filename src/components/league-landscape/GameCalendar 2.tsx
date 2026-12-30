// src/components/league-landscape/GameCalendar.tsx
//
// Month calendar of the season's game days (server-rendered; every day is a plain link, ?date=YYYY-MM-DD, so it
// works without JavaScript and each day's results are in the HTML). The chosen day lists its final scores from
// league_games. In season, "today" shows the live slate passed in as `today` instead (games not final yet).

import Link from 'next/link'
import { C, teamLogo } from '@/components/team/ui'
import { teamSlug } from '@/lib/mlb'
import type { GameDay, GameResult } from '@/lib/league-landscape/extras'

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const DOW = ['S', 'M', 'T', 'W', 'T', 'F', 'S']

export type TeamLabel = { name: string; short: string }

export default function GameCalendar({ days, selected, games, teams, basePath, linkGames, todayIso, today }: {
  days: GameDay[]
  selected: string                         // YYYY-MM-DD
  games: GameResult[]                      // finals on `selected`
  teams: Record<number, TeamLabel>
  basePath: string                         // e.g. /mlb
  linkGames: boolean                       // MLB game pages exist; MiLB ones don't
  todayIso: string
  today: React.ReactNode | null            // live slate when selected === today (in season)
}) {
  const byDate = new Map(days.map((d) => [d.date, d.games]))
  const ym = selected.slice(0, 7)
  const [y, m] = ym.split('-').map(Number)
  const first = new Date(Date.UTC(y, m - 1, 1))
  const inMonth = new Date(Date.UTC(y, m, 0)).getUTCDate()
  const lead = first.getUTCDay()
  const cells: (string | null)[] = [...Array(lead).fill(null), ...Array.from({ length: inMonth }, (_, i) => `${ym}-${String(i + 1).padStart(2, '0')}`)]
  while (cells.length % 7) cells.push(null)

  // Month arrows jump to the first game day of the previous / next month that has games.
  const months = [...new Set(days.map((d) => d.date.slice(0, 7)))].sort()
  const mi = months.indexOf(ym)
  const firstDay = (mo: string) => days.find((d) => d.date.startsWith(mo))?.date
  const prev = mi > 0 ? firstDay(months[mi - 1]) : undefined
  const next = mi >= 0 && mi < months.length - 1 ? firstDay(months[mi + 1]) : undefined
  const max = Math.max(1, ...days.map((d) => d.games))

  const label = (id: number) => teams[id] ?? { name: `Club ${id}`, short: `Club ${id}` }
  const pairCount = new Map<string, number>()
  for (const g of games) { const k = `${g.awayId}-${g.homeId}`; pairCount.set(k, (pairCount.get(k) ?? 0) + 1) }

  const nice = new Date(`${selected}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' })
  const href = (d: string) => `${basePath}?date=${d}`

  return (
    <div className="ld-cal-wrap">
      <div className="ld-cal" aria-label={`${MONTHS[m - 1]} ${y} game days`}>
        <div className="ld-cal-head">
          {prev ? <Link href={href(prev)} scroll={false} className="ld-cal-nav" aria-label="Previous month">‹</Link> : <span className="ld-cal-nav" aria-hidden="true" />}
          <strong>{MONTHS[m - 1]} {y}</strong>
          {next ? <Link href={href(next)} scroll={false} className="ld-cal-nav" aria-label="Next month">›</Link> : <span className="ld-cal-nav" aria-hidden="true" />}
        </div>
        <div className="ld-cal-grid" role="grid">
          {DOW.map((d, i) => <div key={`h${i}`} className="ld-cal-dow" role="columnheader">{d}</div>)}
          {cells.map((d, i) => {
            if (!d) return <div key={`e${i}`} />
            const n = byDate.get(d) ?? 0
            const isSel = d === selected, isToday = d === todayIso
            const day = Number(d.slice(8))
            if (!n && !isToday) return <div key={d} className="ld-cal-day ld-cal-off" role="gridcell">{day}</div>
            return (
              <Link key={d} href={href(d)} scroll={false} role="gridcell" aria-current={isSel ? 'date' : undefined}
                className={`ld-cal-day${isSel ? ' ld-cal-sel' : ''}${isToday ? ' ld-cal-today' : ''}`}
                data-tip={`${new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' })}\n${n ? `${n} final${n === 1 ? '' : 's'}` : 'Today'}`}>
                <span>{day}</span>
                {n > 0 && <i style={{ opacity: 0.35 + 0.65 * (n / max) }} aria-hidden="true" />}
              </Link>
            )
          })}
        </div>
        <p style={{ margin: '8px 0 0', fontSize: 11, color: C.faint }}>Dot: games played that day (darker = more). Tap a day for its scores.</p>
      </div>

      <div className="ld-cal-list">
        <h3 style={{ margin: '0 0 8px', fontSize: 14, fontWeight: 800, color: C.ink }}>{nice}</h3>
        {selected === todayIso && today ? today : games.length === 0 ? (
          <p style={{ fontSize: 13, color: C.mute, margin: 0 }}>No final games stored for this day.</p>
        ) : (
          <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 6 }}>
            {games.map((g) => {
              const a = label(g.awayId), h = label(g.homeId)
              const aWin = (g.awayRuns ?? 0) > (g.homeRuns ?? 0)
              const uniquePair = pairCount.get(`${g.awayId}-${g.homeId}`) === 1
              const link = linkGames && uniquePair ? `/mlb/${teamSlug(a.name)}-vs-${teamSlug(h.name)}-${g.date}/postgame` : null
              const body = (
                <>
                  <span className="ld-cal-line">
                    <Side id={g.awayId} label={a.short} runs={g.awayRuns} win={aWin} />
                    <span style={{ color: C.faint, fontSize: 11 }}>at</span>
                    <Side id={g.homeId} label={h.short} runs={g.homeRuns} win={!aWin} />
                  </span>
                  <span style={{ fontSize: 11, color: C.faint }}>
                    {[g.hr != null ? `${g.hr} HR` : null, g.pitches ? `${g.pitches} pitches` : null, g.absChallenges ? `${g.absChallenges} ABS` : null].filter(Boolean).join(' · ')}
                  </span>
                </>
              )
              const tip = `${a.name} ${g.awayRuns ?? '–'}, ${h.name} ${g.homeRuns ?? '–'}\n${g.hits ?? '–'} hits, ${g.hr ?? '–'} home run${g.hr === 1 ? '' : 's'} (both teams)\n${g.pitches} pitches${g.absChallenges ? `, ${g.absChallenges} ABS challenges` : ''}`
              return (
                <li key={g.gamePk} className="ld-cal-game" data-tip={tip}>
                  {link ? <Link href={link} style={{ textDecoration: 'none', color: 'inherit', display: 'grid', gap: 2 }}>{body}</Link> : <div style={{ display: 'grid', gap: 2 }}>{body}</div>}
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </div>
  )
}

function Side({ id, label, runs, win }: { id: number; label: string; runs: number | null; win: boolean }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minWidth: 0, fontWeight: win ? 800 : 500, color: win ? C.ink : C.body }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={teamLogo(id)} alt="" width={18} height={18} loading="lazy" style={{ width: 18, height: 18, objectFit: 'contain' }} />
      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{label}</span>
      <span style={{ fontVariantNumeric: 'tabular-nums' }}>{runs ?? '–'}</span>
    </span>
  )
}
