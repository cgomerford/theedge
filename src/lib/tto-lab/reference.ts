// src/lib/tto-lab/reference.ts
//
// Published figures behind the Three True Outcomes Lab's "How it works" tab. Nothing here is measured by us: each block names its source, and the page shows that source beside the chart.
// Where a number is worked out (not quoted), the working is in a function below so it can be checked and tested. Do not mix seasons' run weights.

export const SRC = {
  sabr: { label: 'SABR, The Growth of Three True Outcomes', url: 'https://sabr.org/journal/article/the-growth-of-three-true-outcomes-from-usenet-joke-to-baseball-flashpoint/' },
  guts: { label: 'FanGraphs Guts, wOBA weights', url: 'https://www.fangraphs.com/tools/guts?type=cn' },
  lw: { label: 'FanGraphs Library, Linear Weights (Tom Tango, 2010–15 run expectancy)', url: 'https://library.fangraphs.com/principles/linear-weights' },
  fgTto: { label: 'FanGraphs, Examining Three True Outcome Percentage', url: 'https://community.fangraphs.com/examining-three-true-outcome-percentage/' },
  fgThrough: { label: 'FanGraphs, True Outcome Players Through Time', url: 'https://blogs.fangraphs.com/true-outcome-players-through-time' },
  clutch: { label: 'FanGraphs, The Evolving Link Between Strikeouts and Clutch', url: 'https://blogs.fangraphs.com/the-evolving-link-between-strikeouts-and-clutch' },
  baseRuns: { label: 'FanGraphs, Strikeout Rates, BaseRuns and the Orioles', url: 'https://blogs.fangraphs.com/strikeout-rates-baseruns-and-the-orioles' },
  tango: { label: 'SABR, Tom Tango on the cost of a strikeout', url: 'https://sabr.org/?p=54070' },
  bp: { label: 'Baseball Prospectus, So You’ve Decided to Ban the Shift', url: 'https://www.baseballprospectus.com/news/article/73029/baseball-therapy-so-youve-decided-to-ban-the-shift/' },
} as const

/** League TTO share, (K + BB + HR) / PA, the years SABR gives exact figures for. FanGraphs' own series differs by a few tenths (2015: 30.3% there, 30.7% here), so one source is used throughout. */
export const LEAGUE_TTO: { year: number; v: number }[] = [
  { year: 1920, v: 15.5 }, { year: 2004, v: 28.4 }, { year: 2014, v: 30.3 }, { year: 2015, v: 30.7 }, { year: 2016, v: 32.3 }, { year: 2017, v: 33.5 },
]

/** wOBA weights for 2025 (FanGraphs Guts). A strikeout carries no weight of its own: it is an out. */
export const WOBA_2025 = { bb: 0.691, single: 0.882, hr: 2.037 }

/** Run expectancy, 2010–15 (Tango, via FanGraphs Library): runs the batting side is expected to score from that state to the end of the inning. Columns are 0, 1, 2 outs. */
export const RE: Record<'empty' | 'first' | 'third' | 'loaded', [number, number, number]> = {
  empty: [0.481, 0.254, 0.098],
  first: [0.859, 0.509, 0.224],
  third: [1.350, 0.950, 0.353],
  loaded: [2.292, 1.541, 0.752],
}
export const STATES: { key: keyof typeof RE; label: string; runners: number }[] = [
  { key: 'empty', label: 'Bases empty', runners: 0 },
  { key: 'first', label: 'Runner on first', runners: 1 },
  { key: 'third', label: 'Runner on third', runners: 1 },
  { key: 'loaded', label: 'Bases loaded', runners: 3 },
]

/** Runs lost to the out when a hitter strikes out (an out is an out): the run expectancy after minus before; with two outs the inning ends, so what remains is nothing. */
export const outCost = (s: keyof typeof RE, outs: 0 | 1 | 2): number => (outs === 2 ? 0 : RE[s][outs + 1]) - RE[s][outs]

/** Runs gained by a home run: every runner and the hitter score, the bases empty and the outs unchanged, against what was expected before. */
export const homerGain = (s: keyof typeof RE, runners: number, outs: 0 | 1 | 2): number => runners + 1 + RE.empty[outs] - RE[s][outs]

/** Players named on the page, each figure from the source beside it. */
export const ARCHETYPES: { who: string; line: string; src: keyof typeof SRC }[] = [
  { who: 'Babe Ruth, 1920', line: '46.1% TTO share in a league at 15.5%', src: 'sabr' },
  { who: 'Joey Gallo, 2017', line: '58.6% TTO share, a record at the time (Jack Cust: 58.2% in 2007)', src: 'sabr' },
  { who: 'Aaron Judge, 2017', line: '57.1% TTO share, 52 home runs, 208 strikeouts, second in the MVP vote', src: 'sabr' },
  { who: 'Rob Deer, career', line: '49.7% TTO share, wRC+ 109 (9% better than a league-average hitter)', src: 'fgThrough' },
  { who: 'Jim Thome, career', line: 'wRC+ 145 and 12 seasons at 45%+ TTO share, the most of any hitter in that study', src: 'fgThrough' },
]
