// src/lib/lab-profile/overview.ts  (server only)
//
// The sums behind the pitcher Overview's lower sections: what he throws in each count, where each pitch goes against each side,
// and where he goes more or less often than the league. Cloud SQL data only.
import 'server-only'
import { countKey, isSwing, isWhiff, type P } from '@/lib/lab-profile/stats'
import LEAGUE_13 from './league-zone13.json'   // written by scripts/build_league_zone13_file.py
import { ZONES13, type Zone13 } from './zone13'
import type { PitcherPitchLog } from '@/lib/pitcher-pitch-log'
type RawPitch = PitcherPitchLog['pitches'][number]

export type Side = 'L' | 'R'
/** The plate-appearance moments, named from the pitcher's side. Two strikes holds every two-strike count; the others leave those out. */
export const COUNT_ROWS = [['first', 'First pitch'], ['behind', 'He is ahead'], ['even', 'Even'], ['ahead', 'Hitter ahead'], ['two', 'Two strikes']] as const
export type CountRow = { key: string; label: string; n: number; by: Record<string, number> }
/** A pitch against one side: average spot and 1 SD each way (ft, catcher's view), and outlines holding 80, 65, 50 and 25% of its locations. */
export type Spot = { code: string; n: number; share: number; x: number; z: number; sx: number; sz: number; shape: string[] }
export type SidePlan = { side: Side; n: number; counts: CountRow[]; spots: Spot[]; swings: Record<string, { sw: number; miss: number }> }
/** Per pitch and zone: his share and count, the league's share and count. `of` is the league's total for that pitch. */
export type LeagueGap = { code: string; n: number; of: number; gap: Record<Zone13, { mine: number; league: number; n: number; lg: number }> }

const SPOT_MIN = 30
/** Feet to the drawing's units; OverviewSections draws its zone with the same two. */
const px = (x: number) => Math.round(200 + x * 120), py = (z: number) => Math.round(440 - z * 110)
const STEP = 0.1, X0 = -2.6, Z0 = -0.8, NX = 52, NZ = 66

/** Kernel density of his locations (Scott's bandwidth), cut at the level that keeps each share of the pitches. */
function heat(pts: number[][], sx: number, sz: number): string[] {
  const k = pts.length ** (-1 / 6), hx = sx * k || STEP, hz = sz * k || STEP
  const f = (x: number, z: number) => pts.reduce((t, p) => t + Math.exp(-0.5 * (((x - p[0]) / hx) ** 2 + ((z - p[1]) / hz) ** 2)), 0)
  // The border is left at zero so every outline closes.
  const g = Array.from({ length: NZ + 1 }, (_, j) => Array.from({ length: NX + 1 }, (_, i) => (i && j && i < NX && j < NZ ? f(X0 + i * STEP, Z0 + j * STEP) : 0)))
  const at = pts.map(p => f(p[0], p[1])).sort((a, b) => b - a)
  return [0.8, 0.65, 0.5, 0.25].map(q => contour(g, at[Math.floor(q * (at.length - 1))]))
}

/** Marching squares: the closed outlines where the grid crosses one level. */
function contour(g: number[][], t: number): string {
  const point = new Map<string, string>(), next = new Map<string, string[]>()
  const cross = (i0: number, j0: number, i1: number, j1: number) => {
    const key = `${i0},${j0},${i1},${j1}`
    if (!point.has(key)) { const u = (t - g[j0][i0]) / (g[j1][i1] - g[j0][i0]); point.set(key, `${px(X0 + (i0 + (i1 - i0) * u) * STEP)} ${py(Z0 + (j0 + (j1 - j0) * u) * STEP)}`) }
    return key
  }
  const join = (a: string, b: string) => { (next.get(a) ?? next.set(a, []).get(a)!).push(b); (next.get(b) ?? next.set(b, []).get(b)!).push(a) }
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const a = g[j][i] >= t, b = g[j][i + 1] >= t, c = g[j + 1][i + 1] >= t, d = g[j + 1][i] >= t
    const e: string[] = []
    if (a !== b) e.push(cross(i, j, i + 1, j))
    if (b !== c) e.push(cross(i + 1, j, i + 1, j + 1))
    if (c !== d) e.push(cross(i, j + 1, i + 1, j + 1))
    if (d !== a) e.push(cross(i, j, i, j + 1))
    if (e.length === 2) join(e[0], e[1])
    else if (e.length === 4) { join(e[0], a ? e[1] : e[3]); join(e[2], a ? e[3] : e[1]) }
  }
  let out = ''
  const seen = new Set<string>()
  for (const start of next.keys()) {
    if (seen.has(start)) continue
    let k: string | undefined = start, sep = 'M'
    while (k) { seen.add(k); out += sep + point.get(k); sep = 'L'; k = next.get(k)!.find(n => !seen.has(n)) }
    out += 'Z'
  }
  return out
}

/** `stand` is the OPPONENT's side: the hitter's for a pitcher, the pitcher's hand for a hitter (hitter-overview.ts maps it). */
export type Located = Pick<RawPitch, 'pitchType' | 'plateX' | 'plateZ' | 'stand'>
export function sidePlans(pitches: P[], raw: Located[], codes: string[]): SidePlan[] {
  return (['L', 'R'] as const).map(side => {
    const mine = pitches.filter(p => (p.side ?? p.stand) === side && codes.includes(p.pt))
    const counts = COUNT_ROWS.map(([key, label]) => {
      const xs = mine.filter(p => countKey(p) === key), by: Record<string, number> = {}
      for (const p of xs) by[p.pt] = (by[p.pt] ?? 0) + 1
      return { key, label, n: xs.length, by }
    })
    const located = raw.filter(p => p.stand === side && Number.isFinite(p.plateX) && Number.isFinite(p.plateZ))
    const spots = codes.flatMap((code): Spot[] => {
      const xs = located.filter(p => p.pitchType === code), n = xs.length
      if (n < SPOT_MIN) return []
      const x = xs.reduce((s, p) => s + p.plateX, 0) / n, z = xs.reduce((s, p) => s + p.plateZ, 0) / n
      const sd = (f: (p: Located) => number) => Math.sqrt(xs.reduce((s, p) => s + f(p) ** 2, 0) / (n - 1))
      const sx = sd(p => p.plateX - x), sz = sd(p => p.plateZ - z)
      return [{ code, n, share: n / located.length, x, z, sx, sz, shape: heat(xs.map(p => [p.plateX, p.plateZ]), sx, sz) }]
    })
    const swings: SidePlan['swings'] = {}
    for (const p of mine) {
      if (!isSwing(p.desc)) continue
      const a = (swings[p.pt] ??= { sw: 0, miss: 0 })
      a.sw++
      if (isWhiff(p.desc)) a.miss++
    }
    return { side, n: located.length, counts, spots, swings }
  })
}

/** Share of each pitch in each of Savant's 13 zones, beside every pitcher of his hand. Null when the season has no league file. */
export function leagueGaps(raw: RawPitch[], codes: string[], season: number, throws: Side): LeagueGap[] | null {
  const lg = (LEAGUE_13 as Record<string, Record<string, Record<string, Record<string, number>>>>)[String(season)]?.[throws]
  if (!lg) return null
  return codes.flatMap((code): LeagueGap[] => {
    const theirs = lg[code], mine = raw.filter(p => p.pitchType === code && p.zone != null && ZONES13.includes(String(p.zone) as Zone13))
    const of = theirs ? ZONES13.reduce((s, z) => s + (theirs[z] ?? 0), 0) : 0
    if (!of || !mine.length) return []
    const gap = Object.fromEntries(ZONES13.map(z => {
      const n = mine.filter(p => String(p.zone) === z).length, l = theirs[z] ?? 0
      return [z, { mine: n / mine.length, league: l / of, n, lg: l }]
    })) as LeagueGap['gap']
    return [{ code, n: mine.length, of, gap }]
  })
}
