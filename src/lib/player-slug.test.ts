import { describe, expect, it } from 'vitest'
import { parsePlayerParam, playerPath, playerSlug, slugify } from '@/lib/player-slug'

describe('slugify', () => {
  it('lowercases and hyphenates', () => expect(slugify('Tarik Skubal')).toBe('tarik-skubal'))
  it('folds accents and drops apostrophes and periods', () => {
    expect(slugify('Ronald Acuña Jr.')).toBe('ronald-acuna-jr')
    expect(slugify("Ke'Bryan Hayes")).toBe('kebryan-hayes')
    expect(slugify('José Ramírez')).toBe('jose-ramirez')
  })
  it('collapses odd spacing and symbols', () => expect(slugify('  Jazz  Chisholm Jr. ')).toBe('jazz-chisholm-jr'))
})

describe('playerSlug / playerPath', () => {
  it('puts the id on the end', () => expect(playerSlug(669373, 'Tarik Skubal')).toBe('tarik-skubal-669373'))
  it('falls back to the bare id with no usable name', () => {
    expect(playerSlug(669373)).toBe('669373')
    expect(playerSlug(669373, '')).toBe('669373')
    expect(playerSlug(669373, '???')).toBe('669373')
  })
  it('builds the page path', () => expect(playerPath(547180, 'Bryce Harper')).toBe('/mlb/players/bryce-harper-547180'))
})

describe('parsePlayerParam', () => {
  it('reads a bare id (old links)', () => expect(parsePlayerParam('669373')).toEqual({ id: 669373, slug: null }))
  it('reads name and id', () => expect(parsePlayerParam('tarik-skubal-669373')).toEqual({ id: 669373, slug: 'tarik-skubal' }))
  it('takes the digits after the LAST hyphen, so a name with numbers cannot confuse it', () => expect(parsePlayerParam('some-name-2-12345')).toEqual({ id: 12345, slug: 'some-name-2' }))
  it('rejects anything without a trailing id', () => {
    expect(parsePlayerParam('tarik-skubal')).toBeNull()
    expect(parsePlayerParam('')).toBeNull()
    expect(parsePlayerParam('0')).toBeNull()
  })
})
