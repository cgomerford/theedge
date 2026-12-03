#!/usr/bin/env python3
"""
scripts/build_pitcher_comps.py

Builds `pitcher_comps` (migration 20261118140000_pitcher_comps.sql): for every pitcher with enough pitches in a season, the ten pitchers (same throwing hand) whose arm angle, release point, extension and pitch-by-pitch
speed, shape, spin and location are nearest his. It feeds the Pitching Lab's Similar pitchers tab and its PNG card.

TABLE OWNERSHIP: this script is the ONLY writer of pitcher_comps. Inputs (read only): pitch_shape_pitcher (season x pitcher x pitch type: speed, ride, run, arm angle `slot`, zone and chase counts; writer
build_pitch_shape_pitcher.py) and pitch_shape_monthly (release point, extension, spin, mean plate location by month; writer build_pitch_shape_monthly.py). Run it after both. No pitch_events scan, no Savant fetch.
SEASONS: pitch_shape_monthly holds 2025 and 2026 only (2024 is empty), so those are the seasons built.

THE MEASURES (checked against live rows 2026-11-18; each pitch type is compared only with the SAME pitch type: a slider matches a slider):
  delivery, once per pitcher (pitch-weighted)   arm angle (`slot`, degrees), release height and side (release_pos_z, release_pos_x, feet), extension (feet)
  each pitch                                    speed (mph), ride (IVB, in), run (HB, in, arm side positive), spin (rpm)             [shape group]
                                                mean height and side where it crosses the plate (ft) and zone rate = n_zone / n_loc  [location group]
  Results (whiff rate, chase rate) are carried in `detail` for display and are NOT part of the distance. Zone rate and location are where the pitcher puts it, not what hitters did.
PITCH BY PITCH (stored in the pitcher's rank-0 row, detail.pitches[].comps): for each of his main pitches, the five pitchers (same hand, 300+ pitches overall, 150+ of that pitch type) whose SAME pitch is nearest his on shape (speed,
ride, run, spin) AND inside a window of his pitch (within 2 mph, 3 in of ride and 3 in of run), the delivery of that pitch (arm angle, release height and side, extension) and location, weighted 2.0 / 1.0 / 0.75. A comp may therefore differ from his whole-arsenal comps: a slider is judged as a slider.
THE DISTANCE (whole arsenal): every difference is divided by a scale (arm angle 6 deg, release height 0.3 ft, release side 0.4 ft, extension 0.5 ft; speed 2 mph, ride 2.5 in, run 2.5 in, spin 250 rpm; plate height 0.35 ft, plate side 0.35 ft,
zone rate 8 points), squared and averaged inside its group. The shape and location groups are usage-weighted over the target's primary pitches (8%+ of his pitches and 50+ thrown); a primary pitch the candidate does not
throw counts as 3 scale units off. A candidate must throw pitch types covering 60% or more of the target's primary usage. D = sqrt((0.75*delivery^2 + 3.0*shape^2 + 0.5*location^2 + 1.0*mix^2) / 5.25): the pitches themselves count most, where mix is the total-variation distance between the two usage vectors over all pitch types (the share of pitches
that would have to change type to make the mixes equal) divided by 0.25. Same hand only; the target has 300+ pitches and a comp 500+.
score = round(100 * exp(-D / 1.2)): a RANKING AID, not a percentage of anything real. The weights and scales are constants below; they are choices, not measurements.

USAGE (Python 3.9: `from __future__ import annotations`; needs numpy, requests)
  python3 scripts/build_pitcher_comps.py                  # dry run: counts, an example pitcher's comps and 5 sample rows; writes nothing
  python3 scripts/build_pitcher_comps.py --write          # 10 s to abort, then upserts every pitcher x season (rank 0 = the pitcher himself)
  python3 scripts/build_pitcher_comps.py --milb --seasons 2026 --levels aaa,fsl          # dry run for the MINOR-LEAGUE table (pitcher_comps_milb): each minor leaguer against MLB pitchers of the same hand
"""
from __future__ import annotations

import argparse
import math
import os
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

import requests

PAGE = 1000
BATCH = 500
SEASONS = [2025, 2026]
MIN_PITCHES = 300
MIN_CANDIDATE_PITCHES = 500
MIN_PITCH_COMP_N = 150        # a pitch-by-pitch comp must have thrown that pitch type this often
PITCH_TOP = 5
# pitch-by-pitch comps must also fall inside this window of HIS pitch (a hard limit on top of the distance): speed, ride and run, in mph and inches
WINDOW = {'velo': 2.0, 'ivb': 3.0, 'hb': 3.0}   # a comp must have thrown enough to be a fair comparison
MIN_PRIMARY_USAGE = 0.08
MIN_PRIMARY_N = 50
MIN_CANDIDATE_PITCH_N = 30
MIN_COVERAGE = 0.6
UNMATCHED = 9.0           # squared distance charged for a primary pitch the candidate lacks (3 scale units)
W_DELIVERY, W_SHAPE, W_LOCATION, W_MIX = 0.75, 3.0, 0.5, 1.0   # shape first (2026-11-20): with only arm angle known for a minor leaguer, a 1.0 delivery weight let an identical arm slot outrank pitches that actually look alike (Gage Wood -> Gerrit Cole over Kevin Ginkel)
TOP = 10
# THE 12-COMPONENT GRID (per pitch): a comp is inside tolerance on a component when his value is within TOL of ours; the page's slider multiplies every tolerance by MULTS. Tight on purpose: x1 is a strict match.
# keys are the PitchCard names (zone = zone rate, usage = the share of his pitches that are this pitch type, release side relx: negative = third-base side of the rubber, positive = first-base side, from the catcher's view)
GRID_KEYS = ['velo', 'ivb', 'hb', 'spin', 'zone', 'usage', 'arm', 'relz', 'relx', 'ext', 'pz', 'px']
GRID_ATTR = {'zone': 'zonepct'}
TOL = {'velo': 1.0, 'ivb': 2.0, 'hb': 2.0, 'spin': 150.0, 'zone': 0.06, 'usage': 0.04, 'arm': 4.0, 'relz': 0.25, 'relx': 0.3, 'ext': 0.4, 'pz': 0.25, 'px': 0.25}
MULTS = [1.0, 1.5, 2.0, 2.5, 3.0, 4.0, 5.0]
# what makes two pitches alike, for the per-pitch match: the pitch itself first. The share of his pitches it makes up (usage) is shown in the grid but does NOT decide the match: it belongs to the arsenal mix, and counting it here
# hid near-identical pitches (Gage Wood's four-seam vs Ben Brown's: same speed, ride and run, thrown 70% vs 37%). Weights for the per-pitch ranking distance, in tolerance units:
MATCH_W = {'velo': 1.0, 'ivb': 1.0, 'hb': 1.0, 'spin': 0.6, 'arm': 0.6, 'relz': 0.5, 'relx': 0.5, 'ext': 0.5, 'zone': 0.3, 'pz': 0.3, 'px': 0.3}
GRID_TOP = 10
SC = {'arm': 6.0, 'relz': 0.3, 'relx': 0.4, 'ext': 0.5, 'velo': 2.0, 'ivb': 2.5, 'hb': 2.5, 'spin': 250.0, 'pz': 0.35, 'px': 0.35, 'zone': 0.08, 'mix': 0.25}


def creds():
    try:
        from dotenv import load_dotenv
        load_dotenv(Path(__file__).resolve().parent.parent / '.env.local')
        load_dotenv('.env.local')
    except ImportError:
        pass
    url = (os.environ.get('SUPABASE_URL') or os.environ.get('NEXT_PUBLIC_SUPABASE_URL') or '').strip().rstrip('/')
    key = (os.environ.get('SUPABASE_SERVICE_KEY') or os.environ.get('SUPABASE_SERVICE_ROLE_KEY') or '').strip()
    if not url or not key:
        print('ERROR: set SUPABASE_URL/SUPABASE_SERVICE_KEY (GitHub Actions) or NEXT_PUBLIC_SUPABASE_URL/SUPABASE_SERVICE_ROLE_KEY (.env.local).')
        sys.exit(1)
    return url, key


def pages(s: requests.Session, url: str, table: str, params: dict):
    off = 0
    while True:
        last = None
        for k in range(6):
            try:
                r = s.get('%s/rest/v1/%s' % (url, table), params=dict(params, limit=PAGE, offset=off), timeout=120)
                if r.status_code == 200:
                    rows = r.json()
                    break
                last = 'HTTP %s %s' % (r.status_code, r.text[:160])
            except requests.RequestException as e:
                last = str(e)
            time.sleep(2 + 3 * k)
        else:
            raise RuntimeError('[get %s] %s' % (table, last))
        yield from rows
        if len(rows) < PAGE:
            return
        off += PAGE


def num(v):
    return None if v is None or v == '' else float(v)


def wmean(pairs):
    """weighted mean of (value, weight) pairs, skipping empty values; None when nothing is left"""
    pr = [(v, w) for v, w in pairs if v is not None and w]
    tw = sum(w for _, w in pr)
    return sum(v * w for v, w in pr) / tw if tw > 0 else None


def build_pitchers(s, url: str, season: int) -> dict:
    """pitcher_id -> {name, team, hand, n, delivery{arm,relz,relx,ext}, pitches{type: {...}}}"""
    base = {}
    for r in pages(s, url, 'pitch_shape_pitcher', {'select': 'pitcher_id,pitcher_name,team_abbr,p_throws,pitch_type,n_pitches,velo,ivb,hb,slot,n_swings,n_whiffs,n_loc,n_zone,n_ooz,n_chase', 'season': 'eq.%d' % season, 'order': 'pitcher_id,pitch_type'}):
        pid = int(r['pitcher_id'])
        p = base.setdefault(pid, {'name': r['pitcher_name'], 'team': r['team_abbr'], 'hand': r['p_throws'], 'pitches': {}})
        p['pitches'][r['pitch_type']] = {'n': int(r['n_pitches'] or 0), 'velo': num(r['velo']), 'ivb': num(r['ivb']), 'hb': num(r['hb']), 'arm': num(r['slot']),
                                          'swings': int(r['n_swings'] or 0), 'whiffs': int(r['n_whiffs'] or 0), 'loc': int(r['n_loc'] or 0), 'zone': int(r['n_zone'] or 0), 'ooz': int(r['n_ooz'] or 0), 'chase': int(r['n_chase'] or 0)}
    mon = {}
    for r in pages(s, url, 'pitch_shape_monthly', {'select': 'pitcher_id,pitch_type,month,n_pitches,release_pos_x,release_pos_z,release_extension,release_spin_rate,plate_x,plate_z', 'season': 'eq.%d' % season, 'order': 'pitcher_id,pitch_type,month'}):
        mon.setdefault((int(r['pitcher_id']), r['pitch_type']), []).append(r)
    out = {}
    for pid, p in base.items():
        total = sum(v['n'] for v in p['pitches'].values())
        if total < MIN_PITCHES:
            continue
        rel = {'relx': [], 'relz': [], 'ext': []}
        for t, v in p['pitches'].items():
            rows = mon.get((pid, t), [])
            w = [(num(r['n_pitches']) or 0) for r in rows]
            v['spin'] = wmean([(num(r['release_spin_rate']), x) for r, x in zip(rows, w)])
            v['px'] = wmean([(num(r['plate_x']), x) for r, x in zip(rows, w)])
            v['pz'] = wmean([(num(r['plate_z']), x) for r, x in zip(rows, w)])
            v['usage'] = v['n'] / total
            v['zonepct'] = v['zone'] / v['loc'] if v['loc'] else None
            v['whiffpct'] = v['whiffs'] / v['swings'] if v['swings'] else None
            v['chasepct'] = v['chase'] / v['ooz'] if v['ooz'] else None
            v['relx'] = wmean([(num(r['release_pos_x']), x) for r, x in zip(rows, w)])
            v['relz'] = wmean([(num(r['release_pos_z']), x) for r, x in zip(rows, w)])
            v['ext'] = wmean([(num(r['release_extension']), x) for r, x in zip(rows, w)])
            rel['relx'] += [(num(r['release_pos_x']), x) for r, x in zip(rows, w)]
            rel['relz'] += [(num(r['release_pos_z']), x) for r, x in zip(rows, w)]
            rel['ext'] += [(num(r['release_extension']), x) for r, x in zip(rows, w)]
        delivery = {'arm': wmean([(v['arm'], v['n']) for v in p['pitches'].values()]), 'relx': wmean(rel['relx']), 'relz': wmean(rel['relz']), 'ext': wmean(rel['ext'])}
        if any(delivery[k] is None for k in ('arm', 'relx', 'relz', 'ext')):
            continue   # no release data for him this season: no comps rather than a guess
        out[pid] = {'name': p['name'], 'team': p['team'], 'hand': p['hand'], 'n': total, 'delivery': delivery, 'pitches': p['pitches']}
    return out


def build_milb_pitchers(s, url: str, level: str, season: int) -> dict:
    """pitcher_id -> the same structure as build_pitchers, from pitch_shape_pitcher_milb. A minor-league row carries speed, ride, run, arm angle and zone/chase counts only: release point, extension, spin and mean plate
    location are None, and the distance leaves a group's missing terms out."""
    base = {}
    for r in pages(s, url, 'pitch_shape_pitcher_milb', {'select': 'pitcher_id,pitcher_name,team_abbr,p_throws,pitch_type,n_pitches,velo,ivb,hb,slot,n_swings,n_whiffs,n_loc,n_zone,n_ooz,n_chase', 'level': 'eq.%s' % level, 'season': 'eq.%d' % season, 'order': 'pitcher_id,pitch_type'}):
        pid = int(r['pitcher_id'])
        p = base.setdefault(pid, {'name': r['pitcher_name'], 'team': r['team_abbr'], 'hand': r['p_throws'], 'pitches': {}})
        p['pitches'][r['pitch_type']] = {'n': int(r['n_pitches'] or 0), 'velo': num(r['velo']), 'ivb': num(r['ivb']), 'hb': num(r['hb']), 'arm': num(r['slot']),
                                          'swings': int(r['n_swings'] or 0), 'whiffs': int(r['n_whiffs'] or 0), 'loc': int(r['n_loc'] or 0), 'zone': int(r['n_zone'] or 0), 'ooz': int(r['n_ooz'] or 0), 'chase': int(r['n_chase'] or 0)}
    out = {}
    for pid, p in base.items():
        total = sum(v['n'] for v in p['pitches'].values())
        if total < MIN_PITCHES:
            continue
        for v in p['pitches'].values():
            v.update({'spin': None, 'px': None, 'pz': None, 'relx': None, 'relz': None, 'ext': None, 'usage': v['n'] / total,
                      'zonepct': v['zone'] / v['loc'] if v['loc'] else None, 'whiffpct': v['whiffs'] / v['swings'] if v['swings'] else None, 'chasepct': v['chase'] / v['ooz'] if v['ooz'] else None})
        arm = wmean([(v['arm'], v['n']) for v in p['pitches'].values()])
        if arm is None:
            continue
        out[pid] = {'name': p['name'], 'team': p['team'], 'hand': p['hand'], 'n': total, 'delivery': {'arm': arm, 'relx': None, 'relz': None, 'ext': None}, 'pitches': p['pitches']}
    return out


def primary(p: dict) -> list:
    return [(t, v) for t, v in p['pitches'].items() if v['usage'] >= MIN_PRIMARY_USAGE and v['n'] >= MIN_PRIMARY_N and None not in (v['velo'], v['ivb'], v['hb'])]


def distance(a: dict, b: dict):
    """(D, detail) of candidate b against target a, or None when b is not a candidate (different hand, too little coverage)."""
    if a['hand'] != b['hand'] or b['n'] < MIN_CANDIDATE_PITCHES:
        return None
    pa = primary(a)
    tu = sum(v['usage'] for _, v in pa)
    if tu <= 0:
        return None
    da = a['delivery']; db = b['delivery']
    dkeys = [k for k in ('arm', 'relz', 'relx', 'ext') if da.get(k) is not None and db.get(k) is not None]   # a minor leaguer has arm angle only
    d_deliv = sum(((da[k] - db[k]) / SC[k]) ** 2 for k in dkeys) / len(dkeys) if dkeys else 0.0
    shape = loc = 0.0
    covered = 0.0
    lines = []
    for t, v in pa:
        u = v['usage'] / tu
        c = b['pitches'].get(t)
        if c and c['n'] >= MIN_CANDIDATE_PITCH_N and None not in (c['velo'], c['ivb'], c['hb']):
            sh = [((v['velo'] - c['velo']) / SC['velo']) ** 2, ((v['ivb'] - c['ivb']) / SC['ivb']) ** 2, ((v['hb'] - c['hb']) / SC['hb']) ** 2]
            if v['spin'] is not None and c['spin'] is not None:
                sh.append(((v['spin'] - c['spin']) / SC['spin']) ** 2)
            lc = []
            if v['pz'] is not None and c['pz'] is not None:
                lc.append(((v['pz'] - c['pz']) / SC['pz']) ** 2)
            if v['px'] is not None and c['px'] is not None:
                lc.append(((v['px'] - c['px']) / SC['px']) ** 2)
            if v['zonepct'] is not None and c['zonepct'] is not None:
                lc.append(((v['zonepct'] - c['zonepct']) / SC['zone']) ** 2)
            ds = sum(sh) / len(sh)
            dl = sum(lc) / len(lc) if lc else UNMATCHED
            covered += u
            lines.append({'type': t, 'usage': round(v['usage'], 3), 'theirUsage': round(c['usage'], 3), 'd': round(math.sqrt((ds * W_SHAPE + dl * W_LOCATION) / (W_SHAPE + W_LOCATION)), 3), 'his': pitch_card(c), 'target': pitch_card(v)})
        else:
            ds = dl = UNMATCHED
            lines.append({'type': t, 'usage': round(v['usage'], 3), 'theirUsage': None, 'd': None, 'his': None, 'target': pitch_card(v)})
        shape += u * ds
        loc += u * dl
    if covered < MIN_COVERAGE:
        return None
    types = set(a['pitches']) | set(b['pitches'])
    tv = 0.5 * sum(abs(a['pitches'].get(t, {}).get('usage', 0.0) - b['pitches'].get(t, {}).get('usage', 0.0)) for t in types)
    d_mix = (tv / SC['mix']) ** 2
    D = math.sqrt((W_DELIVERY * d_deliv + W_SHAPE * shape + W_LOCATION * loc + W_MIX * d_mix) / (W_DELIVERY + W_SHAPE + W_LOCATION + W_MIX))
    detail = {'delivery': {k: round(db[k], 2) for k in db}, 'coverage': round(covered, 3), 'groups': {'delivery': round(math.sqrt(d_deliv), 3), 'shape': round(math.sqrt(shape), 3), 'location': round(math.sqrt(loc), 3), 'mix': round(math.sqrt(d_mix), 3)},
              'pitches': lines, 'mix': mix(b)}
    return D, detail


def pitch_distance(v: dict, c: dict):
    """distance between two pitches of the same type: shape (2.0), delivery of that pitch (1.0), location (0.75); None when a group cannot be worked out"""
    if None in (v['velo'], v['ivb'], v['hb'], c['velo'], c['ivb'], c['hb']):
        return None
    if abs(v['velo'] - c['velo']) > WINDOW['velo'] or abs(v['ivb'] - c['ivb']) > WINDOW['ivb'] or abs(v['hb'] - c['hb']) > WINDOW['hb']:
        return None   # outside the window: not a comp for this pitch, however close it is on the rest
    sh = [((v['velo'] - c['velo']) / SC['velo']) ** 2, ((v['ivb'] - c['ivb']) / SC['ivb']) ** 2, ((v['hb'] - c['hb']) / SC['hb']) ** 2]
    if v['spin'] is not None and c['spin'] is not None:
        sh.append(((v['spin'] - c['spin']) / SC['spin']) ** 2)
    dl = [((v[k] - c[k]) / SC[k]) ** 2 for k in ('arm', 'relz', 'relx', 'ext') if v.get(k) is not None and c.get(k) is not None]
    lc = []
    if v['pz'] is not None and c['pz'] is not None:
        lc.append(((v['pz'] - c['pz']) / SC['pz']) ** 2)
    if v['px'] is not None and c['px'] is not None:
        lc.append(((v['px'] - c['px']) / SC['px']) ** 2)
    if v['zonepct'] is not None and c['zonepct'] is not None:
        lc.append(((v['zonepct'] - c['zonepct']) / SC['zone']) ** 2)
    if not dl or not lc:
        return None
    ds, dd, dloc = sum(sh) / len(sh), sum(dl) / len(dl), sum(lc) / len(lc)
    return math.sqrt((W_SHAPE * ds + W_DELIVERY * dd + W_LOCATION * dloc) / (W_SHAPE + W_DELIVERY + W_LOCATION))


def pitch_comps(ps: dict, pid, t: str, v: dict, hand=None) -> list:
    """the PITCH_TOP pitchers whose same pitch type is nearest this pitch of his"""
    res = []
    hand = hand or ps[pid]['hand']
    for cid, c in ps.items():
        if cid == pid or c['hand'] != hand:
            continue
        cp = c['pitches'].get(t)
        if not cp or cp['n'] < MIN_PITCH_COMP_N:
            continue
        d = pitch_distance(v, cp)
        if d is not None:
            res.append((d, cid, cp))
    res.sort(key=lambda x: x[0])
    return [{'id': cid, 'name': ps[cid]['name'], 'team': ps[cid]['team'], 'score': round(100 * math.exp(-d / 1.2), 1), 'd': round(d, 3), 'card': pitch_card(cp)} for d, cid, cp in res[:PITCH_TOP]]


def dist_of(vals: list, x) -> dict | None:
    """where x sits among vals: percentile (share of the values at or below it, 0-100), the 2nd and 98th percentile (the drawn range) and the median"""
    vs = sorted(v for v in vals if v is not None)
    if len(vs) < 20 or x is None:
        return None
    q = lambda f: vs[min(len(vs) - 1, max(0, int(round(f * (len(vs) - 1)))))]
    return {'pct': round(100.0 * sum(1 for v in vs if v <= x) / len(vs), 1), 'lo': round(q(0.02), 3), 'hi': round(q(0.98), 3), 'med': round(q(0.5), 3), 'n': len(vs)}


def delivery_dist(ps: dict, pid, d: dict, hand: str) -> dict:
    """the same for the whole-pitcher delivery: arm angle, release height, release side, extension against every same-hand pitcher with 500+ pitches"""
    pool = [c['delivery'] for cid, c in ps.items() if cid != pid and c['hand'] == hand and c['n'] >= MIN_CANDIDATE_PITCHES]
    out = {}
    for k in ('arm', 'relz', 'relx', 'ext'):
        r = dist_of([c.get(k) for c in pool], d.get(k))
        if r:
            out[k] = r
    return out


def pitch_grid(ps: dict, pid, t: str, v: dict, hand=None) -> dict:
    """per pitch: for each of the 12 components, how many same-hand pitchers (150+ of this pitch type) are inside tolerance at each multiplier, how many are inside on ALL of the components he has, and the nearest of those
    with the multiplier each needs (`pass`: the smallest slider setting at which it is inside on every component). A component he has no value for (a minor-league feed) is left out of `avail`, never filled in."""
    hand = hand or ps[pid]['hand']
    get = lambda d, k: d.get(GRID_ATTR.get(k, k))
    avail = [k for k in GRID_KEYS if get(v, k) is not None]
    counts = {str(m): {k: 0 for k in avail} for m in MULTS}
    allc = {str(m): 0 for m in MULTS}
    pool = 0
    cands = []
    vals = {k: [] for k in avail}
    for cid, c in ps.items():
        if cid == pid or c['hand'] != hand:
            continue
        cp = c['pitches'].get(t)
        if not cp or cp['n'] < MIN_PITCH_COMP_N:
            continue
        pool += 1
        for k in avail:
            vals[k].append(get(cp, k))
        r = {k: abs(get(v, k) - get(cp, k)) / TOL[k] for k in avail if get(cp, k) is not None}
        for k, x in r.items():
            for m in MULTS:
                if x <= m:
                    counts[str(m)][k] += 1
        mk = [k for k in avail if k in MATCH_W]
        if any(k not in r for k in mk):
            continue   # the comp lacks a component he has: it cannot be inside on all of them
        need = max(r[k] for k in mk) if mk else None
        if need is None:
            continue
        for m in MULTS:
            if need <= m:
                allc[str(m)] += 1
        if need <= MULTS[-1]:
            D = math.sqrt(sum(MATCH_W[k] * r[k] ** 2 for k in mk) / sum(MATCH_W[k] for k in mk))
            cands.append((D, need, cid, cp))
    cands.sort(key=lambda x: x[0])
    # keep the GRID_TOP nearest AT EACH slider setting (a pitcher that is inside on every component at x2 can be nearer than one inside at x1, so the overall nearest would drop some), nearest first
    keep = set()
    for m in MULTS:
        keep.update(cid for D, need, cid, cp in [c for c in cands if c[1] <= m][:GRID_TOP])
    comps = [{'id': cid, 'name': ps[cid]['name'], 'team': ps[cid]['team'], 'score': round(100 * math.exp(-D / 2), 1), 'd': round(D, 3), 'pass': round(need, 2), 'card': pitch_card(cp)} for D, need, cid, cp in cands if cid in keep]
    dist = {k: d for k in avail for d in [dist_of(vals[k], get(v, k))] if d}
    return {'pool': pool, 'avail': avail, 'match': [k for k in avail if k in MATCH_W], 'mults': MULTS, 'tol': TOL, 'counts': counts, 'all': allc, 'dist': dist, 'comps': comps}


def pitch_card(v: dict) -> dict:
    r = lambda x, d: None if x is None else round(x, d)
    return {'n': v['n'], 'usage': r(v['usage'], 3), 'velo': r(v['velo'], 1), 'ivb': r(v['ivb'], 1), 'hb': r(v['hb'], 1), 'spin': r(v['spin'], 0), 'pz': r(v['pz'], 2), 'px': r(v['px'], 2), 'zone': r(v['zonepct'], 3),
            'whiff': r(v['whiffpct'], 3), 'nSwings': v['swings'], 'chase': r(v['chasepct'], 3), 'nOoz': v['ooz'],
            'arm': r(v.get('arm'), 1), 'relz': r(v.get('relz'), 2), 'relx': r(v.get('relx'), 2), 'ext': r(v.get('ext'), 2)}


def mix(p: dict) -> dict:
    return {t: round(v['usage'], 3) for t, v in sorted(p['pitches'].items(), key=lambda kv: -kv[1]['usage']) if v['usage'] >= 0.03}


def write_rows(s, url: str, table: str, conflict: str, rows: list, a) -> None:
    if a.dump:
        import json
        json.dump(rows, open(a.dump, 'w'))
        print('dumped %d rows to %s' % (len(rows), a.dump))
    if not a.write:
        print('\nDry run: nothing written. Pass --write to upsert %d rows into %s.' % (len(rows), table))
        return
    print('\nWriting %d rows to %s in %d s. Ctrl-C to abort.' % (len(rows), table, a.wait))
    time.sleep(a.wait)
    for i in range(0, len(rows), BATCH):
        chunk = rows[i:i + BATCH]
        for k in range(5):
            r = s.post('%s/rest/v1/%s?on_conflict=%s' % (url, table, conflict), json=chunk, timeout=120,
                       headers={'Prefer': 'resolution=merge-duplicates,return=minimal', 'Content-Type': 'application/json'})
            if r.status_code in (200, 201, 204):
                break
            if k == 4:
                raise RuntimeError('[upsert %s] HTTP %s %s' % (table, r.status_code, r.text[:200]))
            time.sleep(3 * (k + 1))
    print('Wrote %d rows.' % len(rows))


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument('--seasons', default=','.join(str(x) for x in SEASONS))
    ap.add_argument('--write', action='store_true')
    ap.add_argument('--wait', type=int, default=10)
    ap.add_argument('--milb', action='store_true', help='build pitcher_comps_milb (minor-league pitchers against MLB comps) instead of pitcher_comps')
    ap.add_argument('--levels', default='aaa,fsl')
    ap.add_argument('--only', type=int, help='build one pitcher only (a quick check)')
    ap.add_argument('--dump', help='also write the built rows to this JSON file (dry-run inspection; nothing is upserted unless --write)')
    a = ap.parse_args()
    url, key = creds()
    s = requests.Session()
    s.headers.update({'apikey': key, 'Authorization': 'Bearer ' + key})
    now = datetime.now(timezone.utc).isoformat()
    rows: list = []
    table = 'pitcher_comps_milb' if a.milb else 'pitcher_comps'
    conflict = 'level,season,pitcher_id,rank' if a.milb else 'season,pitcher_id,rank'
    if a.milb:
        for yr in [int(x) for x in a.seasons.split(',') if x.strip()]:
            cands = build_pitchers(s, url, yr)
            byhand = {}
            for cid, c in cands.items():
                byhand.setdefault(c['hand'], []).append(cid)
            for lv in [x.strip() for x in a.levels.split(',') if x.strip()]:
                ms = build_milb_pitchers(s, url, lv, yr)
                print('%s %d: %d minor-league pitchers with %d+ pitches; %d MLB candidates' % (lv, yr, len(ms), MIN_PITCHES, len(cands)))
                n_with = 0
                for pid, p in ms.items():
                    if a.only and pid != a.only:
                        continue
                    res = []
                    for cid in byhand.get(p['hand'], []):
                        if cid == pid:
                            continue   # he also pitched in MLB this season: never his own comp
                        d = distance(p, cands[cid])
                        if d:
                            res.append((d[0], cid, d[1]))
                    res.sort(key=lambda x: x[0])
                    if not res:
                        continue
                    n_with += 1
                    note = {'partial': True, 'measures': ['arm angle', 'usage mix', 'speed', 'ride', 'run', 'zone rate'], 'against': 'MLB %d' % yr}
                    rows.append({'level': lv, 'season': yr, 'pitcher_id': pid, 'rank': 0, 'comp_id': pid, 'comp_name': p['name'], 'comp_team': p['team'], 'p_throws': p['hand'], 'score': None, 'dist': None, 'n_pitches': p['n'],
                                 'detail': dict(note, delivery={'arm': round(p['delivery']['arm'], 2)}, deliveryDist=delivery_dist(cands, pid, p['delivery'], p['hand']), pitches=[dict(type=t, grid=pitch_grid(cands, pid, t, v, p['hand']), **pitch_card(v)) for t, v in primary(p)], mix=mix(p)), 'updated_at': now})
                    for rank, (D, cid, det) in enumerate(res[:TOP], start=1):
                        c = cands[cid]
                        rows.append({'level': lv, 'season': yr, 'pitcher_id': pid, 'rank': rank, 'comp_id': cid, 'comp_name': c['name'], 'comp_team': c['team'], 'p_throws': c['hand'], 'score': round(100 * math.exp(-D / 1.2), 1), 'dist': round(D, 3),
                                     'n_pitches': c['n'], 'detail': dict(det, partial=True), 'updated_at': now})
                print('  %d have comps' % n_with)
        if not rows:
            print('Nothing to write.')
            return
        best = sorted(r['score'] for r in rows if r['rank'] == 1)
        print('\nBest-match score across minor-league pitchers: min %.1f, median %.1f, max %.1f (n = %d)' % (best[0], best[len(best) // 2], best[-1], len(best)))
        for ex in [r for r in rows if r['rank'] == 0][:3]:
            print('\nExample: %s (%s, %s %s), %d pitches' % (ex['comp_name'], ex['comp_team'], ex['level'], ex['season'], ex['n_pitches']))
            for r in [x for x in rows if x['pitcher_id'] == ex['pitcher_id'] and x['level'] == ex['level'] and 1 <= x['rank'] <= 3]:
                g = r['detail']['groups']
                print('   %d. %-22s %-4s score %5.1f  (delivery %.2f, shape %.2f, location %.2f, mix %.2f)' % (r['rank'], r['comp_name'], r['comp_team'], r['score'], g['delivery'], g['shape'], g['location'], g['mix']))
        print('\nSample (3 rows):')
        for r in rows[:3]:
            print('  ', {k: (v if k != 'detail' else '...') for k, v in r.items()})
        write_rows(s, url, table, conflict, rows, a)
        return
    for yr in [int(x) for x in a.seasons.split(',') if x.strip()]:
        ps = build_pitchers(s, url, yr)
        print('season %d: %d pitchers with %d+ pitches and release data' % (yr, len(ps), MIN_PITCHES))
        byhand: dict = {}
        for pid, p in ps.items():
            byhand.setdefault(p['hand'], []).append(pid)
        n_with = 0
        for pid, p in ps.items():
            if a.only and pid != a.only:
                continue
            res = []
            for cid in byhand.get(p['hand'], []):
                if cid == pid:
                    continue
                d = distance(p, ps[cid])
                if d:
                    res.append((d[0], cid, d[1]))
            res.sort(key=lambda x: x[0])
            if not res:
                continue
            n_with += 1
            rows.append({'season': yr, 'pitcher_id': pid, 'rank': 0, 'comp_id': pid, 'comp_name': p['name'], 'comp_team': p['team'], 'p_throws': p['hand'], 'score': None, 'dist': None, 'n_pitches': p['n'],
                         'detail': {'delivery': {k: round(p['delivery'][k], 2) for k in p['delivery']}, 'deliveryDist': delivery_dist(ps, pid, p['delivery'], p['hand']), 'pitches': [dict(type=t, grid=pitch_grid(ps, pid, t, v), **pitch_card(v)) for t, v in primary(p)], 'mix': mix(p)}, 'updated_at': now})
            for rank, (D, cid, det) in enumerate(res[:TOP], start=1):
                c = ps[cid]
                rows.append({'season': yr, 'pitcher_id': pid, 'rank': rank, 'comp_id': cid, 'comp_name': c['name'], 'comp_team': c['team'], 'p_throws': c['hand'], 'score': round(100 * math.exp(-D / 1.2), 1), 'dist': round(D, 3),
                             'n_pitches': c['n'], 'detail': det, 'updated_at': now})
        print('  %d pitchers have comps' % n_with)
    if not rows:
        print('Nothing to write.')
        return
    # sanity: one example, and the spread of the best match's score
    ex = [r for r in rows if r['season'] == max(x['season'] for x in rows) and r['pitcher_id'] == 607074]
    if ex:
        print('\nExample: %s (%s), %d pitches' % (ex[0]['comp_name'], ex[0]['comp_team'], ex[0]['n_pitches']))
        for r in ex[1:6]:
            g = r['detail']['groups']
            print('   %d. %-22s %-4s score %5.1f  D %.2f  (delivery %.2f, shape %.2f, location %.2f, mix %.2f, coverage %.0f%%)' % (r['rank'], r['comp_name'], r['comp_team'], r['score'], r['dist'], g['delivery'], g['shape'], g['location'], g['mix'], 100 * r['detail']['coverage']))
    if ex:
        print('   Pitch by pitch:')
        for pc_ in ex[0]['detail']['pitches']:
            g = pc_['grid']
            print('     %-2s  pool %d; inside on all %d components: x1 %d, x2 %d, x3 %d; nearest %s' % (pc_['type'], g['pool'], len(g['avail']), g['all']['1.0'], g['all']['2.0'], g['all']['3.0'], '; '.join('%s (%s, x%.2f)' % (c['name'], c['team'], c['pass']) for c in g['comps'][:3])))
    best = sorted(r['score'] for r in rows if r['rank'] == 1)
    if best:
        print('\nBest-match score across pitchers: min %.1f, median %.1f, max %.1f (n = %d)' % (best[0], best[len(best) // 2], best[-1], len(best)))
    gs = [pc_['grid'] for r in rows if r['rank'] == 0 for pc_ in r['detail']['pitches']]
    if gs:
        print('\nPitches with at least 1 / 3 / 10 pitchers inside tolerance on every component, by slider setting (n = %d pitches):' % len(gs))
        for m in MULTS:
            k = str(m)
            print('   x%.1f: %4.0f%% / %4.0f%% / %4.0f%%' % (m, 100 * sum(g['all'][k] >= 1 for g in gs) / len(gs), 100 * sum(g['all'][k] >= 3 for g in gs) / len(gs), 100 * sum(g['all'][k] >= 10 for g in gs) / len(gs)))
    print('\nSample (5 rows):')
    for r in rows[:5]:
        print('  ', {k: (v if k != 'detail' else '...') for k, v in r.items()})
    write_rows(s, url, table, conflict, rows, a)

if __name__ == '__main__':
    main()
