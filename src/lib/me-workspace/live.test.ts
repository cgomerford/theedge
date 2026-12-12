import { describe, expect, it } from 'vitest'
import { buildLiveContent, type LiveInputs } from './live'

const base: LiveInputs = {
  today: '2026-12-08',
  isPro: false,
  players: 1,
  pitchers: 1,
  teams: 2,
  freeLimits: { player: 15, team: 3 },
  gauges: { rating: 72, rated: 3, heating: 1, cooling: 0 },
  watchAlerts14d: 0,
  statFlags: 0,
  roster30d: 4,
  games: [],
  calendar: { springStart: '2027-02-19', openingDay: '2027-03-24' },
}

describe('buildLiveContent', () => {
  it('in-season: four real cards, honest labels, correct ordinals and plurals', () => {
    const c = buildLiveContent('in_season', base)
    expect(c.kpis.map(k => k.label)).toEqual(['Followed roster', 'Form signals', 'Active signals', 'Avg MLB percentile'])
    expect(c.kpis[0].value).toBe('1 player · 2 clubs')
    expect(c.kpis[3].value).toBe('72nd')
    expect(c.kpis[2].brief).toMatch(/Nothing has fired/)
  })

  it('offseason: no fabricated cards, real calendar countdowns', () => {
    const c = buildLiveContent('offseason_lockout', base)
    expect(c.kpis.map(k => k.id)).toEqual(['roster', 'moves', 'signals'])
    expect(c.schedule.items.map(i => i.id)).toEqual(['spring', 'opening'])
  })

  it('offseason with no calendar shows the empty note, not invented dates', () => {
    const c = buildLiveContent('offseason_lockout', { ...base, calendar: null })
    expect(c.schedule.items).toEqual([])
    expect(c.schedule.emptyNote).toMatch(/not published/)
  })

  it('missing percentile renders an em dash', () => {
    expect(buildLiveContent('in_season', { ...base, gauges: { ...base.gauges, rating: null } }).kpis[3].value).toBe('—')
  })
})
