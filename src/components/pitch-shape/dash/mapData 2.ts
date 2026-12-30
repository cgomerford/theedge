// src/components/pitch-shape/dash/mapData.ts
//
// Pitch Shape Lab dashboard (v4): the movement map's samples and the selected shape's numbers, both from the one all-seasons MLB results grid (pitch_shape_results via
// mlbGrid in results.ts), so the map, its readout and the overview card can never disagree. Pure maths on a grid the server already holds; nothing is fetched here.
//
// Measures (George, 2026-12-09: "ensure we have the shapes for AVG, SLG etc."): whiffs per swing, runs saved per 100, AVG, SLG, wOBA and xwOBA allowed. Each one uses its own
// sample gate from results-math GATE (40 swings, 300 pitches, 100 AB, 100 wOBA PA); under the gate a spot is blank, never guessed.
// Colour rule for every measure: red = better for the pitcher, blue = worse, white = this pitch type's league rate. AVG / SLG / wOBA / xwOBA are "lower is better for the
// pitcher", so their scale runs the other way (dir = -1).
import { measuresOf, runsSaved, windowSums, type Measures, type RGrid, type Sums } from '@/lib/pitch-shape/results-math'
import type { Board } from '@/lib/pitch-shape/results'

export type Measure = 'whiff' | 'runs' | 'avg' | 'slg' | 'woba' | 'xwoba'
export const MEASURE_LIST: readonly Measure[] = ['whiff', 'runs', 'avg', 'slg', 'woba', 'xwoba']
export const MEASURE_INFO: Record<Measure, { tab: string; label: string; count: string; gate: string; lowerBetter: boolean }> = {
  whiff: { tab: 'Whiffs', label: 'whiffs per swing', count: 'swings', gate: 'under 40 swings', lowerBetter: false },
  runs: { tab: 'Runs saved', label: 'runs saved per 100 vs league', count: 'pitches', gate: 'under 300 pitches', lowerBetter: false },
  avg: { tab: 'AVG', label: 'batting average allowed', count: 'AB', gate: 'under 100 AB', lowerBetter: true },
  slg: { tab: 'SLG', label: 'slugging allowed', count: 'AB', gate: 'under 100 AB', lowerBetter: true },
  woba: { tab: 'wOBA', label: 'wOBA allowed', count: 'PA', gate: 'under 100 PA', lowerBetter: true },
  xwoba: { tab: 'xwOBA', label: 'xwOBA allowed (expected, from contact quality)', count: 'PA', gate: 'under 100 PA', lowerBetter: true },
}
/** the address's m= value as a measure; anything unknown is whiffs */
export const parseMeasure = (s: string | undefined): Measure => ((MEASURE_LIST as readonly string[]).includes(s ?? '') ? (s as Measure) : 'whiff')
const f3 = (v: number) => v.toFixed(3).replace(/^0/, '').replace(/^-0/, '-')
/** a measure's number as the page prints it: 27.4%, +0.42, .231 */
export const fmtMeasure = (k: Measure, v: number | null | undefined) =>
  v == null ? '—' : k === 'whiff' ? `${(100 * v).toFixed(1)}%` : k === 'runs' ? `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(2)}` : f3(v)

export const WINDOWS = [0.5, 1, 2] as const
export type Win = (typeof WINDOWS)[number]
/** the map shows the league's average shape ±12 in, one sample every 0.4 in */
export const MAP_HALF = 12
const STEP = 0.4
/** the map leaves a whiff sample blank under 40 swings (the lab's rule, the same as GATE.swings) */
export const MIN_SWINGS = 40

/** every measure for one window, each null under its own gate, with the sample behind it */
export type Read = {
  pitches: number; swings: number; ab: number; pa: number; rvN: number
  whiff: number | null; avg: number | null; slg: number | null; woba: number | null; xwoba: number | null
  /** runs saved per 100 against the league for this pitch type (positive = better for the pitcher) */
  saved: number | null
}
/** the league line for the pitch type, for the "league average" half of every comparison */
export type LeagueRead = Read & { runs100: number | null }

export const valOf = (r: Read, k: Measure): number | null => (k === 'runs' ? r.saved : r[k])
export const cntOf = (r: Read, k: Measure): number => (k === 'whiff' ? r.swings : k === 'runs' ? r.rvN : k === 'avg' || k === 'slg' ? r.ab : r.pa)

export function readOfSums(s: Sums, league: Measures, gated = true): Read {
  const m = measuresOf(s, gated)
  return { pitches: Math.round(s.pitches), swings: Math.round(s.swings), ab: Math.round(s.ab), pa: Math.round(s.wd), rvN: Math.round(s.rvN), whiff: m.whiff, avg: m.avg, slg: m.slg, woba: m.woba, xwoba: m.xwoba, saved: runsSaved(m, league) }
}
export const leagueReadOf = (l: Measures): LeagueRead => ({
  pitches: l.pitches, swings: l.n.swings, ab: l.n.ab, pa: l.n.pa, rvN: l.n.rv, whiff: l.whiff, avg: l.avg, slg: l.slg, woba: l.woba, xwoba: l.xwoba, saved: l.runs100 == null ? null : 0, runs100: l.runs100,
})

/** the readout's numbers for every map sample, packed as whole numbers so the page stays light (rates x1000, runs saved x100; null = under its gate) */
export type ReadPack = { pt: number[]; sw: number[]; ab: number[]; pa: number[]; rn: number[]; wf: (number | null)[]; av: (number | null)[]; sg: (number | null)[]; wo: (number | null)[]; xw: (number | null)[]; sv: (number | null)[] }
const k1000 = (v: number | null) => (v == null ? null : Math.round(v * 1000))
const un1000 = (v: number | null) => (v == null ? null : v / 1000)
export const unpackRead = (p: ReadPack, i: number): Read => ({
  pitches: p.pt[i], swings: p.sw[i], ab: p.ab[i], pa: p.pa[i], rvN: p.rn[i],
  whiff: un1000(p.wf[i]), avg: un1000(p.av[i]), slg: un1000(p.sg[i]), woba: un1000(p.wo[i]), xwoba: un1000(p.xw[i]), saved: p.sv[i] == null ? null : (p.sv[i] as number) / 100,
})

export type MapData = {
  measure: Measure; w: Win
  /** sample 0 sits at (x0, y0) inches: run arm side, ride; row 0 is the lowest ride */
  x0: number; y0: number; step: number; n: number
  /** the chosen measure at each sample; null = under its gate, drawn blank */
  val: (number | null)[]
  /** the sample behind each value (swings, pitches, AB or PA, by measure) */
  cnt: number[]
  /** every measure at every sample, for the readout sentence */
  read: ReadPack
  league: LeagueRead
  /** this pitch's own colour scale: white at mid (the league rate for this pitch type, or 0 runs saved), full red / blue at mid ± half, where half reaches this
   * pitch's 5th / 95th percentile spot on the map. dir = -1 for measures where lower is better for the pitcher, so red always means better for him. */
  scale: { mid: number; half: number; dir: 1 | -1 }
}

/** the colour position (0 blue … 0.5 white … 1 red) of a value on a map's own scale; red is always the pitcher's side */
export const scalePos = (s: MapData['scale'], v: number) => Math.max(0, Math.min(1, 0.5 + (s.dir * (v - s.mid)) / (2 * s.half)))

function scaleOf(val: (number | null)[], mid: number, floor: number, dir: 1 | -1) {
  const v = val.filter((x): x is number => x != null).sort((a, b) => a - b)
  if (!v.length) return { mid, half: floor, dir }
  const q = (p: number) => v[Math.min(v.length - 1, Math.max(0, Math.round(p * (v.length - 1))))]
  return { mid, half: Math.max(floor, mid - q(0.05), q(0.95) - mid), dir }
}
/** the smallest half-range a scale may have, so a flat pitch type does not paint noise as strong colour */
const FLOOR: Record<Measure, number> = { whiff: 0.02, runs: 0.25, avg: 0.015, slg: 0.03, woba: 0.015, xwoba: 0.015 }

/** one pitcher on the map. gap = his number minus his shape's league number, turned so positive is always better for the pitcher; R = n / (n + M), reg = R x gap (the
 * sample-weighted gap the Leaders tab ranks on); own / shape are the two numbers on the measure's own scale (runs: runs saved per 100 against the league) */
export type Dot = { id: number; name: string; team: string; hb: number; ivb: number; sdHb: number | null; sdIvb: number | null; gap: number | null; n: number; small: boolean; velo: number | null; slot: number | null
  own: number | null; shape: number | null; R: number; reg: number | null }

export const centreOf = (g: RGrid) => ({ hb: (g.gx0 + g.m10 + g.h10) / 10, ivb: (g.gy0 + g.m10 + g.h10) / 10 })

export function buildMap(g: RGrid, league: Measures, measure: Measure, w: Win): MapData {
  const c = centreOf(g)
  const n = Math.round((2 * MAP_HALF) / STEP) + 1
  const x0 = c.hb - MAP_HALF, y0 = c.ivb - MAP_HALF, r10 = Math.round(w * 10)
  const val: (number | null)[] = [], cnt: number[] = []
  const read: ReadPack = { pt: [], sw: [], ab: [], pa: [], rn: [], wf: [], av: [], sg: [], wo: [], xw: [], sv: [] }
  for (let yy = 0; yy < n; yy++) {
    for (let xx = 0; xx < n; xx++) {
      const r = readOfSums(windowSums(g, Math.round((x0 + xx * STEP) * 10), Math.round((y0 + yy * STEP) * 10), r10), league)
      const v = valOf(r, measure)
      val.push(v == null ? null : measure === 'runs' ? Math.round(v * 100) / 100 : Math.round(v * 1000) / 1000)
      cnt.push(cntOf(r, measure))
      read.pt.push(r.pitches); read.sw.push(r.swings); read.ab.push(r.ab); read.pa.push(r.pa); read.rn.push(r.rvN)
      read.wf.push(k1000(r.whiff)); read.av.push(k1000(r.avg)); read.sg.push(k1000(r.slg)); read.wo.push(k1000(r.woba)); read.xw.push(k1000(r.xwoba))
      read.sv.push(r.saved == null ? null : Math.round(r.saved * 100))
    }
  }
  const lr = leagueReadOf(league)
  const mid = measure === 'runs' ? 0 : valOf(lr, measure) ?? 0
  const scale = scaleOf(val, mid, FLOOR[measure], MEASURE_INFO[measure].lowerBetter ? -1 : 1)
  return { measure, w, x0, y0, step: STEP, n, val, cnt, read, league: lr, scale }
}

/** what league pitches inside the window around one spot have produced (all seasons) */
export function shapeAt(g: RGrid, league: Measures, hb: number, ivb: number, w: Win) {
  const m = measuresOf(windowSums(g, Math.round(hb * 10), Math.round(ivb * 10), Math.round(w * 10)))
  return { m, saved: runsSaved(m, league) }
}
/** every measure inside the window around one spot, as the readout prints it */
export const readAt = (g: RGrid, league: Measures, hb: number, ivb: number, w: number): Read =>
  readOfSums(windowSums(g, Math.round(hb * 10), Math.round(ivb * 10), Math.round(w * 10)), league)

/** every pitcher on the board as a dot; gap is his own against his shape on the chosen measure (positive = better for him), null when either side is too thin */
export function dotsOf(board: Board, measure: Measure, M: number): Dot[] {
  return board.rows.map(r => {
    const own = r.own, sh = r.shape
    let gap: number | null = null
    if (measure === 'whiff') gap = own.whiff != null && sh.whiff != null ? own.whiff - sh.whiff : null
    else if (measure === 'runs') gap = own.runs100 != null && sh.runs100 != null ? sh.runs100 - own.runs100 : null
    else { const a = own[measure], b = sh[measure]; gap = a != null && b != null ? b - a : null }
    const n = measure === 'whiff' ? own.n.swings : measure === 'runs' ? own.n.rv : measure === 'avg' || measure === 'slg' ? own.n.ab : own.n.pa
    const ownV = measure === 'runs' ? own.saved : own[measure], shV = measure === 'runs' ? sh.saved : sh[measure]
    const R = n > 0 ? n / (n + M) : 0
    return { id: r.pitcherId, name: r.name, team: r.teamAbbr, hb: r.hb, ivb: r.ivb, sdHb: r.sdHb, sdIvb: r.sdIvb, gap, n, small: r.small, velo: r.velo, slot: r.slot,
      own: ownV ?? null, shape: shV ?? null, R, reg: gap == null ? null : R * gap }
  })
}

export type Compass = { dx: number; dy: number; hb: number; ivb: number; val: number | null; cnt: number }[]
/** the selected shape and its neighbours on a 5 x 5 lattice, STEP_C inches apart in ride and run, on the chosen measure (±1 in window each): "what have league pitches around this shape done" */
export const STEP_C = 1.5
export const COMPASS_R = 2
export function compassOf(g: RGrid, league: Measures, hb: number, ivb: number, measure: Measure): Compass {
  const out: Compass = []
  for (let dy = COMPASS_R; dy >= -COMPASS_R; dy--) for (let dx = -COMPASS_R; dx <= COMPASS_R; dx++) {
    const h = Math.round((hb + dx * STEP_C) * 10) / 10, i = Math.round((ivb + dy * STEP_C) * 10) / 10
    const r = readAt(g, league, h, i, 1)
    out.push({ dx, dy, hb: h, ivb: i, val: valOf(r, measure), cnt: cntOf(r, measure) })
  }
  return out
}

/** "Results behind / ahead of their shape" (George 2026-12-10): pitchers whose sample-weighted gap R x gap passes the level that counts, ranked by it (biggest first): the
 * same rule as the Leaders tab's counts (leadersData.aheadTrailing). The weighting already pulls a small sample's gap toward zero, so there is no second sample cut: an earlier
 * R ≥ 0.5 cut left AVG / SLG / wOBA empty (M is 250-300 AB or PA, more than most pitchers reach on one pitch). Rows with R under FIND_R are greyed and tagged, never hidden.
 * One function, so the numbered labels on the map and the list in the right-hand column always agree. */
export type FindMode = 'behind' | 'ahead'
export const FIND_R = 0.5
export const parseFind = (s: string | undefined): FindMode | null => (s === 'behind' || s === 'ahead' ? s : null)
export function findRows(dots: Dot[], mode: FindMode, level: number): Dot[] {
  return dots
    .filter(d => d.reg != null && (mode === 'behind' ? d.reg <= -level : d.reg >= level))
    .sort((a, b) => (mode === 'behind' ? (a.reg as number) - (b.reg as number) : (b.reg as number) - (a.reg as number)))
}

/** A light copy of buildMap for the small-multiple views (Every pitch type, Levels): just the chosen measure's samples, half-inch apart over +-12 in around `centre`, each null under its own
 * gate, and the colour scale. Pass `scale` to colour a map on another map's scale (the Levels view shares the MLB scale so a colour means the same number at every level). */
export type Samples = { measure: Measure; /** true when the map had to use a wider window and a lower minimum because the level holds few pitches (always caveated on the page) */ thin: boolean; n: number; x0: number; y0: number; half: number; val: (number | null)[]; cnt: number[]; scale: MapData['scale']; leagueVal: number | null }
/** the lowest sample a thin map will colour: a quarter of the measure's usual gate (10 swings, 75 pitches, 25 AB or PA) */
const THIN_FLOOR: Record<Measure, number> = { whiff: 10, runs: 75, avg: 25, slg: 25, woba: 25, xwoba: 25 }
export function sampleMeasure(g: RGrid, league: Measures, measure: Measure, centre: { hb: number; ivb: number }, scale?: MapData['scale'], forceThin = false): Samples {
  const half = MAP_HALF, step = 0.5, n = Math.round((2 * half) / step) + 1
  const x0 = centre.hb - half, y0 = centre.ivb - half
  const pass = (thin: boolean) => {
    const val: (number | null)[] = [], cnt: number[] = []
    for (let yy = 0; yy < n; yy++) for (let xx = 0; xx < n; xx++) {
      const r = readOfSums(windowSums(g, Math.round((x0 + xx * step) * 10), Math.round((y0 + yy * step) * 10), thin ? 20 : 10), league, !thin)
      const c = cntOf(r, measure)
      const v = thin && c < THIN_FLOOR[measure] ? null : valOf(r, measure)
      val.push(v == null ? null : measure === 'runs' ? Math.round(v * 100) / 100 : Math.round(v * 1000) / 1000)
      cnt.push(c)
    }
    return { val, cnt }
  }
  let thin = forceThin, got = pass(forceThin)
  // under 60 coloured spots the usual gates leave almost nothing to see: use a +-2 in window and a quarter of the minimum instead, and say so
  if (!thin && got.val.filter(v => v != null).length < 60) { thin = true; got = pass(true) }
  const { val, cnt } = got
  const lr = leagueReadOf(league)
  let leagueVal: number | null = measure === 'runs' ? (lr.runs100 == null ? null : 0) : valOf(lr, measure)
  if (leagueVal == null) { const m = measuresOf(g.total, false); leagueVal = measure === 'runs' ? (m.runs100 == null ? null : 0) : m[measure === 'whiff' ? 'whiff' : measure] }
  return { measure, thin, n, x0, y0, half, val, cnt, scale: scale ?? scaleOf(val, leagueVal ?? 0, FLOOR[measure], MEASURE_INFO[measure].lowerBetter ? -1 : 1), leagueVal }
}
