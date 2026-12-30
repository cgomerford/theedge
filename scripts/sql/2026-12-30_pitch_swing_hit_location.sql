-- Where each ball in play went. Only writer: scripts/load_pitch_swing.py. Used by scripts/build_hitter_visual.py.
ALTER TABLE pitch_swing
  ADD COLUMN IF NOT EXISTS hc_x               real,      -- Savant's hit coordinate, balls in play only
  ADD COLUMN IF NOT EXISTS hc_y               real,
  ADD COLUMN IF NOT EXISTS hit_distance       real,      -- feet, projected (Savant hit_distance_sc)
  ADD COLUMN IF NOT EXISTS launch_speed_angle smallint;  -- Savant contact quality code; 6 = barrel
