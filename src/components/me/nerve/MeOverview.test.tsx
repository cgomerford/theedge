// @vitest-environment node
// The Overview for a free account: one pitch, three percentiles, and an honest line about the rest. And no story at all when there is no pitch data.
import React from 'react'
import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import MeOverview from './MeOverview'
import type { Pair } from '@/lib/follows/last-game-shape'

const pair = (game: number, season: number, flagged = false): Pair => ({ game, season, delta: Math.round((game - season) * 10) / 10, flagged })
const props = (o: object) => ({
  isPro: false, statsSeason: 2026, teams: [], trends: [], watchAlerts: [], rules: null, jumpBack: [], onView: () => {}, lockedRows: { 1: 3 },
  players: [{ id: 1, name: 'Test Pitcher', teamId: 158, teamAbbrev: 'MIL', isPitcher: true, pos: 'P', level: 'MLB', statsSeason: 2026, stats: [], raw: {}, seasonN: 600, lastGame: null, change: { n: 0, seasonN: 600, need: 40, unit: 'batters faced', rows: null }, next: null }],
  cockpit: { members: [{ id: 1, name: 'Test Pitcher', team: 'MIL', pos: 'P', isPitcher: true, rating: null, pct: [{ key: 'k', label: 'K%', pct: 99 }], lockedCount: 11, signal: null, ranks: [], tiles: [], lastGame: null, next: null }], flags: [], gauges: { rating: null, rated: 0, heating: 0, cooling: 0, flags: 0 } },
  shapes: [{ pitcherId: 1, name: 'Test Pitcher', gameDate: '2026-10-28', pitches: 86, extension: null, moved: [], rows: [{ pitchType: 'FF', name: 'Four-seam', nGame: 57, nSeason: 1677, thin: false, usage: pair(66, 63), velo: pair(101.1, 100.6), ivb: pair(16.3, 15.3), hb: pair(13.2, 11.2, true), slot: pair(30, 30) }] }],
  ...o,
}) as unknown as React.ComponentProps<typeof MeOverview>
const text = (o: object) => renderToStaticMarkup(React.createElement(MeOverview, props(o))).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')

describe('MeOverview', () => {
  it('tells a free account what is held back, without a number from it', () => {
    const t = text({})
    expect(t).toContain('His four-seam ran 2 inches further to his arm side.')
    expect(t).toContain('3 more pitches with Pro')
    expect(t).toContain('1 of 12 shown. The rest come with Pro.')
  })
  it('shows no upgrade line to Pro', () => expect(text({ isPro: true, lockedRows: { 1: 0 } })).not.toContain('with Pro'))
  it('makes up no story when there is no pitch data', () => {
    const t = text({ shapes: [] })
    expect(t).not.toContain('Where his pitches moved')
    expect(t).toContain('On your desk')
    expect(t).toContain('No game on file for 2026.')
  })
})
