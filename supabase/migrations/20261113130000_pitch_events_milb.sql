-- pitch_events_milb: one slim row per tracked minor-league or exhibition pitch, so the "Why the results" breakdown (platoon, location, count mix, velocity, extension, arm angle) can be built for
-- Triple-A, the Florida State League, Spring Training and the Arizona Fall League the same way it is for MLB. The importer used to fold batter side, count and zone into aggregates and throw the rows
-- away, which is why the breakdown was MLB-only. Only counted values are stored; a column Savant (or the MLB Stats API for the AFL) does not carry for a level stays NULL (never filled in).
--
-- Single writer: scripts/import-milb-pitch-shape.ts (src/lib/milb-shape/importer.ts). Run this file yourself in the Supabase SQL editor before the importer is run.
--
--   level         aaa | fsl | st | afl (same codes as pitch_shape_*_milb)
--   season        calendar year of game_date
--   stand / p_throws   batter side and pitcher hand ('L' or 'R'; switch hitters as the side they batted)
--   zone          Savant zone 1-9 inside the rulebook zone, 11-14 outside; NULL when the pitch was not tracked
--   swing / whiff booleans worked out from the pitch description so the description text is not stored
--   delta_run_exp runs for the BATTING side on the pitch (NULL for the AFL: the Stats API has no run values)
--   woba_denom / woba_value / estimated_woba   plate-appearance results on the pitch that ended it (estimated_woba NULL for Spring Training and the AFL)
create table if not exists pitch_events_milb (
  level          text         not null check (level in ('aaa', 'fsl', 'afl', 'st')),
  season         smallint     not null,
  game_pk        bigint       not null,
  at_bat_number  smallint     not null,
  pitch_number   smallint     not null,
  game_date      date         not null,
  pitcher_id     int          not null,
  p_throws       char(1),
  pitch_type     text,
  stand          char(1),
  balls          smallint,
  strikes        smallint,
  zone           smallint,
  swing          boolean,
  whiff          boolean,
  release_speed  numeric,
  release_extension numeric,
  arm_angle      numeric,
  pfx_x          numeric,
  pfx_z          numeric,
  delta_run_exp  numeric,
  woba_denom     smallint,
  woba_value     numeric,
  estimated_woba numeric,
  primary key (level, game_pk, at_bat_number, pitch_number)
);
create index if not exists idx_pitch_events_milb_pitcher on pitch_events_milb (level, season, pitcher_id, pitch_type);
create index if not exists idx_pitch_events_milb_type on pitch_events_milb (level, season, pitch_type, p_throws);
