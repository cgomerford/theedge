#!/usr/bin/env python3
"""
scripts/build_milb_pitch_maps.py

Builds `milb_pitch_maps`: for every minor leaguer, level and season, a compact summary of the pitches he FACED as a batter (role 'bat') and the pitches he THREW as a pitcher (role 'pitch'):
a location grid for hot zones, up to 300 sampled pitch points for the pitch map, up to 200 balls in play for a spray chart (batters), and batted-ball counts by trajectory overall and by month
(so a change in how he hits the ball shows up). It feeds the pitch map, hot-zone and "is he topping the ball" parts of The MLB test (/mlb/lab/mlb-test).

TABLE OWNERSHIP: this script is the ONLY writer of `milb_pitch_maps` and `milb_pitch_maps_games` (migration 20261114140000_milb_pitch_maps.sql; run it yourself first). It reads game ids and levels from
`games` (owner: scripts/build_games.py), so run that for the same seasons first.

SOURCE (curl-verified 2026-11-14): /api/v1/game/{gamePk}/playByPlay. allPlays[].matchup.batter.id / pitcher.id, result.eventType; allPlays[].playEvents[] with isPitch true: details.call.code
(B ball, *B ball in dirt, C called strike, S/W swinging strike, T foul tip, F/L foul, X/D/E in play, H hit by pitch), pitchData.coordinates.pX / pZ (feet, catcher's view), pitchData.strikeZoneTop /
strikeZoneBottom; on the in-play pitch hitData.launchSpeed / launchAngle / trajectory / coordinates.coordX|coordY. Pitch location exists at Triple-A and Single-A (High-A has only the pitch type, Double-A
nothing): a level without location simply gets an empty grid (tracked = 0); batted-ball data exists at every level. A game is about 650 KB, so a season of one level is ~2,000 games and 20 to 40 minutes.

MODES
  full         recompute each (level, season) from every game and OVERWRITE its rows. Use for the backfill.
  incremental  only games not yet in milb_pitch_maps_games; their counts are ADDED to the existing rows. Use for the nightly run (a re-run never counts a game twice: the ledger).

USAGE (Python 3.9: `from __future__ import annotations`)
  python3 scripts/build_milb_pitch_maps.py --pks 781159,781160 --test-level aaa --test-season 2025       # dry run on two named games, prints what it would write
  python3 scripts/build_milb_pitch_maps.py --seasons 2025 --levels aaa --limit-games 40                    # dry run on 40 real games
  python3 scripts/build_milb_pitch_maps.py --seasons 2025-2026 --levels aaa,fsl,a,higha,aa --write         # the backfill: 10 s to abort, writes after each level-season
  python3 scripts/build_milb_pitch_maps.py --mode incremental --seasons 2026 --levels aaa,fsl,a,higha,aa --write   # the nightly run
"""
from __future__ import annotations

import argparse
import json
import math
import os
import sys
import threading
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

import requests

API = 'https://statsapi.mlb.com/api/v1'
LEVELS = ['aaa', 'aa', 'higha', 'a', 'fsl']
WORKERS = 4
BATCH = 150
NX, NZ, STEP, X0, Z0 = 12, 16, 0.25, -1.5, 0.5
CELL_KEYS = ('n', 'sw', 'wh', 'cs', 'ab', 'h', 'tb', 'k')
MAX_POINTS, MAX_SPRAY = 300, 200
HIT_TB = {'single': 1, 'double': 2, 'triple': 3, 'home_run': 4}
NOT_AB = {'walk', 'intent_walk', 'hit_by_pitch', 'sac_fly', 'sac_bunt', 'sac_fly_double_play', 'sac_bunt_double_play', 'catcher_interf'}
TRAJ = {'ground_ball': 'gb', 'bunt_grounder': 'gb', 'line_drive': 'ld', 'bunt_line_drive': 'ld', 'fly_ball': 'fb', 'popup': 'pu', 'bunt_popup': 'pu'}
_local = threading.local()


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


def session() -> requests.Session:
    if not hasattr(_local, 's'):
        _local.s = requests.Session()
    return _local.s


def get(path: str, tries: int = 7):
    last = None
    for k in range(tries):
        try:
            r = session().get(API + path, timeout=90)
            if r.status_code == 200:
                return r.json()
            last = 'HTTP %s' % r.status_code
        except requests.RequestException as e:
            last = str(e)
        _local.s = requests.Session()
        time.sleep(min(30, 2 * (k + 1) ** 1.5))
    raise RuntimeError('[get] %s failed: %s' % (path, last))


def thin(a: list, cap: int) -> list:
    """Keep at most `cap` items spread evenly across the list (order preserved)."""
    if len(a) <= cap:
        return a
    return [a[int(i * len(a) / cap)] for i in range(cap)]


def bcounts() -> dict:
    return {'n': 0, 'gb': 0, 'ld': 0, 'fb': 0, 'pu': 0, 'hard': 0, 'ev_sum': 0.0, 'ev_n': 0, 'la_sum': 0.0, 'la_n': 0}


class Agg:
    def __init__(self):
        self.pitches = 0
        self.tracked = 0
        self.bip = 0
        self.sz = [0.0, 0.0, 0]
        self.cells = {k: [0] * (NX * NZ) for k in CELL_KEYS}
        self.points: list = []
        self.spray: list = []
        self.batted = bcounts()
        self.monthly: dict = {}

    def add_batted(self, month: str, hit: dict):
        for d in (self.batted, self.monthly.setdefault(month, bcounts())):
            t = TRAJ.get(hit.get('trajectory'))
            if t:
                d['n'] += 1
                d[t] += 1
            ev, la = hit.get('launchSpeed'), hit.get('launchAngle')
            if ev is not None:
                d['ev_sum'] += float(ev)
                d['ev_n'] += 1
                if float(ev) >= 95:
                    d['hard'] += 1
            if la is not None:
                d['la_sum'] += float(la)
                d['la_n'] += 1

    def merge(self, o: 'Agg'):
        self.pitches += o.pitches
        self.tracked += o.tracked
        self.bip += o.bip
        for i in range(3):
            self.sz[i] += o.sz[i]
        for k in CELL_KEYS:
            self.cells[k] = [a + b for a, b in zip(self.cells[k], o.cells[k])]
        self.points = thin(self.points + o.points, MAX_POINTS)
        self.spray = thin(self.spray + o.spray, MAX_SPRAY)
        for src, dst in ((o.batted, self.batted),):
            for k in dst:
                dst[k] += src[k]
        for m, c in o.monthly.items():
            d = self.monthly.setdefault(m, bcounts())
            for k in d:
                d[k] += c[k]

    def to_row(self, role: str, pid: int, level: str, season: int) -> dict:
        n = self.sz[2]
        return {
            'role': role, 'player_id': pid, 'level': level, 'season': season, 'pitches': self.pitches, 'tracked': self.tracked, 'bip': self.bip,
            'sz_top': round(self.sz[0] / n, 3) if n else None, 'sz_bot': round(self.sz[1] / n, 3) if n else None,
            'cells': {'x0': X0, 'z0': Z0, 'step': STEP, 'nx': NX, 'nz': NZ, **self.cells} if self.tracked else None,
            'points': thin(self.points, MAX_POINTS) or None, 'spray': thin(self.spray, MAX_SPRAY) or None,
            'batted': {k: (round(v, 1) if isinstance(v, float) else v) for k, v in self.batted.items()},
            'monthly': {m: {k: (round(v, 1) if isinstance(v, float) else v) for k, v in c.items()} for m, c in sorted(self.monthly.items())},
        }

    @staticmethod
    def from_row(r: dict) -> 'Agg':
        a = Agg()
        a.pitches, a.tracked, a.bip = int(r.get('pitches') or 0), int(r.get('tracked') or 0), int(r.get('bip') or 0)
        n = a.tracked
        a.sz = [float(r['sz_top'] or 0) * n, float(r['sz_bot'] or 0) * n, n] if r.get('sz_top') is not None else [0.0, 0.0, 0]
        c = r.get('cells') or {}
        for k in CELL_KEYS:
            if c.get(k):
                a.cells[k] = list(c[k])
        a.points, a.spray = list(r.get('points') or []), list(r.get('spray') or [])
        a.batted = {**bcounts(), **(r.get('batted') or {})}
        a.monthly = {m: {**bcounts(), **v} for m, v in (r.get('monthly') or {}).items()}
        return a


def code_of(call: str, in_play: bool, event: str) -> int:
    """0 ball, 1 called strike, 2 swing and miss, 3 foul, 4 in play out, 5 in play hit, 6 home run."""
    if in_play or call in ('X', 'D', 'E'):
        return 6 if event == 'home_run' else 5 if event in HIT_TB else 4
    if call in ('C',):
        return 1
    if call in ('S', 'W', 'T', 'M', 'Q'):
        return 2
    if call in ('F', 'L', 'R'):
        return 3
    return 0


def process_game(plays: list, level: str, season: int, month: str, aggs: dict) -> None:
    for p in plays:
        m = p.get('matchup') or {}
        bat, pit = (m.get('batter') or {}).get('id'), (m.get('pitcher') or {}).get('id')
        if not bat or not pit:
            continue
        event = (p.get('result') or {}).get('eventType') or ''
        pitches = [e for e in p.get('playEvents', []) if e.get('isPitch')]
        for idx, e in enumerate(pitches):
            det = e.get('details') or {}
            call = (det.get('call') or {}).get('code') or ''
            in_play = bool(det.get('isInPlay'))
            code = code_of(call, in_play, event)
            pdata = e.get('pitchData') or {}
            co = pdata.get('coordinates') or {}
            px, pz = co.get('pX'), co.get('pZ')
            last = idx == len(pitches) - 1
            hit = e.get('hitData') if in_play else None
            for role, pid in (('bat', bat), ('pitch', pit)):
                a = aggs.setdefault((role, pid, level, season), Agg())
                a.pitches += 1
                if px is not None and pz is not None:
                    a.tracked += 1
                    a.points.append([round(px, 2), round(pz, 2), code])
                    if len(a.points) > 3 * MAX_POINTS:
                        a.points = thin(a.points, 2 * MAX_POINTS)
                    if pdata.get('strikeZoneTop') is not None and pdata.get('strikeZoneBottom') is not None:
                        a.sz[0] += float(pdata['strikeZoneTop'])
                        a.sz[1] += float(pdata['strikeZoneBottom'])
                        a.sz[2] += 1
                    ix, iz = math.floor((px - X0) / STEP), math.floor((pz - Z0) / STEP)
                    if 0 <= ix < NX and 0 <= iz < NZ:
                        c = iz * NX + ix
                        a.cells['n'][c] += 1
                        if code >= 2:
                            a.cells['sw'][c] += 1
                        if code == 2:
                            a.cells['wh'][c] += 1
                        if code == 1:
                            a.cells['cs'][c] += 1
                        if last:
                            if event not in NOT_AB and event:
                                a.cells['ab'][c] += 1
                            if event in HIT_TB:
                                a.cells['h'][c] += 1
                                a.cells['tb'][c] += HIT_TB[event]
                            if event in ('strikeout', 'strikeout_double_play'):
                                a.cells['k'][c] += 1
                if hit:
                    a.bip += 1
                    a.add_batted(month, hit)
                    c2 = hit.get('coordinates') or {}
                    if role == 'bat' and c2.get('coordX') is not None and c2.get('coordY') is not None:
                        a.spray.append([round(c2['coordX'], 1), round(c2['coordY'], 1), code])
                        if len(a.spray) > 3 * MAX_SPRAY:
                            a.spray = thin(a.spray, 2 * MAX_SPRAY)


def rest_get(url: str, key: str, table: str, params: dict, page: int = 1000) -> list:
    h = {'apikey': key, 'Authorization': 'Bearer ' + key}
    out, off = [], 0
    while True:
        r = requests.get('%s/rest/v1/%s' % (url, table), headers={**h, 'Range': '%d-%d' % (off, off + page - 1)}, params=params, timeout=90)
        if r.status_code not in (200, 206):
            raise RuntimeError('[%s] HTTP %s %s' % (table, r.status_code, r.text[:200]))
        rows = r.json()
        out += rows
        if len(rows) < page:
            return out
        off += page


def rest_upsert(url: str, key: str, table: str, rows: list, conflict: str):
    h = {'apikey': key, 'Authorization': 'Bearer ' + key, 'Content-Type': 'application/json', 'Prefer': 'resolution=merge-duplicates,return=minimal'}
    for i in range(0, len(rows), BATCH):
        last = None
        for k in range(5):
            try:
                r = requests.post('%s/rest/v1/%s?on_conflict=%s' % (url, table, conflict), headers=h, json=rows[i:i + BATCH], timeout=180)
                if r.status_code in (200, 201, 204):
                    last = None
                    break
                last = 'HTTP %s %s' % (r.status_code, r.text[:200])
            except requests.RequestException as e:
                last = str(e)
            time.sleep(3 * (k + 1))
        if last:
            raise RuntimeError('[write] %s batch failed: %s' % (table, last))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--seasons')
    ap.add_argument('--levels', default=','.join(LEVELS))
    ap.add_argument('--mode', choices=['full', 'incremental'], default='full')
    ap.add_argument('--limit-games', type=int)
    ap.add_argument('--pks', help='comma-separated game ids to test (no database read)')
    ap.add_argument('--test-level', default='aaa')
    ap.add_argument('--test-season', type=int, default=2025)
    ap.add_argument('--write', action='store_true')
    ap.add_argument('--wait', type=int, default=10)
    a = ap.parse_args()
    levels = [x for x in a.levels.split(',') if x in LEVELS]
    t0 = time.time()
    jobs = []   # (season, level, [(pk, date)])
    url = key = None
    if a.pks:
        jobs.append((a.test_season, a.test_level, [(int(x), '%d-06-01' % a.test_season) for x in a.pks.split(',')]))
    else:
        url, key = creds()
        if a.seasons:
            lo, _, hi = a.seasons.partition('-')
            seasons = list(range(int(lo), int(hi or lo) + 1))
        else:
            seasons = [time.gmtime().tm_year]
        for season in seasons:
            for lv in levels:
                games = rest_get(url, key, 'games', {'select': 'game_pk,game_date,status', 'season': 'eq.%d' % season, 'level': 'eq.%s' % lv, 'game_type': 'in.(R,F,D,L,W)'})
                games = [g for g in games if str(g.get('status') or '').startswith(('Final', 'Completed'))]
                if a.mode == 'incremental':
                    done = {int(x['game_pk']) for x in rest_get(url, key, 'milb_pitch_maps_games', {'select': 'game_pk', 'level': 'eq.%s' % lv, 'season': 'eq.%d' % season})}
                    games = [g for g in games if int(g['game_pk']) not in done]
                pairs = sorted((int(g['game_pk']), g['game_date']) for g in games)
                if a.limit_games:
                    pairs = pairs[:a.limit_games]
                jobs.append((season, lv, pairs))
    confirmed = False
    for season, lv, pairs in jobs:
        print('\n== %d %s: %d games (%s)' % (season, lv, len(pairs), a.mode))
        if not pairs:
            continue
        aggs: dict = {}
        done_n, mark = 0, 0.2
        with ThreadPoolExecutor(max_workers=WORKERS) as ex:
            futs = {ex.submit(get, '/game/%d/playByPlay' % pk): (pk, d) for pk, d in pairs}
            for f in as_completed(futs):
                pk, d = futs[f]
                process_game(f.result().get('allPlays', []), lv, season, str(d)[:7], aggs)   # a failed game raises here: the run stops rather than leaving a quiet gap
                done_n += 1
                if done_n / len(pairs) >= mark:
                    print('   %d%% (%d/%d games, %d player rows, %.0fs)' % (round(100 * done_n / len(pairs)), done_n, len(pairs), len(aggs), time.time() - t0))
                    mark += 0.2
        rows = []
        existing = {}
        if a.mode == 'incremental' and a.write and aggs:
            for role in ('bat', 'pitch'):
                ids = sorted({pid for (r, pid, _l, _s) in aggs if r == role})
                for i in range(0, len(ids), BATCH):
                    for r in rest_get(url, key, 'milb_pitch_maps', {'select': '*', 'role': 'eq.' + role, 'level': 'eq.' + lv, 'season': 'eq.%d' % season, 'player_id': 'in.(%s)' % ','.join(map(str, ids[i:i + BATCH]))}):
                        existing[(r['role'], int(r['player_id']), r['level'], int(r['season']))] = r
        for (role, pid, level, sn), agg in aggs.items():
            if existing.get((role, pid, level, sn)):
                base = Agg.from_row(existing[(role, pid, level, sn)])
                base.merge(agg)
                agg = base
            rows.append(agg.to_row(role, pid, level, sn))
        tracked = sum(1 for r in rows if r['tracked'])
        print('   %d rows (%d with pitch locations), avg %d KB' % (len(rows), tracked, (sum(len(json.dumps(r)) for r in rows[:200]) // max(1, min(200, len(rows)))) // 1024 if rows else 0))
        if not confirmed:
            print('\nSANITY SAMPLE (5 rows, shortened):')
            for r in rows[:: max(1, len(rows) // 5)][:5]:
                print('  ', {k: (v if k not in ('cells', 'points', 'spray', 'monthly') else ('%d items' % len(v) if isinstance(v, (list, dict)) else v)) for k, v in r.items()})
        if not a.write:
            continue
        if not confirmed:
            print('\nWriting in %d seconds. Press Ctrl+C to abort.' % a.wait)
            time.sleep(a.wait)
            confirmed = True
        rest_upsert(url, key, 'milb_pitch_maps', rows, 'role,player_id,level,season')
        rest_upsert(url, key, 'milb_pitch_maps_games', [{'game_pk': pk, 'level': lv, 'season': season} for pk, _ in pairs], 'game_pk')
        print('   wrote %d rows and %d games' % (len(rows), len(pairs)))
    print('\nDone in %.0fs.%s' % (time.time() - t0, '' if a.write else ' DRY RUN: nothing written. Add --write to write.'))


if __name__ == '__main__':
    main()
