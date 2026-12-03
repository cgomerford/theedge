import { describe, expect, it } from 'vitest'
import { NEUTRAL, airDensity, carryFt, simulateTrajectory } from './ballFlightPhysics'

const L = { evMph: 100, laDeg: 28, sprayDeg: 0 }

describe('ballFlightPhysics', () => {
  it('air density is about 1.2 at sea level and thinner at altitude', () => {
    expect(airDensity(70, 0)).toBeGreaterThan(1.17); expect(airDensity(70, 0)).toBeLessThan(1.23)
    expect(airDensity(70, 5280)).toBeLessThan(airDensity(70, 0) * 0.86)
  })
  it('a 100 mph, 28 degree ball carries a believable 380-440 ft and lands on the ground', () => {
    const f = simulateTrajectory(L)
    expect(f.distFt).toBeGreaterThan(380); expect(f.distFt).toBeLessThan(440)
    expect(f.pts[f.pts.length - 1][2]).toBe(0)
    expect(f.hangS).toBeGreaterThan(4.5); expect(f.hangS).toBeLessThan(6.5)
  })
  it('thin air, heat and a tailwind add distance; a headwind and cold take it away', () => {
    const base = carryFt(L)
    expect(carryFt(L, { ...NEUTRAL, altitudeFt: 5280 })).toBeGreaterThan(base + 15)
    expect(carryFt(L, { ...NEUTRAL, tempF: 95 })).toBeGreaterThan(base)
    expect(carryFt(L, { ...NEUTRAL, tempF: 45 })).toBeLessThan(base)
    expect(carryFt(L, { ...NEUTRAL, windMph: 10, windDirDeg: 0 })).toBeGreaterThan(base + 20)
    expect(carryFt(L, { ...NEUTRAL, windMph: 10, windDirDeg: 180 })).toBeLessThan(base - 20)
  })
  it('a crosswind from the left pushes the ball toward right field without changing its sign of carry', () => {
    const f = simulateTrajectory(L, { ...NEUTRAL, windMph: 15, windDirDeg: 90 })
    const last = f.pts[f.pts.length - 1]
    expect(last[0]).toBeGreaterThan(20)
  })
  it('a ball hit toward left field lands on the left side', () => {
    const f = simulateTrajectory({ ...L, sprayDeg: -30 })
    const last = f.pts[f.pts.length - 1]
    expect(last[0]).toBeLessThan(0); expect(last[1]).toBeGreaterThan(0)
  })
  it('a harder ball goes farther', () => { expect(carryFt({ ...L, evMph: 105 })).toBeGreaterThan(carryFt(L)) })
})
