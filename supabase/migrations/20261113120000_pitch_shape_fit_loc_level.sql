-- pitch_shape_pitch_fit: which widening level of the matched cohort the LOCATION fit used (the location sample is one season of pitch_events, so its cohort can need to be wider than the
-- results baseline's: the same documented ladder, first level with 8+ cohort pitchers who have a location sample). Same single writer: scripts/build_pitch_shape_fit.py.
alter table pitch_shape_pitch_fit add column if not exists loc_baseline_level int;
