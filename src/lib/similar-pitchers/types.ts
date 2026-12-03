// src/lib/similar-pitchers/types.ts: the shapes the Similar pitchers tab and its PNG card share. Plain data (no functions) so a server page can hand it to client components.

export type PitchCard = { n: number; usage: number | null; velo: number | null; ivb: number | null; hb: number | null; spin: number | null; pz: number | null; px: number | null; zone: number | null; whiff: number | null; nSwings: number; chase: number | null; nOoz: number; arm: number | null; relz: number | null; relx: number | null; ext: number | null }
/** a pitcher whose SAME pitch type is near his (inside the speed, ride and run window), with that pitch's numbers */
export type PitchComp = { id: number; name: string | null; team: string | null; score: number; d: number; card: PitchCard }
/** the 12 components a pitch is matched on, in the order of the 2 x 6 grid (the names are PitchCard fields; relx: negative = third-base side of the rubber, positive = first-base side; px likewise at the plate) */
export const GRID_KEYS = ['velo', 'ivb', 'hb', 'spin', 'zone', 'usage', 'arm', 'relz', 'relx', 'ext', 'pz', 'px'] as const
export type GridKey = (typeof GRID_KEYS)[number]
/** a pitcher whose same pitch is inside tolerance on every component at slider setting `pass` and wider; `score` is a 0-100 ranking aid, not a percentage of anything real */
export type GridComp = { id: number; name: string | null; team: string | null; score: number; d: number; pass: number; card: PitchCard }
/** where a value sits among all same-hand pitchers: percentile (0-100), the 2nd and 98th percentile (the drawn range), the median and how many pitchers it is out of */
export type Dist = { pct: number; lo: number; hi: number; med: number; n: number }
export type DeliveryKey = 'arm' | 'relz' | 'relx' | 'ext'
export type PitchGrid = {
  /** same-hand pitchers with 150+ of this pitch type: the pool every count is out of */
  pool: number
  /** the components he has a value for; a minor-league feed lacks some, and those are shown as not tracked, never filled in */
  avail: GridKey[]
  /** the components that decide the match (avail without usage: the share thrown is shown but belongs to the arsenal mix); absent on rows built before 2026-11-20 */
  match?: GridKey[]
  mults: number[]
  tol: Record<GridKey, number>
  /** per slider setting (the multiplier as a string, '1', '1.5' ...): how many pitchers are inside on each component alone */
  counts: Record<string, Partial<Record<GridKey, number>>>
  /** per slider setting: how many are inside on all of the match components at once */
  all: Record<string, number>
  /** his percentile and the league range for each component (absent for one with too few pitchers) */
  dist: Partial<Record<GridKey, Dist>>
  /** nearest first. A free reader gets one; `hidden` is how many more a Pro reader sees at each setting is all[m] minus one */
  comps: GridComp[]
}
export type TargetPitch = PitchCard & { type: string; grid: PitchGrid | null }
/** a minor-league pitcher has arm angle only: the other measures are null (never filled in) */
export type Delivery = { arm: number | null; relx: number | null; relz: number | null; ext: number | null }
/** one of the target's main pitches against the comp's same pitch type; `theirs` is null when the comp does not throw it */
export type CompLine = { type: string; usage: number; theirUsage: number | null; d: number | null; theirs: PitchCard | null; mine: PitchCard }
export type Comp = {
  rank: number; id: number; name: string | null; team: string | null; hand: string | null
  /** 0-100 ranking aid worked out from the distance; not a percentage of anything real */
  score: number; dist: number; nPitches: number
  /** share of the target's main-pitch usage the comp's pitch types match */
  coverage: number
  /** distance in each group, in scale units: smaller is nearer */
  groups: { delivery: number; shape: number; location: number; mix: number }
  delivery: Delivery; lines: CompLine[]; mix: Record<string, number>
}
export type CompsData = {
  /** 'mlb', or a minor-league level ('aaa', 'fsl'): then the comps are MLB pitchers, found on the measures that level tracks */
  level: string; levels: string[]; partial: boolean
  season: number; seasons: number[]
  target: { id: number; name: string | null; team: string | null; hand: string | null; nPitches: number; delivery: Delivery; deliveryDist: Partial<Record<DeliveryKey, Dist>>; pitches: TargetPitch[]; mix: Record<string, number> }
  comps: Comp[]
  /** comps withheld from a free reader (the rest of his ten) */
  hidden: number
}
