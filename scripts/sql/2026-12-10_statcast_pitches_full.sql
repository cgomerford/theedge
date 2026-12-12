-- scripts/sql/2026-12-10_statcast_pitches_full.sql
--
-- Turns public.statcast_pitches (Ask the Stats) from a 7,506-pitch demo seed into the full
-- pitch-by-pitch table for 2015-2026, regular season + postseason.
--
-- Why each change:
--   * at_bat_number + pitch_number + a UNIQUE key on (game_pk, at_bat_number, pitch_number):
--     Savant's own identity for one pitch. Without it a re-run double-counts every pitch.
--   * bb_type, zone, plate_x, plate_z, sz_top, sz_bot: cheap to keep now, costly to add later
--     (it would mean re-pulling 8.5M rows). plate_x/plate_z are stored RAW as Savant sends them;
--     see CLAUDE.md 10.3 before comparing locations across the 2025/2026 boundary.
--   * updated_at: so a later stale-row cleanup can tell fresh rows from old ones.
--   * TRUNCATE: the demo rows have no at_bat_number/pitch_number and cannot satisfy the new key.
--
-- Writer after this: scripts/load_statcast_pitches.py ONLY (single writer).
-- Run once:  psql "$GCP_DATABASE_URL" -f scripts/sql/2026-12-10_statcast_pitches_full.sql

BEGIN;

TRUNCATE TABLE public.statcast_pitches;

ALTER TABLE public.statcast_pitches
  ADD COLUMN IF NOT EXISTS at_bat_number INT,
  ADD COLUMN IF NOT EXISTS pitch_number  INT,
  ADD COLUMN IF NOT EXISTS bb_type       TEXT,
  ADD COLUMN IF NOT EXISTS zone          SMALLINT,
  ADD COLUMN IF NOT EXISTS plate_x       NUMERIC(6, 3),
  ADD COLUMN IF NOT EXISTS plate_z       NUMERIC(6, 3),
  ADD COLUMN IF NOT EXISTS sz_top        NUMERIC(6, 3),
  ADD COLUMN IF NOT EXISTS sz_bot        NUMERIC(6, 3),
  ADD COLUMN IF NOT EXISTS updated_at    TIMESTAMPTZ NOT NULL DEFAULT now();

ALTER TABLE public.statcast_pitches
  ALTER COLUMN at_bat_number SET NOT NULL,
  ALTER COLUMN pitch_number  SET NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_statcast_pitches_pitch
  ON public.statcast_pitches (game_pk, at_bat_number, pitch_number);

-- Pitch-type questions ("against sliders") are common and had no index.
CREATE INDEX IF NOT EXISTS idx_statcast_pitches_type_year
  ON public.statcast_pitches (pitch_type, game_year);

COMMIT;
