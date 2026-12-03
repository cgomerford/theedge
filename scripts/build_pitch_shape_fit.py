"""
scripts/build_pitch_shape_fit.py

Builds the like-for-like baseline for the Pitch Shape Lab (migration 20261113100000_pitch_shape_fit.sql).

TABLE OWNERSHIP: this script (via .github/workflows/shape-fit.yml) is the ONLY writer of pitch_shape_expected_movement
and pitch_shape_pitch_fit. It only READS pitch_shape_pitcher (writer: build_pitch_shape_pitcher.py, Wednesdays) and
pitch_shape_results_pitcher (writer: build_pitch_shape_results.py, Saturdays), so it runs after both (Sunday).

WHAT IT DOES (Phase 1)
 1. Expected movement: for each season x pitch type x hand, a pitch-weighted least-squares fit of average ride (IVB)
    and run (HB, arm-side positive) on arm angle and velocity across pitchers. Stored per fit (the one model) and used
    to give each pitcher-pitch ride and run versus what his arm angle and velocity predict.
 2. Matched cohort: the baseline for a pitcher's pitch is every OTHER pitcher's same pitch (same type, same hand, all
    stored seasons) whose average ride/run, velocity AND arm angle sit inside a band of his. When the cohort is under the
    minimum sample the bands widen in the fixed order below (LADDER) and the level used is recorded; if no level reaches the
    minimum the baseline is NULL (no silent fallback).
 3. shape_saved = league runs100 - cohort runs100 (runs saved per 100 pitches, positive is better for the pitcher), the
    same units and sign as the lab. gap = own_saved - shape_saved. score = percentile of shape_saved within season, type, hand.
    The old ride/run-only cohort is computed from the same rows (old_*) so the two baselines compare like for like.
 Descriptive: it says what pitches like his have produced, not what will happen.

LEVELS: this version covers MLB (pitch_shape_pitcher). The minor-league tables (pitch_shape_pitcher_milb, written by the
manual importer) are separate and are not read here; Triple-A, FSL, Spring Training and AFL stay on the old baseline until
their own pass. Where arm angle is missing for a row the arm-angle band and the arm-angle term are skipped for that row
and has_slot = false is recorded.

USAGE
  python3 scripts/build_pitch_shape_fit.py                      # dry run: computes, prints a sanity sample and summary, writes nothing
  python3 scripts/build_pitch_shape_fit.py --pitcher Gallen     # also print every pitch of pitchers whose name contains this
  python3 scripts/build_pitch_shape_fit.py --write              # prints the sample, waits 10 seconds (abort window), then upserts
Python 3.9: run with `from __future__ import annotations`.
"""
from __future__ import annotations

import argparse
import os
import sys
import time

import numpy as np
import pandas as pd
import requests

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import pitch_shape_location as loc

# The documented widening order. Each step changes ONE thing from the step before it, so the level number says what was loosened.
# (ride/run half-window in inches, velocity half-band in mph, arm-angle half-band in degrees)
LADDER = [
    (1.0, 1.5, 5.0),    # 0 tightest: the old +/-1 in ride/run window, plus velocity within 1.5 mph and arm angle within 5 degrees
    (1.0, 2.5, 5.0),    # 1 velocity widened to 2.5 mph
    (1.0, 2.5, 8.0),    # 2 arm angle widened to 8 degrees
    (1.5, 2.5, 8.0),    # 3 ride/run widened to 1.5 in
    (1.5, 3.5, 12.0),   # 4 velocity 3.5 mph and arm angle 12 degrees
    (2.0, 3.5, 12.0),   # 5 ride/run 2 in (widest)
]
MIN_RV_PITCHES = 300      # the lab's own gate (results-math.ts GATE.rvPitches)
MIN_SWINGS = 40           # the lab's own gate (GATE.swings)
MIN_OWN_RV = 300          # MIN_OWN_PITCHES in results-math.ts
PART_MIN = 0.15          # a location part this negative (runs per 100) names the cause
CAUSE_MIN = 0.2           # a shrunk gap this large (runs per 100) is given a cause label
MIN_FIT_ROWS = 30         # pitcher rows needed before an expected-movement fit is stored
LEVEL = 'mlb'


def label(level: int) -> str:
    r, v, s = LADDER[level]
    return 'ride and run within %.1f in, velocity within %.1f mph, arm angle within %g degrees' % (r, v, s)


def creds():
    try:
        from dotenv import load_dotenv
        load_dotenv('.env.local')
    except ImportError:
        pass
    url = (os.environ.get('SUPABASE_URL') or os.environ.get('NEXT_PUBLIC_SUPABASE_URL') or '').strip().rstrip('/')
    key = (os.environ.get('SUPABASE_SERVICE_KEY') or os.environ.get('SUPABASE_SERVICE_ROLE_KEY') or '').strip()
    if not url or not key:
        print('ERROR: set SUPABASE_URL/SUPABASE_SERVICE_KEY (GitHub Actions) or NEXT_PUBLIC_SUPABASE_URL/SUPABASE_SERVICE_ROLE_KEY (.env.local).')
        sys.exit(1)
    return url, key


def fetch_all(url: str, key: str, table: str, select: str) -> pd.DataFrame:
    """Every row of a table, 1,000 at a time (PostgREST caps a response at 1,000 rows). Raises on any failure: no partial data."""
    h = {'apikey': key, 'Authorization': 'Bearer ' + key}
    rows = []
    start = 0
    while True:
        r = requests.get('%s/rest/v1/%s?select=%s&order=season.asc,pitcher_id.asc,pitch_type.asc' % (url, table, select),
                         headers=dict(h, Range=f'{start}-{start + 999}'), timeout=60)
        if r.status_code not in (200, 206):
            raise RuntimeError('[fetch_all] %s failed: HTTP %s %s' % (table, r.status_code, r.text[:200]))
        chunk = r.json()
        rows.extend(chunk)
        if len(chunk) < 1000:
            break
        start += 1000
    return pd.DataFrame(rows)


def fetch_events(url: str, key: str, year: int) -> pd.DataFrame:
    """Every pitch_events row of one season (regular season rows only exist in the table), 1,000 at a time ordered by id. Raises on any failure."""
    h = {'apikey': key, 'Authorization': 'Bearer ' + key}
    cols = 'id,pitcher_id,pitch_type,p_throws,plate_x,plate_z,sz_top,sz_bot,stand,balls,strikes,delta_run_exp'
    rows, last = [], 0
    while True:
        r = requests.get('%s/rest/v1/pitch_events?select=%s&game_date=gte.%d-01-01&game_date=lte.%d-12-31&id=gt.%d&order=id.asc&limit=1000' % (url, cols, year, year, last), headers=h, timeout=60)
        if r.status_code != 200:
            raise RuntimeError('[fetch_events] HTTP %s %s' % (r.status_code, r.text[:200]))
        chunk = r.json()
        rows.extend(chunk)
        if len(chunk) < 1000:
            break
        last = chunk[-1]['id']
        if len(rows) % 50000 == 0:
            print('  ...%d pitches read' % len(rows))
    return pd.DataFrame(rows)


def percentile_rank(sorted_vals: np.ndarray, v: float) -> int:
    """The lab's percentile(): share (1 to 99) of the sorted values at or below v."""
    if len(sorted_vals) == 0:
        return 50
    return int(max(1, min(99, round(100 * np.searchsorted(sorted_vals, v, side='right') / len(sorted_vals)))))


def wls(X: np.ndarray, y: np.ndarray, w: np.ndarray):
    sw = np.sqrt(w)
    beta, *_ = np.linalg.lstsq(X * sw[:, None], y * sw, rcond=None)
    resid = y - X @ beta
    sd = float(np.sqrt(np.sum(w * resid ** 2) / np.sum(w)))
    return beta, sd


def build(p: pd.DataFrame, r: pd.DataFrame, events: pd.DataFrame | None = None):
    for c in ['velo', 'slot', 'ivb', 'hb']:
        p[c] = pd.to_numeric(p[c], errors='coerce')
    for c in ['rv', 'rv_n', 'n_swings', 'n_whiffs']:
        r[c] = pd.to_numeric(r[c], errors='coerce')
    d = p.merge(r[['season', 'pitcher_id', 'pitch_type', 'rv', 'rv_n', 'n_swings', 'n_whiffs']].rename(columns={'n_swings': 'r_swings', 'n_whiffs': 'r_whiffs'}),
                on=['season', 'pitcher_id', 'pitch_type'], how='inner')
    d = d.dropna(subset=['velo', 'ivb', 'hb', 'rv', 'rv_n']).reset_index(drop=True)
    d['has_slot'] = d['slot'].notna()

    # ---- 1. expected movement fits ----
    fits, ex_ivb, ex_hb = [], np.full(len(d), np.nan), np.full(len(d), np.nan)
    for (season, ptype, hand), g in d.groupby(['season', 'pitch_type', 'p_throws']):
        gs = g[g['has_slot']]
        if len(gs) >= MIN_FIT_ROWS:
            X = np.column_stack([np.ones(len(gs)), gs['slot'].to_numpy(float), gs['velo'].to_numpy(float)])
            has = True
            use = gs
        elif len(g) >= MIN_FIT_ROWS:
            X = np.column_stack([np.ones(len(g)), g['velo'].to_numpy(float)])
            has = False
            use = g
        else:
            print('  (skip fit: %s %s %s has only %d pitcher rows)' % (season, ptype, hand, len(g)))
            continue
        w = use['n_pitches'].to_numpy(float)
        bi, si = wls(X, use['ivb'].to_numpy(float), w)
        bh, sh = wls(X, use['hb'].to_numpy(float), w)
        fits.append({'season': int(season), 'level': LEVEL, 'pitch_type': ptype, 'p_throws': hand, 'has_slot': has, 'n': int(len(use)),
                     'b0_ivb': round(float(bi[0]), 5), 'b_slot_ivb': round(float(bi[1]), 5) if has else None, 'b_velo_ivb': round(float(bi[-1]), 5), 'sd_ivb': round(si, 4),
                     'b0_hb': round(float(bh[0]), 5), 'b_slot_hb': round(float(bh[1]), 5) if has else None, 'b_velo_hb': round(float(bh[-1]), 5), 'sd_hb': round(sh, 4)})
        for idx in g.index:
            row = d.loc[idx]
            if has and row['has_slot']:
                ex_ivb[idx] = bi[0] + bi[1] * row['slot'] + bi[2] * row['velo']
                ex_hb[idx] = bh[0] + bh[1] * row['slot'] + bh[2] * row['velo']
            elif not has:
                ex_ivb[idx] = bi[0] + bi[1] * row['velo']
                ex_hb[idx] = bh[0] + bh[1] * row['velo']
    d['exp_ivb'], d['exp_hb'] = ex_ivb, ex_hb

    # ---- 2. matched cohorts ----
    out = []
    cohorts = {}   # cohort pitcher ids for the newest season's rows, used by the location fit
    newest = int(d['season'].max())
    for (ptype, hand), g in d.groupby(['pitch_type', 'p_throws']):
        g = g.reset_index(drop=True)
        hb, ivb, velo, slot = g['hb'].to_numpy(float), g['ivb'].to_numpy(float), g['velo'].to_numpy(float), g['slot'].to_numpy(float)
        rv, rvn, sw, wh, pid = g['rv'].to_numpy(float), g['rv_n'].to_numpy(float), g['r_swings'].to_numpy(float), g['r_whiffs'].to_numpy(float), g['pitcher_id'].to_numpy()
        league_runs = 100.0 * rv.sum() / rvn.sum() if rvn.sum() > 0 else None
        for i in range(len(g)):
            not_self = pid != pid[i]

            def cohort(level):
                rr, vv, ss = LADDER[level]
                m = not_self & (np.abs(hb - hb[i]) <= rr) & (np.abs(ivb - ivb[i]) <= rr) & (np.abs(velo - velo[i]) <= vv)
                if g.loc[i, 'has_slot']:
                    m &= (~np.isnan(slot)) & (np.abs(slot - slot[i]) <= ss)
                return m

            def stats(m):
                n_rv, n_sw = rvn[m].sum(), sw[m].sum()
                return n_rv, n_sw, (100.0 * rv[m].sum() / n_rv if n_rv > 0 else None), (wh[m].sum() / n_sw if n_sw > 0 else None), int(m.sum())

            lvl, st = None, None
            for L in range(len(LADDER)):
                s = stats(cohort(L))
                if s[0] >= MIN_RV_PITCHES and s[1] >= MIN_SWINGS:
                    lvl, st = L, s
                    break
            if int(g.loc[i, 'season']) == newest and lvl is not None:
                # every level from the one reached upward: the location fit may need a wider cohort than the results baseline
                cohorts[(int(g.loc[i, 'season']), int(pid[i]), ptype)] = [(L2, set(int(x) for x in pid[cohort(L2)])) for L2 in range(lvl, len(LADDER))]
            # the old baseline: ride and run only, +/-1 in, the same rows (the pitcher himself left out)
            m_old = not_self & (np.abs(hb - hb[i]) <= 1.0) & (np.abs(ivb - ivb[i]) <= 1.0)
            so = stats(m_old)
            old_saved = (league_runs - so[2]) if (so[0] >= MIN_RV_PITCHES and so[2] is not None and league_runs is not None) else None
            own_runs = 100.0 * rv[i] / rvn[i] if rvn[i] >= MIN_OWN_RV else None
            own_saved = (league_runs - own_runs) if (own_runs is not None and league_runs is not None) else None
            shape_saved = (league_runs - st[2]) if (st is not None and st[2] is not None and league_runs is not None) else None
            row = g.loc[i]
            out.append({
                'season': int(row['season']), 'level': LEVEL, 'pitcher_id': int(row['pitcher_id']), 'pitch_type': ptype, 'p_throws': hand,
                'name': row.get('name'), 'team': row.get('team'), 'own_rv_n': int(rvn[i]),
                'n_pitches': int(row['n_pitches']), 'velo': round(float(row['velo']), 2), 'slot': (round(float(row['slot']), 2) if row['has_slot'] else None),
                'ivb': round(float(row['ivb']), 2), 'hb': round(float(row['hb']), 2), 'has_slot': bool(row['has_slot']),
                'exp_ivb': None if np.isnan(row['exp_ivb']) else round(float(row['exp_ivb']), 2),
                'exp_hb': None if np.isnan(row['exp_hb']) else round(float(row['exp_hb']), 2),
                'baseline_level': lvl, 'baseline_label': (label(lvl) if lvl is not None else None),
                'cohort_pitchers': (st[4] if st else None), 'cohort_rv_n': (int(st[0]) if st else None), 'cohort_swings': (int(st[1]) if st else None),
                'cohort_runs100': (round(st[2], 3) if st and st[2] is not None else None), 'cohort_whiff': (round(st[3], 4) if st and st[3] is not None else None),
                'league_runs100': (round(league_runs, 3) if league_runs is not None else None),
                'shape_saved': (round(shape_saved, 3) if shape_saved is not None else None),
                'own_saved': (round(own_saved, 3) if own_saved is not None else None),
                'gap': (round(own_saved - shape_saved, 3) if own_saved is not None and shape_saved is not None else None),
                'old_shape_saved': (round(old_saved, 3) if old_saved is not None else None),
                'old_gap': (round(own_saved - old_saved, 3) if own_saved is not None and old_saved is not None else None),
            })
    res = pd.DataFrame(out)
    res['ivb_vs_exp'] = (res['ivb'] - res['exp_ivb']).round(2)
    res['hb_vs_exp'] = (res['hb'] - res['exp_hb']).round(2)
    # scores: percentile of shape_saved among the same season, type, hand (the lab's rule: 1 to 99)
    res['score'] = None
    res['old_score'] = None
    for _, idx in res.groupby(['season', 'pitch_type', 'p_throws']).groups.items():
        sub = res.loc[idx]
        for col, tgt in (('shape_saved', 'score'), ('old_shape_saved', 'old_score')):
            vals = np.sort(sub[col].dropna().to_numpy(float))
            for j in idx:
                v = res.at[j, col]
                if v is not None and not (isinstance(v, float) and np.isnan(v)):
                    res.at[j, tgt] = percentile_rank(vals, float(v))
    # ---- 3. shrinkage: a pitch's gap is partly noise (his own results and his cohort's both rest on a limited number of pitches) ----
    # Empirical Bayes: the squared gap is on average tau^2 (the real spread of gaps) plus sigma^2 x (1e4 / own pitches + 1e4 / cohort pitches) (the noise).
    # tau^2 and sigma^2 are estimated by regressing the squared gap on that noise term across all rows with a gap; each gap is then multiplied by
    # w = tau^2 / (tau^2 + sigma^2 x noise). Small samples are pulled toward 0 (the league mean gap) and the weight is stored so the sample size is carried through.
    g_ok = res[res['gap'].notna() & res['own_rv_n'].notna() & res['cohort_rv_n'].notna()].copy()
    res['gap_shrunk'] = np.nan
    res['shrink_weight'] = np.nan
    res['shrink_tau2'] = np.nan
    if len(g_ok) >= 100:
        x = 1e4 * (1.0 / g_ok['own_rv_n'].astype(float) + 1.0 / g_ok['cohort_rv_n'].astype(float))
        y = g_ok['gap'].astype(float) ** 2
        A = np.column_stack([np.ones(len(x)), x.to_numpy()])
        coef, *_ = np.linalg.lstsq(A, y.to_numpy(), rcond=None)
        tau2, sig2 = max(float(coef[0]), 1e-3), max(float(coef[1]), 0.0)
        w = tau2 / (tau2 + sig2 * x)
        res.loc[g_ok.index, 'shrink_weight'] = w.round(4)
        res.loc[g_ok.index, 'gap_shrunk'] = (g_ok['gap'].astype(float) * w).round(3)
        print('Shrinkage: tau^2 (true spread of gaps) = %.3f, sigma^2 (noise per pitch) = %.5f; median weight %.2f, share of gaps kept at more than 80%%: %.0f%%' % (tau2, sig2, float(w.median()), 100 * float((w > 0.8).mean())))
    else:
        print('Shrinkage skipped: only %d rows with a gap.' % len(g_ok))
    # ---- velocity against his own previous season on the same pitch (mph) ----
    prev = res.set_index(['season', 'pitcher_id', 'pitch_type'])['velo']
    res['velo_vs_prior'] = [None if (r.season - 1, r.pitcher_id, r.pitch_type) not in prev.index else round(float(r.velo) - float(prev[(r.season - 1, r.pitcher_id, r.pitch_type)]), 2) for r in res.itertuples()]
    # ---- 3b. shape and location fit and the gap parts (newest season only: pitch_events holds one season) ----
    for c in ['loc_expected_saved', 'loc_best_saved', 'aim_high_share', 'aim_zone_share', 'aim_heart_share', 'scatter', 'gap_velo_slot', 'gap_aim', 'gap_scatter', 'gap_usage_count', 'gap_platoon', 'gap_unexplained', 'loc_n', 'loc_fallback_share', 'loc_baseline_level']:
        res[c] = np.nan
    if events is not None and len(events) > 0 and cohorts:
        targets = []
        for idx, r in res.iterrows():
            k = (int(r['season']), int(r['pitcher_id']), r['pitch_type'])
            if k in cohorts:
                f = lambda v: None if (v is None or (isinstance(v, float) and np.isnan(v))) else float(v)
                targets.append({'key': k, 'idx': idx, 'pitcher_id': int(r['pitcher_id']), 'pitch_type': r['pitch_type'], 'p_throws': r['p_throws'], 'cohort_ids': cohorts[k],
                                'shape_saved': f(r['shape_saved']), 'old_shape_saved': f(r['old_shape_saved']), 'own_saved': f(r['own_saved'])})
        fitted = loc.location_fit(events, targets)
        by_key = {t['key']: t['idx'] for t in targets}
        for k, row in fitted.items():
            for c, v in row.items():
                res.at[by_key[k], c] = v
        print('Location fit written for %d of %d newest-season pitcher-pitches (the rest have no location sample or too small a cohort).' % (len(fitted), len(targets)))
    # ---- 4. cause label (stored for later use; nothing displays it yet) ----
    # A gap is labelled only when it survives shrinkage by at least CAUSE_MIN runs per 100: results_above_shape if positive; if negative, in this order velocity_down (velocity fell 1+ mph from
    # the season before), wrong_target (the aim part is PART_MIN or worse), command (the scatter part is PART_MIN or worse), otherwise unexplained. underused = score 67+ on a pitch thrown under
    # half the usual share for its type. Location parts exist for the newest season only, so older seasons get velocity_down or unexplained.
    usage_total = res.groupby(['season', 'pitcher_id'])['n_pitches'].transform('sum')
    res['usage_share'] = res['n_pitches'] / usage_total
    med_usage = res.groupby(['season', 'pitch_type', 'p_throws'])['usage_share'].transform('median')

    def isn(v):
        return v is None or (isinstance(v, float) and np.isnan(v))

    def cause_of(r):
        g = r['gap_shrunk']
        if not isn(g) and g >= CAUSE_MIN:
            return 'results_above_shape'
        if not isn(g) and g <= -CAUSE_MIN:
            if not isn(r['velo_vs_prior']) and r['velo_vs_prior'] <= -1.0:
                return 'velocity_down'
            if not isn(r['gap_aim']) and r['gap_aim'] <= -PART_MIN:
                return 'wrong_target'
            if not isn(r['gap_scatter']) and r['gap_scatter'] <= -PART_MIN:
                return 'command'
            return 'unexplained'
        # a strong shape thrown rarely (under half the usual share of that pitch type) whose results are not below it
        if not isn(r['score']) and r['score'] >= 67 and r['usage_share'] < 0.5 * r['usage_share_med']:
            return 'underused'
        return None
    res['usage_share_med'] = med_usage
    res['cause'] = [cause_of(r) for r in res.to_dict('records')]
    return res, fits


def write(url: str, key: str, table: str, rows: list, conflict: str):
    h = {'apikey': key, 'Authorization': 'Bearer ' + key, 'Content-Type': 'application/json', 'Prefer': 'resolution=merge-duplicates,return=minimal'}
    for i in range(0, len(rows), 200):
        r = requests.post('%s/rest/v1/%s?on_conflict=%s' % (url, table, conflict), headers=h, json=rows[i:i + 200], timeout=120)
        if r.status_code not in (200, 201, 204):
            raise RuntimeError('[write] %s batch %d failed: HTTP %s %s' % (table, i, r.status_code, r.text[:300]))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--write', action='store_true', help='upsert the rows (default is a dry run)')
    ap.add_argument('--no-location', action='store_true', help='skip the pitch_events location fit')
    ap.add_argument('--events-cache', default=None, help='a local pickle of pitch_events (read if it exists, written otherwise): saves the 700,000-row download on repeat runs')
    ap.add_argument('--pitcher', default=None, help='print every pitch of pitchers whose name contains this text')
    a = ap.parse_args()
    url, key = creds()
    t0 = time.time()
    p = fetch_all(url, key, 'pitch_shape_pitcher', 'season,pitcher_id,pitch_type,pitcher_name,team_abbr,p_throws,n_pitches,velo,ivb,hb,slot').rename(columns={'pitcher_name': 'name', 'team_abbr': 'team'})
    r = fetch_all(url, key, 'pitch_shape_results_pitcher', 'season,pitcher_id,pitch_type,n_swings,n_whiffs,rv_n,rv')
    print('Read %d pitcher rows and %d results rows in %.0fs' % (len(p), len(r), time.time() - t0))
    if p.empty or r.empty:
        print('ERROR: an input table is empty; nothing written.')
        sys.exit(1)
    events = None
    if a.events_cache and os.path.exists(a.events_cache):
        events = pd.read_pickle(a.events_cache)
        print('Read %d pitches from the cache %s' % (len(events), a.events_cache))
    elif not a.no_location:
        yr = int(pd.to_numeric(p['season']).max())
        events = fetch_events(url, key, yr)
        print('Read %d pitch_events rows for %d' % (len(events), yr))
        if a.events_cache:
            events.to_pickle(a.events_cache)
    res, fits = build(p, r, events)
    print('\nBuilt %d pitcher-pitch rows and %d movement fits.' % (len(res), len(fits)))

    show = ['season', 'name', 'pitch_type', 'n_pitches', 'velo', 'slot', 'ivb', 'hb', 'exp_ivb', 'baseline_level', 'cohort_rv_n', 'shape_saved', 'own_saved', 'gap', 'score', 'old_shape_saved', 'old_gap', 'old_score', 'gap_shrunk', 'shrink_weight']
    print('\nSANITY SAMPLE (5 random rows):')
    print(res.sample(5, random_state=1)[show].to_string(index=False))
    print('\nBaseline level reached (share of rows): ', res['baseline_level'].fillna(-1).astype(int).value_counts(normalize=True).sort_index().round(3).to_dict(), ' (-1 = no level reached the minimum sample)')
    both = res.dropna(subset=['shape_saved', 'old_shape_saved'])
    if len(both) > 5:
        print('Rows with both baselines: %d; correlation of new vs old shape_saved: %.3f; mean absolute change: %.3f runs/100' % (len(both), both['shape_saved'].astype(float).corr(both['old_shape_saved'].astype(float)), (both['shape_saved'].astype(float) - both['old_shape_saved'].astype(float)).abs().mean()))
    flagged_old = res[(res['old_gap'].astype(float) < -0.4) & (res['old_score'].astype(float) >= 67)]
    flagged_new = res[(res['gap'].astype(float) < -0.4) & (res['score'].astype(float) >= 67)]
    flagged_shr = res[(res['gap_shrunk'].astype(float) < -0.4) & (res['score'].astype(float) >= 67)]
    print('"Strong shape, results below it" (score 67+, gap below -0.4): old baseline %d rows, new baseline %d rows, new baseline after shrinkage %d rows' % (len(flagged_old), len(flagged_new), len(flagged_shr)))
    if a.pitcher:
        sub = res[res['name'].fillna('').str.contains(a.pitcher, case=False)]
        print('\nPITCHER CHECK (%s):' % a.pitcher)
        print(sub[show].to_string(index=False) if len(sub) else '  no rows')

    if not a.write:
        print('\nDRY RUN: nothing written. Re-run with --write to upsert.')
        return
    print('\nWriting in 10 seconds. Press Ctrl+C to abort.')
    time.sleep(10)
    keep = [c for c in res.columns if c not in ('name', 'team', 'own_rv_n', 'shrink_tau2', 'loc_n', 'loc_fallback_share', 'usage_share', 'usage_share_med')]
    rows = res[keep].astype(object).where(res[keep].notna(), None).to_dict('records')
    int_cols = ('season', 'pitcher_id', 'n_pitches', 'baseline_level', 'cohort_pitchers', 'cohort_rv_n', 'cohort_swings', 'score', 'old_score', 'loc_baseline_level')
    for row in rows:
        for k in int_cols:
            if row.get(k) is not None:
                row[k] = int(row[k])   # pandas turns integer columns holding nulls into floats; the table wants integers
        for k, v in list(row.items()):
            if isinstance(v, (np.integer,)):
                row[k] = int(v)
            elif isinstance(v, (np.floating,)):
                row[k] = float(v)
            elif isinstance(v, (np.bool_,)):
                row[k] = bool(v)
    write(url, key, 'pitch_shape_expected_movement', fits, 'season,level,pitch_type,p_throws')
    write(url, key, 'pitch_shape_pitch_fit', rows, 'season,level,pitcher_id,pitch_type')
    print('Wrote %d movement fits and %d pitch-fit rows.' % (len(fits), len(rows)))


if __name__ == '__main__':
    main()
