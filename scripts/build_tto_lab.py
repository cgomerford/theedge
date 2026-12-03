#!/usr/bin/env python3
"""
scripts/build_tto_lab.py

Builds `tto_lab_hitters` (migration 20261116120000_tto_lab_hitters.sql): one row per batter x season behind the Three True Outcomes Lab (/mlb/lab/true-outcomes). It puts the three outcomes
(strikeouts, walks, home runs) next to production (wOBA) and the other things the lab compares them with (contact quality, air pull, ground-ball share), as counts, so any rate can show its sample.

TABLE OWNERSHIP: this script (via .github/workflows/tto-lab.yml) is the ONLY writer of tto_lab_hitters. It upserts the seasons it is given and never deletes.
RUN AFTER: build_batter_tto.py (batter_tto, Sunday 05:00 UTC) and build_contact_profile.py (batter_contact_profile, Sunday 03:00 UTC); the pitch rows come from pitch_events (nightly).

SOURCES
  batter_tto                 pa, k, bb, hr and the in-play split (gb, ld, fb, pu) per batter x season (batter_id 0 is the league row and is skipped).
  batter_contact_profile     period = 'season': n_bbe, barrel, air, pull_air, gb.
  pitch_events               the pitch that ended each plate appearance carries woba_value / woba_denom, and every tracked ball in play carries launch_speed and bb_type (launch_speed is also set on foul balls, so bb_type is what marks a ball in play). Read for the regular season only
                             (MLB Stats API /api/v1/seasons: regularSeasonStartDate .. regularSeasonEndDate, curl-verified 2026-11-16: 2026 = 2026-03-25..2026-09-27), because pitch_events also holds
                             spring and postseason rows. wOBA = sum(woba_value) / sum(woba_denom). Reads are sliced by week (PostgREST returns at most 1,000 rows a request).
CHECK: each run compares the wOBA it computes with Baseball Savant's leaderboard for the same season when --check is passed (a dry run does by default) and prints the largest gaps.

USAGE (Python 3.9: `from __future__ import annotations`)
  python3 scripts/build_tto_lab.py --seasons 2026                 # dry run: prints sanity numbers and 5 sample rows, writes nothing
  python3 scripts/build_tto_lab.py --seasons 2024,2025,2026 --write   # 10 s to abort, then upserts
"""
from __future__ import annotations

import argparse
import csv
import io
import os
import sys
import time
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

import requests

PAGE = 1000
HARD_HIT = 95.0
API = 'https://statsapi.mlb.com/api/v1'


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


class Db:
    def __init__(self):
        self.url, key = creds()
        self.s = requests.Session()
        self.s.headers.update({'apikey': key, 'Authorization': 'Bearer ' + key})

    def get(self, table: str, params: dict, tries: int = 6) -> list:
        """One page of rows. Retries on timeouts and dropped connections; raises when it still fails (no silent empty result)."""
        last = None
        for k in range(tries):
            try:
                r = self.s.get('%s/rest/v1/%s' % (self.url, table), params=params, timeout=120)
                if r.status_code == 200:
                    return r.json()
                last = 'HTTP %s %s' % (r.status_code, r.text[:160])
            except requests.RequestException as e:
                last = str(e)
            time.sleep(2 + 3 * k)
        raise RuntimeError('[get %s] %s' % (table, last))

    def pages(self, table: str, params: dict):
        off = 0
        while True:
            rows = self.get(table, dict(params, limit=PAGE, offset=off))
            yield from rows
            if len(rows) < PAGE:
                return
            off += PAGE

    def upsert(self, table: str, rows: list, conflict: str):
        for i in range(0, len(rows), 500):
            chunk = rows[i:i + 500]
            for k in range(5):
                r = self.s.post('%s/rest/v1/%s?on_conflict=%s' % (self.url, table, conflict), json=chunk, timeout=120,
                                headers={'Prefer': 'resolution=merge-duplicates,return=minimal', 'Content-Type': 'application/json'})
                if r.status_code in (200, 201, 204):
                    break
                if k == 4:
                    raise RuntimeError('[upsert %s] HTTP %s %s' % (table, r.status_code, r.text[:200]))
                time.sleep(3 * (k + 1))


def season_dates(season: int) -> tuple:
    for k in range(5):
        try:
            r = requests.get(API + '/seasons', params={'sportId': 1, 'season': season}, timeout=60)
            if r.status_code == 200:
                s = r.json()['seasons'][0]
                return date.fromisoformat(s['regularSeasonStartDate']), date.fromisoformat(s['regularSeasonEndDate'])
        except (requests.RequestException, KeyError, IndexError, ValueError):
            pass
        time.sleep(3 * (k + 1))
    raise RuntimeError('[season_dates] could not read the %s season dates from the MLB Stats API' % season)


def num(v) -> float:
    return float(v) if v is not None and v != '' else 0.0


def pitch_totals(db: Db, season: int) -> dict:
    """batter_id -> [woba_num, woba_den, ev_sum, ev_n, hh_n] over the regular season, read a week at a time."""
    start, end = season_dates(season)
    out: dict = {}
    d = start
    while d <= end:
        e = min(d + timedelta(days=6), end)
        params = {
            'select': 'batter_id,woba_value,woba_denom,launch_speed,bb_type',
            'game_date': 'gte.%s' % d.isoformat(),
            'and': '(game_date.lte.%s,or(woba_denom.eq.1,bb_type.not.is.null))' % e.isoformat(),
            'order': 'game_date,game_pk,at_bat_number,pitch_number',
        }
        for r in db.pages('pitch_events', params):
            t = out.setdefault(int(r['batter_id']), [0.0, 0, 0.0, 0, 0])
            if r.get('woba_denom') is not None and int(r['woba_denom']) == 1:
                t[0] += num(r.get('woba_value'))
                t[1] += 1
            # launch_speed is also recorded on foul balls, so only a ball in play (bb_type set) is a batted ball
            if r.get('bb_type') and r.get('launch_speed') not in (None, ''):
                ev = float(r['launch_speed'])
                t[2] += ev
                t[3] += 1
                if ev >= HARD_HIT:
                    t[4] += 1
        d = e + timedelta(days=1)
    return out


def savant_woba(season: int) -> dict:
    """Savant's leaderboard wOBA per batter (for the cross-check only)."""
    url = 'https://baseballsavant.mlb.com/leaderboard/expected_statistics?type=batter&year=%d&position=&team=&min=1&csv=true' % season
    r = requests.get(url, headers={'User-Agent': 'Mozilla/5.0'}, timeout=90)
    r.raise_for_status()
    rows = csv.DictReader(io.StringIO(r.text.lstrip('﻿')))
    return {int(x['player_id']): (float(x['woba']), int(x['pa'])) for x in rows if x.get('woba')}


def build(db: Db, season: int) -> list:
    tto = list(db.pages('batter_tto', {'select': 'batter_id,name,team,pa,k,bb,hr,gb,ld,fb,pu', 'season': 'eq.%d' % season, 'batter_id': 'gt.0', 'order': 'batter_id'}))
    cp = {int(r['batter_id']): r for r in db.pages('batter_contact_profile', {'select': 'batter_id,n_bbe,barrel,air,pull_air,gb', 'season': 'eq.%d' % season, 'period': 'eq.season', 'order': 'batter_id'})}
    pt = pitch_totals(db, season)
    now = datetime.now(timezone.utc).isoformat()
    rows = []
    for r in tto:
        b = int(r['batter_id'])
        c = cp.get(b)
        t = pt.get(b, [0.0, 0, 0.0, 0, 0])
        rows.append({
            'season': season, 'batter_id': b, 'name': r['name'], 'team': r['team'],
            'pa': int(r['pa']), 'k': int(r['k']), 'bb': int(r['bb']), 'hr': int(r['hr']),
            'gb': int(r['gb'] or 0), 'ld': int(r['ld'] or 0), 'fb': int(r['fb'] or 0), 'pu': int(r['pu'] or 0),
            'n_bbe': int(c['n_bbe']) if c else 0, 'barrel': int(c['barrel']) if c else 0, 'air': int(c['air']) if c else 0,
            'pull_air': int(c['pull_air']) if c else 0, 'gb_bbe': int(c['gb']) if c else 0,
            'woba_num': round(t[0], 3), 'woba_den': int(t[1]), 'ev_sum': round(t[2], 1), 'ev_n': int(t[3]), 'hh_n': int(t[4]),
            'updated_at': now,
        })
    return rows


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--seasons', default=str(date.today().year), help='comma-separated seasons, e.g. 2024,2025,2026')
    ap.add_argument('--write', action='store_true')
    ap.add_argument('--wait', type=int, default=10, help='seconds to wait (Ctrl-C to abort) before writing')
    ap.add_argument('--dump', help='write the built rows to this JSON file (for checking the page before the table exists); writes nothing to the database')
    ap.add_argument('--check', action='store_true', help="compare wOBA with Savant's leaderboard (on in a dry run)")
    a = ap.parse_args()
    db = Db()
    allrows = []
    for s in [int(x) for x in a.seasons.split(',')]:
        rows = build(db, s)
        with_woba = [r for r in rows if r['woba_den']]
        print('%d: %d hitters from batter_tto; %d with wOBA rows; %d with contact profile' % (s, len(rows), len(with_woba), sum(1 for r in rows if r['n_bbe'])))
        if not a.write or a.check:
            try:
                sv = savant_woba(s)
                gaps = []
                for r in with_woba:
                    if r['pa'] >= 300 and r['batter_id'] in sv:
                        gaps.append((abs(r['woba_num'] / r['woba_den'] - sv[r['batter_id']][0]), r['name'], r['woba_num'] / r['woba_den'], sv[r['batter_id']][0]))
                gaps.sort(reverse=True)
                if gaps:
                    mean = sum(g[0] for g in gaps) / len(gaps)
                    signed = sum(g[2] - g[3] for g in gaps) / len(gaps)
                    xs = [g[2] for g in gaps]; ys = [g[3] for g in gaps]
                    mx, my = sum(xs) / len(xs), sum(ys) / len(ys)
                    r = sum((x - mx) * (y - my) for x, y in zip(xs, ys)) / (sum((x - mx) ** 2 for x in xs) * sum((y - my) ** 2 for y in ys)) ** 0.5
                    print('   wOBA vs Savant, %d hitters with 300+ PA: mean gap %.4f (ours minus theirs %+.4f), correlation %.3f; largest: %s' % (len(gaps), mean, signed, r, '; '.join('%s %.3f vs %.3f' % (g[1], g[2], g[3]) for g in gaps[:3])))
            except Exception as e:  # the check is advisory; never blocks a write
                print('   (Savant check skipped: %s)' % e)
        allrows += rows
    for r in sorted(allrows, key=lambda r: -r['pa'])[:5]:
        print('   sample: %s %d %s pa=%d k=%d bb=%d hr=%d woba=%.3f ev=%.1f bbe=%d barrel=%d' % (
            r['name'], r['season'], r['team'], r['pa'], r['k'], r['bb'], r['hr'],
            r['woba_num'] / r['woba_den'] if r['woba_den'] else float('nan'), r['ev_sum'] / r['ev_n'] if r['ev_n'] else float('nan'), r['n_bbe'], r['barrel']))
    if a.dump:
        import json
        Path(a.dump).write_text(json.dumps(allrows))
        print('Dumped %d rows to %s' % (len(allrows), a.dump))
    if not a.write:
        print('Dry run: nothing written. Pass --write to upsert %d rows.' % len(allrows))
        return
    print('Writing %d rows in %d s (Ctrl-C to abort)...' % (len(allrows), a.wait))
    time.sleep(a.wait)
    db.upsert('tto_lab_hitters', allrows, 'season,batter_id')
    print('Done: %d rows upserted.' % len(allrows))


if __name__ == '__main__':
    main()
