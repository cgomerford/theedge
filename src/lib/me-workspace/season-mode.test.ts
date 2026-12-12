import { describe, expect, it } from 'vitest'
import { daysUntil, detectSeasonalMode } from './season-mode'

describe('detectSeasonalMode', () => {
  it('regular season outside July is in-season', () => expect(detectSeasonalMode('regular', '2026-05-12')).toBe('in_season'))
  it('July of the regular season is the trade deadline desk', () => expect(detectSeasonalMode('regular', '2026-07-20')).toBe('trade_deadline'))
  it('postseason stays in-season', () => expect(detectSeasonalMode('postseason', '2026-10-20')).toBe('in_season'))
  it('offseason and preseason are the offseason desk', () => {
    expect(detectSeasonalMode('offseason', '2026-12-08')).toBe('offseason_lockout')
    expect(detectSeasonalMode('preseason', '2027-03-01')).toBe('offseason_lockout')
  })
})

describe('daysUntil', () => {
  it('counts whole days', () => expect(daysUntil('2026-12-08', '2027-02-19')).toBe(73))
  it('is negative once past', () => expect(daysUntil('2026-12-08', '2026-12-01')).toBe(-7))
})
