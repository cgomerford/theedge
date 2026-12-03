-- The MLB test, data layer step 1 of 3. Two tables, each with ONE writer script. Run this file yourself in the Supabase SQL editor before either script is run.
-- Pages read these rows (and the tables built from them in step 3) only; nothing is computed in a render path. Minor-league levels stay in their own rows (level column) and are never mixed with MLB.
--
--   milb_pa              one row per MINOR-LEAGUE plate appearance: who batted, which pitcher he faced, how it ended and the situation. This is the link that lets us say, for any batter or pitcher, WHO
--                        he faced, and (joined to player_mlb_outcome) how those opponents went on to do in the major leagues. It also carries the count, outs, inning and runners so a result can be read in
--                        a major-league situation (two outs, runners in scoring position, late and close). The pitch-level facts (speed, movement, location, arm angle) stay in pitch_events_milb; this
--                        table is the plate-appearance spine that joins them to people. Single writer: scripts/build_milb_pa.py (MLB Stats API stats=playLog, one call per batter per season per level;
--                        curl-verified 2026-11-14: each row names the pitcher, batter side, pitcher hand, game_pk, at-bat number, count, outs, inning, runners and the event type).
--   player_mlb_outcome   one row per player and role: did he reach the majors, how much did he play there and how well, as counts and a relative rate, plus a tier worked out from fixed thresholds that live in
--                        ONE config at the top of the writer (so they can be tuned and quoted in the method note). Single writer: scripts/build_player_mlb_outcome.py (MLB Stats API /people hydrate career
--                        and yearByYear stats for sport 1, batched 100 ids a call). Rebuilt nightly so a call-up moves a player's tier the next morning.
--
-- Wording rule for every page built on these: the tier describes what a player HAS done in the majors so far ("has produced"), never what he will do.

create table if not exists milb_pa (
  game_pk        bigint       not null,
  at_bat_number  smallint     not null,             -- the game's own at-bat counter; (game_pk, at_bat_number) is one plate appearance
  level          text         not null check (level in ('aaa', 'aa', 'higha', 'a', 'fsl', 'rk')),
  season         smallint     not null,
  game_date      date         not null,
  game_type      text         not null,             -- MLB Stats API gameType: R regular, F/D/L/W postseason
  batter_id      int          not null,
  pitcher_id     int          not null,
  batter_team_id int,
  pitcher_team_id int,
  bat_side       char(1),                           -- the side he batted from in this plate appearance ('L' or 'R'; a switch hitter is the side he used)
  p_throws       char(1),
  event_type     text         not null,             -- MLB Stats API eventType: strikeout, walk, single, home_run, field_out, ... kept as the API writes it
  is_ab          boolean      not null,
  is_hit         boolean      not null,
  balls          smallint,                          -- the count on the pitch that ended the plate appearance
  strikes        smallint,
  outs           smallint,                          -- outs when the plate appearance began
  inning         smallint,
  is_top         boolean,
  on_1b          boolean,
  on_2b          boolean,
  on_3b          boolean,
  last_pitch_type text,                             -- the pitch that ended it (Savant-style code, e.g. FF); NULL where the level does not tag pitches
  updated_at     timestamptz  not null default now(),
  primary key (game_pk, at_bat_number)
);
create index if not exists idx_milb_pa_batter  on milb_pa (batter_id, level, season);
create index if not exists idx_milb_pa_pitcher on milb_pa (pitcher_id, level, season);
create index if not exists idx_milb_pa_season  on milb_pa (level, season, game_date);

create table if not exists player_mlb_outcome (
  player_id      int          not null,
  role           text         not null check (role in ('bat', 'pitch')),
  full_name      text,
  debut_date     date,                              -- NULL = has not appeared in a major-league game
  first_mlb_season smallint,
  last_mlb_season  smallint,
  mlb_seasons    smallint     not null default 0,
  mlb_sample     int          not null default 0,   -- major-league plate appearances (bat) or batters faced (pitch)
  mlb_ip         numeric,                           -- innings pitched (pitch only); numeric comes back as a string: Number() it
  mlb_rel_ops    numeric,                           -- his OPS (bat) or the OPS against him (pitch) divided by the league's OPS in each season he played, weighted by that season's sample. 1.00 = a league-average player. For pitchers a LOWER number is better.
  mlb_era        numeric,                           -- pitch only
  tier           text         not null check (tier in ('not_reached', 'brief', 'regular', 'established', 'star')),
  tier_rule      text         not null,             -- the thresholds the tier was set with, written out, so the page and the method note quote the same words
  computed_at    timestamptz  not null default now(),
  primary key (player_id, role)
);
create index if not exists idx_player_mlb_outcome_tier on player_mlb_outcome (role, tier);
