import { describe, expect, it } from 'vitest'
import { rowDetail, rowHeadline, shapeMoves, signed, topMetric } from './shape-story'
import { recentForm, signalAgreesWithSeason } from './recent-form'
import type { LastGameShape, Pair, ShapeRow } from './last-game-shape'
import type { TrendData } from './trend-data'

const pair = (game: number, season: number, at: number): Pair => { const delta = Math.round((game - season) * 10) / 10; return { game, season, delta, flagged: Math.abs(delta) >= at } }
const row = (o: Partial<ShapeRow>): ShapeRow => ({ pitchType: 'FF', name: 'Four-seam', nGame: 57, nSeason: 1677, thin: false, usage: pair(66.3, 63.4, 8), velo: pair(101.1, 100.6, 1), ivb: pair(16.3, 15.3, 1.5), hb: pair(13.2, 11.2, 1.5), slot: pair(29.5, 29.5, 3), ...o })
// Misiorowski, 28 Oct 2026: the live numbers
const ff = row({})
const fc = row({ pitchType: 'FC', name: 'Cutter', nGame: 16, nSeason: 370, velo: pair(96.5, 95.8, 1), ivb: pair(8.7, 7.2, 1.5), hb: pair(-0.8, -1.4, 1.5), usage: pair(18.6, 14, 8) })
const sl = row({ pitchType: 'SL', name: 'Slider', nGame: 7, thin: true, ivb: { ...pair(-1.3, 1.8, 1.5), flagged: false } })
const shape: LastGameShape = { pitcherId: 694819, name: 'Jacob Misiorowski', gameDate: '2026-10-28', pitches: 86, rows: [ff, fc, sl], extension: null, moved: [] }

describe('shape story', () => {
  it('reads the flagged number, with the season and the sample', () => {
    expect(rowHeadline(ff)).toBe('His four-seam ran 2 inches further to his arm side.')
    expect(rowDetail(ff)).toBe('It averaged 13.2 inches of side movement, against 11.2 for the season, on 57 thrown.')
    expect(rowHeadline(fc)).toBe('His cutter rode 1.5 inches higher than his season average.')
  })
  it('never calls a thin pitch a change', () => {
    expect(topMetric(sl)).toBeNull()
    expect(rowHeadline(sl)).toBe('He threw 7 sliders, too few to call it a change.')
  })
  it('says so when nothing moved', () => expect(rowHeadline(row({ hb: pair(11.3, 11.2, 1.5) }))).toBe('His four-seam matched his season.'))
  it('describes a falling pitch by its fall', () => expect(rowHeadline(row({ name: 'Curveball', hb: pair(-5, -5, 1.5), ivb: pair(-10, -7.8, 1.5) }))).toBe('His curveball dropped 2.2 inches more than his season average.'))
  it('puts the biggest move first and leaves thin pitches out', () => expect(shapeMoves([shape]).map(m => m.pitchType)).toEqual(['FF', 'FC']))
  it('has no story without data', () => expect(shapeMoves([])).toEqual([]))
  it('prints signs', () => expect([signed(2), signed(-1.5), signed(0)]).toEqual(['+2.0', '−1.5', 'same']))
})

describe('recent form', () => {
  it('drops a heating label the season contradicts', () => {
    const tiles = [{ v: '.865', l: 'OPS' }, { v: '.503', l: 'SLG' }, { v: '1.80', l: 'ERA' }]
    expect(signalAgreesWithSeason({ signal: 'heating', metric: 'ops', current: 0.681 }, tiles)).toBe(false)
    expect(signalAgreesWithSeason({ signal: 'cooling', metric: 'slg', current: 0.264 }, tiles)).toBe(true)
    expect(signalAgreesWithSeason({ signal: 'heating', metric: 'era', current: 1.2 }, tiles)).toBe(true)
    expect(signalAgreesWithSeason({ signal: 'heating', metric: 'whip', current: 1.2 }, tiles)).toBe(false)
  })
  it('leaves postseason games out and needs more games than the window', () => {
    const g = (kind: 'R' | 'P', k: number) => ({ date: '2026-05-01', opp: '', kind, fp: null, c: { k, bb: 0, bf: 10 } })
    const t = (games: TrendData['games']): TrendData => ({ id: 1, name: 'A B', isPitcher: true, level: 'MLB', season: 2026, games, shape: [] })
    expect(recentForm(t(Array.from({ length: 5 }, () => g('R', 3))))).toBeNull()
    const f = recentForm(t([...Array.from({ length: 6 }, () => g('R', 3)), g('P', 10)]))!
    expect(f.text).toEqual({ recent: '30.0%', season: '30.0%' }); expect(f.n).toBe(50); expect(f.series).toHaveLength(2)
  })
})
