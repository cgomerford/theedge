#!/usr/bin/env python3
"""
scripts/build_mlb_batted_balls.py

Builds `mlb_batted_balls` (migration 20261117130000_spray_lab.sql): one row per MLB regular-season ball in play, with where it was hit (hc_x, hc_y), how hard and at what angle, the batter's side, the park,
Statcast's expected wOBA and the real wOBA of the result, plus a computed spray angle where POSITIVE MEANS PULLED for both hands. It is the data layer behind the Spray Lab (/mlb/lab/spray).

TABLE OWNERSHIP: this script is the ONLY writer of mlb_batted_balls. (pitch_events and batted_ball_events are owned by fetch_statcast_events.py and hold neither hit coordinates nor the park.)
RUN BEFORE: scripts/build_sxwoba.py (the model reads this table). A nightly workflow comes in a later step; with no arguments this script refreshes the last 3 days of the current season.

SOURCE (curl/script-verified 2026-11-17 against a live Statcast Search CSV, not assumed):
  https://baseballsavant.mlb.com/statcast_search/csv?...&type=details with hfGT=R| (regular season) and hfBBT=ground_ball|line_drive|fly_ball|popup| (balls in play only), a week at a time.
  Columns used: game_pk, at_bat_number, pitch_number, game_date, game_year, batter, pitcher, stand, p_throws, home_team, away_team, inning_topbot, events, bb_type, launch_speed, launch_angle,
  hc_x, hc_y, estimated_woba_using_speedangle, woba_value, woba_denom, type. The file starts with a UTF-8 byte-order mark, which is stripped (decoded as utf-8-sig) so the first header is not corrupted.
  A ball is kept only when hc_x, hc_y, launch_speed, launch_angle, woba_denom, bb_type and stand are all present (about 0.3% of balls in play have no tracking and are dropped, never filled in).
  Savant's CSV is capped (about 25,000 rows a request); a week of balls in play is about 5,000, and a chunk that comes back near the cap stops the run rather than silently truncating.

SPRAY ANGLE: atan2(hc_x - X0, Y0 - hc_y) in degrees with X0, Y0 = 126.5, 199.0, the Contact Lab's origin (scripts/build_contact_profile.py). The raw angle is positive toward right field. A right-handed
  hitter pulls toward left field, so the raw angle is negated for 'R'; spray_angle_pull is positive when pulled, for both hands. A switch hitter is judged by the side he used on that pitch.
  CHECK printed on every run: right-handed home runs should average an hc_x BELOW 126.5 and left-handed ones ABOVE it; the share of balls pulled beyond 15 degrees should be close for the two hands.

USAGE (Python 3.9: `from __future__ import annotations`)
  python3 scripts/build_mlb_batted_balls.py --season 2025 --start-date 2025-07-01 --end-date 2025-07-14     # a dry run on a small range: prints counts, the checks and 5 sample rows, writes nothing
  python3 scripts/build_mlb_batted_balls.py --seasons 2023,2024,2025,2026 --write                           # the backfill, week by week; 10 s to abort before the first write
  python3 scripts/build_mlb_batted_balls.py --write                                                         # the refresh: the last 3 days of the current season
Progress is printed every 20% of the weeks in a season. A failed week stops the run with the reason; re-running is safe (the upsert is idempotent).
"""
from __future__ import annotations

import argparse
import io
import math
import os
import sys
import time
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

import pandas as pd
import requests

SAVANT = 'https://baseballsavant.mlb.com/statcast_search/csv'
API = 'https://statsapi.mlb.com/api/v1'
X0, Y0 = 126.5, 199.0
PULL_SECTOR = 15.0
CHUNK_DAYS = 7
CAP_WARN = 22000          # Savant caps a CSV request at about 25,000 rows; stop well short of it
PAUSE = 2.0               # seconds between Savant requests
BATCH = 500
TABLE = 'mlb_batted_balls'
BB_TYPES = ('ground_ball', 'line_drive', 'fly_ball', 'popup')
NEED = ['hc_x', 'hc_y', 'launch_speed', 'launch_angle', 'woba_denom', 'bb_type', 'stand', 'home_team', 'game_pk', 'at_bat_number', 'pitch_number', 'batter', 'pitcher', 'game_date']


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


def season_dates(season: int) -> tuple:
    """Regular-season first and last day from the MLB Stats API (free, no auth); a season in progress ends today."""
    last = None
    for k in range(5):
        try:
            r = requests.get(API + '/seasons', params={'sportId': 1, 'season': season}, timeout=60)
            if r.status_code == 200:
                s = r.json()['seasons'][0]
                start, end = date.fromisoformat(s['regularSeasonStartDate']), date.fromisoformat(s['regularSeasonEndDate'])
                return start, min(end, date.today() - timedelta(days=1))
            last = 'HTTP %s' % r.status_code
        except (requests.RequestException, KeyError, IndexError, ValueError) as e:
            last = str(e)
        time.sleep(3 * (k + 1))
    raise RuntimeError('[season_dates] could not read the %s season dates from the MLB Stats API: %s' % (season, last))


def weeks(start: date, end: date, n: int = CHUNK_DAYS):
    d = start
    while d <= end:
        e = min(d + timedelta(days=n - 1), end)
        yield d, e
        d = e + timedelta(days=1)


def savant_url(d0: date, d1: date, season: int) -> str:
    return (SAVANT + '?all=true&hfPT=&hfAB=&hfBBT=' + '%7C'.join(BB_TYPES) + '%7C&hfPR=&hfZ=&stadium=&hfBBL=&hfNewZones=&hfGT=R%7C&hfC=&hfSea=' + str(season) + '%7C&hfSit=&player_type=batter'
            '&hfOuts=&opponent=&pitcher_throws=&batter_stands=&hfSA=&game_date_gt=' + d0.isoformat() + '&game_date_lt=' + d1.isoformat() + '&hfInfield=&team=&position=&hfOutfield=&hfRO='
            '&home_road=&hfFlag=&hfPull=&metric_1=&hfInn=&min_pitches=0&min_results=0&group_by=name&sort_col=pitches&player_event_sort=api_p_release_speed&sort_order=desc&min_abs=0&type=details')


def fetch_week(d0: date, d1: date, season: int) -> pd.DataFrame:
    last = None
    for k in range(6):
        try:
            r = requests.get(savant_url(d0, d1, season), timeout=240, headers={'User-Agent': 'Mozilla/5.0'})
            if r.status_code == 200:
                df = pd.read_csv(io.StringIO(r.content.decode('utf-8-sig')), low_memory=False)   # utf-8-sig drops the byte-order mark
                if len(df) >= CAP_WARN:
                    raise RuntimeError('[fetch_week] %s to %s returned %d rows, near Savant\'s 25,000-row cap; rerun with a smaller --chunk-days' % (d0, d1, len(df)))
                return df
            last = 'HTTP %s' % r.status_code
        except requests.RequestException as e:
            last = str(e)
        time.sleep(3 + 4 * k)
    raise RuntimeError('[fetch_week] %s to %s failed after 6 tries: %s' % (d0, d1, last))


def spray_pull(hc_x: float, hc_y: float, stand: str) -> float:
    raw = math.degrees(math.atan2(hc_x - X0, Y0 - hc_y))   # positive toward right field
    return -raw if stand == 'R' else raw                    # a right-handed hitter pulls toward left field


def rnd(v, d: int):
    return None if v is None or pd.isna(v) else round(float(v), d)


def build_rows(df: pd.DataFrame) -> list:
    """Savant rows -> mlb_batted_balls rows. A ball counts only with every field the model needs; anything else is skipped, never filled in."""
    if df.empty:
        return []
    missing = [c for c in NEED if c not in df.columns]
    if missing:
        raise RuntimeError('[build_rows] Savant CSV is missing columns %s; the file format changed, stop and look' % missing)
    d = df[(df['type'] == 'X') & df['bb_type'].isin(BB_TYPES)].dropna(subset=['hc_x', 'hc_y', 'launch_speed', 'launch_angle', 'woba_denom', 'stand', 'home_team'])
    d = d[d['stand'].isin(['L', 'R'])].drop_duplicates(subset=['game_pk', 'at_bat_number', 'pitch_number'])
    out = []
    for r in d.itertuples(index=False):
        row = r._asdict()
        bat_team = row['home_team'] if row.get('inning_topbot') == 'Bot' else row.get('away_team')
        out.append({
            'game_pk': int(row['game_pk']), 'at_bat_number': int(row['at_bat_number']), 'pitch_number': int(row['pitch_number']),
            'game_date': str(row['game_date'])[:10], 'season': int(row['game_year']),
            'batter_id': int(row['batter']), 'pitcher_id': int(row['pitcher']),
            'stand': row['stand'], 'p_throws': row['p_throws'] if row.get('p_throws') in ('L', 'R') else None,
            'home_team': row['home_team'], 'bat_team': bat_team if isinstance(bat_team, str) else None,
            'events': row['events'] if isinstance(row.get('events'), str) else None, 'bb_type': row['bb_type'],
            'launch_speed': rnd(row['launch_speed'], 1), 'launch_angle': rnd(row['launch_angle'], 1),
            'hc_x': rnd(row['hc_x'], 2), 'hc_y': rnd(row['hc_y'], 2),
            'spray_angle_pull': round(spray_pull(float(row['hc_x']), float(row['hc_y']), row['stand']), 2),
            'xwoba': rnd(row.get('estimated_woba_using_speedangle'), 3), 'woba_value': rnd(row['woba_value'], 3), 'woba_denom': rnd(row['woba_denom'], 0),
            'updated_at': datetime.now(timezone.utc).isoformat(),
        })
    return [r for r in out if r['woba_value'] is not None]


def checks(rows: list) -> None:
    """The handedness and calibration checks printed on every run (see the header)."""
    if not rows:
        return
    df = pd.DataFrame(rows)
    hr = df[df['events'] == 'home_run']
    print('CHECK handedness: right-handed HR average hc_x %.1f (expect below %.1f, left field), left-handed %.1f (expect above, right field); HR n = %d R / %d L' % (
        hr[hr['stand'] == 'R']['hc_x'].mean(), X0, hr[hr['stand'] == 'L']['hc_x'].mean(), (hr['stand'] == 'R').sum(), (hr['stand'] == 'L').sum()))
    pr = df.groupby('stand')['spray_angle_pull'].apply(lambda s: (s > PULL_SECTOR).mean())
    print('CHECK calibration: share of balls pulled beyond %d degrees  R %.1f%%  L %.1f%% (the two should be close)' % (PULL_SECTOR, 100 * pr.get('R', float('nan')), 100 * pr.get('L', float('nan'))))


def upsert(url: str, key: str, rows: list) -> None:
    for i in range(0, len(rows), BATCH):
        chunk = rows[i:i + BATCH]
        for k in range(5):
            r = requests.post('%s/rest/v1/%s?on_conflict=game_pk,at_bat_number,pitch_number' % (url, TABLE), json=chunk, timeout=120,
                              headers={'apikey': key, 'Authorization': 'Bearer ' + key, 'Prefer': 'resolution=merge-duplicates,return=minimal', 'Content-Type': 'application/json'})
            if r.status_code in (200, 201, 204):
                break
            if k == 4:
                raise RuntimeError('[upsert %s] HTTP %s %s' % (TABLE, r.status_code, r.text[:200]))
            time.sleep(3 * (k + 1))


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument('--seasons', default='')
    ap.add_argument('--season', type=int, default=0, help='one season, used with --start-date/--end-date')
    ap.add_argument('--start-date')
    ap.add_argument('--end-date')
    ap.add_argument('--chunk-days', type=int, default=CHUNK_DAYS)
    ap.add_argument('--write', action='store_true')
    ap.add_argument('--wait', type=int, default=10)
    a = ap.parse_args()

    plan = []   # (season, start, end)
    if a.start_date and a.end_date:
        s0, s1 = date.fromisoformat(a.start_date), date.fromisoformat(a.end_date)
        plan.append((a.season or s0.year, s0, s1))
    elif a.seasons:
        for yr in [int(x) for x in a.seasons.split(',') if x.strip()]:
            s0, s1 = season_dates(yr)
            plan.append((yr, s0, s1))
    else:
        today = date.today()
        plan.append((today.year, today - timedelta(days=3), today - timedelta(days=1)))   # the refresh: a short overlap catches Savant's late corrections

    url, key = creds() if a.write else ('', '')
    armed = False
    total = 0
    sample_done = False
    for yr, s0, s1 in plan:
        spans = list(weeks(s0, s1, a.chunk_days))
        print('\n== %s: %s to %s, %d chunks of up to %d days ==' % (yr, s0, s1, len(spans), a.chunk_days))
        season_rows = 0
        next_pct = 20
        for i, (d0, d1) in enumerate(spans):
            rows = build_rows(fetch_week(d0, d1, yr))
            season_rows += len(rows)
            total += len(rows)
            print('  %s to %s: %d balls in play kept' % (d0, d1, len(rows)))
            if rows and not sample_done:
                sample_done = True
                print('\nSample (5 rows):')
                for r in rows[:5]:
                    print('  ', r)
                checks(rows)
            if a.write and rows:
                if not armed:
                    print('\nWriting to %s in %d s. Ctrl-C to abort.' % (TABLE, a.wait))
                    time.sleep(a.wait)
                    armed = True
                upsert(url, key, rows)
            if (i + 1) * 100 // len(spans) >= next_pct:
                print('  ... %d%% of %s chunks done (%d rows so far)' % ((i + 1) * 100 // len(spans), yr, season_rows))
                next_pct += 20
            time.sleep(PAUSE)
        print('%s: %d balls in play%s' % (yr, season_rows, ' written' if a.write else ' (dry run, nothing written)'))
    print('\nDone. %d rows %s.' % (total, 'written' if a.write else 'found; pass --write to store them'))


if __name__ == '__main__':
    main()
