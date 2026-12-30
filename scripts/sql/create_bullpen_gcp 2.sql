-- scripts/sql/create_bullpen_gcp.sql
--
-- Bullpen Lab (George, 2026-12-10): how every club chained its pitchers through games, in which innings and situations, and whether
-- relievers came in for the handedness matchup or for the high-pressure spots. GCP Cloud SQL (x9lab-db).
--
-- ONE WRITER for all three tables: scripts/build_bullpen.py (MLB Stats API box score + play-by-play, through
-- pipeline/adapters/mlb_stats_api.py). Pages only read (src/lib/bullpen/data.ts).
--
-- bullpen_apps: one row per pitcher per game per club, in pitching order (seq 0 = the club's first pitcher). A handoff is seq n -> n+1
-- within one (game_pk, team). About 9,500 rows a season. Every count is as officially scored in the box score.

CREATE TABLE IF NOT EXISTS bullpen_apps (
  season       smallint NOT NULL,
  game_pk      integer  NOT NULL,
  team         text     NOT NULL,              -- club abbreviation (MLB Stats API, e.g. PHI)
  seq          smallint NOT NULL,              -- 0 = first pitcher of the game for this club
  game_date    date     NOT NULL,
  team_id      integer  NOT NULL,
  opp          text     NOT NULL,
  player_id    integer  NOT NULL,
  is_start     boolean  NOT NULL,              -- box score gamesStarted = 1
  inn          smallint NOT NULL,              -- inning of his first pitch
  outs_in      smallint NOT NULL,              -- outs when he came in
  margin       smallint NOT NULL,              -- club runs minus opponent runs when he came in
  ir           smallint NOT NULL,              -- inherited runners (official)
  irs          smallint NOT NULL,              -- inherited runners who scored (official)
  r            smallint NOT NULL,
  er           smallint NOT NULL,
  outs         smallint NOT NULL,              -- outs recorded (innings pitched x 3)
  h            smallint NOT NULL,
  bb           smallint NOT NULL,
  k            smallint NOT NULL,
  bf           smallint NOT NULL,
  w            smallint NOT NULL,
  l            smallint NOT NULL,
  sv           smallint NOT NULL,
  hld          smallint NOT NULL,
  bs           smallint NOT NULL,
  hand         char(1)  NOT NULL,              -- his throwing hand in this game (L / R)
  faced        text     NOT NULL,              -- batting side of the first (up to) 3 batters he faced, in order, e.g. 'LLR'
  lineup_same  real,                           -- share of the opponent's 9 starters who bat on his side vs his hand (switch hitters never); null if unknown
  team_runs    smallint NOT NULL,              -- final score
  opp_runs     smallint NOT NULL,
  PRIMARY KEY (season, game_pk, team, seq)
);
CREATE INDEX IF NOT EXISTS bullpen_apps_team_idx   ON bullpen_apps (season, team_id, game_date);
CREATE INDEX IF NOT EXISTS bullpen_apps_player_idx ON bullpen_apps (season, player_id);

-- Names, primary position (to tag position players who pitched) and throwing hand.
CREATE TABLE IF NOT EXISTS bullpen_people (
  season       smallint NOT NULL,
  player_id    integer  NOT NULL,
  name         text     NOT NULL,
  primary_pos  text,
  throws       char(1),
  PRIMARY KEY (season, player_id)
);

-- Which game days are fully loaded (every game final). The nightly run skips these.
CREATE TABLE IF NOT EXISTS bullpen_days (
  season       smallint NOT NULL,
  game_date    date     NOT NULL,
  games        smallint NOT NULL,
  loaded_at    timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (season, game_date)
);

-- Added 2026-12-10 for the Bullpen Lab dashboard (workload, matchups, pitch level). Same single writer: scripts/build_bullpen.py.
ALTER TABLE bullpen_apps ADD COLUMN IF NOT EXISTS pitches smallint;   -- pitches thrown in the outing (box score numberOfPitches)

-- One row per plate appearance, from the play-by-play: who pitched to whom, in which inning, with how many out, who was on base, the score,
-- and the batter's lineup spot. ab uses Savant's at_bat_number (MLB Stats API atBatIndex + 1, verified 2026-12-10), so a pitch in
-- league_pitch_seq joins on (season, game_pk, ab) to get its inning and situation. About 185,000 rows a season.
CREATE TABLE IF NOT EXISTS bullpen_pas (
  season       smallint NOT NULL,
  game_pk      integer  NOT NULL,
  ab           smallint NOT NULL,              -- Savant at_bat_number
  game_date    date     NOT NULL,
  team         text     NOT NULL,              -- the PITCHING club's abbreviation
  team_id      integer  NOT NULL,
  pitcher      integer  NOT NULL,
  batter       integer  NOT NULL,
  inning       smallint NOT NULL,
  outs_before  smallint NOT NULL,
  bases        smallint NOT NULL,              -- runners on before the plate appearance: 1 = first, 2 = second, 4 = third (sum)
  margin       smallint NOT NULL,              -- pitching club runs minus batting club runs before the plate appearance
  spot         smallint,                       -- batter's lineup spot 1-9 (null if unknown)
  stand        char(1),                        -- batting side in this plate appearance
  p_throws     char(1),
  event        text,                           -- MLB Stats API eventType (strikeout, single, walk, field_out, ...)
  runs         smallint NOT NULL,              -- runs that scored on the play
  PRIMARY KEY (season, game_pk, ab)
);
CREATE INDEX IF NOT EXISTS bullpen_pas_pitcher_idx ON bullpen_pas (season, pitcher);
CREATE INDEX IF NOT EXISTS bullpen_pas_team_idx    ON bullpen_pas (season, team_id);
