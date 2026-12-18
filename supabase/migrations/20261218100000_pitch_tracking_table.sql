-- One pitcher's Savant-style "Pitch Tracking" table: one row per season x pitch type, regular season only, from pitch_events (the VM Postgres).
-- Read-only function; creates nothing else and changes no data. Called through PostgREST (supa.rpc('pitch_tracking_table', { p_pitcher })).
-- Definitions follow Baseball Savant's player-page table (checked against a live Savant page, 2026-12-18):
--   #, #RHB, #LHB  pitches thrown, and to right- and left-handed batters        %  share of all his pitches that season
--   PA / AB        plate appearances / at-bats that ENDED on this pitch type     H, 1B, 2B, 3B, HR, SO  from the ending pitch's result
--   BBE            balls in play (description hit_into_play*)                   BA = H/AB, SLG = TB/AB
--   xBA, xSLG      Statcast expected values on balls in play, summed over his at-bats and divided by his at-bats that have a tracked result: a strikeout counts as 0,
--                  a ball in play with no tracking data (no expected value) is left out of the denominator. Checked: this reproduces Savant's .244 / .343 for a 102-AB sinker.
--   wOBA           sum(woba_value) / sum(woba_denom) on plate appearances       xwOBA  the same with Statcast's expected value on contact
--                  KNOWN DIFFERENCE: woba_value is Statcast's per-event value (fixed weights: walk .7, single .9, double 1.25, home run 2.0). Savant's player page re-weights by season,
--                  so its wOBA can differ by a few points (this sinker: .373 here, .360 on Savant). xwOBA matches exactly. Deriving our own season weights is an open item.
--   EV, LA         mean exit velocity / launch angle on balls in play           Spin, Ext  mean spin rate / extension
--   Whiff%         swings and misses / swings                                   PutAway%  strikeouts / pitches thrown with two strikes
-- Rates are NULL (never 0) when the denominator is 0. Numerics are returned as double precision so the client does not receive strings.

create or replace function public.pitch_tracking_table(p_pitcher integer)
returns table (
  season integer, pitch_type text, n integer, n_rhb integer, n_lhb integer, pct double precision, mph double precision,
  pa integer, ab integer, h integer, b1 integer, b2 integer, b3 integer, hr integer, so integer, bbe integer,
  ba double precision, xba double precision, slg double precision, xslg double precision, woba double precision, xwoba double precision,
  ev double precision, la double precision, spin double precision, ext double precision, whiff_pct double precision, putaway_pct double precision
)
language sql stable security definer set search_path = public
as $$
  with p as (
    select extract(year from e.game_date)::int as season, e.pitch_type, e.stand, e.release_speed, e.release_spin_rate, e.release_extension,
           e.description, e.events, e.strikes, e.launch_speed, e.launch_angle, e.woba_value, e.woba_denom, e.estimated_woba, e.estimated_ba, e.estimated_slg,
           (e.events in ('field_out','strikeout','single','walk','double','home_run','force_out','grounded_into_double_play','hit_by_pitch','sac_fly','field_error',
                         'sac_bunt','triple','intent_walk','fielders_choice','double_play','fielders_choice_out','strikeout_double_play','catcher_interf',
                         'sac_fly_double_play','sac_bunt_double_play','triple_play')) as is_pa,
           (e.events in ('field_out','strikeout','single','double','home_run','force_out','grounded_into_double_play','field_error','triple','fielders_choice',
                         'double_play','fielders_choice_out','strikeout_double_play','triple_play')) as is_ab,
           (e.description like 'hit_into_play%') as is_bip,
           (e.description in ('swinging_strike','swinging_strike_blocked','foul_tip')) as is_whiff,
           (e.description in ('swinging_strike','swinging_strike_blocked','foul_tip','foul','hit_into_play','hit_into_play_no_out','hit_into_play_score','foul_bunt','missed_bunt','bunt_foul_tip')) as is_swing
    from public.pitch_events e
    join public.games g on g.game_pk = e.game_pk and g.game_type = 'R'
    where e.pitcher_id = p_pitcher and e.pitch_type is not null
  ),
  tot as (select season, count(*) as all_n from p group by season)
  select p.season, p.pitch_type,
         count(*)::int, (count(*) filter (where p.stand = 'R'))::int, (count(*) filter (where p.stand = 'L'))::int,
         100.0 * count(*) / t.all_n, avg(p.release_speed)::double precision,
         (count(*) filter (where p.is_pa))::int, (count(*) filter (where p.is_ab))::int,
         (count(*) filter (where p.events in ('single','double','triple','home_run')))::int,
         (count(*) filter (where p.events = 'single'))::int, (count(*) filter (where p.events = 'double'))::int,
         (count(*) filter (where p.events = 'triple'))::int, (count(*) filter (where p.events = 'home_run'))::int,
         (count(*) filter (where p.events in ('strikeout','strikeout_double_play')))::int,
         (count(*) filter (where p.is_bip))::int,
         (count(*) filter (where p.events in ('single','double','triple','home_run')))::double precision / nullif(count(*) filter (where p.is_ab), 0),
         (sum(p.estimated_ba) filter (where p.is_ab))::double precision / nullif(count(*) filter (where p.is_ab and not (p.is_bip and p.estimated_ba is null)), 0),
         (count(*) filter (where p.events = 'single') + 2.0 * count(*) filter (where p.events = 'double') + 3.0 * count(*) filter (where p.events = 'triple')
            + 4.0 * count(*) filter (where p.events = 'home_run')) / nullif(count(*) filter (where p.is_ab), 0),
         (sum(p.estimated_slg) filter (where p.is_ab))::double precision / nullif(count(*) filter (where p.is_ab and not (p.is_bip and p.estimated_slg is null)), 0),
         (sum(p.woba_value) filter (where p.woba_denom > 0))::double precision / nullif(sum(p.woba_denom) filter (where p.woba_denom > 0), 0),
         (sum(coalesce(p.estimated_woba, p.woba_value)) filter (where p.woba_denom > 0))::double precision / nullif(sum(p.woba_denom) filter (where p.woba_denom > 0), 0),
         (avg(p.launch_speed) filter (where p.is_bip))::double precision, (avg(p.launch_angle) filter (where p.is_bip))::double precision,
         avg(p.release_spin_rate)::double precision, avg(p.release_extension)::double precision,
         100.0 * (count(*) filter (where p.is_whiff)) / nullif(count(*) filter (where p.is_swing), 0),
         100.0 * (count(*) filter (where p.strikes = 2 and p.events in ('strikeout','strikeout_double_play'))) / nullif(count(*) filter (where p.strikes = 2), 0)
  from p join tot t on t.season = p.season
  group by p.season, p.pitch_type, t.all_n
  order by p.season desc, count(*) desc;
$$;

revoke all on function public.pitch_tracking_table(integer) from public, anon, authenticated;
grant execute on function public.pitch_tracking_table(integer) to service_role;
notify pgrst, 'reload schema';
