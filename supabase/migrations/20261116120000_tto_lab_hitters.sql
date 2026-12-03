-- tto_lab_hitters: one row per batter x season for the Three True Outcomes Lab (/mlb/lab/true-outcomes). Counts, not rates, so every rate on the page can show the sample behind it.
-- It joins what three tables already hold (batter_tto, batter_contact_profile, pitch_events) so the page reads one table and never aggregates at request time.
--
-- Single writer: .github/workflows/tto-lab.yml (scripts/build_tto_lab.py). Nothing else writes it.
--
--   pa, k, bb, hr, gb, ld, fb, pu   from batter_tto (regular season)
--   n_bbe, barrel, air, pull_air    from batter_contact_profile (period = 'season'): batted balls Statcast fully tracked, barrels, air balls (fly ball + line drive + popup), pulled air balls
--   gb_bbe                          ground balls among those n_bbe
--   woba_num, woba_den              sum of Savant's woba_value and woba_denom over the regular season, so wOBA = woba_num / woba_den
--   ev_sum, ev_n, hh_n              sum of launch_speed, batted balls with a launch_speed, and those at 95 mph or harder
create table if not exists tto_lab_hitters (
  season      int          not null,
  batter_id   int          not null,
  name        text,
  team        text,
  pa          int          not null,
  k           int          not null,
  bb          int          not null,
  hr          int          not null,
  gb          int          not null,
  ld          int          not null,
  fb          int          not null,
  pu          int          not null,
  n_bbe       int          not null default 0,
  barrel      int          not null default 0,
  air         int          not null default 0,
  pull_air    int          not null default 0,
  gb_bbe      int          not null default 0,
  woba_num    numeric      not null default 0,
  woba_den    int          not null default 0,
  ev_sum      numeric      not null default 0,
  ev_n        int          not null default 0,
  hh_n        int          not null default 0,
  updated_at  timestamptz  not null default now(),
  primary key (season, batter_id)
);
