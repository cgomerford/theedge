"""
models/src/overall.py

Overall Grade, version overall_v1.0: Stuff and Command together, "weighted the way they predict future results".

  Overall = 50 + (Stuff - 50) + RHO * (Command - 50)

RHO is how many Stuff grade points one Command grade point is worth for predicting NEXT season's real results. Fitted by ordinary least squares:
next-season run value per 100 pitches (pitcher's view, all his pitches, from delta_run_exp) on this season's Stuff and Command grade points, for pitchers
with >= 500 pitches in both seasons, then RHO = (Command coefficient) / (Stuff coefficient). Fitted on the pairs 2024->2025 and 2025->2026 stacked, with
the outcome standardised within each season. (2024->2025 is not clean: the models were trained on 2024 and tuned on 2025. 2025->2026 is.) A 95% interval
comes from resampling pitchers 1,000 times. If RHO came out below 0 it is set to 0, so Overall never penalises a pitcher for good command.
Stuff is on the model's own 50-based scale (see stuff.py) and Command on the same scale (command.py), so the formula needs no rescaling; one Overall point
means one Stuff point of predicted outcome. Pitch-type rows use the same formula with the pitch-type grades; grades are clamped to 20-80.

Usage (from the repo root; run command.py first):
  models/venv/bin/python models/src/overall.py --season 2026
Writes models/artifacts/overall_overall_v1.0.json and models/reports/overall_v1.0_<season>_pitch_types.csv / _pitchers.csv (command_grade + overall_grade,
50-based, for scripts/load_stuff_lab.py). Nothing is written to Supabase here.
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

import joblib
import numpy as np
import pandas as pd

import command as C
import stuff as S

ROOT = Path(__file__).resolve().parent.parent
ART, REP, DATA = ROOT / 'artifacts', ROOT / 'reports', ROOT / 'data'
VERSION = 'overall_v1.0'
MIN_PITCHES = 500


def stuff_and_command(season: int, fits, iso, cmodel) -> pd.DataFrame:
    """Pitcher-level Stuff and Command grade points (50-based) for one season, scored out of sample by the saved models."""
    d = S.add_target(S.load_seasons([season]), iso)
    d['xrv'] = S.predict(d, fits)
    sg = S.pitcher_grades(d, S.season_scale(d))[['pitcher', 'pitches', 'stuff_grade']]
    c = S.add_target(C.load_seasons([season]), iso)
    c['cxrv'] = cmodel.predict(c[C.FEATURES])
    _, cg = C.grades(c)
    out = sg.merge(cg[['pitcher', 'command_grade']], on='pitcher')
    raw = pd.read_parquet(DATA / f'pitches_{season}.parquet', columns=['pitcher', 'delta_run_exp']).dropna()
    rv = (-raw.groupby('pitcher')['delta_run_exp'].sum() / raw.groupby('pitcher').size() * 100).rename('rv100')
    return out.merge(rv, left_on='pitcher', right_index=True, how='left')


def fit_rho(pairs: list[tuple[pd.DataFrame, pd.DataFrame]]) -> tuple[float, float, float, list[float], int]:
    rows = []
    for a, b in pairs:
        j = a.merge(b[['pitcher', 'pitches', 'rv100']], on='pitcher', suffixes=('', '_next'))
        j = j[(j.pitches >= MIN_PITCHES) & (j.pitches_next >= MIN_PITCHES)].dropna(subset=['stuff_grade', 'command_grade', 'rv100'])
        j = j.assign(y=(j.rv100 - j.rv100.mean()) / j.rv100.std())
        rows.append(j[['stuff_grade', 'command_grade', 'y']])
    d = pd.concat(rows, ignore_index=True)
    X = np.column_stack([np.ones(len(d)), d.stuff_grade - 50, d.command_grade - 50])
    beta = np.linalg.lstsq(X, d.y.values, rcond=None)[0]
    rng = np.random.default_rng(0)
    rhos = []
    for _ in range(1000):
        ix = rng.integers(0, len(d), len(d))
        bb = np.linalg.lstsq(X[ix], d.y.values[ix], rcond=None)[0]
        if bb[1] > 0:
            rhos.append(bb[2] / bb[1])
    rho = float(beta[2] / beta[1])
    return rho, float(beta[1]), float(beta[2]), [float(np.percentile(rhos, 2.5)), float(np.percentile(rhos, 97.5))], len(d)


def overall(stuff: pd.Series, command: pd.Series, rho: float) -> pd.Series:
    return (50 + (stuff - 50) + rho * (command - 50)).clip(20, 80)


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument('--season', type=int, required=True)
    a = ap.parse_args()
    fits, iso = S.load()
    cmodel = joblib.load(ART / f'command_{C.VERSION}.joblib')

    g = {s: stuff_and_command(s, {k: v for k, v in fits.items()}, iso, cmodel) for s in (a.season - 2, a.season - 1, a.season)}
    rho, b_s, b_c, ci, n = fit_rho([(g[a.season - 2], g[a.season - 1]), (g[a.season - 1], g[a.season])])
    print(f'Stacked pairs n={n}. Coefficients per grade point (outcome in SD units): Stuff {b_s:+.4f}, Command {b_c:+.4f}. RHO = {rho:.2f}, 95% interval {ci[0]:.2f} to {ci[1]:.2f}')
    for lab, (x, y) in (('2024->2025 (not clean)', (g[a.season - 2], g[a.season - 1])), ('2025->2026 (clean)', (g[a.season - 1], g[a.season]))):
        r1, bs1, bc1, ci1, n1 = fit_rho([(x, y)])
        print(f'  {lab}: n={n1}  RHO {r1:.2f} (95% {ci1[0]:.2f} to {ci1[1]:.2f})')
    rho_used = max(rho, 0.0)

    # Predictive power of each grade alone and combined, clean pair, correlation with next-season run value.
    x, y = g[a.season - 1], g[a.season]
    j = x.merge(y[['pitcher', 'pitches', 'rv100']], on='pitcher', suffixes=('', '_n'))
    j = j[(j.pitches >= MIN_PITCHES) & (j.pitches_n >= MIN_PITCHES)].dropna(subset=['rv100'])
    j['overall'] = overall(j.stuff_grade, j.command_grade, rho_used)
    print('2025 grade -> 2026 run value per 100 pitches, correlation (clean pair, n=%d): Stuff %.2f, Command %.2f, Overall %.2f' % (
        len(j), j.stuff_grade.corr(j.rv100), j.command_grade.corr(j.rv100), j.overall.corr(j.rv100)))

    ART.mkdir(exist_ok=True)
    (ART / f'overall_{VERSION}.json').write_text(json.dumps({'method_version': VERSION, 'rho': rho_used, 'rho_fitted': rho, 'rho_ci95': ci, 'n': n,
                                                             'min_pitches': MIN_PITCHES, 'formula': 'overall = 50 + (stuff-50) + rho*(command-50), clamped 20-80'}, indent=1))

    # Pitch-type and pitcher rows for the season, with Stuff from the model's own CSVs so the loaded Stuff grade is untouched.
    for kind, keys in (('pitch_types', ['pitcher', 'pitch_type']), ('pitchers', ['pitcher'])):
        s_csv = pd.read_csv(REP / f'stuff_v1.0_{a.season}_{kind}.csv')[keys + ['stuff_grade']]
        c_csv = pd.read_csv(REP / f'command_v1.0_{a.season}_{kind}.csv')[keys + ['command_grade']]
        m = s_csv.merge(c_csv, on=keys, how='left')
        m['overall_grade'] = overall(m.stuff_grade, m.command_grade, rho_used).round(1)
        m = m.dropna(subset=['command_grade'])[keys + ['command_grade', 'overall_grade']]
        m.to_csv(REP / f'overall_v1.0_{a.season}_{kind}.csv', index=False)
        print(f'{kind}: {len(m)} rows. Overall spread: sd {m.overall_grade.std():.2f}, min {m.overall_grade.min():.1f}, max {m.overall_grade.max():.1f}')
    return 0


if __name__ == '__main__':
    sys.exit(main())
