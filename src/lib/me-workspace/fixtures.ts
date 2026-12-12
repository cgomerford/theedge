// src/lib/me-workspace/fixtures.ts
//
// PREVIEW DATA ONLY. Typed mock content for the three My x9Lab desk modes, so the mode switcher and
// the 390px layout can be reviewed in any month. It must never reach a normal visitor:
//   - only src/app/me/page.tsx imports it, and only when previewAllowed (next dev, or an admin with ?preview=)
//   - every card it feeds is badged "Preview data" by the shell
//   - names are fictional; no number here describes a real player or club
// Dates are built relative to `today` so countdowns always read sensibly.
// The Trade-chip exposure, Rumor velocity, Rule 5 & 40-man exposure and Offseason grade cards
// exist ONLY here until a real data source is built (George, 2026-12-08: "fixture preview only").

import type { ModeContent, SeasonalMode } from './types'

const addDays = (iso: string, n: number) => {
  const d = new Date(`${iso}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

export function buildFixtures(today: string): Record<SeasonalMode, ModeContent> {
  const roster = {
    id: 'roster',
    label: 'Followed roster',
    value: '14 players · 3 clubs',
    brief: '9 pitchers and 5 hitters you follow, plus 3 clubs.',
    method: 'Count of active follows · Free plan holds 15 players and 3 clubs',
    bar: { pct: 93, tone: 'orange' as const },
    href: '#players',
  }

  return {
    in_season: {
      kpis: [
        roster,
        {
          id: 'process',
          label: 'Process pulse',
          value: '4 up · 2 down',
          brief: '4 follows are making better contact over their last 15 games; 2 are making worse.',
          method: 'xwOBA on contact, last 15 G vs season · R(n) = n / (n + 50 BBE) · moves under R 0.2 are left out',
          bar: { pct: 67, tone: 'orange' },
          href: '#trends',
        },
        {
          id: 'signals',
          label: 'Active signals',
          value: '6',
          brief: '6 watch rules fired in the last 14 days; 2 need a look today.',
          method: '2 Critical · 3 Analytical · 1 Routine · watch_alerts, last 14 days',
          bar: null,
          href: '#alerts',
        },
        {
          id: 'pctile',
          label: 'Regressed MLB percentile',
          value: '64th',
          brief: 'Your follows average the 64th percentile once small samples are pulled toward league average.',
          method: 'Mean of Savant percentiles across 11 qualified follows, each shrunk by R(n) toward the 50th',
          bar: { pct: 64, tone: 'stone' },
          href: '/me/compare',
        },
      ],
      schedule: {
        title: 'On the schedule',
        sub: "Today's followed probables & lineups",
        emptyNote: 'None of your follows play today.',
        items: [
          { id: 'g1', date: today, kind: 'game', title: 'R. Alcantar (SP) · 7:05 pm', detail: 'Probable confirmed · lineup posted, 3 LHB in top 5', href: null },
          { id: 'g2', date: today, kind: 'game', title: 'D. Okafor (CF) · 7:10 pm', detail: 'Lineup confirmed · batting 2nd vs RHP', href: null },
          { id: 'g3', date: today, kind: 'game', title: 'T. Varga (SP) · 9:40 pm', detail: 'Probable · lineup not yet posted', href: null },
        ],
        foot: 'Lineups refresh every 15 minutes until first pitch.',
      },
    },

    trade_deadline: {
      kpis: [
        roster,
        {
          id: 'chips',
          label: 'Trade-chip exposure',
          value: '5 of 14',
          brief: '5 follows play for clubs more than 8 games out of a playoff spot.',
          method: 'Follows on clubs > 8 GB of the final wild card on the day · standings from MLB Stats API',
          bar: { pct: 36, tone: 'stone' },
          href: '#players',
        },
        {
          id: 'rumors',
          label: 'Rumor velocity',
          value: '11 reports · 7d',
          brief: '11 reported trade links for your follows this week, up from 4 the week before.',
          method: 'Count of reported links per 7 days · sourced reports only, duplicates merged',
          bar: null,
          href: '#alerts',
        },
        {
          id: 'fortyman',
          label: 'Club 40-man open spots',
          value: '2',
          brief: 'Your first followed club has 2 open 40-man spots before the deadline.',
          method: '40-man roster count vs 40 · MLB Stats API roster type 40Man',
          bar: { pct: 5, tone: 'blue' },
          href: '#teams',
        },
      ],
      schedule: {
        title: 'Deadline week',
        sub: 'Next 7 days of matchups & the deadline countdown',
        emptyNote: 'No followed games in the next 7 days.',
        items: [
          { id: 'dl', date: addDays(today, 9), kind: 'countdown', title: 'Trade deadline', detail: '6:00 pm ET', href: null },
          { id: 'm1', date: addDays(today, 1), kind: 'game', title: 'Club A vs top-5 offence (3 games)', detail: 'Opponents: 118 wRC+ vs RHP over 30 G · hardest stretch of the month', href: null },
          { id: 'm2', date: addDays(today, 4), kind: 'game', title: 'Club A at bottom-10 offence (4 games)', detail: 'Opponents: 89 wRC+ vs RHP over 30 G', href: null },
        ],
        foot: 'Matchup difficulty = opponent wRC+ over their last 30 games, by the hand your follows throw.',
      },
    },

    offseason_lockout: {
      kpis: [
        roster,
        {
          id: 'rule5',
          label: 'Rule 5 & 40-man exposure',
          value: '3 prospects',
          brief: '3 followed prospects are Rule 5 eligible and not on a 40-man roster.',
          method: 'Eligibility from signing age and years of service · 40-man status from MLB Stats API',
          bar: null,
          href: '#players',
        },
        {
          id: 'moves',
          label: '30-day roster moves',
          value: '9',
          brief: '9 transactions touched your clubs and follows in the last 30 days.',
          method: 'Trades, signings, DFAs, releases and IL moves · MLB Stats API transactions',
          bar: null,
          href: '#alerts',
        },
        {
          id: 'grade',
          label: 'Offseason grade / WAR',
          value: 'B+ · +3.1 WAR',
          brief: 'Players your first club brought in posted 3.1 more WAR last season than those who left.',
          method: 'Sum of last-season WAR in minus out · grade bands set across the 30 clubs',
          bar: { pct: 74, tone: 'orange' },
          href: '#teams',
        },
      ],
      schedule: {
        title: 'Key offseason dates',
        sub: 'Deadlines & countdown to spring',
        emptyNote: 'No offseason deadlines on file.',
        items: [
          { id: 'r5', date: addDays(today, 3), kind: 'deadline', title: 'Rule 5 Draft', detail: 'Winter Meetings, final day', href: null },
          { id: 'arb', date: addDays(today, 38), kind: 'deadline', title: 'Arbitration figures exchanged', detail: 'Clubs and players file salary numbers', href: null },
          { id: 'pc', date: addDays(today, 68), kind: 'countdown', title: 'Pitchers & catchers report', detail: 'Spring training camps open', href: null },
        ],
        foot: 'Minor league signings continue through the winter and appear under 30-day roster moves.',
      },
    },
  }
}
