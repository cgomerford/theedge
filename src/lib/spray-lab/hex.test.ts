import { describe, expect, it } from 'vitest'
import { PARKS, angleOf, distOf, hexCorners, loess, percentile, shrinkRates, toFeet, wallAt } from './hex'

describe('field geometry', () => {
  it('home plate is the origin and a ball up the middle is angle 0', () => {
    const p = toFeet(125.42, 198.27)
    expect(p.x).toBeCloseTo(0, 6); expect(p.y).toBeCloseTo(0, 6)
    const c = toFeet(125.42, 198.27 - 150)   // 150 units toward centre field = 375 ft
    expect(distOf(c.x, c.y)).toBeCloseTo(375, 6); expect(angleOf(c.x, c.y)).toBeCloseTo(0, 6)
  })
  it('left of centre is a negative angle (left field)', () => { const p = toFeet(60, 100); expect(angleOf(p.x, p.y)).toBeLessThan(0) })
  it('a hexagon has six corners at the circumradius less the inset', () => {
    const c = hexCorners(10, 20, 0)
    expect(c).toHaveLength(6)
    for (const [x, y] of c) expect(Math.hypot(x - 10, y - 20)).toBeCloseTo(12, 6)
  })
})

describe('walls', () => {
  const avg = PARKS[0]
  it('is the pole distance at the line and the centre distance up the middle', () => {
    expect(wallAt(avg, -45)).toBeCloseTo(325, 6); expect(wallAt(avg, 45)).toBeCloseTo(325, 6); expect(wallAt(avg, 0)).toBeCloseTo(405, 6)
  })
  it('uses each side\'s own pole', () => { const hou = PARKS.find(p => p.key === 'HOU')!; expect(wallAt(hou, -45)).toBe(315); expect(wallAt(hou, 45)).toBe(325) })
})

describe('shrinkage', () => {
  it('pulls small samples toward the mean more than large ones, and keeps the order', () => {
    const items = Array.from({ length: 60 }, (_, i) => ({ n: 200 + (i % 5) * 80, p: 0.1 + (i % 12) * 0.012 }))
    items.push({ n: 40, p: 0.4 })
    const r = shrinkRates(items)
    expect(r.k).toBeGreaterThanOrEqual(40); expect(r.k).toBeLessThanOrEqual(400)
    const last = r.eb[r.eb.length - 1]
    expect(last).toBeLessThan(0.4); expect(last).toBeGreaterThan(r.mean)
  })
  it('with too few hitters returns the rates untouched', () => { const r = shrinkRates([{ n: 100, p: 0.2 }]); expect(r.eb).toEqual([0.2]) })
})

describe('smoothing and percentiles', () => {
  it('percentile is nearest-rank', () => { expect(percentile([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 0.9)).toBe(9); expect(percentile([], 0.5)).toBeNull() })
  it('loess recovers a straight line', () => {
    const pts = Array.from({ length: 60 }, (_, i) => ({ x: i, y: 2 * i + 1 }))
    const s = loess(pts)!
    for (const q of s) expect(q.y).toBeCloseTo(2 * q.x + 1, 4)
  })
  it('loess needs enough points', () => { expect(loess([{ x: 1, y: 1 }])).toBeNull() })
})
