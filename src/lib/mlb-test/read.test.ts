import { describe, expect, it } from 'vitest'
import { edge, readOf, type ReadInput } from '@/lib/mlb-test/read'

const base: ReadInput = {
  role: 'bat',
  levels: [{ level: 'aa', label: 'Double-A', pa: 500, rel: 1.05 }, { level: 'aaa', label: 'Triple-A', pa: 800, rel: 1.18 }],
  mlb: null,
  vsMlb: { pa: 200, obp: 0.36, overallObp: 0.37, verdict: 'held' },
  kPct: { top: 0.22, mlb: null },
}

describe('edge', () => {
  it('is relative OPS minus one for a hitter and one minus it for a pitcher', () => {
    expect(edge(1.18, 'bat')).toBeCloseTo(0.18, 6)
    expect(edge(0.9, 'pitch')).toBeCloseTo(0.1, 6)
    expect(edge(null, 'bat')).toBeNull()
  })
})

describe('power as he climbs', () => {
  const pw = { ...base, levels: [{ level: 'aa', label: 'Double-A', pa: 500, rel: 1.04 }, { level: 'aaa', label: 'Triple-A', pa: 450, rel: 1.04 }] }
  it('calls out power that fades from one level to the next', () => {
    const r = readOf({ ...pw, power: [{ label: 'Double-A', pa: 500, rel: 1.65 }, { label: 'Triple-A', pa: 450, rel: 1.15 }] })
    expect(r.key).toBe('power_drop'); expect(r.evidence.some(e => e.kind === 'against' && /power faded/.test(e.text))).toBe(true)
  })
  it('does not flag a small dip, and notes power that held', () => {
    const r = readOf({ ...pw, power: [{ label: 'Double-A', pa: 500, rel: 1.45 }, { label: 'Triple-A', pa: 450, rel: 1.30 }] })
    expect(r.key).not.toBe('power_drop'); expect(r.evidence.some(e => e.kind === 'for' && /power has held/.test(e.text))).toBe(true)
  })
  it('ignores levels with too few plate appearances', () => {
    expect(readOf({ ...pw, power: [{ label: 'Double-A', pa: 90, rel: 2.0 }, { label: 'Triple-A', pa: 450, rel: 1.0 }] }).evidence.some(e => /power faded/.test(e.text))).toBe(false)
  })
  it('calls out a rising ground-ball rate only with enough balls in play', () => {
    const rise = readOf({ ...base, groundBalls: [{ label: 'Double-A', bip: 150, pct: 0.38 }, { label: 'Triple-A', bip: 140, pct: 0.47 }] })
    expect(rise.evidence.some(e => /more balls into the ground/.test(e.text))).toBe(true)
    const thin = readOf({ ...base, groundBalls: [{ label: 'Double-A', bip: 30, pct: 0.30 }, { label: 'Triple-A', bip: 140, pct: 0.55 }] })
    expect(thin.evidence.some(e => /ground/.test(e.text))).toBe(false)
  })
})

describe('readOf', () => {
  it('has too little to read when no level has a real sample', () => {
    expect(readOf({ ...base, levels: [{ level: 'aaa', label: 'Triple-A', pa: 50, rel: 1.4 }] }).key).toBe('early')
  })
  it('calls a strong Triple-A hitter with no major-league time untested, not a verdict', () => {
    const r = readOf(base)
    expect(r.key).toBe('untested_strong'); expect(r.label).toMatch(/not yet tested/)
  })
  it('names the "AAAA" pattern when he stands out in the minors and is below average in the majors over a real sample', () => {
    const r = readOf({ ...base, mlb: { sample: 300, rel: 0.82 } })
    expect(r.key).toBe('carry'); expect(r.headline).toMatch(/AAAA/)
  })
  it('says he is showing it when the major-league results are around average or better', () => {
    expect(readOf({ ...base, mlb: { sample: 400, rel: 1.04 } }).key).toBe('showing')
    expect(readOf({ ...base, mlb: { sample: 400, rel: 0.97 } }).key).toBe('showing')   // a little below average still holds up (mlbOk is -0.05)
  })
  it('does not read a short stay in the majors', () => {
    expect(readOf({ ...base, mlb: { sample: 60, rel: 0.6 } }).key).toBe('brief')
  })
  it('reads pitchers the other way: a LOWER relative OPS against is better', () => {
    const p: ReadInput = { ...base, role: 'pitch', levels: [{ level: 'aaa', label: 'Triple-A', pa: 600, rel: 0.85 }], vsMlb: { pa: 0, obp: null, overallObp: null, verdict: null } }
    expect(readOf(p).key).toBe('untested_strong')
    expect(readOf({ ...p, mlb: { sample: 300, rel: 1.2 } }).key).toBe('carry')
  })
  it('flags a big strikeout-rate jump in the evidence', () => {
    const r = readOf({ ...base, mlb: { sample: 300, rel: 0.9 }, kPct: { top: 0.2, mlb: 0.31 } })
    expect(r.evidence.some(e => /strikeout rate went from 20.0%/.test(e.text))).toBe(true)
  })
  it('quotes the plate appearances behind each figure', () => {
    expect(readOf(base).evidence.every(e => /PA|batters faced/.test(e.text))).toBe(true)
  })
})
