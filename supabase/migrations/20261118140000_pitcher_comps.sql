-- pitcher_comps: "who is he similar to" for the Pitching Lab's Similar pitchers tab. One row per pitcher x season x rank: the ten pitchers (same throwing hand) whose arm angle, release point, extension and
-- pitch-by-pitch speed, shape, spin and location are nearest his (including how often each pitch is thrown), with the numbers behind the match so the page and the PNG card show WHY, not just a score. Run this file yourself in the Supabase SQL editor.
-- Additive only: one table.
--
-- `detail.groups` holds the distance in each of four groups (delivery, shape, location, mix); smaller is nearer.
-- Single writer: scripts/build_pitcher_comps.py (.github/workflows to follow). Inputs: pitch_shape_pitcher (season x pitcher x pitch type: speed, ride, run, arm angle, zone and chase counts; writer
-- build_pitch_shape_pitcher.py) and pitch_shape_monthly (release point, extension, spin and mean location by month; writer build_pitch_shape_monthly.py). No pitch_events scan and no Savant fetch.
--
--   rank 0      the pitcher himself: `detail` holds his own measures (arm angle, release point, extension, each pitch's usage, speed, ride, run, spin, location, whiffs, chase), so the page needs one table.
--   rank 1..10  the nearest pitchers, nearest first. `dist` is the weighted distance (smaller is nearer); `score` is a 0-100 ranking aid worked out from it (NOT a percentage of anything real).
--   detail      jsonb: for a comp, the same measures for HIS side plus per-pitch matches (same pitch type only: a slider matches a slider) with each difference, and `coverage`, the share of the target's usage
--               his pitch types match. Physical measures only: results (whiffs, chase) are carried beside the match for display and are NOT part of the distance.
create table if not exists pitcher_comps (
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
  primary key (season, pitcher_id, rank)
);
create index if not exists idx_pitcher_comps_comp on pitcher_comps (season, comp_id);
