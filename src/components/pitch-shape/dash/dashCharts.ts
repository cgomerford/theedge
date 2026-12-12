// src/components/pitch-shape/dash/dashCharts.ts
//
// Pitch Shape Lab dashboard (v4): the shape-linked charts, from the league's 2-inch shape bins (pitch_shape_bins, MLB pooled 2024 on; writer build_pitch_shape_bins.py) and the plate
// locations (pitch_shape_locations). Pure shaping of rows the server has already read; nothing is fetched here.
import { BIN_WIDTH, type ShapeBin } from '@/lib/pitch-shape/model'
import { LOC_COLS, MIN_LOC_PITCHES, ZONE_COL0, ZONE_COL1, ZONE_ROW0, ZONE_ROW1, type LocationWindow } from '@/lib/pitch-shape/location'

/** a band is shown from 40 swings; under 100 it is greyed as a small sample */
export const BAND_MIN = 40
export const BAND_SOLID = 100
/** contact rates need 40 balls in play */
export const BBE_MIN = 40

/** the bins whose centre is inside the window around the shape (never narrower than one 2 in bin) */
export function binsNear(bins: ShapeBin[], hb: number, ivb: number, w: number): ShapeBin[] {
  const r = Math.max(w, BIN_WIDTH.ivb / 2)
  return bins.filter(b => Math.abs(b.ivbBin * BIN_WIDTH.ivb - ivb) <= r && Math.abs(b.hbBin * BIN_WIDTH.hb - hb) <= r)
}

export type Band = { label: string; lo: number; pitches: number; swings: number; whiff: number | null; share: number; league: number | null; leagueSwings: number }

function bands(near: ShapeBin[], all: ShapeBin[], key: (b: ShapeBin) => number, label: (lo: number) => string): Band[] {
  const acc = new Map<number, { p: number; s: number; w: number; ls: number; lw: number }>()
  const get = (k: number) => acc.get(k) ?? (acc.set(k, { p: 0, s: 0, w: 0, ls: 0, lw: 0 }), acc.get(k)!)
  for (const b of near) { const a = get(key(b)); a.p += b.pitches; a.s += b.swings; a.w += b.whiffs }
  const nearKeys = new Set(acc.keys())
  for (const b of all) { const k = key(b); if (!nearKeys.has(k)) continue; const a = get(k); a.ls += b.swings; a.lw += b.whiffs }
  const total = [...acc.values()].reduce((t, a) => t + a.p, 0)
  return [...acc.entries()].sort((x, y) => x[0] - y[0])
    .map(([lo, a]) => ({ label: label(lo), lo, pitches: a.p, swings: a.s, whiff: a.s >= BAND_MIN ? a.w / a.s : null, share: total ? a.p / total : 0, league: a.ls >= BAND_MIN ? a.lw / a.ls : null, leagueSwings: a.ls }))
    .filter(b => b.share >= 0.01 || b.whiff != null)
}

/** whiffs per swing at this shape by 2 mph band, with the league at that speed (every shape) beside it */
export const veloBands = (near: ShapeBin[], all: ShapeBin[]) =>
  bands(near, all, b => Math.floor((b.veloBin * BIN_WIDTH.velo) / 2) * 2, lo => `${lo}–${lo + 1}`)

/** the same by 10 degree arm-angle band */
export const slotBands = (near: ShapeBin[], all: ShapeBin[]) =>
  bands(near.filter(b => b.slotBin >= 0), all.filter(b => b.slotBin >= 0), b => b.slotBin * BIN_WIDTH.slot, lo => `${lo}–${lo + 9}°`)

export type ContactRow = { key: string; label: string; shape: number | null; league: number | null; n: number; unit: 'pct' | 'woba'; lowerBetter: boolean }

export function contact(near: ShapeBin[], all: ShapeBin[]): ContactRow[] {
  const sum = (bs: ShapeBin[]) => bs.reduce((t, b) => ({ p: t.p + b.pitches, csw: t.csw + b.csw, bbe: t.bbe + b.bbe, gb: t.gb + b.gb, hh: t.hh + b.hardHit, xw: t.xw + b.xwobaConSum }), { p: 0, csw: 0, bbe: 0, gb: 0, hh: 0, xw: 0 })
  const a = sum(near), l = sum(all)
  const r = (num: number, den: number, min: number) => (den >= min ? num / den : null)
  return [
    { key: 'csw', label: 'Called strikes + whiffs', shape: r(a.csw, a.p, 300), league: r(l.csw, l.p, 300), n: a.p, unit: 'pct', lowerBetter: false },
    { key: 'gb', label: 'Ground balls (of balls in play)', shape: r(a.gb, a.bbe, BBE_MIN), league: r(l.gb, l.bbe, BBE_MIN), n: a.bbe, unit: 'pct', lowerBetter: false },
    { key: 'hh', label: 'Hard-hit (95+ mph)', shape: r(a.hh, a.bbe, BBE_MIN), league: r(l.hh, l.bbe, BBE_MIN), n: a.bbe, unit: 'pct', lowerBetter: true },
    { key: 'xw', label: 'xwOBA on contact', shape: r(a.xw, a.bbe, BBE_MIN), league: r(l.xw, l.bbe, BBE_MIN), n: a.bbe, unit: 'woba', lowerBetter: true },
  ]
}

export type LocSummary = { n: number; grid: number[]; max: number; inZone: number; upper: number; lower: number; above: number; below: number; outZone: number; inside: number; away: number }

/** where league pitches of this shape cross the plate: a dense 24 x 28 share grid (batter's view) and the zone splits; null under the minimum */
export function locSummary(w: LocationWindow | null | undefined): LocSummary | null {
  if (!w || w.n < MIN_LOC_PITCHES) return null
  const grid = new Array(LOC_COLS * 28).fill(0)
  let zone = 0, upper = 0, lower = 0, above = 0, below = 0, inside = 0, away = 0
  const mid = (ZONE_ROW0 + ZONE_ROW1 + 1) / 2
  for (let k = 0; k < w.cells.length; k += 3) {
    const x = w.cells[k], z = w.cells[k + 1], c = w.cells[k + 2]
    grid[z * LOC_COLS + x] += c
    const inCols = x >= ZONE_COL0 && x <= ZONE_COL1
    if (inCols && z >= ZONE_ROW0 && z <= ZONE_ROW1) { zone += c; if (z >= mid) upper += c; else lower += c }
    if (z > ZONE_ROW1) above += c
    if (z < ZONE_ROW0) below += c
    // beside the zone, at zone height: inside (to the hitter) on the left of the batter's frame, away on the right
    if (z >= ZONE_ROW0 && z <= ZONE_ROW1 && x < ZONE_COL0) inside += c
    if (z >= ZONE_ROW0 && z <= ZONE_ROW1 && x > ZONE_COL1) away += c
  }
  const n = w.n
  return { n, grid: grid.map(c => c / n), max: Math.max(...grid) / n, inZone: zone / n, upper: upper / n, lower: lower / n, above: above / n, below: below / n, outZone: 1 - zone / n, inside: inside / n, away: away / n }
}

// ---- shape finder (George, 2026-12-09: "can you find a shape for an arm angle and a velo") ----
// pitch_shape_bins is the only league table with speed AND arm angle on every row (1 mph x 2 in x 2 in x 10 degrees). It carries whiffs, called strikes + whiffs, balls in play,
// ground balls, hard-hit and xwOBA on contact, so the finder answers those. It does NOT carry AVG, SLG, wOBA, xwOBA on all PA or run value: those live only in
// pitch_shape_results, which has ride and run but no speed or arm angle. The finder says so on screen rather than borrow a number from a table without the filter.

/** speed bands the finder offers: 2 mph wide */
export const FINDER_VELO = 2
/** one row per (arm-angle band, 2 mph band, 2 in ride bin, 2 in run bin): [slotLo, veloLo, ivbBin, hbBin, pitches, swings, whiffs, csw, bbe, gb, hardHit, xwobaCon x1000] */
export type FinderRow = [number, number, number, number, number, number, number, number, number, number, number, number]
export type FinderPack = { rows: FinderRow[]; binIvb: number; binHb: number }

export function finderPack(bins: ShapeBin[]): FinderPack {
  const acc = new Map<string, FinderRow>()
  for (const b of bins) {
    if (b.slotBin < 0) continue
    const slot = b.slotBin * BIN_WIDTH.slot, velo = Math.floor((b.veloBin * BIN_WIDTH.velo) / FINDER_VELO) * FINDER_VELO
    const k = `${slot}|${velo}|${b.ivbBin}|${b.hbBin}`
    const a = acc.get(k) ?? (acc.set(k, [slot, velo, b.ivbBin, b.hbBin, 0, 0, 0, 0, 0, 0, 0, 0]), acc.get(k)!)
    a[4] += b.pitches; a[5] += b.swings; a[6] += b.whiffs; a[7] += b.csw; a[8] += b.bbe; a[9] += b.gb; a[10] += b.hardHit; a[11] += b.xwobaConSum * 1000
  }
  const rows = [...acc.values()].map(r => r.map(Math.round) as FinderRow)
  return { rows, binIvb: BIN_WIDTH.ivb, binHb: BIN_WIDTH.hb }
}
