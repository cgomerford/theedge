import { describe, expect, it } from 'vitest'
import { after, drawFor, guessPoints, inplayFor, sample, touching, M_PITCH } from './game-engine'
import type { Deck, DeckCell } from './game'

// [balls, strikes, type, zone, n, B, C, W, F, XH, XO, HP]
const cell = (b: number, s: number, t: string, z: string, B: number, C: number, W: number, F: number, XH = 0, XO = 0, HP = 0): DeckCell =>
  [b, s, t, z, B + C + W + F + XH + XO + HP, B, C, W, F, XH, XO, HP]
const deck = (cells: DeckCell[]): Deck => ({ cells, inplay: [['FF', 'z5', 'single', 30], ['FF', 'z5', 'home_run', 10], ['FF', 'z5', 'field_out', 60]], pitches: cells.reduce((s, c) => s + c[4], 0) })

describe('after', () => {
  it('moves the count and ends the at-bat', () => {
    expect(after({ balls: 0, strikes: 0 }, 'B')).toEqual({ count: { balls: 1, strikes: 0 } })
    expect(after({ balls: 3, strikes: 1 }, 'B')).toEqual({ end: 'walk' })
    expect(after({ balls: 1, strikes: 2 }, 'F')).toEqual({ count: { balls: 1, strikes: 2 } })
    expect(after({ balls: 1, strikes: 2 }, 'C')).toEqual({ end: 'strikeout' })
    expect(after({ balls: 0, strikes: 0 }, 'XO')).toEqual({ end: 'in_play' })
    expect(after({ balls: 2, strikes: 0 }, 'HP')).toEqual({ end: 'hit_by_pitch' })
  })
})

describe('drawFor', () => {
  it('uses the exact count when it has enough pitches', () => {
    const L = deck([cell(0, 0, 'FF', 'z5', 10, 20, 5, 15), cell(1, 0, 'FF', 'z5', 100, 0, 0, 0)])
    const d = drawFor(L, null, { balls: 0, strikes: 0 }, 'FF', 'z5')
    expect(d.league.level).toBe('count')
    expect(d.league.n).toBe(50)
    expect(d.probs.C).toBeCloseTo(0.4)
  })
  it('widens a thin count', () => {
    const L = deck([cell(0, 0, 'FF', 'z5', 1, 1, 0, 0), cell(1, 0, 'FF', 'z5', 30, 0, 0, 0)])
    const d = drawFor(L, null, { balls: 0, strikes: 0 }, 'FF', 'z5')
    expect(d.league.level).toBe('strikes')
    expect(d.league.n).toBe(32)
  })
  it('blends a hitter by R(n) = n / (n + M)', () => {
    const L = deck([cell(0, 0, 'FF', 'z5', 50, 50, 0, 0)])
    const H = deck([cell(0, 0, 'FF', 'z5', 60, 0, 0, 0)])
    const d = drawFor(L, H, { balls: 0, strikes: 0 }, 'FF', 'z5')
    const R = 60 / (60 + M_PITCH)
    expect(d.scope?.R).toBeCloseTo(R)
    expect(d.probs.B).toBeCloseTo(R * 1 + (1 - R) * 0.5)
  })
})

describe('inplayFor', () => {
  it('keeps only hits or outs', () => {
    const r = inplayFor(deck([]), null, 'FF', 'z5', true)
    expect(r.n).toBe(40)
    expect(r.probs.single).toBeCloseTo(0.75)
    expect(r.probs.field_out).toBeUndefined()
  })
})

describe('sample', () => {
  it('walks the shares in order', () => {
    expect(sample({ a: 0.25, b: 0.75 }, 0.1)).toBe('a')
    expect(sample({ a: 0.25, b: 0.75 }, 0.9)).toBe('b')
    expect(sample({ a: 0 }, 0.5)).toBeNull()
  })
})

describe('guess scoring', () => {
  it('scores type, exact and touching zones', () => {
    expect(guessPoints({ type: 'FF', zone: 'z5' }, { type: 'FF', zone: 'z5' }).pts).toBe(5)
    expect(guessPoints({ type: 'SL', zone: 'z5' }, { type: 'FF', zone: 'z6' }).pts).toBe(1)
    expect(guessPoints({ type: 'FF', zone: 'z1' }, { type: 'FF', zone: 'z9' }).pts).toBe(2)
  })
  it('knows which zones touch', () => {
    expect(touching('z1', 'z5')).toBe(true)
    expect(touching('z1', 'z9')).toBe(false)
    expect(touching('z1', 'u')).toBe(true)
    expect(touching('d', 'u')).toBe(false)
  })
})
