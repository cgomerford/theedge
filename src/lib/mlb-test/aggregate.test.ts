import { describe, expect, it } from 'vitest'
import { bySituation, byMeeting, byTier, lineOf, mlbLevelSplit, notableOpponents, lastBefore, opponentIndex, opponentList, rates, rolling, verdict, type Outcome, type PaRow } from '@/lib/mlb-test/aggregate'

let n = 0
const pa = (o: Partial<PaRow> & { event_type: string; pitcher_id?: number }): PaRow => ({
  game_pk: 1, at_bat_number: ++n, game_date: '2025-05-01', season: 2025, level: 'aaa', batter_id: 10, pitcher_id: 100,
  is_ab: !['walk', 'intent_walk', 'hit_by_pitch', 'sac_fly', 'sac_bunt'].includes(o.event_type), is_hit: ['single', 'double', 'triple', 'home_run'].includes(o.event_type),
  balls: 0, strikes: 0, outs: 0, inning: 1, on_1b: false, on_2b: false, on_3b: false, ...o,
})
const out = (id: number, tier: Outcome['tier'], extra: Partial<Outcome> = {}): [number, Outcome] => [id, { player_id: id, full_name: `P${id}`, tier, mlb_sample: 100, mlb_ip: null, mlb_rel_ops: null, debut_date: null, ...extra }]

describe('rates', () => {
  it('works out AVG, OBP, SLG, K% and BB% from counts', () => {
    // 10 PA: 2 singles, 1 double, 1 HR, 2 walks, 1 HBP, 2 strikeouts, 1 field out
    const rows = [pa({ event_type: 'single' }), pa({ event_type: 'single' }), pa({ event_type: 'double' }), pa({ event_type: 'home_run' }), pa({ event_type: 'walk' }), pa({ event_type: 'walk' }),
      pa({ event_type: 'hit_by_pitch' }), pa({ event_type: 'strikeout' }), pa({ event_type: 'strikeout' }), pa({ event_type: 'field_out' })]
    const r = lineOf(rows)
    expect(r.pa).toBe(10); expect(r.ab).toBe(7); expect(r.h).toBe(4)
    expect(r.avg).toBeCloseTo(4 / 7, 6)
    expect(r.obp).toBeCloseTo((4 + 2 + 1) / 10, 6)
    expect(r.slg).toBeCloseTo((1 + 1 + 2 + 4) / 7, 6)
    expect(r.kPct).toBeCloseTo(0.2, 6); expect(r.bbPct).toBeCloseTo(0.2, 6)
  })
  it('counts a sacrifice fly in the OBP denominator but not as an at-bat', () => {
    const r = lineOf([pa({ event_type: 'single' }), pa({ event_type: 'sac_fly' })])
    expect(r.ab).toBe(1); expect(r.obp).toBeCloseTo(1 / 2, 6)
  })
  it('gives null, never zero, for no plate appearances', () => {
    const r = rates({ pa: 0, ab: 0, h: 0, hr: 0, bb: 0, hbp: 0, k: 0, tb: 0, sf: 0, pitches: 0, pitchPa: 0 })
    expect(r.avg).toBeNull(); expect(r.obp).toBeNull(); expect(r.kPct).toBeNull(); expect(r.ops).toBeNull()
  })
})

describe('by tier', () => {
  const outcomes = new Map([out(100, 'star'), out(101, 'brief'), out(102, 'not_reached')])
  const rows = [pa({ event_type: 'strikeout', pitcher_id: 100 }), pa({ event_type: 'single', pitcher_id: 101 }), pa({ event_type: 'walk', pitcher_id: 102 }), pa({ event_type: 'field_out', pitcher_id: 999 })]
  it('groups plate appearances by the opponent tier and reports unknown opponents', () => {
    const { tiers, unknown } = byTier(rows, 'bat', outcomes)
    expect(tiers.find(t => t.tier === 'star')!.rates.pa).toBe(1)
    expect(tiers.find(t => t.tier === 'brief')!.rates.h).toBe(1)
    expect(tiers.find(t => t.tier === 'not_reached')!.rates.pa).toBe(2)   // the real not-reached pitcher plus the unknown one
    expect(unknown).toBe(1)
  })
  it('splits major-league-level opposition from the rest', () => {
    const s = mlbLevelSplit(rows, 'bat', outcomes)
    expect(s.mlb.pa).toBe(1); expect(s.other.pa).toBe(3); expect(s.all.pa).toBe(4)
  })
  it('uses the batter as the opponent when the subject pitched', () => {
    const r = [{ ...pa({ event_type: 'strikeout' }), batter_id: 200 }]
    expect(byTier(r, 'pitch', new Map([out(200, 'established')])).tiers.find(t => t.tier === 'established')!.rates.k).toBe(1)
  })
  it('averages the opponent tier into an index', () => {
    const o = opponentIndex(rows, 'bat', outcomes)
    expect(o.index).toBeCloseTo((4 + 1 + 0 + 0) / 4, 6); expect(o.mlbShare).toBeCloseTo(0.25, 6)
  })
})

describe('verdict', () => {
  it('is null below the minimum sample', () => expect(verdict(0.3, 0.3, 10, 50, 0.02, 0.03)).toBeNull())
  it('tags held, fell away and better', () => {
    expect(verdict(0.33, 0.34, 80, 50, 0.02, 0.03)).toBe('held')
    expect(verdict(0.28, 0.34, 80, 50, 0.02, 0.03)).toBe('fell away')
    expect(verdict(0.40, 0.34, 80, 50, 0.02, 0.03)).toBe('better')
  })
  it('flips for a pitcher, where a lower on-base against is better', () => {
    expect(verdict(0.28, 0.34, 80, 50, 0.02, 0.03, false)).toBe('better')
  })
})

describe('situations and meetings', () => {
  it('reads runners in scoring position against major-league-level opposition separately', () => {
    const outcomes = new Map([out(100, 'star')])
    const rows = [pa({ event_type: 'single', pitcher_id: 100, on_2b: true }), pa({ event_type: 'field_out', pitcher_id: 555, on_3b: true }), pa({ event_type: 'single', pitcher_id: 100 })]
    const risp = bySituation(rows, 'bat', outcomes).find(s => s.key === 'risp')!
    expect(risp.mlb.pa).toBe(1); expect(risp.other.pa).toBe(1)
  })
  it('counts meetings with the same pitcher within a season', () => {
    const rows = [1, 2, 3, 4].map(i => ({ ...pa({ event_type: 'single', pitcher_id: 100 }), game_date: `2025-05-0${i}` }))
    const m = byMeeting(rows, 'bat')
    expect(m.map(x => x.rates.pa)).toEqual([1, 1, 2])
  })
})

describe('notable opponents', () => {
  it('lists established and star opponents, stars first', () => {
    const outcomes = new Map([out(1, 'established', { mlb_sample: 5000 }), out(2, 'star', { mlb_sample: 2000 }), out(3, 'regular')])
    const rows = [pa({ event_type: 'single', pitcher_id: 1 }), pa({ event_type: 'walk', pitcher_id: 2 }), pa({ event_type: 'single', pitcher_id: 3 })]
    expect(notableOpponents(rows, 'bat', outcomes).map(o => o.id)).toEqual([2, 1])
  })
})

describe('pitches', () => {
  it('sums pitches and divides only by the plate appearances that have a count', () => {
    const r = lineOf([pa({ event_type: 'single', pitches: 4 }), pa({ event_type: 'walk', pitches: 6 }), pa({ event_type: 'field_out' })])
    expect(r.pa).toBe(3); expect(r.pitches).toBe(10); expect(r.pitchPa).toBe(2); expect(r.pitchesPerPa).toBeCloseTo(5, 6)
  })
  it('gives null pitches per plate appearance when no row has a count', () => {
    expect(lineOf([pa({ event_type: 'single' })]).pitchesPerPa).toBeNull()
  })
})

describe('opponent list', () => {
  it('lists every opponent, best major-league record first then most plate appearances', () => {
    const outcomes = new Map([out(1, 'star'), out(2, 'brief'), out(3, 'not_reached')])
    const rows = [pa({ event_type: 'single', pitcher_id: 3 }), pa({ event_type: 'single', pitcher_id: 3 }), pa({ event_type: 'walk', pitcher_id: 2 }), pa({ event_type: 'walk', pitcher_id: 1 }), pa({ event_type: 'walk', pitcher_id: 9 })]
    const l = opponentList(rows, 'bat', outcomes)
    expect(l.map(o => o.id)).toEqual([1, 2, 3, 9])
    expect(l[3].tier).toBe('unknown'); expect(l[2].rates.pa).toBe(2)
  })
})

describe('call-up and rolling form', () => {
  it('takes the last n plate appearances before the call-up date, oldest first', () => {
    const rows = [1, 2, 3, 4, 5].map(i => ({ ...pa({ event_type: 'single' }), game_date: `2025-05-0${i}` }))
    const l = lastBefore(rows, '2025-05-05', 2)
    expect(l.map(r => r.game_date)).toEqual(['2025-05-03', '2025-05-04'])
  })
  it('rolls an on-base percentage once a full window exists', () => {
    const rows = Array.from({ length: 30 }, (_, i) => ({ ...pa({ event_type: i % 2 ? 'single' : 'field_out' }), game_date: `2025-05-${String(i + 1).padStart(2, '0')}` }))
    const r = rolling(rows, 10, 10)
    expect(r.length).toBe(3); expect(r[0].i).toBe(10); expect(r[0].obp).toBeCloseTo(0.5, 6)
  })
})
