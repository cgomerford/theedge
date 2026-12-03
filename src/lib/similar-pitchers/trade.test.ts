import { describe, expect, it } from 'vitest'
import { reasons } from './trade'
import type { Comp, CompsData, PitchCard } from './types'

const card = (o: Partial<PitchCard>): PitchCard => ({ n: 300, usage: 0.3, velo: null, ivb: null, hb: null, spin: null, pz: null, px: null, zone: null, whiff: null, nSwings: 0, chase: null, nOoz: 0, arm: null, relz: null, relx: null, ext: null, ...o })
const comp = { rank: 1, id: 2, name: 'Comp', team: 'KC', hand: 'R', score: 49, dist: 1, nPitches: 900, coverage: 1, groups: { delivery: 0, shape: 0, location: 0, mix: 0 }, delivery: { arm: 54, relx: null, relz: null, ext: null },
  lines: [{ type: 'FF', usage: 0.5, theirUsage: 0.4, d: 0.2, mine: card({ velo: 94.8, ivb: 18, hb: 6 }), theirs: card({ velo: 94.6, ivb: 17, hb: 7 }) }, { type: 'CH', usage: 0.2, theirUsage: 0.2, d: 0.5, mine: card({ velo: 86, ivb: 8, hb: 14 }), theirs: card({ velo: 84, ivb: 6, hb: 15 }) }],
  mix: { FF: 0.4, CH: 0.2, SL: 0.4 } } as Comp
const data = { target: { id: 1, name: 'Pros Pect', team: 'SYR', hand: 'R', nPitches: 1000, delivery: { arm: 55, relx: null, relz: null, ext: null }, deliveryDist: {}, pitches: [], mix: { FF: 0.6, CH: 0.4 } } } as unknown as CompsData

describe('trade card reasons', () => {
  it('leads with the closest matches and says each thing once', () => {
    const r = reasons(data, comp)
    expect(r).toHaveLength(3)
    expect(r[0]).toBe('Arm angle 55° vs 54°')
    expect(r[1]).toBe('Four-seam 94.8 vs 94.6 mph')
    expect(r.filter(x => x.startsWith('Four-seam'))).toHaveLength(1)
  })
})
