-- scripts/sql/create_league_landscape_gcp.sql
--
-- League landscape tables for the /mlb landing page, and (same tables, different league_key) the
-- AAA / AA / High-A / FSL / AFL landing pages. GCP Cloud SQL (x9lab-db). NOT APPLIED: George runs it.
--
-- ONE WRITER for every table here: scripts/sync_league_landscape.py. Pages only read.
-- numeric comes back as a string from pg: Number() it.
--
-- league_key values (verified live 2026-12-08 against statsapi.mlb.com):
--   mlb   sportId 1   leagueIds 103,104
--   aaa   sportId 11  leagueIds 117,112
--   aa    sportId 12  leagueIds 113,111,109
--   higha sportId 13  leagueIds 116,118,126
--   fsl   sportId 14  leagueIds 123          (Single-A Florida State League)
--   afl   sportId 17  leagueIds 119          (sportId 17 alone also returns Caribbean winter leagues: always filter 119)
--
-- What each league can carry (verified on live game feeds 2026-12-08):
--   pitch tracking (velo, movement, spin, location) and exit velocity: mlb, aaa, fsl; afl has no spin.
--   aa and higha: no tracking. Their spray points are a stringer's chart, so league_bip_hex.n_ev stays 0 there.
--   ABS challenges: mlb, aaa, fsl, afl. FSL also logs reviewType 'MZ' as well as 'MJ'; both are ABS challenges.

-- 1. Daily standings snapshot. One row per club per day, so the page can draw how the race moved.
--    Source: /api/v1/standings?leagueId=..&season=..&date=YYYY-MM-DD (date param verified to rebuild past days).
CREATE TABLE IF NOT EXISTS public.league_standings_daily (
  league_key        text     NOT NULL,
  season            int      NOT NULL,
  as_of             date     NOT NULL,
  team_id           int      NOT NULL,
  team_name         text     NOT NULL,
  abbrev            text,
  parent_org_id     int,                 -- MLB club for MiLB/AFL teams (from /teams parentOrgId); null for MLB
  league_id         int      NOT NULL,
  division_id       int,
  division_name     text,
  standings_type    text     NOT NULL DEFAULT 'regularSeason',  -- MiLB also has firstHalf / secondHalf
  wins              int      NOT NULL,
  losses            int      NOT NULL,
  games_back        text,                -- '-' for the leader, kept as the API sends it
  runs_scored       int,
  runs_allowed      int,
  run_diff          int,
  x_wins            int,                 -- expectedRecords type 'xWinLoss' (Pythagorean, to date)
  x_losses          int,
  streak_code       text,                -- 'W3' / 'L2'
  home_w int, home_l int, away_w int, away_l int, last10_w int, last10_l int,
  division_rank     int,
  league_rank       int,
  PRIMARY KEY (league_key, season, standings_type, as_of, team_id)
);
CREATE INDEX IF NOT EXISTS league_standings_daily_latest_idx
  ON public.league_standings_daily (league_key, season, standings_type, as_of DESC);

-- 2. Season run environment, one row per league per season (history for the "scoring over time" chart).
--    Source: /api/v1/teams/stats?season=..&sportId=..&leagueIds=..&group=hitting&stats=season, summed across clubs.
CREATE TABLE IF NOT EXISTS public.league_season_env (
  league_key   text NOT NULL,
  season       int  NOT NULL,
  clubs        int  NOT NULL,
  team_games   int  NOT NULL,            -- sum of gamesPlayed across clubs (runs per team-game = runs / team_games)
  runs int, pa int, ab int, h int, doubles int, triples int, hr int,
  bb int, hbp int, so int, sf int, sb int, cs int,
  updated_at   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (league_key, season)
);

-- 3. Game ledger: one row per final game the script has read. Makes reruns idempotent and gives the
--    monthly run environment (sum by month) at every level, from the same feed the charts use.
CREATE TABLE IF NOT EXISTS public.league_games (
  league_key     text   NOT NULL,
  season         int    NOT NULL,
  game_pk        bigint PRIMARY KEY,
  game_date      date   NOT NULL,
  home_id int NOT NULL, away_id int NOT NULL,
  home_runs int, away_runs int,
  pa int, ab int, h int, doubles int, triples int, hr int, bb int, hbp int, so int, sf int,
  pitches          int NOT NULL DEFAULT 0,
  pitches_tracked  int NOT NULL DEFAULT 0,   -- pitches with startSpeed (0 at untracked levels)
  bip              int NOT NULL DEFAULT 0,
  bip_tracked      int NOT NULL DEFAULT 0,   -- balls in play with launchSpeed
  abs_challenges   int NOT NULL DEFAULT 0,
  ingested_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS league_games_league_date_idx ON public.league_games (league_key, game_date);

-- 4. ABS challenges, one row per challenge (all ABS levels). Separate from the legacy Supabase
--    abs_challenge_log (MLB only, MJ only, other writer); this one is the Cloud SQL home for every level.
CREATE TABLE IF NOT EXISTS public.league_abs_challenges (
  play_id              text PRIMARY KEY,     -- MLB's per-pitch UUID
  league_key           text NOT NULL,
  season               int  NOT NULL,
  game_pk              bigint NOT NULL,
  game_date            date NOT NULL,
  inning               int  NOT NULL,
  half_inning          text NOT NULL,        -- 'top' | 'bottom'
  balls_before         int,                  -- count BEFORE the challenged pitch (feed's pitch count is after it)
  strikes_before       int,
  outs                 int,
  review_type          text NOT NULL,        -- 'MJ' | 'MZ'
  challenging_team_id  int  NOT NULL,
  challenge_side       text NOT NULL,        -- 'batting' | 'fielding'
  challenger_id        int,
  challenger_position  text,                 -- boxscore position abbreviation ('C', 'DH', 'SS', ...)
  challenger_role      text,                 -- 'batter' | 'catcher' | 'pitcher' | 'other_fielder'
  is_overturned        boolean NOT NULL,
  original_call        text,                 -- 'C' | 'B': the call before review (flipped from final_call when overturned)
  final_call           text,                 -- 'C' | 'B': the call after review
  pitch_type           text,
  batter_id int, pitcher_id int,
  plate_x numeric, plate_z numeric, sz_top numeric, sz_bot numeric,   -- raw feet; null when untracked, never 0
  ingested_at          timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS league_abs_league_date_idx ON public.league_abs_challenges (league_key, game_date);

-- 5. Pitch bins: per league, day, pitch type and 0.5 mph velocity bin. Enough for velocity distributions,
--    pitch mix by month and average movement, without storing every pitch. Tracked levels only.
CREATE TABLE IF NOT EXISTS public.league_pitch_bins (
  league_key  text NOT NULL,
  season      int  NOT NULL,
  game_date   date NOT NULL,
  pitch_type  text NOT NULL,              -- feed details.type.code ('FF', 'SL', ...)
  velo_bin    numeric(4,1) NOT NULL,      -- floor(startSpeed * 2) / 2
  n           int  NOT NULL,
  n_spin      int  NOT NULL DEFAULT 0,
  sum_spin    numeric,                    -- breaks.spinRate
  n_move      int  NOT NULL DEFAULT 0,
  sum_ivb     numeric,                    -- breaks.breakVerticalInduced (inches)
  sum_hb      numeric,                    -- breaks.breakHorizontal (inches, feed's sign convention, stored raw)
  PRIMARY KEY (league_key, game_date, pitch_type, velo_bin)
);

-- 6. Batted-ball hex bins over the field, per league and day, for the league spray map.
--    Hex grid in the feed's hitData.coordinates space (coordX/coordY, home plate about (125.42, 198.27)),
--    pointy-top axial coordinates, size defined in the writer (HEX_SIZE). Every level has coordinates;
--    n_ev > 0 only where exit velocity is tracked.
CREATE TABLE IF NOT EXISTS public.league_bip_hex (
  league_key  text NOT NULL,
  season      int  NOT NULL,
  game_date   date NOT NULL,
  hex_q       int  NOT NULL,
  hex_r       int  NOT NULL,
  trajectory  text NOT NULL,              -- ground_ball | line_drive | fly_ball | popup | unknown
  n           int  NOT NULL,
  hits        int  NOT NULL,
  hr          int  NOT NULL,
  n_ev        int  NOT NULL DEFAULT 0,
  sum_ev      numeric,
  PRIMARY KEY (league_key, game_date, hex_q, hex_r, trajectory)
);
