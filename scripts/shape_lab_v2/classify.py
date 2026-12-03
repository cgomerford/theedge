"""
scripts/shape_lab_v2/classify.py

Shape Lab v2, step 3: our own pitch classes, per pitcher and season. Reads cache/features_{season}.parquet and writes
cache/classes_{season}.parquet (one row per pitch: our_class, cluster, posterior, savant_class, relabelled) and
cache/classes_{season}_summary.json (how often we disagree with Savant, and in which direction). Nothing goes to Supabase.

Method
  For each pitcher with at least MIN_PITCHES pitches in the season, fit Gaussian mixtures (full covariance) with k = 1 .. K_MAX
  components on five standardised inputs: speed, induced vertical break, arm-side horizontal break and the spin axis as
  (sin, cos), so 359 deg and 1 deg sit next to each other; the two axis terms are scaled by 1/sqrt(2) so the axis counts as
  one input, not two. k is chosen by BIC (fit quality with a penalty per extra component). A component holding under
  MIN_SHARE of his pitches is a sliver, not a pitch: its pitches keep Savant's label (savant_small_component) and are not
  counted either way. A component where no single Savant label holds MIN_PURITY (70%) of its pitches is a mixed group that
  can't name its pitches (Skenes 2025: his curveballs, short sliders and sweeper shared one, and the majority name "sweeper" put
  curveball-shaped pitches under it): those keep Savant's label (savant_mixed_component) and count as unresolved, not as
  agreements or disagreements. (Rejecting every fit that had a sliver, the first approach, forced Skubal down to 3 components and
  merged his four-seamer with his sinker, so it was dropped.)
  Inputs are standardised with the LEAGUE spread of each input, not the pitcher's own, so a one-pitch reliever isn't stretched.
  Each component is named by the Savant label most of its pitches carry (Savant's tags come from MLB's per-pitch classifier,
  so they are a sound source of names), with one shape check on top, the slider / sweeper line:
    a component named SL whose mean arm-side break is <= -10 in becomes ST; one named ST with mean break > -5 in becomes SL.
    (2025 data: 90% of Savant sweepers break past -7.4 in to the glove side and 90% of sliders short of it; the thresholds sit
    well beyond that line on either side, so only clear cases move.)
  Two components with the same name merge into one class (for example two four-seamers either side of a mid-season tweak).
  A pitch is RELABELLED when our class differs from its own Savant tag: either the pitch sits in a shape group Savant mostly
  calls something else (an odd tag inside a blob), or its whole group crossed the slider / sweeper line.
  Pitchers under MIN_PITCHES keep Savant's label (savant_small_sample) and are not counted as agreements or disagreements.
  (A first version named components by fixed speed / break / spin thresholds and relabelled 21% of pitches, mostly sinkers with
  11+ in of ride and low-spin changeups: the rules were too crude, so they were dropped.)
Comparison with Savant: KC and CS count as CU, FA as FF, FO as FS, SC as CH; SV (slurve) agrees with SL, ST or CU.

Usage:
    venv-shape/bin/python scripts/shape_lab_v2/classify.py --seasons 2025 2026
"""

from __future__ import annotations

import argparse
import json
import sys
import time
import warnings
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.mixture import GaussianMixture

sys.path.insert(0, str(Path(__file__).resolve().parent))
from fetch import CACHE  # noqa: E402

MIN_PITCHES = 200
MIN_SHARE = 0.02
MIN_PURITY = 0.70
K_MAX = 10
INPUTS = ['release_speed', 'ivb_in', 'hb_arm_in', 'axis_sin', 'axis_cos']
SAVANT_MAP = {'KC': 'CU', 'CS': 'CU', 'FA': 'FF', 'FO': 'FS', 'SC': 'CH'}
NAMES = {'FF': 'Four-seam', 'SI': 'Sinker', 'FC': 'Cutter', 'SL': 'Slider', 'ST': 'Sweeper', 'CU': 'Curveball', 'CH': 'Changeup', 'FS': 'Splitter'}


SWEEP_IN, SLIDE_IN = -10.0, -5.0


def name_component(majority: str, hb: float) -> str:
    if majority == 'SL' and hb <= SWEEP_IN:
        return 'ST'
    if majority == 'ST' and hb > SLIDE_IN:
        return 'SL'
    return majority


def agrees(ours: str, savant: str) -> bool:
    s = SAVANT_MAP.get(savant, savant)
    return ours in ('SV', 'SL', 'ST', 'CU') if s == 'SV' else ours == s


def fit_pitcher(X: np.ndarray, seed: int = 7) -> tuple[GaussianMixture, int]:
    best, best_bic = None, np.inf
    for k in range(1, min(K_MAX, len(X) // 50) + 1):
        gm = GaussianMixture(k, covariance_type='full', n_init=2, random_state=seed, reg_covar=1e-4).fit(X)
        bic = gm.bic(X)
        if bic < best_bic:
            best, best_bic = gm, bic
    return best, best.n_components


def classify(df: pd.DataFrame) -> tuple[pd.DataFrame, dict]:
    df = df.assign(axis_sin=np.sin(np.radians(df.spin_axis_m)), axis_cos=np.cos(np.radians(df.spin_axis_m)))
    scale = df[INPUTS].std()
    w = np.array([1, 1, 1, 2 ** -0.5, 2 ** -0.5])
    out = pd.DataFrame({'game_pk': df.game_pk, 'at_bat_number': df.at_bat_number, 'pitch_number': df.pitch_number, 'pitcher': df.pitcher,
                        'savant_class': df.pitch_type.map(lambda t: SAVANT_MAP.get(t, t)), 'our_class': df.pitch_type.map(lambda t: SAVANT_MAP.get(t, t)),
                        'cluster': -1, 'posterior': np.nan, 'class_src': 'savant_small_sample'})
    ks, t0 = {}, time.time()
    groups = [(p, g) for p, g in df.groupby('pitcher')]
    for i, (pid, g) in enumerate(groups):
        g = g.dropna(subset=INPUTS)
        if len(g) < MIN_PITCHES:
            continue
        X = (g[INPUTS].to_numpy() / scale.to_numpy()) * w
        with warnings.catch_warnings():
            warnings.simplefilter('ignore')
            gm, k = fit_pitcher(X)
        lab, post = gm.predict(X), gm.predict_proba(X).max(axis=1)
        gl = g.assign(c=lab, s=out.loc[g.index, 'savant_class'])
        stats = gl.groupby('c').agg(hb=('hb_arm_in', 'mean'), majority=('s', lambda x: x.value_counts().index[0]),
                                    purity=('s', lambda x: x.value_counts(normalize=True).iloc[0]))
        names = {c: name_component(r.majority, r.hb) for c, r in stats.iterrows()}
        share = pd.Series(lab).value_counts(normalize=True)
        big = np.array([share[c] >= MIN_SHARE for c in lab])     # a sliver component is not a pitch: its pitches keep Savant's label
        pure = np.array([stats.purity[c] >= MIN_PURITY for c in lab])   # a mixed component can't name its pitches: they keep Savant's
        ok = big & pure
        out.loc[g.index[ok], 'our_class'] = [names[c] for c in lab[ok]]
        out.loc[g.index, 'cluster'] = lab
        out.loc[g.index, 'posterior'] = post
        out.loc[g.index[ok], 'class_src'] = 'gmm'
        out.loc[g.index[big & ~pure], 'class_src'] = 'savant_mixed_component'
        out.loc[g.index[~big], 'class_src'] = 'savant_small_component'
        ks[int(pid)] = k
        if (i + 1) % 200 == 0:
            print(f'  {i + 1}/{len(groups)} pitchers, {time.time() - t0:,.0f}s', flush=True)
    out['relabelled'] = [(src == 'gmm') and not agrees(o, s) for o, s, src in zip(out.our_class, df.pitch_type, out.class_src)]
    g = out[out.class_src == 'gmm']
    flows = g[g.relabelled].groupby(['savant_class', 'our_class']).size().sort_values(ascending=False)
    summary = {
        'pitchers_clustered': int(g.pitcher.nunique()), 'pitchers_savant_only': int(out[out.class_src == 'savant_small_sample'].pitcher.nunique()),
        'pitches_by_source': {k: int(v) for k, v in out.class_src.value_counts().items()},
        'pitches_clustered': int(len(g)), 'pitches_relabelled': int(g.relabelled.sum()), 'share_relabelled': float(g.relabelled.mean()),
        'low_posterior_share': float((g.posterior < 0.6).mean()),
        'k_distribution': {int(k): int(n) for k, n in pd.Series(ks).value_counts().sort_index().items()},
        'top_flows': [{'savant': s, 'ours': o, 'n': int(n)} for (s, o), n in flows.head(15).items()],
        'rules': {'min_pitches': MIN_PITCHES, 'min_share': MIN_SHARE, 'min_purity': MIN_PURITY, 'k_max': K_MAX, 'sweeper_if_hb_le': SWEEP_IN, 'slider_if_hb_gt': SLIDE_IN},
        'group_moves': {'SL→ST': int(((g.savant_class == 'SL') & (g.our_class == 'ST')).sum()), 'ST→SL': int(((g.savant_class == 'ST') & (g.our_class == 'SL')).sum())},
    }
    return out, summary


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument('--seasons', type=int, nargs='+', default=[2025, 2026])
    a = ap.parse_args()
    for y in a.seasons:
        p = CACHE / f'features_{y}.parquet'
        if not p.exists():
            print(f'[main] {y}: {p.name} missing; run features.py first')
            return 1
        df = pd.read_parquet(p)
        print(f'== {y}: {len(df):,} pitches, {df.pitcher.nunique():,} pitchers')
        out, s = classify(df)
        out.to_parquet(CACHE / f'classes_{y}.parquet', index=False)
        (CACHE / f'classes_{y}_summary.json').write_text(json.dumps(s, indent=1))
        print(f"  clustered {s['pitchers_clustered']:,} pitchers ({s['pitches_clustered']:,} pitches); {s['pitchers_savant_only']:,} under {MIN_PITCHES} pitches keep Savant's label")
        print(f"  pitches by label source: {s['pitches_by_source']}")
        print(f"  relabelled {s['pitches_relabelled']:,} pitches ({s['share_relabelled']:.1%}); posterior < 0.6 on {s['low_posterior_share']:.1%}")
        print(f"  components chosen (k: pitchers): {s['k_distribution']}")
        print('  biggest relabel flows (Savant → ours):')
        for f in s['top_flows']:
            print(f"    {f['savant']:>3} → {f['ours']:<3} {f['n']:>7,}")
    return 0


if __name__ == '__main__':
    sys.exit(main())
