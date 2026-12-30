-- pitch_tempo: when each pitch was thrown and who caught it. Only writer: scripts/load_pitch_tempo.py.
CREATE TABLE IF NOT EXISTS pitch_tempo (
  game_pk        integer  NOT NULL,
  at_bat_number  smallint NOT NULL,   -- Statcast at_bat_number (MLB feed atBatIndex + 1)
  pitch_number   smallint NOT NULL,
  pitcher_id     integer  NOT NULL,
  catcher_id     integer,             -- worked out from the starting lineup and substitutions
  start_time     timestamptz,
  end_time       timestamptz,
  PRIMARY KEY (game_pk, at_bat_number, pitch_number)
);
CREATE INDEX IF NOT EXISTS pitch_tempo_pitcher_idx ON pitch_tempo (pitcher_id, game_pk);
