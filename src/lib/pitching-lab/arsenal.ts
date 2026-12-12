// src/lib/pitching-lab/arsenal.ts
//
// The Pitching Lab Arsenal dashboard's numbers, worked out from his season pitch log (the same /api/mlb/pitch-log rows every lab tab uses).
// Pure functions, no fetching: every value carries its own sample so the panels can grey or hide thin cells instead of inventing them.
//
//   locationGrid  5 x 5 grid over the plate: the middle 3 x 3 is a typical zone (plate edges plus a ball, 1.5 to 3.5 ft), the outer ring
//                 is one cell either side and holds everything beyond it. Metrics: where he throws it, whiff%, AVG, wOBA, xwOBA.
//   releaseSpots  each pitch type's average release point, arm angle and extension, plus a sample of single releases.
//   gameMix       his pitch mix game by game (for the season chart, rolled over five games there).
//   situationMix  his mix in counts, against each batter side, and (Pro rows, when the log has them) with runners on, times through the
//                 order and by inning.
//   opponentMix   his mix against each club (Pro: the opponent is a game field, held back from free readers by the API).

import type { RawPitch } from '@/lib/pitcher-pitch-log'

const SWING = new Set(['swinging_strike', 'swinging_strike_blocked', 'foul', 'foul_tip', 'hit_into_play', 'foul_bunt', 'missed_bunt'])
const WHIFF = new Set(['swinging_strike', 'swinging_strike_blocked', 'foul_tip', 'missed_bunt'])
// Plate appearances that are not at-bats.
const NOT_AB = new Set(['walk', 'intent_walk', 'hit_by_pitch', 'sac_fly', 'sac_bunt', 'sac_fly_double_play', 'sac_bunt_double_play', 'catcher_interf', 'truncated_pa'])
const NOT_A_PITCH = new Set(['PO', 'IN', 'AB', 'UN'])

export const realPitches = (ps: RawPitch[]) => ps.filter(p => !NOT_A_PITCH.has(p.pitchType))

/* ------------------------------------------------------------------ location grid */
export type HeatMetric = 'loc' | 'whiff' | 'avg' | 'woba' | 'xwoba'
export const HEAT: Record<HeatMetric, { label: string; short: string; higherGood: boolean; min: number; unit: 'pct' | 'rate'; den: string; what: string }> = {
  loc: { label: 'Where he throws it', short: 'Location', higherGood: true, min: 1, unit: 'pct', den: 'pitches', what: 'Share of the pitches that crossed the plate in each cell.' },
  whiff: { label: 'Misses (whiff%)', short: 'Whiff%', higherGood: true, min: 10, unit: 'pct', den: 'swings', what: 'Misses ÷ swings in each cell.' },
  avg: { label: 'Batting average against', short: 'AVG', higherGood: false, min: 10, unit: 'rate', den: 'at-bats', what: 'Hits ÷ at-bats that ended on this pitch in each cell.' },
  woba: { label: 'wOBA against', short: 'wOBA', higherGood: false, min: 10, unit: 'rate', den: 'plate appearances', what: 'Savant’s wOBA on plate appearances that ended on this pitch in each cell: every outcome weighted by the runs it is worth.' },
  xwoba: { label: 'Expected wOBA against', short: 'xwOBA', higherGood: false, min: 10, unit: 'rate', den: 'plate appearances', what: 'wOBA expected from the exit speed and launch angle of each ball in play (walks and strikeouts count as they happened). Less luck than wOBA.' },
}
// Grid geometry in feet, catcher's view (x: + toward first base).
export const ZONE = { x: 17 / 24 + 0.12, zLo: 1.5, zHi: 3.5 }
const CW = (2 * ZONE.x) / 3, CH = (ZONE.zHi - ZONE.zLo) / 3
export const GRID = { cols: 5, rows: 5, cw: CW, ch: CH, x0: -ZONE.x - CW, z0: ZONE.zLo - CH }

export type HeatCell = { col: number; row: number; num: number; den: number; value: number | null }
export type HeatGrid = { metric: HeatMetric; cells: HeatCell[]; overall: { num: number; den: number; value: number | null }; pitches: number }

function cellOf(p: RawPitch): [number, number] {
  const col = Math.max(0, Math.min(4, Math.floor((p.plateX - GRID.x0) / CW)))
  const row = Math.max(0, Math.min(4, Math.floor((p.plateZ - GRID.z0) / CH)))   // row 0 = lowest
  return [col, row]
}
/** One pitch's contribution to a metric: [numerator, denominator], or null when the pitch does not count for it. */
function part(p: RawPitch, m: HeatMetric): [number, number] | null {
  if (m === 'loc') return [1, 1]
  if (m === 'whiff') { const d = p.description ?? ''; return SWING.has(d) ? [WHIFF.has(d) ? 1 : 0, 1] : null }
  const ended = p.wobaDen != null && p.wobaDen > 0
  if (!ended) return null
  if (m === 'avg') { const ev = p.result ?? ''; return NOT_AB.has(ev) ? null : [p.isHit ? 1 : 0, 1] }
  if (m === 'woba') return p.woba == null ? null : [p.woba, p.wobaDen!]
  // xwOBA: Savant's estimate on a ball in play, the real wOBA value otherwise (walk, strikeout, HBP).
  const v = p.xwoba ?? (p.description === 'hit_into_play' ? null : p.woba)
  return v == null ? null : [v, p.wobaDen!]
}
export function locationGrid(ps: RawPitch[], m: HeatMetric): HeatGrid {
  const acc = new Map<string, { num: number; den: number }>()
  let num = 0, den = 0
  for (const p of ps) {
    if (!Number.isFinite(p.plateX) || !Number.isFinite(p.plateZ)) continue
    const v = part(p, m)
    if (!v) continue
    const [c, r] = cellOf(p), k = `${c}:${r}`
    const a = acc.get(k) ?? { num: 0, den: 0 }
    a.num += v[0]; a.den += v[1]; acc.set(k, a)
    num += v[0]; den += v[1]
  }
  const cells: HeatCell[] = []
  for (let r = 0; r < 5; r++) for (let c = 0; c < 5; c++) {
    const a = acc.get(`${c}:${r}`) ?? { num: 0, den: 0 }
    // Location is a share of all his pitches of this type; the rates are within the cell.
    const value = m === 'loc' ? (den ? a.num / den : null) : a.den ? a.num / a.den : null
    cells.push({ col: c, row: r, num: a.num, den: a.den, value })
  }
  return { metric: m, cells, overall: { num, den, value: m === 'loc' ? 1 / 25 : den ? num / den : null }, pitches: ps.length }
}

/**
 * The same metric as a smooth surface, for the thermal view: each pitch spreads over nearby points with a Gaussian of `bw` feet, so the
 * map shows a continuous field instead of 25 boxes. Location: density relative to its peak (0..1). Rates: the kernel-weighted rate
 * Σk·num / Σk·den, left empty (null) where the weighted sample Σk·den is under the metric's minimum, so a thin area is blank, not coloured.
 * Covers the same 5 x 5 area as the grid; n x n points, row 0 = lowest.
 */
export type ThermalField = { metric: HeatMetric; n: number; values: (number | null)[]; lo: number; hi: number }
export function thermalField(ps: RawPitch[], m: HeatMetric, n = 36, bw = 0.3): ThermalField {
  const W = GRID.cw * 5, H = GRID.ch * 5
  const pts: [number, number, number, number][] = []
  for (const p of ps) {
    if (!Number.isFinite(p.plateX) || !Number.isFinite(p.plateZ)) continue
    const v = part(p, m)
    if (v) pts.push([p.plateX, p.plateZ, v[0], v[1]])
  }
  const k2 = 1 / (2 * bw * bw), cut = 9 * bw * bw
  const values: (number | null)[] = []
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
    const x = GRID.x0 + ((c + 0.5) / n) * W, z = GRID.z0 + ((r + 0.5) / n) * H
    let sn = 0, sd = 0, sk = 0
    for (const [px, pz, a, d] of pts) {
      const dd = (px - x) ** 2 + (pz - z) ** 2
      if (dd > cut) continue
      const w = Math.exp(-dd * k2)
      sn += w * a; sd += w * d; sk += w
    }
    if (m === 'loc') values.push(sk)
    else values.push(sd >= HEAT[m].min ? sn / sd : null)
  }
  const real = values.filter((v): v is number => v != null)
  let lo = real.length ? Math.min(...real) : 0, hi = real.length ? Math.max(...real) : 1
  if (m === 'loc') { lo = 0 }
  if (hi - lo < 1e-9) hi = lo + 1
  return { metric: m, n, values, lo, hi }
}

/* ------------------------------------------------------------------ release point */
export type ReleaseSpot = { code: string; n: number; x: number; z: number; arm: number | null; ext: number | null; pts: [number, number][] }
export function releaseSpots(ps: RawPitch[], maxPts = 120): ReleaseSpot[] {
  const by = new Map<string, RawPitch[]>()
  for (const p of ps) { if (p.releasePosX == null || p.releasePosZ == null) continue; (by.get(p.pitchType) ?? by.set(p.pitchType, []).get(p.pitchType)!).push(p) }
  const mean = (a: number[]) => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : null)
  return [...by.entries()].map(([code, xs]) => {
    const step = Math.max(1, Math.ceil(xs.length / maxPts))
    return {
      code, n: xs.length,
      x: mean(xs.map(p => p.releasePosX!))!, z: mean(xs.map(p => p.releasePosZ!))!,
      arm: mean(xs.filter(p => p.armAngle != null).map(p => p.armAngle!)),
      ext: mean(xs.filter(p => p.extension != null).map(p => p.extension!)),
      pts: xs.filter((_, i) => i % step === 0).map(p => [p.releasePosX!, p.releasePosZ!] as [number, number]),
    }
  }).sort((a, b) => b.n - a.n)
}

/* ------------------------------------------------------------------ mix: by game, by situation, by opponent */
export type Mix = { n: number; by: Record<string, number> }
function mixOf(ps: RawPitch[]): Mix {
  const by: Record<string, number> = {}
  for (const p of ps) by[p.pitchType] = (by[p.pitchType] ?? 0) + 1
  return { n: ps.length, by }
}
export type GameMix = Mix & { date: string; key: string }
export function gameMix(ps: RawPitch[]): GameMix[] {
  const by = new Map<string, RawPitch[]>()
  for (const p of ps) { const k = p.gamePk != null ? `${p.date}|${p.gamePk}` : p.date; (by.get(k) ?? by.set(k, []).get(k)!).push(p) }
  return [...by.entries()].map(([key, xs]) => ({ key, date: xs[0].date, ...mixOf(xs) })).sort((a, b) => a.key.localeCompare(b.key))
}
/** Mix summed over a trailing window of games (fewer at the start of the season). */
export function rollingMix(games: GameMix[], w: number): Mix[] {
  return games.map((_, i) => {
    const by: Record<string, number> = {}; let n = 0
    for (const g of games.slice(Math.max(0, i - w + 1), i + 1)) { n += g.n; for (const [k, v] of Object.entries(g.by)) by[k] = (by[k] ?? 0) + v }
    return { n, by }
  })
}

export type SituationRow = Mix & { key: string; label: string; group: string; pro: boolean }
type Sit = { key: string; label: string; group: string; pro: boolean; test: (p: RawPitch) => boolean }
const SITS: Sit[] = [
  { key: 'first', group: 'Count', label: 'First pitch (0-0)', pro: false, test: p => p.balls === 0 && p.strikes === 0 },
  { key: 'ahead', group: 'Count', label: 'He’s ahead', pro: false, test: p => p.balls != null && p.strikes != null && p.strikes > p.balls },
  { key: 'even', group: 'Count', label: 'Even (1-1, 2-2)', pro: false, test: p => p.balls != null && p.balls > 0 && p.balls === p.strikes && p.balls < 3 },
  { key: 'behind', group: 'Count', label: 'He’s behind', pro: false, test: p => p.balls != null && p.strikes != null && p.balls > p.strikes },
  { key: 'two', group: 'Count', label: 'Two strikes', pro: false, test: p => p.strikes === 2 },
  { key: 'full', group: 'Count', label: 'Full count (3-2)', pro: false, test: p => p.balls === 3 && p.strikes === 2 },
  { key: 'vl', group: 'Batter', label: 'Vs left-handed hitters', pro: false, test: p => p.stand === 'L' },
  { key: 'vr', group: 'Batter', label: 'Vs right-handed hitters', pro: false, test: p => p.stand === 'R' },
  { key: 'empty', group: 'Runners', label: 'Bases empty', pro: true, test: p => p.batterId != null && !p.onBase.first && !p.onBase.second && !p.onBase.third },
  { key: 'on', group: 'Runners', label: 'Runner on first only', pro: true, test: p => p.batterId != null && p.onBase.first && !p.onBase.second && !p.onBase.third },
  { key: 'risp', group: 'Runners', label: 'Runner in scoring position', pro: true, test: p => p.onBase.second || p.onBase.third },
  { key: 't1', group: 'Times through the order', label: 'First time through', pro: true, test: p => p.tto === 1 },
  { key: 't2', group: 'Times through the order', label: 'Second time', pro: true, test: p => p.tto === 2 },
  { key: 't3', group: 'Times through the order', label: 'Third time or more', pro: true, test: p => p.tto != null && p.tto >= 3 },
  { key: 'i13', group: 'Inning', label: 'Innings 1–3', pro: true, test: p => p.inning != null && p.inning <= 3 },
  { key: 'i46', group: 'Inning', label: 'Innings 4–6', pro: true, test: p => p.inning != null && p.inning >= 4 && p.inning <= 6 },
  { key: 'i7', group: 'Inning', label: 'Seventh or later', pro: true, test: p => p.inning != null && p.inning >= 7 },
]
export function situationMix(ps: RawPitch[]): SituationRow[] {
  return SITS.map(s => ({ key: s.key, label: s.label, group: s.group, pro: s.pro, ...mixOf(ps.filter(s.test)) }))
}
/** True when the log carries the game fields (Pro, or the viewer's deep look): runners, inning, times through and opponent. */
export const hasGameFields = (ps: RawPitch[]) => ps.some(p => p.batterId != null || p.inning != null)

export type OpponentRow = Mix & { team: string; games: number }
export function opponentMix(ps: RawPitch[]): OpponentRow[] {
  const by = new Map<string, RawPitch[]>()
  for (const p of ps) { if (!p.opp) continue; (by.get(p.opp) ?? by.set(p.opp, []).get(p.opp)!).push(p) }
  return [...by.entries()].map(([team, xs]) => ({ team, games: new Set(xs.map(p => p.gamePk ?? p.date)).size, ...mixOf(xs) })).sort((a, b) => b.n - a.n)
}
