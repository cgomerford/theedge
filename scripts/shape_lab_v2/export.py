"""
scripts/shape_lab_v2/export.py

Shape Lab v2, step 8: gather every output of steps 1-7 into ONE JSON (cache/shape_lab_v2.json) and inline it into the mockup,
mockups/shape-lab-v2.html, between the markers <!--DATA--> and <!--/DATA-->, so the page opens by double-clicking with no server
and no CDN. Nothing goes to Supabase (that waits for George's approval of the mockup).

Movement is exported in the CATCHER'S VIEW (+x toward first base), the frame every movement chart on the page is labelled with.

Usage:
    venv-shape/bin/python scripts/shape_lab_v2/export.py --season 2026 --pitchers 694973 666200 669373
"""

from __future__ import annotations

import argparse
import base64
import json
import re
import sys
from pathlib import Path

import numpy as np
import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parent))
from explain import FEATURED  # noqa: E402
from fetch import CACHE  # noqa: E402
from train import load  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
MOCKUP = ROOT / 'mockups' / 'shape-lab-v2.html'
FONTS = ROOT / 'src' / 'lib' / 'postgame' / 'cards' / 'fonts'
MIN_LEAGUE = 50          # pitcher-classes in the league percentile pools and leaderboards
LEADER_MIN = 200
POINTS = 1500
NAMES = {'FF': 'Four-seam', 'SI': 'Sinker', 'FC': 'Cutter', 'SL': 'Slider', 'ST': 'Sweeper', 'CU': 'Curveball', 'CH': 'Changeup',
         'FS': 'Splitter', 'SV': 'Slurve'}
FEATS = [  # column, label, unit, decimals
    ('release_speed', 'Speed', 'mph', 1), ('ivb_in', 'Induced vertical break', 'in', 1), ('hb_arm_in', 'Horizontal break (arm side +)', 'in', 1),
    ('vaa', 'Vertical approach angle', '°', 2), ('vaa_adj', 'Approach angle for its height', '°', 2), ('haa_arm', 'Horizontal approach angle (arm side +)', '°', 2),
    ('release_height', 'Release height', 'ft', 2), ('release_side_arm', 'Release width (arm side +)', 'ft', 2), ('release_extension', 'Extension', 'ft', 2),
    ('arm_angle', 'Arm angle', '°', 1), ('release_spin_rate', 'Spin rate', 'rpm', 0), ('axis_dev_arm', 'Axis gap: observed − movement-inferred', '°', 1),
    ('spin_eff', 'Spin efficiency', '%', 0), ('d_speed', 'Speed gap to his fastball', 'mph', 1), ('d_angle', 'Direction gap to his fastball', '°', 0),
]


def full_name(s: str) -> str:
    last, _, first = s.partition(', ')
    return f'{first} {last}'.strip()


def clock(axis_deg: float) -> str:
    """Savant spin axis (180 = 12:00, pure backspin) to a clock face, rounded to 15 minutes"""
    h = (axis_deg / 30 + 6) % 12
    hh, mm = int(h), int(round((h - int(h)) * 4)) * 15
    if mm == 60:
        hh, mm = hh + 1, 0
    return f'{hh % 12 or 12}:{mm:02d}'


def circ_mean(deg: pd.Series) -> float:
    r = np.radians(deg.dropna())
    return float(np.degrees(np.arctan2(np.sin(r).mean(), np.cos(r).mean())) % 360)


def rnd(x, d=2):
    if isinstance(x, float):
        return None if np.isnan(x) else round(x, d)
    if isinstance(x, dict):
        return {k: rnd(v, d) for k, v in x.items()}
    if isinstance(x, list):
        return [rnd(v, d) for v in x]
    return x


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument('--season', type=int, default=2026)
    ap.add_argument('--pitchers', type=int, nargs='+', default=FEATURED)
    a = ap.parse_args()
    y = a.season
    meta = json.loads((CACHE / 'train_meta.json').read_text())
    rel = json.loads((CACHE / 'reliability.json').read_text())
    val = json.loads((CACHE / 'validation.json').read_text())
    expl = json.loads((CACHE / f'explain_{y}.json').read_text())
    sand = json.loads((CACHE / f'sandbox_{y}.json').read_text())
    cls_sum = {s: json.loads((CACHE / f'classes_{s}_summary.json').read_text()) for s in (meta['train'], meta['test'])}
    grades = pd.read_parquet(CACHE / f'grades_{y}.parquet')
    grades_prev = pd.read_parquet(CACHE / f"grades_{meta['train']}.parquet")
    df = load(y)
    fade_n = rel['fade_n']

    pc = df.groupby(['pitcher', 'our_class'])[[f for f, *_ in FEATS]].mean()
    pc['n'] = df.groupby(['pitcher', 'our_class']).size()
    pool = pc[pc.n >= MIN_LEAGUE]

    league_leaders = {}
    for cls, g in grades[(grades.n >= LEADER_MIN)].groupby('our_class'):
        if len(g) < 10:
            continue
        top = g.sort_values('shrunk', ascending=False).head(8)
        league_leaders[cls] = {'pool': int(len(g)), 'rows': [{'name': full_name(r.player_name), 'hand': r.p_throws, 'n': int(r.n), 'grade': round(r.shrunk, 1),
                                                              'lo': round(r.ci_lo, 1), 'hi': round(r.ci_hi, 1)} for r in top.itertuples()]}

    pitchers = []
    for pid in a.pitchers:
        g = df[df.pitcher == pid]
        if g.empty:
            print(f'[main] {pid}: no {y} pitches')
            continue
        hand = g.p_throws.iloc[0]
        h = -1 if hand == 'R' else 1                  # catcher's-view x = h x arm-side value
        gr = grades[grades.pitcher == pid].sort_values('n', ascending=False)
        prev = grades_prev[grades_prev.pitcher == pid].set_index('our_class')
        classes = []
        for r in gr.itertuples():
            cls = r.our_class
            sub = g[g.our_class == cls]
            feats = []
            for col, lab, unit, dec in FEATS:
                v = float(sub[col].mean()) if sub[col].notna().any() else None
                pool_c = pool.xs(cls, level='our_class')[col].dropna() if cls in pool.index.get_level_values('our_class') else pd.Series(dtype=float)
                pct = None if v is None or len(pool_c) < 10 else round(float((pool_c < v).mean() * 100))
                if col == 'spin_eff' and v is not None:
                    v *= 100
                feats.append({'key': col, 'label': lab, 'unit': unit, 'dec': dec, 'value': v, 'pct': pct, 'pool': int(len(pool_c))})
            actual_axis = circ_mean(sub.spin_axis_m if hand == 'R' else 360 - sub.spin_axis_m)
            ex = expl['pitchers'].get(str(pid), {}).get(cls)
            sb = sand['pitchers'].get(str(pid), {}).get(cls)
            if sb:
                sb = {**sb, 'hb_cv': [h * v for v in sb['hb']], 'current_cv': h * sb['current']['hb'], 'best_cv': h * sb['best']['hb']}
            classes.append({
                'cls': cls, 'name': NAMES.get(cls, cls), 'n': int(r.n), 'usage': r.usage, 'grade': r.grade, 'lo': r.ci_lo, 'hi': r.ci_hi,
                'shrunk': r.shrunk, 'faded': bool(r.n < fade_n), 'alone': r.grade_alone, 'arsenal': r.grade_sur,
                'same': {'grade': r.same_grade, 'n': r.same_n}, 'opp': {'grade': r.opp_grade, 'n': r.opp_n}, 'env_effect': r.env_effect,
                'parts': {'whiff': r.pts_whiff, 'contact': r.pts_contact, 'called': r.pts_called, 'ball': r.pts_ball},
                'whiff_rate': r.whiff_rate, 'swings': r.swings, 'rv100': r.rv100,
                'prev': None if cls not in prev.index else {'grade': float(prev.loc[cls, 'shrunk']), 'n': int(prev.loc[cls, 'n'])},
                'features': feats, 'clock': clock(actual_axis), 'axis': actual_axis,
                'temp': float(sub.temp_f.mean()), 'elev': float(sub.elevation_ft.mean()),
                'drivers': ex, 'sandbox': sb,
            })
        pts = g.sample(min(POINTS, len(g)), random_state=2)
        flows = g[g.relabelled].groupby(['savant_class', 'our_class']).size().sort_values(ascending=False)
        pitchers.append({
            'id': int(pid), 'name': full_name(g.player_name.iloc[0]), 'hand': hand, 'n': int(len(g)),
            'n_prev': int(grades_prev[grades_prev.pitcher == pid].n.sum()), 'classes': classes,
            'points': [[round(h * a_, 1), round(b_, 1), c_, s_, int(rl)] for a_, b_, c_, s_, rl in
                       zip(pts.hb_arm_in, pts.ivb_in, pts.our_class, pts.savant_class, pts.relabelled)],
            'points_n': int(len(pts)), 'relabelled': int(g.relabelled.sum()),
            'flows': [{'savant': s, 'ours': o, 'n': int(n)} for (s, o), n in flows.items()],
            'class_src': {k: int(v) for k, v in g.class_src.value_counts().items()},
        })
        print(f"{pitchers[-1]['name']}: {len(classes)} classes, {len(g):,} pitches, {pitchers[-1]['relabelled']} relabelled")

    m = meta['metrics']
    out = {
        'season': y, 'train': meta['train'], 'test': meta['test'], 'generated': pd.Timestamp.now().strftime('%Y-%m-%d'),
        'pitchers': pitchers, 'names': NAMES,
        'model': {
            'calibration': {k: m[k] for k in ('swing', 'whiff', 'foul', 'called')}, 'bip': m['bip'],
            'surrogate_r2': m['sur_full']['r2_vs_composite_test'], 'surrogate_alone_r2': m['sur_alone']['r2_vs_composite_test'],
            'count_values': meta['count_values'], 'trees': meta['trees'], 'neutral_env': meta['neutral_env'], 'mu': meta['mu'], 'sd': meta['sd'],
        },
        'reliability': rel, 'validation': val, 'classes': cls_sum, 'leaders': league_leaders,
        'importance': expl['league_importance'], 'pitches': {'train': cls_sum[meta['train']]['pitches_clustered'], 'test': int(len(df))},
    }
    out = rnd(out, 4)
    text = json.dumps(out, separators=(',', ':'), allow_nan=False)
    (CACHE / 'shape_lab_v2.json').write_text(text)
    html = MOCKUP.read_text()
    block = f'<!--DATA--><script id="data" type="application/json">{text}</script><!--/DATA-->'
    new, k = re.subn(r'<!--DATA-->.*?<!--/DATA-->', lambda _: block, html, flags=re.S)
    if k != 1:
        print(f'[main] {MOCKUP.name}: expected one <!--DATA--> marker, found {k}; JSON written to cache only')
        return 1
    # Red Hat Display embedded from the repo's bundled static TTFs, so the page needs no font CDN
    faces = ''.join(
        f"@font-face{{font-family:'Red Hat Display';font-weight:{w};font-style:normal;src:url(data:font/ttf;base64,"
        f"{base64.b64encode((FONTS / f'RedHatDisplay-{w}.ttf').read_bytes()).decode()}) format('truetype')}}" for w in (400, 700, 800))
    new, k = re.subn(r'<!--FONTS-->.*?<!--/FONTS-->', lambda _: f'<!--FONTS--><style>{faces}</style><!--/FONTS-->', new, flags=re.S)
    if k != 1:
        print(f'[main] {MOCKUP.name}: expected one <!--FONTS--> marker, found {k}')
        return 1
    MOCKUP.write_text(new)
    print(f'export: {len(text) / 1e3:,.0f} KB of JSON inlined into {MOCKUP.relative_to(ROOT)} ({len(new) / 1e3:,.0f} KB total)')
    return 0


if __name__ == '__main__':
    sys.exit(main())
