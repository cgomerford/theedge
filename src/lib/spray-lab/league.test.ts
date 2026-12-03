import { describe, expect, it } from 'vitest'
import { olsFit, pearson, repeatability, zoneOf, zoneShares, zoneStats } from './league'
import type { SprayRow } from './data'
import type { HexRow } from './hex'

const row = (id: number, season: number, pull: number, woba: number, xwoba: number, bbe = 300): SprayRow => ({ season, batterId: id, name: `H${id}`, team: 'XXX', bbe, flag: 'ok', woba, xwoba, sxwoba: null, gap: null, pullFlyLineRate: pull, nPullFlyLine: 50, ev90: 103, powerGroup: 2 })

describe('olsFit and pearson', () => {
  it('recovers an exact line', () => { const f = olsFit(Array.from({ length: 10 }, (_, i) => ({ x: i, y: 3 * i + 2 })))!; expect(f.slope).toBeCloseTo(3, 9); expect(f.r).toBeCloseTo(1, 9) })
  it('needs enough points and some spread', () => { expect(olsFit([{ x: 1, y: 1 }])).toBeNull(); expect(olsFit(Array.from({ length: 6 }, () => ({ x: 2, y: 1 })))).toBeNull(); expect(pearson([1, 2], [1, 2])).toBeNull() })
})

describe('repeatability', () => {
  it('is high for a rate that repeats and near zero for noise', () => {
    const rows: SprayRow[] = []
    for (let i = 0; i < 80; i++) {
      const base = 0.1 + (i % 20) * 0.01
      rows.push(row(i, 2024, base, 0.4 + ((i * 7919) % 13) * 0.004, 0.4))
      rows.push(row(i, 2025, base + ((i * 31) % 3) * 0.001, 0.4 + ((i * 104729) % 17) * 0.004, 0.4))
    }
    const r = repeatability(rows, 2025)!
    expect(r.n).toBe(80); expect(r.pullR).toBeGreaterThan(0.95); expect(Math.abs(r.residR)).toBeLessThan(0.4)
  })
  it('needs 30 hitters in both seasons', () => { expect(repeatability([row(1, 2024, 0.2, 0.4, 0.4), row(1, 2025, 0.2, 0.4, 0.4)], 2025)).toBeNull() })
})

describe('zones', () => {
  it('cuts the 90-degree field into five 18-degree slices toward the pull side', () => {
    expect([45, 27, 26.9, 9, 8.9, 0, -8.9, -9, -26.9, -27, -45].map(zoneOf)).toEqual([0, 0, 1, 1, 2, 2, 2, 3, 3, 4, 4])
  })
  it('mirrors right-handed rows so pull is the hitter\'s own side and skips the all-hitters rows', () => {
    // a hexagon 370 ft out at -30 degrees (left-field line side): pull line for a righty, oppo line for a lefty
    const cx = 370 * Math.sin((-30 * Math.PI) / 180), cy = 370 * Math.cos((-30 * Math.PI) / 180)
    const mk = (s: 'A' | 'R' | 'L', n: number): HexRow => ({ f: 'wall', s, cx, cy, n, nx: n, sw: n * 1.2, sx: n * 0.8, hr: 0 })
    const z = zoneStats([mk('A', 100), mk('R', 40), mk('L', 40)], 'wall', 340, 400, 30)
    expect(z[0].n).toBe(40); expect(z[4].n).toBe(40); expect(z[0].happened).toBeCloseTo(1.2, 9); expect(z[0].statcast).toBeCloseTo(0.8, 9)
  })
  it('reports null under the minimum', () => { const z = zoneStats([{ f: 'wall', s: 'R', cx: 0, cy: 370, n: 5, nx: 5, sw: 5, sx: 4, hr: 0 }], 'wall'); expect(z[2].happened).toBeNull() })
  it('zone shares add to one', () => { const s = zoneShares([40, 30, 10, 0, -10, -30])!; expect(s.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 9) })
})
