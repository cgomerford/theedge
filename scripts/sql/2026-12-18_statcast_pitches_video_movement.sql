-- scripts/sql/2026-12-18_statcast_pitches_video_movement.sql
--
-- Adds what the Event Explorer pitch rail (/admin/video-analysis) needs to public.statcast_pitches on GCP Cloud SQL:
--   * pfx_x, pfx_z  movement in FEET, raw as Savant sends them (catcher's view). IVB inches = pfx_z * 12; HB inches arm-side = -pfx_x * 12 for a
--                   right-hander, +pfx_x * 12 for a left-hander. Checked live 2026-12-18: the Savant statcast_search CSV carries both columns.
--   * play_id       Savant's per-pitch video id (a UUID), so a pitch can open https://baseballsavant.mlb.com/sporty-videos?playId=<play_id>.
--                   Checked live 2026-12-18 on game 849809: the gf feed's (ab_number, pitch_number) equals our (at_bat_number, pitch_number).
--
-- Column owners (single writer per column):
--   pfx_x, pfx_z  scripts/load_statcast_pitches.py (the table's loader)
--   play_id       scripts/backfill_statcast_play_ids.py ONLY (the loader never lists it, so its upsert never touches it)
--
-- Safe to run on the live table: adding a nullable column with no default only changes the catalogue (no table rewrite, no long lock).
-- Existing rows stay NULL until the backfills run. No index: the rail filters on (pitcher, game_year), which is already indexed.
-- Run once:  psql "$GCP_DATABASE_URL" -f scripts/sql/2026-12-18_statcast_pitches_video_movement.sql

BEGIN;

ALTER TABLE public.statcast_pitches
  ADD COLUMN IF NOT EXISTS pfx_x   NUMERIC(6, 3),
  ADD COLUMN IF NOT EXISTS pfx_z   NUMERIC(6, 3),
  ADD COLUMN IF NOT EXISTS play_id UUID;

COMMIT;
