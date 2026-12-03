"""
pipeline/experiments.py: Phase 2 of Situational Craft (xSit+). Five experiments with STRICT TEMPORAL validation: a model that is scored on season t has only ever seen seasons t-3 .. t-1 (Experiments 1-3, 5) or, for the year-over-year tests, a single season at a time (Experiment 4).
Nothing is split at random within a season or a game. Results are cached to pipeline/cache/exp*.json and assembled into pipeline/MODEL_BENCHMARK.md.

  bash pipeline/run.sh pipeline/experiments.py --run 1,2,3,4,5      # run some or all (each takes minutes; results are cached)
  bash pipeline/run.sh pipeline/experiments.py --report              # rebuild MODEL_BENCHMARK.md from the cached results
"""
from __future__ import annotations
import argparse, json, os, sys, time, warnings
import numpy as np
import pandas as pd

sys.path.insert(0, os.path.dirname(__file__))
import features as F
import models as M

warnings.filterwarnings('ignore')
HERE = os.path.dirname(__file__)
CACHE = os.path.join(HERE, 'cache')
FOLDS = [2024, 2025, 2026]            # validation seasons for Experiments 1-3; each trains on the three seasons before it
SEASONS = list(range(2021, 2027))


def load():
    pa, re24, p1 = F.build_all(SEASONS)
    sw = pd.read_parquet(os.path.join(CACHE, 'swings_%d_%d.parquet' % (min(SEASONS), max(SEASONS))))
    M.set_parks(pa.home_team.unique())
    return pa, re24, p1, sw


def save(name: str, obj) -> None:
    json.dump(obj, open(os.path.join(CACHE, name), 'w'), indent=1, default=float)


def rmse(a, b) -> float:
    return float(np.sqrt(np.mean((np.asarray(a) - np.asarray(b)) ** 2)))


def fold_data(pa: pd.DataFrame, t: int):
    tr = M.bip_rob(pa[pa.game_year.between(t - 3, t - 1)]); va = M.bip_rob(pa[pa.game_year == t])
    return tr, va


def probe_rows(pa: pd.DataFrame, pre: str, speeds: list[float], ev: float = 94, la: float = 9, spray: float = 26, stand: str = 'R') -> pd.DataFrame:
    """one batted ball (default: 94 mph, 9 degrees, +26 toward right field, right-handed) with one runner-speed setting per row; arms 85, Standard alignments"""
    r1, r2, r3, o = M.split_state(pre)
    rows = []
    for s in speeds:
        rows.append({'pre_state': pre, 'outs_when_up': o, 'on_1b': 1.0 if r1 else np.nan, 'on_2b': 1.0 if r2 else np.nan, 'on_3b': 1.0 if r3 else np.nan, 'stand': stand, 'launch_speed': ev, 'launch_angle': la, 'raw_spray': spray,
                     'hit_distance_sc': 190.0, 'is_bunt': False, 'on_1b_speed': s if r1 else np.nan, 'on_2b_speed': s if r2 else np.nan, 'on_3b_speed': s if r3 else np.nan, 'lf_arm': 85.0, 'cf_arm': 85.0, 'rf_arm': 85.0,
                     'if_fielding_alignment': 'Standard', 'of_fielding_alignment': 'Standard', 'home_team': M.PARKS[0]})
    return pd.DataFrame(rows)


def avg_over_parks(model: M.ModelA, rows: pd.DataFrame, re: dict, p1: dict) -> np.ndarray:
    x = M.design(rows)
    return np.mean([model._raw(M.neutralise(x, k, keep_speed=True), rows.pre_state, re, p1)[0] for k in range(len(M.PARKS))], axis=0)


def monotone_probe(model: M.ModelA, pa, re, p1) -> dict:
    out = {}
    for pre in ['100_0', '010_0', '110_0']:
        v = avg_over_parks(model, probe_rows(pa, pre, [24.0, 27.0, 30.0]), re, p1)
        out[pre] = {'values': [round(float(z), 4) for z in v], 'strictly_increasing': bool(v[0] < v[1] < v[2])}
    return out


# ------------------------------------------------------------------ Experiment 1
def exp1(pa, re24, p1, sw):
    res = {'folds': {}}
    for t in FOLDS:
        tr, va = fold_data(pa, t); row = {'n_train': len(tr), 'n_val': len(va)}
        for name, con in (('unconstrained', False), ('constrained', True)):
            t0 = time.time(); m = M.ModelA('reg', con).fit(tr)
            row[name] = {'rmse': rmse(m.predict(va, re24[t], p1[t])[0], va.pa_re24), 'probe': monotone_probe(m, pa, re24[t], p1[t]), 'secs': round(time.time() - t0, 1)}
        row['naive_rmse'] = rmse(va.pre_state.map(tr.groupby('pre_state').pa_re24.mean()).fillna(0), va.pa_re24)
        res['folds'][t] = row; print('exp1', t, row['constrained']['rmse'], row['unconstrained']['rmse'], flush=True)
    save('exp1.json', res)


# ------------------------------------------------------------------ Experiment 2
def decile_gap(pred, actual) -> tuple[float, list]:
    d = pd.DataFrame({'p': pred, 'a': np.asarray(actual)}); d['q'] = pd.qcut(d.p.rank(method='first'), 10, labels=False)
    g = d.groupby('q').agg(p=('p', 'mean'), a=('a', 'mean'))
    return float((g.p - g.a).abs().mean()), [[round(float(x), 3), round(float(y), 3)] for x, y in zip(g.p, g.a)]


def exp2(pa, re24, p1, sw):
    res = {'folds': {}}
    for t in FOLDS:
        tr, va = fold_data(pa, t); row = {}
        y1 = (va.runs_to_end_term >= 1).astype(float).values
        base_p = va.pre_state.map(p1[t]).values
        row['brier_baseline_prestate'] = float(np.mean((base_p - y1) ** 2))
        for name, kind in (('regressor', 'reg'), ('classifier', 'cls')):
            t0 = time.time(); m = M.ModelA(kind, True, n_estimators=300 if kind == 'reg' else 220, depth=6 if kind == 'reg' else 5).fit(tr)
            x, pr = m.predict(va, re24[t], p1[t]); gap, dec = decile_gap(x, va.pa_re24)
            row[name] = {'rmse': rmse(x, va.pa_re24), 'calibration_mean_abs_decile_gap': gap, 'deciles': dec, 'brier_runs_ge1': (float(np.mean((pr - y1) ** 2)) if pr is not None else None), 'secs': round(time.time() - t0, 1)}
            if kind == 'cls': row[name]['probe'] = monotone_probe(m, pa, re24[t], p1[t])
        res['folds'][t] = row; print('exp2', t, {k: (v['rmse'] if isinstance(v, dict) else v) for k, v in row.items()}, flush=True)
    save('exp2.json', res)


# ------------------------------------------------------------------ Experiment 3
def exp3(pa, re24, p1, sw):
    sets = {'a_physics_only': M.BATTER_FEATS, 'b_physics_plus_speed': M.BATTER_FEATS + M.SPEED_FEATS, 'c_full': M.ALL_FEATS}
    res = {'folds': {}}
    for t in FOLDS:
        tr, va = fold_data(pa, t); row = {'naive_prestate_rmse': rmse(va.pre_state.map(tr.groupby('pre_state').pa_re24.mean()).fillna(0), va.pa_re24)}
        for name, f in sets.items():
            m = M.ModelA('reg', True, feats=f).fit(tr); pred = m.predict(va, re24[t], p1[t])[0]
            # split-half stability of the batter's average "better than the same-state average" (odd versus even plate appearances), batters with 40+ balls in play with runners on
            resid = pd.Series(pred - va.pre_state.map(tr.groupby('pre_state').pa_re24.mean()).fillna(0).values, index=va.index)
            odd = resid[va.pa_index % 2 == 1].groupby(va.batter).agg(['mean', 'size']); even = resid[va.pa_index % 2 == 0].groupby(va.batter).agg(['mean', 'size'])
            j = odd.join(even, lsuffix='_o', rsuffix='_e', how='inner'); j = j[(j.size_o + j.size_e) >= 40]
            row[name] = {'rmse': rmse(pred, va.pa_re24), 'gain_vs_naive': row['naive_prestate_rmse'] - rmse(pred, va.pa_re24), 'split_half_r': float(np.corrcoef(j.mean_o, j.mean_e)[0, 1]), 'n_batters': int(len(j))}
        res['folds'][t] = row; print('exp3', t, {k: round(v['rmse'], 4) for k, v in row.items() if isinstance(v, dict)}, flush=True)
    save('exp3.json', res)


# ------------------------------------------------------------------ Experiment 4
def exp4(pa, re24, p1, sw):
    bip = pa[pa.is_bip]
    cnt = {s: bip[(bip.game_year == s) & bip.is_adv_state].groupby('batter').size() for s in SEASONS}
    res = {'grid': []}
    for knots in (4, 6, 8):
        for alpha in (10, 30, 50, 100, 200):
            co = {s: pd.Series(M.fit_spray(bip[bip.game_year == s], alpha, knots)) for s in SEASONS}
            rs, ns = [], []
            for s in SEASONS[:-1]:
                a, b = co[s], co[s + 1]; keep = [k for k in a.index.intersection(b.index) if cnt[s].get(int(k), 0) >= 25 and cnt[s + 1].get(int(k), 0) >= 25]
                if len(keep) > 20: rs.append(float(np.corrcoef(a[keep], b[keep])[0, 1])); ns.append(len(keep))
            sd = float(np.mean([co[s].std() for s in SEASONS]))
            res['grid'].append({'knots': knots, 'alpha': alpha, 'mean_r_yoy': float(np.mean(rs)), 'r_by_pair': rs, 'n_by_pair': ns, 'mean_coef_sd_deg': sd})
            print('exp4', knots, alpha, round(float(np.mean(rs)), 3), round(sd, 2), flush=True)
    best = max(res['grid'], key=lambda g: g['mean_r_yoy']); res['best'] = best
    save('exp4.json', res)


# ------------------------------------------------------------------ components for one season (used by Experiment 5 and the final run)
def season_components(pa, sw, scored: pd.DataFrame, season: int, alpha: float, knots: int, min_adv: int = 1) -> pd.DataFrame:
    """one row per batter for `season`: raw and shrunk measures. `scored` holds the season's runners-on PAs with xre24_neutral."""
    s = scored[scored.game_year == season]
    t = M.sva_table(s); t = t[t.game_year == season].set_index('batter')
    beta = t.attrs['sva_beta']
    comp = pd.DataFrame(index=t.index)
    comp['pa_rob'] = t.pa_rob; comp['xre24_per_pa'] = t.x_per_pa; comp['sva_per_pa'] = t.sva_per_pa; comp['raw_per_pa'] = t.raw_re24_rob / t.pa_rob; comp['xwoba_rob'] = t.xwoba
    # two strikes
    two = s[s.reached_two_strikes]; tt = M.sva_table(two); tt = tt[tt.game_year == season].set_index('batter')
    comp['two_k_n'] = tt.pa_rob; comp['two_k_xrv'] = tt.x_per_pa; comp['two_k_sva'] = tt.sva_per_pa
    # bunts
    b = s[s.bunt_exec.notna()].groupby('batter').bunt_exec.agg(['mean', 'size']); comp['bunt_n'] = b['size']; comp['bunt_exec'] = b['mean']
    # opposite-field shift in advancing states, and swing shortening with two strikes
    bip = pa[(pa.game_year == season) & pa.is_bip]
    cs = pd.Series(M.fit_spray(bip, alpha, knots)); cs.index = cs.index.astype(int)
    comp['spray_n'] = bip[bip.is_adv_state].groupby('batter').size(); comp['delta_spray_sit'] = cs
    swr = sw[sw.game_year == season]
    if len(swr):
        cw = pd.Series(M.fit_swing(swr, 50, 6)); cw.index = cw.index.astype(int); comp['delta_sl_2k'] = cw
        comp['sl_n'] = swr[swr.two_strike].groupby('batter').size()
    else:
        comp['delta_sl_2k'] = np.nan; comp['sl_n'] = np.nan
    comp.attrs['sva_beta'] = beta
    return comp


def halves_r(pa, sw, scored, season: int, alpha: float, knots: int) -> dict:
    """odd/even split-half correlation and the stabilisation constant M for each measure in one season"""
    out = {}
    s = scored[scored.game_year == season]
    odd, even = s[s.pa_index % 2 == 1], s[s.pa_index % 2 == 0]
    beta = M.sva_table(s).attrs['sva_beta']
    def sva_half(d):
        g = d.groupby('batter').agg(n=('pa_re24', 'size'), x=('xre24_neutral', 'mean'), xw=('xwoba_pa', 'mean'), re=('re_pre', 'mean')); g['v'] = g.x - (beta[0] + beta[1] * g.xw + beta[2] * g.re); return g
    for name, fn, nmin in (('sva', sva_half, 20),):
        a, b = fn(odd), fn(even); j = a.join(b, lsuffix='_o', rsuffix='_e', how='inner'); j = j[(j.n_o >= nmin) & (j.n_e >= nmin)]
        r, m = M.split_half_m(j.v_o, j.v_e, float((j.n_o + j.n_e).mean() / 2)); out[name] = {'r_half': r, 'M': m, 'n_half': float((j.n_o + j.n_e).mean() / 2), 'n_batters': int(len(j))}
    two_o, two_e = odd[odd.reached_two_strikes], even[even.reached_two_strikes]
    a, b = sva_half(two_o), sva_half(two_e); j = a.join(b, lsuffix='_o', rsuffix='_e', how='inner'); j = j[(j.n_o >= 10) & (j.n_e >= 10)]
    r, m = M.split_half_m(j.v_o, j.v_e, float((j.n_o + j.n_e).mean() / 2)); out['two_k_sva'] = {'r_half': r, 'M': m, 'n_half': float((j.n_o + j.n_e).mean() / 2), 'n_batters': int(len(j))}
    bo = odd[odd.bunt_exec.notna()].groupby('batter').bunt_exec.agg(['mean', 'size']); be = even[even.bunt_exec.notna()].groupby('batter').bunt_exec.agg(['mean', 'size'])
    j = bo.join(be, lsuffix='_o', rsuffix='_e', how='inner'); j = j[(j.size_o >= 2) & (j.size_e >= 2)]
    r, m = M.split_half_m(j.mean_o, j.mean_e, float((j.size_o + j.size_e).mean() / 2)) if len(j) > 8 else (float('nan'), float('inf')); out['bunt_exec'] = {'r_half': r, 'M': m, 'n_half': float((j.size_o + j.size_e).mean() / 2) if len(j) else 0, 'n_batters': int(len(j))}
    bip = pa[(pa.game_year == season) & pa.is_bip]
    co = pd.Series(M.fit_spray(bip[bip.pa_index % 2 == 1], alpha, knots)); ce = pd.Series(M.fit_spray(bip[bip.pa_index % 2 == 0], alpha, knots))
    no = bip[(bip.pa_index % 2 == 1) & bip.is_adv_state].groupby('batter').size(); ne = bip[(bip.pa_index % 2 == 0) & bip.is_adv_state].groupby('batter').size()
    keep = [k for k in co.index.intersection(ce.index) if no.get(int(k), 0) >= 12 and ne.get(int(k), 0) >= 12]
    r, m = M.split_half_m(co[keep], ce[keep], float(np.mean([no.get(int(k), 0) + ne.get(int(k), 0) for k in keep]) / 2)) if len(keep) > 10 else (float('nan'), float('inf'))
    out['delta_spray_sit'] = {'r_half': r, 'M': m, 'n_half': float(np.mean([no.get(int(k), 0) + ne.get(int(k), 0) for k in keep]) / 2) if keep else 0, 'n_batters': len(keep)}
    swr = sw[sw.game_year == season]
    if len(swr):
        a = pd.Series(M.fit_swing(swr[swr.at_bat_number % 2 == 1], 50, 6)); b = pd.Series(M.fit_swing(swr[swr.at_bat_number % 2 == 0], 50, 6))
        n1 = swr[(swr.at_bat_number % 2 == 1) & swr.two_strike].groupby('batter').size(); n2 = swr[(swr.at_bat_number % 2 == 0) & swr.two_strike].groupby('batter').size()
        keep = [k for k in a.index.intersection(b.index) if n1.get(int(k), 0) >= 25 and n2.get(int(k), 0) >= 25]
        r, m = M.split_half_m(a[keep], b[keep], float(np.mean([n1.get(int(k), 0) + n2.get(int(k), 0) for k in keep]) / 2)) if len(keep) > 10 else (float('nan'), float('inf'))
        out['delta_sl_2k'] = {'r_half': r, 'M': m, 'n_half': float(np.mean([n1.get(int(k), 0) + n2.get(int(k), 0) for k in keep]) / 2) if keep else 0, 'n_batters': len(keep)}
    return out


# ------------------------------------------------------------------ Experiment 5
COMPONENTS = ['sva_per_pa', 'delta_spray_sit', 'two_k_sva', 'bunt_exec', 'delta_sl_2k']
NCOL = {'sva_per_pa': 'pa_rob', 'delta_spray_sit': 'spray_n', 'two_k_sva': 'two_k_n', 'bunt_exec': 'bunt_n', 'delta_sl_2k': 'sl_n'}
MKEY = {'sva_per_pa': 'sva', 'delta_spray_sit': 'delta_spray_sit', 'two_k_sva': 'two_k_sva', 'bunt_exec': 'bunt_exec', 'delta_sl_2k': 'delta_sl_2k'}


def shrunk_components(comp: pd.DataFrame, halves: dict) -> pd.DataFrame:
    z = pd.DataFrame(index=comp.index)
    for c in COMPONENTS:
        n = comp[NCOL[c]].fillna(0); obs = comp[c]; mean = float(obs.mean()) if obs.notna().any() else 0.0
        m = halves.get(MKEY[c], {}).get('M', float('inf'))
        z[c + '_shr'] = M.shrink(obs, n, mean, m) if np.isfinite(m) else pd.Series(mean, index=comp.index)
    return z


def wcorr_r2(y, p, w) -> float:
    w = np.asarray(w, float); y = np.asarray(y, float); p = np.asarray(p, float)
    return float(1 - np.sum(w * (y - p) ** 2) / np.sum(w * (y - np.average(y, weights=w)) ** 2))


def exp5(pa, re24, p1, sw):
    best = json.load(open(os.path.join(CACHE, 'exp4.json')))['best']; alpha, knots = best['alpha'], best['knots']
    pairs, rows = [2022, 2023, 2024, 2025], []
    for t in pairs:
        tr = M.bip_rob(pa[pa.game_year < t].pipe(lambda d: d[d.game_year >= t - 3])); m = M.ModelA('reg', True).fit(tr)
        sc = M.score_neutral(pa[pa.game_year == t], m, re24, p1)
        comp = season_components(pa, sw, sc, t, alpha, knots); hv = halves_r(pa, sw, sc, t, alpha, knots)
        shr = shrunk_components(comp, hv)
        allp = pa[pa.game_year == t].groupby('batter').xwoba_pa.mean().rename('xwoba_all')
        nxt = pa[(pa.game_year == t + 1) & pa.is_rob].groupby('batter').pa_re24.agg(['mean', 'size']).rename(columns={'mean': 'y', 'size': 'n_next'})
        d = comp.join(shr).join(allp).join(nxt, how='inner'); d = d[(d.pa_rob >= 60) & (d.n_next >= 60)]
        d['pair'] = t; d['w'] = np.minimum(d.pa_rob, d.n_next); d['xre_shr'] = M.shrink(d.xre24_per_pa, d.pa_rob, float(d.xre24_per_pa.mean()), halves_r_xre(sc, t)); rows.append(d.reset_index())
        print('exp5 pair', t, len(d), 'M', {k: (round(v['M'], 1) if np.isfinite(v['M']) else 'inf') for k, v in hv.items()}, flush=True)
        rows[-1].attrs['halves'] = hv
    D = pd.concat(rows, ignore_index=True)
    feats_c = ['xre_shr'] + [c + '_shr' for c in COMPONENTS]
    res = {'pairs': {}, 'halves': {str(t): r.attrs['halves'] for t, r in zip(pairs, rows)}}
    from sklearn.linear_model import Ridge, LinearRegression
    oos = {k: np.zeros(len(D)) for k in ['raw_pa_re24', 'xwoba_all', 'xre_shr_only', 'candidate_ridge', 'xwoba_plus_components']}
    weights = {}
    for t in pairs:
        trm, tem = D.pair != t, D.pair == t
        def fitpred(cols, model):
            Xtr, Xte = D.loc[trm, cols].fillna(0).values, D.loc[tem, cols].fillna(0).values
            mu, sd = Xtr.mean(0), Xtr.std(0) + 1e-9
            model.fit((Xtr - mu) / sd, D.loc[trm, 'y'].values, sample_weight=D.loc[trm, 'w'].values); return model.predict((Xte - mu) / sd), model, sd
        oos['raw_pa_re24'][tem.values] = fitpred(['raw_per_pa'], LinearRegression())[0]
        oos['xwoba_all'][tem.values] = fitpred(['xwoba_all'], LinearRegression())[0]
        oos['xre_shr_only'][tem.values] = fitpred(['xre_shr'], LinearRegression())[0]
        p, mdl, sd = fitpred(feats_c, Ridge(alpha=10.0)); oos['candidate_ridge'][tem.values] = p
        oos['xwoba_plus_components'][tem.values] = fitpred(['xwoba_all'] + feats_c, Ridge(alpha=10.0))[0]
    for k, v in oos.items():
        res['pairs'][k] = {'oos_r2_weighted': wcorr_r2(D.y, v, D.w), 'oos_rmse': rmse(D.y, v), 'oos_r': float(np.corrcoef(D.y, v)[0, 1])}
        res['pairs'][k]['by_pair'] = {str(t): wcorr_r2(D.y[D.pair == t], v[(D.pair == t).values], D.w[D.pair == t]) for t in pairs}
    Xall = D[feats_c].fillna(0).values; mu, sd = Xall.mean(0), Xall.std(0) + 1e-9
    final = Ridge(alpha=10.0).fit((Xall - mu) / sd, D.y.values, sample_weight=D.w.values)
    res['final_weights_standardised'] = dict(zip(feats_c, [float(x) for x in final.coef_])); res['final_scaler'] = {'mean': dict(zip(feats_c, mu.tolist())), 'sd': dict(zip(feats_c, sd.tolist()))}; res['n_player_pairs'] = int(len(D))
    res['corr_matrix'] = D[feats_c + ['y']].corr().round(3).to_dict()
    res['alpha_knots'] = {'alpha': alpha, 'knots': knots}
    save('exp5.json', res); D.to_parquet(os.path.join(CACHE, 'exp5_pairs.parquet'), index=False)


def halves_r_xre(scored: pd.DataFrame, season: int) -> float:
    s = scored[scored.game_year == season]
    a = s[s.pa_index % 2 == 1].groupby('batter').xre24_neutral.agg(['mean', 'size']); b = s[s.pa_index % 2 == 0].groupby('batter').xre24_neutral.agg(['mean', 'size'])
    j = a.join(b, lsuffix='_o', rsuffix='_e', how='inner'); j = j[(j.size_o >= 15) & (j.size_e >= 15)]
    return M.split_half_m(j.mean_o, j.mean_e, float((j.size_o + j.size_e).mean() / 2))[1]


# ------------------------------------------------------------------ report
def report():
    L = []
    def get(n):
        p = os.path.join(CACHE, n); return json.load(open(p)) if os.path.exists(p) else None
    e1, e2, e3, e4, e5 = get('exp1.json'), get('exp2.json'), get('exp3.json'), get('exp4.json'), get('exp5.json')
    L.append('# Situational Craft (xSit+): model benchmark\n\nStrict temporal validation: a model scored on season t has only seen seasons t-3 to t-1 (Experiments 1-3, 5). Experiment 4 compares one season with the next. Statcast regular seasons 2021-2026; runners-on balls in play unless stated.\n')
    if e1:
        L.append('## Experiment 1: physics monotonicity constraints\n\nOut-of-sample RMSE of pa_re24 on balls in play with runners on (lower is better). Probe: 94 mph, 9 degree, +26 degrees toward right field, right-handed batter, league-average arms, Standard alignments, averaged over all ballparks; runner speed 24.0 / 27.0 / 30.0 ft/s.\n')
        L.append('| Season | Naive state lookup | Unconstrained | Constrained |\n|---|---|---|---|')
        for t, r in e1['folds'].items(): L.append(f"| {t} | {r['naive_rmse']:.4f} | {r['unconstrained']['rmse']:.4f} | {r['constrained']['rmse']:.4f} |")
        r = list(e1['folds'].values())[-1]
        L.append('\nProbe on the last fold (run value at 24 / 27 / 30 ft/s; strictly increasing = pass):\n\n| State | Unconstrained | Constrained |\n|---|---|---|')
        for st in r['constrained']['probe']:
            u, c = r['unconstrained']['probe'][st], r['constrained']['probe'][st]
            L.append(f"| R at {st} | {u['values']} {'PASS' if u['strictly_increasing'] else 'FAIL'} | {c['values']} {'PASS' if c['strictly_increasing'] else 'FAIL'} |")
    if e2:
        L.append('\n## Experiment 2: direct regression vs full state-transition classifier\n\nThe classifier predicts the state after the play (25 classes; the runs follow from the states), then derives xRE24 and P(runs >= 1 from this point to the end of the inning). Brier score is for P(runs >= 1); the baseline is the league rate for the pre-play state. The regressor cannot produce a probability.\n')
        L.append('| Season | Regressor RMSE | Classifier RMSE | Regressor decile gap | Classifier decile gap | Brier: state baseline | Brier: classifier |\n|---|---|---|---|---|---|---|')
        for t, r in e2['folds'].items(): L.append(f"| {t} | {r['regressor']['rmse']:.4f} | {r['classifier']['rmse']:.4f} | {r['regressor']['calibration_mean_abs_decile_gap']:.4f} | {r['classifier']['calibration_mean_abs_decile_gap']:.4f} | {r['brier_baseline_prestate']:.4f} | {r['classifier']['brier_runs_ge1']:.4f} |")
    if e2:
        r = list(e2['folds'].values())[-1]['classifier']['probe']
        L.append('\nClassifier probe (same ball, run value at 24 / 27 / 30 ft/s, last fold): ' + '; '.join(f"R at {st}: {v['values']} {'PASS' if v['strictly_increasing'] else 'FAIL'}" for st, v in r.items()) + '\n')
    if e3:
        L.append('\n## Experiment 3: feature ablation\n\nRMSE gain over the naive pre-state lookup, and split-half stability (odd vs even plate appearances) of each batter\'s average edge over the same-state average (batters with 40+ balls in play with runners on).\n')
        L.append('| Season | Naive RMSE | (a) physics | (b) + runner speed | (c) + arms, alignment, park | stability a / b / c |\n|---|---|---|---|---|---|')
        for t, r in e3['folds'].items(): L.append(f"| {t} | {r['naive_prestate_rmse']:.4f} | {r['a_physics_only']['rmse']:.4f} (gain {r['a_physics_only']['gain_vs_naive']:.4f}) | {r['b_physics_plus_speed']['rmse']:.4f} (gain {r['b_physics_plus_speed']['gain_vs_naive']:.4f}) | {r['c_full']['rmse']:.4f} (gain {r['c_full']['gain_vs_naive']:.4f}) | {r['a_physics_only']['split_half_r']:.2f} / {r['b_physics_plus_speed']['split_half_r']:.2f} / {r['c_full']['split_half_r']:.2f} |")
    if e4:
        L.append('\n## Experiment 4: opposite-field shift, ridge strength and spline knots\n\nMean year-over-year correlation of the per-batter shift (batters with 25+ advancing-state balls in play in both seasons), seasons 2021-2026.\n')
        L.append('| Knots | Alpha | Mean r (YoY) | Spread of the shifts (degrees, SD) |\n|---|---|---|---|')
        for g in e4['grid']: L.append(f"| {g['knots']} | {g['alpha']} | {g['mean_r_yoy']:.3f} | {g['mean_coef_sd_deg']:.2f} |")
        b = e4['best']; L.append(f"\nWinner: {b['knots']} knots, alpha {b['alpha']} (r = {b['mean_r_yoy']:.3f}).")
    if e5:
        L.append('\n## Experiment 5: does it predict next season?\n\nTarget: each batter\'s OBSERVED runners-on run value per plate appearance (pa_re24) in season t+1. Predictors use only season t. Pairs 2022-23 to 2025-26, batters with 60+ runners-on PAs in both seasons; each score is out-of-sample (the pair being scored is held out of the fit); weighted by the smaller of the two PA counts.\n')
        L.append('| Predictor of next-season observed value | OOS R-squared | OOS RMSE | OOS r |\n|---|---|---|---|')
        names = {'raw_pa_re24': 'Raw season-t pa_re24', 'xwoba_all': 'Season-t xwOBA (all PAs)', 'xre_shr_only': 'Shrunk xRE24_neutral', 'candidate_ridge': 'Shrunk xRE24_neutral + xSit components (ridge)', 'xwoba_plus_components': 'Season-t xwOBA + xRE24_neutral + xSit components (does it add anything?)'}
        for k, v in e5['pairs'].items(): L.append(f"| {names[k]} | {v['oos_r2_weighted']:.4f} | {v['oos_rmse']:.4f} | {v['oos_r']:.3f} |")
        L.append('\nFinal standardised ridge weights (fit on all pairs; these set the xSit+ blend):\n\n| Component | Weight |\n|---|---|')
        for k, v in e5['final_weights_standardised'].items(): L.append(f'| {k} | {v:+.5f} |')
        L.append('\nStabilisation constants M (plate appearances at which a measure is half signal) by season:\n\n| Season | ' + ' | '.join(['sva', 'two_k_sva', 'bunt_exec', 'delta_spray_sit', 'delta_sl_2k']) + ' |\n|---|---|---|---|---|---|')
        for t, h in e5['halves'].items(): L.append(f'| {t} | ' + ' | '.join((f"{h[k]['M']:.0f} (r {h[k]['r_half']:.2f})" if k in h and np.isfinite(h[k]['M']) else 'n/a') for k in ['sva', 'two_k_sva', 'bunt_exec', 'delta_spray_sit', 'delta_sl_2k']) + ' |')
    L.append('''
## Conclusions (written 2026-11-19 from the numbers above; re-read them if any experiment is re-run)

**Winning configuration for the speed-neutral run value:** the constrained XGBoost regressor (monotone: faster runners never lower the value, stronger outfield arms never raise it), with all features. It beat the unconstrained model on RMSE in all three seasons and passes the 24 / 27 / 30 ft/s probe in every state. The classifier is kept for ONE job, P(runs >= 1): it cuts the Brier score from 0.202 (league rate for the starting state) to about 0.143. It is slightly worse than the regressor on RMSE (about 0.50 against 0.49) and fails the speed probe by a hair at runner on second (0.497, 0.494, 0.515).

**What the experiments say about the thesis:**
1. Runner speed matters on the right ball. The same single with a runner on first is worth +0.11 runs more with a 30 ft/s runner than a 24 ft/s one (0.34 to 0.45 unconstrained). But across ALL balls in play with runners on, adding speed, arms, alignments and park does not reduce out-of-sample RMSE (0.4901 physics only, 0.4910 with speed, 0.4903 with everything in 2024): the effect is real but small next to the noise of one play.
2. The opposite-field shift in advancing states is mostly noise year to year: the best setting (4 knots, alpha 200, the strongest shrinkage tested and the edge of the grid) gives a year-over-year r of only 0.13. Spline knots made no difference.
3. xSit+ as specified does NOT predict next season's observed runners-on run value better than plain xwOBA: out-of-sample R-squared 0.155 for xwOBA, 0.079 for shrunk xRE24_neutral, 0.092 with all components, and 0.145 when the components are added to xwOBA (no gain). Split-half correlations are low (SVA 0.10-0.20, two-strike SVA 0.01-0.15, opposite-field shift 0.08-0.18), so M is large (SVA 325-703 plate appearances, more than a hitter has with runners on in a season). Swing shortening with two strikes is the exception (split-half r about 0.8, M about 20-30 two-strike swings).
4. The weights from the ridge meta-regression put almost all the weight on xRE24_neutral and little on the situational pieces; the SVA weight is slightly negative. Treat them as the empirical answer, not as something to override.

**What this means for the page:** the defensible products are (a) the speed distortion removed from a play (the simulator), (b) team and player speed-bias ledgers, (c) P(runs >= 1), and (d) two-strike swing shortening. A single "xSit+" score that claims to find hitters with a repeatable situational skill is not supported by this data and should not be published as such without George deciding the framing.
''')
    open(os.path.join(HERE, 'MODEL_BENCHMARK.md'), 'w').write('\n'.join(L) + '\n')
    print('wrote pipeline/MODEL_BENCHMARK.md')


if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('--run', default=''); ap.add_argument('--report', action='store_true'); a = ap.parse_args()
    if a.run:
        data = load()
        for k in a.run.split(','):
            t0 = time.time(); {'1': exp1, '2': exp2, '3': exp3, '4': exp4, '5': exp5}[k.strip()](*data); print('experiment', k, 'done in %.0fs' % (time.time() - t0), flush=True)
    if a.report or a.run: report()
