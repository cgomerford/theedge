#!/usr/bin/env python3
"""
scripts/build_player_mlb_outcome.py

Builds `player_mlb_outcome`: for every player who appears in `milb_pa` (as a batter or a pitcher), did he reach the major leagues, how much has he played there, how well, and which tier that puts
him in. The MLB test (/mlb/lab/mlb-test) joins this to `milb_pa` to answer "how good were the players he faced". The tier describes what a player HAS done in the majors so far; it is never a forecast.

TABLE OWNERSHIP: this script is the ONLY writer of `player_mlb_outcome` (migration 20261114120000_mlb_test_foundation.sql). Run it AFTER scripts/build_milb_pa.py (it reads the player ids from milb_pa)
and nightly after it, so a call-up moves a player's tier the next morning.

SOURCE (curl-verified 2026-11-14):
  /api/v1/people?personIds=<up to 100>&hydrate=stats(group=[hitting,pitching],type=[yearByYear],sportId=1)  -> people[].mlbDebutDate, people[].stats[].splits[] for MLB only.
     A season in which he changed clubs has one split per club AND one combined split (no team, numTeams > 1): the combined one is used when it exists, so nothing is counted twice.
     Per split: stat.plateAppearances (bat) / stat.battersFaced and stat.inningsPitched (pitch), stat.ops (bat: his OPS; pitch: the OPS against him), stat.era.
  /api/v1/stats?stats=season&group=hitting&sportId=1&season=Y&playerPool=ALL&limit=3000  -> every MLB batter's counting stats for season Y, summed here to the league OPS that season.

MEASURE: mlb_rel_ops = the sample-weighted mean over his MLB seasons of (his OPS, or the OPS against him, divided by the league OPS that season). 1.00 is a league-average player. For a pitcher a LOWER number is better.
  It is a relative OPS, not OPS+ (no park adjustment): the page calls it that.

TIERS (the thresholds are the TIER_RULES constants below, written into every row's tier_rule so the page and the method note quote the same words):
  batters:   not_reached = no MLB plate appearance; brief < 200 PA; regular 200 to 1,499 PA, or 1,500+ PA with a relative OPS under 0.95; established 1,500+ PA and 0.95 or better; star 1,500+ PA and 1.15 or better.
  pitchers:  not_reached = no MLB batter faced; brief < 50 innings; regular 50 to 299 innings, or 300+ innings with a relative OPS against over 1.02; established 300+ innings and 1.02 or lower; star 300+ innings and 0.92 or lower.

USAGE (Python 3.9: `from __future__ import annotations`)
  python3 scripts/build_player_mlb_outcome.py --ids 805249,605335            # dry run for named players
  python3 scripts/build_player_mlb_outcome.py                                # dry run for every player in milb_pa: prints tier counts and a 5-row sample, writes nothing
  python3 scripts/build_player_mlb_outcome.py --write                        # 10 s to abort, then upserts (about 20,000 players: 200 hydrate calls, a few minutes)
"""
from __future__ import annotations

import argparse
import os
import sys
import time
from collections import Counter
from datetime import date
from pathlib import Path

import requests

API = 'https://statsapi.mlb.com/api/v1'
BATCH_IDS = 100
BATCH = 500

# ── the tier thresholds, in one place ──────────────────────────────────────────────────────────────
TIER_RULES = {
    'bat': {'brief_below': 200, 'established_from': 1500, 'rel_established': 0.95, 'rel_star': 1.15,
            'text': 'Batters: not reached = no major-league plate appearance; brief = under 200 PA; regular = 200 to 1,499 PA, or 1,500+ PA with a relative OPS under 0.95; established = 1,500+ PA and 0.95 or better; star = 1,500+ PA and 1.15 or better.'},
    'pitch': {'brief_below': 50, 'established_from': 300, 'rel_established': 1.02, 'rel_star': 0.92,
              'text': 'Pitchers: not reached = no major-league batter faced; brief = under 50 innings; regular = 50 to 299 innings, or 300+ innings with a relative OPS against over 1.02; established = 300+ innings and 1.02 or lower; star = 300+ innings and 0.92 or lower.'},
}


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


def get(path: str, params: dict, tries: int = 7):
    last = None
    for k in range(tries):
        try:
            r = requests.get(API + path, params=params, timeout=90)
            if r.status_code == 200:
                return r.json()
            last = 'HTTP %s' % r.status_code
        except requests.RequestException as e:
            last = str(e)
        time.sleep(min(30, 2 * (k + 1) ** 1.5))
    raise RuntimeError('[get] %s failed: %s' % (path, last))


def num(v):
    try:
        return float(v)
    except (TypeError, ValueError):
        return None


def ids_from_milb_pa(url: str, key: str):
    """Distinct batter ids and pitcher ids in milb_pa. PostgREST has no DISTINCT, returns at most 1,000 rows a page, and a deep page on a table this size times out, so this reads it in slices the
    (level, season, game_date) index serves: one level, one season, one month at a time, both id columns together."""
    h = {'apikey': key, 'Authorization': 'Bearer ' + key}
    out = {'bat': set(), 'pitch': set()}
    this_year = date.today().year
    for season in range(2021, this_year + 1):
        got = 0
        for level in ('aaa', 'aa', 'higha', 'a', 'fsl', 'rk'):
            for mo in range(1, 13):
                lo, hi = date(season, mo, 1), (date(season, mo + 1, 1) if mo < 12 else date(season + 1, 1, 1))
                off = 0
                while True:
                    r = requests.get('%s/rest/v1/milb_pa' % url, headers={**h, 'Range': '%d-%d' % (off, off + 999)},
                                     params={'select': 'batter_id,pitcher_id', 'level': 'eq.%s' % level, 'season': 'eq.%d' % season, 'and': '(game_date.gte.%s,game_date.lt.%s)' % (lo, hi), 'order': 'game_pk.asc,at_bat_number.asc'}, timeout=90)
                    if r.status_code not in (200, 206):
                        raise RuntimeError('[milb_pa] HTTP %s %s' % (r.status_code, r.text[:200]))
                    rows = r.json()
                    for x in rows:
                        out['bat'].add(int(x['batter_id']))
                        out['pitch'].add(int(x['pitcher_id']))
                    got += len(rows)
                    if len(rows) < 1000:
                        break
                    off += 1000
        print('   %d: %d plate appearances read, %d batters and %d pitchers so far' % (season, got, len(out['bat']), len(out['pitch'])))
    return out


_league: dict = {}


def league_ops(season: int):
    """The league OPS for a major-league season: every batter's counting stats summed (cached per season)."""
    if season not in _league:
        d = get('/stats', {'stats': 'season', 'group': 'hitting', 'sportId': 1, 'season': season, 'playerPool': 'ALL', 'limit': 3000, 'gameType': 'R'})
        tot = Counter()
        for s in (d.get('stats') or [{}])[0].get('splits', []):
            st = s.get('stat', {})
            for k in ('atBats', 'hits', 'baseOnBalls', 'hitByPitch', 'sacFlies', 'totalBases'):
                tot[k] += int(st.get(k) or 0)
        den = tot['atBats'] + tot['baseOnBalls'] + tot['hitByPitch'] + tot['sacFlies']
        _league[season] = ((tot['hits'] + tot['baseOnBalls'] + tot['hitByPitch']) / den + tot['totalBases'] / tot['atBats']) if den and tot['atBats'] else None
    return _league[season]


def mlb_seasons(person: dict, group: str):
    """[(season, sample, ops, ip, era)] for his MLB seasons in one group, the combined split for a season he changed clubs in."""
    by: dict = {}
    for s in person.get('stats', []):
        if s.get('group', {}).get('displayName') != group:
            continue
        for sp in s.get('splits', []):
            by.setdefault(sp.get('season'), []).append(sp)
    out = []
    for season, sps in by.items():
        combined = [x for x in sps if not x.get('team')]
        use = combined[:1] if combined else sps[:1]
        if len(sps) > 1 and not combined:
            use = sps   # several clubs and no combined line: sum them (should not happen, kept so nothing is dropped)
        sample = sum(int((x['stat'].get('plateAppearances') if group == 'hitting' else x['stat'].get('battersFaced')) or 0) for x in use)
        if sample <= 0:
            continue
        ops = sum((num(x['stat'].get('ops')) or 0) * int((x['stat'].get('plateAppearances') if group == 'hitting' else x['stat'].get('battersFaced')) or 0) for x in use) / sample
        ip = 0.0
        if group == 'pitching':
            for x in use:
                whole, _, frac = str(x['stat'].get('inningsPitched') or '0').partition('.')
                ip += int(whole or 0) + (int(frac or 0) / 3.0)
        out.append((int(season), sample, ops, ip))
    return sorted(out)


def tier_of(role: str, sample: int, ip: float, rel) -> str:
    r = TIER_RULES[role]
    amount = sample if role == 'bat' else ip
    if sample <= 0:
        return 'not_reached'
    if amount < r['brief_below']:
        return 'brief'
    if amount < r['established_from'] or rel is None:
        return 'regular'
    if role == 'bat':
        return 'star' if rel >= r['rel_star'] else 'established' if rel >= r['rel_established'] else 'regular'
    return 'star' if rel <= r['rel_star'] else 'established' if rel <= r['rel_established'] else 'regular'


def build_rows(roles: dict) -> list:
    wanted = sorted(set(roles['bat']) | set(roles['pitch']))
    rows = []
    t0 = time.time()
    for i in range(0, len(wanted), BATCH_IDS):
        chunk = wanted[i:i + BATCH_IDS]
        d = get('/people', {'personIds': ','.join(map(str, chunk)), 'hydrate': 'stats(group=[hitting,pitching],type=[yearByYear],sportId=1)'})
        for p in d.get('people', []):
            for role, group in (('bat', 'hitting'), ('pitch', 'pitching')):
                if p['id'] not in roles[role]:
                    continue
                ss = mlb_seasons(p, group)
                sample = sum(x[1] for x in ss)
                ip = sum(x[3] for x in ss)
                rel = None
                if ss:
                    num_, den = 0.0, 0
                    for season, n, ops, _ in ss:
                        lg = league_ops(season)
                        if lg:
                            num_ += n * (ops / lg)
                            den += n
                    rel = round(num_ / den, 3) if den else None
                tier = tier_of(role, sample, ip, rel)
                rows.append({
                    'player_id': int(p['id']), 'role': role, 'full_name': p.get('fullName'), 'debut_date': p.get('mlbDebutDate'),
                    'first_mlb_season': ss[0][0] if ss else None, 'last_mlb_season': ss[-1][0] if ss else None, 'mlb_seasons': len(ss),
                    'mlb_sample': sample, 'mlb_ip': round(ip, 1) if role == 'pitch' and ss else None, 'mlb_rel_ops': rel,
                    'mlb_era': None, 'tier': tier, 'tier_rule': TIER_RULES[role]['text'],
                })
        if (i // BATCH_IDS) % 20 == 0:
            print('   %d/%d players (%.0fs)' % (min(i + BATCH_IDS, len(wanted)), len(wanted), time.time() - t0))
    return rows


def write(url: str, key: str, rows: list):
    h = {'apikey': key, 'Authorization': 'Bearer ' + key, 'Content-Type': 'application/json', 'Prefer': 'resolution=merge-duplicates,return=minimal'}
    for i in range(0, len(rows), BATCH):
        last = None
        for k in range(5):
            try:
                r = requests.post('%s/rest/v1/player_mlb_outcome?on_conflict=player_id,role' % url, headers=h, json=rows[i:i + BATCH], timeout=120)
                if r.status_code in (200, 201, 204):
                    last = None
                    break
                last = 'HTTP %s %s' % (r.status_code, r.text[:200])
            except requests.RequestException as e:
                last = str(e)
            time.sleep(3 * (k + 1))
        if last:
            raise RuntimeError('[write] player_mlb_outcome batch failed: %s' % last)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--ids', help='comma-separated player ids (both roles are built for each)')
    ap.add_argument('--write', action='store_true')
    ap.add_argument('--wait', type=int, default=10)
    a = ap.parse_args()
    url, key = creds()
    if a.ids:
        ids = {int(x) for x in a.ids.split(',')}
        roles = {'bat': set(ids), 'pitch': set(ids)}
    else:
        roles = ids_from_milb_pa(url, key)
        print('milb_pa has %d batters and %d pitchers.' % (len(roles['bat']), len(roles['pitch'])))
    rows = build_rows(roles)
    if a.ids:   # a named player is shown only in the role(s) where he has an MLB line
        rows = [r for r in rows if r['mlb_sample'] > 0] or rows
    print('\n%d rows. Tiers:' % len(rows), dict(Counter((r['role'], r['tier']) for r in rows)))
    print('\nSANITY SAMPLE (5 rows):')
    for r in rows[:: max(1, len(rows) // 5)][:5]:
        print('  ', {k: v for k, v in r.items() if k != 'tier_rule'})
    if not a.write:
        print('\nDRY RUN: nothing written. Add --write to write.')
        return
    print('\nWriting %d rows in %d seconds. Press Ctrl+C to abort.' % (len(rows), a.wait))
    time.sleep(a.wait)
    write(url, key, rows)
    print('Done: %d rows written.' % len(rows))


if __name__ == '__main__':
    main()
