// src/lib/similar-pitchers/grid.ts
//
// The 12 components a pitch is matched on, how each is written, and the arithmetic the tolerance slider needs. Pure functions (no React, no server code) so the tab, the PNG cards and the tests share them.
// A comp is INSIDE a component when his value is within `tol x multiplier` of the target's; the slider multiplies every tolerance together. The counts per setting are precomputed by scripts/build_pitcher_comps.py.
// Release side and plate side are signed from the catcher's view: negative is the third-base side, positive the first-base side.

import { GRID_KEYS, type GridComp, type GridKey, type PitchCard, type PitchGrid } from './types'

type Meta = { label: string; row: 1 | 2; fmt: (v: number) => string; tol: (t: number) => string }
const sgn = (v: number, d = 1) => `${v < 0 ? '−' : ''}${Math.abs(v).toFixed(d)}`
const side = (v: number) => `${Math.abs(v).toFixed(1)} ft ${v < 0 ? '3B side' : '1B side'}`
const pct = (v: number) => `${Math.round(v * 100)}%`

/** row 1 is the pitch itself, row 2 is how it is delivered and where it goes */
export const COMPONENTS: Record<GridKey, Meta> = {
  velo: { label: 'Speed', row: 1, fmt: v => `${v.toFixed(1)} mph`, tol: t => `± ${t.toFixed(1)} mph` },
  ivb: { label: 'Ride', row: 1, fmt: v => `${sgn(v)} in`, tol: t => `± ${t.toFixed(1)} in` },
  hb: { label: 'Run', row: 1, fmt: v => `${sgn(v)} in`, tol: t => `± ${t.toFixed(1)} in` },
  spin: { label: 'Spin', row: 1, fmt: v => `${Math.round(v)} rpm`, tol: t => `± ${Math.round(t)} rpm` },
  zone: { label: 'In the zone', row: 1, fmt: pct, tol: t => `± ${Math.round(t * 100)} pts` },
  usage: { label: 'Share thrown', row: 1, fmt: pct, tol: t => `± ${Math.round(t * 100)} pts` },
  arm: { label: 'Arm angle', row: 2, fmt: v => `${Math.round(v)}°`, tol: t => `± ${t.toFixed(0)}°` },
  relz: { label: 'Release height', row: 2, fmt: v => `${v.toFixed(1)} ft`, tol: t => `± ${t.toFixed(2)} ft` },
  relx: { label: 'Release side', row: 2, fmt: side, tol: t => `± ${t.toFixed(2)} ft` },
  ext: { label: 'Extension', row: 2, fmt: v => `${v.toFixed(1)} ft`, tol: t => `± ${t.toFixed(2)} ft` },
  pz: { label: 'Plate height', row: 2, fmt: v => `${v.toFixed(1)} ft`, tol: t => `± ${t.toFixed(2)} ft` },
  px: { label: 'Plate side', row: 2, fmt: side, tol: t => `± ${t.toFixed(2)} ft` },
}

/** the target's value for a component, or null when he has none (a minor-league feed lacks some) */
export function valueOf(card: PitchCard, k: GridKey): number | null {
  return card[k]
}

/** is `comp` inside tolerance on component `k` at slider setting `mult`? null when either side has no value */
export function inside(target: PitchCard, comp: PitchCard, k: GridKey, tol: Record<GridKey, number>, mult: number): boolean | null {
  const a = valueOf(target, k), b = valueOf(comp, k)
  if (a == null || b == null) return null
  return Math.abs(a - b) <= tol[k] * mult + 1e-9
}

/** how many of the components he has a value for the comp is inside on, and how many that is out of */
export function insideCount(target: PitchCard, comp: PitchCard, grid: PitchGrid, mult: number): { n: number; of: number } {
  const keys = matchKeys(grid)
  let n = 0
  for (const k of keys) if (inside(target, comp, k, grid.tol, mult)) n++
  return { n, of: keys.length }
}

/** the components that decide a match: the share thrown is shown but does not count (it belongs to the arsenal mix) */
export const matchKeys = (grid: PitchGrid): GridKey[] => grid.match ?? grid.avail.filter(k => k !== 'usage')

/** the slider setting the page opens on: the tightest at which three or more pitchers are inside on every component, else the tightest with one, else the widest */
export function defaultMult(grid: PitchGrid): number {
  for (const m of grid.mults) if ((grid.all[String(m)] ?? 0) >= 3) return m
  for (const m of grid.mults) if ((grid.all[String(m)] ?? 0) >= 1) return m
  return grid.mults[grid.mults.length - 1] ?? 1
}

/** the comps a reader sees at a setting: those inside on every component at it (a free reader holds only his single nearest, so it is shown with the setting it needs instead) */
export function visibleComps(grid: PitchGrid, mult: number, limit: number): GridComp[] {
  return grid.comps.filter(c => c.pass <= mult + 1e-9).slice(0, limit)
}

export const mkey = (m: number): string => String(m)
export const COMPONENT_ORDER: GridKey[] = [...GRID_KEYS]

/** short value text for the card's bars (the long form is for the page's cells) */
export const SHORT: Record<GridKey, (v: number) => string> = {
  velo: v => v.toFixed(1), ivb: v => sgn(v), hb: v => sgn(v), spin: v => String(Math.round(v)), zone: pct, usage: pct,
  arm: v => `${Math.round(v)}°`, relz: v => v.toFixed(1), relx: v => `${Math.abs(v).toFixed(1)} ${v < 0 ? '3B' : '1B'}`, ext: v => v.toFixed(1), pz: v => v.toFixed(1), px: v => `${Math.abs(v).toFixed(1)} ${v < 0 ? '3B' : '1B'}`,
}
/** the two ends of each bar, so the direction is read without a legend */
export const ENDS: Record<GridKey, [string, string]> = {
  velo: ['slower', 'faster'], ivb: ['less ride', 'more ride'], hb: ['glove side', 'arm side'], spin: ['less spin', 'more spin'], zone: ['fewer strikes', 'more strikes'], usage: ['rarely', 'often'],
  arm: ['lower slot', 'higher slot'], relz: ['lower', 'higher'], relx: ['3B side', '1B side'], ext: ['shorter', 'longer'], pz: ['lower', 'higher'], px: ['3B side', '1B side'],
}
/** short row labels for the card's bars */
export const ROW_LABEL: Record<GridKey, string> = { velo: 'Speed', ivb: 'Ride', hb: 'Run', spin: 'Spin', zone: 'In zone', usage: 'Usage', arm: 'Arm angle', relz: 'Release ht', relx: 'Release side', ext: 'Extension', pz: 'Plate ht', px: 'Plate side' }
export const UNIT: Partial<Record<GridKey, string>> = { velo: 'mph', ivb: 'in', hb: 'in', spin: 'rpm', relz: 'ft', ext: 'ft', pz: 'ft' }

const PHRASE: Partial<Record<GridKey, [string, string, string]>> = {   // [hi word, lo word, unit sentence]
  velo: ['faster than', 'slower than', 'mph'], ivb: ['more ride than', 'less ride than', 'in ride'], hb: ['more arm-side run than', 'less arm-side run than', 'in run'], spin: ['more spin than', 'less spin than', 'rpm'],
}
/** two plain-English facts about a pitch, the two most unusual of speed, ride, run and spin: "94.3 mph, faster than 91% of left-handers" */
export function blurb(pitch: Pick<PitchCard, 'velo' | 'ivb' | 'hb' | 'spin'>, dist: PitchGrid['dist'], hand: string | null): string[] {
  const who = hand === 'L' ? 'lefties' : 'righties'
  const items = (['velo', 'ivb', 'hb', 'spin'] as GridKey[]).filter(k => dist[k] && pitch[k as 'velo'] != null).map(k => ({ k, d: dist[k]!, dev: Math.abs(dist[k]!.pct - 50) }))
  items.sort((a, b) => b.dev - a.dev)
  return items.slice(0, 2).map(({ k, d }) => {
    const ph = PHRASE[k]!, hi = d.pct >= 50, share = Math.round(hi ? d.pct : 100 - d.pct)
    const v = pitch[k as 'velo'] as number
    return `${k === 'velo' ? v.toFixed(1) : k === 'spin' ? Math.round(v) : sgn(v)} ${ph[2]}, ${hi ? ph[0] : ph[1]} ${share}% of ${who}`
  })
}
