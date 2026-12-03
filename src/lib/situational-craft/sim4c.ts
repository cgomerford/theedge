// src/lib/situational-craft/sim4c.ts
//
// The browser side of the v2 simulator ("Same swing, different environment") and the tag-up danger-zone chart. Reads the two grids written by pipeline/export_v2.py:
//   xsit_4c_sim_grid.json         Model A (all balls in play) run worth and P(a run scores this inning), right-handed hitter: `neutral` with every confounder at average, then each confounder moved ALONE
//                                  across its axis (runner speed, outfield arm, outfield OAA, ballpark), stored as the change from neutral. The page adds the four changes: an additive approximation of the
//                                  joint model, so the ledger lines always add up to the gap between the two bars. The 260-ft tag-up fly is a special from Model B (the tag-up model).
//   sacfly_danger_zone_grid.json  Model B: P(runner on third scores) on a caught fly by sector, distance, arm and runner speed, 0 OAA, every park averaged.
// No server call: the models ran offline for every cell and this file only interpolates.

type VP = { v: number[]; p: number[] }
type Abs = [number, number] | [number, number, number]
type SpecialSweep = { neutral: Abs; speed: Abs[]; arm: Abs[]; oaa: Abs[]; venue: Abs[] }
export type SimGrid = {
  version: string; season_matrices: number; generated: string; arm_baselines: { lf: number; cf: number; rf: number; of: number }; league_speed: number
  states: string[]; ev: number[]; la: number[]; spray: number[]; speeds: number[]; arms: number[]; oaa: number[]; venues: string[]
  neutral: VP; d_speed: VP; d_arm: VP; d_oaa: VP; d_venue: VP
  special: { strikeout: Record<string, { v: number; p: number }>; bunt: Record<string, SpecialSweep>; tagup: Record<string, SpecialSweep> }
}
export type DangerGrid = {
  version: string; season_matrices: number; sectors: string[]; dist: number[]; arms: number[]; speeds: number[]; arm_baselines: { lf: number; cf: number; rf: number; of: number }
  re: Record<'001_1' | '000_2' | '001_2', number>; ball_shape: Record<string, [number, number]>; p: number[]
}

/** index of the lower grid point and the fraction toward the next one, clamped to the grid */
export function bracket(axis: number[], x: number): [number, number] {
  if (x <= axis[0]) return [0, 0]
  if (x >= axis[axis.length - 1]) return [axis.length - 2, 1]
  let i = 0
  while (axis[i + 1] < x) i++
  return [i, (x - axis[i]) / (axis[i + 1] - axis[i])]
}
const lerp1 = (axis: number[], x: number, at: (i: number) => number) => { const [i, f] = bracket(axis, x); return at(i) * (1 - f) + (f > 0 ? at(i + 1) * f : 0) }

function tri(g: SimGrid, arr: number[], offset: number, ev: number, la: number, sp: number): number {
  const nL = g.la.length, nS = g.spray.length
  const [e0, fe] = bracket(g.ev, ev), [l0, fl] = bracket(g.la, la), [s0, fs] = bracket(g.spray, sp)
  let out = 0
  for (const [de, we] of [[0, 1 - fe], [1, fe]] as const) for (const [dl, wl] of [[0, 1 - fl], [1, fl]] as const) for (const [ds, ws] of [[0, 1 - fs], [1, fs]] as const) {
    const w = we * wl * ws
    if (w > 0) out += w * arr[offset + ((e0 + de) * nL + (l0 + dl)) * nS + (s0 + ds)]
  }
  return out / 1000
}

export type Env = { speed: number; arm: number; oaa: number; venue: string }   // venue 'neutral' = every park averaged
export type Ball = { ev: number; la: number; spray: number; special?: 'bunt' | 'strikeout' | 'tagup' }
export type Outcome4C = { neutral: number; raw: number; speed: number; arm: number; oaa: number; park: number; pNeutral: number; pRaw: number; pScore?: { neutral: number; raw: number } }

export function outcome4c(g: SimGrid, state: string, ball: Ball, env: Env): Outcome4C | null {
  const s = g.states.indexOf(state)
  if (s < 0) return null
  const vIdx = g.venues.indexOf(env.venue)
  if (ball.special === 'strikeout') {
    const k = g.special.strikeout[state]
    return k ? { neutral: k.v, raw: k.v, speed: 0, arm: 0, oaa: 0, park: 0, pNeutral: k.p, pRaw: k.p } : null
  }
  if (ball.special === 'bunt' || ball.special === 'tagup') {
    const b = (ball.special === 'bunt' ? g.special.bunt : g.special.tagup)[state]
    if (!b) return null
    const d = (arr: Abs[], axis: number[], x: number, j: 0 | 1 | 2) => lerp1(axis, x, i => arr[i][j] as number) - (b.neutral[j] as number)
    const dv = (j: 0 | 1 | 2) => ({ speed: d(b.speed, g.speeds, env.speed, j), arm: d(b.arm, g.arms, env.arm, j), oaa: d(b.oaa, g.oaa, env.oaa, j), park: vIdx < 0 ? 0 : (b.venue[vIdx][j] as number) - (b.neutral[j] as number) })
    const v = dv(0), p = dv(1)
    const sum = (o: typeof v) => o.speed + o.arm + o.oaa + o.park
    const out: Outcome4C = { neutral: b.neutral[0], raw: b.neutral[0] + sum(v), ...v, pNeutral: b.neutral[1], pRaw: Math.min(1, Math.max(0, b.neutral[1] + sum(p))) }
    if (ball.special === 'tagup' && b.neutral.length === 3) { const q = dv(2); out.pScore = { neutral: b.neutral[2] as number, raw: Math.min(1, Math.max(0, (b.neutral[2] as number) + sum(q))) } }
    return out
  }
  const cells = g.ev.length * g.la.length * g.spray.length
  const sweep = (vp: VP, axis: number[], x: number, kind: 'v' | 'p') => lerp1(axis, x, i => tri(g, vp[kind], (s * axis.length + i) * cells, ball.ev, ball.la, ball.spray))
  const venue = (kind: 'v' | 'p') => (vIdx < 0 ? 0 : tri(g, g.d_venue[kind], (s * g.venues.length + vIdx) * cells, ball.ev, ball.la, ball.spray))
  const n = tri(g, g.neutral.v, s * cells, ball.ev, ball.la, ball.spray), pn = tri(g, g.neutral.p, s * cells, ball.ev, ball.la, ball.spray)
  const speed = sweep(g.d_speed, g.speeds, env.speed, 'v'), arm = sweep(g.d_arm, g.arms, env.arm, 'v'), oaa = sweep(g.d_oaa, g.oaa, env.oaa, 'v'), park = venue('v')
  const dp = sweep(g.d_speed, g.speeds, env.speed, 'p') + sweep(g.d_arm, g.arms, env.arm, 'p') + sweep(g.d_oaa, g.oaa, env.oaa, 'p') + venue('p')
  return { neutral: n, raw: n + speed + arm + oaa + park, speed, arm, oaa, park, pNeutral: pn, pRaw: Math.min(1, Math.max(0, pn + dp)) }
}

export type SimPreset = { key: string; label: string; ev: number; la: number; spray: number; special?: Ball['special']; states?: string[] }
/** right-handed hitter; positive spray is toward right field. Exit speed and angle of a typical ball of each kind. The tag-up fly exists only with a runner on third. */
export const SIM_PRESETS: SimPreset[] = [
  { key: 'oppo', label: 'RF oppo single', ev: 92, la: 8, spray: 25 },
  { key: 'gap', label: 'Gap double', ev: 100, la: 15, spray: 15 },
  { key: 'tagup', label: '260-ft tag-up fly', ev: 84, la: 43, spray: 0, special: 'tagup', states: ['001_1', '011_1'] },
  { key: 'grounder', label: 'Right-side groundout', ev: 85, la: -5, spray: 25 },
  { key: 'bunt', label: 'Sacrifice bunt', ev: 35, la: -22, spray: 0, special: 'bunt' },
  { key: 'k', label: 'Strikeout', ev: 0, la: 0, spray: 0, special: 'strikeout' },
]

// ------------------------------------------------------------------ danger zone
/** P(runner on third scores) on a caught fly: linear in distance, bilinear in arm and runner speed */
export function pScore(g: DangerGrid, sector: string, dist: number, arm: number, speed: number): number {
  const si = Math.max(0, g.sectors.indexOf(sector)), nD = g.dist.length, nA = g.arms.length, nV = g.speeds.length
  const at = (d: number, a: number, v: number) => g.p[((si * nD + d) * nA + a) * nV + v] / 1000
  return lerp1(g.dist, dist, d => lerp1(g.arms, arm, a => lerp1(g.speeds, speed, v => at(d, a, v))))
}
/** expected run change of the caught fly with a runner on third and one out: scores (bases empty, two outs, +1 run) or holds (third, two outs) */
export function flyRuns(g: DangerGrid, p: number): number {
  return p * (g.re['000_2'] + 1) + (1 - p) * g.re['001_2'] - g.re['001_1']
}
/** the shortest distance (1 ft steps) at which the runner scores at least half the time, or null inside the grid */
export function breakEven(g: DangerGrid, sector: string, arm: number, speed: number): number | null {
  for (let d = g.dist[0]; d <= g.dist[g.dist.length - 1]; d++) if (pScore(g, sector, d, arm, speed) >= 0.5) return d
  return null
}
