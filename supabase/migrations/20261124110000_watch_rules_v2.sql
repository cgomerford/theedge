-- Replaces the OLD watch_rules / watch_alerts (per-player numeric thresholds: columns metric, threshold, window_days, ...) with the sentence-rule model of 20261124100000_watch_rules_alerts.sql.
-- Why a second file: 20261124100000 was applied in its first form, and `create table if not exists` skips tables that already exist, so the new columns (scope, signal, delivery, ...) never arrived.
-- CHECKED 2026-11-24 before writing this: watch_rules = 0 rows and watch_alerts = 0 rows, so dropping loses nothing. Safe to run more than once only while those tables hold no rows you want.
-- watch_settings did not exist in the first form; it is created here if missing.
drop table if exists watch_alerts;
drop table if exists watch_rules;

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

