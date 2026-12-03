import { describe, expect, it } from 'vitest'
import { clearsLine, hexCentre, lineAt, lineBin, shrink, stability, toFeet } from './math'

describe('shrink', () => {
  it('returns the prior with no balls and the observed rate with many', () => {
    expect(shrink(0.3, 0, 0.175)).toBeCloseTo(0.175, 10)
    expect(shrink(0.3, 1_000_000, 0.175)).toBeCloseTo(0.3, 4)
  })
  it('weights n against M = 160', () => {
    expect(shrink(0.25, 160, 0.15)).toBeCloseTo(0.2, 10)
    expect(shrink(0.25, 80, 0.15, 160)).toBeCloseTo((80 * 0.25 + 160 * 0.15) / 240, 10)
  })
  it('falls back to the prior on nonsense', () => {
    expect(shrink(0.3, 0, 0.2, 0)).toBe(0.2)
  })
})

describe('stability', () => {
  it('flags thin, settling and stable', () => {
    expect([stability(40), stability(80), stability(159), stability(160)]).toEqual(['thin', 'settling', 'settling', 'stable'])
  })
})

describe('park line geometry', () => {
  const line = [330, 350, 380, 400, 410, 400, 380, 350, 330]
  it('bins and interpolates', () => {
    expect(lineBin(-45)).toBe(0)
    expect(lineBin(0)).toBe(4)
    expect(lineBin(44)).toBe(8)
    expect(lineAt(line, 0)).toBe(410)
    expect(lineAt(line, 5)).toBeCloseTo(405, 10)
  })
  it('is null where a neighbour is unknown, never filled in', () => {
    expect(lineAt([null, 350, 380, 400, 410, 400, 380, 350, 330], -37)).toBeNull()
  })
  it('says whether a ball clears', () => {
    expect(clearsLine(line, 0, 415)).toBe(true)
    expect(clearsLine(line, 0, 400)).toBe(false)
    expect(clearsLine([null, null, null, null, null, null, null, null, null], 0, 400)).toBeNull()
  })
})

describe('field coordinates', () => {
  it('puts home plate at the origin and a ball up the middle straight ahead', () => {
    const p = toFeet(125.42, 198.27)
    expect(p.dist).toBeCloseTo(0, 6)
    const c = toFeet(125.42, 198.27 - 160)   // 400 ft out
    expect(c.dist).toBeCloseTo(400, 6)
    expect(c.angle).toBeCloseTo(0, 6)
  })
  it('right field is positive', () => {
    expect(toFeet(160, 150).angle).toBeGreaterThan(0)
  })
  it('hexagon centres follow the axial formula', () => {
    expect(hexCentre(0, 0)).toEqual({ x: 0, y: 0 })
    const h = hexCentre(1, 0)
    expect(h.x).toBeCloseTo(14 * Math.sqrt(3), 10)
    expect(hexCentre(0, 2).y).toBe(42)
  })
})

import { polarHexCorners } from './math'
describe('polar hexbin', () => {
  it('bends a cell at 0 degrees straight up the middle, 6 corners, farther out as r grows', () => {
    const c = polarHexCorners(0, 10)
    expect(c).toHaveLength(6)
    const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length
    expect(mean(c.map(p => p.x))).toBeCloseTo(0 + mean(c.map(p => p.x)), 6)
    expect(mean(c.map(p => p.y))).toBeGreaterThan(300)
    expect(mean(polarHexCorners(0, 5).map(p => p.y))).toBeLessThan(mean(c.map(p => p.y)))
  })
  it('puts positive q to the right-field side', () => {
    expect(polarHexCorners(2, 8).reduce((a, p) => a + p.x, 0)).toBeGreaterThan(polarHexCorners(-2, 8).reduce((a, p) => a + p.x, 0))
  })
})

import { linFit, pearson } from './math'
describe('correlation', () => {
  it('is 1 for a perfect line, -1 for a falling one, null with no spread or too few points', () => {
    expect(pearson([1, 2, 3, 4], [2, 4, 6, 8])).toBeCloseTo(1, 10)
    expect(pearson([1, 2, 3, 4], [8, 6, 4, 2])).toBeCloseTo(-1, 10)
    expect(pearson([1, 1, 1], [1, 2, 3])).toBeNull()
    expect(pearson([1, 2], [1, 2])).toBeNull()
  })
  it('fits the slope and intercept', () => {
    const f = linFit([0, 1, 2, 3], [1, 3, 5, 7])!
    expect(f.a).toBeCloseTo(1, 10); expect(f.b).toBeCloseTo(2, 10)
    expect(linFit([2, 2, 2], [1, 2, 3])).toBeNull()
  })
})

import { corrWord, noiseBand, spread } from './math'
describe('explaining r', () => {
  it('names the size and gives the chance band', () => {
    expect([corrWord(0.05), corrWord(-0.15), corrWord(0.4), corrWord(-0.8)]).toEqual(['almost none', 'weak', 'moderate', 'strong'])
    expect(noiseBand(339)).toBeCloseTo(0.1064, 3)
    expect(noiseBand(0)).toBe(1)
  })
})
describe('spread', () => {
  const box = { x0: 0, y0: 0, x1: 500, y1: 300 }
  it('separates markers that sit on top of each other and keeps them in the box', () => {
    const out = spread([{ x: 100, y: 100 }, { x: 104, y: 100 }, { x: 102, y: 103 }], 46, box)
    for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) expect(Math.hypot(out[i].x - out[j].x, out[i].y - out[j].y)).toBeGreaterThan(40)
    const edge = spread([{ x: 2, y: 2 }, { x: 4, y: 2 }], 46, box)
    expect(edge.every(p => p.x >= 0 && p.y >= 0)).toBe(true)
  })
  it('leaves well-separated markers alone', () => {
    expect(spread([{ x: 10, y: 10 }, { x: 300, y: 200 }], 46, box)).toEqual([{ x: 10, y: 10 }, { x: 300, y: 200 }])
  })
})
