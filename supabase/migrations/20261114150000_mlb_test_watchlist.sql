-- The MLB test home screen: a short list of players worth a look at every level, in named buckets, rebuilt nightly. Run this file yourself in the Supabase SQL editor before
-- scripts/build_mlb_test_watchlist.py is run. Additive only: one new table.
--
-- Single writer: scripts/build_mlb_test_watchlist.py (reads milb_pa, player_mlb_outcome, the MLB Stats API league totals and birth dates). It REPLACES the whole table each run, so a player who stops
-- qualifying disappears. The bucket rules are written out at the top of that script and in src/lib/mlb-test/config.ts (WATCH) so the page prints the same words.
--
--   bucket    beats_better_arms | standing_out | young_for_level | power_and_contact | process_ahead_of_results   (the same names for pitchers; the page words them for each role)
--   role      bat (hitters) or pitch (pitchers)
--   edge      OPS (or OPS against, flipped) against the league average at that level and season, as a fraction: 0.18 = 18% better than the average player
--   rank      1 = first in the bucket at that level
create table if not exists mlb_test_watchlist (
  bucket       text         not null check (bucket in ('beats_better_arms', 'standing_out', 'young_for_level', 'power_and_contact', 'process_ahead_of_results')),
  level        text         not null check (level in ('aaa', 'aa', 'higha', 'a', 'fsl')),
  role         text         not null check (role in ('bat', 'pitch')),
  rank         smallint     not null,
  player_id    int          not null,
  full_name    text,
  season       smallint     not null,
  age          numeric,                            -- on July 1 of the season; numeric comes back as a string: Number() it
  sample       int          not null,              -- plate appearances (hitters) or batters faced (pitchers) at this level this season
  edge         numeric,
  iso_edge     numeric,                            -- hitters only: isolated power against the league's, as a fraction above (+) or below (-)
  k_pct        numeric,
  bb_pct       numeric,
  vs_mlb_sample int,                               -- plate appearances against opponents who went on to regular major-league careers
  vs_mlb_obp   numeric,
  overall_obp  numeric,
  opp_index    numeric,                            -- average opponent group, 0 (never reached the majors) to 4 (star)
  mlb_tier     text,                               -- his own major-league group so far
  mlb_sample   int,
  reason       text         not null,              -- one plain sentence quoting the figures behind the placement
  updated_at   timestamptz  not null default now(),
  primary key (bucket, level, role, player_id)
);
create index if not exists idx_mlb_test_watchlist_level on mlb_test_watchlist (role, level, bucket, rank);
