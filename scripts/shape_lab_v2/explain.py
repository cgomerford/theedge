"""
scripts/shape_lab_v2/explain.py

Shape Lab v2, step 6: why each grade is what it is. TreeSHAP values (LightGBM's built-in pred_contrib, which computes exact
SHAP values for a tree model) on the "in his arsenal" surrogate (train.py), per pitch, averaged per pitcher x our pitch class,
converted to grade points (10 points = one pitch-level sd). For each pitch the drivers sum, with the league-average baseline,
to the surrogate's grade; the surrogate reproduces the five-model composite with the R² printed by train.py.
Writes cache/explain_{season}.json. Nothing goes to Supabase.

Usage:
    venv-shape/bin/python scripts/shape_lab_v2/explain.py --season 2026 --pitchers 694973 666200 669373
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

import lightgbm as lgb
import numpy as np
import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parent))
from fetch import CACHE  # noqa: E402
from train import STUFF, load  # noqa: E402

LABEL = {
    'release_speed': 'speed', 'release_height': 'release height', 'release_side_arm': 'release width', 'release_extension': 'extension',
    'arm_angle': 'arm angle', 'release_spin_rate': 'spin rate', 'spin_axis_m': 'spin direction', 'axis_dev_arm': 'seam-shifted wake (axis gap)',
    'spin_eff': 'spin efficiency', 'ivb_in': 'ride (vertical break)', 'hb_arm_in': 'horizontal break', 'vaa_adj': 'approach angle for its height',
    'haa_adj': 'horizontal approach angle', 'same_side': 'batter side mix', 'elevation_ft': 'park elevation', 'temp_f': 'temperature',
    'roof_closed': 'roof', 'd_speed': 'speed gap to his fastball', 'd_ivb': 'ride gap to his fastball', 'd_hb': 'break gap to his fastball',
    'd_angle': 'direction gap to his fastball',
}
FEATURED = [694973, 666200, 669373]


def contributions(df: pd.DataFrame, booster: lgb.Booster, sd: float) -> tuple[pd.DataFrame, float]:
    c = booster.predict(df[STUFF], pred_contrib=True)
    pts = pd.DataFrame(-10 * c[:, :-1] / sd, columns=STUFF, index=df.index)
    return pts, float(c[0, -1])


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument('--season', type=int, default=2026)
    ap.add_argument('--pitchers', type=int, nargs='+', default=FEATURED)
    a = ap.parse_args()
    meta = json.loads((CACHE / 'train_meta.json').read_text())
    sd, mu = meta['sd'], meta['mu']
    booster = lgb.Booster(model_file=str(CACHE / 'models' / 'sur_full.txt'))
    df = load(a.season)
    out = {'season': a.season, 'labels': LABEL, 'pitchers': {}}
    sample = df.sample(60_000, random_state=3)
    lp, base = contributions(sample, booster, sd)
    out['base_grade'] = 100 - 10 * (base - mu) / sd
    out['league_importance'] = {LABEL[k]: float(v) for k, v in lp.abs().mean().sort_values(ascending=False).items()}
    print(f'league-average baseline grade {out["base_grade"]:.1f}; mean |points| per pitch, top 8 inputs (n = 60,000 pitches):')
    for k, v in list(out['league_importance'].items())[:8]:
        print(f'  {k:32s} {v:.2f}')
    for pid in a.pitchers:
        g = df[df.pitcher == pid]
        if g.empty:
            print(f'[main] pitcher {pid}: no {a.season} pitches')
            continue
        pts, _ = contributions(g, booster, sd)
        res = {}
        for cls, idx in g.groupby('our_class').groups.items():
            if len(idx) < 20:
                continue
            m = pts.loc[idx].mean().sort_values(key=np.abs, ascending=False)
            top = [{'feature': k, 'label': LABEL[k], 'points': float(v)} for k, v in m.head(4).items()]
            res[cls] = {'n': int(len(idx)), 'top': top, 'other': float(m.iloc[4:].sum()), 'total': float(m.sum()),
                        'all': {k: float(v) for k, v in m.items()}}
        out['pitchers'][str(pid)] = res
        print(f"\n{g.player_name.iloc[0]} ({a.season}, n = {len(g):,}):")
        for cls, r in sorted(res.items(), key=lambda kv: -kv[1]['n']):
            print(f"  {cls} (n = {r['n']:,}): " + ', '.join(f"{t['points']:+.1f} from {t['label']}" for t in r['top']) + f"; other inputs {r['other']:+.1f}")
    (CACHE / f'explain_{a.season}.json').write_text(json.dumps(out, indent=1))
    return 0


if __name__ == '__main__':
    sys.exit(main())
