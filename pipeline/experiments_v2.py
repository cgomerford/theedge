"""
pipeline/experiments_v2.py: Phase 2 of Situational Craft v2 (four confounders: runner speed, outfield arms, outfield range/alignment, ballpark).
STRICT TEMPORAL validation: a model scored on season t has only seen seasons t-3 .. t-1. Nothing is split at random within a season or a game.
Results cache to pipeline/cache/exp_v2_*.json and assemble into pipeline/MODEL_BENCHMARK_v2.md. The v1 files (exp1..5.json, MODEL_BENCHMARK.md) are left alone: the live v1 page's export reads them.

  bash pipeline/run.sh pipeline/experiments_v2.py --run 1,2,3,4,6     # Experiment 5 (spline tuning) reuses v1's grid: same model, same data, so the numbers would be identical
  bash pipeline/run.sh pipeline/experiments_v2.py --report
"""
from __future__ import annotations
import argparse, json, os, sys, time, warnings
import numpy as np
import pandas as pd

sys.path.insert(0, os.path.dirname(__file__))
import features as F
import models as M
from experiments import decile_gap, halves_r, rmse, season_components, wcorr_r2

warnings.filterwarnings('ignore')
HERE = os.path.dirname(__file__)
CACHE = os.path.join(HERE, 'cache')
FOLDS = [2024, 2025, 2026]
SEASONS = list(range(2021, 2027))
SIX_NAMED = ['COL', 'PHI', 'ATL', 'LAD', 'SD', 'TB']   # Coors, Citizens Bank, Truist, Dodger, Petco, the Rays' home (Tropicana until 2024)


def load():
    pa, re24, p1, env = F.build_all_v2(SEASONS)
    sw = pd.read_parquet(os.path.join(CACHE, 'swings_%d_%d.parquet' % (min(SEASONS), max(SEASONS))))
    M.set_parks(pa.home_team.unique())
    return pa, re24, p1, env, sw


def save(name: str, obj) -> None:
    json.dump(obj, open(os.path.join(CACHE, name), 'w'), indent=1, default=float)


def get(name: str):
    p = os.path.join(CACHE, name); return json.load(open(p)) if os.path.exists(p) else None


def base_of(env: dict, y: int) -> dict:
    return env['arm_baselines'][str(y)]


def fold_data(pa, t):
    return M.bip_rob(pa[pa.game_year.between(t - 3, t - 1)]), M.bip_rob(pa[pa.game_year == t])


def naive(tr, va) -> np.ndarray:
    return va.pre_state.map(tr.groupby('pre_state').pa_re24.mean()).fillna(0).values


# ------------------------------------------------------------------ probes
def probe_a_rows(pre: str, speeds, base: dict) -> pd.DataFrame:
    """Probe A: 94 mph, 9 degrees, +26 toward right field, right-handed batter, 190 ft; one runner-speed setting per row; average arms, 0 OAA, Standard"""
    r1, r2, r3, o = M.split_state(pre)
    return pd.DataFrame([{'pre_state': pre, 'outs_when_up': o, 'on_1b': 1.0 if r1 else np.nan, 'on_2b': 1.0 if r2 else np.nan, 'on_3b': 1.0 if r3 else np.nan, 'stand': 'R', 'launch_speed': 94.0, 'launch_angle': 9.0,
                          'raw_spray': 26.0, 'hit_distance_sc': 190.0, 'is_bunt': False, 'on_1b_speed': s if r1 else np.nan, 'on_2b_speed': s if r2 else np.nan, 'on_3b_speed': s if r3 else np.nan,
                          'lf_arm': base['lf'], 'cf_arm': base['cf'], 'rf_arm': base['rf'], 'lf_oaa': 0.0, 'cf_oaa': 0.0, 'rf_oaa': 0.0, 'if_align': 0.0, 'of_align': 0.0, 'if_fielding_alignment': 'Standard', 'of_fielding_alignment': 'Standard', 'home_team': M.PARKS[0]} for s in speeds])


def fly_shape(pa: pd.DataFrame, dist: float) -> tuple[float, float]:
    """the median exit velocity and launch angle of real caught outfield flies within 5 ft of `dist` (so the probe ball is one that actually happens)"""
    f = pa[pa.is_caught_of_fly & pa.hit_distance_sc.between(dist - 5, dist + 5)]
    return float(f.launch_speed.median()), float(f.launch_angle.median())


def probe_b_rows(pa, dist: float, arms, spray: float = 0.0, speed: float = 27.0) -> pd.DataFrame:
    """Probe B: a fly ball of `dist` ft (median real EV/LA at that distance), runner on third, one out, 0 OAA; one outfield-arm setting per row (all three outfielders)"""
    ev, la = fly_shape(pa, dist)
    return pd.DataFrame([{'pre_state': '001_1', 'outs_when_up': 1, 'on_1b': np.nan, 'on_2b': np.nan, 'on_3b': 1.0, 'stand': 'R', 'launch_speed': ev, 'launch_angle': la, 'raw_spray': spray, 'hit_distance_sc': dist, 'is_bunt': False,
                          'on_1b_speed': np.nan, 'on_2b_speed': np.nan, 'on_3b_speed': speed, 'lf_arm': a, 'cf_arm': a, 'rf_arm': a, 'sector_arm': a, 'lf_oaa': 0.0, 'cf_oaa': 0.0, 'rf_oaa': 0.0,
                          'if_align': 0.0, 'of_align': 0.0, 'if_fielding_alignment': 'Standard', 'of_fielding_alignment': 'Standard', 'home_team': M.PARKS[0]} for a in arms])


def model_a_park_avg(model, rows, re, p1):
    return M.park_mean(model, M.design_v2(rows), rows.pre_state, re, p1)[0]


def sac_park_avg(sm: M.SacFlyModel, rows):
    x = M.sac_design(rows)
    return np.mean([sm.proba_x(x.assign(park=float(k))) for k in range(len(M.PARKS))], axis=0)


def probe_a(model, base, re, p1) -> dict:
    out = {}
    for pre in ['100_0', '010_0', '110_0']:
        v = model_a_park_avg(model, probe_a_rows(pre, [24.0, 27.0, 30.0], base), re, p1)
        out[pre] = {'values': [round(float(z), 4) for z in v], 'strictly_increasing': bool(v[0] < v[1] < v[2])}
    return out


def probe_b(model, sm, pa, re, p1) -> dict:
    """the 260 ft fly against 80 / 89.2 / 98 mph arms through Model A (all balls in play) AND Model B (the tag-up classifier), then the arm swing (80 minus 98) every 10 ft from 200 to 340"""
    arms = [80.0, 89.2, 98.0]
    r260 = probe_b_rows(pa, 260, arms)
    a_vals = model_a_park_avg(model, r260, re, p1)
    p = sac_park_avg(sm, r260); b_vals = M.sac_run_value(p, re)
    taper = []
    for d in range(200, 345, 10):
        rows = probe_b_rows(pa, d, [80.0, 98.0]); pa_ = model_a_park_avg(model, rows, re, p1); pb = sac_park_avg(sm, rows); vb = M.sac_run_value(pb, re)
        taper.append({'dist': d, 'model_a_swing': round(float(pa_[0] - pa_[1]), 4), 'model_b_swing': round(float(vb[0] - vb[1]), 4), 'p_score_80': round(float(pb[0]), 3), 'p_score_98': round(float(pb[1]), 3)})
    ev, la = fly_shape(pa, 260)
    return {'ball': {'dist': 260, 'ev': ev, 'la': la, 'spray': 0.0}, 'arms': arms,
            'model_a_xre': [round(float(z), 4) for z in a_vals], 'model_a_strictly_decreasing': bool(a_vals[0] > a_vals[1] > a_vals[2]), 'model_a_swing_80_98': round(float(a_vals[0] - a_vals[2]), 4),
            'model_b_p_score': [round(float(z), 3) for z in p], 'model_b_xre': [round(float(z), 4) for z in b_vals], 'model_b_strictly_decreasing': bool(p[0] > p[1] > p[2]), 'model_b_swing_80_98': round(float(b_vals[0] - b_vals[2]), 4),
            'taper': taper}


# ------------------------------------------------------------------ Experiment 1
def exp1(pa, re24, p1, env, sw):
    res = {'folds': {}}
    for t in FOLDS:
        tr, va = fold_data(pa, t); base = base_of(env, t); row = {'n_train': len(tr), 'n_val': len(va), 'naive_rmse': rmse(naive(tr, va), va.pa_re24)}
        str_, sva = M.sac_rows(pa[pa.game_year.between(t - 3, t - 1)]), M.sac_rows(pa[pa.game_year == t])
        for name, con in (('unconstrained', False), ('constrained', True)):
            t0 = time.time(); m = M.ModelA2('reg', con).fit(tr); sm = M.SacFlyModel(con).fit(str_)
            ps = sm.proba_x(M.sac_design(sva))
            row[name] = {'rmse': rmse(m.predict(va, re24[t], p1[t])[0], va.pa_re24), 'probe_a': probe_a(m, base, re24[t], p1[t]), 'probe_b': probe_b(m, sm, pa, re24[t], p1[t]),
                         'sac_brier': float(np.mean((ps - sva.r3_scored.astype(float).values) ** 2)), 'sac_n_val': int(len(sva)), 'secs': round(time.time() - t0, 1)}
        row['sac_brier_baseline'] = float(np.mean((str_.r3_scored.mean() - sva.r3_scored.astype(float).values) ** 2))
        res['folds'][t] = row; print('exp1', t, round(row['constrained']['rmse'], 4), round(row['unconstrained']['rmse'], 4), flush=True)
    save('exp_v2_1.json', res)


def break_even(pa, re24, p1, env, sw):
    """Experiment 1b: the distance at which the tag-up is 50/50 (Model B, constrained, fold 2026), by field sector at that spot's average arm, for three runner speeds; plus the real scoring rate by 10 ft"""
    t = 2026; base = base_of(env, t); sm = M.SacFlyModel(True).fit(M.sac_rows(pa[pa.game_year.between(t - 3, t - 1)]))
    rows, ds = [], np.arange(200, 341, 1.0)
    for sector, spray, arm in (('LF', -30, base['lf']), ('CF', 0, base['cf']), ('RF', 30, base['rf'])):
        for sp in (24.0, 27.0, 30.0):
            p = np.array([sac_park_avg(sm, probe_b_rows(pa, d, [arm], spray=spray, speed=sp))[0] for d in ds])
            rows.append({'sector': sector, 'arm': arm, 'speed': sp, 'break_even_ft': (int(ds[np.argmax(p >= 0.5)]) if p.max() >= 0.5 else None), 'p_at_260': float(p[ds == 260][0])})
    s = M.sac_rows(pa); s = s.assign(b=(s.hit_distance_sc // 10) * 10); g = s[s.b.between(220, 320)].groupby('b').r3_scored.agg(['mean', 'size'])
    save('exp_v2_1b.json', {'rows': rows, 'observed': {str(int(k)): [float(v['mean']), int(v['size'])] for k, v in g.iterrows()}})


# ------------------------------------------------------------------ Experiment 2
def exp2(pa, re24, p1, env, sw):
    res = {'folds': {}}
    for t in FOLDS:
        tr, va = fold_data(pa, t); row = {}
        y1 = (va.runs_to_end_term >= 1).astype(float).values
        row['brier_baseline_prestate'] = float(np.mean((va.pre_state.map(p1[t]).values - y1) ** 2))
        for name, kind in (('regressor', 'reg'), ('classifier', 'cls')):
            t0 = time.time(); m = M.ModelA2(kind, True, n_estimators=300 if kind == 'reg' else 220, depth=6 if kind == 'reg' else 5).fit(tr)
            x, pr = m.predict(va, re24[t], p1[t]); gap, dec = decile_gap(x, va.pa_re24)
            row[name] = {'rmse': rmse(x, va.pa_re24), 'decile_gap': gap, 'deciles': dec, 'brier_runs_ge1': (float(np.mean((pr - y1) ** 2)) if pr is not None else None), 'secs': round(time.time() - t0, 1)}
            if kind == 'cls': row[name]['probe_a'] = probe_a(m, base_of(env, t), re24[t], p1[t])
        res['folds'][t] = row; print('exp2', t, round(row['regressor']['rmse'], 4), round(row['classifier']['rmse'], 4), flush=True)
    save('exp_v2_2.json', res)


# ------------------------------------------------------------------ Experiment 3
STAGES = {'a_physics': M.BATTER_FEATS, 'b_speed': M.BATTER_FEATS + M.SPEED_FEATS, 'c_arm_oaa': M.BATTER_FEATS + M.SPEED_FEATS + M.ARM_FEATS + M.OAA_FEATS + M.ALIGN_FEATS, 'd_park': M.V2_FEATS}


def stage_neutral(m, va, base, re, p1, stage: str, arm: str = 'positional') -> np.ndarray:
    """each stage's model scored with the confounders it knows about locked to average (stage d also averaged over every park)"""
    x = M.design_v2(va)
    if stage == 'a_physics': return m.predict_x(x, va.pre_state, re, p1)[0]
    xl = M.lock(x, base, speed=True, arm=arm if stage != 'b_speed' else None, oaa=stage != 'b_speed')
    if stage == 'd_park': return M.park_mean(m, xl, va.pre_state, re, p1)[0]
    return m.predict_x(xl, va.pre_state, re, p1)[0]


def batter_mean(v: np.ndarray, va: pd.DataFrame, tr: pd.DataFrame) -> pd.DataFrame:
    """a batter's average edge over the same-state average, and how many balls in play it is built on"""
    s = pd.Series(v - naive(tr, va), index=va.index)
    return s.groupby(va.batter).agg(['mean', 'size'])


def yoy_r(a: pd.DataFrame, b: pd.DataFrame, nmin: int) -> tuple[float, int]:
    j = a.join(b, lsuffix='_1', rsuffix='_2', how='inner'); j = j[(j.size_1 >= nmin) & (j.size_2 >= nmin)]
    return (float(np.corrcoef(j.mean_1, j.mean_2)[0, 1]), int(len(j))) if len(j) > 20 else (float('nan'), int(len(j)))


def exp3(pa, re24, p1, env, sw):
    res = {'folds': {}, 'yoy': {}, 'arm_lock': {}}
    per = {}
    for t in FOLDS:
        tr, va = fold_data(pa, t); base = base_of(env, t); row = {'naive_rmse': rmse(naive(tr, va), va.pa_re24)}
        for st, f in STAGES.items():
            m = M.ModelA2('reg', True, feats=f).fit(tr)
            r_ = rmse(m.predict(va, re24[t], p1[t])[0], va.pa_re24)
            row[st] = {'rmse': r_, 'gain_vs_naive': row['naive_rmse'] - r_}
            per[(t, st)] = batter_mean(stage_neutral(m, va, base, re24[t], p1[t], st), va, tr)
            if st == 'd_park': per[(t, 'd_flat')] = batter_mean(stage_neutral(m, va, base, re24[t], p1[t], st, arm='flat'), va, tr)
        res['folds'][t] = row; print('exp3', t, {k: round(v['rmse'], 4) for k, v in row.items() if isinstance(v, dict)}, flush=True)
    for st in list(STAGES) + ['d_flat']:
        res['yoy'][st] = {f'{t}-{t + 1}': yoy_r(per[(t, st)], per[(t + 1, st)], 40) for t in FOLDS[:-1]}
    # is aiming a tag-up fly at a weaker arm repeatable? a batter's share of sac-fly-chance flies hit to left field, and his average pull/oppo angle on them, season t vs t+1
    s = M.sac_rows(pa).assign(to_lf=lambda d: d.of_sector.eq('LF').astype(float))
    for col in ('to_lf', 'pull_oppo_angle'):
        out = {}
        for t in range(2021, 2026):
            a = s[s.game_year == t].groupby('batter')[col].agg(['mean', 'size']); b = s[s.game_year == t + 1].groupby('batter')[col].agg(['mean', 'size'])
            out[f'{t}-{t + 1}'] = yoy_r(a, b, 6)
        res['arm_lock'][col] = out
    lf, rf = s[s.of_sector == 'LF'], s[s.of_sector == 'RF']
    res['arm_lock']['score_rate_by_sector'] = {k: {'n': int(len(g)), 'rate': float(g.r3_scored.mean()), 'mean_dist': float(g.hit_distance_sc.mean())} for k, g in s.groupby('of_sector')}
    save('exp_v2_3.json', res)


# ------------------------------------------------------------------ Experiment 4
def exp4(pa, re24, p1, env, sw):
    from sklearn.cluster import KMeans
    t = 2026; tr, va = fold_data(pa, t); base = base_of(env, t)
    m = M.ModelA2('reg', True).fit(tr)
    xl = M.lock(M.design_v2(va), base, speed=True, arm='positional', oaa=True)
    t0 = time.time(); full = M.park_mean(m, xl, va.pre_state, re24[t], p1[t])[0]; t_full = time.time() - t0
    named = [(M.PARKS.index(p), 1.0) for p in SIX_NAMED if p in M.PARKS]
    t0 = time.time(); six = M.park_mean(m, xl, va.pre_state, re24[t], p1[t], named)[0]; t_six = time.time() - t0
    # stratified: cluster the 30 parks by how they move a sample of balls (k-means, 6 groups), take the park nearest each group's centre, weight it by the group's size
    samp = xl.sample(min(5000, len(xl)), random_state=3); pre = va.pre_state.loc[samp.index]
    prof = np.array([m.predict_x(M.lock(samp, {}, park=k), pre, re24[t], p1[t])[0] for k in range(len(M.PARKS))])
    km = KMeans(6, n_init=10, random_state=3).fit(prof)
    strat = []
    for c in range(6):
        idx = np.where(km.labels_ == c)[0]; d = ((prof[idx] - km.cluster_centers_[c]) ** 2).sum(1)
        strat.append((int(idx[d.argmin()]), float(len(idx))))
    t0 = time.time(); st = M.park_mean(m, xl, va.pre_state, re24[t], p1[t], strat)[0]; t_st = time.time() - t0
    batter = lambda v: pd.Series(v, index=va.index).groupby(va.batter).sum()
    bf = batter(full)
    res = {'season': t, 'n_rows': int(len(va)), 'full_30': {'secs': t_full},
           'named_6': {'parks': SIX_NAMED, 'secs': t_six, 'mae': float(np.mean(np.abs(six - full))), 'max_abs': float(np.max(np.abs(six - full))), 'season_total_max_abs_batter_runs': float((batter(six) - bf).abs().max())},
           'stratified_6': {'parks': [[M.PARKS[k], w] for k, w in strat], 'secs': t_st, 'mae': float(np.mean(np.abs(st - full))), 'max_abs': float(np.max(np.abs(st - full))), 'season_total_max_abs_batter_runs': float((batter(st) - bf).abs().max())}}
    save('exp_v2_4.json', res); print('exp4', {k: v for k, v in res.items() if isinstance(v, dict)}, flush=True)


# ------------------------------------------------------------------ Experiment 6
PILLARS = ['sva_per_pa', 'delta_spray_sit', 'ld_rob', 'two_k_sva', 'bunt_exec', 'xsacfly', 'gidp_avoid']


def extra_components(pa, scored, sm: M.SacFlyModel, base: dict, t: int) -> pd.DataFrame:
    """the v2 pillars that v1 did not have: line-drive rate with runners on, the tag-up value of his contact, and GIDP avoidance with a runner on first"""
    s = scored[scored.game_year == t]
    out = pd.DataFrame(index=pd.Index(s.batter.unique(), name='batter'))
    b = s[s.is_bip]; out['ld_rob'] = b.groupby('batter').is_ld.mean(); out['ld_n'] = b.groupby('batter').size()
    # xSacFly: over every PA with a runner on third and < 2 outs, the neutral chance his ball became a caught fly that scored the runner (0 for any other result) minus the league rate
    opp = pa[(pa.game_year == t) & pa.is_sacfly_opp].copy(); opp['xsf'] = 0.0
    fl = M.sac_rows(opp)
    if len(fl): opp.loc[fl.index, 'xsf'] = sm.proba_neutral(M.sac_design(fl), base)
    g = opp.groupby('batter').xsf.agg(['mean', 'size']); out['xsacfly'] = g['mean'] - opp.xsf.mean(); out['sf_n'] = g['size']
    dp = pa[(pa.game_year == t) & pa.is_r1_dp_state & pa.is_bip]
    g = dp.groupby('batter').is_gidp.agg(['mean', 'size']); out['gidp_avoid'] = -(g['mean'] - dp.is_gidp.mean()) * 100; out['dp_n'] = g['size']
    return out


def extra_halves(pa, scored, sm, base, t) -> dict:
    out = {}
    s = scored[scored.game_year == t]
    for name, ncol in (('ld_rob', 'ld_n'), ('xsacfly', 'sf_n'), ('gidp_avoid', 'dp_n')):
        h = []
        for par in (1, 0):
            sub_pa = pa[(pa.game_year != t) | (pa.pa_index % 2 == par)]; sub_s = s[s.pa_index % 2 == par]
            h.append(extra_components(sub_pa, sub_s, sm, base, t)[[name, ncol]])
        j = h[0].join(h[1], lsuffix='_o', rsuffix='_e', how='inner'); nmin = 5 if name != 'ld_rob' else 20
        j = j[(j[ncol + '_o'] >= nmin) & (j[ncol + '_e'] >= nmin)]
        n_half = float((j[ncol + '_o'] + j[ncol + '_e']).mean() / 2) if len(j) else 0.0
        r, m = M.split_half_m(j[name + '_o'], j[name + '_e'], n_half) if len(j) > 10 else (float('nan'), float('inf'))
        out[name] = {'r_half': r, 'M': m, 'n_half': n_half, 'n_batters': int(len(j))}
    return out


NCOL = {'sva_per_pa': 'pa_rob', 'delta_spray_sit': 'spray_n', 'two_k_sva': 'two_k_n', 'bunt_exec': 'bunt_n', 'ld_rob': 'ld_n', 'xsacfly': 'sf_n', 'gidp_avoid': 'dp_n'}
MKEY = {'sva_per_pa': 'sva', 'delta_spray_sit': 'delta_spray_sit', 'two_k_sva': 'two_k_sva', 'bunt_exec': 'bunt_exec', 'ld_rob': 'ld_rob', 'xsacfly': 'xsacfly', 'gidp_avoid': 'gidp_avoid'}


def exp6(pa, re24, p1, env, sw):
    from sklearn.linear_model import LinearRegression, Ridge
    v1 = get('exp4.json'); alpha, knots = v1['best']['alpha'], v1['best']['knots']   # the spline winner (Experiment 5 = v1's Experiment 4)
    pairs, rows, halves = [2022, 2023, 2024, 2025], [], {}
    for t in pairs:
        t0 = time.time(); base = base_of(env, t)
        tr = M.bip_rob(pa[pa.game_year.between(t - 3, t - 1)]); m = M.ModelA2('reg', True).fit(tr)
        sm = M.SacFlyModel(True).fit(M.sac_rows(pa[pa.game_year.between(t - 3, t - 1)]))
        sc = M.score_neutral_v2(pa[pa.game_year == t], m, re24, p1, env)
        comp = season_components(pa, sw, sc, t, alpha, knots).join(extra_components(pa, sc, sm, base, t))
        hv = halves_r(pa, sw, sc, t, alpha, knots); hv.update(extra_halves(pa, sc, sm, base, t)); halves[str(t)] = hv
        a = sc[sc.pa_index % 2 == 1].groupby('batter').xre24_neutral.agg(['mean', 'size']); b = sc[sc.pa_index % 2 == 0].groupby('batter').xre24_neutral.agg(['mean', 'size'])
        j = a.join(b, lsuffix='_o', rsuffix='_e', how='inner'); j = j[(j.size_o >= 15) & (j.size_e >= 15)]
        m_xre = M.split_half_m(j.mean_o, j.mean_e, float((j.size_o + j.size_e).mean() / 2))[1]
        for c in PILLARS:
            n = comp[NCOL[c]].fillna(0); obs = comp[c]; mean = float(obs.mean()) if obs.notna().any() else 0.0
            comp[c + '_shr'] = M.shrink(obs, n, mean, hv.get(MKEY[c], {}).get('M', float('inf')))
        comp['xre_shr'] = M.shrink(comp.xre24_per_pa, comp.pa_rob, float(comp.xre24_per_pa.mean()), m_xre)
        allp = pa[pa.game_year == t].groupby('batter').xwoba_pa.mean().rename('xwoba_all')
        nxt = pa[(pa.game_year == t + 1) & pa.is_rob].groupby('batter').pa_re24.agg(['mean', 'size']).rename(columns={'mean': 'y', 'size': 'n_next'})
        d = comp.join(allp).join(nxt, how='inner'); d = d[(d.pa_rob >= 60) & (d.n_next >= 60)]
        d['pair'] = t; d['w'] = np.minimum(d.pa_rob, d.n_next); rows.append(d.reset_index())
        print('exp6 pair', t, len(d), 'M', {k: (round(v['M'], 1) if np.isfinite(v['M']) else 'inf') for k, v in hv.items()}, '%.0fs' % (time.time() - t0), flush=True)
    D = pd.concat(rows, ignore_index=True)
    feats = ['xre_shr'] + [c + '_shr' for c in PILLARS]
    sets = {'raw_pa_re24': (['raw_per_pa'], 'ols'), 'xwoba_all': (['xwoba_all'], 'ols'), 'xre_shr_only': (['xre_shr'], 'ols'), 'candidate_ridge': (feats, 'ridge'), 'xwoba_plus_components': (['xwoba_all'] + feats, 'ridge')}
    oos = {k: np.zeros(len(D)) for k in sets}
    for t in pairs:
        trm, tem = (D.pair != t).values, (D.pair == t).values
        for k, (cols, kind) in sets.items():
            Xtr, Xte = D.loc[trm, cols].fillna(0).values, D.loc[tem, cols].fillna(0).values; mu, sd = Xtr.mean(0), Xtr.std(0) + 1e-9
            mdl = (Ridge(alpha=10.0) if kind == 'ridge' else LinearRegression()).fit((Xtr - mu) / sd, D.y.values[trm], sample_weight=D.w.values[trm])
            oos[k][tem] = mdl.predict((Xte - mu) / sd)
    res = {'pairs': {}, 'halves': halves, 'n_player_pairs': int(len(D)), 'alpha_knots': {'alpha': alpha, 'knots': knots}}
    for k, v in oos.items():
        res['pairs'][k] = {'oos_r2_weighted': wcorr_r2(D.y, v, D.w), 'oos_rmse': rmse(D.y, v), 'oos_r': float(np.corrcoef(D.y, v)[0, 1]),
                           'by_pair': {str(t): wcorr_r2(D.y[D.pair == t], v[(D.pair == t).values], D.w[D.pair == t]) for t in pairs}}
    X = D[feats].fillna(0).values; mu, sd = X.mean(0), X.std(0) + 1e-9
    fin = Ridge(alpha=10.0).fit((X - mu) / sd, D.y.values, sample_weight=D.w.values)
    res['final_weights_standardised'] = dict(zip(feats, [float(c) for c in fin.coef_])); res['final_scaler'] = {'mean': dict(zip(feats, mu.tolist())), 'sd': dict(zip(feats, sd.tolist()))}
    # each pillar alone next to xwOBA: does it add anything once contact quality is known?
    res['incremental'] = {}
    base_r2 = res['pairs']['xwoba_all']['oos_r2_weighted']
    for c in feats:
        p = np.zeros(len(D))
        for t in pairs:
            trm, tem = (D.pair != t).values, (D.pair == t).values; cols = ['xwoba_all', c]
            Xtr, Xte = D.loc[trm, cols].fillna(0).values, D.loc[tem, cols].fillna(0).values; mu_, sd_ = Xtr.mean(0), Xtr.std(0) + 1e-9
            p[tem] = LinearRegression().fit((Xtr - mu_) / sd_, D.y.values[trm], sample_weight=D.w.values[trm]).predict((Xte - mu_) / sd_)
        res['incremental'][c] = {'oos_r2_with_xwoba': wcorr_r2(D.y, p, D.w), 'gain_over_xwoba': wcorr_r2(D.y, p, D.w) - base_r2}
    res['corr_matrix'] = D[feats + ['xwoba_all', 'y']].corr().round(3).to_dict()
    save('exp_v2_6.json', res); D.to_parquet(os.path.join(CACHE, 'exp_v2_6_pairs.parquet'), index=False)


# ------------------------------------------------------------------ report
def f4(v) -> str:
    return 'n/a' if v is None or (isinstance(v, float) and not np.isfinite(v)) else f'{v:.4f}'


def report(env: dict | None = None):
    e1, e2, e3, e4, e5, e6 = get('exp_v2_1.json'), get('exp_v2_2.json'), get('exp_v2_3.json'), get('exp_v2_4.json'), get('exp4.json'), get('exp_v2_6.json')
    env = env or json.load(open(os.path.join(CACHE, 'env_v2_2021_2026.json')))
    L = ['# Situational Craft v2 (four confounders): model benchmark\n',
         'Strict temporal validation: a model scored on season t was trained on seasons t-3 to t-1 only. Statcast regular seasons 2021-2026; balls in play with runners on unless stated. Generated by `pipeline/experiments_v2.py`; every number below is read from `pipeline/cache/exp_v2_*.json`.\n',
         '## Inputs measured from the data (not assumed)\n',
         'League-average outfield arm by spot, mph (plain mean of Savant arm strength over fielders who threw from the spot; an unknown fielder gets this value):\n',
         '| Season | LF | CF | RF | All OF |\n|---|---|---|---|---|']
    for y, b in env['arm_baselines'].items(): L.append(f"| {y} | {b['lf']:.1f} | {b['cf']:.1f} | {b['rf']:.1f} | {b['of']:.1f} |")
    L.append('\nThe spec\'s 2026 values (LF 87.4 / CF 89.6 / RF 90.7 / OF 89.2) do not match Savant\'s 2026 leaderboard; the measured values above are used. OAA is Savant\'s season total per outfielder (Savant sends no attempt count, so it is not per 100 attempts); matched for 99.9%+ of outfielder slots.\n')
    if e1:
        L.append('## Experiment 1: physics monotonicity (speed +1, arm -1, OAA -1) and the two probes\n')
        L.append('| Season | Naive state lookup | Unconstrained RMSE | Constrained RMSE | Tag-up Brier: league rate | Tag-up Brier: unconstrained | Tag-up Brier: constrained | Tag-up flies scored |\n|---|---|---|---|---|---|---|---|')
        for t, r in e1['folds'].items(): L.append(f"| {t} | {r['naive_rmse']:.4f} | {r['unconstrained']['rmse']:.4f} | {r['constrained']['rmse']:.4f} | {r['sac_brier_baseline']:.4f} | {r['unconstrained']['sac_brier']:.4f} | {r['constrained']['sac_brier']:.4f} | {r['constrained']['sac_n_val']} |")
        r = list(e1['folds'].values())[-1]; t = list(e1['folds'])[-1]
        L.append(f'\n**Probe A** (fold {t}): 94 mph, 9 degrees, +26 degrees toward right field, 190 ft, right-handed batter; average arms, 0 OAA, Standard, averaged over every park. Run value at 24.0 / 27.0 / 30.0 ft/s:\n\n| State | Unconstrained | Constrained |\n|---|---|---|')
        for st in r['constrained']['probe_a']:
            u, c = r['unconstrained']['probe_a'][st], r['constrained']['probe_a'][st]
            L.append(f"| {st} | {u['values']} {'PASS' if u['strictly_increasing'] else 'FAIL'} | {c['values']} {'PASS' if c['strictly_increasing'] else 'FAIL'} |")
        for name in ('constrained', 'unconstrained'):
            b = r[name]['probe_b']
            L.append(f"\n**Probe B, {name}** (fold {t}): a {b['ball']['dist']} ft fly to centre ({b['ball']['ev']:.1f} mph, {b['ball']['la']:.0f} degrees: the median real ball at that distance), runner on third (27.0 ft/s), one out, 0 OAA, averaged over every park; all three outfield arms at 80 / 89.2 / 98 mph.\n")
            L.append('| Model | 80 mph | 89.2 mph | 98 mph | Strictly decreasing | Run swing 80 vs 98 |\n|---|---|---|---|---|---|')
            L.append(f"| Model A (all balls in play), run value | {' | '.join(f'{v:+.3f}' for v in b['model_a_xre'])} | {'PASS' if b['model_a_strictly_decreasing'] else 'FAIL'} | {b['model_a_swing_80_98']:.3f} |")
            L.append(f"| Model B (tag-up classifier), P(scores) | {' | '.join(f'{v:.1%}' for v in b['model_b_p_score'])} | {'PASS' if b['model_b_strictly_decreasing'] else 'FAIL'} | |")
            L.append(f"| Model B, run value | {' | '.join(f'{v:+.3f}' for v in b['model_b_xre'])} | | {b['model_b_swing_80_98']:.3f} |")
        b = r['constrained']['probe_b']
        L.append('\nArm swing (80 mph run value minus 98 mph) by distance, constrained models. The spec\'s benchmark target was 0.30-0.40 runs at 260 ft, under 0.05 past 315 ft:\n\n| Distance (ft) | Model A swing | Model B swing | Model B P(scores) at 80 | at 98 |\n|---|---|---|---|---|')
        for x in b['taper']: L.append(f"| {x['dist']} | {x['model_a_swing']:.3f} | {x['model_b_swing']:.3f} | {x['p_score_80']:.1%} | {x['p_score_98']:.1%} |")
    e1b = get('exp_v2_1b.json')
    if e1b:
        L.append('\n**Break-even distance** (Model B, constrained, fold 2026, 0 OAA, every park averaged): the first distance at which a runner on third scores half the time, at that spot\'s average arm. The spec expected about 257 ft at league average.\n\n| Sector | Arm (mph) | 24.0 ft/s | 27.0 ft/s | 30.0 ft/s | P(scores) at 260 ft, 27.0 ft/s |\n|---|---|---|---|---|---|')
        for sec in ('LF', 'CF', 'RF'):
            rs = [r for r in e1b['rows'] if r['sector'] == sec]
            L.append(f"| {sec} | {rs[0]['arm']:.1f} | " + ' | '.join(f"{r['break_even_ft']} ft" if r['break_even_ft'] else 'never' for r in rs) + f" | {rs[1]['p_at_260']:.1%} |")
        L.append('\nObserved (all seasons, all arms and runners): runner scored on caught outfield flies by distance: ' + '; '.join(f"{k} ft {v[0]:.0%} (n {v[1]})" for k, v in e1b['observed'].items()))
    if e2:
        L.append('\n## Experiment 2: direct regression vs full state-transition classifier (`multi:softprob`)\n\nBrier score is for P(runs >= 1 from this point to the end of the inning); the baseline is the league rate for the pre-play state.\n')
        L.append('| Season | Regressor RMSE | Classifier RMSE | Regressor decile gap | Classifier decile gap | Brier: state baseline | Brier: classifier |\n|---|---|---|---|---|---|---|')
        for t, r in e2['folds'].items(): L.append(f"| {t} | {r['regressor']['rmse']:.4f} | {r['classifier']['rmse']:.4f} | {r['regressor']['decile_gap']:.4f} | {r['classifier']['decile_gap']:.4f} | {r['brier_baseline_prestate']:.4f} | {r['classifier']['brier_runs_ge1']:.4f} |")
        r = list(e2['folds'].values())[-1]['classifier']['probe_a']
        L.append('\nClassifier Probe A (last fold): ' + '; '.join(f"{st}: {v['values']} {'PASS' if v['strictly_increasing'] else 'FAIL'}" for st, v in r.items()))
    if e3:
        L.append('\n## Experiment 3: four-stage confounder ablation and the arm-lock variant\n\nOut-of-sample RMSE (and gain over the naive state lookup). Stage d adds the park and is scored with the exact 30-park average.\n')
        L.append('| Season | Naive | (a) physics only | (b) + runner speed | (c) + arms, OAA, alignment | (d) + park |\n|---|---|---|---|---|---|')
        for t, r in e3['folds'].items(): L.append(f"| {t} | {r['naive_rmse']:.4f} | " + ' | '.join(f"{r[s]['rmse']:.4f} ({r[s]['gain_vs_naive']:+.4f})" for s in STAGES) + ' |')
        L.append('\nYear-over-year r of each batter\'s neutralised edge over the same-state average (each season scored by the model trained on the three seasons before it; batters with 40+ runners-on balls in play in both):\n\n| Stage | ' + ' | '.join(e3['yoy']['a_physics']) + ' |\n|---|---|---|')
        names = {'a_physics': '(a) physics only', 'b_speed': '(b) speed locked', 'c_arm_oaa': '(c) speed, arms, OAA locked', 'd_park': '(d) all four, positional arm lock', 'd_flat': '(d) all four, flat arm lock'}
        for st, v in e3['yoy'].items(): L.append(f"| {names[st]} | " + ' | '.join(f'{x[0]:.3f} (n {x[1]})' for x in v.values()) + ' |')
        a = e3['arm_lock']
        L.append('\nIs aiming a tag-up fly at the weaker (left-field) arm a repeatable hitter skill? Year-over-year r on caught outfield flies with a runner on third and < 2 outs, batters with 6+ such flies in both seasons:\n\n| Measure | ' + ' | '.join(a['to_lf']) + ' |\n|---|---|---|---|---|---|')
        L.append('| Share hit to left field | ' + ' | '.join(f'{x[0]:.3f} (n {x[1]})' for x in a['to_lf'].values()) + ' |')
        L.append('| Pull/oppo angle | ' + ' | '.join(f'{x[0]:.3f} (n {x[1]})' for x in a['pull_oppo_angle'].values()) + ' |')
        L.append('\nRunner scored, by sector (all seasons): ' + '; '.join(f"{k} {v['rate']:.1%} of {v['n']} (mean {v['mean_dist']:.0f} ft)" for k, v in a['score_rate_by_sector'].items()))
    if e4:
        L.append(f"\n## Experiment 4: exact 30-park average vs a 6-park approximation\n\nSeason {e4['season']}, {e4['n_rows']:,} balls in play with runners on, everything else locked to average.\n")
        L.append('| Method | Parks | Seconds | Mean abs error vs 30 | Max abs error (one play) | Max error in one batter\'s season total (runs) |\n|---|---|---|---|---|---|')
        L.append(f"| Exact 30-park | all {len(M.PARKS) or 30} | {e4['full_30']['secs']:.1f} | 0 | 0 | 0 |")
        n6 = e4['named_6']; s6 = e4['stratified_6']
        L.append(f"| Named 6 (equal weight) | {', '.join(n6['parks'])} | {n6['secs']:.1f} | {n6['mae']:.4f} | {n6['max_abs']:.4f} | {n6['season_total_max_abs_batter_runs']:.3f} |")
        L.append(f"| Stratified 6 (k-means on park effects, weighted) | {', '.join(f'{p} x{int(w)}' for p, w in s6['parks'])} | {s6['secs']:.1f} | {s6['mae']:.4f} | {s6['max_abs']:.4f} | {s6['season_total_max_abs_batter_runs']:.3f} |")
    if e5:
        L.append('\n## Experiment 5: spline knots and ridge strength for the opposite-field shift\n\nReused from v1 (`cache/exp4.json`): the shift model and its inputs did not change in v2, so a re-run would give identical numbers.\n\n| Knots | Alpha | Mean r (YoY) | Spread (deg, SD) |\n|---|---|---|---|')
        for g in e5['grid']: L.append(f"| {g['knots']} | {g['alpha']} | {g['mean_r_yoy']:.3f} | {g['mean_coef_sd_deg']:.2f} |")
        L.append(f"\nWinner: {e5['best']['knots']} knots, alpha {e5['best']['alpha']} (r = {e5['best']['mean_r_yoy']:.3f}); alpha 200 is the edge of the grid.")
    if e6:
        L.append(f"\n## Experiment 6: does it predict next season? (the sabermetric proof)\n\nTarget: each batter's OBSERVED runners-on pa_re24 per PA in season t+1, from season-t inputs only. Pairs 2022-23 to 2025-26, batters with 60+ runners-on PAs in both seasons ({e6['n_player_pairs']} batter-pairs); leave-one-pair-out, weighted by the smaller PA count.\n")
        L.append('| Predictor | OOS R-squared | OOS RMSE | OOS r |\n|---|---|---|---|')
        names = {'raw_pa_re24': 'Baseline 1: raw season-t pa_re24', 'xwoba_all': 'Baseline 2: season-t xwOBA', 'xre_shr_only': 'Shrunk 4-confounder xRE24_neutral', 'candidate_ridge': 'Candidate: xRE24_neutral + all seven pillars (ridge)', 'xwoba_plus_components': 'xwOBA + xRE24_neutral + pillars (does it add?)'}
        for k, v in e6['pairs'].items(): L.append(f"| {names[k]} | {v['oos_r2_weighted']:.4f} | {v['oos_rmse']:.4f} | {v['oos_r']:.3f} |")
        L.append('\nEach shrunk input on top of xwOBA alone (gain in OOS R-squared over xwOBA):\n\n| Input | OOS R-squared with xwOBA | Gain |\n|---|---|---|')
        for k, v in e6['incremental'].items(): L.append(f"| {k} | {v['oos_r2_with_xwoba']:.4f} | {v['gain_over_xwoba']:+.4f} |")
        L.append('\nRidge meta-regression weights (standardised, fit on all pairs):\n\n| Input | Weight |\n|---|---|')
        for k, v in e6['final_weights_standardised'].items(): L.append(f'| {k} | {v:+.5f} |')
        keys = ['sva', 'delta_spray_sit', 'ld_rob', 'two_k_sva', 'bunt_exec', 'xsacfly', 'gidp_avoid', 'delta_sl_2k']
        L.append('\nSplit-half r and stabilisation constant M (sample at which a measure is half signal) by season:\n\n| Season | ' + ' | '.join(keys) + ' |\n|' + '---|' * (len(keys) + 1))
        for t, h in e6['halves'].items(): L.append(f'| {t} | ' + ' | '.join((f"{h[k]['M']:.0f} (r {h[k]['r_half']:.2f})" if k in h and np.isfinite(h[k]['M']) else 'n/a') for k in keys) + ' |')
    L.append('''
## Conclusions (written 2026-11-20 from the numbers above; re-read them if any experiment is re-run)

1. **Constraints win.** The monotone model beats the unconstrained one on RMSE in all three folds and passes Probe A everywhere. Unconstrained Model A FAILS Probe B (a stronger arm raised the run value).
2. **Arm deterrence is real, but only the tag-up model sees it.** Model B: 44% / 21% / 5% scoring at 260 ft against 80 / 89.2 / 98 mph arms, a 0.29-run swing at 260 ft, peaking at about 0.43 runs at 270-280 ft and under 0.05 from 310 ft. That matches the spec's shape (0.30-0.40 target), shifted about 10-20 ft deeper. Model A (all balls in play) gives about 0.02 runs at every distance: the effect is too rare to learn from the whole sample. So the ledger's arm line from Model A alone will understate arm bias; tag-up flies should be valued with Model B.
3. **Break-even is about 259-266 ft at league-average arms with an average runner** (LF 259, CF 266, RF 264), not 257; 257 ft is the centre-field break-even for a fast (30 ft/s) runner.
4. **The four confounders do not lower RMSE on all balls in play** (physics only 0.4850 vs all four 0.4875 in 2026; adding arms/OAA slightly hurts before the park is added). They do slightly raise year-over-year stability of the neutralised batter value (0.383 to 0.399 in 2025-26). Positional vs flat arm lock makes no difference (0.399 vs 0.400), and aiming tag-up flies to left field is not a stable hitter habit (YoY r 0.08-0.47 on 25-38 batters).
5. **Six parks are enough for the nightly job**: the stratified 6 is 4x faster with a mean error of 0.0014 runs per play and at most 0.32 runs in one batter's season total. The named 6 (Coors, etc.) is worse (0.68 runs).
6. **The composite still does not beat xwOBA.** OOS R-squared: xwOBA 0.155; xRE24_neutral 0.092; xRE24_neutral + all seven pillars 0.110; xwOBA + everything 0.157 (+0.003). **The one pillar that adds real information is GIDP avoidance with a runner on first: +0.012 over xwOBA alone**, split-half r 0.13-0.29, M about 60-170 balls in play. SVA, spray shift, line-drive rate, two-strike SVA, bunt execution and xSacFly add nothing (or subtract) once xwOBA is known.

**For the page:** the defensible new products are the tag-up danger-zone chart (Model B), the itemised environment ledger (with tag-up flies valued by Model B), and a GIDP-avoidance leaderboard. A single xSit+ v2 score still is not supported as a skill measure.
''')
    open(os.path.join(HERE, 'MODEL_BENCHMARK_v2.md'), 'w').write('\n'.join(L) + '\n')
    print('wrote pipeline/MODEL_BENCHMARK_v2.md')


if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('--run', default=''); ap.add_argument('--report', action='store_true'); a = ap.parse_args()
    env = None
    if a.run:
        data = load(); env = data[3]
        for k in a.run.split(','):
            t0 = time.time(); {'1': exp1, '1b': break_even, '2': exp2, '3': exp3, '4': exp4, '6': exp6}[k.strip()](*data); print('experiment', k, 'done in %.0fs' % (time.time() - t0), flush=True)
    if a.report or a.run:
        if not M.PARKS: M.set_parks(F.build_all_v2(SEASONS)[0].home_team.unique())
        report(env)
