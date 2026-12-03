import { describe, expect, it } from 'vitest'
import { fitR2, pairs, pearson, positionR2, quartiles } from './stats'
import { METRICS, toDot, type Dot, type LabRow, type MetricKey } from './model'

const row = (o: Partial<LabRow>): LabRow => ({ season: 2026, batter_id: 1, name: 'A', team: 'X', pa: 600, k: 150, bb: 60, hr: 25, gb: 100, ld: 80, fb: 100, pu: 20, n_bbe: 300, barrel: 30, air: 200, pull_air: 50, gb_bbe: 100, woba_num: 200, woba_den: 600, ev_sum: 26400, ev_n: 300, hh_n: 120, ...o })
const dot = (shares: [number, number, number], v: Partial<Record<MetricKey, number>>): Dot => ({ id: 1, name: 'A', team: null, season: 2026, pa: 500, bbe: 300, shares, v: { ...Object.fromEntries(METRICS.map(m => [m.key, 0])), ...v } as Dot['v'] })

describe('model', () => {
  it('works out each measure from counts and leaves an empty sample as null', () => {
    const d = toDot(row({}))!
    expect(d.v.tto).toBeCloseTo(235 / 600)
    expect(d.v.woba).toBeCloseTo(200 / 600)
    expect(d.v.ev).toBeCloseTo(88)
    expect(d.v.hh).toBeCloseTo(0.4)
    expect(d.shares[0] + d.shares[1] + d.shares[2]).toBeCloseTo(1)
    expect(toDot(row({ woba_den: 0, n_bbe: 0, ev_n: 0 }))!.v.woba).toBeNull()
    expect(toDot(row({ k: 0, bb: 0, hr: 0 }))).toBeNull()
  })
})

describe('stats', () => {
  it('pearson is 1 on a rising line, -1 on a falling one, null when there is no variation', () => {
    expect(pearson([1, 2, 3, 4], [2, 4, 6, 8])).toBeCloseTo(1)
    expect(pearson([1, 2, 3, 4], [8, 6, 4, 2])).toBeCloseTo(-1)
    expect(pearson([1, 1, 1], [1, 2, 3])).toBeNull()
  })
  it('fitR2 is 1 for an exact line and near 0 for noise; null when there are too few rows', () => {
    const x = Array.from({ length: 30 }, (_, i) => [i])
    expect(fitR2(x, x.map(r => 3 * r[0] + 1))).toBeCloseTo(1)
    expect(fitR2(x, x.map((_, i) => (i * 7919) % 13))).toBeLessThan(0.2)
    expect(fitR2([[1], [2]], [1, 2])).toBeNull()
  })
  it('positionR2 is high when a measure follows the walk and home run shares', () => {
    const ds = Array.from({ length: 60 }, (_, i) => { const b = 0.1 + (i % 6) * 0.05, h = 0.02 + Math.floor(i / 6) * 0.015; return dot([1 - b - h, b, h], { woba: 0.25 + b * 0.4 + h * 1.5 }) })
    expect(positionR2(ds, 'woba')).toBeGreaterThan(0.99)
  })
  it('quartiles are equal-sized and ordered by the measure', () => {
    const ds = Array.from({ length: 40 }, (_, i) => dot([0.6, 0.3, 0.1], { tto: i / 40, woba: 0.3 + i / 400 }))
    const q = quartiles(ds, 'tto', 'woba')
    expect(q).toHaveLength(4)
    expect(q.map(g => g.n)).toEqual([10, 10, 10, 10])
    expect(q[0].avg).toBeLessThan(q[3].avg)
  })
  it('pairs matches hitters by id across seasons', () => {
    const a = [{ ...dot([1, 0, 0], {}), id: 1 }, { ...dot([1, 0, 0], {}), id: 2 }], b = [{ ...dot([1, 0, 0], {}), id: 2 }, { ...dot([1, 0, 0], {}), id: 3 }]
    expect(pairs(a, b).map(p => p[0].id)).toEqual([2])
  })
})

import { predictFor, medianOf } from './stats'
describe('predictFor and medianOf', () => {
  const mk = (id: number, x: number, y: number) => ({ id, name: `h${id}`, team: null, season: 2025, pa: 500, bbe: 300, shares: [0.5, 0.3, 0.2] as [number, number, number], v: { k: x, woba: y } as never })
  const rows = Array.from({ length: 12 }, (_, i) => mk(i, i / 10, 0.2 + (i / 10) * 0.5))
  it('recovers an exact straight line', () => { expect(predictFor(rows, ['k'], 'woba', rows[5])!).toBeCloseTo(0.2 + 0.5 * 0.5, 6) })
  it('median of odd and even lists', () => { expect(medianOf([3, 1, 2])).toBe(2); expect(medianOf([1, 2, 3, 4])).toBe(2.5); expect(medianOf([])).toBeNull() })
})
