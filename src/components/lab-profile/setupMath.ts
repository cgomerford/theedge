// src/components/lab-profile/setupMath.ts: the shapes and pure helpers behind the AB Setup tab.

export type Swing = { bs: number | null; aa: number | null; ad: number | null; cx: number | null; cy: number | null; miss: number | null }
/** One pitch. x / z are Savant's plate_x / plate_z in feet, catcher's view. */
export type SPitch = {
  g: number; a: number; n: number; d: string; bid: number; s: 'L' | 'R'; b: number; k: number; t: string; inn: number
  velo: number | null; x: number; z: number; r: string; res: string; ev: number | null; la: number | null
  sw?: Swing | null // Pro only
  sr?: number | null; sa?: number | null // spin rate (rpm) and spin axis (degrees), for the 3D ball
  // for drawing the flight: release spot (ft), extension (ft) and velocity / acceleration as it left the hand
  rx?: number | null; rz?: number | null; ext?: number | null; f?: number[] | null
}

export type Result = 'ball' | 'called' | 'whiff' | 'foulGround' | 'foulAir' | 'foulOther' | 'inPlay'
export const RESULTS: { key: Result; label: string; short: string }[] = [
  { key: 'ball', label: 'Ball', short: 'Ball' }, { key: 'called', label: 'Called strike', short: 'Called strike' }, { key: 'whiff', label: 'Swing and miss', short: 'Miss' },
  { key: 'foulGround', label: 'Foul into the ground', short: 'Foul, ground' }, { key: 'foulAir', label: 'Foul in the air', short: 'Foul, air' },
  { key: 'foulOther', label: 'Other foul', short: 'Foul' }, { key: 'inPlay', label: 'Put in play', short: 'In play' },
]
/** A foul's launch angle says whether it went into the ground (under 0°) or into the air (25° and up). Which way it went is not recorded. */
export function resultOf(p: SPitch): Result {
  if (p.r === 'called_strike') return 'called'
  if (p.r.startsWith('swinging_strike') || p.r === 'foul_tip' || p.r === 'missed_bunt') return 'whiff'
  if (p.r === 'hit_into_play') return 'inPlay'
  if (p.r.startsWith('foul') || p.r === 'bunt_foul_tip') return p.la == null ? 'foulOther' : p.la < 0 ? 'foulGround' : p.la >= 25 ? 'foulAir' : 'foulOther'
  return 'ball'
}

export type Timing = 'front' | 'usual' | 'deep'
export const DEPTH_GAP = 6 // inches from the hitter's own middle contact point
export const TIMING_WORD: Record<Timing, string> = { front: 'Early', usual: 'On it', deep: 'Late' }
/** Where the bat met (or passed) the ball against where this hitter usually meets it. Not Savant's swing-timing measure. */
export function timingOf(p: SPitch, usual: Record<number, number>): { depth: number; key: Timing } | null {
  const u = usual[p.bid]
  if (p.sw?.cy == null || u == null) return null
  const depth = p.sw.cy - u
  return { depth, key: depth >= DEPTH_GAP ? 'front' : depth <= -DEPTH_GAP ? 'deep' : 'usual' }
}

export const countKey = (p: SPitch) => `${p.s}|${p.b}-${p.k}`
/** How often each pitch is thrown in every count, to each side: the usual he is held against. */
export function usualMix(all: SPitch[]) {
  const m = new Map<string, { n: number; t: Map<string, number> }>()
  for (const p of all) {
    const e = m.get(countKey(p)) ?? { n: 0, t: new Map<string, number>() }
    e.n++; e.t.set(p.t, (e.t.get(p.t) ?? 0) + 1); m.set(countKey(p), e)
  }
  return m
}
/** The share each pitch would have among these pitches if he simply did what he usually does in their counts. */
export function expectedShare(next: SPitch[], usual: ReturnType<typeof usualMix>, type: string) {
  if (!next.length) return 0
  let s = 0
  for (const p of next) { const e = usual.get(countKey(p))!; s += (e.t.get(type) ?? 0) / e.n }
  return (100 * s) / next.length
}

export const paKey = (p: SPitch) => `${p.g}-${p.a}`
/** Plate appearances in order, each a list of pitches in order. */
export function atBats(pitches: SPitch[]) {
  const by = new Map<string, SPitch[]>()
  for (const p of pitches) { const k = paKey(p); if (!by.has(k)) by.set(k, []); by.get(k)!.push(p) }
  for (const l of by.values()) l.sort((a, b) => a.n - b.n)
  return [...by.values()]
}
