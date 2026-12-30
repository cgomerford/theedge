-- pitch_swing: one row per swing (and per bunt attempt), Statcast bat tracking. Only writer: scripts/load_pitch_swing.py.
CREATE TABLE IF NOT EXISTS pitch_swing (
  game_pk          integer  NOT NULL,
  at_bat_number    smallint NOT NULL,
  pitch_number     smallint NOT NULL,
  season           smallint NOT NULL,
  pitcher_id       integer  NOT NULL,
  batter_id        integer  NOT NULL,
  description      text     NOT NULL,  -- Savant's own: foul, foul_tip, swinging_strike, hit_into_play ...
  bat_speed        real,               -- mph at the sweet spot
  swing_length     real,               -- feet
  attack_angle     real,               -- degrees, up is positive
  attack_direction real,               -- degrees; negative = toward the pull side (checked on data, not documented by Savant)
  swing_tilt       real,               -- degrees
  contact_x_in     real,               -- where the bat met (or passed) the ball, inches from the hitter's centre of mass, away from the body
  contact_y_in     real,               -- the same, toward the mound: larger = farther out front
  miss_in          real,               -- inches the bat missed by; swinging strikes only
  exit_velo        real,
  launch_angle     real,               -- also recorded on most fouls
  bb_type          text,
  PRIMARY KEY (game_pk, at_bat_number, pitch_number)
);
CREATE INDEX IF NOT EXISTS pitch_swing_pitcher_idx ON pitch_swing (pitcher_id, game_pk);
CREATE INDEX IF NOT EXISTS pitch_swing_batter_idx ON pitch_swing (batter_id, season);
