-- One row per regular-season plate appearance, for the Sequencing tab. Sole writer: scripts/build_league_seq_ab.py.
-- seq: one code per pitch = (type * 15 + zone) * 8 + result. states: balls/strikes before the pitch (balls*3+strikes) * 10000 + code.
CREATE TABLE IF NOT EXISTS league_seq_ab (
  season smallint NOT NULL, game_pk integer NOT NULL, ab smallint NOT NULL,
  pitcher integer NOT NULL, batter integer NOT NULL, stand char(1) NOT NULL, p_throws char(1) NOT NULL,
  inning smallint, outs smallint, risp boolean NOT NULL, bases_empty boolean NOT NULL,
  roof_closed boolean, temp_f smallint, wind smallint,   -- wind: 1 blowing out, -1 in, 0 neither (8 mph or more)
  hitter smallint NOT NULL,                              -- bits: 1 ground-ball, 2 pull, 4 OPS .800+, 8 home-run threat
  outcome smallint NOT NULL,                             -- 0 out, 1 strikeout, 2 walk, 3 hit (not HR), 4 home run, 5 other
  woba real, woba_den smallint NOT NULL,
  seq smallint[] NOT NULL, states integer[] NOT NULL,
  PRIMARY KEY (game_pk, ab)
);
CREATE INDEX IF NOT EXISTS league_seq_ab_states ON league_seq_ab USING gin (states);
CREATE INDEX IF NOT EXISTS league_seq_ab_pitcher ON league_seq_ab (pitcher, season);
