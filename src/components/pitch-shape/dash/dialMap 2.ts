// src/components/pitch-shape/dash/dialMap.ts
//
// "Dial in an arm angle and a speed" (George, 2026-12-10: "add aspects to dial in arm angles and velo to see how the shape map changes"). Pure maths, client-safe.
//
// Source: the finder rows the page already ships (dashCharts.finderPack, from pitch_shape_bins): one row per arm-angle band (10°) x speed band (2 mph) x 2 in ride x 2 in run,
// with summed pitches, swings, whiffs, called strikes + whiffs, balls in play, ground balls, hard-hit balls and xwOBA on contact. Only those measures can be dialled:
// pitch_shape_results (AVG, SLG, wOBA, xwOBA on all PA, run value) has no arm angle or speed, so a dialled map of those would need that precompute first.
//
// Method: the rows inside the dial are summed into 2 in cells, then each map sample (the same 0.4 in lattice as the main map) takes a Gaussian-weighted sum of nearby
// cells, sigma = max(1 in, the map's window). Rates come from summed counts (Σ wt·whiffs ÷ Σ wt·swings), never from averaging rates, and a sample under its gate is blank.
// The colour scale is built once from ALL arm angles and speeds and held still while the dial moves, so a colour means the same number in every dial position.
// "Change" view: the dialled rate minus the all-arm-angles rate at the same shape, white at zero, red = better for the pitcher.
import type { FinderPack, FinderRow } from './dashCharts'

export type DialMeasure = 'whiff' | 'csw' | 'gb' | 'hard' | 'xwcon'
export const DIAL_MEASURES: readonly DialMeasure[] = ['whiff', 'csw', 'gb', 'hard', 'xwcon']
/** num / den columns in a FinderRow, the sample gate (on the weighted denominator), and which way is better for the pitcher */
export const DIAL_INFO: Record<DialMeasure, { tab: string; word: string; label: string; num: number; den: number; gate: number; count: string; lowerBetter: boolean; scaled?: number }> = {
  whiff: { tab: 'Whiffs', word: 'whiffs', label: 'whiffs per swing', num: 6, den: 5, gate: 40, count: 'swings', lowerBetter: false },
  csw: { tab: 'CSW', word: 'CSW', label: 'called strikes + whiffs per pitch', num: 7, den: 4, gate: 100, count: 'pitches', lowerBetter: false },
  gb: { tab: 'Ground balls', word: 'ground balls', label: 'ground balls per ball in play', num: 9, den: 8, gate: 40, count: 'balls in play', lowerBetter: false },
  hard: { tab: 'Hard-hit', word: 'hard-hit', label: 'hard-hit balls (95+ mph) per ball in play', num: 10, den: 8, gate: 40, count: 'balls in play', lowerBetter: true },
  xwcon: { tab: 'xwOBA on contact', word: 'xwOBA on contact', label: 'xwOBA on contact', num: 11, den: 8, gate: 40, count: 'balls in play', lowerBetter: true, scaled: 1000 },
}
export const fmtDial = (k: DialMeasure, v: number | null | undefined) =>
  v == null ? '—' : k === 'xwcon' ? v.toFixed(3).replace(/^0/, '').replace(/^-0/, '-') : `${(100 * v).toFixed(1)}%`
export const fmtDialDelta = (k: DialMeasure, d: number) =>
  `${d >= 0 ? '+' : '−'}${k === 'xwcon' ? Math.abs(d).toFixed(3).replace(/^0/, '') : `${Math.abs(100 * d).toFixed(1)} pts`}`

export type Dial = { slotLo: number; slotHi: number; veloLo: number; veloHi: number }
/** the dial's limits from the rows: arm-angle bands (lower edges, 10° each) and speed bands (lower edges, 2 mph each) that have pitches */
export function dialLimits(pack: FinderPack) {
  const slots = new Map<number, number>(), velos = new Map<number, number>()
  let total = 0
  for (const r of pack.rows) { slots.set(r[0], (slots.get(r[0]) ?? 0) + r[4]); velos.set(r[1], (velos.get(r[1]) ?? 0) + r[4]); total += r[4] }
  // trim speed bands that hold under 0.2% of pitches at either end, so the slider isn't mostly empty track
  const vs = [...velos.entries()].sort((a, b) => a[0] - b[0])
  const keep = vs.filter(([, p]) => p >= total * 0.002)
  const ss = [...slots.entries()].sort((a, b) => a[0] - b[0])
  return {
    slots: ss.map(([lo, p]) => ({ lo, p })),
    velos: vs.filter(([lo]) => lo >= (keep[0]?.[0] ?? vs[0][0]) && lo <= (keep[keep.length - 1]?.[0] ?? vs[vs.length - 1][0])).map(([lo, p]) => ({ lo, p })),
    total,
  }
}
export const inDial = (d: Dial, slot: number, velo: number) => slot >= d.slotLo && slot <= d.slotHi && velo >= d.veloLo && velo <= d.veloHi

type Cell = { hb: number; ivb: number; s: number[] }
/** rows inside the dial (or all rows with dial = null), summed into 2 in cells */
function cellsOf(pack: FinderPack, dial: Dial | null): { cells: Cell[]; pitches: number } {
  const by = new Map<string, Cell>()
  let pitches = 0
  for (const r of pack.rows) {
    if (dial && !inDial(dial, r[0], r[1])) continue
    const k = `${r[2]}|${r[3]}`
    const c = by.get(k) ?? (by.set(k, { hb: r[3] * pack.binHb, ivb: r[2] * pack.binIvb, s: new Array(12).fill(0) }), by.get(k)!)
    for (let j = 4; j < 12; j++) c.s[j] += (r as FinderRow)[j]
    pitches += r[4]
  }
  return { cells: [...by.values()], pitches }
}

export type Lattice = { x0: number; y0: number; step: number; n: number; w: number }
export type DialGrid = {
  /** weighted sums per lattice point, columns as FinderRow (4..11) */
  sums: Float64Array[]
  pitches: number
}
const sigmaOf = (w: number) => Math.max(1, w)

/** Gaussian-weighted sums at every lattice point */
export function dialGrid(pack: FinderPack, dial: Dial | null, L: Lattice): DialGrid {
  const { cells, pitches } = cellsOf(pack, dial)
  const sg = sigmaOf(L.w), cut = 3 * sg, two = 2 * sg * sg
  const N = L.n * L.n
  const sums = Array.from({ length: 12 }, () => new Float64Array(N))
  for (const c of cells) {
    const xa = Math.max(0, Math.ceil((c.hb - cut - L.x0) / L.step)), xb = Math.min(L.n - 1, Math.floor((c.hb + cut - L.x0) / L.step))
    const ya = Math.max(0, Math.ceil((c.ivb - cut - L.y0) / L.step)), yb = Math.min(L.n - 1, Math.floor((c.ivb + cut - L.y0) / L.step))
    for (let yy = ya; yy <= yb; yy++) {
      const dy = L.y0 + yy * L.step - c.ivb
      for (let xx = xa; xx <= xb; xx++) {
        const dx = L.x0 + xx * L.step - c.hb, d2 = dx * dx + dy * dy
        if (d2 > cut * cut) continue
        const wt = Math.exp(-d2 / two), i = yy * L.n + xx
        for (let j = 4; j < 12; j++) if (c.s[j]) sums[j][i] += wt * c.s[j]
      }
    }
  }
  return { sums, pitches }
}

/** one measure at lattice point i, with the (weighted) sample behind it; null under the gate */
export function dialAt(g: DialGrid, k: DialMeasure, i: number): { v: number | null; n: number } {
  const inf = DIAL_INFO[k], den = g.sums[inf.den][i], num = g.sums[inf.num][i] / (inf.scaled ?? 1)
  return { v: den >= inf.gate ? num / den : null, n: Math.round(den) }
}

/** the overall rate of a measure over a set of rows (dial = null: every arm angle and speed) */
export function dialRate(pack: FinderPack, dial: Dial | null, k: DialMeasure): { v: number | null; n: number } {
  const inf = DIAL_INFO[k]
  let num = 0, den = 0
  for (const r of pack.rows) { if (dial && !inDial(dial, r[0], r[1])) continue; num += r[inf.num]; den += r[inf.den] }
  num /= inf.scaled ?? 1
  return { v: den >= inf.gate ? num / den : null, n: den }
}

export type DialScale = { mid: number; half: number; dir: 1 | -1 }
const FLOOR: Record<DialMeasure, number> = { whiff: 0.03, csw: 0.02, gb: 0.04, hard: 0.04, xwcon: 0.03 }
/** the fixed colour scale: white at the all-arm-angles rate, red / blue reaching the 5th / 95th percentile of the all-arm-angles map */
export function dialScale(all: DialGrid, mid: number, k: DialMeasure): DialScale {
  const v: number[] = []
  for (let i = 0; i < all.sums[4].length; i++) { const x = dialAt(all, k, i).v; if (x != null) v.push(x) }
  v.sort((a, b) => a - b)
  const q = (p: number) => v[Math.min(v.length - 1, Math.max(0, Math.round(p * (v.length - 1))))]
  return { mid, half: v.length ? Math.max(FLOOR[k], mid - q(0.05), q(0.95) - mid) : FLOOR[k], dir: DIAL_INFO[k].lowerBetter ? -1 : 1 }
}
/** the scale for the "change" view: white at 0, reaching the 95th percentile of |change| (at least the floor) */
export function changeScale(dialled: DialGrid, all: DialGrid, k: DialMeasure): DialScale {
  const v: number[] = []
  for (let i = 0; i < all.sums[4].length; i++) { const a = dialAt(dialled, k, i).v, b = dialAt(all, k, i).v; if (a != null && b != null) v.push(Math.abs(a - b)) }
  v.sort((a, b) => a - b)
  return { mid: 0, half: Math.max(FLOOR[k] / 2, v.length ? v[Math.round(0.95 * (v.length - 1))] : 0), dir: DIAL_INFO[k].lowerBetter ? -1 : 1 }
}
export const dialPos = (s: DialScale, v: number) => Math.max(0, Math.min(1, 0.5 + (s.dir * (v - s.mid)) / (2 * s.half)))
