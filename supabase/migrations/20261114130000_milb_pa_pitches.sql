-- The MLB test: how many pitches each plate appearance lasted, so the page can show the number of pitches a hitter has seen (and a pitcher has thrown) against each opponent.
-- Run this file yourself in the Supabase SQL editor, then re-run scripts/build_milb_pa.py (it fills the column from the same play log, the upsert merges). Additive only.
-- Source: stats=playLog, stat.play.pitchNumber on the pitch that ended the plate appearance (curl-verified 2026-11-14: it equalled the count of pitches in the game feed for 5 of 5 plate appearances checked).
alter table milb_pa add column if not exists pitches smallint;
