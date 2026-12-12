-- scripts/sql/create_league_pitch_seq_gcp.sql
--
-- Every MLB regular-season pitch in thrown order, for the Sequencing Lab's at-bat builder (George, 2026-12-08): choose pitch 1 (type,
-- 17-zone, result) and see what the league threw next in the same count, hand and hitter side; keep choosing and see the real at-bats
-- that went that way, with their results and video. GCP Cloud SQL (x9lab-db).
--
-- ONE WRITER for both tables: scripts/build_league_sequences.py. Pages only read (src/lib/sequencing-lab/builder.ts).
-- Zones are the Location Lab's 17 (src/lib/pitching-lab/zones17.ts). real columns come back as numbers from pg; numeric would be strings.
--
-- A chain is matched by (season, pn, hand, side, type, zone, result) on pitch 1, then pitches 2..k by primary key; "what came next" and
-- "how it ended" are read off pitch k's own row (next_* and ab_* columns). About 715,000 rows a season.

CREATE TABLE IF NOT EXISTS league_pitch_seq (
  season      smallint NOT NULL,
  game_pk     integer  NOT NULL,
  ab          smallint NOT NULL,             -- Savant at_bat_number (1-based within the game)
  pn          smallint NOT NULL,             -- pitch_number within the at-bat (1-based)
  game_date   date     NOT NULL,
  pitcher     integer  NOT NULL,
  batter      integer  NOT NULL,
  pitcher_name text,                         -- Savant player_name on the pitcher view ("Last, First")
  p_throws    char(1)  NOT NULL,
  stand       char(1)  NOT NULL,
  balls       smallint NOT NULL,             -- count BEFORE this pitch
  strikes     smallint NOT NULL,
  pitch_type  text     NOT NULL,
  zone        text,                          -- 17-zone id; null when the pitch has no location
  res         text     NOT NULL,             -- B ball, C called strike, W swinging strike, F foul, XH in play a hit, XO in play an out, HP hit by pitch, O other
  events      text,                          -- the plate appearance's result, on its last pitch only
  speed       real, plate_x real, plate_z real,
  pfx_x       real, pfx_z real,              -- Savant break, feet, catcher's view
  traj        real[],                        -- [vx0, vy0, vz0, ax, ay, az, release_pos_y, release_pos_x, release_pos_z]; null if any piece is missing
  launch_speed real, launch_angle real, bb_type text, hc_x real, hc_y real,
  woba_value  real, woba_denom smallint, xwoba real,
  -- Stored on every pitch so the builder reads one row per at-bat, with no join (2026-12-08, after timing the joins at 1 s+):
  next_type   text, next_zone text, next_res text,   -- the at-bat's NEXT pitch (null on its last pitch)
  ab_events   text,                                   -- how the at-bat ended (its last pitch's events)
  ab_woba     real, ab_den smallint, ab_xwoba real,   -- that plate appearance's wOBA value, denominator and xwOBA (xwOBA on balls in play, else wOBA)
  ab_len      smallint,                               -- pitches in the at-bat
  PRIMARY KEY (season, game_pk, ab, pn)
);
ALTER TABLE league_pitch_seq ADD COLUMN IF NOT EXISTS next_type text, ADD COLUMN IF NOT EXISTS next_zone text, ADD COLUMN IF NOT EXISTS next_res text,
  ADD COLUMN IF NOT EXISTS ab_events text, ADD COLUMN IF NOT EXISTS ab_woba real, ADD COLUMN IF NOT EXISTS ab_den smallint, ADD COLUMN IF NOT EXISTS ab_xwoba real,
  ADD COLUMN IF NOT EXISTS ab_len smallint;
-- Chains start at pitch 1 of the at-bat; "next pitch after any pitch like this" starts anywhere.
CREATE INDEX IF NOT EXISTS league_pitch_seq_chain ON league_pitch_seq (season, pn, p_throws, stand, pitch_type, zone, res);
CREATE INDEX IF NOT EXISTS league_pitch_seq_any ON league_pitch_seq (season, p_throws, stand, pitch_type, zone, res);
CREATE INDEX IF NOT EXISTS league_pitch_seq_pitcher ON league_pitch_seq (season, pitcher);
CREATE INDEX IF NOT EXISTS league_pitch_seq_batter ON league_pitch_seq (season, batter);

-- Which game days are loaded into league_pitch_seq (written in the same transaction as the day's pitches).
CREATE TABLE IF NOT EXISTS league_seq_days (
  season     smallint    NOT NULL,
  game_date  date        NOT NULL PRIMARY KEY,
  pitches    integer     NOT NULL,
  loaded_at  timestamptz NOT NULL DEFAULT now()
);

-- Hitter groups for "how pitchers pitch to …" (George, 2026-12-08: OPS .800+ or not, ground-ball, pull, chasers vs patient). Recomputed
-- from league_pitch_seq by the same writer at the end of every run. Pitch-tracked plate appearances only: automatic intentional walks
-- (no pitch thrown) are not in the data, so walks run slightly low.
--   ops_grp   'hi' OPS .800+, 'lo' under .800                    (150+ PA)
--   gb_grp    'hi' / 'mid' / 'lo' thirds of ground-ball rate     (100+ balls in play with a type)
--   pull_grp  thirds of pull rate (spray angle past 15° to his pull side; 100+ balls in play with a landing spot)
--   chase_grp thirds of chase rate (swings at pitches outside the 9 strike-zone boxes; 300+ such pitches)
CREATE TABLE IF NOT EXISTS league_batter_groups (
  season    smallint NOT NULL,
  batter    integer  NOT NULL,
  pa        integer  NOT NULL,
  ops       real, gb_pct real, pull_pct real, chase_pct real,
  ops_grp   text, gb_grp text, pull_grp text, chase_grp text,
  PRIMARY KEY (season, batter)
);
