// src/lib/follows/recent-form.ts
//
// Recent results next to the season, from the game log My x9Lab already holds: OPS over the last 15 games for hitters, strikeout minus walk rate over the last 5 outings
// for pitchers. Regular season only. Context for the player table, never an alert: these are small samples (CLAUDE.md 10.4), so the sample travels with the number.
import type { TrendData, TrendGame } from './trend-data'

export type RecentForm = { metric: 'OPS' | 'K−BB%'; window: string; recent: number; season: number; n: number; unit: 'PA' | 'batters faced'; series: number[]; text: { recent: string; season: string } }

const sum = (g: TrendGame[], k: string) => g.reduce((a, x) => a + (x.c[k] ?? 0), 0)
function ops(g: TrendGame[]): number | null {
  const ab = sum(g, 'ab'), h = sum(g, 'h'), bb = sum(g, 'bb'), hbp = sum(g, 'hbp'), sf = sum(g, 'sf'), den = ab + bb + hbp + sf
  return ab && den ? (h + bb + hbp) / den + sum(g, 'tb') / ab : null
}
const kbb = (g: TrendGame[]): number | null => { const bf = sum(g, 'bf'); return bf ? ((sum(g, 'k') - sum(g, 'bb')) / bf) * 100 : null }

export function recentForm(t: TrendData | undefined): RecentForm | null {
  if (!t) return null
  const games = t.games.filter(g => g.kind === 'R'), w = t.isPitcher ? 5 : 15, f = t.isPitcher ? kbb : ops
  if (games.length <= w) return null
  const last = games.slice(-w), recent = f(last), season = f(games)
  if (recent == null || season == null) return null
  const series: number[] = []
  for (let i = w; i <= games.length; i++) { const v = f(games.slice(i - w, i)); if (v != null) series.push(v) }
  const fmt = (v: number) => (t.isPitcher ? `${v.toFixed(1).replace('-', '−')}%` : v.toFixed(3).replace(/^0/, ''))
  return { metric: t.isPitcher ? 'K−BB%' : 'OPS', window: t.isPitcher ? 'Last 5 outings' : 'Last 15 games', recent, season, n: sum(last, t.isPitcher ? 'bf' : 'pa'), unit: t.isPitcher ? 'batters faced' : 'PA', series, text: { recent: fmt(recent), season: fmt(season) } }
}

/** A form signal says "heating" or "cooling" against the player's own recent low or high. It only stands when the season agrees:
 *  a .681 OPS is not heating up for a hitter whose season is .865. Unknown season figure: the signal does not stand. */
export function signalAgreesWithSeason(s: { signal: 'heating' | 'cooling'; metric: string; current: number }, tiles: { v: string; l: string }[]): boolean {
  const raw = tiles.find(t => t.l.toLowerCase() === s.metric.toLowerCase())?.v
  const season = raw == null ? NaN : Number(raw)
  if (!Number.isFinite(season)) return false
  const lowerIsBetter = s.metric === 'era' || s.metric === 'whip'
  const better = lowerIsBetter ? s.current < season : s.current > season
  return s.signal === 'heating' ? better : !better && s.current !== season
}
