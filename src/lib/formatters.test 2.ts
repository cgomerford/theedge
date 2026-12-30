import { describe, expect, it } from 'vitest'
import { formatPercentile, normalizePercentile, ordinal, plural, pluralWord, signedDelta } from './formatters'

describe('ordinal', () => {
  it.each([
    [1, '1st'], [2, '2nd'], [3, '3rd'], [4, '4th'], [11, '11th'], [12, '12th'], [13, '13th'],
    [21, '21st'], [22, '22nd'], [72, '72nd'], [73, '73rd'], [99, '99th'], [101, '101st'], [111, '111th'], [0, '0th'],
  ])('%i → %s', (n, want) => expect(ordinal(n)).toBe(want))
})

describe('plural', () => {
  it('singular at exactly 1', () => expect(plural(1, 'club')).toBe('1 club'))
  it('plural otherwise', () => {
    expect(plural(0, 'club')).toBe('0 clubs')
    expect(plural(2, 'club')).toBe('2 clubs')
  })
  it('irregular form', () => expect(plural(3, 'match', 'matches')).toBe('3 matches'))
  it('thousands separator', () => expect(plural(1204, 'pitch', 'pitches')).toBe('1,204 pitches'))
  it('word only', () => expect(pluralWord(1, 'follow')).toBe('follow'))
})

describe('signedDelta', () => {
  it('positive with word unit', () => expect(signedDelta(1.6, 'mph')).toBe('+1.6 mph'))
  it('negative inches uses real minus and no space', () => expect(signedDelta(-2.1, '"')).toBe('−2.1"'))
  it('zero has no sign', () => expect(signedDelta(0, 'mph')).toBe('0.0 mph'))
  it('rounds before choosing the sign', () => expect(signedDelta(-0.04, 'mph')).toBe('0.0 mph'))
  it('percent sits tight', () => expect(signedDelta(3.25, '%', 1)).toBe('+3.3%'))
  it('missing → em dash', () => {
    expect(signedDelta(null, 'mph')).toBe('—')
    expect(signedDelta(Number.NaN)).toBe('—')
  })
})

describe('percentiles (higher always better)', () => {
  it('clamps into 0–99', () => {
    expect(normalizePercentile(100)).toBe(99)
    expect(normalizePercentile(-4)).toBe(0)
  })
  it('flips lower-is-better stats', () => expect(normalizePercentile(10, true)).toBe(90))
  it('formats as ordinal', () => {
    expect(formatPercentile(72)).toBe('72nd')
    expect(formatPercentile(71.6)).toBe('72nd')
    expect(formatPercentile(null)).toBe('—')
  })
})
