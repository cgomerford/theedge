"""
scripts/pitch_shape_location.py

Library for build_pitch_shape_fit.py (it writes nothing itself): the shape-and-location fit (Phase 2) and the split of the gap into parts (Phase 3).

INPUT  pitch_events rows (one season, regular season, from Supabase): pitcher_id, pitch_type, p_throws, plate_x, plate_z, sz_top, sz_bot, stand, balls, strikes, delta_run_exp.
       delta_run_exp is runs for the BATTING side, so "saved" below is always (league average runs per 100) minus (runs per 100): positive is better for the pitcher, the lab's convention.

LOCATION  each pitch is placed in the batter's own zone: x = plate_x / 0.708 ft (-1 and +1 are the plate edges), z = (plate_z - sz_bot) / (sz_top - sz_bot) (0 is the zone bottom, 1 the top).
BUCKETS   5 columns (outside left of the plate, left, middle third, right, outside right) x 5 rows (below the zone, low, middle, high, above), then split by batter side and by count group
          (pitcher ahead = more strikes than balls, behind = more balls than strikes, even). A bucket with under MIN_BUCKET cohort pitches uses the coarser bucket above it
          (side/count -> count -> location -> the cohort's overall), and the share of his pitches that needed a fallback is recorded.

PER PITCHER-PITCH (his cohort is the matched cohort from the Phase 1 baseline, himself left out)
  E0   what the cohort produced overall (saved per 100), blind to where it was thrown
  E_cent  what the cohort produced with its own pitches slid so their centre sits where his centre is (its own spread kept): his AIM
  E_loc   what the cohort produced across the actual spread of his locations: adds his SCATTER around that aim
  E_cc    the same by count group: adds his count mix
  E_full  the same by batter side as well: adds his platoon mix. loc_expected_saved = E_full.
  loc_best_saved  what the best location pattern in his cohort produced: the cohort pitchers (100+ pitches) whose location pattern is best by league bucket values (top quarter, ranked by
                  location alone, never by their own results), pooled
GAP PARTS  (sum to old_gap = his own saved minus the old ride/run-only baseline's saved)
  velo_slot = matched baseline - old baseline;  aim = E_cent - E0;  scatter = E_loc - E_cent;  usage_count = E_cc - E_loc;  platoon = E_full - E_cc;  unexplained = the remainder.
AIM shares  share of his pitches in the top third or above the zone, inside the zone, and in the middle (heart) cell. SCATTER  root mean square distance, inches, of his pitches from his own
            centre for the same batter side and count group.
"""
from __future__ import annotations

import numpy as np
import pandas as pd

MIN_BUCKET = 30
MIN_PITCHER_PITCHES = 100
MIN_COHORT_PITCHERS = 8
PLATE_HALF_FT = 0.708
X_EDGES = np.array([-1.0, -1 / 3, 1 / 3, 1.0])
Z_EDGES = np.array([0.0, 1 / 3, 2 / 3, 1.0])


def prepare(ev: pd.DataFrame) -> pd.DataFrame:
    """Drop pitches without a location, zone or run value and add the bucket columns."""
    d = ev.copy()
    for c in ['plate_x', 'plate_z', 'sz_top', 'sz_bot', 'balls', 'strikes', 'delta_run_exp']:
        d[c] = pd.to_numeric(d[c], errors='coerce')
    d = d.dropna(subset=['plate_x', 'plate_z', 'sz_top', 'sz_bot', 'delta_run_exp', 'balls', 'strikes'])
    d = d[(d['sz_top'] > d['sz_bot']) & d['stand'].isin(['L', 'R'])].copy()
    d['xn'] = d['plate_x'] / PLATE_HALF_FT
    d['zn'] = (d['plate_z'] - d['sz_bot']) / (d['sz_top'] - d['sz_bot'])
    d['loc'] = np.searchsorted(X_EDGES, d['xn'].to_numpy()) * 5 + np.searchsorted(Z_EDGES, d['zn'].to_numpy())
    d['cg'] = np.where(d['strikes'] > d['balls'], 0, np.where(d['balls'] > d['strikes'], 2, 1))   # pitcher ahead, even, behind
    d['sd'] = (d['stand'] == 'L').astype(int)
    d['lc'] = d['loc'] * 3 + d['cg']
    d['lcs'] = d['lc'] * 2 + d['sd']
    d['x_in'] = d['xn'] * PLATE_HALF_FT * 12
    d['z_in'] = (d['plate_z'] - d['sz_bot']) * 12
    return d


def _sums(df: pd.DataFrame, col: str, size: int):
    n = np.bincount(df[col].to_numpy(), minlength=size).astype(float)
    s = np.bincount(df[col].to_numpy(), weights=df['delta_run_exp'].to_numpy(), minlength=size)
    return n, s


def _mean_table(n, s, parent_mean, min_n=MIN_BUCKET):
    """mean per bucket; a bucket under min_n takes its parent's value. Returns (values, used_fallback_mask)."""
    ok = n >= min_n
    return np.where(ok, s / np.maximum(n, 1), parent_mean), ~ok


def location_fit(ev: pd.DataFrame, targets: list):
    """targets: [{'key': (season, pitcher_id, pitch_type), 'pitcher_id', 'pitch_type', 'p_throws', 'cohort_ids': [(level, set of pitcher ids), ...] from the results baseline's level upward, 'shape_saved', 'old_shape_saved', 'own_saved'}].
    Returns {key: {column: value}} for every target he has location data for; a target without enough data is simply absent (an empty state, never a guess)."""
    d = prepare(ev)
    out = {}
    by = {k: g for k, g in d.groupby(['pitch_type', 'p_throws'])}
    tgt_by = {}
    for t in targets:
        tgt_by.setdefault((t['pitch_type'], t['p_throws']), []).append(t)
    for gk, ts in tgt_by.items():
        g = by.get(gk)
        if g is None or len(g) < 2000:
            continue
        league_mean = g['delta_run_exp'].mean()
        league100 = 100.0 * league_mean
        # per pitcher bucket sums
        per = {}
        for pid, pg in g.groupby('pitcher_id'):
            if len(pg) < MIN_PITCHER_PITCHES:
                continue
            per[int(pid)] = pg
        if len(per) < MIN_COHORT_PITCHERS + 1:
            continue
        # league bucket means (every pitcher) used only to rank location patterns, never outcomes of the cohort itself
        n_l, s_l = _sums(g, 'loc', 25)
        lg_loc, _ = _mean_table(n_l, s_l, league_mean)
        loc_quality = {pid: float((lg_loc[pg['loc'].to_numpy()]).mean()) for pid, pg in per.items()}   # lower runs allowed is better
        xz = {pid: (pg['xn'].to_numpy(), pg['zn'].to_numpy()) for pid, pg in per.items()}
        arr = {pid: (_sums(pg, 'loc', 25), _sums(pg, 'lc', 75), _sums(pg, 'lcs', 150)) for pid, pg in per.items()}
        for t in ts:
            pid = t['pitcher_id']
            if pid not in per:
                continue
            ids, used_level = [], None
            for lv, idset in t['cohort_ids']:   # the results baseline's level first, then each wider one, until 8+ cohort pitchers have a location sample
                ids = [c for c in idset if c in arr and c != pid]
                if len(ids) >= MIN_COHORT_PITCHERS:
                    used_level = lv
                    break
            if used_level is None:
                continue
            c_loc = [sum(arr[c][0][k] for c in ids) for k in (0, 1)]
            c_lc = [sum(arr[c][1][k] for c in ids) for k in (0, 1)]
            c_lcs = [sum(arr[c][2][k] for c in ids) for k in (0, 1)]
            c_all_n = c_loc[0].sum()
            c_all_mean = c_loc[1].sum() / c_all_n
            m_loc, _ = _mean_table(c_loc[0], c_loc[1], c_all_mean)
            m_lc_parent = np.repeat(m_loc, 3)
            m_lc, _ = _mean_table(c_lc[0], c_lc[1], m_lc_parent)
            m_lcs_parent = np.repeat(m_lc, 2)
            m_lcs, fb = _mean_table(c_lcs[0], c_lcs[1], m_lcs_parent)
            h = per[pid]
            nh = len(h)
            sh_loc = np.bincount(h['loc'].to_numpy(), minlength=25) / nh
            sh_lc = np.bincount(h['lc'].to_numpy(), minlength=75) / nh
            sh_lcs = np.bincount(h['lcs'].to_numpy(), minlength=150) / nh
            E0 = league100 - 100.0 * c_all_mean
            E_loc = league100 - 100.0 * float((sh_loc * m_loc).sum())
            E_cc = league100 - 100.0 * float((sh_lc * m_lc).sum())
            E_full = league100 - 100.0 * float((sh_lcs * m_lcs).sum())
            # aim: the centre of his pitches for each batter side and count group, valued at the cohort's location bucket there
            scat2, scat_n = 0.0, 0
            for (sd, cg), hg in h.groupby(['sd', 'cg']):
                scat2 += float(((hg['x_in'] - hg['x_in'].mean()) ** 2 + (hg['z_in'] - hg['z_in'].mean()) ** 2).sum())
                scat_n += len(hg)
            # aim: the cohort's own pitches slid, all together, so their centre sits where HIS centre is (the cohort's spread is kept), then valued at the cohort's location bucket means
            cx_all = np.concatenate([xz[c][0] for c in ids]); cz_all = np.concatenate([xz[c][1] for c in ids])
            sx, sz_ = float(h['xn'].mean() - cx_all.mean()), float(h['zn'].mean() - cz_all.mean())
            bsh = np.searchsorted(X_EDGES, cx_all + sx) * 5 + np.searchsorted(Z_EDGES, cz_all + sz_)
            E_cent = league100 - 100.0 * float(m_loc[bsh].mean())
            # best pattern in his cohort: top quarter by location-only quality, pooled actual results
            order = sorted(ids, key=lambda c: loc_quality[c])
            top = order[:max(MIN_COHORT_PITCHERS // 2, len(order) // 4)]
            best = None
            if len(top) >= 2:
                tn = sum(arr[c][0][0].sum() for c in top)
                ts_ = sum(arr[c][0][1].sum() for c in top)
                best = league100 - 100.0 * ts_ / tn
            zone = ((h['zn'] >= 0) & (h['zn'] <= 1) & (h['xn'].abs() <= 1)).mean()
            heart = ((h['xn'].abs() <= 1 / 3) & (h['zn'] >= 1 / 3) & (h['zn'] <= 2 / 3)).mean()
            high = (h['zn'] > 2 / 3).mean()
            row = {
                'loc_expected_saved': round(E_full, 3), 'loc_best_saved': (round(best, 3) if best is not None else None),
                'aim_high_share': round(float(high), 4), 'aim_zone_share': round(float(zone), 4), 'aim_heart_share': round(float(heart), 4),
                'scatter': round(float(np.sqrt(scat2 / max(scat_n, 1))), 2),
                'gap_aim': round(E_cent - E0, 3), 'gap_scatter': round(E_loc - E_cent, 3), 'gap_usage_count': round(E_cc - E_loc, 3), 'gap_platoon': round(E_full - E_cc, 3),
                'loc_n': int(nh), 'loc_baseline_level': int(used_level), 'loc_fallback_share': round(float((sh_lcs * fb).sum()), 3),
            }
            if t.get('shape_saved') is not None and t.get('old_shape_saved') is not None and t.get('own_saved') is not None:
                vs = t['shape_saved'] - t['old_shape_saved']
                total = t['own_saved'] - t['old_shape_saved']
                parts = vs + row['gap_aim'] + row['gap_scatter'] + row['gap_usage_count'] + row['gap_platoon']
                row['gap_velo_slot'] = round(vs, 3)
                row['gap_unexplained'] = round(total - parts, 3)
            out[t['key']] = row
    return out
