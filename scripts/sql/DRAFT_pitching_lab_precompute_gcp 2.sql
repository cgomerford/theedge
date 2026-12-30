-- DRAFT for George's review (2026-12-08). NOT APPLIED. Do not run until approved.
--
-- Why: the Pitching Lab downloads each pitcher's season log live from Baseball Savant through /api/mlb/pitch-log
-- (about 1.8 MB, about 8 s cold). The browser now shares one copy per visit, but the first load is still slow
-- and still a live upstream fetch. These two tables move it to the house pattern: cron -> Python -> Cloud SQL -> page.
--
-- Writer (single writer for both): scripts/sync_pitching_lab.py (to be written), nightly after the Savant
-- day-by-day ingest. Scope: MLB pitchers with 1+ pitch this season; Triple-A / FSL stay on the live path for now.

-- 1. The season pitch log, one row per pitcher-season, stored compressed as the exact JSON the API serves today
--    (PitcherPitchLog). The route reads this first and falls back to the live path when the row is missing or stale.
--    The Pro / non-Pro field stripping stays in the route, so the stored row is the full log and never leaves the server as-is.
create table if not exists pitching_lab_log (
  pitcher_id   integer     not null,
  season       integer     not null,
  level        text        not null default 'mlb',
  pitches      integer     not null,             -- row count, for sanity checks and the "n" shown on the page
  last_game    date,                              -- newest game in the log (staleness check)
  log_gz       bytea       not null,              -- gzip(JSON of PitcherPitchLog)
  updated_at   timestamptz not null default now(),
  primary key (pitcher_id, season, level)
);

-- 2. Per-pitch-type season summary: the numbers the Overview dashboard shows (table, movement plot, fingerprint),
--    so the Overview can render server-side without the 1.8 MB log at all.
create table if not exists pitching_lab_arsenal (
  pitcher_id   integer     not null,
  season       integer     not null,
  level        text        not null default 'mlb',
  pitch_type   text        not null,             -- Savant code: FF, SI, ST ...
  n            integer     not null,             -- pitches thrown
  usage        numeric,                           -- share of all his pitches
  usage_vs_l   numeric,
  usage_vs_r   numeric,
  velo         numeric,                           -- mph
  ivb          numeric,                           -- induced vertical break, inches
  hb_arm       numeric,                           -- horizontal break, inches, arm side positive
  spin         numeric,
  extension    numeric,
  swings       integer,
  whiff        numeric,                           -- whiffs / swings
  csw          numeric,                           -- (called strikes + whiffs) / pitches
  pa           integer,                           -- plate appearances ending on this pitch
  xwoba        numeric,
  pct_velo     integer,                           -- percentile among same-hand pitchers, same type, 100+ pitches (0-99)
  pct_ivb      integer,
  pct_hb       integer,
  pct_pool_n   integer,                           -- size of that comparison pool
  count_mix    jsonb,                             -- { "0-0": {n, share}, ... } this pitch's share in each count
  updated_at   timestamptz not null default now(),
  primary key (pitcher_id, season, level, pitch_type)
);
create index if not exists pitching_lab_arsenal_season_type on pitching_lab_arsenal (season, level, pitch_type);
-- Remember: numeric comes back from pg as a string -> Number() in the reader.
