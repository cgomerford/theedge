"""
pipeline/ingest.py: Phase 1.1 of Situational Craft (xSit+). Pulls MLB regular-season Statcast pitch data a DAY at a time, keeps the columns the model needs, and caches one Parquet file per month in pipeline/cache/, so a re-run reads from disk in seconds.
Also pulls Savant's sprint-speed and arm-strength leaderboards once per season. WRITES NOTHING TO SUPABASE (this pipeline's only database writes are in export.py, Phase 3).

SOURCE (curl-verified 2026-11-19, not assumed): https://baseballsavant.mlb.com/statcast_search/csv?all=true&hfGT=R|&hfSea=YYYY|&player_type=batter&game_date_gt=D&game_date_lt=D&type=details
  A day is about 4,500 pitches, well under Savant's 25,000-row cap. The file starts with a UTF-8 byte-order mark (read as utf-8-sig so the first header is not corrupted).
  Leaderboards: /leaderboard/sprint_speed?min_season=Y&max_season=Y&min=1&csv=true  (columns player_id, sprint_speed)
                /leaderboard/arm-strength?type=player&year=Y&minThrows=1&csv=true  (columns player_id, arm_lf, arm_cf, arm_rf, arm_of, arm_overall; mph)
  pybaseball.statcast() reads the same Savant endpoint; it is not used because it does not retry a failed day and it is not tested on this machine's pandas 3, so a half-pulled season could go unnoticed.

KEPT PER PITCH: ids, count, outs, runners (on_1b/2b/3b), score before and after the pitch, result, ball-in-play measurements, hit coordinates, the three outfielders' ids, shift labels, bat tracking (2024+), and a bunt flag.
`delta_run_exp` is kept ONLY for an audit column; it is a pitch-level (288-state) value and is never a target here.
The bunt flag is read from Savant's play description ("bunt" in the text) and the text itself is then dropped.

Usage:  bash pipeline/run.sh pipeline/ingest.py --seasons 2021-2026            # the full pull (about 1,100 days; about 40-60 minutes the first time)
        bash pipeline/run.sh pipeline/ingest.py --seasons 2025 --start 2025-06-10 --end 2025-06-12   # a small test range
"""
from __future__ import annotations
import argparse, io, os, sys, time
from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta
import pandas as pd
import requests

CACHE = os.path.join(os.path.dirname(__file__), 'cache')
UA = {'User-Agent': 'Mozilla/5.0 (x9Lab research; contact via site)'}
KEEP = ['game_pk', 'game_date', 'game_year', 'at_bat_number', 'pitch_number', 'inning', 'inning_topbot', 'home_team', 'away_team', 'batter', 'pitcher', 'stand', 'p_throws', 'balls', 'strikes', 'outs_when_up',
        'on_1b', 'on_2b', 'on_3b', 'type', 'events', 'description', 'bb_type', 'pitch_type', 'plate_x', 'plate_z', 'hc_x', 'hc_y', 'hit_distance_sc', 'launch_speed', 'launch_angle', 'estimated_woba_using_speedangle',
        'woba_value', 'woba_denom', 'bat_score', 'post_bat_score', 'fielder_7', 'fielder_8', 'fielder_9', 'if_fielding_alignment', 'of_fielding_alignment', 'bat_speed', 'swing_length', 'delta_run_exp']
SEASON_DAYS = {2021: ('2021-04-01', '2021-10-03'), 2022: ('2022-04-07', '2022-10-05'), 2023: ('2023-03-30', '2023-10-01'), 2024: ('2024-03-20', '2024-09-30'), 2025: ('2025-03-18', '2025-09-28'), 2026: ('2026-03-25', '2026-09-27')}


def get(url: str, params: dict, tries: int = 5) -> bytes:
    for k in range(tries):
        try:
            r = requests.get(url, params=params, headers=UA, timeout=180)
            if r.status_code == 200: return r.content
            print('  HTTP %d, retry %d' % (r.status_code, k + 1), file=sys.stderr)
        except requests.RequestException as e:
            print('  %s, retry %d' % (type(e).__name__, k + 1), file=sys.stderr)
        time.sleep(3 * (k + 1))
    raise RuntimeError('Savant request failed after %d tries: %s' % (tries, params))


def pull_day(d: date) -> pd.DataFrame:
    raw = get('https://baseballsavant.mlb.com/statcast_search/csv', {'all': 'true', 'hfGT': 'R|', 'hfSea': '%d|' % d.year, 'player_type': 'batter', 'game_date_gt': d.isoformat(), 'game_date_lt': d.isoformat(), 'type': 'details'})
    df = pd.read_csv(io.BytesIO(raw), encoding='utf-8-sig', low_memory=False)
    if len(df) >= 24000: raise RuntimeError('%s came back near Savant\'s 25,000-row cap (%d); split it before trusting it' % (d, len(df)))
    if df.empty: return df
    bunt = df['des'].fillna('').str.contains('bunt', case=False).rename('is_bunt_pitch')
    out = pd.concat([df.reindex(columns=KEEP), bunt], axis=1)   # a column Savant does not send (bat tracking before 2024) comes out empty
    return out


def pull_month(y: int, m: int, start: date, end: date) -> pd.DataFrame:
    d, days = max(start, date(y, m, 1)), []
    last = (date(y + (m == 12), 1 if m == 12 else m + 1, 1)) - timedelta(days=1)
    while d <= min(end, last):
        days.append(d); d += timedelta(days=1)
    with ThreadPoolExecutor(max_workers=4) as ex: frames = [f for f in ex.map(pull_day, days) if not f.empty]   # four days at a time: polite to Savant, about 4x faster
    return pd.concat(frames, ignore_index=True) if frames else pd.DataFrame()


def leaderboards(y: int) -> None:
    sp = os.path.join(CACHE, 'sprint_%d.parquet' % y); ap = os.path.join(CACHE, 'arm_%d.parquet' % y)
    if not os.path.exists(sp):
        d = pd.read_csv(io.BytesIO(get('https://baseballsavant.mlb.com/leaderboard/sprint_speed', {'min_season': y, 'max_season': y, 'position': '', 'team': '', 'min': 1, 'csv': 'true'})), encoding='utf-8-sig')
        d[['player_id', 'sprint_speed', 'competitive_runs']].apply(pd.to_numeric, errors='coerce').to_parquet(sp)
        print('sprint speed %d: %d runners' % (y, len(d)))
    if not os.path.exists(ap):
        d = pd.read_csv(io.BytesIO(get('https://baseballsavant.mlb.com/leaderboard/arm-strength', {'type': 'player', 'year': y, 'minThrows': 1, 'pos': '', 'team': '', 'csv': 'true'})), encoding='utf-8-sig')
        d[['player_id', 'total_throws', 'arm_lf', 'arm_cf', 'arm_rf', 'arm_of', 'arm_overall']].apply(pd.to_numeric, errors='coerce').to_parquet(ap)
        print('arm strength %d: %d fielders' % (y, len(d)))


def leaderboards_v2(y: int) -> None:
    """v2 confounders (curl-verified 2026-11-20):
      /leaderboard/outs_above_average?type=Fielder&pos=of&min=1&csv=true   one row per fielder-season: player_id, outs_above_average (season total; Savant sends no attempt count, so OAA is NOT per 100 attempts)
      /leaderboard/statcast-park-factors?type=year&rolling=3&year=Y          no CSV: the rows are a JSON array in the page (`var data = [...]`); 28 venues on the 3-year window. Diagnostic only, never a model input."""
    op = os.path.join(CACHE, 'oaa_%d.parquet' % y); pp = os.path.join(CACHE, 'parks_%d.parquet' % y)
    if not os.path.exists(op):
        d = pd.read_csv(io.BytesIO(get('https://baseballsavant.mlb.com/leaderboard/outs_above_average', {'type': 'Fielder', 'startYear': y, 'endYear': y, 'split': 'no', 'team': '', 'range': 'year', 'min': 1, 'pos': 'of', 'roles': '', 'viz': 'hide', 'csv': 'true'})), encoding='utf-8-sig')
        d[['player_id', 'outs_above_average']].apply(pd.to_numeric, errors='coerce').to_parquet(op)
        print('outs above average %d: %d fielders' % (y, len(d)))
    if not os.path.exists(pp):
        import json, re
        html = get('https://baseballsavant.mlb.com/leaderboard/statcast-park-factors', {'type': 'year', 'year': y, 'batSide': '', 'stat': 'index_wOBA', 'condition': 'All', 'rolling': 3, 'parks': 'mlb'}).decode('utf-8', 'replace')
        m = re.search(r'var data = (\[.*?\]);', html, re.S)
        if not m: print('park factors %d: no data block in the page' % y); return
        d = pd.DataFrame(json.loads(m.group(1)))
        keep = ['main_team_id', 'name_display_club', 'venue_name', 'n_pa', 'index_woba', 'index_1b', 'index_2b', 'index_3b', 'index_hr', 'index_runs']
        d = d.reindex(columns=keep)
        for c in keep[3:]: d[c] = pd.to_numeric(d[c], errors='coerce')
        d.to_parquet(pp); print('park factors %d: %d venues' % (y, len(d)))


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument('--seasons', default='2021-2026'); ap.add_argument('--start'); ap.add_argument('--end'); ap.add_argument('--refresh', action='store_true', help='re-pull months that are already cached (the current month is always re-pulled)')
    a = ap.parse_args()
    lo, hi = (a.seasons.split('-') + [a.seasons])[:2] if '-' in a.seasons else (a.seasons, a.seasons)
    os.makedirs(CACHE, exist_ok=True)
    for y in range(int(lo), int(hi) + 1):
        if y == date.today().year:   # the season being played: its leaderboards change daily, so drop yesterday's copies (finished seasons stay cached)
            for f in ('sprint_%d.parquet', 'arm_%d.parquet', 'oaa_%d.parquet', 'parks_%d.parquet'):
                if os.path.exists(os.path.join(CACHE, f % y)): os.remove(os.path.join(CACHE, f % y))
        leaderboards(y); leaderboards_v2(y)
        s, e = [date.fromisoformat(x) for x in SEASON_DAYS[y]]
        if a.start: s = max(s, date.fromisoformat(a.start))
        if a.end: e = min(e, date.fromisoformat(a.end))
        for m in range(s.month, e.month + 1):
            p = os.path.join(CACHE, 'statcast_%d_%02d%s.parquet' % (y, m, '_part' if (a.start or a.end) else ''))
            if os.path.exists(p) and not a.refresh and not (y, m) == (date.today().year, date.today().month): print('cached %d-%02d' % (y, m)); continue
            t = time.time(); df = pull_month(y, m, s, e)
            if df.empty: print('%d-%02d: no games' % (y, m)); continue
            df.to_parquet(p, index=False)
            print('%d-%02d: %d pitches, %d games, %.0fs' % (y, m, len(df), df.game_pk.nunique(), time.time() - t), flush=True)


if __name__ == '__main__':
    main()
