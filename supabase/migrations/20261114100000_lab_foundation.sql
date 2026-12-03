-- Shared foundation for the four new x9Lab pages (Prove it, The MLB test, Run the club, Your front office). Four tables, each with ONE writer script, all rebuilt by nightly Python 3.9 GitHub Actions jobs.
-- Pages read these rows only; nothing is computed in a render path. Run this file yourself in the Supabase SQL editor. Minor-league levels are kept in their own rows (level column) and never mixed with MLB.
--
--   games            one row per game: who played, when, which level and game type. The key that lets a pitch be tied to a club (pitch_events has no team column) and a minor-league pitch to its park.
--                    Single writer: scripts/build_games.py (MLB Stats API schedule, one call per level per date range).
--   team_seasons     one row per club and MLB season: the run-scoring and run-prevention inputs the Run the club page fits its run estimator and runs-per-win figure on, and the Prove it page's team unit.
--                    Single writer: scripts/build_team_seasons.py (MLB Stats API team stats, regular season).
--   stat_reliability per stat: the sample at which it becomes dependable and its year-to-year R, worked out from our own data (2021 onward). Every figure on the four pages takes its "small sample" minimum from here.
--                    Single writer: scripts/compute_stat_reliability.py.
--   player_baselines one row per player, season, level and measure: his value, the sample behind it, the league mean and standard deviation for that level, and his own mean and standard deviation across rolling windows.
--                    Feeds the scouting card (20 to 80), the morning file (recent window against his own range) and the closest-matches search. Single writer: scripts/compute_player_baselines.py.

create table if not exists games (
  game_pk        bigint       primary key,
  game_date      date         not null,
  season         smallint     not null,
  level          text         not null check (level in ('mlb', 'aaa', 'aa', 'higha', 'a', 'rk', 'afl')),
  game_type      text         not null,        -- MLB Stats API gameType: R regular, P/F/D/L/W postseason, S spring, E exhibition
  home_team_id   int          not null,
  away_team_id   int          not null,
  home_abbr      text,
  away_abbr      text,
  home_score     smallint,
  away_score     smallint,
  status         text,                          -- the API's detailedState (Final, Postponed...)
  updated_at     timestamptz  not null default now()
);
create index if not exists idx_games_season_level on games (season, level, game_type);
create index if not exists idx_games_date on games (game_date);

create table if not exists team_seasons (
  season         smallint     not null,
  team_id        int          not null,
  team_abbr      text         not null,
  games          smallint     not null,
  runs_scored    int          not null,
  runs_allowed   int          not null,
  wins           smallint     not null,
  losses         smallint     not null,
  -- batting inputs (counting stats, so every rate can be recomputed from them)
  pa             int          not null,
  ab             int          not null,
  hits           int          not null,
  doubles        int          not null,
  triples        int          not null,
  home_runs      int          not null,
  walks          int          not null,
  hit_by_pitch   int          not null,
  sac_flies      int          not null,
  strikeouts     int          not null,
  stolen_bases   int          not null,
  caught_stealing int         not null,
  -- run-prevention inputs
  innings_pitched numeric     not null,        -- numeric comes back as a string: Number() it
  earned_runs    int          not null,
  hits_allowed   int          not null,
  walks_allowed  int          not null,
  strikeouts_pitched int      not null,
  home_runs_allowed int       not null,
  updated_at     timestamptz  not null default now(),
  primary key (season, team_id)
);

create table if not exists stat_reliability (
  stat           text         not null,        -- the measure's key, as used by the four pages (chase_rate, hard_hit_rate, k_pct...)
  unit           text         not null check (unit in ('player', 'team')),
  level          text         not null default 'mlb',
  sample_unit    text         not null,        -- what the minimum counts: pa, pitches, bbe, swings, ip, games
  min_sample     numeric      not null,        -- below this the page shows "small sample" or a dash
  r_year_to_year numeric,                       -- the stat's correlation with itself in the next season, players or clubs with enough sample in both
  n_pairs        int,                           -- how many pairs of seasons that R rests on
  first_season   smallint     not null,
  last_season    smallint     not null,
  method         text         not null,        -- plain description of how min_sample was set (kept here so the method note can quote it)
  computed_at    timestamptz  not null default now(),
  primary key (stat, unit, level)
);

create table if not exists player_baselines (
  season         smallint     not null,
  level          text         not null default 'mlb',
  player_id      int          not null,
  role           text         not null check (role in ('bat', 'pitch')),
  measure        text         not null,
  value          numeric,                       -- the player's season value; null when there is no sample at all
  sample         int          not null,        -- the count behind it, in sample_unit
  sample_unit    text         not null,
  league_mean    numeric,                       -- over players of that level, season and role with at least stat_reliability.min_sample
  league_sd      numeric,
  league_n       int,                           -- how many players the league mean and SD rest on
  own_mean       numeric,                       -- his mean across rolling windows this season (starts for pitchers, 20 games or 120 pitches for hitters)
  own_sd         numeric,                       -- and the spread of those windows: the "usual range" the morning file measures against
  own_windows    int,
  updated_at     timestamptz  not null default now(),
  primary key (season, level, player_id, role, measure)
);
create index if not exists idx_player_baselines_player on player_baselines (player_id, season);
create index if not exists idx_player_baselines_measure on player_baselines (season, level, role, measure);
