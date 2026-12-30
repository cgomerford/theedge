// @vitest-environment node
import { describe, expect, it } from 'vitest'
import {
  aggregateTeamDefense,
  nameMatchKey,
  normalizePlayerName,
  normalizePosition,
  parseCsvRows,
  percentileRank,
  resolveTeam,
  type DefenseCatcher,
  type DefenseFielder,
} from './metrics'

describe('Defense Lab metrics & parsers', () => {
  it('parses quoted Savant CSV rows with commas inside player names', () => {
    const csv = `\uFEFF"entity_name","entity_id","team_id","pop_2b_sba"\n"Realmuto, J.T.","592663",143,"1.85"\n"Bailey, Patrick","669221",137,"1.87"\n`
    const rows = parseCsvRows(csv)
    expect(rows).toHaveLength(2)
    expect(rows[0].entity_name).toBe('Realmuto, J.T.')
    expect(normalizePlayerName(rows[0].entity_name)).toBe('J.T. Realmuto')
    expect(rows[0].pop_2b_sba).toBe('1.85')
  })

  it('computes normal and inverted MLB percentiles accurately on a 0-99 scale', () => {
    const oaa = [-10, -2, 0, 4, 14]
    expect(percentileRank(14, oaa)).toBe(99)
    expect(percentileRank(-10, oaa)).toBe(0)
    expect(percentileRank(0, oaa)).toBe(50)

    // Pop time: lower is better (1.84s is 99th pct, 2.08s is 0th pct)
    const pops = [1.84, 1.91, 1.96, 2.02, 2.08]
    expect(percentileRank(1.84, pops, true)).toBe(99)
    expect(percentileRank(2.08, pops, true)).toBe(0)
  })

  it('normalizes positions, team identifiers, and name join keys', () => {
    expect(normalizePosition('6')).toBe('SS')
    expect(normalizePosition('Center Fielder')).toBe('CF')
    expect(resolveTeam(143)?.abbrev).toBe('PHI')
    expect(resolveTeam('Phillies')?.id).toBe(143)
    expect(nameMatchKey('Acuña Jr., Ronald')).toBe(nameMatchKey('Ronald Acuna'))
  })

  it('aggregates team defensive run prevention across OAA, DRS, OF arms, and catcher framing', () => {
    const sampleFielders: DefenseFielder[] = [
      {
        playerId: 1, name: 'Test CF', teamAbbrev: 'PHI', teamName: 'Philadelphia Phillies', position: 'CF',
        oaa: 12, frp: 10, oaaInFront: 4, oaaBehind: 5, oaaToward3B: 2, oaaToward1B: 1, oaaVsRHH: 7, oaaVsLHH: 5,
        actualSuccessPct: 93, estSuccessPct: 87, diffSuccessPct: 6, drs: 11, innings: 1100, ofArmRuns: 4, gfp: 8, gdp: null,
        armMph: 91.2, maxArmMph: 96.4, totalThrows: 180, sprintFps: 29.4, oaaPct: 97, drsPct: 95, armPct: 89, sprintPct: 92, sampleNote: null,
      },
    ]
    const sampleCatchers: DefenseCatcher[] = [
      {
        playerId: 2, name: 'Test C', teamAbbrev: 'PHI', teamName: 'Philadelphia Phillies',
        framingPitches: 5000, framingRuns: 6.5, shadowStrikePct: 51.2, shadowCells: [],
        pop2bSec: 1.85, pop2bCsSec: 1.83, pop2bSbSec: 1.87, pop2bCount: 45, pop3bSec: 1.41, exchangeSec: 0.62, armMph: 86.0,
        drs: 7, innings: 980, sbRuns: 5, strikeZoneRuns: 4, framingPct: 91, popPct: 98, exchangePct: 96, armPct: 94, sampleNote: null,
      },
    ]
    const teams = aggregateTeamDefense(sampleFielders, sampleCatchers)
    const phi = teams.find(t => t.teamAbbrev === 'PHI')!
    expect(phi.totalOaa).toBe(12)
    expect(phi.totalDrs).toBe(18)
    expect(phi.ofArmRuns).toBe(4)
    expect(phi.catcherFramingRuns).toBe(6.5)
    expect(phi.avgPop2bSec).toBe(1.85)
    expect(phi.starters.CF?.name).toBe('Test CF')
  })
})
