"""
scripts/build_games.py

Builds `games`: one row per game for MLB, Spring Training, Triple-A, Double-A, High-A, Single-A, the Florida State League and the Arizona Fall League, so a pitch (pitch_events, pitch_events_milb) can be tied to
a club, a date, a level and a game type. pitch_events has no team column, so every "by club" measure on the new lab pages joins through this table.

TABLE OWNERSHIP: this script (via .github/workflows/build-games.yml) is the ONLY writer of `games` (migrations 20261114100000_lab_foundation.sql and 20261114110000_games_level_codes.sql).

SOURCE (curl-verified 2026-11-14): MLB Stats API /api/v1/schedule?sportId=<n>&startDate=&endDate=&gameType=. Each game has gamePk, gameType, season, officialDate, status.detailedState and
teams.home|away.team.id with .score; the schedule does NOT carry club abbreviations, so they come from /api/v1/teams?sportId=<n>&season=<y> (field `abbreviation`).
LEVELS: sport 1 = mlb (regular and postseason) and st (game type S: Spring Training); 11 = aaa; 12 = aa; 13 = higha; 14 = a, except league 123 which is fsl (a second call with leagueId=123 names them);
17 with leagueId 119 = afl. These are the same ids the minor-league importer uses (src/lib/milb-shape/levels.ts).

USAGE
  python3 scripts/build_games.py                                  # the last 10 days, every level (the nightly run)
  python3 scripts/build_games.py --start 2021-03-01 --end 2026-11-13 --dry-run
  python3 scripts/build_games.py --start 2021-03-01 --end 2026-11-13                 # the backfill: prints a 5-row sample, waits 10 seconds (Ctrl+C to abort), then upserts
Python 3.9: uses `from __future__ import annotations`.
"""
from __future__ import annotations

import argparse
import os
import sys
import time
from collections import Counter
from datetime import date, datetime, timedelta

import requests

API = 'https://statsapi.mlb.com/api/v1'
POST_TYPES = 'F,D,L,W'
# (level code, sportId, leagueId or None, game types)
FEEDS = [
    ('mlb', 1, None, 'R,' + POST_TYPES),
    ('st', 1, None, 'S'),
    ('aaa', 11, None, 'R,' + POST_TYPES),
    ('aa', 12, None, 'R,' + POST_TYPES),
    ('higha', 13, None, 'R,' + POST_TYPES),
    ('a', 14, None, 'R,' + POST_TYPES),
    ('fsl', 14, 123, 'R,' + POST_TYPES),
    ('afl', 17, 119, 'R,' + POST_TYPES),
]
BATCH = 500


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


def get(path: str, params: dict, tries: int = 4):
    """GET with retries; raises on a final failure so a partial run never looks complete."""
    last = None
    for k in range(tries):
        try:
            r = requests.get(API + path, params=params, timeout=60)
            if r.status_code == 200:
                return r.json()
            last = 'HTTP %s' % r.status_code
        except requests.RequestException as e:
            last = str(e)
        time.sleep(2 * (k + 1))
    raise RuntimeError('[get] %s %s failed: %s' % (path, params, last))


_abbr_cache: dict = {}


def abbrs(sport_id: int, season: int) -> dict:
    k = (sport_id, season)
    if k not in _abbr_cache:
        d = get('/teams', {'sportId': sport_id, 'season': season})
        _abbr_cache[k] = {t['id']: t.get('abbreviation') for t in d.get('teams', [])}
    return _abbr_cache[k]


def month_chunks(start: date, end: date):
    cur = start
    while cur <= end:
        nxt = min(end, (cur.replace(day=1) + timedelta(days=32)).replace(day=1) - timedelta(days=1))
        yield cur, nxt
        cur = nxt + timedelta(days=1)


def rows_for(level: str, sport: int, league, types: str, start: date, end: date) -> list:
    out = []
    for a, b in month_chunks(start, end):
        params = {'sportId': sport, 'startDate': a.isoformat(), 'endDate': b.isoformat(), 'gameType': types}
        if league:
            params['leagueId'] = league
        d = get('/schedule', params)
        for day in d.get('dates', []):
            for g in day.get('games', []):
                h, w = g['teams']['home'], g['teams']['away']
                season = int(g.get('season') or str(g['officialDate'])[:4])
                ab = abbrs(sport, season)
                out.append({
                    'game_pk': int(g['gamePk']), 'game_date': g['officialDate'], 'season': season, 'level': level, 'game_type': g['gameType'],
                    'home_team_id': int(h['team']['id']), 'away_team_id': int(w['team']['id']),
                    'home_abbr': ab.get(h['team']['id']), 'away_abbr': ab.get(w['team']['id']),
                    'home_score': h.get('score'), 'away_score': w.get('score'), 'status': g.get('status', {}).get('detailedState'),
                })
        time.sleep(0.15)
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--start')
    ap.add_argument('--end')
    ap.add_argument('--days', type=int, default=10, help='when no dates are given: this many days back from today')
    ap.add_argument('--levels', default=','.join(f[0] for f in FEEDS))
    ap.add_argument('--dry-run', action='store_true')
    ap.add_argument('--wait', type=int, default=10, help='seconds to abort (Ctrl+C) before the upsert')
    a = ap.parse_args()
    end = datetime.strptime(a.end, '%Y-%m-%d').date() if a.end else date.today()
    start = datetime.strptime(a.start, '%Y-%m-%d').date() if a.start else end - timedelta(days=a.days)
    want = set(a.levels.split(','))
    rows: dict = {}
    t0 = time.time()
    for level, sport, league, types in FEEDS:
        if level not in want:
            continue
        got = rows_for(level, sport, league, types, start, end)
        print('%-6s %6d games  (%s to %s)' % (level, len(got), start, end))
        for r in got:
            rows[(r['game_pk'], r['level'])] = r
    # a Florida State League game is also returned by the all-of-Single-A call: it belongs to fsl only
    fsl = {pk for (pk, lv) in rows if lv == 'fsl'}
    for key in [k for k in rows if k[1] == 'a' and k[0] in fsl]:
        del rows[key]
    final = {}
    for (pk, lv), r in rows.items():
        final[pk] = r   # game_pk is the primary key: one level per game
    out = sorted(final.values(), key=lambda r: (r['game_date'], r['game_pk']))
    print('\nTotal %d games in %.0fs. By level and type:' % (len(out), time.time() - t0), dict(Counter((r['level'], r['game_type']) for r in out)))
    print('\nSANITY SAMPLE (5 rows):')
    for r in out[:: max(1, len(out) // 5)][:5]:
        print('  ', r)
    if not out:
        print('Nothing to write.')
        return
    if a.dry_run:
        print('\nDRY RUN: nothing written.')
        return
    url, key = creds()
    print('\nWriting %d rows in %d seconds. Press Ctrl+C to abort.' % (len(out), a.wait))
    time.sleep(a.wait)
    h = {'apikey': key, 'Authorization': 'Bearer ' + key, 'Content-Type': 'application/json', 'Prefer': 'resolution=merge-duplicates,return=minimal'}
    for i in range(0, len(out), BATCH):
        last = None
        for k in range(5):   # a dropped connection is retried (the upsert is idempotent); only a final failure stops the run
            try:
                r = requests.post('%s/rest/v1/games?on_conflict=game_pk' % url, headers=h, json=out[i:i + BATCH], timeout=120)
                if r.status_code in (200, 201, 204):
                    last = None
                    break
                last = 'HTTP %s %s' % (r.status_code, r.text[:200])
            except requests.RequestException as e:
                last = str(e)
            time.sleep(3 * (k + 1))
        if last:
            raise RuntimeError('[write] games batch %d failed: %s' % (i, last))
        if (i // BATCH) % 10 == 0:
            print('  wrote %d/%d' % (min(i + BATCH, len(out)), len(out)))
    print('Done: %d games written.' % len(out))


if __name__ == '__main__':
    main()
