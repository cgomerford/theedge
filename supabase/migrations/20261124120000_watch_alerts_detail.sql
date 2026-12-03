-- Roster-move alerts need to say WHAT happened and to dedupe per move, and an "any follow" rule can fire for several players on one day.
-- watch_alerts holds 0 rows (checked 2026-11-24), so changing its uniqueness is safe.
--   detail          one line for the bell / My x9Lab / email, e.g. the MLB transaction description ("Optioned RHP X to Triple-A Y")
--   transaction_id  team_transactions.transaction_id for roster-move alerts (null for the pitch signals)
-- Uniqueness was (rule_id, computed_date, pitch_type); it now also includes the player and the transaction, so two players (or two moves) on the same day each get an alert, and re-running the nightly job never doubles one.
-- Single writer is unchanged: scripts/compute_watch_alerts.py.
alter table watch_alerts add column if not exists detail text;
alter table watch_alerts add column if not exists transaction_id bigint;
alter table watch_alerts drop constraint if exists watch_alerts_rule_id_computed_date_pitch_type_key;
create unique index if not exists watch_alerts_unique_idx on watch_alerts (rule_id, computed_date, player_id, pitch_type, coalesce(transaction_id, 0));
