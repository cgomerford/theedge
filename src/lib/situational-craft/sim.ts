// src/lib/situational-craft/sim.ts
//
// The browser side of "Same swing, different legs": reads src/lib/situational-craft/xsit_sim_grid.json (written by pipeline/export.py) and answers, for one base-out state and one batted ball, what the play was worth with a runner of a
// given sprint speed and what it WOULD have been worth with the league-average sprinter (27.0 ft/s). No server call: the model was run offline for every cell and this file only interpolates between cells.
// Grid layout (thousandths of a run or of a probability): neutral/pNeutral are [state][ev][la][spray]; raw/pRaw are [state][speed][ev][la][spray]. Values are for a right-handed hitter; spray is positive toward right field.

export type Grid = {
  version: string; seasonMatrices: number; generated: string
  states: string[]; ev: number[]; la: number[]; spray: number[]; speeds: number[]
  neutral: number[]; raw: number[]; pNeutral: number[]; pRaw: number[]
  special: { strikeout: Record<string, { value: number; p: number }>; bunt: Record<string, { neutral: number; raw: number[]; pNeutral: number; pRaw: number[] }> }
}

/** the JSON file uses `season_matrices` and the short key names; this maps it onto Grid */
type RawBunt = { neutral: number; raw: number[]; p_neutral: number; p_raw: number[] }
export function parseGrid(j: Record<string, unknown>): Grid {
  const g = j as unknown as Omit<Grid, 'seasonMatrices' | 'special'> & { season_matrices: number; special: { strikeout: Grid['special']['strikeout']; bunt: Record<string, RawBunt> } }
  const bunt: Grid['special']['bunt'] = {}
  for (const [k, b] of Object.entries(g.special.bunt)) bunt[k] = { neutral: b.neutral, raw: b.raw, pNeutral: b.p_neutral, pRaw: b.p_raw }
  return { ...g, seasonMatrices: g.season_matrices, special: { strikeout: g.special.strikeout, bunt } }
}

export const LEAGUE_SPEED = 27.0
export type Kind = 'value' | 'p'

/** index of the lower grid point and the fraction toward the next one, clamped to the grid */
function bracket(axis: number[], x: number): [number, number] {
  if (x <= axis[0]) return [0, 0]
  if (x >= axis[axis.length - 1]) return [axis.length - 2, 1]
  let i = 0
  while (axis[i + 1] < x) i++
  return [i, (x - axis[i]) / (axis[i + 1] - axis[i])]
}

function trilinear(g: Grid, ev: number, la: number, sp: number, at: (e: number, l: number, s: number) => number): number {
  const [e0, fe] = bracket(g.ev, ev), [l0, fl] = bracket(g.la, la), [s0, fs] = bracket(g.spray, sp)
  let out = 0
  for (const [de, we] of [[0, 1 - fe], [1, fe]] as const) for (const [dl, wl] of [[0, 1 - fl], [1, fl]] as const) for (const [ds, ws] of [[0, 1 - fs], [1, fs]] as const) {
    const w = we * wl * ws
    if (w > 0) out += w * at(e0 + de, l0 + dl, s0 + ds)
  }
  return out
}

/** the speed axis point at or below `speed` and the fraction toward the next */
function speedAt(g: Grid, speed: number): [number, number] { return bracket(g.speeds, speed) }

/** the play's run value (kind 'value', in runs) or P(a run scores before the inning ends) (kind 'p') with every runner at `speed` ft/s */
export function atSpeed(g: Grid, kind: Kind, stateIdx: number, speed: number, ev: number, la: number, spray: number): number {
  const arr = kind === 'value' ? g.raw : g.pRaw
  const nE = g.ev.length, nL = g.la.length, nS = g.spray.length, nV = g.speeds.length
  const [k0, fk] = speedAt(g, speed)
  const at = (k: number) => trilinear(g, ev, la, spray, (e, l, s) => arr[(((stateIdx * nV + k) * nE + e) * nL + l) * nS + s])
  return (at(k0) * (1 - fk) + (fk > 0 ? at(k0 + 1) * fk : 0)) / 1000
}

/** the same play with a league-average (27.0 ft/s) runner: the number that does not move when the speed slider does */
export function neutral(g: Grid, kind: Kind, stateIdx: number, ev: number, la: number, spray: number): number {
  const arr = kind === 'value' ? g.neutral : g.pNeutral
  const nL = g.la.length, nS = g.spray.length, nE = g.ev.length
  return trilinear(g, ev, la, spray, (e, l, s) => arr[((stateIdx * nE + e) * nL + l) * nS + s]) / 1000
}

export type Preset = { key: string; label: string; ev: number; la: number; spray: number; special?: 'bunt' | 'strikeout' }
/** right-handed hitter; positive spray is toward right field. Exit speed and angle of a typical ball of each kind. */
export const PRESETS: Preset[] = [
  { key: 'oppo', label: 'Opposite-field single', ev: 92, la: 8, spray: 25 },
  { key: 'gap', label: 'Gap double', ev: 100, la: 15, spray: 15 },
  { key: 'fly', label: 'Medium fly ball', ev: 90, la: 30, spray: 5 },
  { key: 'grounder', label: 'Right-side groundout', ev: 85, la: -5, spray: 25 },
  { key: 'bunt', label: 'Sacrifice bunt', ev: 35, la: -22, spray: 0, special: 'bunt' },
  { key: 'k', label: 'Strikeout', ev: 0, la: 0, spray: 0, special: 'strikeout' },
]

export type Outcome = { raw: number; neutral: number; distortion: number; pRaw: number; pNeutral: number }

/** everything the simulator shows, for one preset or custom ball */
export function outcome(g: Grid, stateKey: string, speed: number, ball: { ev: number; la: number; spray: number; special?: 'bunt' | 'strikeout' }): Outcome | null {
  const s = g.states.indexOf(stateKey)
  if (s < 0) return null
  if (ball.special === 'strikeout') {
    const k = g.special.strikeout[stateKey]
    return k ? { raw: k.value, neutral: k.value, distortion: 0, pRaw: k.p, pNeutral: k.p } : null
  }
  if (ball.special === 'bunt') {
    const b = g.special.bunt[stateKey]
    if (!b) return null
    const [k0, fk] = speedAt(g, speed)
    const lerp = (a: number[]) => a[k0] * (1 - fk) + (fk > 0 ? a[k0 + 1] * fk : 0)
    const raw = lerp(b.raw), pRaw = lerp(b.pRaw)
    return { raw, neutral: b.neutral, distortion: raw - b.neutral, pRaw, pNeutral: b.pNeutral }
  }
  const raw = atSpeed(g, 'value', s, speed, ball.ev, ball.la, ball.spray), n = neutral(g, 'value', s, ball.ev, ball.la, ball.spray)
  return { raw, neutral: n, distortion: raw - n, pRaw: atSpeed(g, 'p', s, speed, ball.ev, ball.la, ball.spray), pNeutral: neutral(g, 'p', s, ball.ev, ball.la, ball.spray) }
}
