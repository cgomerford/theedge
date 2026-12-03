"""
models/src/subgrades.py

The six "why it grades this way" sub-grades of the x9Stuff Lab: what a pitch does for a pitcher.

  miss    Miss bats      whiffs / swings
  chase   Chase          swings at pitches outside the zone / pitches outside the zone
  steal   Steal strikes  called strikes / called strikes + balls, on takes within 3 inches outside the zone edge
  gb      Ground balls   ground balls / balls in play
  pop     Pop-ups        pop-ups / balls in play
  weak    Weak contact   balls in play with an expected wOBA (from exit speed and angle) of .100 or lower / balls in play

Higher is better for the pitcher on all six (more misses, more chases, more stolen strikes, more grounders, more pop-ups, more weak contact).

Method, per pitch type so a slider is judged against sliders:
  1. Count successes k and trials n for each pitcher and pitch type (regular season only).
  2. Shrink the rate toward the league rate for that pitch type: (k + m * league) / (n + m), where m is a prior weight that says how many
     trials it takes for the measure to be mostly signal. A pitch with 12 swings cannot post an extreme grade.
  3. Grade = 50 + 10 * (shrunk - league) / SD, where SD is the spread of the shrunk rates among the pitches that are graded (at least the minimum
     trials below). The result is 50-based with SD 10, the same as the Stuff Grade, so scripts/load_stuff_lab.py adds 50 to land on the lab's
     100 scale, and it is clamped to 20-80 (70-130 on the lab's scale, the range of its grade bar) so no single measure can run away.
  4. A grade is left BLANK (never 0) when a pitch has fewer than the minimum trials (set per measure in MEASURES), or when
     fewer than MIN_QUALIFIED pitches of that type reach it.
Pitcher level: composition-neutral. For each measure, (sum of k - n * league rate for each of his pitch types) / (N + m) is what he gets above what the
league gets with the same pitch mix, then graded the same way against the other pitchers with at least m trials.

Usage (from the repo root):
  models/venv/bin/python models/src/subgrades.py --season 2026
  models/venv/bin/python models/src/subgrades.py --season 2026 --check-season 2025     # also prints year-to-year correlation as a stickiness check
Writes models/reports/stuff_v1.0_<season>_subgrades.csv and ..._subgrades_pitchers.csv. Reads models/data/pitches_<season>.parquet (fetch_pitches.py).
Nothing is written to Supabase here: scripts/load_stuff_lab.py is the single writer (see its --subgrades flags).
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / 'data'
REPORTS = ROOT / 'reports'

# The same pitch-description sets the lab's page uses (src/lib/stuff-lab/data.ts), so the model and the "how it has ended" tree agree.
WHIFF = {'swinging_strike', 'swinging_strike_blocked', 'foul_tip', 'missed_bunt'}
FOUL = {'foul', 'foul_bunt', 'bunt_foul_tip'}
CALLED_STRIKE = {'called_strike'}
BALL = {'ball', 'blocked_ball'}
OUT_OF_ZONE = {11, 12, 13, 14}      # Statcast zones outside the strike zone
PLATE_HALF = 0.83                   # ft: half the plate (0.708) plus a ball radius (0.12)
EDGE_BAND = 0.25                    # ft: 3 inches
WEAK_XWOBA = 0.100
GRADES = ['miss_bats_grade', 'chase_grade', 'steal_strikes_grade', 'ground_balls_grade', 'pop_ups_grade', 'weak_contact_grade']
# key -> (output column, prior weight m, minimum trials before a grade is shown)
MEASURES = {
    'miss': ('miss_bats_grade', 150, 60),
    'chase': ('chase_grade', 150, 60),
    'steal': ('steal_strikes_grade', 150, 30),
    'gb': ('ground_balls_grade', 100, 40),
    'pop': ('pop_ups_grade', 150, 60),
    'weak': ('weak_contact_grade', 150, 60),
}
MIN_QUALIFIED = 15   # pitches of one type with at least m trials, needed to set that type's SD


def load(season: int) -> pd.DataFrame:
    path = DATA / f'pitches_{season}.parquet'
    if not path.exists():
        sys.exit(f'[subgrades] {path} not found. Run models/src/fetch_pitches.py --season {season} first.')
    cols = ['pitcher', 'pitch_type', 'player_name', 'description', 'zone', 'plate_x', 'plate_z', 'sz_top', 'sz_bot', 'bb_type', 'events',
            'estimated_woba_using_speedangle', 'game_type']
    df = pd.read_parquet(path, columns=cols)
    df = df[(df.game_type == 'R') & df.pitcher.notna() & df.pitch_type.notna()].copy()
    df['pitcher'] = df.pitcher.astype(int)
    return df


def trials_and_successes(df: pd.DataFrame) -> pd.DataFrame:
    """One row per pitch with a 0/1 success and trial flag for each of the six measures."""
    d = df.description
    whiff = d.isin(WHIFF)
    swing = whiff | d.isin(FOUL) | d.str.startswith('hit_into_play', na=False)
    oz = df.zone.isin(OUT_OF_ZONE)
    dx = (df.plate_x.abs() - PLATE_HALF).clip(lower=0)
    dz = np.maximum(df.sz_bot - df.plate_z, df.plate_z - df.sz_top).clip(lower=0)
    dist = np.hypot(dx, dz)
    band_take = oz & (dist > 0) & (dist <= EDGE_BAND) & (d.isin(CALLED_STRIKE) | d.isin(BALL))
    bip = d.str.startswith('hit_into_play', na=False) & df.bb_type.notna() & ~df.events.isin(['sac_bunt', 'sac_bunt_double_play'])
    xw = df.estimated_woba_using_speedangle
    out = pd.DataFrame({'pitcher': df.pitcher, 'pitch_type': df.pitch_type, 'player_name': df.player_name})
    out['miss_n'], out['miss_k'] = swing, whiff
    out['chase_n'], out['chase_k'] = oz, oz & swing
    out['steal_n'], out['steal_k'] = band_take, band_take & d.isin(CALLED_STRIKE)
    out['gb_n'], out['gb_k'] = bip, bip & (df.bb_type == 'ground_ball')
    out['pop_n'], out['pop_k'] = bip, bip & (df.bb_type == 'popup')
    out['weak_n'], out['weak_k'] = bip & xw.notna(), bip & xw.notna() & (xw <= WEAK_XWOBA)
    return out


def grade_from(excess: pd.Series, n: pd.Series, m: int, min_report: int) -> pd.Series:
    """50 + 10 * z (clamped to 20-80) for the rows with at least min_report trials, NaN for the rest. SD is taken over those same rows."""
    q = n >= min_report
    if q.sum() < MIN_QUALIFIED:
        return pd.Series(np.nan, index=excess.index)
    sd = excess[q].std(ddof=0)
    if not sd or np.isnan(sd):
        return pd.Series(np.nan, index=excess.index)
    g = (50 + 10 * excess / sd).clip(20, 80)
    return g.where(q)


def pitch_level(t: pd.DataFrame) -> tuple[pd.DataFrame, dict]:
    sums = t.drop(columns=['player_name']).groupby(['pitcher', 'pitch_type']).sum().reset_index()
    names = t.groupby('pitcher').player_name.first()
    out = sums[['pitcher', 'pitch_type']].copy()
    league: dict = {}
    for key, (col, m, mn) in MEASURES.items():
        n, k = sums[f'{key}_n'].astype(float), sums[f'{key}_k'].astype(float)
        p0 = (k.groupby(sums.pitch_type).transform('sum') / n.groupby(sums.pitch_type).transform('sum')).replace([np.inf, -np.inf], np.nan)
        shrunk = (k + m * p0) / (n + m)
        excess = shrunk - p0
        g = pd.Series(np.nan, index=sums.index)
        for _, idx in sums.groupby('pitch_type').groups.items():
            g.loc[idx] = grade_from(excess.loc[idx], n.loc[idx], m, mn)
        out[col] = g.round(1)
        out[f'{key}_trials'] = n.astype(int)
        league[key] = float((k.sum() / n.sum()))
    out.insert(2, 'player_name', out.pitcher.map(names))
    return out, league


def pitcher_level(t: pd.DataFrame) -> pd.DataFrame:
    sums = t.drop(columns=['player_name']).groupby(['pitcher', 'pitch_type']).sum().reset_index()
    names = t.groupby('pitcher').player_name.first()
    out = pd.DataFrame({'pitcher': sums.pitcher.unique()})
    for key, (col, m, mn) in MEASURES.items():
        n, k = sums[f'{key}_n'].astype(float), sums[f'{key}_k'].astype(float)
        p0 = k.groupby(sums.pitch_type).transform('sum') / n.groupby(sums.pitch_type).transform('sum')
        by = pd.DataFrame({'pitcher': sums.pitcher, 'n': n, 'above': k - n * p0}).groupby('pitcher').sum()
        excess = by.above / (by.n + m)
        out[col] = out.pitcher.map(grade_from(excess, by.n, m, mn).round(1))
        out[f'{key}_trials'] = out.pitcher.map(by.n).astype(int)
    out.insert(1, 'player_name', out.pitcher.map(names))
    return out


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument('--season', type=int, required=True)
    ap.add_argument('--check-season', type=int, default=None, help='an earlier season: print the year-to-year correlation of each sub-grade')
    a = ap.parse_args()

    pitches, league = pitch_level(trials_and_successes(load(a.season)))
    pitchers = pitcher_level(trials_and_successes(load(a.season)))
    REPORTS.mkdir(exist_ok=True)
    p1, p2 = REPORTS / f'stuff_v1.0_{a.season}_subgrades.csv', REPORTS / f'stuff_v1.0_{a.season}_subgrades_pitchers.csv'
    pitches.to_csv(p1, index=False)
    pitchers.to_csv(p2, index=False)

    print(f'[subgrades] {a.season}: {len(pitches)} pitcher-pitch rows, {len(pitchers)} pitchers. League rates (all pitches pooled):')
    for key, v in league.items():
        print(f'  {key:6s} {v:.3f}')
    print('Graded (not blank) pitcher-pitch rows per sub-grade:', {c: int(pitches[c].notna().sum()) for c in GRADES})
    for c in GRADES:
        top = pitches.dropna(subset=[c]).sort_values(c, ascending=False).head(5)
        print(f'\nTop 5 {c}:')
        for _, r in top.iterrows():
            print(f'  {r.player_name:24s} {r.pitch_type:3s} {r[c]:5.1f}')
    if a.check_season:
        prev, _ = pitch_level(trials_and_successes(load(a.check_season)))
        j = pitches.merge(prev, on=['pitcher', 'pitch_type'], suffixes=('', '_prev'))
        print(f'\nYear-to-year correlation {a.check_season} -> {a.season} (same pitcher and pitch, both graded):')
        for key, (c, m, mn) in MEASURES.items():
            jj = j[(j[f'{key}_trials'] >= mn) & (j[f'{key}_trials_prev'] >= mn)].dropna(subset=[c, f'{c}_prev'])
            print(f'  {c:20s} n={len(jj):4d}  r={jj[c].corr(jj[f"{c}_prev"]):.2f}')
    print(f'\nWrote {p1}\nWrote {p2}')
    return 0


if __name__ == '__main__':
    sys.exit(main())
