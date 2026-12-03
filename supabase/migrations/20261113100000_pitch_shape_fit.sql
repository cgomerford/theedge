-- Like-for-like baseline for the Pitch Shape Lab: what pitches of the same type and hand, with a similar ride and run AND a similar velocity and arm angle, have produced.
-- The old comparison used ride and run alone, so a pitch whose ride is what hitters expect from its arm slot (and whose velocity sits below the league's) read as "below its shape".
-- Nothing here is computed in a render path: scripts/build_pitch_shape_fit.py (via .github/workflows/shape-fit.yml) writes both tables and pages read the rows.
--
-- Single writer of both tables: scripts/build_pitch_shape_fit.py. Run this file yourself in the Supabase SQL editor before the first run of the script.
--
-- pitch_shape_expected_movement: the one model. For each season x pitch type x hand a weighted least-squares fit of average ride (IVB) and run (HB, arm-side positive, left-handers flipped) on arm angle and velocity
--   across pitchers (weight = pitches thrown):   ivb = b0 + b_slot * arm_angle + b_velo * mph    and the same for hb.  sd_* is the spread of pitchers around the fit (inches); n is the number of pitcher rows.
--   Where arm angle is unavailable for a level the script fits on velocity alone and records has_slot = false (the adjustment is skipped, never guessed).
create table if not exists pitch_shape_expected_movement (
  season      int          not null,
  level       text         not null default 'mlb',
  pitch_type  text         not null,
  p_throws    char(1)      not null,
  has_slot    boolean      not null,
  n           int          not null,   -- pitcher rows in the fit
  b0_ivb      numeric      not null,
  b_slot_ivb  numeric,
  b_velo_ivb  numeric      not null,
  sd_ivb      numeric      not null,
  b0_hb       numeric      not null,
  b_slot_hb   numeric,
  b_velo_hb   numeric      not null,
  sd_hb       numeric      not null,
  updated_at  timestamptz  not null default now(),
  primary key (season, level, pitch_type, p_throws)
);

-- pitch_shape_pitch_fit: one row per pitcher x pitch type x season x level.
--   Baseline (Phase 1)   the matched cohort and what it produced, in the lab's own units (runs saved per 100 pitches, positive is better for the pitcher):
--     baseline_level      0 = tightest match; each higher number is the next documented widening (see the script's LADDER); null when no level reached the minimum sample
--     baseline_label      plain-English description of the bands used, shown nowhere yet
--     cohort_pitchers / cohort_rv_n / cohort_swings   the sample behind the baseline (the pitcher himself is left out)
--     cohort_runs100 / cohort_whiff / league_runs100   what the cohort produced and the league average for the pitch type and hand
--     shape_saved         league_runs100 - cohort_runs100: what pitches like his have produced. Feeds the Shape Score.
--     own_saved           league_runs100 - his own runs100 (null under 300 run-value pitches)
--     gap                 own_saved - shape_saved: positive means his results are better than pitches like his have produced
--     score               1 to 99 percentile of shape_saved among that season, type, hand and level
--     old_shape_saved, old_gap, old_score   the same three from the old ride/run-only cohort, built from the same pitcher rows so the two can be compared like for like
--     ivb_vs_exp, hb_vs_exp   his ride and run minus what the expected-movement fit gives for his arm angle and velocity (inches)
--   Reserved for later phases (written NULL until their phase ships): location fit, the gap parts, the cause label, shrinkage and velocity versus his own prior season.
create table if not exists pitch_shape_pitch_fit (
  season           int          not null,
  level            text         not null default 'mlb',
  pitcher_id       int          not null,
  pitch_type       text         not null,
  p_throws         char(1)      not null,
  n_pitches        int          not null,
  velo             numeric,
  slot             numeric,
  ivb              numeric,
  hb               numeric,
  has_slot         boolean      not null,
  exp_ivb          numeric,
  exp_hb           numeric,
  ivb_vs_exp       numeric,
  hb_vs_exp        numeric,
  baseline_level   int,
  baseline_label   text,
  cohort_pitchers  int,
  cohort_rv_n      int,
  cohort_swings    int,
  cohort_runs100   numeric,
  cohort_whiff     numeric,
  league_runs100   numeric,
  shape_saved      numeric,
  own_saved        numeric,
  gap              numeric,
  score            int,
  old_shape_saved  numeric,
  old_gap          numeric,
  old_score        int,
  -- phase 2: shape and location fit
  loc_expected_saved  numeric,
  loc_best_saved      numeric,
  aim_high_share      numeric,
  aim_zone_share      numeric,
  aim_heart_share     numeric,
  scatter             numeric,
  -- phase 3: the gap split into parts that sum to the total
  gap_velo_slot       numeric,
  gap_aim             numeric,
  gap_scatter         numeric,
  gap_usage_count     numeric,
  gap_platoon         numeric,
  gap_unexplained     numeric,
  gap_shrunk          numeric,
  shrink_weight       numeric,
  velo_vs_prior       numeric,
  -- phase 4: why the results sit where they do (wrong_target, underused, velocity_down, command, unexplained, results_above_shape)
  cause               text,
  updated_at       timestamptz  not null default now(),
  primary key (season, level, pitcher_id, pitch_type)
);
create index if not exists idx_pitch_shape_pitch_fit_type on pitch_shape_pitch_fit (season, level, pitch_type, p_throws);
