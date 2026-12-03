"""
scripts/backtest_pitch_shape_flags.py

Backtest of the "strong shape, results below it" flag: old baseline versus the like-for-like baseline (with and without shrinkage).
For flag season S (2024 and 2025) it rebuilds the baselines using ONLY pitcher rows from seasons up to S (so nothing from S+1 leaks into the
cohort), then asks what happened to flagged pitchers' results on that same pitch in season S+1, against unflagged pitchers who had similar
results in season S. READ-ONLY: it writes nothing. Output is a plain table.

THRESHOLDS ARE FIXED BEFORE ANY RESULT IS LOOKED AT and are not tuned on 2024 or 2025:
  old flag       score >= 67 and gap < -0.4        (exactly the lab's current rule)
  new flag       score >= 67 and gap < -0.4        (same rule on the new baseline)
  shrunk flag    score >= 67 and gap_shrunk < -0.2 (a pitcher is flagged only when the shrunk gap, which removes the sampling noise, still reads clearly below)
  both seasons need own results on 300+ run-value pitches (the lab's gate).
Comparison group: for each flagged pitch, the unflagged pitch of the same type and hand in the same season whose own_saved (season S) is closest,
without replacement, so the two groups start with similar results. Reported: group size, mean own_saved in S, mean own_saved in S+1, and the
change; "difference" is flagged minus matched unflagged change (positive means flagged pitches improved more, which is what a useful flag should show).

USAGE   python3 scripts/backtest_pitch_shape_flags.py
"""
from __future__ import annotations

import importlib.util
import os
import sys

import numpy as np
import pandas as pd

HERE = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location('fit', os.path.join(HERE, 'build_pitch_shape_fit.py'))
fit = importlib.util.module_from_spec(spec)
spec.loader.exec_module(fit)

FLAGS = {
    'old (ride/run only)': lambda r: (r['old_score'].astype(float) >= 67) & (r['old_gap'].astype(float) < -0.4),
    'new (matched cohort)': lambda r: (r['score'].astype(float) >= 67) & (r['gap'].astype(float) < -0.4),
    'new + shrinkage': lambda r: (r['score'].astype(float) >= 67) & (r['gap_shrunk'].astype(float) < -0.2),
}


def matched_change(res_s, res_next, flag):
    """flagged and matched-unflagged changes in own_saved from S to S+1, matched on type, hand and closest own_saved in S."""
    key = ['pitcher_id', 'pitch_type']
    nxt = res_next[key + ['own_saved']].rename(columns={'own_saved': 'next_saved'})
    d = res_s.merge(nxt, on=key, how='inner')
    d = d[d['own_saved'].notna() & d['next_saved'].notna()].copy()
    d['own_saved'] = d['own_saved'].astype(float)
    d['next_saved'] = d['next_saved'].astype(float)
    f = d[flag(d)]
    pool = d[~flag(d)].copy()
    used = set()
    ctrl = []
    for _, row in f.iterrows():
        cand = pool[(pool['pitch_type'] == row['pitch_type']) & (pool['p_throws'] == row['p_throws']) & (~pool.index.isin(used))]
        if cand.empty:
            continue
        j = (cand['own_saved'] - row['own_saved']).abs().idxmin()
        used.add(j)
        ctrl.append(j)
    c = pool.loc[ctrl]
    return f, c


def main():
    url, key = fit.creds()
    p = fit.fetch_all(url, key, 'pitch_shape_pitcher', 'season,pitcher_id,pitch_type,pitcher_name,team_abbr,p_throws,n_pitches,velo,ivb,hb,slot').rename(columns={'pitcher_name': 'name', 'team_abbr': 'team'})
    r = fit.fetch_all(url, key, 'pitch_shape_results_pitcher', 'season,pitcher_id,pitch_type,n_swings,n_whiffs,rv_n,rv')
    seasons = sorted(set(pd.to_numeric(p['season'])))
    print('Seasons in pitch_shape_pitcher:', seasons)
    rows = []
    for S in (2024, 2025):
        if S not in seasons or (S + 1) not in seasons:
            print('Skipping %d: needs both %d and %d in pitch_shape_pitcher (run the 2024 backfill first).' % (S, S, S + 1))
            continue
        res_s, _ = fit.build(p[pd.to_numeric(p['season']) <= S].copy(), r[pd.to_numeric(r['season']) <= S].copy())
        res_s = res_s[res_s['season'] == S]
        res_n, _ = fit.build(p[pd.to_numeric(p['season']) <= S + 1].copy(), r[pd.to_numeric(r['season']) <= S + 1].copy())
        res_n = res_n[res_n['season'] == S + 1]
        for name, flag in FLAGS.items():
            f, c = matched_change(res_s, res_n, flag)
            if len(f) == 0:
                rows.append({'flag season': S, 'flag': name, 'flagged': 0})
                continue
            fch = (f['next_saved'] - f['own_saved']).mean()
            cch = (c['next_saved'] - c['own_saved']).mean() if len(c) else float('nan')
            rows.append({'flag season': S, 'flag': name, 'flagged': len(f), 'matched': len(c),
                         'flagged S': round(f['own_saved'].mean(), 2), 'flagged S+1': round(f['next_saved'].mean(), 2), 'flagged change': round(fch, 2),
                         'matched S': round(c['own_saved'].mean(), 2) if len(c) else None, 'matched S+1': round(c['next_saved'].mean(), 2) if len(c) else None,
                         'matched change': round(cch, 2), 'difference': round(fch - cch, 2)})
    if not rows:
        print('Nothing to report.')
        sys.exit(0)
    print('\nRuns saved per 100 pitches on the SAME pitch, flag season S versus S+1 (positive is better for the pitcher):')
    print(pd.DataFrame(rows).to_string(index=False))
    print('\nThis describes what happened to pitches flagged in the past; it is not a forecast. Small groups are noisy: read the group size beside every number.')


if __name__ == '__main__':
    main()
