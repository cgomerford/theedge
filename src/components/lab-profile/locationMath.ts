// src/components/lab-profile/locationMath.ts: the definitions behind the Location tab, shared by the server read and the board.
// scripts/build_league_command_file.py repeats HALF_W, BALL, the areas, the count groups and the spot rule: change both together.
// Positions are inches from the middle of the batter's zone, catcher's view.

export const HALF_W = 9.96 // half the plate plus a ball, inches
export const BALL = 1.45
export const MIN_SPOT = 25 // pitches needed before a finer "usual spot" is used
export const MIN_TYPE = 50 // pitches needed before a pitch is shown

export type Area = 'heart' | 'edge' | 'chase' | 'waste'
export const AREAS: { key: Area; label: string; note: string }[] = [
  { key: 'heart', label: 'Heart', note: 'the middle two thirds of the zone' },
  { key: 'edge', label: 'Edge', note: 'from two thirds to one and a third times the zone' },
  { key: 'chase', label: 'Chase', note: 'out to twice the zone' },
  { key: 'waste', label: 'Waste', note: 'beyond twice the zone' },
]
export type CountGroup = 'ahead' | 'even' | 'behind'
export const countGroup = (balls: number, strikes: number): CountGroup => (strikes > balls ? 'ahead' : balls > strikes ? 'behind' : 'even')

export type LocPitch = {
  d: string; t: string; s: 'L' | 'R'; b: number; k: number
  x: number; v: number; h: number // position, and half the zone's height for this hitter (with the ball)
  sx: number; sv: number // his usual spot for this pitch, side and count
  r: string; xw: number | null // Savant description; expected wOBA on a ball in play
  // Pro layer: absent for everyone else
  relx?: number | null; relz?: number | null; ext?: number | null; arm?: number | null; spin?: number | null; axis?: number | null; velo?: number | null
  // the ball as it left the hand: angles in degrees (positive = upward, and toward the catcher's right), velocity and acceleration in feet and seconds
  vra?: number | null; hra?: number | null; f?: number[] | null
  inn?: number | null; tto?: number | null; np?: number; bf?: number; pab?: number; gap?: number | null; on?: 0 | 1 | 2; c?: number | null
  ev?: string | null; bat?: string | null; bid?: number | null; opp?: string | null
  outs?: number | null; tb?: 'T' | 'B' | null; bases?: number; bteam?: string | null; pteam?: string | null
}

/** Inches from the ball's edge to the zone: 0 or less when any of the ball touches it. */
export const outside = (x: number, v: number, h: number) => Math.hypot(Math.max(Math.abs(x) - HALF_W, 0), Math.max(Math.abs(v) - h, 0))
export const BANDS: { label: string; max: number }[] = [{ label: 'Up to 2 in', max: 2 }, { label: '2 to 5 in', max: 5 }, { label: '5 to 10 in', max: 10 }, { label: 'More than 10 in', max: 1e9 }]

/** A called ball or strike that was challenged under ABS. edge is inches from the ball's edge to the zone (positive = outside). */
export type Challenge = { d: string; t: string; x: number; v: number; h: number; edge: number; strike: boolean; overturned: boolean; role: 'pitcher' | 'catcher' | 'batter' | null; who: string | null; b: number | null; k: number | null }
/** Did the challenge end up giving the pitcher a strike, take one from him, or leave the call as it was. */
export const absResult = (c: Challenge) => (!c.overturned ? 'stood' as const : c.strike ? 'gained' as const : 'lost' as const)

export const miss = (p: LocPitch) => Math.hypot(p.x - p.sx, p.v - p.sv)
const reach = (p: LocPitch) => Math.max(Math.abs(p.x) / HALF_W, Math.abs(p.v) / p.h)
export const inZone = (p: LocPitch) => reach(p) <= 1
export const areaOf = (p: LocPitch): Area => { const m = reach(p); return m < 2 / 3 ? 'heart' : m < 4 / 3 ? 'edge' : m < 2 ? 'chase' : 'waste' }

export const isSwing = (r: string) => /^(swinging_strike|swinging_strike_blocked|foul|foul_tip|foul_bunt|missed_bunt|bunt_foul_tip|hit_into_play)$/.test(r)
export const isWhiff = (r: string) => /^(swinging_strike|swinging_strike_blocked|foul_tip|missed_bunt)$/.test(r)
export const isStrike = (r: string) => r === 'called_strike' || isSwing(r)

export const median = (xs: number[]) => { if (!xs.length) return null; const s = [...xs].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2 }
export const share = (ps: LocPitch[], test: (p: LocPitch) => boolean) => (ps.length ? (100 * ps.filter(test).length) / ps.length : null)

export type MetricKey = 'miss' | 'zone' | 'heart' | 'edge' | 'chase' | 'waste' | 'strike'
export const METRICS: { key: MetricKey; label: string; unit: string; get: (ps: LocPitch[]) => number | null }[] = [
  { key: 'miss', label: 'Typical miss', unit: ' in', get: ps => median(ps.map(miss)) },
  { key: 'zone', label: 'In zone', unit: '%', get: ps => share(ps, inZone) },
  { key: 'heart', label: 'Heart', unit: '%', get: ps => share(ps, p => areaOf(p) === 'heart') },
  { key: 'edge', label: 'Edge', unit: '%', get: ps => share(ps, p => areaOf(p) === 'edge') },
  { key: 'chase', label: 'Chase area', unit: '%', get: ps => share(ps, p => areaOf(p) === 'chase') },
  { key: 'waste', label: 'Waste', unit: '%', get: ps => share(ps, p => areaOf(p) === 'waste') },
  { key: 'strike', label: 'Strikes', unit: '%', get: ps => share(ps, p => isStrike(p.r)) },
]

/** League spread for one pitch: 101 points (percentile 0 to 100) across pitchers with 100 or more of it. */
export type LeagueType = { pitchers: number } & Record<Exclude<MetricKey, never>, number[]>
export type League = { season: number; through: string; types: Record<string, LeagueType> }
