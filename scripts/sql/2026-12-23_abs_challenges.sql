-- abs_challenges: one row per pitch whose call was challenged under ABS. Only writer: scripts/load_abs_challenges.py.
CREATE TABLE IF NOT EXISTS abs_challenges (
  game_pk         integer  NOT NULL,
  at_bat_number   smallint NOT NULL,
  pitch_number    smallint NOT NULL,
  season          smallint NOT NULL,
  pitcher_id      integer  NOT NULL,
  batter_id       integer  NOT NULL,
  challenger_id   integer,
  challenger_role text,               -- pitcher, catcher or batter
  final_strike    boolean  NOT NULL,  -- the call that stood
  overturned      boolean  NOT NULL,
  x_mid           real,               -- ball centre at the middle of the plate, inches from its centre, catcher's view
  z_mid           real,               -- inches above the ground
  sz_top          real,               -- the hitter's zone, inches
  sz_bot          real,
  edge_in         real,               -- ball's edge to the zone, inches: positive = outside, negative = how far inside
  PRIMARY KEY (game_pk, at_bat_number, pitch_number)
);
CREATE INDEX IF NOT EXISTS abs_challenges_pitcher_idx ON abs_challenges (pitcher_id, season);
