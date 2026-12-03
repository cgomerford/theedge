-- pitcher_comps_milb: the Similar pitchers tab for MINOR-LEAGUE pitchers. One row per level x season x pitcher x rank: the ten MLB pitchers (same throwing hand, same season) whose pitches are nearest his on the measures his level tracks.
-- Run this file yourself in the Supabase SQL editor. Additive only: one table; pitcher_comps (the MLB table) is untouched.
--
-- Single writer: scripts/build_pitcher_comps.py (the same script as pitcher_comps; it writes this table when run with --milb). Inputs: pitch_shape_pitcher_milb (level x season x pitcher x pitch type; writer scripts/import-milb-pitch-shape.ts)
-- for the minor leaguer, and pitch_shape_pitcher + pitch_shape_monthly for the MLB candidates.
--
-- What a minor-league row can compare: arm angle, usage mix, and each pitch's speed, ride, run and zone rate. The minor-league tables carry no release point, extension, spin or mean plate location, so those are left OUT of the match
-- for him (the MLB table uses them); `detail.partial` says so and the page repeats it. Same row layout as pitcher_comps: rank 0 = the pitcher himself (his own measures), rank 1..10 = the nearest MLB pitchers, nearest first.
-- `comp_id` is an MLB pitcher id. Levels today: aaa (Triple-A) and fsl (Florida State League). Double-A, High-A and the other Single-A leagues have no pitch-shape table yet, so they have no rows, never estimated ones.
create table if not exists pitcher_comps_milb (
  level        text         not null,
  season       smallint     not null,
  pitcher_id   int          not null,
  rank         smallint     not null check (rank between 0 and 10),
  comp_id      int          not null,
  comp_name    text,
  comp_team    text,
  p_throws     char(1),
  score        real,
  dist         real,
  n_pitches    int          not null,
  detail       jsonb        not null,
  updated_at   timestamptz  not null default now(),
  primary key (level, season, pitcher_id, rank)
);
