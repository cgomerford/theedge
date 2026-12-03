-- Situational Craft v2 (/mlb/lab/situational-craft): three NEW tables. Run this file yourself in the Supabase SQL editor. Additive only: it creates three tables, one index and read policies, and changes nothing that exists.
--
-- What is stored: each club's and hitter's runners-on run figures with the environment taken out one confounder at a time (runner speed, outfield arms, outfield range and alignment, ballpark),
-- the situational pillars (shrunk toward the league mean), and xSit+ v2, a DESCRIPTIVE blend of the pillars (mean 100, SD 10). xSit+ v2 does not predict next season better than xwOBA
-- (pipeline/MODEL_BENCHMARK_v2.md, Experiment 6) and the page says so beside it.
--
-- Ownership, one writer per table: pipeline/export_v2.py writes all three (nightly via .github/workflows/nightly_xsit.yml). Nothing else writes them. The v1 tables (situational_craft_team/_player/_meta) are untouched and keep pipeline/export.py as their writer.
-- Run figures are runs above/below the average of the same base-out state that season, summed over plate appearances with a runner on base; the four bias columns are centred the same way, so each sums to about zero over the league.

create table if not exists situational_craft_v2_team (
  season                    smallint    not null,
  team_abbr                 text        not null,          -- Savant club code (AZ, ATH, CWS, KC, SD, SF, TB, WSH ...)
  pa                        int,                           -- all plate appearances
  pa_rob                    int         not null,          -- plate appearances with a runner on base
  xwoba                     real,
  woba                      real,
  raw_re24                  real,                          -- observed runs above the same-state average (never adjusted)
  xre24_neutral             real,                          -- the batted balls' worth with average runners, arms, range and every park averaged
  xre24_park_actual         real,                          -- the same, but in the park where each ball was hit
  speed_bias_runs           real,                          -- runs the runners' speed added vs a 27.0 ft/s runner (centred)
  arm_bias_runs             real,                          -- runs the outfield arms faced added vs that season's average arm at each spot (centred)
  oaa_bias_runs             real,                          -- runs the outfielders' range and the alignment added vs 0 OAA / Standard (centred)
  park_bias_runs            real,                          -- runs the ballpark added vs the average of all 30 parks, for the same batted ball (centred)
  total_env_bias_runs       real,
  sva_4c                    real,                          -- runs above what xwOBA and the base-out mix predict
  prdout_pct                real,                          -- share of the batter's outs with a runner on that moved a runner up or scored one
  gidp_pct                  real,                          -- double plays per ball in play with a runner on first and < 2 outs
  gidp                      int,
  oppo_pct                  real,                          -- balls in play more than 15 degrees to the opposite field
  ld_pct                    real,
  delta_spray_sit           real,                          -- degrees toward the opposite field in advancing states, same pitch type and location
  two_k_sva                 real,                          -- runs per 100 two-strike plate appearances above what xwOBA predicts
  bunt_exec                 real,                          -- runs per bunt above the average bunt in the same state
  xsacfly_plus              real,                          -- tag-up scoring per chance vs league (100 = league), neutral runner and arms
  gidp_avoid                real,                          -- double plays avoided per 100 chances vs league
  park_factor               real,                          -- Savant 3-year wOBA park index of the home park (diagnostic)
  opp_oaa_faced             real,                          -- average summed OAA of the three outfielders behind its balls in play
  xsit_plus_v2              real,                          -- descriptive blend, 30 clubs, mean 100 / SD 10
  xsit_plus_v2_park_actual  real,
  pillars                   jsonb,                         -- {pillar: [club figure, sample]} for the page's live re-weighting
  spray_shift               jsonb,                         -- {empty: [mean angle, n], adv: [mean angle, n]} on outer-half pitches
  updated_at                timestamptz not null default now(),
  primary key (season, team_abbr)
);

create table if not exists situational_craft_v2_player (
  season                    smallint    not null,
  mlbam_id                  int         not null,
  player_name               text,
  team                      text,                          -- the club he batted for most often that season
  pa                        int,
  pa_rob                    int         not null,
  woba                      real,                          -- over all his plate appearances
  xwoba                     real,
  k_pct                     real,
  ld_pct                    real,
  oppo_pct                  real,
  gidp                      int,
  gidp_per_100bip           real,                          -- with a runner on first and < 2 outs
  dp_chances                int,
  sf                        int,
  sh                        int,
  raw_re24                  real,
  xre24_neutral             real,
  xre24_park_actual         real,
  speed_bias_runs           real,
  arm_bias_runs             real,
  oaa_bias_runs             real,
  park_bias_runs            real,
  total_env_bias_runs       real,
  sva_4c                    real,                          -- unshrunk runs
  delta_spray_sit           real,                          -- shrunk
  delta_sl_2k               real,                          -- feet, unshrunk; null before bat tracking
  two_k_sva                 real,                          -- shrunk, runs per 100
  bunt_exec                 real,
  bunt_n                    int,
  xsacfly_plus              real,                          -- shrunk
  gidp_avoid                real,                          -- shrunk
  xsit_plus_v2              real,                          -- descriptive blend; pool = hitters with 100+ runners-on PAs
  xsit_plus_v2_park_actual  real,
  eb_shrunk_flag            boolean,                       -- under 100 runners-on PAs: heavily shrunk, shown greyed
  pillars                   jsonb,                         -- {pillar: [raw figure, sample]} so the page can re-shrink and re-weight in the browser
  spray_shift               jsonb,
  updated_at                timestamptz not null default now(),
  primary key (season, mlbam_id)
);
create index if not exists idx_sc2_player_season_team on situational_craft_v2_player (season, team);

create table if not exists situational_craft_v2_meta (
  season          smallint    primary key,
  model_version   text        not null,
  rmse            real,                                    -- out-of-season error per ball in play with runners on
  rmse_naive      real,                                    -- the same for a plain base-out lookup
  n_bip_rob       int,
  n_tagup_flies   int,                                     -- caught outfield flies valued with the tag-up model
  arm_baselines   jsonb,                                   -- {lf, cf, rf, of} mph, measured from Savant that season
  stability       jsonb,                                   -- {pillar: {M, r_half, league_mean}}
  weights         jsonb,                                   -- the ridge weights of the blend
  pool_pa         int,
  league          jsonb,
  benchmark       jsonb,                                   -- Phase 2 numbers (probes, ablation, parks, next-season test)
  updated_at      timestamptz not null default now()
);

-- public read (the page reads with the service key; these keep the tables readable to the anon key too), no public write
alter table situational_craft_v2_team   enable row level security;
alter table situational_craft_v2_player enable row level security;
alter table situational_craft_v2_meta   enable row level security;
create policy "sc2 team read"   on situational_craft_v2_team   for select using (true);
create policy "sc2 player read" on situational_craft_v2_player for select using (true);
create policy "sc2 meta read"   on situational_craft_v2_meta   for select using (true);
