import { describe, expect, it } from 'vitest'
import { COMPONENTS, COMPONENT_ORDER, blurb, defaultMult, inside, insideCount, visibleComps } from './grid'
import type { GridComp, PitchCard, PitchGrid } from './types'

const card = (o: Partial<PitchCard>): PitchCard => ({ n: 300, usage: 0.3, velo: 95, ivb: 16, hb: -8, spin: 2300, pz: 2.6, px: 0.1, zone: 0.5, whiff: null, nSwings: 0, chase: null, nOoz: 0, arm: 50, relz: 5.8, relx: -1.5, ext: 6.4, ...o })
const tol = { velo: 1, ivb: 2, hb: 2, spin: 150, zone: 0.06, usage: 0.04, arm: 4, relz: 0.25, relx: 0.3, ext: 0.4, pz: 0.25, px: 0.25 }
const grid = (all: Record<string, number>, comps: GridComp[] = []): PitchGrid => ({ pool: 100, avail: [...COMPONENT_ORDER], mults: [1, 1.5, 2, 2.5, 3, 4, 5], tol, counts: {}, all, dist: {}, comps })

describe('similar pitchers grid', () => {
  it('has the twelve components in a 2 x 6 layout', () => {
    expect(COMPONENT_ORDER).toHaveLength(12)
    expect(COMPONENT_ORDER.filter(k => COMPONENTS[k].row === 1)).toHaveLength(6)
    expect(COMPONENT_ORDER.filter(k => COMPONENTS[k].row === 2)).toHaveLength(6)
  })
  it('a comp is inside when within tolerance, and the slider widens every tolerance together', () => {
    const t = card({}), c = card({ velo: 96.5, ivb: 17 })
    expect(inside(t, c, 'velo', tol, 1)).toBe(false)
    expect(inside(t, c, 'velo', tol, 1.5)).toBe(true)
    expect(inside(t, c, 'ivb', tol, 1)).toBe(true)
  })
  it('a missing value is neither inside nor outside', () => {
    expect(inside(card({}), card({ spin: null }), 'spin', tol, 5)).toBeNull()
    const g = grid({})
    expect(insideCount(card({}), card({ spin: null }), g, 5)).toEqual({ n: 10, of: 11 })   // share thrown does not count
  })
  it('opens on the tightest setting that finds three or more, else one, else the widest', () => {
    expect(defaultMult(grid({ '1': 0, '1.5': 1, '2': 3, '2.5': 8 }))).toBe(2)
    expect(defaultMult(grid({ '1': 0, '1.5': 0, '2': 0, '2.5': 0, '3': 1 }))).toBe(3)
    expect(defaultMult(grid({}))).toBe(5)
  })
  it('lists only comps inside on every component at the setting', () => {
    const c = (id: number, pass: number): GridComp => ({ id, name: String(id), team: null, score: 50, d: 1, pass, card: card({}) })
    const g = grid({}, [c(1, 1.2), c(2, 2.2), c(3, 3.1)])
    expect(visibleComps(g, 2, 10).map(x => x.id)).toEqual([1])
    expect(visibleComps(g, 3, 10).map(x => x.id)).toEqual([1, 2])
    expect(visibleComps(g, 5, 2).map(x => x.id)).toEqual([1, 2])
  })
  it('writes release side as the 1B or 3B side', () => {
    expect(COMPONENTS.relx.fmt(-1.6)).toBe('1.6 ft 3B side')
    expect(COMPONENTS.relx.fmt(1.4)).toBe('1.4 ft 1B side')
  })
  it('says the two most unusual things about a pitch in plain English', () => {
    const d = { velo: { pct: 91, lo: 88, hi: 98, med: 93, n: 100 }, ivb: { pct: 12, lo: 5, hi: 20, med: 14, n: 100 }, hb: { pct: 52, lo: -5, hi: 20, med: 8, n: 100 }, spin: { pct: 40, lo: 1800, hi: 2700, med: 2300, n: 100 } }
    expect(blurb({ velo: 94.3, ivb: 9.1, hb: 8, spin: 2200 }, d, 'L')).toEqual(['94.3 mph, faster than 91% of lefties', '9.1 in ride, less ride than 88% of lefties'])
  })
})
