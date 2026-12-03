"""
scripts/shape_lab_v2/uncertainty.py

Shape Lab v2, step 5: how sure each grade is, and whether the grade holds up a season later. Reads cache/scored_{season}.parquet
(train.py) and writes cache/grades_{season}.parquet (one row per pitcher x our pitch class), cache/reliability.json and
cache/validation.json. Nothing goes to Supabase.

  Bootstrap: resample the pitcher's pitches of that class with replacement 400 times; the 5th and 95th percentiles of the mean
    grade are the 90% interval.
  Split-half reliability: within each pitcher-class (ordered by date), odd-numbered pitches against even-numbered; the correlation of
    the two half-grades across all pitcher-classes in a pitch-count bucket, stepped up to the full sample with Spearman-Brown
    (r_full = 2r / (1 + r)). A curve r(n) = n / (n + k) is fitted to the buckets; k is the number of pitches at which a grade is
    half signal, half noise. "Settled" = r >= 0.7, i.e. n >= k x 0.7 / 0.3.
  Shrinkage: shrunk = 100 + (grade - 100) x n / (n + k), toward the league average by sample size, with the same k.
  Validation (out-of-sample): pitcher-classes with 100+ pitches in both seasons. Each train-season (2025) number is set against
    the test-season (2026) result, runs saved per 100 pitches (minus the summed delta_run_exp, so higher = better for the pitcher):
      our 2025 grade (shrunk) | baseline: 2025 whiff rate (whiffs / swings) | baseline: 2025 runs saved per 100.
    Pearson and Spearman correlations with n. Also the 2026 grade (2025-trained model) against 2026 runs, as a same-season check.
    delta_run_exp includes location and sequencing, which a shape grade does not see, so the correlations are modest by design.

Usage:
    venv-shape/bin/python scripts/shape_lab_v2/uncertainty.py --train 2025 --test 2026
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

import numpy as np
import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parent))
from fetch import CACHE  # noqa: E402

B = 400
BUCKETS = [(10, 25), (25, 50), (50, 100), (100, 200), (200, 400), (400, 800), (800, 10_000)]
FADE_N = 50   # thin-sample floor: below it even the pitch's usage and class are unsettled, whatever the grade's own reliability
SETTLE_R = 0.7
MIN_VALID = 100


def ordered(season: int) -> pd.DataFrame:
    s = pd.read_parquet(CACHE / f'scored_{season}.parquet')
    return s.sort_values(['pitcher', 'our_class', 'game_date', 'at_bat_number', 'pitch_number']).reset_index(drop=True)


def _split_half(s: pd.DataFrame, num: str, den: str | None) -> dict:
    """split-half reliability of sum(num) / sum(den) (or the mean of num) per pitcher-class, by pitch-count bucket"""
    s = s.assign(half=s.groupby(['pitcher', 'our_class']).cumcount() % 2)
    g = s.groupby(['pitcher', 'our_class', 'half'])
    h = (g[num].sum() / g[den].sum()).unstack() if den else g[num].mean().unstack()
    h = h.assign(n=s.groupby(['pitcher', 'our_class']).size()).replace([np.inf, -np.inf], np.nan).dropna()
    rows = []
    for lo, hi in BUCKETS:
        b = h[(h.n >= lo) & (h.n < hi)]
        if len(b) < 20:
            continue
        r = float(np.corrcoef(b[0], b[1])[0, 1])
        rows.append({'lo': lo, 'hi': hi, 'n_median': float(b.n.median()), 'groups': int(len(b)), 'r_half': r, 'r_full': 2 * r / (1 + r) if r > 0 else 0.0})
    ks = np.concatenate([np.arange(0.1, 10, 0.1), np.arange(10, 5000, 1.0)])
    err = [sum((r['r_full'] - r['n_median'] / (r['n_median'] + k)) ** 2 for r in rows) for k in ks]
    k = float(ks[int(np.argmin(err))])
    return {'buckets': rows, 'k': k, 'settle_n': int(np.ceil(k * SETTLE_R / (1 - SETTLE_R))),
            'curve': [{'n': int(x), 'r': x / (x + k)} for x in [5, 10, 25, 50, 75, 100, 150, 200, 300, 400, 600, 800, 1200, 2000]]}


def reliability(s: pd.DataFrame) -> dict:
    """the grade, and for comparison the two results a fan would otherwise look at: whiff rate and run value"""
    s = s.assign(whiff=(s.outcome == 'whiff').astype(int), saved=-s.delta_run_exp)
    out = {'grade': _split_half(s, 'grade', None), 'whiff_rate': _split_half(s, 'whiff', 'swing'), 'run_value': _split_half(s, 'saved', None)}
    out['k'], out['settle_n'], out['settle_r'] = out['grade']['k'], out['grade']['settle_n'], SETTLE_R
    return out


def grades(s: pd.DataFrame, k: int, settle_n: int, seed: int = 11) -> pd.DataFrame:
    rng = np.random.default_rng(seed)
    total = s.groupby('pitcher').size()
    rows = []
    for (pid, cls), g in s.groupby(['pitcher', 'our_class']):
        v = g.grade.to_numpy()
        n = len(v)
        boot = v[rng.integers(0, n, (B, n))].mean(axis=1) if n >= 2 else np.array([v.mean()] * 2)
        m = float(v.mean())
        side = g.groupby('same_side').grade.agg(['mean', 'size'])
        rv = -g.delta_run_exp.sum() / n * 100
        rows.append({
            'pitcher': pid, 'player_name': g.player_name.iloc[0], 'p_throws': g.p_throws.iloc[0], 'our_class': cls, 'n': n,
            'usage': n / total[pid], 'grade': m, 'ci_lo': float(np.percentile(boot, 5)), 'ci_hi': float(np.percentile(boot, 95)),
            'shrunk': 100 + (m - 100) * n / (n + k), 'settled': n >= settle_n,
            'grade_alone': float(g.grade_alone.mean()), 'grade_sur': float(g.grade_sur.mean()), 'env_effect': float((g.grade_sur - g.grade_env_neutral).mean()),
            'same_grade': float(side['mean'].get(1, np.nan)), 'same_n': int(side['size'].get(1, 0)),
            'opp_grade': float(side['mean'].get(0, np.nan)), 'opp_n': int(side['size'].get(0, 0)),
            'pts_whiff': float(g.pts_whiff.mean()), 'pts_contact': float(g.pts_contact.mean()), 'pts_called': float(g.pts_called.mean()), 'pts_ball': float(g.pts_ball.mean()),
            'rv100': float(rv), 'whiff_rate': float((g.outcome == 'whiff').sum() / max(1, g.swing.sum())), 'swings': int(g.swing.sum()),
        })
    return pd.DataFrame(rows)


def corr(x: pd.Series, y: pd.Series) -> dict:
    return {'pearson': float(np.corrcoef(x, y)[0, 1]), 'spearman': float(x.rank().corr(y.rank())), 'n': int(len(x))}


def validation(g_tr: pd.DataFrame, g_te: pd.DataFrame) -> dict:
    a = g_tr[g_tr.n >= MIN_VALID].merge(g_te[g_te.n >= MIN_VALID], on=['pitcher', 'our_class'], suffixes=('_tr', '_te'))
    out = {
        'pairs': int(len(a)), 'min_pitches': MIN_VALID,
        'grade_vs_next_rv': corr(a.shrunk_tr, a.rv100_te),
        'whiff_vs_next_rv': corr(a.whiff_rate_tr, a.rv100_te),
        'rv_vs_next_rv': corr(a.rv100_tr, a.rv100_te),
        'grade_vs_next_grade': corr(a.shrunk_tr, a.shrunk_te),
        'whiff_vs_next_whiff': corr(a.whiff_rate_tr, a.whiff_rate_te),
        'same_season_grade_vs_rv': corr(g_te[g_te.n >= MIN_VALID].grade, g_te[g_te.n >= MIN_VALID].rv100),
        'by_class': {},
        'scatter': a[['player_name_tr', 'our_class', 'shrunk_tr', 'rv100_te', 'n_tr', 'n_te']].rename(columns={'player_name_tr': 'name'}).round(2).to_dict('records'),
    }
    for cls, b in a.groupby('our_class'):
        if len(b) >= 30:
            out['by_class'][cls] = {'grade': corr(b.shrunk_tr, b.rv100_te), 'whiff': corr(b.whiff_rate_tr, b.rv100_te)}
    out['beats_whiff_baseline'] = abs(out['grade_vs_next_rv']['pearson']) > abs(out['whiff_vs_next_rv']['pearson'])
    return out


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument('--train', type=int, default=2025)
    ap.add_argument('--test', type=int, default=2026)
    a = ap.parse_args()
    s_tr, s_te = ordered(a.train), ordered(a.test)
    rel = reliability(s_te)
    rel['fade_n'] = max(FADE_N, rel['settle_n'])
    for name, r_ in ((m, rel[m]) for m in ('grade', 'whiff_rate', 'run_value')):
        print(f"split-half reliability ({a.test}) of {name}: k = {r_['k']:g} pitches; r >= {SETTLE_R} at about {r_['settle_n']:,} pitches")
        for r in r_['buckets']:
            print(f"  {r['lo']:>4}-{r['hi']:<5} pitches: {r['groups']:>4} pitcher-classes, half r {r['r_half']:+.2f} → full r {r['r_full']:.2f}")
    print(f"faded on the page below {rel['fade_n']} pitches")
    g_tr, g_te = grades(s_tr, rel['k'], rel['fade_n']), grades(s_te, rel['k'], rel['fade_n'])
    for season, g in ((a.train, g_tr), (a.test, g_te)):
        g.to_parquet(CACHE / f'grades_{season}.parquet', index=False)
        q = g[g.n >= 100]
        print(f"  {season}: {len(g):,} pitcher-classes ({len(q):,} with 100+ pitches); grade sd across them {q.grade.std():.1f}, median 90% interval width {(q.ci_hi - q.ci_lo).median():.1f}")
    v = validation(g_tr, g_te)
    print(f"validation: {v['pairs']:,} pitcher-classes with {MIN_VALID}+ pitches in both seasons")
    for k_, lab in (('grade_vs_next_rv', f'{a.train} grade → {a.test} runs saved/100'), ('whiff_vs_next_rv', f'{a.train} whiff rate → {a.test} runs saved/100'),
                    ('rv_vs_next_rv', f'{a.train} runs saved/100 → {a.test} runs saved/100'), ('grade_vs_next_grade', f'{a.train} grade → {a.test} grade'),
                    ('whiff_vs_next_whiff', f'{a.train} whiff rate → {a.test} whiff rate'), ('same_season_grade_vs_rv', f'{a.test} grade vs {a.test} runs saved/100')):
        c = v[k_]
        print(f"  {lab:48s} r = {c['pearson']:+.3f}  (Spearman {c['spearman']:+.3f}, n = {c['n']:,})")
    print(f"  our grade {'BEATS' if v['beats_whiff_baseline'] else 'DOES NOT BEAT'} last season's whiff rate as a guide to next season's run value")
    (CACHE / 'reliability.json').write_text(json.dumps(rel, indent=1))
    (CACHE / 'validation.json').write_text(json.dumps(v, indent=1))
    return 0


if __name__ == '__main__':
    sys.exit(main())
