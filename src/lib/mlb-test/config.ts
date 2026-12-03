// src/lib/mlb-test/config.ts
//
// The one place the MLB test's thresholds and labels live, so they can be tuned and quoted in the method note. Nothing here is a model fit: each is a plain rule written out.
// (The tier thresholds themselves are in scripts/build_player_mlb_outcome.py, TIER_RULES, and are stored word for word on every player_mlb_outcome row.)

export const TIERS = ['not_reached', 'brief', 'regular', 'established', 'star'] as const
export type Tier = (typeof TIERS)[number]

export const TIER_LABEL: Record<Tier, string> = {
  not_reached: 'Has not reached the majors',
  brief: 'Reached the majors briefly',
  regular: 'Regular major leaguer',
  established: 'Established major leaguer',
  star: 'Star',
}
/** One-line plain meaning shown under each tier. The exact thresholds come from the data (tier_rule). */
export const TIER_SHORT: Record<Tier, string> = {
  not_reached: 'no major-league games so far',
  brief: 'a short stay (under 200 PA or 50 innings)',
  regular: 'a real major-league career so far',
  established: '1,500+ PA or 300+ innings, at a league-average rate or better',
  star: '1,500+ PA or 300+ innings, well better than average',
}
/** Opponents in these tiers count as "major-league level" for the headline split. */
export const MLB_LEVEL: readonly Tier[] = ['regular', 'established', 'star']
/** The opponent index: 0 for not reached up to 4 for star, averaged over his plate appearances. */
export const TIER_SCORE: Record<Tier, number> = { not_reached: 0, brief: 1, regular: 2, established: 3, star: 4 }

/** Below this many plate appearances (or batters faced) a split is shown but tagged "small sample", never as a verdict. A stand-in until stat_reliability is filled. */
export const MIN_SPLIT_PA = 50
/** A rate against major-league-level opposition counts as "held" within this of his overall rate (on-base percentage) and as "fell away" when it is lower by more than FELL_AWAY. */
export const HELD_WITHIN = 0.02
export const FELL_AWAY = 0.03

export const LEVEL_LABEL: Record<string, string> = { aaa: 'Triple-A', fsl: 'Florida State League', aa: 'Double-A', higha: 'High-A', a: 'Single-A' }

/** "Throws like a major leaguer": an opposing pitcher's main pitch is matched to the nearest major-league pitcher's average pitch of the same type and hand, on speed, ride, run and arm angle only
 *  (src/lib/milb-shape/closest.ts; no results go in). A match within this many standard-deviation units counts as "close". A stand-in to tune by eye: about 1.5 means within roughly a
 *  mile an hour and a couple of inches of movement of a real major leaguer's pitch. */
export const MLB_LIKE_DISTANCE = 1.5
/** A pitcher needs this many tracked pitches of his main type at a level to be matched, and a major leaguer this many to be a comparison. */
export const MIN_SHAPE_PITCHES = 100
export const MIN_MLB_POOL_PITCHES = 200

/** The thresholds behind "The read" (src/lib/mlb-test/read.ts). Written out so they can be tuned and quoted in the method note. "Edge" is how much better than the average player at the level
 *  (hitters: relative OPS minus 1; pitchers: 1 minus relative OPS against). */
export const READ = {
  /** plate appearances (or batters faced) at one level before that level's relative OPS is read */
  minLevelPa: 200,
  /** an edge at least this big, over a real sample, counts as standing out (0.10 = 10% better than the average player) */
  strongEdge: 0.10,
  /** major-league sample before his major-league results are read, and the edge that counts as holding up (a little below average is allowed: -0.05) */
  mlbEnough: 200,
  mlbOk: -0.05,
  /** plate appearances against major-league-level opponents before the held / fell away tag is shown in the read */
  minVsMlbPa: 50,
  /** a strikeout-rate move this big (in points of rate) between his top minor-league level and the majors is called out */
  kJump: 0.04,
  /** power: isolated power (SLG minus AVG) against the league's at the same level. A fall of this much in the ratio from one level to the next higher one (1.60 down to 1.30) is called out as power fading as the pitching got better. */
  powerDrop: 0.30,
  /** a ground-ball rate that rises by this much (in points of rate) from one level to the next, over at least minBip balls in play at each, is called out */
  gbRise: 0.06,
  minBip: 100,
} as const

/** The home-screen watchlist (scripts/build_mlb_test_watchlist.py builds it nightly; these are the same rules in words, printed on the page). */
export const WATCH_BUCKETS = ['beats_better_arms', 'standing_out', 'young_for_level', 'power_and_contact', 'process_ahead_of_results'] as const
export type WatchBucket = (typeof WATCH_BUCKETS)[number]
export const WATCH: Record<WatchBucket, { bat: { title: string; rule: string }; pitch: { title: string; rule: string } }> = {
  beats_better_arms: {
    bat: { title: 'Holding up against better pitching', rule: 'At least 60 PA against pitchers who went on to regular major-league careers, on-base percentage there no more than .010 under his overall, and 10% or more better than the average hitter at the level.' },
    pitch: { title: 'Holding up against better hitting', rule: 'At least 60 batters faced who went on to regular major-league careers, on-base percentage against them no more than .010 over his overall, and 10% or more better than the average pitcher at the level.' },
  },
  standing_out: {
    bat: { title: 'Standing out, not yet established', rule: '20% or more better than the average hitter at the level over 300+ PA, with no major-league time or only a short stay.' },
    pitch: { title: 'Standing out, not yet established', rule: '20% or more better than the average pitcher at the level over 250+ batters faced, with no major-league time or only a short stay.' },
  },
  young_for_level: {
    bat: { title: 'Young for the level, and beating it', rule: 'Younger than the usual age for the level (25 at Triple-A, 23 at Double-A, 22 at High-A, 21 at Single-A) and better than the average hitter there.' },
    pitch: { title: 'Young for the level, and beating it', rule: 'Younger than the usual age for the level (25 at Triple-A, 23 at Double-A, 22 at High-A, 21 at Single-A) and better than the average pitcher there.' },
  },
  power_and_contact: {
    bat: { title: 'Power with contact', rule: 'Isolated power 25% or more above the league\'s with a strikeout rate at least 2 points better than the league\'s, over 250+ PA.' },
    pitch: { title: 'Misses bats without the walks', rule: 'A strikeout rate at least 6 points above the league\'s with a walk rate no higher than the league\'s.' },
  },
  process_ahead_of_results: {
    bat: { title: 'Plate discipline ahead of the results', rule: 'Strikeouts and walks at least 6 points better than the league\'s combined, but OPS less than 3% above the league average. The results may not yet reflect how he is hitting.' },
    pitch: { title: 'Strikeouts and walks ahead of the results', rule: 'Strikeouts minus walks at least 8 points better than the league\'s, but OPS against less than 3% better than the league average. The results may not yet reflect how he is pitching.' },
  },
}
