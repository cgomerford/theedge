// src/lib/spray-lab/league.ts
//
// Pure maths for the Spray Lab's league view: how strongly pulled-air rate lines up with results above or below Statcast's number, whether either repeats from one season to the next, and the five field zones.
// Everything DESCRIBES hitters and balls already played; nothing looks forward. No I/O, so the page and the tests share it.

import { angleOf, distOf, type HexFilter, type HexRow } from './hex'
import type { SprayRow } from './data'

export function pearson(a: number[], b: number[]): number | null {
  const n = a.length
  if (n < 5 || b.length !== n) return null
  const ma = a.reduce((s, v) => s + v, 0) / n, mb = b.reduce((s, v) => s + v, 0) / n
  let sab = 0, saa = 0, sbb = 0
  for (let i = 0; i < n; i++) { sab += (a[i] - ma) * (b[i] - mb); saa += (a[i] - ma) ** 2; sbb += (b[i] - mb) ** 2 }
  return saa > 0 && sbb > 0 ? sab / Math.sqrt(saa * sbb) : null
}

/** least-squares line of y on x: slope (y per 1 of x), r and n; null under 5 points or with no spread in x */
export function olsFit(pts: { x: number; y: number }[]): { slope: number; r: number; n: number } | null {
  const n = pts.length
  if (n < 5) return null
  const mx = pts.reduce((s, p) => s + p.x, 0) / n, my = pts.reduce((s, p) => s + p.y, 0) / n
  let sxy = 0, sxx = 0
  for (const p of pts) { sxy += (p.x - mx) * (p.y - my); sxx += (p.x - mx) ** 2 }
  const r = pearson(pts.map(p => p.x), pts.map(p => p.y))
  return sxx > 0 && r != null ? { slope: sxy / sxx, r, n } : null
}

type Pair = { x: number; y: number }
const resid = (r: SprayRow): number | null => (r.woba != null && r.xwoba != null ? r.woba - r.xwoba : null)

/**
 * Do a hitter's pulled fly ball and line drive rate, and his results minus Statcast's number, repeat from the previous season to this one?
 * Hitters with `minBbe`+ balls in play in both seasons. Null when fewer than 30 such hitters.
 */
export function repeatability(rows: SprayRow[], season: number, minBbe = 150): { n: number; pullR: number; residR: number } | null {
  const prev = new Map(rows.filter(r => r.season === season - 1 && r.bbe >= minBbe).map(r => [r.batterId, r]))
  const pairs = rows.filter(r => r.season === season && r.bbe >= minBbe).flatMap(r => {
    const p = prev.get(r.batterId)
    if (!p || r.pullFlyLineRate == null || p.pullFlyLineRate == null) return []
    const a = resid(r), b = resid(p)
    return a == null || b == null ? [] : [{ pull: [p.pullFlyLineRate, r.pullFlyLineRate] as [number, number], res: [b, a] as [number, number] }]
  })
  if (pairs.length < 30) return null
  const pr = pearson(pairs.map(p => p.pull[0]), pairs.map(p => p.pull[1])), rr = pearson(pairs.map(p => p.res[0]), pairs.map(p => p.res[1]))
  return pr == null || rr == null ? null : { n: pairs.length, pullR: pr, residR: rr }
}

export const ZONES = ['Pull line', 'Pull gap', 'Centre', 'Oppo gap', 'Oppo line'] as const
/** zone index 0..4 for an angle toward the PULL side (degrees, positive = pulled): five 18-degree slices of the 90-degree field */
export function zoneOf(pullAngle: number): number {
  if (pullAngle >= 27) return 0
  if (pullAngle >= 9) return 1
  if (pullAngle > -9) return 2
  if (pullAngle > -27) return 3
  return 4
}

export type ZoneStat = { zone: string; n: number; happened: number | null; statcast: number | null }

/**
 * The five zones for balls whose hexagon centre is `dMin` to `dMax` feet out. Right-handed rows are mirrored so "pull" is the hitter's own side for everyone (the all-hitters rows are not used, to avoid counting a ball twice).
 * happened = mean wOBA of the balls; statcast = mean xwOBA of those with one. A zone under `minN` balls reports null, never a figure.
 */
export function zoneStats(hex: HexRow[], filter: HexFilter, dMin = 340, dMax = 400, minN = 30): ZoneStat[] {
  const acc = ZONES.map(() => ({ n: 0, nx: 0, sw: 0, sx: 0 }))
  for (const h of hex) {
    if (h.f !== filter || h.s === 'A') continue
    const d = distOf(h.cx, h.cy)
    if (d < dMin || d > dMax) continue
    const a = angleOf(h.cx, h.cy)
    const z = zoneOf(h.s === 'R' ? -a : a)
    acc[z].n += h.n; acc[z].nx += h.nx; acc[z].sw += h.sw; acc[z].sx += h.sx
  }
  return ZONES.map((zone, i) => ({ zone, n: acc[i].n, happened: acc[i].n >= minN ? acc[i].sw / acc[i].n : null, statcast: acc[i].nx >= minN ? acc[i].sx / acc[i].nx : null }))
}

/** share of the given balls in each zone (pull angle in degrees); null when empty */
export function zoneShares(pullAngles: number[]): number[] | null {
  if (!pullAngles.length) return null
  const c = ZONES.map(() => 0)
  for (const a of pullAngles) c[zoneOf(a)]++
  return c.map(v => v / pullAngles.length)
}

export type { Pair }

/** the league's share of fly balls and line drives in each zone (pull angle), over every hexagon of the right- and left-handed rows; null when there are none */
export function leagueZoneShares(hex: HexRow[], filter: HexFilter = 'air'): number[] | null {
  const c = ZONES.map(() => 0)
  let total = 0
  for (const h of hex) {
    if (h.f !== filter || h.s === 'A') continue
    const a = angleOf(h.cx, h.cy)
    c[zoneOf(h.s === 'R' ? -a : a)] += h.n
    total += h.n
  }
  return total > 0 ? c.map(v => v / total) : null
}
