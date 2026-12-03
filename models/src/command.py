"""
models/src/command.py

Command Grade, version command_v1.0: how well a pitch was located for the count, on the same 50-based scale as the Stuff Grade
(50 = league average, every 10 points = one standard deviation, higher = better for the pitcher; the loader adds 50 for the lab's 100 scale).

It is the Stuff model turned around: the SAME target (runs per pitch, batter's view, luck removed; see stuff.py) predicted from LOCATION ALONE, with no
speed, spin or movement in it. Features: where the pitch crossed the plate (mirrored so inside / outside means the same for every batter, and as a
share of the batter's own zone), the count, the batter's side, the pitcher's hand and the pitch group. A pitch located where pitches of its group tend
to do well in that count has a low predicted run value for the batter, so a high Command grade.

  * Judged against the SAME PITCH TYPE across the league (a changeup is not compared with a slider): each pitch's predicted run value has its pitch
    type's season mean taken off, and the grade is 50 + 10 * (mean - slice mean) / SD of that residual over all scored pitches of the season.
  * Small samples are pulled toward average: the slice mean is multiplied by n / (n + K). K is set from how well the grade repeats year to year (see main()).
  * Where the pitch went, not where it was aimed: Statcast has no target, so a pitch that missed its spot and got lucky still earns credit, which is why
    Command needs about 400 pitches to settle (the lab's mockup says the same) and carries a note below that.
SPLIT (same as Stuff): train 2023-2024, early-stop on 2025, test 2026. Never a random split.

Usage (from the repo root):
  models/venv/bin/python models/src/command.py --season 2026 --check-season 2025
Writes models/artifacts/command_command_v1.0.joblib and .json, and models/reports/command_v1.0_<season>_pitch_types.csv / _pitchers.csv.
Nothing is written to Supabase here: scripts/load_stuff_lab.py is the single writer (its --subgrades flags take these files).
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import HistGradientBoostingRegressor

import features as F
import stuff as S

ROOT = Path(__file__).resolve().parent.parent
DATA, ART, REP = ROOT / 'data', ROOT / 'artifacts', ROOT / 'reports'
VERSION = 'command_v1.0'
K = 400   # shrinkage weight, in pitches: the 2025->2026 repeat check rises with K up to 400 (r 0.67 -> 0.70) and the lab's mockup says Command settles at about 400 pitches
FEATURES = ['rel_x', 'plate_z', 'z_norm', 'balls', 'strikes', 'stand_l', 'p_throws_l', 'group_code']
RAW = ['pitcher', 'player_name', 'game_pk', 'game_date', 'pitch_type', 'p_throws', 'stand', 'type', 'description', 'events', 'balls', 'strikes',
       'plate_x', 'plate_z', 'sz_top', 'sz_bot', 'estimated_woba_using_speedangle', 'delta_run_exp']
GROUP_CODE = {'fastball': 0, 'breaking': 1, 'offspeed': 2}


def load_seasons(seasons: list[int]) -> pd.DataFrame:
    frames = []
    for s in seasons:
        p = DATA / f'pitches_{s}.parquet'
        if not p.exists():
            raise SystemExit(f'[command.load_seasons] {p} missing. Run models/src/fetch_pitches.py --season {s}')
        d = pd.read_parquet(p, columns=RAW)
        d = d[d['pitch_type'].isin(F.PITCH_GROUP) & (d['balls'] < 4) & (d['strikes'] < 3)]
        d = d.dropna(subset=['plate_x', 'plate_z', 'sz_top', 'sz_bot', 'balls', 'strikes', 'stand', 'p_throws']).copy()
        d['season'] = s
        d['group'] = d['pitch_type'].map(F.PITCH_GROUP)
        d['group_code'] = d['group'].map(GROUP_CODE).astype(float)
        # Batter-relative x: catcher's view, a right-handed batter stands on the negative side, so his inside is negative x; mirror for lefties.
        d['rel_x'] = np.where(d['stand'] == 'R', d['plate_x'], -d['plate_x'])
        d['z_norm'] = (d['plate_z'] - d['sz_bot']) / (d['sz_top'] - d['sz_bot'])
        d['stand_l'] = (d['stand'] == 'L').astype(float)
        d['p_throws_l'] = (d['p_throws'] == 'L').astype(float)
        frames.append(d)
    return pd.concat(frames, ignore_index=True)


def new_model(n_iter: int) -> HistGradientBoostingRegressor:
    return HistGradientBoostingRegressor(loss='squared_error', max_iter=n_iter, learning_rate=0.05, max_leaf_nodes=31,
                                         min_samples_leaf=300, l2_regularization=1.0, early_stopping=False, random_state=0)


def train(tr: pd.DataFrame, va: pd.DataFrame, max_iter: int = 500) -> tuple[HistGradientBoostingRegressor, int, float, float]:
    big = new_model(max_iter).fit(tr[FEATURES], tr['y'])
    mses = [float(np.mean((va['y'].values - p) ** 2)) for p in big.staged_predict(va[FEATURES])]
    best = int(np.argmin(mses)) + 1
    return new_model(best).fit(tr[FEATURES], tr['y']), best, mses[best - 1], float(np.mean((va['y'].values - tr['y'].mean()) ** 2))


def grades(d: pd.DataFrame, k: float = K) -> tuple[pd.DataFrame, pd.DataFrame]:
    """Per pitcher x pitch type and per pitcher command grades for one scored season (`d` has `cxrv`, the location-only predicted run value)."""
    d = d.copy()
    d['resid'] = d['cxrv'] - d.groupby('pitch_type')['cxrv'].transform('mean')
    sd = float(d['resid'].std())
    def make(keys: list[str]) -> pd.DataFrame:
        g = d.groupby(keys)
        t = pd.DataFrame({'player_name': g['player_name'].first(), 'pitches': g.size(), 'resid_mean': g['resid'].mean()}).reset_index()
        t['command_grade'] = 50 + 10 * (-t['resid_mean'] * t['pitches'] / (t['pitches'] + k)) / sd
        t['command_grade'] = t['command_grade'].clip(20, 80).round(1)
        return t
    return make(['pitcher', 'pitch_type']), make(['pitcher'])


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument('--season', type=int, required=True)
    ap.add_argument('--check-season', type=int, default=None, help='an earlier season for the year-to-year repeat check')
    ap.add_argument('--train', type=int, nargs='+', default=[2023, 2024])
    ap.add_argument('--valid', type=int, default=2025)
    ap.add_argument('--test', type=int, default=2026)
    a = ap.parse_args()

    raw_tr, raw_va, raw_te = load_seasons(a.train), load_seasons([a.valid]), load_seasons([a.test])
    iso = S.fit_bip_map(raw_tr)                    # fitted on training seasons only, as in the Stuff model
    tr, va, te = (S.add_target(x, iso) for x in (raw_tr, raw_va, raw_te))
    print(f'rows: train {len(tr):,}  valid {len(va):,}  test {len(te):,}')
    model, rounds, vmse, vconst = train(tr, va)
    pred = model.predict(te[FEATURES])
    mse, const = float(np.mean((te['y'].values - pred) ** 2)), float(np.mean((te['y'].values - tr['y'].mean()) ** 2))
    print(f'rounds={rounds}  valid MSE {vmse:.5f} (constant {vconst:.5f})  test MSE {mse:.5f} (constant {const:.5f})  R2 {1 - mse / const:+.4f}')
    ART.mkdir(exist_ok=True)
    joblib.dump(model, ART / f'command_{VERSION}.joblib')
    (ART / f'command_{VERSION}.json').write_text(json.dumps({'method_version': VERSION, 'train': a.train, 'valid': a.valid, 'test': a.test, 'rounds': rounds,
                                                             'features': FEATURES, 'shrink_k': K, 'model': 'sklearn HistGradientBoostingRegressor'}, indent=1))

    def scored(season: int) -> pd.DataFrame:
        x = S.add_target(load_seasons([season]), iso)
        x['cxrv'] = model.predict(x[FEATURES])
        return x

    cur = scored(a.season)
    pt, pr = grades(cur)
    REP.mkdir(exist_ok=True)
    pt.to_csv(REP / f'command_v1.0_{a.season}_pitch_types.csv', index=False)
    pr.to_csv(REP / f'command_v1.0_{a.season}_pitchers.csv', index=False)
    print(f'{a.season}: {len(pt)} pitcher-pitch rows, {len(pr)} pitchers. Top 5 pitchers (>= 800 pitches):')
    for _, r in pr[pr.pitches >= 800].sort_values('command_grade', ascending=False).head(5).iterrows():
        print(f'  {r.player_name:24s} {int(r.pitches):5d}  {r.command_grade:5.1f}')
    print('Bottom 3:')
    for _, r in pr[pr.pitches >= 800].sort_values('command_grade').head(3).iterrows():
        print(f'  {r.player_name:24s} {int(r.pitches):5d}  {r.command_grade:5.1f}')

    if a.check_season:
        prev = scored(a.check_season)
        print(f'\nYear-to-year repeat {a.check_season} -> {a.season} (pitchers with >= 500 pitches in both; {a.check_season} == the validation season, so the pair 2025->2026 is clean):')
        for k in (0, 50, 150, 400):
            _, p_prev = grades(prev, k)
            _, p_cur = grades(cur, k)
            j = p_prev.merge(p_cur, on='pitcher', suffixes=('_a', '_b'))
            j = j[(j.pitches_a >= 500) & (j.pitches_b >= 500)]
            print(f'  K={k:3d}  n={len(j)}  r={j.command_grade_a.corr(j.command_grade_b):.2f}')
    print(f'\nWrote command_v1.0_{a.season}_pitch_types.csv and _pitchers.csv in {REP}')
    return 0


if __name__ == '__main__':
    sys.exit(main())
