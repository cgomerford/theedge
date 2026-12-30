// src/lib/called-shot/day.ts
//
// One clock for everyone: a new ten arrives at midnight in New York, and the leaderboards count in those days. Pure date maths, safe in the browser.

const NY = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' })
export const dayOf = (at: Date = new Date()) => NY.format(at)
const noon = (day: string) => new Date(day + 'T12:00:00Z')
export const shift = (day: string, n: number) => { const d = noon(day); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10) }
export const isDay = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d\d-\d\d$/.test(s) && !isNaN(noon(s).getTime()) && noon(s).toISOString().slice(0, 10) === s
/** Whole days since the start of 1970 */
export const dayNumber = (day: string) => Math.round(noon(day).getTime() / 864e5 - .5)
/** The Monday that begins this day's week */
export const mondayOf = (day: string) => shift(day, -((noon(day).getUTCDay() + 6) % 7))
/** When the next ten arrives: the first moment that New York calls tomorrow */
export function nextTenAt(at: Date = new Date()): Date {
  const today = dayOf(at); let lo = at.getTime(), hi = lo + 26 * 36e5
  while (hi - lo > 1) { const mid = Math.floor((lo + hi) / 2); if (dayOf(new Date(mid)) === today) lo = mid; else hi = mid }
  return new Date(hi)
}
/** The season boards run January to December. The first one opens with the game, so the last days of 2026 count toward 2027. */
export const LAUNCH = '2026-12-24'
export function seasonOf(day: string): { name: string; from: string; to: string } {
  const y = Math.max(2027, Number(day.slice(0, 4)))
  return { name: String(y), from: y === 2027 ? LAUNCH : `${y}-01-01`, to: `${y}-12-31` }
}
export const niceDay = (day: string, year = false) => noon(day).toLocaleDateString('en-US', { timeZone: 'UTC', day: 'numeric', month: 'short', ...(year ? { year: 'numeric' } : {}) })
