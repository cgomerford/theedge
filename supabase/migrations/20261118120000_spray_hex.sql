-- mlb_spray_hex: the Spray Lab's stadium surface (/mlb/lab/spray). Every ball in play is placed on the field in FEET, grouped into hexagons, and each hexagon keeps counts and sums, so the page reads a few thousand
-- precomputed rows and never touches the 500,000 balls behind them. Run this file yourself in the Supabase SQL editor. Additive only: one table, nothing existing is changed.
--
-- Single writer: scripts/build_spray_hex.py. Input: mlb_batted_balls (scripts/build_mlb_batted_balls.py). Run it after that table is filled.
--
-- Field coordinates (curl/script-verified 2026-11-18 against Statcast's own hit_distance_sc on 2026 balls, n = 433 home runs and 1,361 fly balls in play: median error 1.0 ft and 2.2 ft):
--   x_ft = 2.5 * (hc_x - 125.42)   positive toward right field
--   y_ft = 2.5 * (198.27 - hc_y)   positive toward centre field; home plate is (0, 0)
--   distance = sqrt(x_ft^2 + y_ft^2); the spray angle for the polar view is atan2(x_ft, y_ft), -45 degrees = left-field line, +45 = right-field line.
--   The field is NOT mirrored for left-handed hitters: a right-handed hitter pulls toward negative x (left field), a left-handed hitter toward positive x. stand 'A' = all hitters.
-- Hexagons: pointy-top, circumradius 12 ft, axial coordinates (q, r): cx_ft = 12 * sqrt(3) * (q + r / 2), cy_ft = 12 * 1.5 * r. A ball belongs to the hexagon whose centre is nearest (cube rounding).
--
-- filter  'wall' = fly ball or line drive, 95-105 mph, 20-35 degrees (the balls a closer wall turns into home runs)   'air' = fly ball or line drive (launch angle 10 degrees or more)
--         'hard' = fly ball or line drive at 95 mph or more
-- season  0 = the four seasons together (the default view: more balls per hexagon); otherwise the season.
-- Each row keeps: n balls; n_x of them with a Statcast xwOBA; sum_woba over all n (woba_value, what happened); sum_xwoba over the n_x; n_hr home runs. Mean wOBA = sum_woba / n, mean xwOBA = sum_xwoba / n_x.
-- The page shows a hexagon only with 10 or more balls and says so in the tooltip; smaller hexagons are drawn faint with their n, never hidden or estimated.
create table if not exists mlb_spray_hex (
  season      smallint     not null,
  filter      text         not null check (filter in ('wall', 'air', 'hard')),
  stand       char(1)      not null check (stand in ('A', 'R', 'L')),
  q           smallint     not null,
  r           smallint     not null,
  cx_ft       real         not null,
  cy_ft       real         not null,
  n           int          not null,
  n_x         int          not null,
  sum_woba    real         not null,
  sum_xwoba   real         not null,
  n_hr        int          not null,
  updated_at  timestamptz  not null default now(),
  primary key (season, filter, stand, q, r)
);
