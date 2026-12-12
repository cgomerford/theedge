-- NOT APPLIED. Awaiting George's approval (2026-12-08).
-- WHERE: GCP Cloud SQL is the system of record (CLAUDE.md §2), but src/lib/watch-rules.ts still reads watch_rules
-- through the legacy Supabase client. Confirm which database holds the live watch_rules table before applying,
-- and apply it there (and move watch-rules.ts to getGcpSqlPool() if the table is on Cloud SQL).
--
-- My x9Lab v3 rule builder (Section 2): the fields the Guided builder shows under
-- "Saves after the rules migration", plus "Override" for overlapping rules.
--
-- Additive only: every new column has a default that reproduces today's behaviour, so existing rules
-- keep firing exactly as now. Safe to run more than once (if not exists / guarded constraints).
--
-- Single writer: watch_rules is written only by src/lib/watch-rules.ts (the /api/me/watch-rules routes);
-- watch_alerts only by scripts/compute_watch_alerts.py. That does not change.
--
-- Nightly job changes needed BEFORE the UI starts sending these fields (scripts/compute_watch_alerts.py):
--   1. recover_param: after a rule fires for a player (+ pitch), do not fire again until the outing value
--      comes back past recover_param (hysteresis). Needs the last fired value per (rule, player, pitch):
--      read it from watch_alerts (state = 'fired', latest computed_date). No new table.
--   2. min_sample: skip (state = 'thin') when the outing's n is under min_sample. Today a fixed minimum
--      per signal is used; null keeps it.
--   3. once_per_outing: when true (default, = today), at most one alert per (rule, player, game).
--   4. channel: 'inbox' = bell only, 'digest' = bell + daily email, 'push' = bell + instant (no push
--      service exists yet; keep 'push' refused by the API until it does).
--   5. exclude_player_ids: a broad rule skips these players ("Override": the player's own rule wins).
-- Then: src/lib/watch-rules.ts accepts the new fields (validation mirrors the checks below), and the
-- builder stops labelling them as pending.

alter table watch_rules add column if not exists recover_param numeric;
alter table watch_rules add column if not exists min_sample integer;
alter table watch_rules add column if not exists once_per_outing boolean not null default true;
alter table watch_rules add column if not exists channel text not null default 'inbox';
alter table watch_rules add column if not exists exclude_player_ids integer[] not null default '{}';

-- Keep channel in step with the existing delivery column for rules that already exist.
update watch_rules set channel = case when delivery = 'bell_email' then 'digest' else 'inbox' end
where channel = 'inbox' and delivery = 'bell_email';

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'watch_rules_channel_check') then
    alter table watch_rules add constraint watch_rules_channel_check check (channel in ('inbox', 'digest', 'push'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'watch_rules_recover_check') then
    alter table watch_rules add constraint watch_rules_recover_check check (recover_param is null or recover_param >= 0);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'watch_rules_min_sample_check') then
    alter table watch_rules add constraint watch_rules_min_sample_check check (min_sample is null or min_sample between 1 and 500);
  end if;
  -- exclusions only make sense on a broad rule
  if not exists (select 1 from pg_constraint where conname = 'watch_rules_exclude_scope_check') then
    alter table watch_rules add constraint watch_rules_exclude_scope_check check (scope <> 'player' or cardinality(exclude_player_ids) = 0);
  end if;
end $$;
