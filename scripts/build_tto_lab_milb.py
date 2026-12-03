#!/usr/bin/env python3
"""
scripts/build_tto_lab_milb.py

Builds `tto_lab_hitters_milb` (migration 20261117120000_tto_lab_hitters_milb.sql): one row per batter x level x season behind the minor-league view of the Three True Outcomes Lab
(/mlb/lab/true-outcomes). Counts only: plate appearances, strikeouts, walks and home runs, so every rate on the page can show its sample.

TABLE OWNERSHIP: this script (via .github/workflows/tto-lab.yml) is the ONLY writer of tto_lab_hitters_milb. It upserts the level x season pairs it is given and never deletes.
RUN AFTER: build_games.py and build_milb_pa.py for the same levels and seasons (milb_pa is read through the SQL function tto_lab_milb_counts, so the counting happens in Postgres).

SOURCES
  milb_pa via rpc/tto_lab_milb_counts   plate appearances, strikeouts, walks (walk + intent_walk), home runs per batter for one level and season (Single-A 'a' includes the Florida State League).
  MLB Stats API (free, no auth)         /api/v1/people?personIds=...   -> people[].fullName   and   /api/v1/teams?sportId=S&season=Y -> teams[].id / abbreviation (the team of his latest plate appearance).
Only hitters with 100+ plate appearances are stored (the page cannot show a rate on less).

USAGE (Python 3.9: `from __future__ import annotations`)
  python3 scripts/build_tto_lab_milb.py --seasons 2025 --levels aaa            # dry run: prints counts and 5 sample rows, writes nothing
  python3 scripts/build_tto_lab_milb.py --seasons 2023,2024,2025,2026 --levels aaa,aa,higha,a --write   # 10 s to abort, then upserts
"""
from __future__ import annotations

import argparse
import os
import sys
import time
from pathlib import Path

import requests

PAGE = 1000
API = 'https://statsapi.mlb.com/api/v1'
SPORT = {'aaa': 11, 'aa': 12, 'higha': 13, 'a': 14}
MIN_PA = 100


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


def retry(fn, what: str, tries: int = 6):
    last = None
    for k in range(tries):
        try:
            return fn()
        except (requests.RequestException, ValueError, KeyError) as e:
            last = str(e)
        time.sleep(2 + 3 * k)
    raise RuntimeError('[%s] %s' % (what, last))


def counts(url: str, key: str, level: str, season: int) -> list:
    """Every batter's counts at one level and season, read a page at a time (PostgREST returns at most 1,000 rows a request)."""
    out: list = []
    off = 0
    while True:
        def go(o=off):
            r = requests.post('%s/rest/v1/rpc/tto_lab_milb_counts' % url, params={'limit': PAGE, 'offset': o}, timeout=180,
                              headers={'apikey': key, 'Authorization': 'Bearer ' + key, 'Content-Type': 'application/json'},
                              json={'p_level': level, 'p_season': season})
            if r.status_code != 200:
                raise ValueError('HTTP %s %s' % (r.status_code, r.text[:160]))
            return r.json()
        page = retry(go, 'counts %s %s' % (level, season))
        out.extend(page)
        if len(page) < PAGE:
            return out
        off += PAGE


def names(ids: list) -> dict:
    out: dict = {}
    for i in range(0, len(ids), 100):
        chunk = ids[i:i + 100]
        def go():
            r = requests.get(API + '/people', params={'personIds': ','.join(str(x) for x in chunk)}, timeout=60)
            r.raise_for_status()
            return r.json().get('people', [])
        for p in retry(go, 'people'):
            out[int(p['id'])] = p.get('fullName')
        time.sleep(0.2)
    return out


def teams(level: str, season: int) -> dict:
    def go():
        r = requests.get(API + '/teams', params={'sportId': SPORT[level], 'season': season}, timeout=60)
        r.raise_for_status()
        return r.json().get('teams', [])
    return {int(t['id']): t.get('abbreviation') for t in retry(go, 'teams')}


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument('--seasons', required=True)
    ap.add_argument('--levels', default='aaa,aa,higha,a')
    ap.add_argument('--write', action='store_true')
    ap.add_argument('--wait', type=int, default=10)
    a = ap.parse_args()
    seasons = [int(x) for x in a.seasons.split(',') if x.strip()]
    levels = [x.strip() for x in a.levels.split(',') if x.strip()]
    bad = [l for l in levels if l not in SPORT]
    if bad:
        print('ERROR: unknown level %s (use aaa, aa, higha, a)' % ','.join(bad))
        sys.exit(1)
    url, key = creds()
    rows: list = []
    for lv in levels:
        for yr in seasons:
            got = [c for c in counts(url, key, lv, yr) if int(c['pa']) >= MIN_PA]
            if not got:
                print('%s %s: no hitters with %d+ PA in milb_pa (run build_games.py and build_milb_pa.py for it first); skipped' % (lv, yr, MIN_PA))
                continue
            nm, tm = names([int(c['batter_id']) for c in got]), teams(lv, yr)
            n0 = len(rows)
            for c in got:
                rows.append({'season': yr, 'level': lv, 'batter_id': int(c['batter_id']), 'name': nm.get(int(c['batter_id'])), 'team': tm.get(int(c['team_id'])) if c.get('team_id') is not None else None,
                             'pa': int(c['pa']), 'k': int(c['k']), 'bb': int(c['bb']), 'hr': int(c['hr'])})
            tot = sum(r['pa'] for r in rows[n0:])
            print('%s %s: %d hitters, %d PA, K %.1f%%  BB %.1f%%  HR %.1f%%' % (lv, yr, len(rows) - n0, tot,
                  100.0 * sum(r['k'] for r in rows[n0:]) / tot, 100.0 * sum(r['bb'] for r in rows[n0:]) / tot, 100.0 * sum(r['hr'] for r in rows[n0:]) / tot))
    if not rows:
        print('Nothing to write.')
        return
    print('Sample (5 rows):')
    for r in rows[:5]:
        print('  ', r)
    if not a.write:
        print('Dry run: nothing written. Pass --write to upsert %d rows.' % len(rows))
        return
    if a.wait:
        print('Writing %d rows in %d s. Ctrl-C to abort.' % (len(rows), a.wait))
        time.sleep(a.wait)
    for i in range(0, len(rows), 500):
        chunk = rows[i:i + 500]
        for k in range(5):
            r = requests.post('%s/rest/v1/tto_lab_hitters_milb?on_conflict=season,level,batter_id' % url, json=chunk, timeout=120,
                              headers={'apikey': key, 'Authorization': 'Bearer ' + key, 'Prefer': 'resolution=merge-duplicates,return=minimal', 'Content-Type': 'application/json'})
            if r.status_code in (200, 201, 204):
                break
            if k == 4:
                raise RuntimeError('[upsert tto_lab_hitters_milb] HTTP %s %s' % (r.status_code, r.text[:200]))
            time.sleep(3 * (k + 1))
    print('Wrote %d rows.' % len(rows))


if __name__ == '__main__':
    main()
