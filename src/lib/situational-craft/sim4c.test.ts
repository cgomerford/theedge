// Checks the two v2 lookup grids written by pipeline/export_v2.py and the interpolation in sim4c.ts.
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { SIM_PRESETS, breakEven, flyRuns, outcome4c, pScore, type DangerGrid, type SimGrid } from './sim4c'

const read = <T,>(f: string): T => JSON.parse(readFileSync(join(process.cwd(), 'src/lib/situational-craft', f), 'utf8')) as T
const g = read<SimGrid>('xsit_4c_sim_grid.json')
const d = read<DangerGrid>('sacfly_danger_zone_grid.json')
const AVG = { speed: 27, arm: g.arm_baselines.of, oaa: 0, venue: 'neutral' }

describe('four-confounder simulator grid', () => {
  it('has the documented shape', () => {
    const cells = g.ev.length * g.la.length * g.spray.length
    expect(g.neutral.v.length).toBe(g.states.length * cells)
    expect(g.d_speed.v.length).toBe(g.states.length * g.speeds.length * cells)
    expect(g.d_arm.v.length).toBe(g.states.length * g.arms.length * cells)
    expect(g.d_oaa.v.length).toBe(g.states.length * g.oaa.length * cells)
    expect(g.d_venue.v.length).toBe(g.states.length * g.venues.length * cells)
    expect(g.oaa).toEqual([-15, -10, -5, 0, 5, 10, 15, 20])
  })
  it('in an average environment the two bars match (gap under 0.01 runs)', () => {
    for (const st of g.states) for (const p of SIM_PRESETS) {
      if (p.states && !p.states.includes(st)) continue
      const o = outcome4c(g, st, p, AVG)!
      expect(Math.abs(o.raw - o.neutral)).toBeLessThan(0.01)
    }
  })
  it('the ledger lines sum to the gap', () => {
    const o = outcome4c(g, '100_0', SIM_PRESETS[0], { speed: 30, arm: 80, oaa: -10, venue: 'COL' })!
    expect(o.raw - o.neutral).toBeCloseTo(o.speed + o.arm + o.oaa + o.park, 6)
  })
  it('a faster runner never lowers the worth, a stronger arm never raises it (physics constraints survive the grid)', () => {
    for (const st of g.states) for (const p of SIM_PRESETS.filter(x => !x.special)) {
      const slow = outcome4c(g, st, p, { ...AVG, speed: 24 })!, fast = outcome4c(g, st, p, { ...AVG, speed: 30 })!
      expect(fast.raw).toBeGreaterThanOrEqual(slow.raw - 0.002)
      const weak = outcome4c(g, st, p, { ...AVG, arm: 80 })!, strong = outcome4c(g, st, p, { ...AVG, arm: 98 })!
      expect(strong.raw).toBeLessThanOrEqual(weak.raw + 0.002)
    }
  })
  it('the tag-up fly loses runs to a strong arm', () => {
    const tag = SIM_PRESETS.find(p => p.key === 'tagup')!
    const weak = outcome4c(g, '001_1', tag, { ...AVG, arm: 80 })!, strong = outcome4c(g, '001_1', tag, { ...AVG, arm: 98 })!
    expect(weak.raw - strong.raw).toBeGreaterThan(0.1)
  })
})

describe('tag-up danger-zone grid', () => {
  it('has the documented shape', () => {
    expect(d.p.length).toBe(d.sectors.length * d.dist.length * d.arms.length * d.speeds.length)
  })
  it('scoring is monotone: deeper and faster up, stronger arm down', () => {
    for (const s of d.sectors) {
      expect(pScore(d, s, 300, 88, 27)).toBeGreaterThanOrEqual(pScore(d, s, 240, 88, 27))
      expect(pScore(d, s, 260, 80, 27)).toBeGreaterThanOrEqual(pScore(d, s, 260, 98, 27))
      expect(pScore(d, s, 260, 88, 30)).toBeGreaterThanOrEqual(pScore(d, s, 260, 88, 24))
    }
  })
  it('the break-even sits inside the danger zone at average arms, and a sac fly is worth more than holding', () => {
    const be = breakEven(d, 'CF', d.arm_baselines.cf, 27)
    expect(be).not.toBeNull(); expect(be!).toBeGreaterThan(230); expect(be!).toBeLessThan(285)
    expect(flyRuns(d, 1)).toBeGreaterThan(flyRuns(d, 0))
  })
})
