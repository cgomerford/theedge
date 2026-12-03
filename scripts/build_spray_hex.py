#!/usr/bin/env python3
"""
scripts/build_spray_hex.py

Builds `mlb_spray_hex` (migration 20261118120000_spray_hex.sql): the Spray Lab's stadium surface. Every ball in play is placed on the field in feet, grouped into 12-ft hexagons, and each hexagon keeps counts and
sums (balls, balls with a Statcast xwOBA, summed wOBA and xwOBA, home runs) for three batted-ball filters and three batter groups, per season and for all seasons together.

TABLE OWNERSHIP: this script is the ONLY writer of mlb_spray_hex. It reads only mlb_batted_balls (owner: scripts/build_mlb_batted_balls.py), so run it after that table is filled. No Savant fetch here.

FIELD COORDINATES (verified 2026-11-18 against Statcast's hit_distance_sc on 2026 balls: 2.5 ft per hc unit, median error 1.0 ft on home runs and 2.2 ft on fly balls in play):
  x_ft = 2.5 * (hc_x - 125.42)   positive toward right field        y_ft = 2.5 * (198.27 - hc_y)   positive toward centre field;  home plate is (0, 0).
  The field is not mirrored for left-handed hitters (a right-handed hitter pulls toward negative x). stand 'A' = all hitters.
HEXAGONS: pointy-top, circumradius R = 12 ft, axial (q, r); centre x = R*sqrt(3)*(q + r/2), y = R*1.5*r; a ball belongs to the nearest centre (cube rounding).
FILTERS  wall = fly ball or line drive, 95-105 mph, 20-35 degrees   air = fly ball or line drive   hard = fly ball or line drive at 95 mph or more.
Only balls with hc_x, hc_y, launch_speed, launch_angle present are in mlb_batted_balls, so none are dropped here; a hexagon with no balls is simply absent.

USAGE (Python 3.9: `from __future__ import annotations`; needs pandas, numpy, requests)
  python3 scripts/build_spray_hex.py                    # dry run: counts per filter, the 10 fullest hexagons and 5 sample rows; writes nothing
  python3 scripts/build_spray_hex.py --write            # 10 s to abort, then upserts every season and the all-seasons rows
"""
from __future__ import annotations

import argparse
import math
import os
import sys
import time
from datetime import date, datetime, timezone
from pathlib import Path

import numpy as np
import pandas as pd
import requests

PAGE = 1000
BATCH = 500
R_FT = 12.0
FT_PER_UNIT = 2.5
X0, Y0 = 125.42, 198.27
SQ3 = math.sqrt(3.0)
COLS = 'bb_type,launch_speed,launch_angle,hc_x,hc_y,stand,xwoba,woba_value,events'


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


def get_pages(s: requests.Session, url: str, params: dict):
    off = 0
    while True:
        last = None
        for k in range(6):
            try:
                r = s.get('%s/rest/v1/mlb_batted_balls' % url, params=dict(params, limit=PAGE, offset=off), timeout=120)
                if r.status_code == 200:
                    rows = r.json()
                    break
                last = 'HTTP %s %s' % (r.status_code, r.text[:160])
            except requests.RequestException as e:
                last = str(e)
            time.sleep(2 + 3 * k)
        else:
            raise RuntimeError('[get mlb_batted_balls] %s' % last)
        yield from rows
        if len(rows) < PAGE:
            return
        off += PAGE


def load_season(s: requests.Session, url: str, season: int) -> pd.DataFrame:
    rows: list = []
    for m in range(3, 12):
        a = date(season, m, 1)
        b = date(season, m + 1, 1)
        params = {'select': COLS, 'season': 'eq.%d' % season, 'and': '(game_date.gte.%s,game_date.lt.%s)' % (a.isoformat(), b.isoformat()), 'bb_type': 'in.(fly_ball,line_drive)',
                  'order': 'game_pk,at_bat_number,pitch_number'}
        rows.extend(get_pages(s, url, params))
    df = pd.DataFrame(rows)
    if df.empty:
        return df
    for c in ['launch_speed', 'launch_angle', 'hc_x', 'hc_y', 'xwoba', 'woba_value']:
        df[c] = pd.to_numeric(df[c], errors='coerce')
    df['season'] = season
    return df.dropna(subset=['hc_x', 'hc_y', 'launch_speed', 'launch_angle', 'woba_value'])


def hex_of(x: np.ndarray, y: np.ndarray):
    """Axial (q, r) of the pointy-top hexagon containing each point, by cube rounding."""
    qf = (SQ3 / 3.0 * x - 1.0 / 3.0 * y) / R_FT
    rf = (2.0 / 3.0 * y) / R_FT
    xf, zf = qf, rf
    yf = -xf - zf
    rx, ry, rz = np.round(xf), np.round(yf), np.round(zf)
    dx, dy, dz = np.abs(rx - xf), np.abs(ry - yf), np.abs(rz - zf)
    fix_x = (dx > dy) & (dx > dz)
    fix_y = (~fix_x) & (dy > dz)
    rx = np.where(fix_x, -ry - rz, rx)
    rz = np.where((~fix_x) & (~fix_y), -rx - ry, rz)
    return rx.astype(int), rz.astype(int)


def summarise(df: pd.DataFrame, season: int) -> list:
    out: list = []
    x = FT_PER_UNIT * (df['hc_x'].to_numpy() - X0)
    y = FT_PER_UNIT * (Y0 - df['hc_y'].to_numpy())
    q, r = hex_of(x, y)
    d = df.assign(q=q, r=r, has_x=df['xwoba'].notna().astype(int), xw=df['xwoba'].fillna(0.0), hr=(df['events'] == 'home_run').astype(int))
    ev, la = d['launch_speed'], d['launch_angle']
    filters = {'air': np.ones(len(d), dtype=bool), 'hard': (ev >= 95).to_numpy(), 'wall': ((ev >= 95) & (ev <= 105) & (la >= 20) & (la <= 35)).to_numpy()}
    stands = {'A': np.ones(len(d), dtype=bool), 'R': (d['stand'] == 'R').to_numpy(), 'L': (d['stand'] == 'L').to_numpy()}
    now = datetime.now(timezone.utc).isoformat()
    for fk, fm in filters.items():
        for sk, sm in stands.items():
            g = d[fm & sm].groupby(['q', 'r']).agg(n=('woba_value', 'size'), n_x=('has_x', 'sum'), sum_woba=('woba_value', 'sum'), sum_xwoba=('xw', 'sum'), n_hr=('hr', 'sum')).reset_index()
            for t in g.itertuples(index=False):
                out.append({'season': season, 'filter': fk, 'stand': sk, 'q': int(t.q), 'r': int(t.r), 'cx_ft': round(R_FT * SQ3 * (t.q + t.r / 2.0), 2), 'cy_ft': round(R_FT * 1.5 * t.r, 2),
                            'n': int(t.n), 'n_x': int(t.n_x), 'sum_woba': round(float(t.sum_woba), 4), 'sum_xwoba': round(float(t.sum_xwoba), 4), 'n_hr': int(t.n_hr), 'updated_at': now})
    return out


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument('--seasons', default='2023,2024,2025,2026')
    ap.add_argument('--write', action='store_true')
    ap.add_argument('--wait', type=int, default=10)
    a = ap.parse_args()
    seasons = [int(v) for v in a.seasons.split(',') if v.strip()]
    url, key = creds()
    s = requests.Session()
    s.headers.update({'apikey': key, 'Authorization': 'Bearer ' + key})
    frames = []
    rows: list = []
    for yr in seasons:
        df = load_season(s, url, yr)
        print('season %d: %d fly balls and line drives with coordinates' % (yr, len(df)))
        if df.empty:
            continue
        frames.append(df)
        rows.extend(summarise(df, yr))
    if not frames:
        print('Nothing to write.')
        return
    allf = pd.concat(frames, ignore_index=True)
    rows.extend(summarise(allf, 0))
    t = pd.DataFrame(rows)
    print('\n%d hexagon rows. By season 0 (all seasons together):' % len(rows))
    z = t[t['season'] == 0]
    for fk in ['wall', 'air', 'hard']:
        for sk in ['A', 'R', 'L']:
            g = z[(z['filter'] == fk) & (z['stand'] == sk)]
            print('  %-5s %s  %4d hexagons, %6d balls, %4d with n >= 10' % (fk, sk, len(g), g['n'].sum(), (g['n'] >= 10).sum()))
    top = z[(z['filter'] == 'wall') & (z['stand'] == 'A')].sort_values('n', ascending=False).head(10)
    print('\nFullest wall-scraper hexagons, all hitters (centre in feet; the distance is sqrt(x^2 + y^2)):')
    for u in top.itertuples(index=False):
        print('  x %7.1f y %6.1f  dist %5.1f ft  angle %6.1f deg  n=%4d  wOBA %.3f  xwOBA %.3f  HR %d' % (u.cx_ft, u.cy_ft, math.hypot(u.cx_ft, u.cy_ft), math.degrees(math.atan2(u.cx_ft, u.cy_ft)), u.n, u.sum_woba / u.n, (u.sum_xwoba / u.n_x) if u.n_x else float('nan'), u.n_hr))
    print('\nSample (5 rows):')
    for u in rows[:5]:
        print('  ', u)
    if not a.write:
        print('\nDry run: nothing written. Pass --write to upsert %d rows.' % len(rows))
        return
    print('\nWriting %d rows in %d s. Ctrl-C to abort.' % (len(rows), a.wait))
    time.sleep(a.wait)
    for i in range(0, len(rows), BATCH):
        chunk = rows[i:i + BATCH]
        for k in range(5):
            r = s.post('%s/rest/v1/mlb_spray_hex?on_conflict=season,filter,stand,q,r' % url, json=chunk, timeout=120,
                       headers={'Prefer': 'resolution=merge-duplicates,return=minimal', 'Content-Type': 'application/json'})
            if r.status_code in (200, 201, 204):
                break
            if k == 4:
                raise RuntimeError('[upsert mlb_spray_hex] HTTP %s %s' % (r.status_code, r.text[:200]))
            time.sleep(3 * (k + 1))
    print('Wrote %d rows.' % len(rows))


if __name__ == '__main__':
    main()
