import { describe, expect, it } from 'vitest'
import { headshotChain } from './mlb-assets'

// The cutout (silo) address stopped working when MLB moved the image host, so the chain is the standard headshot, then the MiLB photo.
describe('headshotChain', () => {
  it('tries the standard headshot first, then the MiLB photo', () => {
    const c = headshotChain(592450, 240)
    expect(c).toHaveLength(2)
    expect(c[0]).toMatch(/\/592450\/headshot\/67\/current$/)
    expect(c[1]).toMatch(/\/592450\/headshot\/milb\/current$/)
  })
  it('gives minor-league players the same two addresses', () => {
    const c = headshotChain(683332, 240, true)
    expect(c.map(u => u.split('/headshot/')[1])).toEqual(['67/current', 'milb/current'])
  })
  it('carries a width, and no generic default (a missing photo must be a 404 so the next address is tried)', () => {
    for (const u of headshotChain(1, 160, true)) {
      expect(u).toMatch(/\/w_\d+[,/]/)
      expect(u).not.toContain('d_people:generic')
      expect(u).not.toContain('silo')
    }
  })
})
