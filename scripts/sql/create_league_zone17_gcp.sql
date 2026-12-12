-- scripts/sql/create_league_zone17_gcp.sql
--
-- The league side of the Pitching Lab Location tab ("Against the league" panel, LocationDashboard.tsx): every MLB regular-season pitch
-- counted into the 17 Location zones (src/lib/pitching-lab/zones17.ts: the strike zone as 3 x 3 plus a ring of 8 outside, placed from
-- plate_x / plate_z), split by pitch type, throwing hand, hitter side and the ball-strike count. GCP Cloud SQL (x9lab-db).
-- NOT APPLIED: George runs it.
--
-- ONE WRITER for both tables: scripts/build_league_zone17.py. The page only reads (src/lib/pitching-lab/league-zones.ts).
-- numeric comes back as a string from pg: Number() it.
--
-- Every column is a COUNT or a SUM, so any filter is a SUM over rows and every rate is a ratio of sums (the same counts as
-- src/lib/zone-stats.ts add() plus the contact columns of zones17.ts add17()). About 17 zones x ~16 pitch types x 2 x 2 x 12 counts
-- = at most ~13,000 rows a season.

CREATE TABLE IF NOT EXISTS league_zone17 (
  season      smallint   NOT NULL,
  pitch_type  text       NOT NULL,              -- Savant pitch_type (FF, SL, ...); PO / IN / AB / UN are never written
  p_throws    char(1)    NOT NULL,              -- pitcher's hand, L / R
  stand       char(1)    NOT NULL,              -- hitter's side, L / R
  balls       smallint   NOT NULL,              -- count before the pitch, 0-3
  strikes     smallint   NOT NULL,              -- 0-2
  zone        text       NOT NULL,              -- z1..z9 inside; ut u uf t f dt d df outside (zones17.ts ids)
  n           integer    NOT NULL DEFAULT 0,    -- pitches
  swings      integer    NOT NULL DEFAULT 0,
  whiffs      integer    NOT NULL DEFAULT 0,
  called      integer    NOT NULL DEFAULT 0,    -- called strikes
  cs          integer    NOT NULL DEFAULT 0,    -- called + swinging strikes (CSW)
  ab          integer    NOT NULL DEFAULT 0,
  hits        integer    NOT NULL DEFAULT 0,
  bases       integer    NOT NULL DEFAULT 0,
  woba        numeric    NOT NULL DEFAULT 0,    -- sum of woba_value on plate-appearance-ending pitches
  xwoba       numeric    NOT NULL DEFAULT 0,    -- sum of xwOBA (in play) or woba_value (walks, strikeouts)
  den         integer    NOT NULL DEFAULT 0,    -- sum of woba_denom
  bbe         integer    NOT NULL DEFAULT 0,    -- balls in play with an exit speed
  hard        integer    NOT NULL DEFAULT 0,    -- ... at 95 mph or more
  ev_sum      numeric    NOT NULL DEFAULT 0,    -- sum of exit speed over bbe
  la_sum      numeric    NOT NULL DEFAULT 0,    -- sum of launch angle over la_n
  la_n        integer    NOT NULL DEFAULT 0,
  lsa_n       integer    NOT NULL DEFAULT 0,    -- balls in play with a launch_speed_angle class
  barrels     integer    NOT NULL DEFAULT 0,    -- ... class 6
  bbt_n       integer    NOT NULL DEFAULT 0,    -- balls in play with a bb_type
  gb          integer    NOT NULL DEFAULT 0,    -- ... ground_ball
  updated_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (season, p_throws, pitch_type, stand, balls, strikes, zone)
);

-- Which game days are already in league_zone17. A day is added in the same transaction as its counts, so re-running a day never
-- double-counts it (the builder skips days listed here; --rebuild clears a season from every table first).
CREATE TABLE IF NOT EXISTS league_zone17_days (
  season     smallint    NOT NULL,
  game_date  date        NOT NULL PRIMARY KEY,
  pitches    integer     NOT NULL,              -- pitches counted that day (0 = no regular-season games)
  loaded_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS league_zone17_days_season ON league_zone17_days (season);

-- 2026-12-08 (later): each hitter's pitches in the same 17 zones, so the Hot Zone Overlay can set a pitcher against one hitter with one
-- small read instead of a live Savant pull. Same columns as league_zone17 plus the batter. Written by the same script in the same
-- per-day transaction, so league_zone17_days covers both tables. A hitter sees ~2,500 pitches a season: at most that many rows each.
CREATE TABLE IF NOT EXISTS batter_zone17 (LIKE league_zone17 INCLUDING DEFAULTS);
ALTER TABLE batter_zone17 ADD COLUMN IF NOT EXISTS batter integer NOT NULL DEFAULT 0;
ALTER TABLE batter_zone17 ALTER COLUMN batter DROP DEFAULT;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'batter_zone17_pkey') THEN
    ALTER TABLE batter_zone17 ADD CONSTRAINT batter_zone17_pkey PRIMARY KEY (season, batter, p_throws, pitch_type, stand, balls, strikes, zone);
  END IF;
END $$;
