import { describe, expect, it } from 'vitest'
import { findOverlaps, type RuleLite } from './overlap'

const r = (o: Partial<RuleLite> & { id: string }): RuleLite => ({
  scope: 'any_follow', playerId: null, playerName: null, signal: 'shape_drift', pitchType: null, param: null, active: true, ...o,
})

describe('findOverlaps', () => {
  it('any follow covers a followed player on the same signal', () => {
    const o = findOverlaps([r({ id: 'a' }), r({ id: 'b', scope: 'player', playerId: 7, playerName: 'Tate Kuehner' })], [7])
    expect(o).toEqual([{ broadId: 'a', narrowId: 'b', identical: true, reason: 'Any follow already covers Tate Kuehner' }])
  })
  it('not when the player is not a follow', () => {
    expect(findOverlaps([r({ id: 'a' }), r({ id: 'b', scope: 'player', playerId: 7 })], [])).toEqual([])
  })
  it('not across different signals', () => {
    expect(findOverlaps([r({ id: 'a' }), r({ id: 'b', scope: 'player', playerId: 7, signal: 'location' })], [7])).toEqual([])
  })
  it('a pitch-specific broad rule does not cover a different pitch', () => {
    expect(findOverlaps([r({ id: 'a', pitchType: 'SL' }), r({ id: 'b', scope: 'player', playerId: 7, pitchType: 'FF' })], [7])).toEqual([])
  })
  it('different numbers is still an overlap, but not identical (Override case)', () => {
    const o = findOverlaps([r({ id: 'a', signal: 'speed_drop', param: 1.5 }), r({ id: 'b', signal: 'speed_drop', scope: 'player', playerId: 7, param: 1 })], [7])
    expect(o[0].identical).toBe(false)
  })
  it('everyone covers any follow; paused rules are ignored', () => {
    expect(findOverlaps([r({ id: 'a', scope: 'everyone', signal: 'roster_move' }), r({ id: 'b', signal: 'roster_move' })], []).length).toBe(1)
    expect(findOverlaps([r({ id: 'a', active: false }), r({ id: 'b', scope: 'player', playerId: 7 })], [7])).toEqual([])
  })
  it('same scope: the any-pitch rule covers the one-pitch rule', () => {
    expect(findOverlaps([r({ id: 'a' }), r({ id: 'b', pitchType: 'FF' })], [])[0].narrowId).toBe('b')
  })
})
