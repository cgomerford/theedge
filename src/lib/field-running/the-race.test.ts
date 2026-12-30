// @vitest-environment node
import { describe, expect, it } from 'vitest'
import {
  TREA_TURNER_AUG_6_2026,
  ballPointAt,
  computePlayRace,
  computeStealRace,
  runnerDistanceAt,
  scaleSplitsToPlay,
} from './the-race'

describe('The Race (V11)', () => {
  it('verifies Trea Turner Aug 6, 2026 infield single shows him ahead by exactly 0.09 seconds', () => {
    const res = computePlayRace(TREA_TURNER_AUG_6_2026)
    expect(res.marginSec).toBe(0.09)
    expect(res.winner).toBe('runner')
    expect(res.exchangeSec).toBe(0.64)
    expect(res.throwFlightSec).toBe(1.76)
    expect(res.uncertaintyLow).toBe(0.06)
    expect(res.uncertaintyHigh).toBe(0.12)
    expect(res.precisionNote).toBe('read by eye, about 0.03 seconds either way')
  })

  it('scales runner splits exactly to 0 ft at t=0 and 90 ft at foot-down', () => {
    const scaled = scaleSplitsToPlay(TREA_TURNER_AUG_6_2026.splits90, 4.14)
    expect(runnerDistanceAt(scaled, 0)).toBe(0)
    expect(runnerDistanceAt(scaled, 4.14)).toBe(90)
    expect(runnerDistanceAt(scaled, 1.83)).toBeGreaterThan(20)
    expect(runnerDistanceAt(scaled, 1.83)).toBeLessThan(38)
  })

  it('tracks ball phases through fielded, exchange, throw, and arrival', () => {
    expect(ballPointAt(TREA_TURNER_AUG_6_2026, 0.9).phase).toBe('batted')
    expect(ballPointAt(TREA_TURNER_AUG_6_2026, 2.1).phase).toBe('exchange')
    expect(ballPointAt(TREA_TURNER_AUG_6_2026, 3.3).phase).toBe('throw')
    expect(ballPointAt(TREA_TURNER_AUG_6_2026, 4.23).phase).toBe('arrived')
  })

  it('computes season-average steal race cleanly without batter-box exit distortion', () => {
    const steal = computeStealRace({
      runnerName: 'Trea Turner',
      sprintSpeedFps: 29.9,
      primaryLeadFt: 12.2,
      jumpSec: 0.10,
      pitcherName: 'Avg RHP',
      deliveryToReleaseSec: 0.88,
      pitchVeloMph: 94.0,
      pitchExtensionFt: 6.4,
      catcherName: 'Avg C',
      catcherPop2bSec: 1.96,
      catcherExchangeSec: 0.70,
      tagSec: 0.12,
    })
    expect(steal.isSeasonAverageModel).toBe(true)
    expect(steal.winner).toBe('runner')
    expect(steal.marginSec).toBeGreaterThan(0.1)
    expect(steal.marginSec).toBeLessThan(0.4)
  })
})
