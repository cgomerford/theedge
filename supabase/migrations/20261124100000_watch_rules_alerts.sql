-- Watchlist rules and alerts for My x9Lab: "Tell me when something changes" (approved mockup "Pitch Shape Lab: Shape & Command", page 4).
-- NOT APPLIED. Rewritten 2026-11-24 from the per-player numeric-threshold model to the mockup's sentence rules. Written for George's review (CLAUDE.md: schema locked -> data layer -> precompute cron -> UI).
--
-- A rule is one sentence: "Tell me when [WHO] [PITCH] [DOES WHAT] [BY] [SEND TO]".
--   WHO       scope: any_follow (every player he follows) | prospects (minor leaguers he follows) | everyone (all of the above, used by roster moves) | player (one named player; what the Follow dialog creates)
--   DOES WHAT signal (below); PITCH = pitch_type (null = any pitch); BY = param (the number the signal needs: mph, shape-score floor; null = "past his own noise line")
--   SEND TO   delivery: bell (always in the bell and on My x9Lab) | bell_email (also in his email, daily or weekly per watch_settings)
-- Signals (the nightly job decides each against the pitcher's OWN history, never a league number, and never fires on fewer than 15 pitches of the type in the start):
--   start_summary  a line after each start (shape + location next to his season)        Pro, param null
--   shape_drift    a pitch's shape moves past his own start-to-start noise line         Pro, param null
--   location       typical miss gets looser or tighter than his usual range              Pro, param null
--   new_pitch      a pitch type goes above 5% of his mix, or below 2%                    Free, param null
--   speed_drop     main fastball down by param mph over a start                          Free, param default 1.5
--   shape_grade    a followed prospect's pitch grades param+ against MLB (Shape Score)   Pro, param default 75
--   first_tracked  a minor leaguer's first outing in a Statcast park                     Free, param null
--   roster_move    injured list, call-up, option, trade (MLB transactions)               Free, param null
-- The tier is enforced on the server (src/lib/watch-rules.ts): a non-Pro account cannot save a Pro signal.
--
-- Three tables, one writer each:
--   watch_rules     written ONLY by src/lib/watch-rules.ts (via /api/me/watch-rules): what a person asked to be told about.
--   watch_settings  written ONLY by src/lib/watch-rules.ts (via /api/me/watch-rules/settings): one row per account, the email schedule (off | daily | weekly).
--   watch_alerts    written ONLY by scripts/compute_watch_alerts.py (nightly cron, after the pitch_events refresh): what changed. The page and the bell only read it.
--   (scripts/compute_watch_alerts.py still targets the old column names; it is reworked in the next step, after this schema is approved. Until then it logs the error and never fails the run.)
-- Thin samples never fire; they are stored as state 'thin' so the page can say so instead of staying silent.
-- Source columns: pitch_events (release_speed, pfx_x/pfx_z, arm_angle, release_pos_x/z, release_extension, release_spin_rate, pitch_type, game_date, pitcher_id). numeric comes back as a string: Number() it.

create table if not exists watch_rules (
  id             uuid primary key default gen_random_uuid(),
  subscriber_id  uuid not null references subscribers(id) on delete cascade,
  scope          text not null check (scope in ('any_follow','prospects','everyone','player')),
  player_id      integer,                                  -- set only when scope = 'player'
  player_name    text,
  signal         text not null check (signal in ('start_summary','shape_drift','location','new_pitch','speed_drop','shape_grade','first_tracked','roster_move')),
  pitch_type     text,                                     -- null = any pitch; otherwise a Savant code such as 'FF', 'SL'
  param          numeric check (param is null or param > 0), -- mph for speed_drop, Shape Score floor for shape_grade; null for the rest
  delivery       text not null default 'bell' check (delivery in ('bell','bell_email')),
  source         text not null default 'user' check (source in ('user','starter')),  -- starter = created by "+ Add" on a starter rule or by the Follow dialog
  active         boolean not null default true,
  created_at     timestamptz not null default now(),
  check ((scope = 'player') = (player_id is not null))
);
create index if not exists watch_rules_subscriber_idx on watch_rules (subscriber_id) where active;
create index if not exists watch_rules_player_idx on watch_rules (player_id) where active and player_id is not null;

create table if not exists watch_settings (
  subscriber_id    uuid primary key references subscribers(id) on delete cascade,
  email_frequency  text not null default 'off' check (email_frequency in ('off','daily','weekly')),
  updated_at       timestamptz not null default now()
);

create table if not exists watch_alerts (
  id              uuid primary key default gen_random_uuid(),
  rule_id         uuid not null references watch_rules(id) on delete cascade,
  subscriber_id   uuid not null references subscribers(id) on delete cascade,
  player_id       integer not null,
  computed_date   date not null,
  pitch_type      text not null default '',                  -- '' = not about one pitch (roster move, first tracked outing)
  signal          text not null,
  state           text not null check (state in ('fired','thin')),  -- thin = a change was seen but a side was under its minimum sample
  baseline_value  numeric,
  recent_value    numeric,
  delta           numeric,
  n_recent        integer not null,
  n_baseline      integer not null,
  game_pk         bigint,                                    -- the start it is about, so the bell can link to it
  read_at         timestamptz,                               -- set when the person opens it (per account, so the bell follows them across devices)
  unique (rule_id, computed_date, pitch_type)
);
create index if not exists watch_alerts_subscriber_idx on watch_alerts (subscriber_id, computed_date desc);
create index if not exists watch_alerts_rule_idx on watch_alerts (rule_id, computed_date desc);

-- pitch_events.play_id: the per-pitch video id, so a flagged pitch can link to Savant's clip page (https://baseballsavant.mlb.com/sporty-videos?playId=<play_id>). LINK-OUT ONLY: MLB's terms rule out
-- embedding, re-hosting or overlaying their video (feasibility research 2026-11-23). Source: Savant game feed baseballsavant.mlb.com/gf?game_pk=<pk> (home_pitchers / away_pitchers -> pitch -> play_id).
-- VERIFIED 2026-11-23 on game 849841 (Sanchez, 650911): gf carries ab_number + pitch_number + play_id per pitch; all 116 of his pitches matched pitch_events on (at_bat_number, pitch_number) with the same pitch_type and velocity (0 mismatches), and sporty-videos?playId= returned 200.
-- Single writer for this column: the play_id backfill script (scripts/backfill_play_ids.py, not written yet); scripts/fetch_statcast_events.py must not write it.
alter table pitch_events add column if not exists play_id text;

-- Bulk setter used by scripts/backfill_play_ids.py (one call per game instead of one update per pitch). Service role only.
create or replace function set_pitch_play_ids(payload jsonb) returns integer
language sql security definer set search_path = public as $$
  with u as (
    update pitch_events pe set play_id = x.play_id
    from jsonb_to_recordset(payload) as x(game_pk bigint, at_bat_number int, pitch_number int, play_id text)
    where pe.game_pk = x.game_pk and pe.at_bat_number = x.at_bat_number and pe.pitch_number = x.pitch_number
    returning 1)
  select count(*)::int from u
$$;
revoke all on function set_pitch_play_ids(jsonb) from public, anon, authenticated;
grant execute on function set_pitch_play_ids(jsonb) to service_role;
