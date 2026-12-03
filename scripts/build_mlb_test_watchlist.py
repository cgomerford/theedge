#!/usr/bin/env python3
"""
scripts/build_mlb_test_watchlist.py

Builds `mlb_test_watchlist`: the short lists on the home screen of The MLB test (/mlb/lab/mlb-test), "players worth a look" at every minor-league level, in five named buckets, for hitters and for
pitchers. A player can be in more than one bucket. Every placement carries a plain sentence quoting the figures behind it. It describes what has happened this season; it does not forecast.

TABLE OWNERSHIP: this script is the ONLY writer of `mlb_test_watchlist` (migration 20261114150000_mlb_test_watchlist.sql). It replaces the whole table each run. Run it after
scripts/build_milb_pa.py and scripts/build_player_mlb_outcome.py (it reads both).

SOURCES: milb_pa (the latest season in it); player_mlb_outcome (each opponent's major-league group, and the player's own); the MLB Stats API for the league line at each level
(/api/v1/teams/stats?stats=season&group=hitting&season=Y&sportIds=S[&leagueIds=123], 30 clubs, curl-verified 2026-11-14) and for birth dates (/api/v1/people?personIds=...).

EDGE: OPS (hitters) or the OPS against (pitchers) against the league average at that level and season: hitters ops / league ops - 1; pitchers 1 - ops_against / league ops. 0.18 = 18% better than the
average player at the level. A player needs MIN_SAMPLE plate appearances (or batters faced) at the level this season to be listed at all.

BUCKETS (the thresholds are the constants below and are mirrored in src/lib/mlb-test/config.ts WATCH so the page prints the same words):
  beats_better_arms          at least 60 PA / batters faced against opponents who went on to regular major-league careers, on-base percentage there within .010 of his overall (hitters: not lower;
                             pitchers: not higher), and an edge of at least 0.10.
  standing_out               an edge of at least 0.20 over at least 300 PA / 250 batters faced, and not yet established in the majors (no major-league time, or a brief stay).
  young_for_level            young for the level (hitters and pitchers: AGE_CUTOFF by level, age on July 1) and an edge of at least 0.05.
  power_and_contact          hitters: isolated power at least 25% above the league's and a strikeout rate at least 2 points better than the league's (250+ PA).
                             pitchers: a strikeout rate at least 6 points above the league's with a walk rate no higher than the league's.
  process_ahead_of_results   hitters: strikeout-plus-walk profile at least 6 points better than the league's combined, but an edge under 0.03 (the results have not caught up with the plate discipline).
                             pitchers: strikeouts minus walks at least 8 points better than the league's but an edge under 0.03.
Each bucket keeps the top TOP per level and role by a score written beside the rule.

USAGE (Python 3.9: `from __future__ import annotations`)
  python3 scripts/build_mlb_test_watchlist.py                   # dry run: prints counts per bucket and 5 sample rows, writes nothing
  python3 scripts/build_mlb_test_watchlist.py --write           # 10 s to abort, then writes (a few minutes: it reads one season of milb_pa)
"""
from __future__ import annotations

import argparse
import os
import sys
import time
from collections import Counter, defaultdict
from datetime import date, datetime, timezone
from pathlib import Path

import requests

API = 'https://statsapi.mlb.com/api/v1'
SPORT = {'aaa': (11, None), 'aa': (12, None), 'higha': (13, None), 'a': (14, None), 'fsl': (14, 123)}
LABEL = {'aaa': 'Triple-A', 'aa': 'Double-A', 'higha': 'High-A', 'a': 'Single-A', 'fsl': 'the Florida State League'}
MIN_SAMPLE = 200
TOP = 12
MLB_LEVEL = {'regular', 'established', 'star'}
AGE_CUTOFF = {'aaa': 25.0, 'aa': 23.0, 'higha': 22.0, 'a': 21.0, 'fsl': 21.0}
HIT_TB = {'single': 1, 'double': 2, 'triple': 3, 'home_run': 4}
WALK = {'walk', 'intent_walk'}
STRIKEOUT = {'strikeout', 'strikeout_double_play'}
SAC_FLY = {'sac_fly', 'sac_fly_double_play'}
BATCH = 500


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


def api(path: str, params: dict | None = None, tries: int = 6):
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
    raise RuntimeError('[api] %s failed: %s' % (path, last))


def rest_all(url: str, key: str, table: str, params: dict, order: str | None = None) -> list:
    h = {'apikey': key, 'Authorization': 'Bearer ' + key}
    out, off = [], 0
    while True:
        p = dict(params)
        if order:
            p['order'] = order
        r = requests.get('%s/rest/v1/%s' % (url, table), headers={**h, 'Range': '%d-%d' % (off, off + 999)}, params=p, timeout=90)
        if r.status_code not in (200, 206):
            raise RuntimeError('[%s] HTTP %s %s' % (table, r.status_code, r.text[:200]))
        rows = r.json()
        out += rows
        if len(rows) < 1000:
            return out
        off += 1000
        if off % 100000 == 0:
            print('   read %d rows of %s' % (off, table))


def league(level: str, season: int):
    sport, lg = SPORT[level]
    p = {'stats': 'season', 'group': 'hitting', 'season': season, 'sportIds': sport, 'gameType': 'R'}
    if lg:
        p['leagueIds'] = lg
    sp = (api('/teams/stats', p).get('stats') or [{}])[0].get('splits', [])
    t = lambda k: sum(int(s['stat'].get(k) or 0) for s in sp)
    pa, ab, h, bb, hbp, sf, tb, k = t('plateAppearances'), t('atBats'), t('hits'), t('baseOnBalls'), t('hitByPitch'), t('sacFlies'), t('totalBases'), t('strikeOuts')
    den = ab + bb + hbp + sf
    if not (pa and ab and den):
        return None
    obp, slg, avg = (h + bb + hbp) / den, tb / ab, h / ab
    return {'obp': obp, 'slg': slg, 'ops': obp + slg, 'k': k / pa, 'bb': bb / pa, 'iso': slg - avg}


class Line:
    __slots__ = ('pa', 'ab', 'h', 'tb', 'bb', 'hbp', 'sf', 'k')

    def __init__(self):
        self.pa = self.ab = self.h = self.tb = self.bb = self.hbp = self.sf = self.k = 0

    def add(self, ev: str, is_ab: bool, is_hit: bool):
        self.pa += 1
        self.ab += 1 if is_ab else 0
        self.h += 1 if is_hit else 0
        self.tb += HIT_TB.get(ev, 0)
        self.bb += 1 if ev in WALK else 0
        self.hbp += 1 if ev == 'hit_by_pitch' else 0
        self.sf += 1 if ev in SAC_FLY else 0
        self.k += 1 if ev in STRIKEOUT else 0

    def obp(self):
        d = self.ab + self.bb + self.hbp + self.sf
        return (self.h + self.bb + self.hbp) / d if d else None

    def slg(self):
        return self.tb / self.ab if self.ab else None

    def avg(self):
        return self.h / self.ab if self.ab else None


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--write', action='store_true')
    ap.add_argument('--wait', type=int, default=10)
    a = ap.parse_args()
    url, key = creds()
    t0 = time.time()
    started = datetime.now(timezone.utc).isoformat()
    h = {'apikey': key, 'Authorization': 'Bearer ' + key}
    r = requests.get('%s/rest/v1/milb_pa' % url, headers=h, params={'select': 'season', 'order': 'season.desc', 'limit': 1}, timeout=60)
    season = int(r.json()[0]['season'])
    print('Latest season in milb_pa: %d' % season)
    outcomes = {}
    for o in rest_all(url, key, 'player_mlb_outcome', {'select': 'player_id,role,full_name,tier,mlb_sample'}, 'player_id.asc,role.asc'):
        outcomes[(o['role'], int(o['player_id']))] = o
    print('Outcomes loaded: %d' % len(outcomes))
    lines = defaultdict(Line)      # (role, level, pid) -> all
    vs = defaultdict(Line)         # (role, level, pid) -> against major-league-level opponents
    idx = defaultdict(float)       # opponent group score sum
    # one season in one sweep times out on a table this size, so read it in slices the (level, season, game_date) index serves: a level and a month at a time
    rows = []
    for lv in SPORT:
        for mo in range(1, 13):
            start, end = date(season, mo, 1), (date(season, mo + 1, 1) if mo < 12 else date(season + 1, 1, 1))
            rows += rest_all(url, key, 'milb_pa', {'select': 'batter_id,pitcher_id,level,event_type,is_ab,is_hit', 'level': 'eq.%s' % lv, 'season': 'eq.%d' % season, 'and': '(game_date.gte.%s,game_date.lt.%s)' % (start, end)}, 'game_pk.asc,at_bat_number.asc')
        print('   %s: %d plate appearances so far (%.0fs)' % (lv, len(rows), time.time() - t0))
    print('Read %d plate appearances (%.0fs)' % (len(rows), time.time() - t0))
    score = {'not_reached': 0, 'brief': 1, 'regular': 2, 'established': 3, 'star': 4}
    for x in rows:
        lv, ev = x['level'], x['event_type']
        for role, me, opp, orole in (('bat', x['batter_id'], x['pitcher_id'], 'pitch'), ('pitch', x['pitcher_id'], x['batter_id'], 'bat')):
            k = (role, lv, int(me))
            lines[k].add(ev, x['is_ab'], x['is_hit'])
            t = (outcomes.get((orole, int(opp))) or {}).get('tier', 'not_reached')
            idx[k] += score[t]
            if t in MLB_LEVEL:
                vs[k].add(ev, x['is_ab'], x['is_hit'])
    del rows
    lg = {lv: league(lv, season) for lv in SPORT}
    print('League lines:', {k: (round(v['ops'], 3) if v else None) for k, v in lg.items()})

    cands = []
    for (role, lv, pid), L in lines.items():
        base = lg.get(lv)
        if not base or L.pa < MIN_SAMPLE:
            continue
        obp, slg = L.obp(), L.slg()
        if obp is None or slg is None:
            continue
        ops = obp + slg
        edge = ops / base['ops'] - 1 if role == 'bat' else 1 - ops / base['ops']
        iso_edge = ((slg - L.avg()) / base['iso'] - 1) if role == 'bat' and base['iso'] > 0 and L.avg() is not None else None
        v = vs[(role, lv, pid)]
        cands.append({'role': role, 'level': lv, 'pid': pid, 'L': L, 'obp': obp, 'edge': edge, 'iso_edge': iso_edge, 'k': L.k / L.pa, 'bb': L.bb / L.pa, 'vs': v, 'vs_obp': v.obp(),
                      'idx': idx[(role, lv, pid)] / L.pa, 'base': base, 'tier': (outcomes.get((role, pid)) or {}).get('tier', 'not_reached'), 'mlb_sample': int((outcomes.get((role, pid)) or {}).get('mlb_sample') or 0)})
    print('Candidates with %d+ at a level: %d' % (MIN_SAMPLE, len(cands)))

    # ages for everyone with a positive edge (the only ones who can be placed), 100 ids a call
    ids = sorted({c['pid'] for c in cands if c['edge'] >= 0.05 or (c['k'] - c['base']['k']) != 0})
    born, names = {}, {}
    for i in range(0, len(ids), 100):
        for p in api('/people', {'personIds': ','.join(map(str, ids[i:i + 100]))}).get('people', []):
            names[int(p['id'])] = p.get('fullName')
            if p.get('birthDate'):
                born[int(p['id'])] = date.fromisoformat(p['birthDate'])
    jul1 = date(season, 7, 1)

    def age(pid):
        b = born.get(pid)
        return round((jul1 - b).days / 365.25, 1) if b else None

    out = []
    for c in cands:
        role, lv, base, L = c['role'], c['level'], c['base'], c['L']
        name = (outcomes.get((role, c['pid'])) or {}).get('full_name') or names.get(c['pid'])
        noun = 'PA' if role == 'bat' else 'batters faced'
        who = 'hitter' if role == 'bat' else 'pitcher'
        pct = lambda f: '%d%%' % round(abs(f) * 100)
        ag = age(c['pid'])
        nm = lambda f: ('%.3f' % f).lstrip('0')
        placed = []
        vsL = c['vs']
        if vsL.pa >= 60 and c['vs_obp'] is not None and c['edge'] >= 0.10 and ((role == 'bat' and c['vs_obp'] >= c['obp'] - 0.01) or (role == 'pitch' and c['vs_obp'] <= c['obp'] + 0.01)):
            sc = c['edge'] + ((c['vs_obp'] - base['obp']) if role == 'bat' else (base['obp'] - c['vs_obp']))
            placed.append(('beats_better_arms', sc, 'On-base percentage%s %s against %s who went on to regular major-league careers (%d %s), beside %s overall; %s better than the average %s at %s (%d %s).' % (
                ' against' if role == 'pitch' else '', nm(c['vs_obp']), 'pitchers' if role == 'bat' else 'hitters', vsL.pa, noun, nm(c['obp']), pct(c['edge']), who, LABEL[lv], L.pa, noun)))
        if c['edge'] >= 0.20 and L.pa >= (300 if role == 'bat' else 250) and c['tier'] in ('not_reached', 'brief'):
            placed.append(('standing_out', c['edge'], '%s better than the average %s at %s over %d %s%s.' % (pct(c['edge']), who, LABEL[lv], L.pa, noun, ' and has not established himself in the majors' if c['mlb_sample'] else ' and has not played in the majors')))
        if ag is not None and ag <= AGE_CUTOFF[lv] and c['edge'] >= 0.05:
            placed.append(('young_for_level', c['edge'] + 0.05 * (AGE_CUTOFF[lv] - ag), 'Age %.1f at %s (%s better than the average %s there, %d %s).' % (ag, LABEL[lv], pct(c['edge']), who, L.pa, noun)))
        if role == 'bat' and c['iso_edge'] is not None and c['iso_edge'] >= 0.25 and (base['k'] - c['k']) >= 0.02 and L.pa >= 250:
            placed.append(('power_and_contact', c['iso_edge'] + (base['k'] - c['k']), 'Isolated power %s above the league at %s with a strikeout rate of %.1f%% (league %.1f%%), %d PA.' % (pct(c['iso_edge']), LABEL[lv], c['k'] * 100, base['k'] * 100, L.pa)))
        if role == 'pitch' and (c['k'] - base['k']) >= 0.06 and c['bb'] <= base['bb']:
            placed.append(('power_and_contact', (c['k'] - base['k']) + (base['bb'] - c['bb']), 'Strikes out %.1f%% of batters (league %.1f%%) and walks %.1f%% (league %.1f%%) at %s, %d batters faced.' % (c['k'] * 100, base['k'] * 100, c['bb'] * 100, base['bb'] * 100, LABEL[lv], L.pa)))
        if role == 'bat' and ((base['k'] - c['k']) + (c['bb'] - base['bb'])) >= 0.06 and c['edge'] < 0.03:
            placed.append(('process_ahead_of_results', (base['k'] - c['k']) + (c['bb'] - base['bb']), 'Strikes out %.1f%% and walks %.1f%% (league %.1f%% and %.1f%%) at %s, but OPS is only %s the league average over %d PA: the plate discipline is ahead of the results.' % (c['k'] * 100, c['bb'] * 100, base['k'] * 100, base['bb'] * 100, LABEL[lv], pct(c['edge']) + (' above' if c['edge'] >= 0 else ' below'), L.pa)))
        if role == 'pitch' and ((c['k'] - base['k']) + (base['bb'] - c['bb'])) >= 0.08 and c['edge'] < 0.03:
            placed.append(('process_ahead_of_results', (c['k'] - base['k']) + (base['bb'] - c['bb']), 'Strikeouts minus walks is %.1f points (league %.1f) at %s, but the OPS against is only %s the league average over %d batters faced: the strikeout-and-walk profile is ahead of the results.' % ((c['k'] - c['bb']) * 100, (base['k'] - base['bb']) * 100, LABEL[lv], pct(c['edge']) + (' better than' if c['edge'] >= 0 else ' worse than'), L.pa)))
        for bucket, sc, reason in placed:
            out.append({'bucket': bucket, 'level': lv, 'role': role, 'player_id': c['pid'], 'full_name': name, 'season': season, 'age': ag, 'sample': L.pa, 'edge': round(c['edge'], 4),
                        'iso_edge': round(c['iso_edge'], 4) if c['iso_edge'] is not None else None, 'k_pct': round(c['k'], 4), 'bb_pct': round(c['bb'], 4), 'vs_mlb_sample': vsL.pa,
                        'vs_mlb_obp': round(c['vs_obp'], 4) if c['vs_obp'] is not None else None, 'overall_obp': round(c['obp'], 4), 'opp_index': round(c['idx'], 3),
                        'mlb_tier': c['tier'], 'mlb_sample': c['mlb_sample'], 'reason': reason, '_score': sc})
    final = []
    by = defaultdict(list)
    for r in out:
        by[(r['bucket'], r['level'], r['role'])].append(r)
    for k, rs in by.items():
        rs.sort(key=lambda r: -r['_score'])
        for i, r in enumerate(rs[:TOP]):
            final.append({**{kk: vv for kk, vv in r.items() if kk != '_score'}, 'rank': i + 1})
    print('\n%d rows. By bucket and role:' % len(final), dict(Counter((r['bucket'], r['role']) for r in final)))
    print('\nSANITY SAMPLE (5 rows):')
    for r in final[:: max(1, len(final) // 5)][:5]:
        print('  ', {k: r[k] for k in ('bucket', 'level', 'role', 'rank', 'full_name', 'age', 'sample', 'edge')}); print('      ', r['reason'])
    if not a.write:
        print('\nDRY RUN: nothing written. Add --write to write.')
        return
    print('\nWriting %d rows in %d seconds. Press Ctrl+C to abort.' % (len(final), a.wait))
    time.sleep(a.wait)
    hh = {**h, 'Content-Type': 'application/json', 'Prefer': 'resolution=merge-duplicates,return=minimal'}
    for i in range(0, len(final), BATCH):
        for k in range(5):
            rr = requests.post('%s/rest/v1/mlb_test_watchlist?on_conflict=bucket,level,role,player_id' % url, headers=hh, json=[{**x, 'updated_at': datetime.now(timezone.utc).isoformat()} for x in final[i:i + BATCH]], timeout=120)
            if rr.status_code in (200, 201, 204):
                break
            time.sleep(3 * (k + 1))
        else:
            raise RuntimeError('[write] watchlist batch failed: HTTP %s %s' % (rr.status_code, rr.text[:200]))
    # replace, not append: rows from an earlier run that no longer qualify are removed
    d = requests.delete('%s/rest/v1/mlb_test_watchlist' % url, headers=h, params={'updated_at': 'lt.%s' % started}, timeout=90)
    print('Done: %d rows written, stale rows removed (HTTP %s) in %.0fs.' % (len(final), d.status_code, time.time() - t0))


if __name__ == '__main__':
    main()
