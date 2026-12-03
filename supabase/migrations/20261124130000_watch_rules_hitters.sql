-- Hitter rules. A watchlist rule is role-specific: pitcher signals are about pitches (shape_drift, location, new_pitch, speed_drop, shape_grade, start_summary), hitter signals are about batted balls,
-- and roster_move / first_tracked apply to both. Adds the two hitter signals to the allowed list on watch_rules.
--   spray_shift     where he hits the ball (pull rate, spray angle) moves past his own noise line, on enough batted balls   Pro
--   contact_change  how hard he hits it (hard-hit and barrel rate) moves past his own noise line, on enough batted balls    Pro
-- Not evaluated by the nightly job yet (compute_watch_alerts.py reports them as "not evaluated yet"). The role check for a rule about one named player is made in src/lib/watch-rules.ts.
alter table watch_rules drop constraint if exists watch_rules_signal_check;
alter table watch_rules add constraint watch_rules_signal_check check (signal in ('start_summary','shape_drift','location','new_pitch','speed_drop','shape_grade','first_tracked','roster_move','spray_shift','contact_change'));
