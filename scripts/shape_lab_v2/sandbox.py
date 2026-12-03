"""
scripts/shape_lab_v2/sandbox.py

Shape Lab v2, step 7: a realistic "what if he moved this pitch" map. For each featured pitcher x pitch class (50+ pitches):
  1. Comparable arms: the 30 pitchers nearest to him on primary-fastball speed, arm angle, release height and extension
     (each standardised across pitchers), among those who threw 50+ of the same class that season.
  2. Reachable region: a 2D Gaussian kernel density over those 30 pitchers' pitches of this class in movement space (arm-side
     horizontal break x induced vertical break); the region is the set of grid cells holding the densest 90% of it.
  3. Grade over a 1-inch grid of movement, from the "in his arsenal" surrogate (train.py), holding everything else at his medians
     for the pitch, with the park and weather neutral and his batter-side mix. Moving the break also moves what follows from it:
     the spin direction is re-derived from the new movement plus his own axis gap (seam-shifted wake held), and the gaps to his
     fastball are recomputed (for his primary fastball they stay at zero, since the reference moves with it).
  4. Best reachable shape: the highest-graded cell inside the region, its grade gain over his current shape, and the change.
Writes cache/sandbox_{season}.json. Nothing goes to Supabase. All movement is ARM-SIDE positive here; export.py flips it to
the catcher's view for drawing.

Usage:
    venv-shape/bin/python scripts/shape_lab_v2/sandbox.py --season 2026 --pitchers 694973 666200 669373
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

import lightgbm as lgb
import numpy as np
import pandas as pd
from scipy.stats import gaussian_kde

sys.path.insert(0, str(Path(__file__).resolve().parent))
from explain import FEATURED  # noqa: E402
from fetch import CACHE  # noqa: E402
from train import STUFF, load  # noqa: E402

NEIGHBOURS = 30
MIN_CLASS = 50
MASS = 0.90
PROFILE = ['fb_speed', 'arm_angle', 'release_height', 'release_extension']


def profiles(df: pd.DataFrame) -> pd.DataFrame:
    return df.groupby('pitcher')[PROFILE].mean().dropna()


def neighbours(pid: int, cls: str, df: pd.DataFrame, prof: pd.DataFrame) -> list[int]:
    n = df[df.our_class == cls].groupby('pitcher').size()
    pool = prof.loc[prof.index.intersection(n[n >= MIN_CLASS].index).difference([pid])]
    z = (pool - prof.mean()) / prof.std()
    me = (prof.loc[pid] - prof.mean()) / prof.std()
    return list(((z - me) ** 2).sum(axis=1).nsmallest(NEIGHBOURS).index)


def region(pts: np.ndarray, H: np.ndarray, V: np.ndarray) -> np.ndarray:
    kde = gaussian_kde(pts.T)
    d = kde(np.vstack([H.ravel(), V.ravel()])).reshape(H.shape)
    order = np.sort(d.ravel())[::-1]
    cut = order[np.searchsorted(np.cumsum(order) / order.sum(), MASS)]
    return d >= cut


def sandbox(pid: int, cls: str, df: pd.DataFrame, prof: pd.DataFrame, booster: lgb.Booster, meta: dict) -> dict | None:
    g = df[(df.pitcher == pid) & (df.our_class == cls)]
    if len(g) < MIN_CLASS:
        return None
    nb = neighbours(pid, cls, df, prof)
    pts = df[df.pitcher.isin(nb) & (df.our_class == cls)][['hb_arm_in', 'ivb_in']].dropna()
    if len(pts) > 8000:
        pts = pts.sample(8000, random_state=5)
    me = g[STUFF].median()
    cur = (float(me.hb_arm_in), float(me.ivb_in))
    lo_h, hi_h = np.floor(min(pts.hb_arm_in.quantile(0.01), cur[0]) - 5), np.ceil(max(pts.hb_arm_in.quantile(0.99), cur[0]) + 5)
    lo_v, hi_v = np.floor(min(pts.ivb_in.quantile(0.01), cur[1]) - 5), np.ceil(max(pts.ivb_in.quantile(0.99), cur[1]) + 5)
    hs, vs = np.arange(lo_h, hi_h + 1), np.arange(lo_v, hi_v + 1)
    H, V = np.meshgrid(hs, vs)          # rows = vertical break, columns = horizontal break
    mask = region(pts.to_numpy(), H, V)

    base = me.copy()
    for k, v in meta['neutral_env'].items():
        base[k] = v
    fb = g[['fb_ivb', 'fb_hb']].median()
    is_fb = cls in ('FF', 'SI', 'FC') and abs(me.d_ivb) + abs(me.d_hb) < 3

    def grid_rows(hb: np.ndarray, ivb: np.ndarray) -> pd.DataFrame:
        x = pd.DataFrame([base.to_numpy()] * len(hb), columns=STUFF)
        x['hb_arm_in'], x['ivb_in'] = hb, ivb
        x['spin_axis_m'] = (180 + np.degrees(np.arctan2(hb, ivb)) + me.axis_dev_arm) % 360
        if is_fb:
            x['d_ivb'], x['d_hb'], x['d_angle'] = 0.0, 0.0, 0.0
        else:
            x['d_ivb'], x['d_hb'] = ivb - fb.fb_ivb, hb - fb.fb_hb
            a1, a0 = np.arctan2(ivb, hb), np.arctan2(fb.fb_ivb, fb.fb_hb)
            x['d_angle'] = np.degrees(np.abs(((a1 - a0) + np.pi) % (2 * np.pi) - np.pi))
        return x

    share_same = float(g.same_side.mean())

    def grade(hb: np.ndarray, ivb: np.ndarray) -> np.ndarray:
        x = grid_rows(hb, ivb)
        p = share_same * booster.predict(x.assign(same_side=1)) + (1 - share_same) * booster.predict(x.assign(same_side=0))
        return 100 - 10 * (p - meta['mu']) / meta['sd']

    G = grade(H.ravel().astype(float), V.ravel().astype(float)).reshape(H.shape)
    now = float(grade(np.array([cur[0]]), np.array([cur[1]]))[0])
    gi = np.where(mask, G, -np.inf)
    r, c = np.unravel_index(int(np.argmax(gi)), G.shape)
    best = (float(hs[c]), float(vs[r]), float(G[r, c]))
    inside = bool(mask[np.argmin(np.abs(vs - cur[1])), np.argmin(np.abs(hs - cur[0]))])
    return {
        'n': int(len(g)), 'neighbours': [int(x) for x in nb], 'neighbour_names': df[df.pitcher.isin(nb)].groupby('pitcher').player_name.first().reindex(nb).tolist(),
        'region_pitches': int(len(pts)), 'hb': hs.tolist(), 'ivb': vs.tolist(), 'grade': np.round(G, 2).tolist(), 'mask': mask.astype(int).tolist(),
        'current': {'hb': cur[0], 'ivb': cur[1], 'grade': now, 'inside_region': inside},
        'best': {'hb': best[0], 'ivb': best[1], 'grade': best[2], 'gain': best[2] - now, 'd_hb': best[0] - cur[0], 'd_ivb': best[1] - cur[1]},
        'held': {'speed': float(me.release_speed), 'spin_rate': float(me.release_spin_rate), 'axis_gap': float(me.axis_dev_arm), 'same_side_share': share_same},
        'primary_fastball': bool(is_fb),
    }


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument('--season', type=int, default=2026)
    ap.add_argument('--pitchers', type=int, nargs='+', default=FEATURED)
    a = ap.parse_args()
    meta = json.loads((CACHE / 'train_meta.json').read_text())
    booster = lgb.Booster(model_file=str(CACHE / 'models' / 'sur_full.txt'))
    df = load(a.season)
    df = df[df.class_src.isin(['gmm', 'savant_small_sample', 'savant_mixed_component', 'savant_small_component'])]
    prof = profiles(df)
    out = {'season': a.season, 'pitchers': {}}
    for pid in a.pitchers:
        name = df[df.pitcher == pid].player_name.iloc[0]
        res = {}
        for cls in df[df.pitcher == pid].our_class.value_counts().index:
            s = sandbox(pid, cls, df, prof, booster, meta)
            if s is None:
                continue
            res[cls] = s
            b, c = s['best'], s['current']
            print(f"{name:16s} {cls}: now {c['grade']:.1f} at ({c['hb']:+.1f} arm-side, {c['ivb']:+.1f} ride){'' if c['inside_region'] else ' OUTSIDE region'}"
                  f" → best reachable {b['grade']:.1f} at ({b['hb']:+.0f}, {b['ivb']:+.0f}), gain {b['gain']:+.1f}; comps e.g. {', '.join(s['neighbour_names'][:3])}")
        out['pitchers'][str(pid)] = res
    (CACHE / f'sandbox_{a.season}.json').write_text(json.dumps(out))
    return 0


if __name__ == '__main__':
    sys.exit(main())
