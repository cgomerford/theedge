"""
pipeline/export_v2.py: Phase 3 of Situational Craft v2 (four confounders). Turns the cached plate appearances into three Supabase tables and two browser lookup grids for /mlb/lab/situational-craft.

OWNERSHIP (single writer): this script is the only writer of situational_craft_v2_team, situational_craft_v2_player and situational_craft_v2_meta (migration 20261120140000_situational_craft_v2.sql),
and of src/lib/situational-craft/xsit_4c_sim_grid.json and src/lib/situational-craft/sacfly_danger_zone_grid.json. The v1 tables (situational_craft_team/_player/_meta) stay with pipeline/export.py.

WHAT IS WRITTEN (see pipeline/MODEL_BENCHMARK_v2.md for the tests behind each choice):
  ledger            every runners-on plate appearance, the run model scored with the real environment, then with one confounder at a time moved to average: runner speed (27.0 ft/s), outfield arms (that season's
                    LF/CF/RF average, measured from Savant), outfield range (0 OAA, Standard alignments), ballpark (all 30 averaged). speed/arm/oaa/park_bias_runs are the four steps; each is centred on the
                    same base-out state that season so the league sums to zero (runners on base are faster than 27.0 ft/s on average, so an uncentred speed line would credit every club).
                    Caught outfield flies with a runner on third and < 2 outs are valued with the tag-up model (Model B) instead of Model A, because Model A does not see arm deterrence (benchmark Experiment 1).
                    The other runners on such a fly are taken to hold.
  pillars           SVA (run value above what xwOBA and the base-out mix predict), opposite-field shift in advancing states, line-drive rate with runners on, two-strike SVA, bunt execution, tag-up (xSacFly),
                    GIDP avoidance with a runner on first, and the run value itself. Each is shrunk toward the league mean with M from that season's odd/even split-half correlation.
  xsit_plus_v2      DESCRIPTIVE composite (George, 2026-11-20): the shrunk pillars, standardised within the season's pool (hitters with 100+ runners-on PAs; clubs: all 30), weighted by the ridge meta-regression
                    of Experiment 6, scaled to mean 100 and SD 10. It does NOT predict next season better than xwOBA (0.157 vs 0.155 OOS R-squared) and the page says so.
Each season is scored by models that did NOT train on that season (leave-one-season-out).

  bash pipeline/run.sh pipeline/export_v2.py --seasons 2021-2026              # dry run: builds the tables, writes pipeline/out/tables_v2.json, prints a 5-row sample
  bash pipeline/run.sh pipeline/export_v2.py --seasons 2021-2026 --write      # also upserts after a 10 s abort window (100 rows per request, a progress line per 20%)
  bash pipeline/run.sh pipeline/export_v2.py --grids-only                     # rebuilds the two lookup grids
"""
from __future__ import annotations
import argparse, gzip, json, os, sys, time, warnings
import numpy as np
import pandas as pd
import requests

sys.path.insert(0, os.path.dirname(__file__))
import features as F
import models as M
import experiments as X1
import experiments_v2 as X2
import export as E1

warnings.filterwarnings('ignore')
HERE = os.path.dirname(__file__)
ROOT = os.path.dirname(HERE)
CACHE = os.path.join(HERE, 'cache')
OUT = os.path.join(HERE, 'out')
LIB = os.path.join(ROOT, 'src', 'lib', 'situational-craft')
MODEL_VERSION = 'xgb-mono-4c-v2'
POOL_PA = 100                         # hitters in the standardisation pool for xSit+ v2
BIASES = ['speed_bias', 'arm_bias', 'oaa_bias', 'park_bias']
# the composite's inputs: key -> (column in the season components, sample-size column, stabilisation key)
PILLAR = {'xre': ('xre24_per_pa', 'pa_rob', 'xre'), 'sva': ('sva_per_pa', 'pa_rob', 'sva'), 'spray': ('delta_spray_sit', 'spray_n', 'delta_spray_sit'), 'ld': ('ld_rob', 'ld_n', 'ld_rob'),
          'two_k': ('two_k_sva', 'two_k_n', 'two_k_sva'), 'bunt': ('bunt_exec', 'bunt_n', 'bunt_exec'), 'xsf': ('xsacfly', 'sf_n', 'xsacfly'), 'gidp': ('gidp_avoid', 'dp_n', 'gidp_avoid')}
WKEY = {'xre': 'xre_shr', 'sva': 'sva_per_pa_shr', 'spray': 'delta_spray_sit_shr', 'ld': 'ld_rob_shr', 'two_k': 'two_k_sva_shr', 'bunt': 'bunt_exec_shr', 'xsf': 'xsacfly_shr', 'gidp': 'gidp_avoid_shr'}
GRID_STATES = ['100_0', '010_0', '001_1', '011_1']
GRID_EV = list(range(70, 111, 5)); GRID_LA = list(range(-10, 36, 5)); GRID_SPRAY = list(range(-35, 36, 10))
GRID_SPEEDS = [23.0 + 0.5 * i for i in range(16)]
GRID_ARMS = list(range(78, 101, 2))
GRID_OAA = list(range(-15, 21, 5))
GRID_VENUES = ['COL', 'BOS', 'PHI', 'SEA', 'TB']
SF_DIST = list(range(200, 341, 5))
SF_SECTORS = {'LF': -30.0, 'CF': 0.0, 'RF': 30.0}


def load(last: int, rebuild: bool = False):
    seasons = list(range(2021, last + 1))
    if rebuild:   # the v1 export (run first in the nightly job) rebuilds the v1 plate-appearance cache; this drops only the v2 layer on top of it
        for f in ('pa_v2_%d_%d.parquet', 'env_v2_%d_%d.json'):
            q = os.path.join(CACHE, f % (min(seasons), max(seasons)))
            if os.path.exists(q): os.remove(q)
    pa, re24, p1, env = F.build_all_v2(seasons)
    sw = pd.read_parquet(os.path.join(CACHE, 'swings_%d_%d.parquet' % (min(seasons), max(seasons))))
    M.set_parks(pa.home_team.unique())
    return pa, re24, p1, env, sw


def r2(v, d=4):
    return None if v is None or (isinstance(v, float) and not np.isfinite(v)) or pd.isna(v) else round(float(v), d)


# ------------------------------------------------------------------ the tag-up correction
def tagup_ledger(r: pd.DataFrame, sm: M.SacFlyModel, re: dict, base: dict) -> pd.DataFrame:
    """caught outfield flies with a runner on third and < 2 outs, valued with Model B. Same sequential swaps as models.ledger; the runner either scores (third base empties) or holds, one out is added either way."""
    rows = r[r.is_bip & r.is_sacfly_opp & r.is_caught_of_fly & r.hit_distance_sc.notna() & r.on_3b_speed.notna()]
    if rows.empty: return pd.DataFrame()
    x = M.sac_design(rows)
    xs = x.copy(); xs['on_3b_speed'] = M.LEAGUE_SPEED
    xa = xs.copy(); xa['lf_arm'], xa['cf_arm'], xa['rf_arm'] = base['lf'], base['cf'], base['rf']
    xa['sector_arm'] = np.select([rows.raw_spray < -15, rows.raw_spray > 15], [base['lf'], base['rf']], base['cf'])
    xo = xa.copy()
    for c in ('lf_oaa', 'cf_oaa', 'rf_oaa'): xo[c] = 0.0
    pa_, ps, psa, pso = sm.proba_x(x), sm.proba_x(xs), sm.proba_x(xa), sm.proba_x(xo)
    pn = np.mean([sm.proba_x(xo.assign(park=float(k))) for k in range(len(M.PARKS))], axis=0)
    held, worth = [], []
    for pre in rows.pre_state:
        a, b, _, o = M.split_state(pre)
        h, s = f'{a}{b}1_{o + 1}', f'{a}{b}0_{o + 1}'
        held.append(re[h] - re[pre]); worth.append(re[s] + 1 - re[h])
    held, worth = np.array(held), np.array(worth)
    return pd.DataFrame({'xre24_actual_env': held + pa_ * worth, 'xre24_park_actual': held + pso * worth, 'xre24_neutral': held + pn * worth,
                         'speed_bias': (pa_ - ps) * worth, 'arm_bias': (ps - psa) * worth, 'oaa_bias': (psa - pso) * worth, 'park_bias': (pso - pn) * worth}, index=rows.index)


def productive_out(pre: str, post: str, outs_on_play: int, runs: float) -> bool:
    """the batter made one out and a runner moved up or scored"""
    if outs_on_play != 1: return False
    if runs and runs > 0: return True
    if post == 'END_3' or post is None: return False
    a = M.split_state(pre); b = M.split_state(post)
    return (b[0] + 2 * b[1] + 3 * b[2]) > (a[0] + 2 * a[1] + 3 * a[2])


# ------------------------------------------------------------------ one season
def score_season(pa, re24, p1, env, season: int):
    base = X2.base_of(env, season)
    train = M.bip_rob(pa[pa.game_year != season])
    model = M.ModelA2('reg', True).fit(train)
    sm = M.SacFlyModel(True).fit(M.sac_rows(pa[pa.game_year != season]))
    r = M.score_neutral_v2(pa[pa.game_year == season], model, re24, p1, env)
    tu = tagup_ledger(r, sm, re24[season], base)
    if len(tu): r.loc[tu.index, tu.columns] = tu.values
    r['xre24_env'] = r.xre24_actual_env; r['speed_distortion'] = r.speed_bias
    for c in BIASES: r[c + '_c'] = r[c] - r.groupby('pre_state')[c].transform('mean')
    r['total_bias_c'] = r[[c + '_c' for c in BIASES]].sum(axis=1)
    r['obs_c'] = r.pa_re24 - r.groupby('pre_state').pa_re24.transform('mean')
    va = M.bip_rob(pa[pa.game_year == season]); pred, _ = model.predict(va, re24[season], p1[season])
    acc = {'rmse': X2.rmse(pred, va.pa_re24), 'rmse_naive': X2.rmse(va.pre_state.map(train.groupby('pre_state').pa_re24.mean()).fillna(0.0), va.pa_re24), 'n_bip_rob': int(len(va)), 'n_tagup_flies': int(len(tu))}
    return r, sm, acc


def xre_m(r: pd.DataFrame, col: str) -> float:
    a = r[r.pa_index % 2 == 1].groupby('batter')[col].agg(['mean', 'size']); b = r[r.pa_index % 2 == 0].groupby('batter')[col].agg(['mean', 'size'])
    j = a.join(b, lsuffix='_o', rsuffix='_e', how='inner'); j = j[(j.size_o >= 15) & (j.size_e >= 15)]
    return M.split_half_m(j.mean_o, j.mean_e, float((j.size_o + j.size_e).mean() / 2))   # (r_half, M)


def standardise_and_blend(shr: pd.DataFrame, pool: pd.Series, weights: dict) -> pd.Series:
    """z-score each shrunk pillar on the pool, blend with the weights, rescale the blend to mean 100 / SD 10 on the pool. The page repeats exactly this in the browser when the weights or M change."""
    blend = pd.Series(0.0, index=shr.index)
    for k, w in weights.items():
        col = shr[k]; mu, sd = col[pool].mean(), col[pool].std()
        if not sd or not np.isfinite(sd): continue
        blend = blend + w * (col - mu) / sd
    mu, sd = blend[pool].mean(), blend[pool].std()
    return 100 + 10 * (blend - mu) / (sd if sd else 1.0)


def spray_shift(pa: pd.DataFrame, key: str) -> dict:
    """mean pull/oppo angle on balls in play off pitches on the OUTER half (away from the batter), bases empty vs an advancing state: the raw picture behind the location-controlled shift"""
    b = pa[pa.is_bip & pa.pull_oppo_angle.notna() & pa.plate_x.notna()]
    b = b[np.where(b.stand == 'R', b.plate_x > 0, b.plate_x < 0)]
    empty = b[~b.is_rob].groupby(key).pull_oppo_angle.agg(['mean', 'size']); adv = b[b.is_adv_state].groupby(key).pull_oppo_angle.agg(['mean', 'size'])
    out = {}
    for k in set(empty.index) | set(adv.index):
        e = empty.loc[k] if k in empty.index else None; a = adv.loc[k] if k in adv.index else None
        out[k] = {'empty': [r2(e['mean'], 1), int(e['size'])] if e is not None else None, 'adv': [r2(a['mean'], 1), int(a['size'])] if a is not None else None}
    return out


def season_tables(pa, re24, p1, env, sw, season: int, weights: dict, alpha: float, knots: int):
    t0 = time.time()
    r, sm, acc = score_season(pa, re24, p1, env, season)
    base = X2.base_of(env, season)
    s_all = pa[pa.game_year == season]
    # ---------- hitters: pillars and their stabilisation
    comp = X1.season_components(pa, sw, r, season, alpha, knots).join(X2.extra_components(pa, r, sm, base, season))
    hv = X1.halves_r(pa, sw, r, season, alpha, knots); hv.update(X2.extra_halves(pa, r, sm, base, season))
    rx, mx = xre_m(r, 'xre24_neutral'); hv['xre'] = {'M': mx, 'r_half': rx}
    rp = r.copy(); rp['xre24_neutral'] = rp.xre24_park_actual
    comp['xre_pa_per_pa'] = rp.groupby('batter').xre24_neutral.mean()
    stab, shr, means = {}, pd.DataFrame(index=comp.index), {}
    for k, (col, ncol, mk) in PILLAR.items():
        n = comp[ncol].fillna(0); obs = comp[col]; mean = float(obs.mean()) if obs.notna().any() else 0.0
        m = hv.get(mk, {}).get('M', float('inf')); means[k] = mean
        stab[k] = {'M': (float(m) if np.isfinite(m) else None), 'r_half': r2(hv.get(mk, {}).get('r_half')), 'league_mean': mean}
        shr[k] = M.shrink(obs, n, mean, m)
    means['xre_pa'] = float(comp.xre_pa_per_pa.mean()); stab['xre_pa'] = dict(stab['xre'], league_mean=means['xre_pa'])
    pool = comp.pa_rob >= POOL_PA
    xsit = standardise_and_blend(shr, pool, weights)
    shr_pa = shr.copy(); shr_pa['xre'] = M.shrink(comp.xre_pa_per_pa, comp.pa_rob, means['xre_pa'], stab['xre']['M'] or float('inf'))
    xsit_pa = standardise_and_blend(shr_pa, pool, weights)
    # ---------- hitter counting stats (all plate appearances of the season)
    g = s_all.groupby('batter')
    bip = s_all[s_all.is_bip]
    cnt = pd.DataFrame({'pa': g.size(), 'woba': g.woba_value.mean(), 'xwoba': g.xwoba_pa.mean(), 'k_pct': g.events.agg(lambda e: float((e == 'strikeout').mean())),
                        'gidp': g.is_gidp.sum(), 'sf': g.events.agg(lambda e: int(e.isin(['sac_fly', 'sac_fly_double_play']).sum())), 'sh': g.events.agg(lambda e: int(e.isin(['sac_bunt', 'sac_bunt_double_play']).sum())),
                        'ld_pct': bip.groupby('batter').is_ld.mean(), 'oppo_pct': bip[bip.pull_oppo_angle.notna()].groupby('batter').pull_oppo_angle.agg(lambda a: float((a > 15).mean())),
                        'team': g.bat_team.agg(lambda t: t.mode().iloc[0])})
    dp = s_all[s_all.is_r1_dp_state & s_all.is_bip].groupby('batter').is_gidp.agg(['mean', 'size'])
    led = r.groupby('batter').agg(pa_rob=('pa_re24', 'size'), raw=('obs_c', 'sum'), xre=('xre24_neutral', 'sum'), xre_pa=('xre24_park_actual', 'sum'), speed=('speed_bias_c', 'sum'), arm=('arm_bias_c', 'sum'),
                                  oaa=('oaa_bias_c', 'sum'), park=('park_bias_c', 'sum'), total=('total_bias_c', 'sum'))
    shift = spray_shift(s_all, 'batter')
    # the league's neutral tag-up rate per chance (runner on third, < 2 outs): the 100 of xSacFly+
    opp = s_all[s_all.is_sacfly_opp].copy(); opp['xsf'] = 0.0; fl = M.sac_rows(opp)
    if len(fl): opp.loc[fl.index, 'xsf'] = sm.proba_neutral(M.sac_design(fl), base)
    league_sf = float(opp.xsf.mean())
    names = E1.names_for([int(i) for i in led.index])
    players = []
    for b, L in led.iterrows():
        b = int(b); c = cnt.loc[b] if b in cnt.index else None; cp = comp.loc[b] if b in comp.index else None
        pil = {k: [r2(cp[PILLAR[k][0]], 5), int(cp[PILLAR[k][1]]) if pd.notna(cp[PILLAR[k][1]]) else 0] for k in PILLAR} if cp is not None else {}
        if cp is not None: pil['xre_pa'] = [r2(cp['xre_pa_per_pa'], 5), int(cp['pa_rob'])]
        players.append({'season': season, 'mlbam_id': b, 'player_name': names.get(b), 'team': c.team if c is not None else None, 'pa': int(c.pa) if c is not None else None, 'pa_rob': int(L.pa_rob),
                        'woba': r2(c.woba) if c is not None else None, 'xwoba': r2(c.xwoba) if c is not None else None, 'k_pct': r2(c.k_pct) if c is not None else None,
                        'ld_pct': r2(c.ld_pct) if c is not None else None, 'oppo_pct': r2(c.oppo_pct) if c is not None else None, 'gidp': int(c.gidp) if c is not None else None,
                        'gidp_per_100bip': r2(dp.at[b, 'mean'] * 100, 2) if b in dp.index else None, 'dp_chances': int(dp.at[b, 'size']) if b in dp.index else 0,
                        'sf': int(c.sf) if c is not None else None, 'sh': int(c.sh) if c is not None else None,
                        'raw_re24': r2(L.raw, 2), 'xre24_neutral': r2(L.xre, 2), 'xre24_park_actual': r2(L.xre_pa, 2), 'speed_bias_runs': r2(L.speed, 2), 'arm_bias_runs': r2(L.arm, 2), 'oaa_bias_runs': r2(L.oaa, 2),
                        'park_bias_runs': r2(L.park, 2), 'total_env_bias_runs': r2(L.total, 2),
                        'sva_4c': r2(cp.sva_per_pa * cp.pa_rob, 2) if cp is not None and pd.notna(cp.sva_per_pa) else None,
                        'delta_spray_sit': r2(shr.at[b, 'spray'], 2) if b in shr.index else None, 'delta_sl_2k': r2(cp.delta_sl_2k, 4) if cp is not None and pd.notna(cp.get('delta_sl_2k')) else None,
                        'two_k_sva': r2(shr.at[b, 'two_k'] * 100, 3) if b in shr.index else None, 'bunt_exec': r2(cp.bunt_exec, 4) if cp is not None and pd.notna(cp.bunt_exec) else None,
                        'bunt_n': int(cp.bunt_n) if cp is not None and pd.notna(cp.bunt_n) else 0,
                        'xsacfly_plus': r2(100 + 100 * shr.at[b, 'xsf'] / max(1e-9, league_sf), 1) if b in shr.index else None,
                        'gidp_avoid': r2(shr.at[b, 'gidp'], 2) if b in shr.index else None,
                        'xsit_plus_v2': r2(xsit.get(b), 1), 'xsit_plus_v2_park_actual': r2(xsit_pa.get(b), 1), 'eb_shrunk_flag': bool(L.pa_rob < POOL_PA),
                        'pillars': pil, 'spray_shift': shift.get(b)})
    # ---------- clubs: same pillars from club totals (30 clubs, no shrinking: every club has thousands of plate appearances)
    beta = M.sva_table(r).attrs['sva_beta']; beta2 = M.sva_table(r[r.reached_two_strikes]).attrs['sva_beta']
    def sva_by(d, b_):
        q = d.groupby('bat_team').agg(x=('xre24_neutral', 'mean'), xw=('xwoba_pa', 'mean'), re=('re_pre', 'mean'), n=('pa_re24', 'size'))
        return q.x - (b_[0] + b_[1] * q.xw + b_[2] * q.re), q.n
    tsva, tn = sva_by(r, beta); t2k, _ = sva_by(r[r.reached_two_strikes], beta2)
    tsp = pd.Series(M.fit_spray(s_all[s_all.is_bip], alpha, knots, level='team'))
    tb = r[r.bunt_exec.notna()].groupby('bat_team').bunt_exec.mean()
    tdp = s_all[s_all.is_r1_dp_state & s_all.is_bip]; league_dp = float(tdp.is_gidp.mean())
    tg = s_all.groupby('bat_team'); tbip = s_all[s_all.is_bip]
    tpil = pd.DataFrame({'xre': r.groupby('bat_team').xre24_neutral.mean(), 'sva': tsva, 'spray': tsp, 'ld': r[r.is_bip].groupby('bat_team').is_ld.mean(), 'two_k': t2k, 'bunt': tb,
                         'xsf': opp.groupby('bat_team').xsf.mean() - league_sf, 'gidp': -(tdp.groupby('bat_team').is_gidp.mean() - league_dp) * 100})
    tpil['bunt'] = tpil.bunt.fillna(tpil.bunt.mean())
    tx = standardise_and_blend(tpil, pd.Series(True, index=tpil.index), weights)
    tpp = tpil.copy(); tpp['xre'] = r.groupby('bat_team').xre24_park_actual.mean()
    tx_pa = standardise_and_blend(tpp, pd.Series(True, index=tpil.index), weights)
    tled = r.groupby('bat_team').agg(pa_rob=('pa_re24', 'size'), raw=('obs_c', 'sum'), xre=('xre24_neutral', 'sum'), xre_pa=('xre24_park_actual', 'sum'), speed=('speed_bias_c', 'sum'), arm=('arm_bias_c', 'sum'),
                                     oaa=('oaa_bias_c', 'sum'), park=('park_bias_c', 'sum'), total=('total_bias_c', 'sum'))
    rb = r[r.is_bip].assign(oaa_faced=lambda d: d.lf_oaa + d.cf_oaa + d.rf_oaa)
    prod = r[r.outs_on_play == 1]
    prod_rate = pd.Series([productive_out(a, b, int(o), ru) for a, b, o, ru in zip(prod.pre_state, prod.post_state, prod.outs_on_play, prod.runs_on_play)], index=prod.index).groupby(prod.bat_team).mean()
    pf = F.park_factors(); pf = pf[pf.season == season].set_index('home_team').index_woba if len(pf) else pd.Series(dtype=float)
    tshift = spray_shift(s_all, 'bat_team')
    teams = []
    for t, L in tled.iterrows():
        teams.append({'season': season, 'team_abbr': t, 'pa': int(tg.size().get(t, 0)), 'pa_rob': int(L.pa_rob), 'xwoba': r2(tg.xwoba_pa.mean().get(t)), 'woba': r2(tg.woba_value.mean().get(t)),
                      'raw_re24': r2(L.raw, 2), 'xre24_neutral': r2(L.xre, 2), 'xre24_park_actual': r2(L.xre_pa, 2), 'speed_bias_runs': r2(L.speed, 2), 'arm_bias_runs': r2(L.arm, 2), 'oaa_bias_runs': r2(L.oaa, 2),
                      'park_bias_runs': r2(L.park, 2), 'total_env_bias_runs': r2(L.total, 2), 'sva_4c': r2(tsva.get(t) * tn.get(t), 2) if t in tsva.index else None,
                      'prdout_pct': r2(prod_rate.get(t)), 'gidp_pct': r2(tdp.groupby('bat_team').is_gidp.mean().get(t)), 'gidp': int(tg.is_gidp.sum().get(t, 0)),
                      'oppo_pct': r2(tbip[tbip.pull_oppo_angle.notna()].groupby('bat_team').pull_oppo_angle.agg(lambda a: float((a > 15).mean())).get(t)), 'ld_pct': r2(tbip.groupby('bat_team').is_ld.mean().get(t)),
                      'delta_spray_sit': r2(tsp.get(t), 2), 'two_k_sva': r2(t2k.get(t) * 100, 3) if t in t2k.index else None, 'bunt_exec': r2(tb.get(t)), 'xsacfly_plus': r2(100 + 100 * tpil.xsf.get(t) / max(1e-9, league_sf), 1),
                      'gidp_avoid': r2(tpil.gidp.get(t), 2), 'park_factor': r2(pf.get(t), 0) if t in pf.index else None, 'opp_oaa_faced': r2(rb.groupby('bat_team').oaa_faced.mean().get(t), 2),
                      'xsit_plus_v2': r2(tx.get(t), 1), 'xsit_plus_v2_park_actual': r2(tx_pa.get(t), 1),
                      'pillars': {**{k: [r2(tpil.at[t, k], 5), int(L.pa_rob)] for k in tpil.columns}, 'xre_pa': [r2(tpp.at[t, 'xre'], 5), int(L.pa_rob)]}, 'spray_shift': tshift.get(t)})
    meta = {'season': season, 'model_version': MODEL_VERSION, 'rmse': r2(acc['rmse']), 'rmse_naive': r2(acc['rmse_naive']), 'n_bip_rob': acc['n_bip_rob'], 'n_tagup_flies': acc['n_tagup_flies'],
            'arm_baselines': base, 'stability': stab, 'weights': weights, 'pool_pa': POOL_PA,
            'league': {'xwoba': r2(s_all.xwoba_pa.mean()), 'sacfly_rate_neutral': r2(league_sf), 'gidp_rate_r1': r2(league_dp), 'mean_runner_speed': r2(r[['on_1b_speed', 'on_2b_speed', 'on_3b_speed']].stack().mean(), 3),
                       're24': {k: r2(v, 3) for k, v in re24[season].items()}}}
    print('season %d: %d ROB PAs (%d tag-up flies via Model B), RMSE %.4f vs naive %.4f, %.0fs' % (season, len(r), acc['n_tagup_flies'], acc['rmse'], acc['rmse_naive'], time.time() - t0), flush=True)
    return teams, players, meta


def benchmark_summary() -> dict:
    """the Phase 2 numbers the page quotes, read from the v2 experiment caches (pipeline/MODEL_BENCHMARK_v2.md is built from the same files)"""
    g = X2.get
    e1, e1b, e3, e4, e6 = g('exp_v2_1.json'), g('exp_v2_1b.json'), g('exp_v2_3.json'), g('exp_v2_4.json'), g('exp_v2_6.json')
    out = {}
    if e1:
        last = list(e1['folds'])[-1]; c = e1['folds'][last]['constrained']
        out['probe_b'] = {k: c['probe_b'][k] for k in ('ball', 'arms', 'model_a_xre', 'model_b_p_score', 'model_b_xre', 'model_a_swing_80_98', 'model_b_swing_80_98', 'taper')}
        out['probe_a'] = c['probe_a']
        out['rmse'] = {t: {'naive': r['naive_rmse'], 'unconstrained': r['unconstrained']['rmse'], 'constrained': r['constrained']['rmse'], 'sac_brier': r['constrained']['sac_brier'], 'sac_brier_base': r['sac_brier_baseline']} for t, r in e1['folds'].items()}
    if e1b: out['break_even'] = e1b['rows']
    if e3: out['ablation'] = {t: {k: v['rmse'] for k, v in r.items() if isinstance(v, dict)} | {'naive': r['naive_rmse']} for t, r in e3['folds'].items()}; out['yoy'] = e3['yoy']
    if e4: out['parks'] = {k: e4[k] for k in ('named_6', 'stratified_6', 'full_30')}
    if e6: out['next_season'] = {k: {'r2': v['oos_r2_weighted'], 'r': v['oos_r']} for k, v in e6['pairs'].items()}; out['incremental'] = e6['incremental']; out['n_pairs'] = e6['n_player_pairs']
    return E1.clean(out)


def frozen() -> dict:
    """the composite weights, the spline setting and the benchmark summary. Built from the experiment caches when they exist (locally) and saved to the committed pipeline/benchmark_v2.json,
    which is what the nightly job reads (GitHub Actions never runs the experiments)."""
    path = os.path.join(HERE, 'benchmark_v2.json')
    e6, v1 = X2.get('exp_v2_6.json'), X2.get('exp4.json')
    if e6 and v1:
        b = {'weights': {k: float(e6['final_weights_standardised'][w]) for k, w in WKEY.items()}, 'alpha': v1['best']['alpha'], 'knots': v1['best']['knots'], 'benchmark': benchmark_summary()}
        json.dump(E1.clean(b), open(path, 'w'), indent=1)
    if not os.path.exists(path): sys.exit('No pipeline/benchmark_v2.json: run pipeline/experiments_v2.py --run 1,1b,2,3,4,6 locally first.')
    return json.load(open(path))


# ------------------------------------------------------------------ grids
def grid_frame(pre: str, base: dict, evs, las, sprays, dist: pd.DataFrame, bunt: bool = False) -> pd.DataFrame:
    """one row per (ev, la, spray) cell; every confounder at its average (27.0 ft/s runners, that season's arms, 0 OAA, Standard)"""
    r1, r2_, r3, o = M.split_state(pre)
    ev, la, sp = [a.ravel() for a in np.meshgrid(evs, las, sprays, indexing='ij')]
    d = np.array([dist.at[e, l] if (e in dist.index and l in dist.columns and pd.notna(dist.at[e, l])) else 0.0 for e, l in zip(ev, la)])
    n = len(ev)
    row = {'pre_state': pre, 'outs_when_up': o, 'on_1b': 1.0 if r1 else np.nan, 'on_2b': 1.0 if r2_ else np.nan, 'on_3b': 1.0 if r3 else np.nan, 'stand': 'R', 'is_bunt': bunt,
           'on_1b_speed': M.LEAGUE_SPEED if r1 else np.nan, 'on_2b_speed': M.LEAGUE_SPEED if r2_ else np.nan, 'on_3b_speed': M.LEAGUE_SPEED if r3 else np.nan, 'lf_arm': base['lf'], 'cf_arm': base['cf'], 'rf_arm': base['rf'],
           'lf_oaa': 0.0, 'cf_oaa': 0.0, 'rf_oaa': 0.0, 'if_align': 0.0, 'of_align': 0.0, 'if_fielding_alignment': 'Standard', 'of_fielding_alignment': 'Standard', 'home_team': M.PARKS[0]}
    df = pd.DataFrame({k: [v] * n for k, v in row.items()})
    df['launch_speed'] = ev; df['launch_angle'] = la; df['raw_spray'] = sp; df['hit_distance_sc'] = d
    return df


def sweeps(reg, cls, rows: pd.DataFrame, re, pz) -> dict:
    """neutral, then each confounder moved alone across its grid (the others held at average), every park averaged except in the venue sweep"""
    x = M.design_v2(rows); pre = rows.pre_state
    both = lambda xx, parks=None: (M.park_mean(reg, xx, pre, re, pz, parks)[0], M.park_mean(cls, xx, pre, re, pz, parks)[1])
    out = {'neutral': both(x)}
    occ = {c: x[c].notna() for c in M.SPEED_FEATS}
    out['speed'] = [both(x.assign(**{c: np.where(occ[c], s, np.nan) for c in M.SPEED_FEATS})) for s in GRID_SPEEDS]
    out['arm'] = [both(x.assign(lf_arm=a, cf_arm=a, rf_arm=a)) for a in GRID_ARMS]
    out['oaa'] = [both(x.assign(lf_oaa=o, cf_oaa=o, rf_oaa=o)) for o in GRID_OAA]
    out['venue'] = [both(x, [(M.PARKS.index(v), 1.0)]) for v in GRID_VENUES]
    return out


def tagup_sweeps(sm: M.SacFlyModel, pa, base: dict, re: dict, pz: dict, pre: str, dist: float = 260.0) -> dict:
    """the 260-ft fly preset for the states with a runner on third, from Model B: run worth and P(a run scores this inning), neutral and each confounder alone"""
    rows = X2.probe_b_rows(pa, dist, [base['cf']])
    x = M.sac_design(rows); x['lf_arm'], x['rf_arm'] = base['lf'], base['rf']
    a, b, _, o = M.split_state(pre); h, s = f'{a}{b}1_{o + 1}', f'{a}{b}0_{o + 1}'
    held, worth = re[h] - re[pre], re[s] + 1 - re[h]
    pk = lambda xx, parks=None: float(np.mean([sm.proba_x(xx.assign(park=float(k))) for k in (parks or range(len(M.PARKS)))]))
    f = lambda p: (round(held + p * worth, 4), round(p + (1 - p) * pz[h], 4), round(p, 4))
    return {'neutral': f(pk(x)), 'speed': [f(pk(x.assign(on_3b_speed=v))) for v in GRID_SPEEDS], 'arm': [f(pk(x.assign(lf_arm=v, cf_arm=v, rf_arm=v, sector_arm=v))) for v in GRID_ARMS],
            'oaa': [f(pk(x.assign(lf_oaa=v, cf_oaa=v, rf_oaa=v))) for v in GRID_OAA], 'venue': [f(pk(x, [M.PARKS.index(v)])) for v in GRID_VENUES]}


def build_grids(pa, re24, p1, env) -> tuple[dict, dict]:
    t0 = time.time()
    train = M.bip_rob(pa)
    reg = M.ModelA2('reg', True).fit(train); cls = M.ModelA2('cls', True, n_estimators=220, depth=5).fit(train)
    sm = M.SacFlyModel(True).fit(M.sac_rows(pa))
    yr = int(pa.game_year.max()); re, pz = re24[yr], p1[yr]; base = X2.base_of(env, yr)
    print('grid models fitted in %.0fs' % (time.time() - t0), flush=True)
    dist = E1.hit_distance_lookup(pa)
    q = lambda a: np.round(np.asarray(a, float) * 1000).astype(int).ravel().tolist()
    sim = {'version': MODEL_VERSION, 'season_matrices': yr, 'generated': pd.Timestamp.now('UTC').strftime('%Y-%m-%d'), 'hand': 'R', 'arm_baselines': base, 'league_speed': M.LEAGUE_SPEED,
           'note': 'thousandths of a run (v) or of a probability (p). neutral[state][ev][la][spray]; each sweep is stored as the CHANGE from neutral: d_speed/d_arm/d_oaa/d_venue[state][step][ev][la][spray]. '
                   'The page adds the four changes to neutral (additive approximation of the joint model).',
           'states': GRID_STATES, 'ev': GRID_EV, 'la': GRID_LA, 'spray': GRID_SPRAY, 'speeds': GRID_SPEEDS, 'arms': GRID_ARMS, 'oaa': GRID_OAA, 'venues': GRID_VENUES}
    acc = {k: {'v': [], 'p': []} for k in ('neutral', 'speed', 'arm', 'oaa', 'venue')}
    for st in GRID_STATES:
        sw = sweeps(reg, cls, grid_frame(st, base, GRID_EV, GRID_LA, GRID_SPRAY, dist), re, pz)
        nv, np_ = sw['neutral']; acc['neutral']['v'].append(nv); acc['neutral']['p'].append(np_)
        for k in ('speed', 'arm', 'oaa', 'venue'):
            acc[k]['v'].append([v - nv for v, _ in sw[k]]); acc[k]['p'].append([p - np_ for _, p in sw[k]])
        print('  state %s done (%.0fs)' % (st, time.time() - t0), flush=True)
    for k, d in acc.items(): sim[k if k == 'neutral' else 'd_' + k] = {'v': q(d['v']), 'p': q(d['p'])}   # d_ = change from neutral; keeps the sweep apart from its axis (e.g. 'oaa')
    special = {'strikeout': {}, 'bunt': {}, 'tagup': {}}
    for st in GRID_STATES:
        post, runs = M.analytic_post(st, 'strikeout'); special['strikeout'][st] = {'v': round(re[post] + runs - re[st], 4), 'p': round(pz[post], 4)}
        bw = sweeps(reg, cls, grid_frame(st, base, [35], [-22], [0], dist, bunt=True), re, pz)
        special['bunt'][st] = {k: ([round(float(bw[k][0][0]), 4), round(float(bw[k][1][0]), 4)] if k == 'neutral' else [[round(float(v[0]), 4), round(float(p[0]), 4)] for v, p in bw[k]]) for k in bw}
        if M.split_state(st)[2]: special['tagup'][st] = tagup_sweeps(sm, pa, base, re, pz, st)
    sim['special'] = special
    # the danger-zone grid: Model B, runner on third and one out, 0 OAA, every park averaged; all three outfield arms set to the slider value
    p = np.zeros((len(SF_SECTORS), len(SF_DIST), len(GRID_ARMS), len(GRID_SPEEDS)))
    for i, (sec, spray) in enumerate(SF_SECTORS.items()):
        for j, d in enumerate(SF_DIST):
            rows = X2.probe_b_rows(pa, d, GRID_ARMS, spray=spray)
            rows = pd.concat([rows.assign(on_3b_speed=s) for s in GRID_SPEEDS], ignore_index=True)   # arm-major within a speed block
            v = X2.sac_park_avg(sm, rows).reshape(len(GRID_SPEEDS), len(GRID_ARMS)).T
            p[i, j] = v
    shapes = {str(d): [round(X2.fly_shape(pa, d)[0], 1), round(X2.fly_shape(pa, d)[1], 1)] for d in SF_DIST}
    danger = {'version': MODEL_VERSION, 'season_matrices': yr, 'generated': sim['generated'], 'sectors': list(SF_SECTORS), 'dist': SF_DIST, 'arms': GRID_ARMS, 'speeds': GRID_SPEEDS, 'arm_baselines': base,
              'note': 'p = thousandths of P(runner on third scores) on a caught fly, index [sector][dist][arm][speed]. Expected run change with one out = p*(RE[000_2]+1) + (1-p)*RE[001_2] - RE[001_1].',
              're': {k: round(re[k], 4) for k in ('001_1', '000_2', '001_2')}, 'ball_shape': shapes, 'p': q(p)}
    print('grids built in %.0fs' % (time.time() - t0), flush=True)
    return sim, danger


# ------------------------------------------------------------------ writing
def upsert(table: str, rows: list[dict], conflict: str) -> None:
    url, key = E1.db()
    h = {'apikey': key, 'Authorization': 'Bearer ' + key, 'Prefer': 'resolution=merge-duplicates,return=minimal', 'Content-Type': 'application/json'}
    step = max(1, len(rows) // 5)
    for i in range(0, len(rows), 100):
        res = requests.post('%s/rest/v1/%s?on_conflict=%s' % (url, table, conflict), headers=h, data=json.dumps(rows[i:i + 100], allow_nan=False), timeout=60)
        if res.status_code >= 300: sys.exit('[upsert] %s failed (%d): %s' % (table, res.status_code, res.text[:300]))
        done = min(len(rows), i + 100)
        if done // step != i // step or done == len(rows): print('  %s: %d of %d rows (%d%%)' % (table, done, len(rows), 100 * done // len(rows)), flush=True)


def count(table: str) -> int | None:
    url, key = E1.db()
    r = requests.get('%s/rest/v1/%s?select=season&limit=1' % (url, table), headers={'apikey': key, 'Authorization': 'Bearer ' + key, 'Prefer': 'count=exact'}, timeout=30)
    cr = r.headers.get('content-range', '')
    return int(cr.split('/')[-1]) if r.status_code < 300 and '/' in cr else None


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--seasons', default='2021-2026'); ap.add_argument('--write', action='store_true'); ap.add_argument('--wait', type=int, default=10)
    ap.add_argument('--rebuild', action='store_true'); ap.add_argument('--grids', action='store_true', help='also rebuild the two lookup grids'); ap.add_argument('--grids-only', action='store_true')
    a = ap.parse_args()
    lo, _, hi = a.seasons.partition('-'); seasons = list(range(int(lo), int(hi or lo) + 1))
    os.makedirs(OUT, exist_ok=True)
    pa, re24, p1, env, sw = load(max(seasons), a.rebuild)
    if not a.grids_only:
        fz = frozen(); weights, alpha, knots, bench = fz['weights'], fz['alpha'], fz['knots'], fz['benchmark']
        teams, players, metas = [], [], []
        for s in seasons:
            t, p, m = season_tables(pa, re24, p1, env, sw, s, weights, alpha, knots); m['benchmark'] = bench
            teams += t; players += p; metas.append(m)
        teams, players, metas = E1.clean(teams), E1.clean(players), E1.clean(metas)
        json.dump({'teams': teams, 'players': players, 'meta': metas}, open(os.path.join(OUT, 'tables_v2.json'), 'w'))
        print('\nsample (5 rows each):')
        for name, rows in (('team', teams), ('player', sorted(players, key=lambda r: -(r['pa_rob'] or 0))), ('meta', metas)):
            print(name); [print('  ', json.dumps({k: v for k, v in r.items() if k not in ('benchmark', 'pillars', 'spray_shift', 'stability')})[:300]) for r in rows[:5]]
    if a.grids or a.grids_only:
        sim, danger = build_grids(pa, re24, p1, env)
        for name, g in (('xsit_4c_sim_grid.json', sim), ('sacfly_danger_zone_grid.json', danger)):
            s = json.dumps(E1.clean(g), separators=(',', ':')); open(os.path.join(LIB, name), 'w').write(s)
            print('%s: %d KB raw, %d KB gzipped' % (name, len(s) // 1024, len(gzip.compress(s.encode())) // 1024))
    if a.write and not a.grids_only:
        print('\nWriting %d team, %d player and %d meta rows in %d s. Ctrl-C to abort.' % (len(teams), len(players), len(metas), a.wait), flush=True); time.sleep(a.wait)
        upsert('situational_craft_v2_team', teams, 'season,team_abbr'); upsert('situational_craft_v2_player', players, 'season,mlbam_id'); upsert('situational_craft_v2_meta', metas, 'season')
        for t in ('situational_craft_v2_team', 'situational_craft_v2_player', 'situational_craft_v2_meta'): print('  %s now holds %s rows' % (t, count(t)))


if __name__ == '__main__':
    main()
