-- tto_lab_hitters_milb: one row per batter x level x season for the Three True Outcomes Lab's minor-league view (/mlb/lab/true-outcomes).
-- Counts only (plate appearances, strikeouts, walks, home runs), so every rate on the page can show its sample. The minors carry no batted-ball tracking or wOBA here, so those lab measures stay MLB-only.
--
-- Single writer: scripts/build_tto_lab_milb.py (.github/workflows/tto-lab.yml). Nothing else writes it. It reads milb_pa (owner: scripts/build_milb_pa.py) through tto_lab_milb_counts below,
-- so the count happens inside Postgres and no plate appearance row crosses the wire. Run build_games.py and build_milb_pa.py for the same levels and seasons first.
--
--   level   aaa, aa, higha or a. 'a' is Single-A: milb_pa labels the Florida State League 'fsl' and the Carolina and California Leagues 'a', and the lab shows them as one level.
--   k       milb_pa.event_type beginning 'strikeout' (strikeout, and a strikeout with a double play)   bb  walk and intent_walk   hr  home_run   (hit by pitch is none of the three)
--   Regular season only (game_type 'R').
-- Run this file yourself in the Supabase SQL editor. Additive: it creates one table, one index and one function.
create table if not exists tto_lab_hitters_milb (
  season      int          not null,
  level       text         not null check (level in ('aaa', 'aa', 'higha', 'a')),
  batter_id   int          not null,
  name        text,
  team        text,
  pa          int          not null,
  k           int          not null,
  bb          int          not null,
  hr          int          not null,
  updated_at  timestamptz  not null default now(),
  primary key (season, level, batter_id)
);
create index if not exists idx_tto_lab_milb_level on tto_lab_hitters_milb (level, season, pa);

create or replace function tto_lab_milb_counts(p_level text, p_season int)
returns table (batter_id int, pa int, k int, bb int, hr int, team_id int)
language sql stable as $$
  select m.batter_id,
         count(*)::int,
         (count(*) filter (where m.event_type like 'strikeout%'))::int,
         (count(*) filter (where m.event_type in ('walk', 'intent_walk')))::int,
         (count(*) filter (where m.event_type = 'home_run'))::int,
         ((array_agg(m.batter_team_id order by m.game_date desc, m.at_bat_number desc))[1])::int
  from milb_pa m
  where m.season = p_season and m.game_type = 'R'
    and (m.level = p_level or (p_level = 'a' and m.level = 'fsl'))
  group by m.batter_id
  order by m.batter_id
$$;
