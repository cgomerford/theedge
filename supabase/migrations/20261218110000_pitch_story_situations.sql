-- The "When he throws it" tab of the Pitch Shape pitch story: one pitcher's one pitch type in one regular season, split by the situation it was thrown in.
-- Read-only function on pitch_events + games (the VM Postgres); changes no data. Called through PostgREST: supa.rpc('pitch_story_situations', { p_pitcher, p_type, p_season }).
-- Returns ONE jsonb object. Every group carries BOTH denominators the page needs: n_all (all of his pitches in that situation, any type) and n (this pitch type),
-- plus swings, whiffs (swings and misses, foul tips included), and xwOBA parts (x_num / x_den: sum of the expected wOBA over, and the count of, plate appearances this pitch ended).
--   counts  balls x strikes before the pitch (12 cells)      side   batter side: 'same' = same hand as the pitcher, 'opp' = opposite (switch hitters are batting the other way, as Statcast records)
--   bases   'empty', 'first' (runner on 1st only), 'risp' (a runner on 2nd or 3rd)      tto  times through the order (1, 2, 3+)      prev  the pitch type before it in the same plate appearance ('' = first pitch)
-- Definitions match the Pitch Tracking table (20261218100000). Rates are computed by the page, never here, so a rate can never print without its n.

create or replace function public.pitch_story_situations(p_pitcher integer, p_type text, p_season integer)
returns jsonb
language sql stable security definer set search_path = public
as $$
  with a as (
    select e.pitch_type, e.balls, e.strikes, e.stand, e.p_throws, e.on_1b, e.on_2b, e.on_3b, e.times_through_order, e.description, e.woba_denom, e.estimated_woba, e.woba_value,
           lag(e.pitch_type) over (partition by e.game_pk, e.at_bat_number order by e.pitch_number) as prev_type
    from public.pitch_events e
    join public.games g on g.game_pk = e.game_pk and g.game_type = 'R'
    where e.pitcher_id = p_pitcher and extract(year from e.game_date)::int = p_season and e.pitch_type is not null
  ), f as (
    select *,
      (pitch_type = p_type) as is_t,
      (description in ('swinging_strike','swinging_strike_blocked','foul_tip','foul','hit_into_play','hit_into_play_no_out','hit_into_play_score','foul_bunt','missed_bunt','bunt_foul_tip')) as is_swing,
      (description in ('swinging_strike','swinging_strike_blocked','foul_tip')) as is_whiff,
      case when stand = p_throws then 'same' when stand is not null and p_throws is not null then 'opp' end as side,
      case when on_2b is not null or on_3b is not null then 'risp' when on_1b is not null then 'first' else 'empty' end as bases,
      least(times_through_order, 3) as tto
    from a
  )
  select jsonb_build_object(
    'total', (select jsonb_build_object('n_all', count(*), 'n', count(*) filter (where is_t), 'swings', count(*) filter (where is_t and is_swing), 'whiffs', count(*) filter (where is_t and is_whiff)) from f),
    'counts', coalesce((select jsonb_agg(jsonb_build_object('balls', balls, 'strikes', strikes, 'n_all', n_all, 'n', n, 'swings', sw, 'whiffs', wh, 'x_num', xn, 'x_den', xd) order by balls, strikes)
      from (select balls, strikes, count(*) n_all, count(*) filter (where is_t) n, count(*) filter (where is_t and is_swing) sw, count(*) filter (where is_t and is_whiff) wh,
                   coalesce(sum(coalesce(estimated_woba, woba_value)) filter (where is_t and woba_denom > 0), 0) xn, count(*) filter (where is_t and woba_denom > 0) xd
            from f where balls between 0 and 3 and strikes between 0 and 2 group by 1, 2) c), '[]'::jsonb),
    'side', coalesce((select jsonb_agg(jsonb_build_object('key', side, 'n_all', n_all, 'n', n, 'swings', sw, 'whiffs', wh, 'x_num', xn, 'x_den', xd))
      from (select side, count(*) n_all, count(*) filter (where is_t) n, count(*) filter (where is_t and is_swing) sw, count(*) filter (where is_t and is_whiff) wh,
                   coalesce(sum(coalesce(estimated_woba, woba_value)) filter (where is_t and woba_denom > 0), 0) xn, count(*) filter (where is_t and woba_denom > 0) xd
            from f where side is not null group by 1) c), '[]'::jsonb),
    'bases', coalesce((select jsonb_agg(jsonb_build_object('key', bases, 'n_all', n_all, 'n', n, 'swings', sw, 'whiffs', wh, 'x_num', xn, 'x_den', xd))
      from (select bases, count(*) n_all, count(*) filter (where is_t) n, count(*) filter (where is_t and is_swing) sw, count(*) filter (where is_t and is_whiff) wh,
                   coalesce(sum(coalesce(estimated_woba, woba_value)) filter (where is_t and woba_denom > 0), 0) xn, count(*) filter (where is_t and woba_denom > 0) xd
            from f group by 1) c), '[]'::jsonb),
    'tto', coalesce((select jsonb_agg(jsonb_build_object('key', tto, 'n_all', n_all, 'n', n, 'swings', sw, 'whiffs', wh, 'x_num', xn, 'x_den', xd) order by tto)
      from (select tto, count(*) n_all, count(*) filter (where is_t) n, count(*) filter (where is_t and is_swing) sw, count(*) filter (where is_t and is_whiff) wh,
                   coalesce(sum(coalesce(estimated_woba, woba_value)) filter (where is_t and woba_denom > 0), 0) xn, count(*) filter (where is_t and woba_denom > 0) xd
            from f where tto is not null group by 1) c), '[]'::jsonb),
    'prev', coalesce((select jsonb_agg(jsonb_build_object('key', prev_type, 'n', n, 'swings', sw, 'whiffs', wh))
      from (select coalesce(prev_type, '') prev_type, count(*) n, count(*) filter (where is_swing) sw, count(*) filter (where is_whiff) wh
            from f where is_t group by 1) c), '[]'::jsonb)
  );
$$;

revoke all on function public.pitch_story_situations(integer, text, integer) from public, anon, authenticated;
grant execute on function public.pitch_story_situations(integer, text, integer) to service_role;
notify pgrst, 'reload schema';
