-- pitch_events: add the pitcher's arm angle on each pitch (Savant arm_angle, degrees) so location and shape can be matched on arm slot per pitch (Phase 2 of the like-for-like baseline).
-- Single writer is unchanged: scripts/fetch_statcast_events.py. Run this file, then backfill with that script's date-range options (see the note given with the script change).
-- Nullable: rows written before the backfill stay NULL (an empty state, never a guess).
alter table pitch_events add column if not exists arm_angle numeric;
