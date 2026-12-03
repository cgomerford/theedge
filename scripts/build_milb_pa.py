#!/usr/bin/env python3
"""
scripts/build_milb_pa.py

Builds `milb_pa`: one row per MINOR-LEAGUE plate appearance (who batted, which pitcher he faced, how it ended, the count, outs, inning and runners). It is the spine of The MLB test
(/mlb/lab/mlb-test): joined to `player_mlb_outcome` it says, for any batter or pitcher, WHO he faced and how those opponents did in the majors.

TABLE OWNERSHIP: this script is the ONLY writer of `milb_pa` (migration 20261114120000_mlb_test_foundation.sql). Level labels come from the `games` table (owner: scripts/build_games.py), so run
build_games.py for the same seasons first. Depends on nothing else; runs before build_player_mlb_outcome.py.

SOURCE (curl-verified 2026-11-14):
  1. Who played: /api/v1/stats?stats=season&group=hitting&season=Y&sportId=S[&leagueId=L]&playerPool=ALL&limit=5000  -> splits[].player.id (every hitter at that level that season).
  2. Each hitter's plate appearances: /api/v1/people/{id}/stats?stats=playLog&group=hitting&season=Y&sportId=S&gameType=R. One row per pitch event; only the rows whose
     stat.play.details.isPlateAppearance is true are kept. Fields used: game.gamePk, date, gameType, player.id (batter), pitcher.id, team.id (his club), opponent.id (the pitcher's club),
     stat.play.atBatNumber, details.eventType / isAtBat / isBaseHit / batSide.code / pitchHand.code / type.code (the pitch that ended it), count.balls / strikes / outs / inning / isTopInning /
     runnerOn1b|2b|3b, pitchNumber (the pitches in the plate appearance). The count and outs are those on the final pitch, before its result.
  Every plate appearance has one batter, so reading every hitter's log covers every plate appearance at the level; a pitcher's faced-list is the rows with his pitcher_id.
  A Single-A hitter's log can include Carolina and California League games: the level of each plate appearance is looked up from `games` and rows whose level was not asked for are dropped.

USAGE (Python 3.9: `from __future__ import annotations`)
  python3 scripts/build_milb_pa.py --season 2025 --levels aaa --limit-players 20          # dry run, a small pilot: prints counts and a 5-row sample, writes nothing
  python3 scripts/build_milb_pa.py --seasons 2023-2026 --levels aaa,fsl --write            # the backfill: ~9,000 calls at 6 at a time, about 30 minutes; 10 s to abort, then writes as it goes
  python3 scripts/build_milb_pa.py --seasons 2026 --levels aaa,fsl --write                 # a nightly refresh of the current season (the upsert is idempotent)
Progress is printed every 20%. A level or season that fails part-way stops the run with the reason; re-running is safe.
"""
from __future__ import annotations

import argparse
import os
import sys
import threading
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

import requests

API = 'https://statsapi.mlb.com/api/v1'
# level -> (sportId, leagueId or None). Same ids as scripts/build_games.py and src/lib/milb-shape/levels.ts.
LEVELS = {'aaa': (11, None), 'aa': (12, None), 'higha': (13, None), 'a': (14, None), 'fsl': (14, 123)}
HAS_PITCHES = False   # set in main(): True when the `pitches` column exists (migration 20261114130000_milb_pa_pitches.sql); before that the loader still runs, without it
WORKERS = 4      # the MLB Stats API drops connections under bursts (CLAUDE.md: MAX_CONCURRENT 6 in Node); 4 with a kept-alive connection each was stable in the pilot
BATCH = 500
FLUSH = 2000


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


_local = threading.local()


def session() -> requests.Session:
    # one kept-alive connection per worker thread: far fewer TLS handshakes, which is what the API was dropping
    if not hasattr(_local, 's'):
        _local.s = requests.Session()
    return _local.s


def get(path: str, params: dict, tries: int = 7):
    last = None
    for k in range(tries):
        try:
            r = session().get(API + path, params=params, timeout=60)
            if r.status_code == 200:
                return r.json()
            last = 'HTTP %s' % r.status_code
        except requests.RequestException as e:
            last = str(e)
        _local.s = requests.Session()   # a dropped connection is not reused
        time.sleep(min(30, 2 * (k + 1) ** 1.5))
    raise RuntimeError('[get] %s %s failed: %s' % (path, params, last))


def hitters(level: str, season: int) -> list:
    sport, league = LEVELS[level]
    params = {'stats': 'season', 'group': 'hitting', 'season': season, 'sportId': sport, 'playerPool': 'ALL', 'limit': 5000, 'gameType': 'R'}
    if league:
        params['leagueId'] = league
    d = get('/stats', params)
    ids = set()
    for s in (d.get('stats') or [{}])[0].get('splits', []):
        if s.get('player', {}).get('id'):
            ids.add(int(s['player']['id']))
    return sorted(ids)


def game_levels(url: str, key: str, season: int, wanted: set) -> dict:
    """game_pk -> level for this season's games at the wanted levels, from the `games` table (paged: PostgREST returns at most 1,000 rows)."""
    h = {'apikey': key, 'Authorization': 'Bearer ' + key}
    out = {}
    for lv in wanted:
        off = 0
        while True:
            r = requests.get('%s/rest/v1/games' % url, headers={**h, 'Range': '%d-%d' % (off, off + 999)},
                             params={'select': 'game_pk', 'season': 'eq.%d' % season, 'level': 'eq.%s' % lv}, timeout=60)
            if r.status_code not in (200, 206):
                raise RuntimeError('[games] HTTP %s %s' % (r.status_code, r.text[:200]))
            rows = r.json()
            for g in rows:
                out[int(g['game_pk'])] = lv
            if len(rows) < 1000:
                break
            off += 1000
    return out


def pa_rows(pid: int, season: int, sport: int, glevel: dict, wanted: set) -> list:
    d = get('/people/%d/stats' % pid, {'stats': 'playLog', 'group': 'hitting', 'season': season, 'sportId': sport, 'gameType': 'R'})
    out = []
    for r in (d.get('stats') or [{}])[0].get('splits', []):
        play = r.get('stat', {}).get('play', {})
        det = play.get('details', {})
        if not det.get('isPlateAppearance'):
            continue
        pk = int(r['game']['gamePk'])
        level = glevel.get(pk)
        if level not in wanted or not r.get('pitcher', {}).get('id') or play.get('atBatNumber') is None:
            continue
        c = play.get('count', {})
        out.append({
            'game_pk': pk, 'at_bat_number': int(play['atBatNumber']), 'level': level, 'season': season, 'game_date': r['date'], 'game_type': r.get('gameType') or 'R',
            'batter_id': pid, 'pitcher_id': int(r['pitcher']['id']), 'batter_team_id': r.get('team', {}).get('id'), 'pitcher_team_id': r.get('opponent', {}).get('id'),
            'bat_side': (det.get('batSide') or {}).get('code'), 'p_throws': (det.get('pitchHand') or {}).get('code'),
            'event_type': det.get('eventType') or det.get('event') or 'unknown', 'is_ab': bool(det.get('isAtBat')), 'is_hit': bool(det.get('isBaseHit')),
            'balls': c.get('balls'), 'strikes': c.get('strikes'), 'outs': c.get('outs'), 'inning': c.get('inning'), 'is_top': c.get('isTopInning'),
            'on_1b': bool(c.get('runnerOn1b')), 'on_2b': bool(c.get('runnerOn2b')), 'on_3b': bool(c.get('runnerOn3b')),
            'last_pitch_type': (det.get('type') or {}).get('code'),
        })
        if HAS_PITCHES:
            out[-1]['pitches'] = play.get('pitchNumber')
    return out


def write(url: str, key: str, rows: list):
    h = {'apikey': key, 'Authorization': 'Bearer ' + key, 'Content-Type': 'application/json', 'Prefer': 'resolution=merge-duplicates,return=minimal'}
    seen = {}
    for r in rows:   # one row per (game_pk, at_bat_number) inside a batch, or Postgres refuses the upsert
        seen[(r['game_pk'], r['at_bat_number'])] = r
    rows = list(seen.values())
    for i in range(0, len(rows), BATCH):
        last = None
        for k in range(5):
            try:
                r = requests.post('%s/rest/v1/milb_pa?on_conflict=game_pk,at_bat_number' % url, headers=h, json=rows[i:i + BATCH], timeout=120)
                if r.status_code in (200, 201, 204):
                    last = None
                    break
                last = 'HTTP %s %s' % (r.status_code, r.text[:200])
            except requests.RequestException as e:
                last = str(e)
            time.sleep(3 * (k + 1))
        if last:
            raise RuntimeError('[write] milb_pa batch failed: %s' % last)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--season', type=int)
    ap.add_argument('--seasons', help='a range like 2023-2026')
    ap.add_argument('--levels', default='aaa,fsl')
    ap.add_argument('--limit-players', type=int, help='pilot: only this many hitters per level and season')
    ap.add_argument('--write', action='store_true', help='without it nothing is written')
    ap.add_argument('--wait', type=int, default=10, help='seconds to abort (Ctrl+C) before the first write')
    a = ap.parse_args()
    if a.seasons:
        lo, hi = a.seasons.split('-')
        seasons = list(range(int(lo), int(hi) + 1))
    else:
        seasons = [a.season or time.gmtime().tm_year]
    levels = [x for x in a.levels.split(',') if x in LEVELS]
    if not levels:
        print('No valid levels. Use: %s' % ','.join(LEVELS))
        sys.exit(1)
    url, key = creds()
    global HAS_PITCHES
    probe = requests.get('%s/rest/v1/milb_pa' % url, headers={'apikey': key, 'Authorization': 'Bearer ' + key}, params={'select': 'pitches', 'limit': 1}, timeout=60)
    HAS_PITCHES = probe.status_code == 200
    print('pitches column: %s' % ('present, will be filled' if HAS_PITCHES else 'NOT present yet (run supabase/migrations/20261114130000_milb_pa_pitches.sql, then re-run to fill it)'))
    t0 = time.time()
    total = 0
    sample = []
    aborted_window_done = False
    for season in seasons:
        glevel = game_levels(url, key, season, set(levels))
        print('\n== %d: %d games known at %s' % (season, len(glevel), ','.join(levels)))
        if not glevel:
            print('   no games in the games table for this season and level: run scripts/build_games.py first. Skipping.')
            continue
        # one pass per sport id (aaa=11, aa=12, higha=13, a and fsl both 14); a hitter's log for a sport covers every level inside it
        by_sport: dict = {}
        for lv in levels:
            by_sport.setdefault(LEVELS[lv][0], []).append(lv)
        for sport, lvs in by_sport.items():
            ids = set()
            for lv in lvs:
                ids.update(hitters(lv, season))
            ids = sorted(ids)
            if a.limit_players:
                ids = ids[:a.limit_players]
            print('   sport %d (%s): %d hitters' % (sport, ','.join(lvs), len(ids)))
            buf: list = []
            done = 0
            next_mark = 0.2
            with ThreadPoolExecutor(max_workers=WORKERS) as ex:
                futs = {ex.submit(pa_rows, pid, season, sport, glevel, set(lvs)): pid for pid in ids}
                for f in as_completed(futs):
                    rows = f.result()   # a failure raises here: the run stops with the reason rather than leaving a quiet gap
                    buf.extend(rows)
                    total += len(rows)
                    if len(sample) < 5 and rows:
                        sample.append(rows[0])
                    done += 1
                    if done / max(1, len(ids)) >= next_mark:
                        print('   %d%%  (%d/%d hitters, %d plate appearances so far, %.0fs)' % (round(100 * done / len(ids)), done, len(ids), total, time.time() - t0))
                        next_mark += 0.2
                    if a.write and len(buf) >= FLUSH:
                        if not aborted_window_done:
                            print('\nSANITY SAMPLE (5 rows):')
                            for r in sample:
                                print('  ', r)
                            print('\nWriting in %d seconds. Press Ctrl+C to abort.' % a.wait)
                            time.sleep(a.wait)
                            aborted_window_done = True
                        write(url, key, buf)
                        buf = []
            if a.write and buf:
                if not aborted_window_done:
                    print('\nSANITY SAMPLE (5 rows):')
                    for r in sample:
                        print('  ', r)
                    print('\nWriting in %d seconds. Press Ctrl+C to abort.' % a.wait)
                    time.sleep(a.wait)
                    aborted_window_done = True
                write(url, key, buf)
    print('\nTotal %d plate appearances read in %.0fs.' % (total, time.time() - t0))
    if not a.write:
        print('SANITY SAMPLE (5 rows):')
        for r in sample:
            print('  ', r)
        print('\nDRY RUN: nothing written. Add --write to write.')
    else:
        print('Done: %d plate appearances written.' % total)


if __name__ == '__main__':
    main()
