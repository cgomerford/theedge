-- scripts/sql/gcp_ask_stats_nl_sql.sql
--
-- GCP Cloud SQL PostgreSQL (x9lab-prod:us-central1:x9lab-db) migration for
-- the Pitch-Level Natural-Language-to-SQL MLB engine ("Ask the Stats"):
--   1. pg_trgm extension + public.players (GIN trigram index for fuzzy name resolution)
--   2. public.games (for situational team W-L record calculations)
--   3. public.statcast_pitches (pybaseball Statcast schema + generated batting_team / fielding_team + situational B-Tree indexes)
--   4. public.resolve_player_name() helper function
--   5. public.execute_stat_query() hardened read-only SECURITY DEFINER function (5s timeout, SELECT/WITH only)

CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- ─── 1. Players (Fuzzy Name → MLBAM ID Resolution) ──────────────────────────
CREATE TABLE IF NOT EXISTS public.players (
  mlbam_id     BIGINT PRIMARY KEY,
  full_name    TEXT NOT NULL,
  bats         CHAR(1),
  throws       CHAR(1),
  current_team TEXT,
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_players_full_name_trgm
  ON public.players USING GIN (full_name gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_players_current_team
  ON public.players (current_team);

-- ─── 2. Games (Team W-L Records by Situation) ────────────────────────────────
CREATE TABLE IF NOT EXISTS public.games (
  game_pk      BIGINT PRIMARY KEY,
  game_date    DATE NOT NULL,
  game_year    INT NOT NULL,
  game_type    TEXT NOT NULL DEFAULT 'R',
  home_team    TEXT NOT NULL,
  away_team    TEXT NOT NULL,
  home_score   INT,
  away_score   INT,
  winning_team TEXT
);

CREATE INDEX IF NOT EXISTS idx_games_year_type
  ON public.games (game_year, game_type);

CREATE INDEX IF NOT EXISTS idx_games_teams_year
  ON public.games (home_team, away_team, game_year);

CREATE INDEX IF NOT EXISTS idx_games_winning_team
  ON public.games (winning_team, game_year);

-- ─── 3. Statcast Pitches (Pitch-Level Situational Engine) ────────────────────
CREATE TABLE IF NOT EXISTS public.statcast_pitches (
  id                              BIGSERIAL PRIMARY KEY,
  game_pk                         BIGINT NOT NULL,
  game_date                       DATE NOT NULL,
  game_year                       INT NOT NULL,
  game_type                       TEXT NOT NULL DEFAULT 'R',
  home_team                       TEXT NOT NULL,
  away_team                       TEXT NOT NULL,
  inning                          INT NOT NULL,
  inning_topbot                   TEXT NOT NULL,
  batter                          BIGINT NOT NULL,
  pitcher                         BIGINT NOT NULL,
  stand                           CHAR(1),
  p_throws                        CHAR(1),
  balls                           SMALLINT,
  strikes                         SMALLINT,
  outs_when_up                    SMALLINT,
  on_1b                           BIGINT,
  on_2b                           BIGINT,
  on_3b                           BIGINT,
  pitch_type                      TEXT,
  release_speed                   NUMERIC(5, 2),
  events                          TEXT,
  description                     TEXT,
  launch_speed                    NUMERIC(5, 2),
  launch_angle                    NUMERIC(5, 2),
  estimated_woba_using_speedangle NUMERIC(6, 4),
  woba_value                      NUMERIC(6, 4),
  woba_denom                      SMALLINT,
  delta_run_exp                   NUMERIC(7, 4),
  batting_team                    TEXT GENERATED ALWAYS AS (
    CASE WHEN inning_topbot = 'Top' THEN away_team ELSE home_team END
  ) STORED,
  fielding_team                   TEXT GENERATED ALWAYS AS (
    CASE WHEN inning_topbot = 'Top' THEN home_team ELSE away_team END
  ) STORED
);

CREATE INDEX IF NOT EXISTS idx_statcast_pitches_batter_year
  ON public.statcast_pitches (batter, game_year);

CREATE INDEX IF NOT EXISTS idx_statcast_pitches_pitcher_year
  ON public.statcast_pitches (pitcher, game_year);

CREATE INDEX IF NOT EXISTS idx_statcast_pitches_batting_team_year
  ON public.statcast_pitches (batting_team, game_year);

CREATE INDEX IF NOT EXISTS idx_statcast_pitches_fielding_team_year
  ON public.statcast_pitches (fielding_team, game_year);

CREATE INDEX IF NOT EXISTS idx_statcast_pitches_count_outs
  ON public.statcast_pitches (balls, strikes, outs_when_up);

CREATE INDEX IF NOT EXISTS idx_statcast_pitches_game_pk
  ON public.statcast_pitches (game_pk);

-- ─── 4. Fuzzy Player Resolution Function ─────────────────────────────────────
CREATE OR REPLACE FUNCTION public.resolve_player_name(
  search_name TEXT,
  max_results INT DEFAULT 5
)
RETURNS TABLE (
  mlbam_id     BIGINT,
  full_name    TEXT,
  bats         CHAR(1),
  throws       CHAR(1),
  current_team TEXT,
  sim          REAL
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    p.mlbam_id,
    p.full_name,
    p.bats,
    p.throws,
    p.current_team,
    similarity(p.full_name, search_name) AS sim
  FROM public.players p
  WHERE p.full_name % search_name
     OR p.full_name ILIKE '%' || search_name || '%'
  ORDER BY
    CASE WHEN lower(p.full_name) = lower(search_name) THEN 0 ELSE 1 END,
    similarity(p.full_name, search_name) DESC
  LIMIT GREATEST(1, LEAST(max_results, 10));
$$;

-- ─── 5. Hardened Read-Only SQL Execution Function ────────────────────────────
CREATE OR REPLACE FUNCTION public.execute_stat_query(query_sql TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  cleaned TEXT;
  upper_sql TEXT;
  result_json JSONB;
BEGIN
  IF query_sql IS NULL OR btrim(query_sql) = '' THEN
    RAISE EXCEPTION 'Query SQL must not be empty';
  END IF;

  cleaned := regexp_replace(btrim(query_sql), ';+\s*$', '');

  IF cleaned LIKE '%;%' THEN
    RAISE EXCEPTION 'Multiple SQL statements are not allowed';
  END IF;

  IF cleaned ~ '(--|/\*|\*/)' THEN
    RAISE EXCEPTION 'SQL comments are not allowed';
  END IF;

  upper_sql := upper(cleaned);

  IF NOT (upper_sql ~ '^(SELECT|WITH)\s') THEN
    RAISE EXCEPTION 'Only read-only SELECT or WITH queries are permitted';
  END IF;

  IF upper_sql ~ '\m(INSERT|UPDATE|DELETE|DROP|ALTER|TRUNCATE|CREATE|GRANT|REVOKE|COPY|EXECUTE|CALL|DO|SET|LOCK|VACUUM|MERGE|REPLACE|COMMENT|REFRESH|PG_SLEEP|PG_READ_FILE|PG_TERMINATE_BACKEND|PG_CANCEL_BACKEND|DBLINK)\M' THEN
    RAISE EXCEPTION 'Query contains a disallowed SQL keyword';
  END IF;

  SET LOCAL statement_timeout = '5s';
  SET LOCAL default_transaction_read_only = on;

  EXECUTE format(
    'SELECT COALESCE(jsonb_agg(row_to_json(t)), ''[]''::jsonb) FROM (%s) AS t LIMIT 250',
    cleaned
  ) INTO result_json;

  RETURN COALESCE(result_json, '[]'::jsonb);
END;
$$;
