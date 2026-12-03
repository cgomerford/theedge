import { describe, expect, it } from 'vitest'
import { homerGain, outCost } from './reference'

describe('worked run values', () => {
  it('a solo homer with the bases empty and no outs is worth exactly one run', () => { expect(homerGain('empty', 0, 0)).toBeCloseTo(1, 6) })
  it('a grand slam with the bases loaded and no outs', () => { expect(homerGain('loaded', 3, 0)).toBeCloseTo(4 + 0.481 - 2.292, 6) })
  it('the third out costs everything that was expected', () => { expect(outCost('first', 2)).toBeCloseTo(-0.224, 6) })
  it('an out with the bases empty and no outs', () => { expect(outCost('empty', 0)).toBeCloseTo(0.254 - 0.481, 6) })
})
