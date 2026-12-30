// src/lib/pitching-lab/dashboard.ts
//
// Pure maths for the Pitching Lab Overview dashboard (approved mockup: mockups/pitching-lab-dashboard.html, 2026-12-08).
// Safe in the browser. Input: one season's PitcherPitchLog (the same log /api/mlb/pitch-log serves the other tabs).
// Every number keeps its sample (n), so the UI can grey and tag thin ones instead of hiding them.

import type { PitcherPitchLog } from '@/lib/pitcher-pitch-log'
import { pitchLabel } from '@/lib/lab/pitch-meta'

const SWING = new Set(['swinging_strike', 'swinging_strike_blocked', 'foul', 'foul_tip', 'hit_into_play', 'foul_bunt', 'missed_bunt'])
const WHIFF = new Set(['swinging_strike', 'swinging_strike_blocked', 'foul_tip', 'missed_bunt'])
/** Not pitches in the scouting sense: pitchouts, intentional balls, automatic balls, unknown. Left out of every panel. */
const NOT_A_PITCH = new Set(['PO', 'IN', 'AB', 'UN'])
/** Most single pitches kept per type for the movement cloud (an even spread through the season), so the SVG stays light. */
const CLOUD_MAX = 300

/** Below this many pitches a pitch type's rates are greyed and tagged with their n. */
export const THIN_PITCHES = 100

export type PitchSummary = {
  code: string
  name: string
  n: number
  usage: number          // share of all his pitches
  usageL: number         // share of his pitches to left-handed hitters
  usageR: number
  velo: number | null
  ivb: number | null     // induced vertical break, inches
  hb: number | null      // horizontal break, inches, his arm side positive
  spin: number | null
  spinAxis: number | null // circular mean of Savant spin_axis (degrees, catcher's view)
  sdIvb: number | null   // 1 SD of his own rise on this pitch, inches (how consistent the shape is)
  sdHb: number | null
  pts: [number, number][] // single pitches [sweep, rise] in inches, arm side positive, up to CLOUD_MAX
  swings: number
  whiff: number | null   // whiffs / swings
  csw: number            // (called strikes + whiffs) / pitches
  pa: number             // plate appearances ended on this pitch
  xwoba: number | null
}
export type CountCell = { n: number; mix: Record<string, number> }
export type MonthVelo = { month: string; n: number; mph: number }
/** One game's average speed on his main fastball (games with 5+ of them). */
export type GameVelo = { date: string; n: number; mph: number }
export type LogSummary = {
  throws: 'L' | 'R'
  pitches: number
  nL: number
  nR: number
  types: PitchSummary[]
  counts: Record<string, CountCell>   // "balls-strikes"
  primary: string | null               // most-thrown fastball (FF, else SI, else FC), for the velocity card
  veloMonths: MonthVelo[]
  veloGames: GameVelo[]
}

const avg = (xs: (number | null | undefined)[]): number | null => {
  let s = 0, n = 0
  for (const x of xs) if (x != null && Number.isFinite(x)) { s += x; n++ }
  return n ? s / n : null
}
const avgDeg = (xs: (number | null | undefined)[]): number | null => {
  let s = 0, c = 0, n = 0
  for (const x of xs) {
    if (x == null || !Number.isFinite(x)) continue
    const r = (x * Math.PI) / 180
    s += Math.sin(r)
    c += Math.cos(r)
    n++
  }
  if (!n) return null
  return (((Math.atan2(s / n, c / n) * 180) / Math.PI) % 360 + 360) % 360
}
const r1 = (x: number | null) => (x == null ? null : Math.round(x * 10) / 10)
const sd = (xs: number[]): number | null => {
  if (xs.length < 2) return null
  const m = xs.reduce((a, b) => a + b, 0) / xs.length
  return Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / (xs.length - 1))
}

export function summarizeLog(log: PitcherPitchLog): LogSummary {
  const P = log.pitches.filter(p => p.pitchType && !NOT_A_PITCH.has(p.pitchType))
  const throws: 'L' | 'R' = log.throws === 'L' ? 'L' : 'R'
  const armSign = throws === 'R' ? -1 : 1   // pfx x is catcher's view: flip so arm side is positive for both hands
  const N = P.length
  const nL = P.filter(p => p.stand === 'L').length
  const nR = N - nL
  const by = new Map<string, typeof P>()
  for (const p of P) { const a = by.get(p.pitchType) ?? []; a.push(p); by.set(p.pitchType, a) }

  const types: PitchSummary[] = [...by.entries()].map(([code, ps]) => {
    const mv = ps.map(p => p.pfx).filter((m): m is [number, number] => !!m)
    const sw = ps.filter(p => SWING.has(p.description ?? '')).length
    const wh = ps.filter(p => WHIFF.has(p.description ?? '')).length
    const cs = ps.filter(p => p.description === 'called_strike').length
    const paRows = ps.filter(p => (p.wobaDen ?? 0) > 0)
    const xw = avg(paRows.map(p => p.xwoba ?? p.woba))
    const inch = mv.map(m => [armSign * m[0] * 12, m[1] * 12] as [number, number])
    const step = Math.max(1, Math.ceil(inch.length / CLOUD_MAX))
    return {
      code, name: log.pitchNames?.[code] ?? pitchLabel(code), n: ps.length,
      usage: N ? ps.length / N : 0,
      usageL: nL ? ps.filter(p => p.stand === 'L').length / nL : 0,
      usageR: nR ? ps.filter(p => p.stand === 'R').length / nR : 0,
      velo: r1(avg(ps.map(p => p.velo))),
      ivb: mv.length ? r1(avg(mv.map(m => m[1]))! * 12) : null,
      hb: mv.length ? r1(armSign * avg(mv.map(m => m[0]))! * 12) : null,
      spin: avg(ps.map(p => p.spinRate)) == null ? null : Math.round(avg(ps.map(p => p.spinRate))!),
      spinAxis: avgDeg(ps.map(p => p.spinAxis)),
      sdIvb: r1(sd(inch.map(m => m[1]))), sdHb: r1(sd(inch.map(m => m[0]))),
      pts: inch.filter((_, i) => i % step === 0).map(([a, b]) => [Math.round(a * 10) / 10, Math.round(b * 10) / 10] as [number, number]),
      swings: sw, whiff: sw ? wh / sw : null, csw: ps.length ? (wh + cs) / ps.length : 0,
      pa: paRows.length, xwoba: xw,
    }
  }).sort((a, b) => b.n - a.n)

  const counts: Record<string, CountCell> = {}
  for (let b = 0; b <= 3; b++) for (let s = 0; s <= 2; s++) {
    const cp = P.filter(p => p.balls === b && p.strikes === s)
    if (!cp.length) continue
    const mix: Record<string, number> = {}
    for (const p of cp) mix[p.pitchType] = (mix[p.pitchType] ?? 0) + 1
    for (const k of Object.keys(mix)) mix[k] /= cp.length
    counts[`${b}-${s}`] = { n: cp.length, mix }
  }

  const primary = ['FF', 'SI', 'FC'].map(c => types.find(t => t.code === c)).filter(Boolean).sort((a, b) => b!.n - a!.n)[0]?.code ?? null
  const months = new Map<string, number[]>()
  if (primary) for (const p of P) {
    if (p.pitchType !== primary || p.velo == null) continue
    const m = p.date.slice(0, 7); const a = months.get(m) ?? []; a.push(p.velo); months.set(m, a)
  }
  const veloMonths = [...months.entries()].sort(([a], [b]) => a.localeCompare(b))
    .map(([month, v]) => ({ month, n: v.length, mph: Math.round((v.reduce((s, x) => s + x, 0) / v.length) * 10) / 10 }))

  const games = new Map<string, number[]>()
  if (primary) for (const p of P) {
    if (p.pitchType !== primary || p.velo == null) continue
    const a = games.get(p.date) ?? []; a.push(p.velo); games.set(p.date, a)
  }
  const veloGames = [...games.entries()].filter(([, v]) => v.length >= 5).sort(([a], [b]) => a.localeCompare(b))
    .map(([date, v]) => ({ date, n: v.length, mph: Math.round((v.reduce((s, x) => s + x, 0) / v.length) * 10) / 10 }))

  return { throws, pitches: N, nL, nR, types, counts, primary, veloMonths, veloGames }
}

/* ------------------------------------------------------------------ league shape (from /api/mlb/pitch-shape-league) */
export type ShapeRange = { n: number; mx: number; my: number; a: number; b: number; ang: number }   // 1-SD ellipse, arm side positive
export type ShapePool = { range: ShapeRange; velo: number[]; ivb: number[]; hb: number[] }         // sorted ascending; hb is |hb|
export type LeagueShape = { season: number; minPitches: number; hands: Record<'L' | 'R', Record<string, ShapePool>> }

/** Share of the pool strictly below v, 0-99. null when the pool is too small to say. */
export function percentileIn(sorted: number[], v: number | null, minPool = 15): number | null {
  if (v == null || sorted.length < minPool) return null
  let lo = 0, hi = sorted.length
  while (lo < hi) { const mid = (lo + hi) >> 1; if (sorted[mid] < v) lo = mid + 1; else hi = mid }
  return Math.min(99, Math.round((100 * lo) / sorted.length))
}

/* ------------------------------------------------------------------ 20-80 scout grades from a percentile */
// grade = 50 + 10 * z, z = the normal score of the percentile, rounded to the nearest 5 and held between 20 and 80.
// A statistical translation of where he ranks among his peers, not a scout's opinion; the UI says so and shows these steps.
export function invNorm(p: number): number {   // Acklam's rational approximation, |error| < 1.2e-9
  const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239]
  const b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572]
  const c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783]
  const d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416]
  const lo = 0.02425
  if (p < lo) { const q = Math.sqrt(-2 * Math.log(p)); return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1) }
  if (p > 1 - lo) { const q = Math.sqrt(-2 * Math.log(1 - p)); return -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1) }
  const r = p - 0.5, s = r * r
  return (((((a[0] * s + a[1]) * s + a[2]) * s + a[3]) * s + a[4]) * s + a[5]) * r / (((((b[0] * s + b[1]) * s + b[2]) * s + b[3]) * s + b[4]) * s + 1)
}
export type ScoutGrade = { grade: number; z: number; word: string }
/** share = (pitchers he beats + 0.5) / pitchers in the pool, the usual plotting position, so the best of 327 can reach 80
 *  (a percentile capped at 99 topped out at 75). */
export function scoutGrade(share: number): ScoutGrade {
  const z = invNorm(Math.min(0.9999, Math.max(0.0001, share)))
  const grade = Math.max(20, Math.min(80, Math.round((50 + 10 * z) / 5) * 5))
  const word = grade >= 80 ? 'Elite' : grade >= 70 ? 'Plus-plus' : grade >= 60 ? 'Plus' : grade >= 55 ? 'Above average' : grade >= 50 ? 'Average' : grade >= 40 ? 'Below average' : 'Well below'
  return { grade, z, word }
}
/** The percentile a grade stands for on the true scale (50 = 50th, 60 = 84th, 70 = 98th), for the 20-80 key. */
export function gradeToPct(grade: number): number {
  const x = (grade - 50) / 10, t = 1 / (1 + 0.2316419 * Math.abs(x))
  const d = 0.3989422804 * Math.exp(-x * x / 2)
  const tail = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))))
  return Math.round(100 * (x >= 0 ? 1 - tail : tail))
}

/** Rolling mean over the last `w` points (fewer at the start), for a trend line that is steadier than game-to-game noise. */
export function rolling(xs: number[], w: number): number[] {
  return xs.map((_, i) => { const a = xs.slice(Math.max(0, i - w + 1), i + 1); return a.reduce((s, x) => s + x, 0) / a.length })
}
/** Ordinary least squares y = a + b x. null with fewer than 3 points or no spread in x. */
export function ols(pts: { x: number; y: number }[]): { a: number; b: number; r: number } | null {
  const n = pts.length
  if (n < 3) return null
  const mx = pts.reduce((s, p) => s + p.x, 0) / n, my = pts.reduce((s, p) => s + p.y, 0) / n
  let sxx = 0, sxy = 0, syy = 0
  for (const p of pts) { sxx += (p.x - mx) ** 2; sxy += (p.x - mx) * (p.y - my); syy += (p.y - my) ** 2 }
  if (sxx === 0) return null
  const b = sxy / sxx
  return { a: my - b * mx, b, r: syy === 0 ? 0 : sxy / Math.sqrt(sxx * syy) }
}
