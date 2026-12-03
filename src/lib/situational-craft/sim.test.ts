// Checks the lookup grid written by pipeline/export.py (src/lib/situational-craft/xsit_sim_grid.json) and the interpolation in sim.ts.
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { PRESETS, outcome, parseGrid, type Grid } from './sim'

const g: Grid = parseGrid(JSON.parse(readFileSync(join(process.cwd(), 'src/lib/situational-craft/xsit_sim_grid.json'), 'utf8')))

describe('simulator grid', () => {
  it('has the documented shape', () => {
    expect(g.states).toEqual(['100_0', '010_0', '001_1', '011_1'])
    expect(g.neutral.length).toBe(4 * g.ev.length * g.la.length * g.spray.length)
    expect(g.raw.length).toBe(4 * g.speeds.length * g.ev.length * g.la.length * g.spray.length)
    expect(g.speeds[0]).toBe(23); expect(g.speeds[g.speeds.length - 1]).toBe(30.5)
  })
  it('with a 27.0 ft/s runner the moving bar equals the locked bar, so the credit is zero', () => {
    for (const st of g.states) for (const p of PRESETS.filter(x => !x.special)) {
      const o = outcome(g, st, 27, p)!
      expect(Math.abs(o.distortion)).toBeLessThan(0.002)
    }
  })
  it('a faster runner never makes a ball in play worth less (the model is monotone in speed)', () => {
    for (const st of g.states) for (const p of PRESETS.filter(x => !x.special)) {
      let prev = -Infinity
      for (let s = 23; s <= 30.5; s += 0.5) { const v = outcome(g, st, s, p)!.raw; expect(v).toBeGreaterThanOrEqual(prev - 1e-9); prev = v }
    }
  })
  it('the neutral bar does not move with the slider', () => {
    const a = outcome(g, '100_0', 24, PRESETS[0])!, b = outcome(g, '100_0', 30, PRESETS[0])!
    expect(a.neutral).toBe(b.neutral)
  })
  it('a strikeout is worth the same whatever the runner does', () => {
    const k = PRESETS.find(x => x.key === 'k')!
    const a = outcome(g, '010_0', 23, k)!, b = outcome(g, '010_0', 30.5, k)!
    expect(a.raw).toBe(b.raw); expect(a.distortion).toBe(0); expect(a.raw).toBeLessThan(0)
  })
  it('interpolates between cells and clamps outside the grid', () => {
    const mid = outcome(g, '100_0', 27, { ev: 92.5, la: 7.5, spray: 20 })!.raw
    const lo = outcome(g, '100_0', 27, { ev: 90, la: 5, spray: 15 })!.raw, hi = outcome(g, '100_0', 27, { ev: 95, la: 10, spray: 25 })!.raw
    expect(mid).toBeGreaterThan(Math.min(lo, hi) - 0.3); expect(mid).toBeLessThan(Math.max(lo, hi) + 0.3)
    expect(Number.isFinite(outcome(g, '100_0', 27, { ev: 130, la: 80, spray: 90 })!.raw)).toBe(true)
  })
  it('probabilities are between 0 and 1', () => {
    for (const st of g.states) for (const p of PRESETS) { const o = outcome(g, st, 27, p)!; expect(o.pRaw).toBeGreaterThanOrEqual(0); expect(o.pRaw).toBeLessThanOrEqual(1) }
  })
})
