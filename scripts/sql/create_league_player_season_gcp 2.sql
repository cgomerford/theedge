-- scripts/sql/create_league_player_season_gcp.sql
--
-- Season stat lines for every player in a league, for the Leaders tab of the league dashboards (/mlb, later the
-- MiLB league pages). Owner / single writer: scripts/sync_league_players.py. Read by src/lib/league-landscape/players.ts.
--
-- One row per (league, season, group, player). `stats` is a flat JSON object of numbers (Stats API season line,
-- rates we compute, and for MLB the Baseball Savant process stats). JSON numbers come back from pg as JS numbers.
-- Additive only: CREATE ... IF NOT EXISTS.

CREATE TABLE IF NOT EXISTS public.league_player_season (
  league_key   text    NOT NULL,             -- mlb | aaa | aa | higha | fsl | afl
  season       int     NOT NULL,
  grp          text    NOT NULL CHECK (grp IN ('hitting', 'pitching')),
  player_id    int     NOT NULL,
  name         text    NOT NULL,
  team_id      int,                          -- null when the player was traded (season line spans clubs)
  team_count   int     NOT NULL DEFAULT 1,
  position     text,
  qualified    boolean NOT NULL DEFAULT false,  -- MLB Stats API playerPool=qualified (3.1 PA / 1 IP per team game)
  stats        jsonb   NOT NULL,
  updated_at   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (league_key, season, grp, player_id)
);
CREATE INDEX IF NOT EXISTS league_player_season_lookup_idx ON public.league_player_season (league_key, season, grp);

-- Club-season aggregates built from per-club player lines (a traded player counts only for the club he played
-- for). Same writer: scripts/sync_league_players.py. stats: bat_age (PA-weighted), pit_age (IP-weighted),
-- pa, outs, w, l, win_pct, plus anything later team rankings need.
CREATE TABLE IF NOT EXISTS public.league_team_season (
  league_key  text NOT NULL,
  season      int  NOT NULL,
  team_id     int  NOT NULL,
  name        text NOT NULL,
  stats       jsonb NOT NULL,
  updated_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (league_key, season, team_id)
);
