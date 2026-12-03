import { describe, expect, it } from 'vitest'
import { distOf } from './league-dist'

describe('distOf', () => {
  const vals = Array.from({ length: 100 }, (_, i) => i + 1)
  it('places a value among the league', () => {
    const d = distOf(vals, 91)!
    expect(d.pct).toBe(91); expect(d.med).toBeGreaterThan(49); expect(d.med).toBeLessThan(52); expect(d.lo).toBeLessThan(5); expect(d.hi).toBeGreaterThan(96); expect(d.n).toBe(100)
  })
  it('ignores missing values and refuses a thin league', () => {
    expect(distOf([...vals, null, undefined], 50)!.n).toBe(100)
    expect(distOf([1, 2, 3], 2)).toBeNull()
    expect(distOf(vals, null)).toBeNull()
  })
})
