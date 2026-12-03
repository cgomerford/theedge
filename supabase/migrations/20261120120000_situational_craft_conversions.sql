-- Situational Craft: runner conversions. Run this file yourself in the Supabase SQL editor. Additive only: two nullable columns, nothing else changes.
-- Writer is still pipeline/export.py (single writer of both tables).
--
-- conversions: jsonb keyed by situation, each {n, done, credit}:
--   A  runner on 3rd, fewer than 2 outs        done = a run scored on the play
--   B  runner on 2nd (3rd empty), < 2 outs     done = he reached 3rd or scored
--   C  runner on 1st only, < 2 outs            done = a runner reached scoring position or better (the hitter's own double counts)
--   n = situations faced, done = how many converted, credit = how many of the conversions the speed of the runners on base added vs the average runner in the same base-out state (the league sums to zero).
alter table situational_craft_team   add column if not exists conversions jsonb;
alter table situational_craft_player add column if not exists conversions jsonb;
