// src/lib/lab-profile/metrics.ts
//
// Every stat on the Snapshot's percentile card: plain label, one-line definition, direction and group.
// `key` is the name in league_player_season.stats, or one added from the stored Savant leaderboards (see leagueExtras in data.ts).
// lowerBetter: null = neither end is better (a style, such as ground balls): shown in stone, with "right = more of it".
import type { Role } from './stats'

/** Who is in the league pool. Pitchers: the 50-inning line the Pitching Lab has used since 8 December. */
export const POOL_MIN: Record<Role, { n: number; text: string }> = { pitching: { n: 50, text: '50+ innings' }, hitting: { n: 200, text: '200+ plate appearances' } }

export type MetricDef = { key: string; group: string; label: string; what: string; lowerBetter: boolean | null; left: string; right: string; fmt: (v: number) => string }
const pc = (v: number) => `${(v * 100).toFixed(1)}%`
const f3 = (v: number) => (v < 0 ? '-' : '') + Math.abs(v).toFixed(3).replace(/^0/, '')
const f2 = (v: number) => v.toFixed(2)
const mph = (v: number) => `${v.toFixed(1)} mph`
const deg = (v: number) => `${v.toFixed(1)}°`

/** key, group, label, definition, lower is better, words at the left and right ends, format */
type Row = [string, string, string, string, boolean | null, string, string, (v: number) => string]
const def = (r: Row): MetricDef => ({ key: r[0], group: r[1], label: r[2], what: r[3], lowerBetter: r[4], left: r[5], right: r[6], fmt: r[7] })

export const METRICS: Record<Role, MetricDef[]> = {
  pitching: ([
    ['era', 'Results', 'ERA', 'Earned runs allowed per nine innings.', true, 'higher', 'lower', f2],
    ['whip', 'Results', 'WHIP', 'Walks and hits allowed per inning.', true, 'higher', 'lower', f2],
    ['avg', 'Results', 'AVG against', 'Hits allowed divided by at-bats.', true, 'higher', 'lower', f3],
    ['slg', 'Results', 'SLG against', 'Total bases allowed divided by at-bats.', true, 'higher', 'lower', f3],
    ['woba', 'Results', 'wOBA against', 'Every way of reaching base, each weighted by how many runs it is worth.', true, 'higher', 'lower', f3],
    ['xera', 'Expected', 'xERA', 'xwOBA put on the ERA scale.', true, 'higher', 'lower', f2],
    ['fip', 'Expected', 'FIP', 'An ERA-style number built only from strikeouts, walks, hit batters and home runs.', true, 'higher', 'lower', f2],
    ['xba', 'Expected', 'xBA', 'The batting average that contact like this usually brings.', true, 'higher', 'lower', f3],
    ['xslg', 'Expected', 'xSLG', 'The slugging that contact like this usually brings.', true, 'higher', 'lower', f3],
    ['xwoba', 'Expected', 'xwOBA', 'How good hitters’ results should have been, from exit speed, launch angle, strikeouts and walks.', true, 'more damage', 'less damage', f3],
    ['kPct', 'Bats missed and control', 'K%', 'Share of batters faced who struck out.', false, 'fewer', 'more', pc],
    ['bbPct', 'Bats missed and control', 'BB%', 'Share of batters faced who walked.', true, 'more walks', 'fewer walks', pc],
    ['kbb', 'Bats missed and control', 'K−BB%', 'Strikeout rate minus walk rate.', false, 'lower', 'higher', pc],
    ['whiff', 'Bats missed and control', 'Whiff%', 'Share of swings against him that missed.', false, 'fewer', 'more', pc],
    ['chase', 'Bats missed and control', 'Chase%', 'Share of his pitches outside the zone that hitters swung at.', false, 'fewer', 'more', pc],
    ['velo', 'Bats missed and control', 'Fastball speed (all types)', 'Average speed of all his fastballs together: four-seamers, sinkers and cutters.', false, 'slower', 'faster', mph],
    ['ev', 'Contact allowed', 'Exit speed', 'Average speed of the ball off hitters’ bats.', true, 'harder', 'softer', mph],
    ['hh', 'Contact allowed', 'Hard-hit%', 'Share of balls in play hit at 95 mph or more.', true, 'more', 'less', pc],
    ['brl', 'Contact allowed', 'Barrel%', 'Share of balls in play hit at the best mix of speed and angle.', true, 'more', 'fewer', pc],
    ['sweet', 'Contact allowed', 'Sweet-spot%', 'Share of balls in play hit at 8 to 32 degrees, the angles that bring the most hits.', true, 'more', 'fewer', pc],
    ['gb', 'Contact allowed', 'Ground ball%', 'Share of balls in play hit on the ground.', null, 'fewer', 'more', pc],
    ['fb', 'Contact allowed', 'Fly ball%', 'Share of balls in play hit in the air, pop-ups not included.', null, 'fewer', 'more', pc],
  ] as Row[]).map(def),
  hitting: ([
    ['avg', 'Results', 'AVG', 'Hits divided by at-bats.', false, 'lower', 'higher', f3],
    ['obp', 'Results', 'OBP', 'How often he reached base.', false, 'lower', 'higher', f3],
    ['slg', 'Results', 'SLG', 'Total bases divided by at-bats.', false, 'lower', 'higher', f3],
    ['ops', 'Results', 'OPS', 'On-base percentage plus slugging.', false, 'lower', 'higher', f3],
    ['iso', 'Results', 'ISO', 'Slugging minus batting average: extra bases only.', false, 'lower', 'higher', f3],
    ['woba', 'Results', 'wOBA', 'Every way of reaching base, each weighted by how many runs it is worth.', false, 'lower', 'higher', f3],
    ['babip', 'Results', 'BABIP', 'Batting average on balls in play, home runs not included.', null, 'lower', 'higher', f3],
    ['xba', 'Expected', 'xBA', 'The batting average that contact like his usually brings.', false, 'lower', 'higher', f3],
    ['xslg', 'Expected', 'xSLG', 'The slugging that contact like his usually brings.', false, 'lower', 'higher', f3],
    ['xiso', 'Expected', 'xISO', 'xSLG minus xBA.', false, 'lower', 'higher', f3],
    ['xwoba', 'Expected', 'xwOBA', 'How good his results should have been, from exit speed, launch angle, strikeouts and walks.', false, 'lower', 'higher', f3],
    ['ev', 'Contact', 'Exit speed', 'Average speed of the ball off his bat.', false, 'softer', 'harder', mph],
    ['maxEv', 'Contact', 'Hardest hit', 'His hardest-hit ball of the season.', false, 'softer', 'harder', mph],
    ['hh', 'Contact', 'Hard-hit%', 'Share of balls in play hit at 95 mph or more.', false, 'less', 'more', pc],
    ['brl', 'Contact', 'Barrel%', 'Share of balls in play hit at the best mix of speed and angle.', false, 'fewer', 'more', pc],
    ['sweet', 'Contact', 'Sweet-spot%', 'Share of balls in play hit at 8 to 32 degrees, the angles that bring the most hits.', false, 'fewer', 'more', pc],
    ['kPct', 'Plate discipline', 'K%', 'Share of plate appearances that ended in a strikeout.', true, 'more strikeouts', 'fewer strikeouts', pc],
    ['bbPct', 'Plate discipline', 'BB%', 'Share of plate appearances that ended in a walk.', false, 'fewer', 'more', pc],
    ['whiff', 'Plate discipline', 'Whiff%', 'Share of his swings that missed.', true, 'more misses', 'fewer misses', pc],
    ['chase', 'Plate discipline', 'Chase%', 'Share of pitches outside the zone he swung at.', true, 'more chases', 'fewer chases', pc],
    ['batSpeed', 'Bat, legs and glove', 'Bat speed', 'Average speed of the bat on his full swings.', false, 'slower', 'faster', mph],
    ['squared', 'Bat, legs and glove', 'Squared-up per swing', 'Share of all his full swings, misses included, that got at least 80% of the most exit speed possible (Baseball Savant).', false, 'fewer', 'more', pc],
    ['sprint', 'Bat, legs and glove', 'Sprint speed', 'Feet per second on his fastest runs.', false, 'slower', 'faster', (v: number) => `${v.toFixed(1)} ft/s`],
    ['oaa', 'Bat, legs and glove', 'Outs above average', 'Outs made in the field compared with an average fielder given the same chances.', false, 'fewer', 'more', (v: number) => (v > 0 ? `+${v}` : String(v).replace('-', '−'))],
    ['angle', 'Where he hits it', 'Launch angle', 'Average angle of the ball off his bat.', null, 'lower', 'higher', deg],
    ['gb', 'Where he hits it', 'Ground ball%', 'Share of balls in play hit on the ground.', null, 'fewer', 'more', pc],
    ['ld', 'Where he hits it', 'Line drive%', 'Share of balls in play hit on a line.', null, 'fewer', 'more', pc],
    ['fb', 'Where he hits it', 'Fly ball%', 'Share of balls in play hit in the air, pop-ups not included.', null, 'fewer', 'more', pc],
    ['pull', 'Where he hits it', 'Pull%', 'Share of balls in play hit to his pull side.', null, 'fewer', 'more', pc],
    ['oppo', 'Where he hits it', 'Opposite field%', 'Share of balls in play hit the other way.', null, 'fewer', 'more', pc],
  ] as Row[]).map(def),
}

/** The twelve shown first on the Snapshot, in order; the first three are drawn bigger. One that was not measured gives its place to the next that was. */
export const TOP12: Record<Role, string[]> = {
  pitching: ['era', 'xera', 'fip', 'kPct', 'bbPct', 'whiff', 'chase', 'velo', 'xwoba', 'hh', 'brl', 'gb'],
  hitting: ['ops', 'xwoba', 'xba', 'xslg', 'brl', 'hh', 'batSpeed', 'kPct', 'bbPct', 'chase', 'sprint', 'oaa'],
}
export const STAND_IN = ['ev', 'maxEv', 'sweet', 'kbb', 'whiff', 'whip', 'squared', 'angle', 'fb', 'ld']

/** What happened beside what the contact usually brings. */
export const PAIRS: Record<Role, { label: string; real: string; exp: string; expLabel: string; fmt: (v: number) => string }[]> = {
  pitching: [
    { label: 'AVG', real: 'avg', exp: 'xba', expLabel: 'xBA', fmt: f3 }, { label: 'SLG', real: 'slg', exp: 'xslg', expLabel: 'xSLG', fmt: f3 },
    { label: 'wOBA', real: 'woba', exp: 'xwoba', expLabel: 'xwOBA', fmt: f3 }, { label: 'ERA', real: 'era', exp: 'xera', expLabel: 'xERA', fmt: f2 },
  ],
  hitting: [
    { label: 'AVG', real: 'avg', exp: 'xba', expLabel: 'xBA', fmt: f3 }, { label: 'SLG', real: 'slg', exp: 'xslg', expLabel: 'xSLG', fmt: f3 },
    { label: 'ISO', real: 'iso', exp: 'xiso', expLabel: 'xISO', fmt: f3 }, { label: 'wOBA', real: 'woba', exp: 'xwoba', expLabel: 'xwOBA', fmt: f3 },
  ],
}
