-- Situational Craft (/mlb/lab/situational-craft): three tables. Run this file yourself in the Supabase SQL editor. Additive only: it creates three tables and two indexes and changes nothing that exists.
--
-- What is stored: how much the runners already on base helped or hurt a club's and a hitter's runners-on plate appearances (a model estimate, centred so the league sums to zero), the observed run value beside it,
-- and how much shorter a bat-tracked swing gets with two strikes. There is deliberately NO combined "xSit+" column: the benchmark (pipeline/MODEL_BENCHMARK.md) found a blended score does not predict next season better than xwOBA.
--
-- Ownership, one writer per table: pipeline/export.py writes all three (nightly via .github/workflows/nightly_xsit.yml). Nothing else writes them.
-- Season scores come from a model that never trained on that season (leave-one-season-out), so no row is the model remembering its own training data.
-- Run figures are runs above/below the average of the same base-out state that season (the RE24 change of the plate appearance minus that state's average), summed over the plate appearances with a runner on base ("pa_rob"). Each season's league total is about zero.

create table if not exists situational_craft_team (
  season           smallint     not null,
  team_abbr        text         not null,              -- Savant club code (AZ, ATH, CWS, KC, SD, SF, TB, WSH ...)
  pa_rob           int          not null,              -- plate appearances with at least one runner on base
  raw_re24_rob     real         not null,              -- observed runs above the same-state average, summed (never adjusted)
  xre24_neutral    real,                               -- the model's value with 27.0 ft/s runners, 85 mph arms, Standard alignments and the average park
  speed_bias_runs  real         not null,              -- runs the club's runners-on plate appearances gained from runner speed vs the average runner in the same base-out state (league sums to 0)
  avg_runner_speed real,                               -- mean sprint speed (ft/s) of the runners on base ahead of his hitters
  p_run_obs        real,                               -- share of those plate appearances after which a run scored before the inning ended
  delta_sl_2k      real,                               -- feet: two-strike swing length minus normal, same pitch type and location (negative = shorter). Null before bat tracking (2023)
  two_k_swings     int,                                -- two-strike swings behind delta_sl_2k
  updated_at       timestamptz  not null default now(),
  primary key (season, team_abbr)
);

create table if not exists situational_craft_player (
  season           smallint     not null,
  mlbam_id         int          not null,
  player_name      text,
  team             text,                               -- the club he batted for most often that season
  pa_rob           int          not null,
  raw_re24_rob     real         not null,
  xre24_neutral    real,
  speed_bias_runs  real         not null,
  avg_runner_speed real,
  p_run_obs        real,
  woba             real,                               -- over his runners-on plate appearances
  xwoba            real,
  k_pct            real,
  delta_sl_2k      real,                               -- shrunk toward the league mean by n / (n + M); null under 25 two-strike swings
  delta_sl_2k_raw  real,                               -- before shrinking
  two_k_swings     int,
  updated_at       timestamptz  not null default now(),
  primary key (season, mlbam_id)
);
create index if not exists idx_sc_player_season_team on situational_craft_player (season, team);

-- One row per season: how the model did and the benchmark numbers the page shows beside the methodology.
create table if not exists situational_craft_meta (
  season                   smallint     primary key,
  model_version            text         not null,
  rmse                     real,                       -- out-of-season error of the run-value model on balls in play with runners on
  rmse_naive               real,                       -- the same error for a plain base-out lookup
  n_bip_rob                int,
  swing_stability          jsonb,                      -- split-half r, M and the league mean of the two-strike swing change
  league_runner_speed      real,
  league_speed_bias_per_100 real,
  league_p_run_obs         real,
  benchmark                jsonb,                      -- numbers from pipeline/benchmark.json (Phase 2)
  updated_at               timestamptz  not null default now()
);
