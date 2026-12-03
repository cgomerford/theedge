"""
pipeline/features.py: Phase 1.2 of Situational Craft (xSit+). Turns cached Statcast pitches into ONE ROW PER PLATE APPEARANCE with an exact 24-state run-expectancy change.
NOT used anywhere: Statcast's `delta_run_exp` (a pitch-level, 288-state value). The target is built here from base-out states.

DEFINITIONS (each one is checked in features_check.py, which prints the evidence):
  state       "<1B><2B><3B>_<outs>", e.g. "101_1" = runners on first and third, one out; "END_3" = the inning is over (run expectancy 0).
  pre_state   the state at the PA's FINAL pitch (what the batter faced when he made the contact). A runner who stole a base earlier in the PA is therefore already on the new base.
  post_state  the state at the FIRST pitch of the next at-bat of the same half-inning (that is the state the play produced); END_3 when no at-bat follows and the outs on the play reach three.
              Known limit: a steal or wild pitch on the next at-bat's first pitch is counted as part of this play's result. It is a small share of PAs, and is the same for every hitter.
  RE24        per season: the average runs scored from an at-bat's FIRST pitch to the end of the half-inning, by state. Half-innings that did not finish (walk-offs) are left out of the matrix.
  pa_re24     RE24[post_state] + runs_scored_on_play - RE24[pre_state]; runs on the play = post_bat_score - bat_score on the final pitch.
  pull_oppo_angle   degrees; NEGATIVE = pulled, POSITIVE = opposite field, for both hands. dx = hc_x - 125.42, dy = 198.27 - hc_y, raw = atan2(dx, dy) (positive toward right field); left-handed batters are flipped.
  is_adv_state      the seven states from the spec where the batter can advance a runner: 100_0, 010_0, 110_0, 011_0, 011_1, 001_0, 001_1.
  reached_two_strikes  any pitch of the PA was thrown with two strikes already on the batter.
"""
from __future__ import annotations
import glob, os
import numpy as np
import pandas as pd

CACHE = os.path.join(os.path.dirname(__file__), 'cache')
LEAGUE_SPEED, LEAGUE_ARM = 27.0, 85.0
ADV_STATES = ['100_0', '010_0', '110_0', '011_0', '011_1', '001_0', '001_1']
PA_EVENTS = {'single', 'double', 'triple', 'home_run', 'walk', 'intent_walk', 'hit_by_pitch', 'strikeout', 'strikeout_double_play', 'field_out', 'force_out', 'grounded_into_double_play', 'double_play', 'triple_play',
             'fielders_choice', 'fielders_choice_out', 'field_error', 'sac_fly', 'sac_fly_double_play', 'sac_bunt', 'sac_bunt_double_play', 'catcher_interf'}
OUTS_ON_PLAY = {'field_out': 1, 'strikeout': 1, 'force_out': 1, 'sac_fly': 1, 'sac_bunt': 1, 'fielders_choice_out': 1, 'grounded_into_double_play': 2, 'double_play': 2, 'strikeout_double_play': 2, 'sac_fly_double_play': 2,
                'sac_bunt_double_play': 2, 'triple_play': 3}
WALKS = {'walk', 'intent_walk', 'hit_by_pitch', 'catcher_interf'}


def load_pitches(seasons: list[int]) -> pd.DataFrame:
    files = [f for y in seasons for f in sorted(glob.glob(os.path.join(CACHE, 'statcast_%d_??.parquet' % y)))]
    if not files: raise SystemExit('No cached pitches. Run pipeline/ingest.py first.')
    df = pd.concat([pd.read_parquet(f) for f in files], ignore_index=True)
    for c in ['batter', 'pitcher', 'on_1b', 'on_2b', 'on_3b', 'fielder_7', 'fielder_8', 'fielder_9']: df[c] = pd.to_numeric(df[c], errors='coerce')
    for c in ['plate_x', 'plate_z', 'hc_x', 'hc_y', 'hit_distance_sc', 'launch_speed', 'launch_angle', 'estimated_woba_using_speedangle', 'woba_value', 'woba_denom', 'bat_speed', 'swing_length', 'bat_score', 'post_bat_score', 'delta_run_exp']:
        df[c] = pd.to_numeric(df[c], errors='coerce')
    return df.sort_values(['game_pk', 'at_bat_number', 'pitch_number'], kind='stable').reset_index(drop=True)


def state_str(r1, r2, r3, outs) -> pd.Series:
    return pd.Series(np.where(outs >= 3, 'END_3', r1.astype(int).astype(str) + r2.astype(int).astype(str) + r3.astype(int).astype(str) + '_' + outs.astype('Int64').astype(str)), index=outs.index)


def build_pa(p: pd.DataFrame) -> tuple[pd.DataFrame, dict[int, dict[str, float]], dict[int, dict[str, float]]]:
    """returns (plate appearances, RE24 tables by season, P(at least one more run) tables by season)"""
    p = p.copy()
    p['hi'] = p.game_pk.astype(str) + '_' + p.inning.astype(str) + p.inning_topbot.str[0]
    g = p.groupby(['game_pk', 'at_bat_number'], sort=False)
    # ---- at-bat starts (every at-bat, completed or not) and the half-inning each belongs to
    first = g.first().reset_index()
    ab = first[['game_pk', 'at_bat_number', 'hi', 'outs_when_up', 'on_1b', 'on_2b', 'on_3b', 'bat_score', 'game_year']].copy()
    ab['start_state'] = state_str(ab.on_1b.notna(), ab.on_2b.notna(), ab.on_3b.notna(), ab.outs_when_up)
    two = g.strikes.max().ge(2).rename('reached_two_strikes').reset_index()
    ab = ab.merge(two, on=['game_pk', 'at_bat_number'])
    ab['next_state'] = ab.groupby('hi', sort=False).start_state.shift(-1)
    ab['next_outs'] = ab.groupby('hi', sort=False).outs_when_up.shift(-1)
    # ---- runs to the end of each half-inning (final score reached minus score before this at-bat)
    fin = p.groupby('hi', sort=False).post_bat_score.max().rename('final_score')
    ab = ab.merge(fin, left_on='hi', right_index=True)
    ab['runs_to_end'] = ab.final_score - ab.bat_score
    # ---- completed plate appearances: the final pitch of an at-bat that carries a real PA event
    t = p[p.events.isin(PA_EVENTS)].drop_duplicates(['game_pk', 'at_bat_number'], keep='last').copy()
    t = t.merge(ab[['game_pk', 'at_bat_number', 'start_state', 'next_state', 'next_outs', 'runs_to_end', 'reached_two_strikes']], on=['game_pk', 'at_bat_number'])
    t['pre_state'] = state_str(t.on_1b.notna(), t.on_2b.notna(), t.on_3b.notna(), t.outs_when_up)
    t['outs_on_play'] = t.events.map(OUTS_ON_PLAY).fillna(0).astype(int)
    last_in_half = t.next_state.isna()
    t['post_state'] = np.where(last_in_half, np.where(t.outs_when_up + t.outs_on_play >= 3, 'END_3', None), t.next_state)
    t['runs_on_play'] = (t.post_bat_score - t.bat_score).clip(lower=0)
    t['runs_to_end_term'] = t.hi.map(fin) - t.bat_score   # runs from this final pitch to the end of the half-inning (the target of P(Runs >= 1))
    # a half-inning is COMPLETE (usable for run expectancy) when its last at-bat ended with three outs; walk-off innings are not
    comp = t[last_in_half].assign(done=lambda d: d.post_state.eq('END_3')).set_index('hi').done
    t['half_complete'] = t.hi.map(comp).fillna(False).astype(bool)
    # ---- RE24 by season from at-bat STARTS in complete half-innings
    ab = ab.merge(comp.rename('half_complete'), left_on='hi', right_index=True, how='left')
    ab['half_complete'] = ab.half_complete.fillna(False).astype(bool)
    re24, p1 = {}, {}
    for y, d in ab[ab.half_complete].groupby('game_year'):
        m = d.groupby('start_state').runs_to_end.agg(['mean', 'size', lambda s: (s >= 1).mean()])
        re24[int(y)] = m['mean'].to_dict(); re24[int(y)]['END_3'] = 0.0
        p1[int(y)] = m['<lambda_0>'].to_dict(); p1[int(y)]['END_3'] = 0.0
    t = t[t.post_state.notna()].copy()
    yr = t.game_year.astype(int)
    t['re_pre'] = [re24[y][s] for y, s in zip(yr, t.pre_state)]
    t['re_post'] = [re24[y].get(s, np.nan) for y, s in zip(yr, t.post_state)]
    t['pa_re24'] = t.re_post + t.runs_on_play - t.re_pre
    t['p1_post'] = [p1[y].get(s, np.nan) for y, s in zip(yr, t.post_state)]
    # ---- spray, flags
    dx, dy = t.hc_x - 125.42, 198.27 - t.hc_y
    raw = np.degrees(np.arctan2(dx, dy))
    t['raw_spray'] = raw
    t['pull_oppo_angle'] = np.where(t.stand == 'L', -raw, raw)
    t['is_bip'] = t.type.eq('X')
    t['is_bunt'] = t.is_bunt_pitch.astype(bool) | t.events.isin(['sac_bunt', 'sac_bunt_double_play'])
    t['is_rob'] = t.on_1b.notna() | t.on_2b.notna() | t.on_3b.notna()
    t['is_adv_state'] = t.pre_state.isin(ADV_STATES)
    t['xwoba_pa'] = np.where(t.is_bip, t.estimated_woba_using_speedangle, t.woba_value)
    t.loc[t.woba_denom.fillna(0) == 0, 'xwoba_pa'] = np.nan   # sacrifices and interference are not wOBA plate appearances
    t.loc[t.woba_denom.fillna(0) == 0, 'woba_value'] = np.nan
    t['pa_index'] = t.sort_values(['game_pk', 'at_bat_number']).groupby(['game_year', 'batter']).cumcount().reindex(t.index)
    keep = ['game_pk', 'game_date', 'game_year', 'at_bat_number', 'inning', 'inning_topbot', 'home_team', 'away_team', 'batter', 'pitcher', 'stand', 'p_throws', 'balls', 'strikes', 'outs_when_up', 'on_1b', 'on_2b', 'on_3b',
            'events', 'type', 'bb_type', 'pitch_type', 'plate_x', 'plate_z', 'hc_x', 'hc_y', 'hit_distance_sc', 'launch_speed', 'launch_angle', 'woba_value', 'woba_denom', 'xwoba_pa', 'fielder_7', 'fielder_8', 'fielder_9',
            'if_fielding_alignment', 'of_fielding_alignment', 'pre_state', 'post_state', 'start_state', 'outs_on_play', 'runs_on_play', 'runs_to_end', 'runs_to_end_term', 're_pre', 're_post', 'pa_re24', 'p1_post', 'raw_spray', 'pull_oppo_angle',
            'is_bip', 'is_bunt', 'is_rob', 'is_adv_state', 'reached_two_strikes', 'half_complete', 'pa_index']
    t['bat_team'] = np.where(t.inning_topbot.str.startswith('Top'), t.away_team, t.home_team)
    return t[keep + ['bat_team']].reset_index(drop=True), re24, p1


def attach_environment(pa: pd.DataFrame) -> pd.DataFrame:
    """runner sprint speeds (ft/s) and outfield arm strengths (mph) for the season; empty bases stay NaN, an unknown runner or fielder gets the league average (27.0 ft/s, 85.0 mph)"""
    pa = pa.copy()
    for col, base in (('on_1b_speed', 'on_1b'), ('on_2b_speed', 'on_2b'), ('on_3b_speed', 'on_3b')): pa[col] = np.nan
    for lf_col, f_col, arm_col in (('lf_arm', 'fielder_7', 'arm_lf'), ('cf_arm', 'fielder_8', 'arm_cf'), ('rf_arm', 'fielder_9', 'arm_rf')): pa[lf_col] = np.nan
    for y in sorted(pa.game_year.dropna().unique().astype(int)):
        m = pa.game_year == y
        sp = pd.read_parquet(os.path.join(CACHE, 'sprint_%d.parquet' % y)).dropna(subset=['sprint_speed']).set_index('player_id').sprint_speed
        arm = pd.read_parquet(os.path.join(CACHE, 'arm_%d.parquet' % y)).set_index('player_id')
        for col, base in (('on_1b_speed', 'on_1b'), ('on_2b_speed', 'on_2b'), ('on_3b_speed', 'on_3b')):
            occ = m & pa[base].notna()
            pa.loc[occ, col] = pa.loc[occ, base].map(sp).fillna(LEAGUE_SPEED)
        for out_col, f_col, arm_col in (('lf_arm', 'fielder_7', 'arm_lf'), ('cf_arm', 'fielder_8', 'arm_cf'), ('rf_arm', 'fielder_9', 'arm_rf')):
            a = arm[arm_col].fillna(arm['arm_of']).fillna(arm['arm_overall'])
            pa.loc[m, out_col] = pa.loc[m, f_col].map(a)
    for c in ('lf_arm', 'cf_arm', 'rf_arm'): pa[c] = pa[c].fillna(LEAGUE_ARM)
    return pa


def build_swings(p: pd.DataFrame) -> pd.DataFrame:
    """every pitch the batter swung at with bat tracking (2024+): the swing length in feet, where the pitch was, the count, and the batter"""
    s = p[p.swing_length.notna()].copy()
    s['two_strike'] = s.strikes.eq(2)
    s['bat_team'] = np.where(s.inning_topbot.str.startswith('Top'), s.away_team, s.home_team)
    return s[['game_pk', 'game_year', 'at_bat_number', 'pitch_number', 'batter', 'bat_team', 'stand', 'p_throws', 'pitch_type', 'plate_x', 'plate_z', 'balls', 'strikes', 'two_strike', 'swing_length', 'bat_speed']].reset_index(drop=True)


def build_all(seasons: list[int]) -> tuple[pd.DataFrame, dict, dict]:
    path = os.path.join(CACHE, 'pa_%d_%d.parquet' % (min(seasons), max(seasons)))
    meta = os.path.join(CACHE, 're24_%d_%d.json' % (min(seasons), max(seasons)))
    if os.path.exists(path) and os.path.exists(meta):
        import json
        j = json.load(open(meta)); return pd.read_parquet(path), {int(k): v for k, v in j['re24'].items()}, {int(k): v for k, v in j['p1'].items()}
    pitches = load_pitches(seasons)
    pa, re24, p1 = build_pa(pitches)
    pa = attach_environment(pa)
    pa.to_parquet(path, index=False)
    build_swings(pitches).to_parquet(os.path.join(CACHE, 'swings_%d_%d.parquet' % (min(seasons), max(seasons))), index=False)
    import json
    json.dump({'re24': re24, 'p1': p1}, open(meta, 'w'))
    return pa, re24, p1


# ================================================================== v2 (2026-11-20): four confounders
# Adds outfield range (OAA), POSITIONAL arm baselines measured from Savant for each season (not hard-coded), the GIDP and sac-fly flags, and the Statcast park-factor audit table.
# Reads the v1 plate-appearance cache and re-attaches the environment, so it does not rebuild from pitches. Writes pa_v2_<lo>_<hi>.parquet and env_v2_<lo>_<hi>.json; never touches the v1 files.
ALIGN_V2 = {'Standard': 0, 'Infield shade': 1, 'Infield shift': 2, 'Strategic': 3, '4th outfielder': 4, 'Extreme outfield shift': 5}   # v1 had no code for 'Infield shade' (about 199k plays came out blank)
MLB_TEAM_ID = {108: 'LAA', 109: 'AZ', 110: 'BAL', 111: 'BOS', 112: 'CHC', 113: 'CIN', 114: 'CLE', 115: 'COL', 116: 'DET', 117: 'HOU', 118: 'KC', 119: 'LAD', 120: 'WSH', 121: 'NYM', 133: 'ATH', 134: 'PIT', 135: 'SD',
               136: 'SEA', 137: 'SF', 138: 'STL', 139: 'TB', 140: 'TEX', 141: 'TOR', 142: 'MIN', 143: 'PHI', 144: 'ATL', 145: 'CWS', 146: 'MIA', 147: 'NYY', 158: 'MIL'}   # MLB Stats API team id -> Statcast home_team code


def arm_baselines(y: int) -> dict[str, float]:
    """the average arm a throw meets at each outfield spot in season y: Savant's per-position arm strength weighted by that fielder's throws from the spot. 'of' = all three spots together."""
    d = pd.read_parquet(os.path.join(CACHE, 'arm_%d.parquet' % y))
    out = {}
    for pos in ('lf', 'cf', 'rf'):
        m = d['arm_' + pos].notna()
        out[pos] = float(d.loc[m, 'arm_' + pos].mean())   # the v1 arm cache has no per-position throw counts, so this is the plain mean over fielders who threw from the spot
    out['of'] = float(d.arm_of.dropna().mean())
    return {k: round(v, 2) for k, v in out.items()}


def attach_environment_v2(pa: pd.DataFrame) -> tuple[pd.DataFrame, dict]:
    """runner speeds (as v1: empty base NaN, unknown runner 27.0), outfield arms with an unknown fielder set to THAT SEASON'S positional average, outfield OAA (unknown = 0.0), alignment codes, flags."""
    pa = pa.copy(); env = {'arm_baselines': {}, 'oaa_coverage': {}}
    for c in ('lf_arm', 'cf_arm', 'rf_arm', 'lf_oaa', 'cf_oaa', 'rf_oaa'): pa[c] = np.nan
    for y in sorted(int(v) for v in pa.game_year.dropna().unique()):
        m = pa.game_year == y
        base = arm_baselines(y); env['arm_baselines'][y] = base
        arm = pd.read_parquet(os.path.join(CACHE, 'arm_%d.parquet' % y)).set_index('player_id')
        oaa = pd.read_parquet(os.path.join(CACHE, 'oaa_%d.parquet' % y)).dropna().drop_duplicates('player_id').set_index('player_id').outs_above_average
        for pos, f_col in (('lf', 'fielder_7'), ('cf', 'fielder_8'), ('rf', 'fielder_9')):
            a = arm['arm_' + pos].fillna(arm['arm_of'])   # a fielder with no throws from this spot keeps his outfield arm
            pa.loc[m, pos + '_arm'] = pa.loc[m, f_col].map(a).fillna(base[pos]).values
            hit = pa.loc[m, f_col].map(oaa)
            env['oaa_coverage'].setdefault(y, {})[pos] = round(float(hit.notna().mean()), 3)
            pa.loc[m, pos + '_oaa'] = hit.fillna(0.0).values
    pa['if_align'] = pa.if_fielding_alignment.map(ALIGN_V2).astype(float)
    pa['of_align'] = pa.of_fielding_alignment.map(ALIGN_V2).astype(float)
    pa['is_r1_dp_state'] = pa.on_1b.notna() & (pa.outs_when_up < 2)
    pa['is_gidp'] = pa.events.eq('grounded_into_double_play')
    pa['is_sacfly_opp'] = pa.on_3b.notna() & (pa.outs_when_up < 2)
    # caught outfield fly: the ball the tag-up model learns from. Scored = Savant's sac fly (with or without a second out on the play).
    pa['is_caught_of_fly'] = pa.bb_type.isin(['fly_ball', 'line_drive']) & pa.events.isin(['field_out', 'sac_fly', 'sac_fly_double_play', 'double_play']) & (pa.hit_distance_sc >= 150)
    pa['r3_scored'] = pa.events.isin(['sac_fly', 'sac_fly_double_play'])
    pa['of_sector'] = np.select([pa.raw_spray < -15, pa.raw_spray > 15], ['LF', 'RF'], 'CF')   # raw_spray is positive toward right field for both hands
    pa['sector_arm'] = np.select([pa.of_sector.eq('LF'), pa.of_sector.eq('RF')], [pa.lf_arm, pa.rf_arm], pa.cf_arm)
    pa['sector_oaa'] = np.select([pa.of_sector.eq('LF'), pa.of_sector.eq('RF')], [pa.lf_oaa, pa.rf_oaa], pa.cf_oaa)
    pa['is_ld'] = pa.bb_type.eq('line_drive')
    return pa, env


def park_factors() -> pd.DataFrame:
    rows = []
    for f in sorted(glob.glob(os.path.join(CACHE, 'parks_*.parquet'))):
        d = pd.read_parquet(f); d['season'] = int(os.path.basename(f)[6:10]); d['home_team'] = pd.to_numeric(d.main_team_id, errors='coerce').map(MLB_TEAM_ID); rows.append(d)
    return pd.concat(rows, ignore_index=True) if rows else pd.DataFrame()


def build_all_v2(seasons: list[int]) -> tuple[pd.DataFrame, dict, dict, dict]:
    """(plate appearances with the v2 environment, RE24 tables, P(runs >= 1) tables, environment notes)"""
    import json
    lo, hi = min(seasons), max(seasons)
    path, meta = os.path.join(CACHE, 'pa_v2_%d_%d.parquet' % (lo, hi)), os.path.join(CACHE, 'env_v2_%d_%d.json' % (lo, hi))
    pa, re24, p1 = build_all(seasons)
    if os.path.exists(path) and os.path.exists(meta):
        return pd.read_parquet(path), re24, p1, json.load(open(meta))
    pa, env = attach_environment_v2(pa.drop(columns=['lf_arm', 'cf_arm', 'rf_arm']))
    pa.to_parquet(path, index=False); json.dump(env, open(meta, 'w'), indent=1)
    return pa, re24, p1, env
