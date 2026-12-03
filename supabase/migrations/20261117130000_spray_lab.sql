-- Spray Lab (/mlb/lab/spray): three tables behind "where xwOBA is wrong". Run this file yourself in the Supabase SQL editor. Additive only: it creates three tables and four indexes and changes nothing that exists.
--
-- Why a spray-aware stat: Statcast's xwOBA is built from exit velocity and launch angle and does not use the direction a ball was hit, so a pulled fly ball and the same ball hit to centre score the same.
-- sxwOBA adds spray direction (and the batter's side); "spray gap" is sxwOBA minus xwOBA. Nothing is published until the model beats xwOBA out of sample (see mlb_sxwoba_model.beats_xwoba).
--
-- Ownership, one writer per table:
--   mlb_batted_balls          scripts/build_mlb_batted_balls.py   (Baseball Savant Statcast Search CSV, regular season 2023 onward, backfill in date chunks then a nightly append)
--   mlb_sxwoba_model          scripts/build_sxwoba.py             (trains the model, records the error and the hitter-level test, one row per version)
--   mlb_hitter_spray_season   scripts/build_sxwoba.py             (per batter x season aggregates written with the model run)
--
-- Spray angle: atan2(hc_x - 126.5, 199.0 - hc_y) in degrees. The origin (126.5, 199.0) is the Contact Lab's (scripts/build_contact_profile.py), calibrated so mirrored righty and lefty pull
-- rates match. The raw angle is positive toward the right-field side of the field. Right-handed hitters pull toward left field, so the raw angle is NEGATED for them: spray_angle_pull is positive when a ball is PULLED, for both hands.
-- (Checked on 2025 Statcast: right-handed home runs average hc_x 101, left field; left-handed average 165, right field.)

-- 1. One row per ball in play. A ball counts when type = 'X' and hc_x, hc_y, launch_speed, launch_angle and woba_denom are all present (launch_speed is also set on foul balls, so it cannot define a batted ball).
create table if not exists mlb_batted_balls (
  game_pk          bigint       not null,
  at_bat_number    smallint     not null,
  pitch_number     smallint     not null,
  game_date        date         not null,
  season           smallint     not null,
  batter_id        int          not null,
  pitcher_id       int          not null,
  stand            char(1)      not null,             -- the side he batted from on this ball ('L' or 'R'; a switch hitter is the side he used)
  p_throws         char(1),
  home_team        text         not null,             -- Savant club code: the park the ball was hit in
  bat_team         text,                              -- home_team when inning_topbot is Bot, else away_team
  events           text,                              -- Savant events: single, home_run, field_out, ... as written
  bb_type          text         not null,             -- ground_ball | line_drive | fly_ball | popup
  launch_speed     real         not null,             -- exit velocity, mph
  launch_angle     real         not null,             -- degrees
  hc_x             real         not null,             -- Savant hit coordinates (plot units)
  hc_y             real         not null,
  spray_angle_pull real         not null,             -- degrees, positive = pulled, for both hands (see the top of this file)
  xwoba            real,                              -- estimated_woba_using_speedangle
  woba_value       real         not null,
  woba_denom       real         not null,
  updated_at       timestamptz  not null default now(),
  primary key (game_pk, at_bat_number, pitch_number)
);
create index if not exists idx_mlb_bb_season_batter on mlb_batted_balls (season, batter_id);
create index if not exists idx_mlb_bb_season_date   on mlb_batted_balls (season, game_date);

-- 2. One row per model version: what it was trained and tested on, and how it did. published stays false unless the model beats xwOBA on the held-out hitter test.
create table if not exists mlb_sxwoba_model (
  version         text         primary key,           -- e.g. knn-v1
  algorithm       text         not null,              -- knn | lightgbm
  features        text[]       not null,
  train_seasons   int[]        not null,
  test_season     int          not null,
  n_train         int          not null,
  n_test          int          not null,
  rmse_sxwoba     real,                               -- ball level, against woba_value on the test balls
  rmse_xwoba      real,                               -- the same balls, estimated_woba_using_speedangle
  r_sxwoba_next   real,                               -- hitter level: last season's sxwOBA against this season's wOBA
  r_xwoba_next    real,                               -- hitter level: last season's xwOBA against this season's wOBA
  n_hitters       int,
  beats_xwoba     boolean      not null default false,
  published       boolean      not null default false,
  params          jsonb,
  created_at      timestamptz  not null default now()
);

-- 3. One row per batter x season. Columns are null (and sample_flag says why) under the minimums: 150 batted balls for the full row, 40 pulled fly balls and line drives for the wall-scraper fields, 20 pulled grounders for the grounder tax.
create table if not exists mlb_hitter_spray_season (
  season               smallint     not null,
  batter_id            int          not null,
  name                 text,
  team                 text,
  bbe                  int          not null,
  sample_flag          text         not null check (sample_flag in ('ok', 'small_bbe', 'few_pull_fly_line')),
  model_version        text         references mlb_sxwoba_model (version),
  woba                 real,
  xwoba                real,
  sxwoba               real,
  spray_gap            real,                           -- sxwoba minus xwoba
  pull_fly_line_rate   real,                           -- fly balls and line drives pulled beyond 15 degrees, per batted ball (the Contact Lab's pull_air also counts popups, so this is named differently)
  n_pull_fly_line      int,
  wall_scraper_rate    real,                           -- pulled fly ball or line drive, 95-105 mph, 20-35 degrees, per batted ball
  n_wall_scraper       int,
  wall_scraper_gain    real,                           -- sum of (sxwoba - xwoba) over his wall-scrapers, per batted ball
  grounder_tax         real,                           -- mean of (woba_value - xwoba) over pulled grounders, signed: negative is a cost
  n_pulled_gb          int,
  net_pull_value       real,                           -- wall_scraper_gain + grounder_tax (both per batted ball)
  ev90                 real,                           -- 90th-percentile exit velocity, mph
  power_tier           smallint     check (power_tier between 1 and 4),   -- quartile of ev90 within the season among hitters with 150+ batted balls; 4 = hardest
  updated_at           timestamptz  not null default now(),
  primary key (season, batter_id)
);
create index if not exists idx_spray_season_gap on mlb_hitter_spray_season (season, spray_gap);
