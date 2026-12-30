// src/components/pitch-shape/dash/leadersData.ts
//
// Pitch Shape Lab dashboard (v4): the numbers behind the Leaders view and the pitcher story. Pure shaping of what the dashboard has already read (the shape board, the all-seasons
// MLB results grid, the league's 2 in shape bins and a pitcher's monthly rows); nothing is fetched here and nothing is written.
//
// Every comparison of a rate carries the reliability weight R(n) = n / (n + M) and a regressed figure (CLAUDE.md §10.4), and every sentence on screen is built from an
// Evidence packet below (§10.5), which the "Show math" expander prints. All M values here are WORKING NUMBERS George still has to set; they are named and shown in Show math.
import type { Board, BoardRow } from '@/lib/pitch-shape/results'
import { measuresOf, windowSums, type Measures, type RGrid } from '@/lib/pitch-shape/results-math'
import { BIN_WIDTH, type PitchViewMonth, type ShapeBin } from '@/lib/pitch-shape/model'
import { GAP_COUNT_AT, GAP_M } from './dashData'
import type { Measure } from './mapData'

// ---- the measures and their constants --------------------------------------------------------------------------------------------------------------------------------

/** the same keys as the dashboard's measure switch (mapData.ts), so the Leaders view follows it */
export type StatKey = Measure

/**
 * One measure: how to read it from a Measures object, which way is better for the pitcher, its sample, its stabilisation constant M and the size of gap (after the shrink)
 * that counts as "ahead" or "trailing" rather than level.
 *
 * M (working numbers, George to set): whiffs per swing uses GAP_M from dashData.ts (100 swings). The others are rough first passes from noise ÷ spread:
 *  - wOBA allowed: about 0.25 variance per PA over about 0.0009 true spread on one pitch type, so roughly 300 PA
 *  - xwOBA allowed: less noise per PA than wOBA, so roughly 200 PA
 *  - runs per 100 pitches: about 0.06 variance per pitch (runs) over about 0.00006 true spread, so roughly 1,000 pitches
 *  - AVG allowed: about 0.19 variance per at-bat over about 0.0006 true spread, so roughly 300 at-bats
 *  - SLG allowed: about 0.6 variance per at-bat over about 0.0025 true spread, so roughly 250 at-bats
 */
export type StatSpec = {
  key: StatKey; label: string; short: string; unit: 'pct' | 'rate3' | 'runs'; nLabel: string; M: number; level: number
  /** the pitcher-side number: for runs this is runs SAVED per 100 against the league (higher is better), so every measure but wOBA / xwOBA reads higher = better */
  read: (m: Measures, league: Measures) => number | null
  n: (m: Measures) => number
  higherBetter: boolean
}

const savedOf = (m: Measures, league: Measures) => (m.runs100 == null || league.runs100 == null ? null : league.runs100 - m.runs100)

export const STATS: Record<StatKey, StatSpec> = {
  whiff: { key: 'whiff', label: 'Whiffs per swing', short: 'whiffs', unit: 'pct', nLabel: 'swings', M: GAP_M, level: GAP_COUNT_AT, read: m => m.whiff, n: m => m.n.swings, higherBetter: true },
  runs: { key: 'runs', label: 'Runs saved per 100 pitches', short: 'runs saved', unit: 'runs', nLabel: 'pitches', M: 1000, level: 0.4, read: savedOf, n: m => m.n.rv, higherBetter: true },
  xwoba: { key: 'xwoba', label: 'xwOBA allowed', short: 'xwOBA', unit: 'rate3', nLabel: 'PA', M: 200, level: 0.015, read: m => m.xwoba, n: m => m.n.pa, higherBetter: false },
  woba: { key: 'woba', label: 'wOBA allowed', short: 'wOBA', unit: 'rate3', nLabel: 'PA', M: 300, level: 0.015, read: m => m.woba, n: m => m.n.pa, higherBetter: false },
  avg: { key: 'avg', label: 'AVG allowed', short: 'AVG', unit: 'rate3', nLabel: 'at-bats', M: 300, level: 0.015, read: m => m.avg, n: m => m.n.ab, higherBetter: false },
  slg: { key: 'slg', label: 'SLG allowed', short: 'SLG', unit: 'rate3', nLabel: 'at-bats', M: 250, level: 0.03, read: m => m.slg, n: m => m.n.ab, higherBetter: false },
}

/** "the most whiffs" / "the lowest wOBA allowed": the better end of a measure for the pitcher, and the worse */
export const ends = (s: StatSpec) => (s.higherBetter ? { best: `the most ${s.short}`, worst: `the fewest ${s.short}` } : { best: `the lowest ${s.label}`, worst: `the highest ${s.label}` })
/** a figure turned so that higher is always better for the pitcher, for ranking */
export const dirOf = (s: StatSpec, v: number) => (s.higherBetter ? v : -v)

export const fmtStat = (s: StatSpec, v: number | null | undefined) =>
  v == null ? '—' : s.unit === 'pct' ? `${(100 * v).toFixed(1)}%` : s.unit === 'rate3' ? v.toFixed(3).replace(/^0/, '').replace(/^-0/, '−') : `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(2)}`
/** a gap in the measure's own unit, signed */
export const fmtGap = (s: StatSpec, v: number) =>
  `${v >= 0 ? '+' : '−'}${s.unit === 'pct' ? `${Math.abs(100 * v).toFixed(1)} pts` : s.unit === 'rate3' ? Math.abs(v).toFixed(3).replace(/^0/, '') : `${Math.abs(v).toFixed(2)} runs`}`

/** R(n) = n / (n + M) */
export const rel = (n: number, M: number) => (n > 0 ? n / (n + M) : 0)

// ---- the evidence packet (CLAUDE.md §10.5) ---------------------------------------------------------------------------------------------------------------------------------

/** Everything a sentence on screen is built from. ShowMath prints it; if there is no packet there is no sentence. */
export type Evidence = {
  formula: string
  /** named constants, each with what it is (the M values are marked as working numbers) */
  constants: [string, string][]
  /** worked steps, in order, with the real numbers */
  steps: string[]
  baseline: string
  sources: string[]
  /** the full table behind a list (the accessible table view as well) */
  table?: { head: string[]; rows: string[][]; thin?: boolean[] }
}

export const SOURCES = {
  results: 'pitch_shape_results (league pitches at 0.1 in on the movement map, all seasons the lab holds) — writer scripts/build_pitch_shape_results.py',
  own: 'pitch_shape_results_pitcher (each pitcher’s own results on the pitch, latest season) and pitch_shape_pitcher (his average shape, speed and arm angle)',
  bins: 'pitch_shape_bins (league pitches in 2 in ride × 2 in run × 1 mph × 10° bins, MLB pooled) — writer scripts/build_pitch_shape_bins.py',
  monthly: 'pitch_shape_monthly (his monthly average shape, speed and swings / whiffs) — writer scripts/build_pitch_shape_monthly.py',
}

// ---- pitchers whose results ran ahead of / trailed their shape ---------------------------------------------------------------------------------------------------------------

export type PitcherGap = {
  row: BoardRow
  own: number; shape: number
  /** own minus shape in the measure's own direction (positive = better for the pitcher) */
  gap: number
  n: number; shapeN: number; M: number; R: number
  /** R × gap: the number the lists are ranked on */
  reg: number
  /** R under 0.5: his sample is still smaller than M; shown greyed and tagged, never hidden */
  thin: boolean
}

/** One pitcher on one measure: his own figure, the league figure for pitches within ±1 in of his average shape, and the shrunk gap. null when either side is under its gate. */
export function gapOf(row: BoardRow, s: StatSpec, league: Measures): PitcherGap | null {
  const own = s.read(row.own, league), shape = s.read(row.shape, league)
  if (own == null || shape == null) return null
  const n = s.n(row.own), R = rel(n, s.M)
  const raw = own - shape, gap = s.higherBetter ? raw : -raw
  return { row, own, shape, gap, n, shapeN: s.n(row.shape), M: s.M, R, reg: R * gap, thin: R < 0.5 }
}

export function pitcherGaps(board: Board, s: StatSpec): PitcherGap[] {
  return board.rows.map(r => gapOf(r, s, board.league)).filter((g): g is PitcherGap => g != null)
}

export function aheadTrailing(gaps: PitcherGap[], s: StatSpec, top = 10) {
  const sorted = [...gaps].sort((a, b) => b.reg - a.reg)
  return {
    ahead: sorted.filter(g => g.reg > 0).slice(0, top),
    trailing: sorted.filter(g => g.reg < 0).reverse().slice(0, top),
    aheadCount: gaps.filter(g => g.reg >= s.level).length,
    trailingCount: gaps.filter(g => g.reg <= -s.level).length,
    total: gaps.length,
  }
}

// ---- shapes that produced results (2 in squares on the league grid) ------------------------------------------------------------------------------------------------------

export type ShapeCell = { hb: number; ivb: number; rate: number; n: number; share: number; R: number; reg: number; thin: boolean }

/** the map's squares: every 2 in of ride and run across the league average ±12 in, each pooling league pitches within ±1 in (the same window as "his shape") */
export const CELL_HALF = 12

/**
 * Every square with a figure, for the current measure, under the lab's gates (measuresOf: 40 swings, 100 at-bats / PA, 300 pitches for runs). Each figure is regressed toward the
 * league figure (0 runs saved for runs) with R = n / (n + M), and the lists are ranked on that regressed figure so a thin square cannot top them.
 */
export function shapeCells(grid: RGrid, league: Measures, s: StatSpec, centre: { hb: number; ivb: number }): ShapeCell[] {
  const ev = (v: number) => 2 * Math.round(v / 2)
  const hb0 = ev(centre.hb - CELL_HALF), ivb0 = ev(centre.ivb - CELL_HALF)
  const total = grid.total.pitches || 1
  const prior = s.key === 'runs' ? 0 : s.read(league, league)
  if (prior == null) return []
  const out: ShapeCell[] = []
  for (let hb = hb0; hb <= hb0 + 2 * CELL_HALF; hb += 2) {
    for (let ivb = ivb0; ivb <= ivb0 + 2 * CELL_HALF; ivb += 2) {
      const sums = windowSums(grid, hb * 10, ivb * 10, 10)
      const m = measuresOf(sums)
      const rate = s.read(m, league)
      if (rate == null) continue
      const n = s.n(m), R = rel(n, s.M)
      out.push({ hb, ivb, rate, n, share: sums.pitches / total, R, reg: R * rate + (1 - R) * prior, thin: R < 0.5 })
    }
  }
  return out
}

// ---- the best shape inside each arm-angle and speed band (whiffs; the bins hold no run value) -------------------------------------------------------------------------------

export type BandBest = {
  label: string; lo: number
  /** the band's own whiffs per swing over every shape, and its swings */
  bandRate: number | null; bandSwings: number; bandPitches: number
  best: { hb: number; ivb: number; rate: number; n: number; R: number; reg: number; share: number; thin: boolean } | null
}

const BAND_MIN_SWINGS = 40

function bandBest(bins: ShapeBin[], key: (b: ShapeBin) => number, label: (lo: number) => string): BandBest[] {
  const bands = new Map<number, { s: number; w: number; p: number; cells: Map<string, { hb: number; ivb: number; s: number; w: number; p: number }> }>()
  for (const b of bins) {
    const k = key(b)
    const band = bands.get(k) ?? (bands.set(k, { s: 0, w: 0, p: 0, cells: new Map() }), bands.get(k)!)
    band.s += b.swings; band.w += b.whiffs; band.p += b.pitches
    const ck = `${b.hbBin}|${b.ivbBin}`
    const c = band.cells.get(ck) ?? (band.cells.set(ck, { hb: b.hbBin * BIN_WIDTH.hb, ivb: b.ivbBin * BIN_WIDTH.ivb, s: 0, w: 0, p: 0 }), band.cells.get(ck)!)
    c.s += b.swings; c.w += b.whiffs; c.p += b.pitches
  }
  const all = [...bands.values()].reduce((t, b) => t + b.p, 0) || 1
  return [...bands.entries()].sort((a, b) => a[0] - b[0]).map(([lo, b]) => {
    const bandRate = b.s >= BAND_MIN_SWINGS ? b.w / b.s : null
    let best: BandBest['best'] = null
    if (bandRate != null) {
      for (const c of b.cells.values()) {
        if (c.s < BAND_MIN_SWINGS) continue
        const rate = c.w / c.s, R = rel(c.s, GAP_M), reg = R * rate + (1 - R) * bandRate
        if (!best || reg > best.reg) best = { hb: c.hb, ivb: c.ivb, rate, n: c.s, R, reg, share: c.p / b.p, thin: R < 0.5 }
      }
    }
    return { label: label(lo), lo, bandRate, bandSwings: b.s, bandPitches: b.p, best, _share: b.p / all }
  }).filter(b => b._share >= 0.01 && b.bandRate != null).map(({ _share, ...b }) => { void _share; return b })
}

export const slotBest = (bins: ShapeBin[]) => bandBest(bins.filter(b => b.slotBin >= 0), b => b.slotBin * BIN_WIDTH.slot, lo => `${lo}–${lo + 9}°`)
export const veloBest = (bins: ShapeBin[]) => bandBest(bins, b => Math.floor((b.veloBin * BIN_WIDTH.velo) / 2) * 2, lo => `${lo}–${lo + 1} mph`)

// ---- one pitcher's place among pitchers at his arm angle ------------------------------------------------------------------------------------------------------------------

export const SLOT_WITHIN = 10

/** the pitchers on the board within ±10° of his arm angle (him included); everyone when his arm angle is missing */
export function slotMates(board: Board, pick: BoardRow): { rows: BoardRow[]; bySlot: boolean } {
  if (pick.slot == null) return { rows: board.rows, bySlot: false }
  const rows = board.rows.filter(r => r.slot != null && Math.abs(r.slot - (pick.slot as number)) <= SLOT_WITHIN)
  return { rows, bySlot: true }
}

/** his place (1 = most) among values, counting ties in his favour; null when he has no figure */
export function placeOf(values: number[], mine: number | null): number | null {
  if (mine == null) return null
  return values.filter(v => v > mine).length + 1
}

// ---- his season month by month --------------------------------------------------------------------------------------------------------------------------------------------

export type MonthPoint = {
  month: number; n: number; ivb: number; hb: number; speed: number
  swings: number | null; whiffs: number | null
  /** his whiffs per swing that month (null under 40 swings or before the monthly outcome columns were filled) */
  rate: number | null
  /** what league pitches within ±1 in of THAT month's average shape produced (all seasons), so a moving shape moves its own baseline */
  shapeRate: number | null; shapeSwings: number
}

export const MONTH_MIN_SWINGS = 40

export function monthPoints(months: PitchViewMonth[] | undefined, grid: RGrid | null): MonthPoint[] {
  if (!months?.length) return []
  return [...months].sort((a, b) => a.month - b.month).map(m => {
    const s = grid ? windowSums(grid, Math.round(m.hb * 10), Math.round(m.ivb * 10), 10) : null
    const shapeRate = s && s.swings >= MONTH_MIN_SWINGS ? s.whiffs / s.swings : null
    const rate = m.nSwings != null && m.nWhiffs != null && m.nSwings >= MONTH_MIN_SWINGS ? m.nWhiffs / m.nSwings : null
    return { month: m.month, n: m.n, ivb: m.ivb, hb: m.hb, speed: m.speed, swings: m.nSwings, whiffs: m.nWhiffs, rate, shapeRate, shapeSwings: s?.swings ?? 0 }
  })
}

export const MONTHS = ['', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
