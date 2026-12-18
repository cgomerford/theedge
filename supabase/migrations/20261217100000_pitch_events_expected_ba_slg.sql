-- Adds two empty columns to pitch_events (the self-hosted VM Postgres, db-stack-db-1) for the per-pitch-type Savant-style table
-- in the Arsenal and Pitch Shape views. scripts/fetch_statcast_events.py (the single writer of pitch_events) fills them; a date-range re-run backfills older rows.
-- Nothing is deleted or changed; existing rows keep every value they have, and the new columns stay NULL until a range is re-run.
-- Names checked against a live Baseball Savant CSV (2026-12-17):
--   estimated_ba_using_speedangle   -> estimated_ba    expected batting average of the batted ball (blank for pitches that are not balls in play)
--   estimated_slg_using_speedangle  -> estimated_slg   expected slugging of the batted ball (blank for pitches that are not balls in play)
--   vx0, vy0, vz0, ax, ay, az, release_pos_y, spin_axis -> same names. The velocity (ft/s) and acceleration (ft/s^2) of the pitch at 50 ft, the release distance and the spin axis (degrees).
--   They are the inputs for vertical / horizontal approach angle (VAA / HAA), computed in the nightly job and stored, never at page-render time:
--     vy_f = -sqrt(vy0^2 - 2*ay*(50 - 17/12));  t = (vy_f - vy0)/ay;  vz_f = vz0 + az*t;  vx_f = vx0 + ax*t;  VAA = -atan(vz_f/vy_f), HAA = -atan(vx_f/vy_f), in degrees.
-- Rolling these up into a pitch type's xBA / xSLG (strikeouts count as 0 in the denominator) is done in the read layer, not here.

alter table public.pitch_events
  add column if not exists estimated_ba numeric(5,3),
  add column if not exists estimated_slg numeric(5,3),
  add column if not exists vx0 numeric(7,3),
  add column if not exists vy0 numeric(7,3),
  add column if not exists vz0 numeric(7,3),
  add column if not exists ax numeric(7,3),
  add column if not exists ay numeric(7,3),
  add column if not exists az numeric(7,3),
  add column if not exists release_pos_y numeric(6,3),
  add column if not exists spin_axis numeric(6,1);

-- Tell PostgREST to pick up the new columns (the client on db.xlab9.com caches the schema).
notify pgrst, 'reload schema';
