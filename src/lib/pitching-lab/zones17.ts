// src/lib/pitching-lab/zones17.ts
//
// The Location Lab's 17 zones (George, 2026-12-08: "9 in + 8 around"): the strike zone as a 3 x 3 grid, plus a full ring of eight regions
// outside it (above, below, each side, each corner). Unlike Savant's 13 zones (src/lib/zone-stats.ts, used by many other labs and left
// alone), a pitch is placed here from its own plate_x / plate_z, so every direction off the plate has its own region.
// Catcher's view: x + = first-base side. The box is the average strike zone (1.5 to 3.5 ft high, the plate plus a ball's width each side).
// Every number is a count or a ratio of counts from his season log; xwOBA is Savant's expected value on a ball in play. Pure functions.

import type { RawPitch } from '@/lib/pitcher-pitch-log'
import { add as addBase, emptyAgg, type Agg } from '@/lib/zone-stats'

export const ZX = [-0.83, -0.277, 0.277, 0.83] as const     // column edges, ft
export const ZZ = [1.5, 2.167, 2.833, 3.5] as const         // row edges, ft (bottom to top)

// Ids: the inner nine by row (top to bottom) and column (3B side to 1B side); the ring by direction: u / d = above / below,
// t / f = the third- / first-base side.
export const INNER = ['z1', 'z2', 'z3', 'z4', 'z5', 'z6', 'z7', 'z8', 'z9'] as const
export const RING = ['ut', 'u', 'uf', 't', 'f', 'dt', 'd', 'df'] as const
export const ZONES17 = [...INNER, ...RING] as const
export type Zone17 = (typeof ZONES17)[number]

/** Grid position of each zone on a 5 x 5 layout (col 0..4 from the 3B side, row 0..4 from the top), with its span. */
export const LAYOUT: Record<Zone17, { c: number; r: number; w: number; h: number }> = {
  z1: { c: 1, r: 1, w: 1, h: 1 }, z2: { c: 2, r: 1, w: 1, h: 1 }, z3: { c: 3, r: 1, w: 1, h: 1 },
  z4: { c: 1, r: 2, w: 1, h: 1 }, z5: { c: 2, r: 2, w: 1, h: 1 }, z6: { c: 3, r: 2, w: 1, h: 1 },
  z7: { c: 1, r: 3, w: 1, h: 1 }, z8: { c: 2, r: 3, w: 1, h: 1 }, z9: { c: 3, r: 3, w: 1, h: 1 },
  ut: { c: 0, r: 0, w: 1, h: 1 }, u: { c: 1, r: 0, w: 3, h: 1 }, uf: { c: 4, r: 0, w: 1, h: 1 },
  t: { c: 0, r: 1, w: 1, h: 3 }, f: { c: 4, r: 1, w: 1, h: 3 },
  dt: { c: 0, r: 4, w: 1, h: 1 }, d: { c: 1, r: 4, w: 3, h: 1 }, df: { c: 4, r: 4, w: 1, h: 1 },
}

export function zoneOf(x: number, z: number): Zone17 | null {
  if (!Number.isFinite(x) || !Number.isFinite(z)) return null
  const col = x < ZX[0] ? 0 : x < ZX[1] ? 1 : x < ZX[2] ? 2 : x <= ZX[3] ? 3 : 4
  const row = z > ZZ[3] ? 0 : z > ZZ[2] ? 1 : z > ZZ[1] ? 2 : z >= ZZ[0] ? 3 : 4   // row 0 = above the zone
  if (row >= 1 && row <= 3 && col >= 1 && col <= 3) return INNER[(row - 1) * 3 + (col - 1)]
  if (row === 0) return col === 0 ? 'ut' : col === 4 ? 'uf' : 'u'
  if (row === 4) return col === 0 ? 'dt' : col === 4 ? 'df' : 'd'
  return col === 0 ? 't' : 'f'
}
export const inStrikeZone = (z: Zone17) => (INNER as readonly string[]).includes(z)

/**
 * Plain names, from the pitcher's side. A right-hander's arm side is the third-base side in the catcher's view. When the hitter's side is
 * fixed, arm / glove side become in / away (his arm side is inside to a same-handed hitter).
 */
export function zoneName(z: Zone17, throws: 'L' | 'R', stand: 'L' | 'R' | null): string {
  const tIsArm = throws === 'R'
  const word = (third: boolean) => {
    const arm = third === tIsArm
    if (!stand) return arm ? 'arm side' : 'glove side'
    return arm === (stand === throws) ? 'in' : 'away'
  }
  const H = ['high', 'middle height', 'low']
  if (inStrikeZone(z)) {
    const i = INNER.indexOf(z as (typeof INNER)[number]), row = Math.floor(i / 3), col = i % 3
    if (row === 1 && col === 1) return 'Heart of the zone'
    const side = col === 1 ? 'middle' : word(col === 0)
    return `${H[row][0].toUpperCase()}${H[row].slice(1)}, ${side}`
  }
  const map: Record<string, string> = {
    u: 'Above the zone', d: 'Below the zone',
    t: `Off the plate, ${word(true)}`, f: `Off the plate, ${word(false)}`,
    ut: `Up and ${word(true)}`, uf: `Up and ${word(false)}`, dt: `Down and ${word(true)}`, df: `Down and ${word(false)}`,
  }
  return `${map[z]} (outside)`
}

/* ------------------------------------------------------------------ aggregation */
// The Savant-zone counts (swings, whiffs, at-bats, wOBA…) plus batted-ball detail for contact quality.
export type Agg17 = Agg & { cs: number; evSum: number; laSum: number; laN: number; lsaN: number; barrels: number; bbtN: number; gb: number }
/** What zone counting reads from a pitch: a pitcher's log (RawPitch) fits as is; a hitter's log maps onto it (see fromBatter). */
export type Z17Pitch = {
  plateX: number; plateZ: number; description: string | null; result: string | null; isHit: boolean
  exitVelo: number | null; woba: number | null; xwoba: number | null; wobaDen: number | null
  launchAngle?: number | null; lsa?: number | null; bbType?: string | null
}
export const empty17 = (): Agg17 => ({ ...emptyAgg(), cs: 0, evSum: 0, laSum: 0, laN: 0, lsaN: 0, barrels: 0, bbtN: 0, gb: 0 })
function add17(a: Agg17, p: Z17Pitch) {
  addBase(a, { zone: null, ...p })
  const d = p.description ?? ''
  if (d === 'called_strike' || d === 'swinging_strike' || d === 'swinging_strike_blocked') a.cs++
  if (d === 'hit_into_play') {
    if (p.exitVelo != null) a.evSum += p.exitVelo
    if (p.launchAngle != null) { a.laSum += p.launchAngle; a.laN++ }
    if (p.lsa != null) { a.lsaN++; if (p.lsa === 6) a.barrels++ }
    if (p.bbType) { a.bbtN++; if (p.bbType === 'ground_ball') a.gb++ }
  }
}
export type ZoneTable = { all: Agg17; by: Record<Zone17, Agg17>; total: number }
export function zoneTable(ps: Z17Pitch[]): ZoneTable {
  const all = empty17()
  const by = Object.fromEntries(ZONES17.map(z => [z, empty17()])) as Record<Zone17, Agg17>
  for (const p of ps) {
    const z = zoneOf(p.plateX, p.plateZ)
    if (!z) continue
    add17(all, p); add17(by[z], p)
  }
  return { all, by, total: all.n }
}

/* ------------------------------------------------------------------ metrics */
export type MetricGroup = 'usage' | 'decisions' | 'results' | 'contact'
export const GROUPS: { id: MetricGroup; label: string; q: string }[] = [
  { id: 'usage', label: 'Usage', q: 'how often does he go there?' },
  { id: 'decisions', label: 'Swing decisions', q: 'do hitters swing, chase, take or miss there?' },
  { id: 'results', label: 'Results', q: 'what happens when an at-bat ends there?' },
  { id: 'contact', label: 'Contact quality', q: 'how hard and at what angle is it hit there?' },
]
// dir: 'pitcher' = higher is better for him, 'hitter' = higher is better for the hitter, 'none' = neither (shaded by size only).
export type Z17Metric = 'share' | 'swing' | 'called' | 'csw' | 'whiff' | 'avg' | 'slg' | 'woba' | 'xwoba' | 'ev' | 'hard' | 'barrel' | 'la' | 'gb'
export type MetricDef = { key: Z17Metric; group: MetricGroup; label: string; short: string; dir: 'pitcher' | 'hitter' | 'none'; unit: 'pct' | 'rate' | 'mph' | 'deg'; min: number; den: string; spread: number; what: string }
export const Z17_METRICS: MetricDef[] = [
  { key: 'share', group: 'usage', label: 'Share of pitches', short: 'Share', dir: 'none', unit: 'pct', min: 1, den: 'pitches', spread: 0, what: 'Share of these pitches that crossed the plate in this zone.' },
  { key: 'swing', group: 'decisions', label: 'Swing% (chase% outside)', short: 'Swing%', dir: 'none', unit: 'pct', min: 15, den: 'pitches', spread: 0, what: 'Swings per pitch. Outside the zone this is the chase rate.' },
  { key: 'called', group: 'decisions', label: 'Called strike%', short: 'Called%', dir: 'pitcher', unit: 'pct', min: 15, den: 'pitches', spread: 0.15, what: 'Called strikes per pitch.' },
  { key: 'csw', group: 'decisions', label: 'CSW%', short: 'CSW%', dir: 'pitcher', unit: 'pct', min: 15, den: 'pitches', spread: 0.15, what: 'Called strikes plus swinging strikes, per pitch.' },
  { key: 'whiff', group: 'decisions', label: 'Whiff%', short: 'Whiff%', dir: 'pitcher', unit: 'pct', min: 10, den: 'swings', spread: 0.2, what: 'Misses per swing.' },
  { key: 'avg', group: 'results', label: 'AVG against', short: 'AVG', dir: 'hitter', unit: 'rate', min: 10, den: 'at-bats', spread: 0.12, what: 'Hits per at-bat that ended on a pitch here.' },
  { key: 'slg', group: 'results', label: 'SLG against', short: 'SLG', dir: 'hitter', unit: 'rate', min: 10, den: 'at-bats', spread: 0.25, what: 'Total bases per at-bat that ended on a pitch here.' },
  { key: 'woba', group: 'results', label: 'wOBA against', short: 'wOBA', dir: 'hitter', unit: 'rate', min: 10, den: 'PA', spread: 0.15, what: 'Savant’s wOBA on plate appearances that ended on a pitch here.' },
  { key: 'xwoba', group: 'results', label: 'xwOBA against', short: 'xwOBA', dir: 'hitter', unit: 'rate', min: 10, den: 'PA', spread: 0.15, what: 'wOBA expected from exit speed and launch angle (walks and strikeouts as they happened).' },
  { key: 'ev', group: 'contact', label: 'Average exit velocity', short: 'Exit velo', dir: 'hitter', unit: 'mph', min: 8, den: 'balls in play', spread: 5, what: 'Mean exit speed of balls put in play here.' },
  { key: 'hard', group: 'contact', label: 'Hard-hit%', short: 'Hard-hit%', dir: 'hitter', unit: 'pct', min: 8, den: 'balls in play', spread: 0.2, what: 'Balls in play hit 95 mph or harder.' },
  { key: 'barrel', group: 'contact', label: 'Barrel%', short: 'Barrel%', dir: 'hitter', unit: 'pct', min: 8, den: 'balls in play', spread: 0.1, what: 'Balls in play with the exit speed and angle Savant classes as a barrel.' },
  { key: 'la', group: 'contact', label: 'Average launch angle', short: 'Launch angle', dir: 'none', unit: 'deg', min: 8, den: 'balls in play', spread: 0, what: 'Mean launch angle of balls put in play here (low = on the ground, high = in the air).' },
  { key: 'gb', group: 'contact', label: 'Ground-ball%', short: 'GB%', dir: 'pitcher', unit: 'pct', min: 8, den: 'balls in play', spread: 0.2, what: 'Share of balls in play hit on the ground.' },
]
export const defOf = (k: Z17Metric) => Z17_METRICS.find(m => m.key === k)!

const r = (a: number, b: number) => (b > 0 ? a / b : null)
/** The value and the sample behind it. */
export function value(a: Agg17, k: Z17Metric, total: number): { v: number | null; n: number } {
  switch (k) {
    case 'share': return { v: r(a.n, total), n: a.n }
    case 'swing': return { v: r(a.swings, a.n), n: a.n }
    case 'called': return { v: r(a.called, a.n), n: a.n }
    case 'csw': return { v: r(a.cs, a.n), n: a.n }
    case 'whiff': return { v: r(a.whiffs, a.swings), n: a.swings }
    case 'avg': return { v: r(a.hits, a.ab), n: a.ab }
    case 'slg': return { v: r(a.bases, a.ab), n: a.ab }
    case 'woba': return { v: r(a.woba, a.den), n: a.den }
    case 'xwoba': return { v: r(a.xwoba, a.den), n: a.den }
    case 'ev': return { v: r(a.evSum, a.bbe), n: a.bbe }
    case 'hard': return { v: r(a.hard, a.bbe), n: a.bbe }
    case 'barrel': return { v: r(a.barrels, a.lsaN), n: a.lsaN }
    case 'la': return { v: r(a.laSum, a.laN), n: a.laN }
    case 'gb': return { v: r(a.gb, a.bbtN), n: a.bbtN }
  }
}
export function fmt(k: Z17Metric, v: number | null): string {
  if (v == null) return '–'
  const u = defOf(k).unit
  if (u === 'pct') return `${Math.round(v * 100)}%`
  if (u === 'rate') return v.toFixed(3).replace(/^0/, '')
  if (u === 'mph') return v.toFixed(1)
  return `${Math.round(v)}°`
}
export const thin = (k: Z17Metric, n: number) => n < defOf(k).min

/* ------------------------------------------------------------------ the why */
export type CountState = 'first' | 'ahead' | 'even' | 'behind' | 'two'
export const COUNT_STATES: { id: CountState; label: string; test: (p: RawPitch) => boolean }[] = [
  { id: 'first', label: 'First pitch (0-0)', test: p => p.balls === 0 && p.strikes === 0 },
  { id: 'ahead', label: 'He’s ahead', test: p => p.balls != null && p.strikes != null && p.strikes > p.balls },
  { id: 'even', label: 'Even (1-1, 2-2)', test: p => p.balls != null && p.balls > 0 && p.balls === p.strikes },
  { id: 'behind', label: 'He’s behind', test: p => p.balls != null && p.strikes != null && p.balls > p.strikes },
  { id: 'two', label: 'Two strikes', test: p => p.strikes === 2 },
]
