"""
scripts/shape_lab_v2/train.py

Shape Lab v2, step 4: the run-value model. Trains on the TRAIN season only (2025) and scores every pitch of every season, so
every quality number on the TEST season (2026) is out-of-sample. Writes to cache/: models/*.txt, train_meta.json and
scored_{season}.parquet. Nothing goes to Supabase.

What the grade is
  Expected run value of a pitch (batter's view: negative = good for the pitcher), from five LightGBM models:
      P(swing)                     all pitches
      P(whiff | swing)             swings
      P(foul | contact)            fouls + balls in play
      P(called strike | take)      takes
      xwOBA on a ball in play      balls in play with a Statcast xwOBA
  combined with the count run values derived from the train season (data-sources.md §4):
      rv(count) = ps [pw W + (1 - pw)(pf F + (1 - pf) BIP(xw))] + (1 - ps)[pc C + (1 - pc) B]
  where W, F, C, B are the mean run values of a whiff, foul, called strike and ball in that count, and
  BIP(xw) = a_count + b xw is the in-play run value fitted on xwOBA (one slope, one intercept per count).
  Every pitch is evaluated in all 12 counts and weighted by how often the league sees each count, so the grade does not
  depend on the counts a pitcher happened to throw in (count-neutral).
  The models see shape, speed, release, spin, arsenal context, batter side and park / weather: NOT plate location, so the grade
  is a location-neutral "stuff" grade. That is why the approach angle goes in as its location-neutral residual (features.py).
Why LightGBM: gradient-boosted trees find the interactions that matter here (ride only helps above some speed, a sweeper plays
  differently by arm angle) without us writing them down, take missing inputs natively (no imputation), and train on 700,000
  rows in seconds. Calibration on the test season is printed per model (predicted vs observed by decile, Brier score).
Scale: grade = 100 - 10 (xRV - mean) / sd, mean and sd over every TRAIN-season pitch. 100 = league average pitch, 10 = one sd.
Surrogates (for explain.py and sandbox.py): two LightGBM regressors trained to reproduce the count-neutral xRV from the
  no-count inputs, one with arsenal context ("in his arsenal") and one without ("alone"). TreeSHAP needs one tree model; the
  five-model composite is not one, so the drivers explain the surrogate, and its fit to the composite is printed.

Usage:
    venv-shape/bin/python scripts/shape_lab_v2/train.py --train 2025 --test 2026
"""

from __future__ import annotations

import argparse
import json
import sys
import time
from pathlib import Path

import lightgbm as lgb
import numpy as np
import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parent))
from fetch import CACHE  # noqa: E402

MODELS = CACHE / 'models'
ARSENAL = ['d_speed', 'd_ivb', 'd_hb', 'd_angle']
ENV = ['elevation_ft', 'temp_f', 'roof_closed']
ALONE = ['release_speed', 'release_height', 'release_side_arm', 'release_extension', 'arm_angle', 'release_spin_rate',
         'spin_axis_m', 'axis_dev_arm', 'spin_eff', 'ivb_in', 'hb_arm_in', 'vaa_adj', 'haa_adj', 'same_side'] + ENV
STUFF = ALONE + ARSENAL
COUNT = ['balls', 'strikes']
COUNTS = [(b, s) for b in range(4) for s in range(3)]
PARAMS = dict(n_estimators=2000, learning_rate=0.05, num_leaves=63, min_child_samples=200, subsample=0.8, subsample_freq=1,
              colsample_bytree=0.8, reg_lambda=1.0, verbose=-1, n_jobs=-1)
PARTS = ('whiff', 'contact', 'called', 'ball')


def load(season: int) -> pd.DataFrame:
    f = pd.read_parquet(CACHE / f'features_{season}.parquet')
    c = pd.read_parquet(CACHE / f'classes_{season}.parquet', columns=['our_class', 'savant_class', 'class_src', 'relabelled'])
    if len(f) != len(c):
        raise SystemExit(f'[load] {season}: features ({len(f)}) and classes ({len(c)}) are out of step; re-run classify.py')
    df = pd.concat([f, c], axis=1)
    df['roof_closed'] = df.roof_closed.astype(float)
    df['swing'] = df.outcome.isin(['whiff', 'foul', 'in_play']).astype(int)
    return df


def count_values(df: pd.DataFrame) -> dict:
    t = df[df.outcome.isin(['ball', 'called_strike', 'whiff', 'foul'])].groupby(['balls', 'strikes', 'outcome']).delta_run_exp.mean()
    tab = {o: {f'{b}-{s}': float(t.get((b, s, o), np.nan)) for b, s in COUNTS} for o in ['ball', 'called_strike', 'whiff', 'foul']}
    bip = df[(df.outcome == 'in_play') & df.estimated_woba_using_speedangle.notna()]
    X = np.column_stack([(bip.balls * 3 + bip.strikes == i).astype(float) for i in range(12)] + [bip.estimated_woba_using_speedangle])
    beta, *_ = np.linalg.lstsq(X, bip.delta_run_exp.to_numpy(), rcond=None)
    r2 = 1 - np.var(bip.delta_run_exp - X @ beta) / np.var(bip.delta_run_exp)
    w = (df.groupby(['balls', 'strikes']).size() / len(df))
    return {'table': tab, 'bip_a': {f'{b}-{s}': float(beta[b * 3 + s]) for b, s in COUNTS}, 'bip_b': float(beta[12]), 'bip_r2': float(r2),
            'bip_n': int(len(bip)), 'weights': {f'{b}-{s}': float(w.get((b, s), 0)) for b, s in COUNTS}, 'n': int(len(df))}


def fit(kind: str, X: pd.DataFrame, y: pd.Series, games: pd.Series):
    hold = (pd.util.hash_pandas_object(games, index=False) % 10 == 0).to_numpy()     # 10% of train games for early stopping
    m = (lgb.LGBMClassifier if kind == 'clf' else lgb.LGBMRegressor)(**PARAMS)
    m.fit(X[~hold], y[~hold], eval_X=(X[hold],), eval_y=(y[hold],), callbacks=[lgb.early_stopping(50, verbose=False)])
    return m


def calibration(p: np.ndarray, y: np.ndarray) -> dict:
    q = pd.qcut(p, 10, labels=False, duplicates='drop')
    t = pd.DataFrame({'p': p, 'y': y, 'q': q}).groupby('q').agg(pred=('p', 'mean'), obs=('y', 'mean'), n=('y', 'size'))
    base = y.mean()
    return {'brier': float(np.mean((p - y) ** 2)), 'brier_base': float(np.mean((base - y) ** 2)),
            'ece': float((t.n * (t.pred - t.obs).abs()).sum() / t.n.sum()), 'n': int(len(y)),
            'deciles': [{'pred': float(r.pred), 'obs': float(r.obs), 'n': int(r.n)} for r in t.itertuples()]}


def composite(models: dict, cv: dict, X: pd.DataFrame, chunk: int = 60_000) -> pd.DataFrame:
    """count-neutral expected run value and its four parts for every row of X (STUFF columns)"""
    W = {k: np.array([cv['table'][k][f'{b}-{s}'] for b, s in COUNTS]) for k in cv['table']}
    A = np.array([cv['bip_a'][f'{b}-{s}'] for b, s in COUNTS])
    wt = np.array([cv['weights'][f'{b}-{s}'] for b, s in COUNTS])
    out = []
    for i in range(0, len(X), chunk):
        x = X.iloc[i:i + chunk]
        n = len(x)
        xc = pd.DataFrame(np.repeat(x.to_numpy(dtype=float), 12, axis=0), columns=STUFF)
        xc['balls'] = np.tile([b for b, _ in COUNTS], n)
        xc['strikes'] = np.tile([s for _, s in COUNTS], n)
        ps, pw = models['swing'].predict_proba(xc)[:, 1], models['whiff'].predict_proba(xc)[:, 1]
        pf, pc = models['foul'].predict_proba(xc)[:, 1], models['called'].predict_proba(xc)[:, 1]
        xw = models['bip'].predict(xc)
        tile = lambda v: np.tile(v, n)  # noqa: E731
        parts = {
            'whiff': ps * pw * tile(W['whiff']),
            'contact': ps * (1 - pw) * (pf * tile(W['foul']) + (1 - pf) * (tile(A) + cv['bip_b'] * xw)),
            'called': (1 - ps) * pc * tile(W['called_strike']),
            'ball': (1 - ps) * (1 - pc) * tile(W['ball']),
        }
        res = {k: (v.reshape(n, 12) * wt).sum(axis=1) / wt.sum() for k, v in parts.items()}
        res['p_swing'] = (ps.reshape(n, 12) * wt).sum(axis=1) / wt.sum()
        res['p_whiff'] = ((ps * pw).reshape(n, 12) * wt).sum(axis=1) / wt.sum()
        out.append(pd.DataFrame(res, index=x.index))
    r = pd.concat(out)
    r['xrv'] = r[list(PARTS)].sum(axis=1)
    return r


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument('--train', type=int, default=2025)
    ap.add_argument('--test', type=int, default=2026)
    a = ap.parse_args()
    MODELS.mkdir(parents=True, exist_ok=True)
    t0 = time.time()
    tr, te = load(a.train), load(a.test)
    print(f'train {a.train}: {len(tr):,} pitches; test {a.test}: {len(te):,} pitches')
    cv = count_values(tr)
    print(f"count run values from {cv['n']:,} train pitches; in-play run value = a(count) + {cv['bip_b']:.3f} x xwOBA (R² {cv['bip_r2']:.2f}, n = {cv['bip_n']:,})")

    X = tr[STUFF + COUNT]
    takes, swings = tr.swing == 0, tr.swing == 1
    contact = tr.outcome.isin(['foul', 'in_play'])
    bip = (tr.outcome == 'in_play') & tr.estimated_woba_using_speedangle.notna()
    spec = {
        'swing': ('clf', slice(None), tr.swing),
        'whiff': ('clf', swings, (tr.outcome == 'whiff').astype(int)),
        'foul': ('clf', contact, (tr.outcome == 'foul').astype(int)),
        'called': ('clf', takes, (tr.outcome == 'called_strike').astype(int)),
        'bip': ('reg', bip, tr.estimated_woba_using_speedangle),
    }
    models, metrics = {}, {}
    te_takes, te_swings = te.swing == 0, te.swing == 1
    te_contact, te_bip = te.outcome.isin(['foul', 'in_play']), (te.outcome == 'in_play') & te.estimated_woba_using_speedangle.notna()
    te_spec = {'swing': (slice(None), te.swing), 'whiff': (te_swings, (te.outcome == 'whiff').astype(int)),
               'foul': (te_contact, (te.outcome == 'foul').astype(int)), 'called': (te_takes, (te.outcome == 'called_strike').astype(int)),
               'bip': (te_bip, te.estimated_woba_using_speedangle)}
    for name, (kind, rows, y) in spec.items():
        m = fit(kind, X[rows], y[rows], tr.game_pk[rows])
        models[name] = m
        m.booster_.save_model(str(MODELS / f'{name}.txt'))
        r, yt = te_spec[name]
        xt = te[STUFF + COUNT][r]
        if kind == 'clf':
            metrics[name] = calibration(m.predict_proba(xt)[:, 1], yt[r].to_numpy())
            c = metrics[name]
            print(f"  P({name:6s}) trees {m.best_iteration_:>4}  test n {c['n']:>7,}  Brier {c['brier']:.4f} vs {c['brier_base']:.4f} base-rate  calibration error {c['ece']:.4f}")
        else:
            p = m.predict(xt)
            yy = yt[r].to_numpy()
            metrics[name] = {'r2': float(1 - np.mean((yy - p) ** 2) / np.var(yy)), 'n': int(len(yy)), 'mae': float(np.mean(np.abs(yy - p)))}
            print(f"  xwOBA in play  trees {m.best_iteration_:>4}  test n {metrics[name]['n']:>7,}  R² {metrics[name]['r2']:.3f}  MAE {metrics[name]['mae']:.3f}")

    scored = {}
    for season, df in ((a.train, tr), (a.test, te)):
        t1 = time.time()
        r = composite(models, cv, df[STUFF])
        scored[season] = r
        print(f'  scored {season}: {len(r):,} pitches x 12 counts in {time.time() - t1:,.0f}s')
    mu, sd = float(scored[a.train].xrv.mean()), float(scored[a.train].xrv.std())
    part_mu = {k: float(scored[a.train][k].mean()) for k in PARTS}
    print(f'  pitch-level xRV on {a.train}: mean {mu:+.4f}, sd {sd:.4f} runs → grade = 100 - 10 (xRV - mean) / sd')

    # surrogates: the composite reproduced by single tree models (for TreeSHAP and the sandbox)
    sur = {}
    for name, cols in (('sur_full', STUFF), ('sur_alone', ALONE)):
        m = fit('reg', tr[cols], scored[a.train].xrv, tr.game_pk)
        m.booster_.save_model(str(MODELS / f'{name}.txt'))
        sur[name] = m
        p = m.predict(te[cols])
        y = scored[a.test].xrv.to_numpy()
        metrics[name] = {'r2_vs_composite_test': float(1 - np.mean((y - p) ** 2) / np.var(y)), 'n': int(len(y))}
        print(f"  surrogate {name:9s} fit to the composite on {a.test}: R² {metrics[name]['r2_vs_composite_test']:.3f}")

    neutral = {'elevation_ft': float(tr.elevation_ft.median()), 'temp_f': float(tr.temp_f.median()), 'roof_closed': 0.0}
    for season, df in ((a.train, tr), (a.test, te)):
        r = scored[season]
        r['grade'] = 100 - 10 * (r.xrv - mu) / sd
        for k in PARTS:
            r[f'pts_{k}'] = -10 * (r[k] - part_mu[k]) / sd
        r['grade_sur'] = 100 - 10 * (sur['sur_full'].predict(df[STUFF]) - mu) / sd
        r['grade_alone'] = 100 - 10 * (sur['sur_alone'].predict(df[ALONE]) - mu) / sd
        r['grade_env_neutral'] = 100 - 10 * (sur['sur_full'].predict(df[STUFF].assign(**neutral)) - mu) / sd
        keep = ['game_pk', 'at_bat_number', 'pitch_number', 'game_date', 'pitcher', 'player_name', 'p_throws', 'stand', 'same_side',
                'pitch_type', 'our_class', 'savant_class', 'class_src', 'relabelled', 'outcome', 'swing', 'delta_run_exp', 'balls', 'strikes']
        pd.concat([df[keep], r], axis=1).to_parquet(CACHE / f'scored_{season}.parquet', index=False)
        print(f"  {season}: grade mean {r.grade.mean():.1f}, sd {r.grade.std():.1f}; surrogate vs composite r = {np.corrcoef(r.grade, r.grade_sur)[0, 1]:.3f}")

    meta = {'train': a.train, 'test': a.test, 'count_values': cv, 'mu': mu, 'sd': sd, 'part_mu': part_mu, 'metrics': metrics,
            'neutral_env': neutral, 'features': {'stuff': STUFF, 'alone': ALONE, 'count': COUNT},
            'trees': {k: int(m.best_iteration_) for k, m in {**models, **sur}.items()}}
    (CACHE / 'train_meta.json').write_text(json.dumps(meta, indent=1))
    print(f'done in {time.time() - t0:,.0f}s')
    return 0


if __name__ == '__main__':
    sys.exit(main())
