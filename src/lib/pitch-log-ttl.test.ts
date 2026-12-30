import { expect, test } from 'vitest'
import { pitchLogTtlSeconds } from './pitch-log-ttl'

const BASE = 18 * 3600
const fresh = (fetched: number, now: number) => now - fetched < pitchLogTtlSeconds(2026, BASE, now) * 1000

test('during the season the old expiry applies', () => expect(pitchLogTtlSeconds(2026, BASE, Date.UTC(2026, 6, 1))).toBe(BASE))
test('a log stored after the season ended stays fresh, across New Year too', () => {
  expect(fresh(Date.UTC(2026, 11, 17), Date.UTC(2026, 11, 22))).toBe(true)
  expect(fresh(Date.UTC(2026, 11, 17), Date.UTC(2027, 5, 1))).toBe(true)
})
test('a log stored during the season is fetched again once the season is over', () => expect(fresh(Date.UTC(2026, 8, 20), Date.UTC(2026, 11, 22))).toBe(false))
