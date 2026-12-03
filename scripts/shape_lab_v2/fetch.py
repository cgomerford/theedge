"""
scripts/shape_lab_v2/fetch.py

Shape Lab v2, step 1: download every raw input to a local parquet cache. Nothing is written to Supabase.

  statcast/{start}_{end}.parquet   Savant Statcast Search CSV, regular season, 3-day chunks (Savant caps a request at 25,000 rows and
                                   silently drops the oldest days past that, so a chunk at >= 24,900 rows is split in half and fetched again)
  spin_dir_{season}.parquet        Savant Spin Direction leaderboard: active_spin, hawkeye_measured, movement_inferred per pitcher x pitch (100+)
  active_spin_{season}.parquet     Savant Active Spin leaderboard (50+), wide: active_spin_fourseam ... ; fills pitch types under 100 pitches
  games_{season}.parquet           MLB Stats API schedule: gamePk, venue, elevation, roof type, temperature, roof closed

Field names were verified against live responses on 2026-11-22 (docs/shape-lab-v2/data-sources.md).
Politeness: every download is cached and never fetched twice; >= 2 s sleep between Savant requests; plain requests, no browser headers.
A refused request (403, captcha page) stops the run with a message; it is not retried around.

Usage:
    venv-shape/bin/python scripts/shape_lab_v2/fetch.py --seasons 2025 2026
    venv-shape/bin/python scripts/shape_lab_v2/fetch.py --seasons 2026 --refresh-last   # re-fetch the newest chunk (nightly use later)
"""

from __future__ import annotations

import argparse
import io
import sys
import time
from datetime import date, timedelta
from pathlib import Path
from typing import Optional

import pandas as pd
import requests

CACHE = Path(__file__).resolve().parent / 'cache'
SAVANT = 'https://baseballsavant.mlb.com'
MLB = 'https://statsapi.mlb.com/api/v1'
ROW_CAP = 24_900          # Savant returns at most 25,000 rows; at or near that the chunk is assumed truncated
CHUNK_DAYS = 3
SLEEP = 2.5
TIMEOUT = 180

_last_savant = 0.0


class Refused(Exception):
    """The site refused a scripted request. We stop rather than work around it."""


def _savant_get(url: str, retry: bool = True) -> Optional[str]:
    global _last_savant
    wait = SLEEP - (time.time() - _last_savant)
    if wait > 0:
        time.sleep(wait)
    try:
        r = requests.get(url, timeout=TIMEOUT)
    except requests.RequestException as e:
        _last_savant = time.time()
        print(f'[_savant_get] request error: {e}')
        if retry:     # one retry after a pause for a timeout or dropped connection; refusals below are never retried
            time.sleep(30)
            return _savant_get(url, retry=False)
        return None
    _last_savant = time.time()
    if r.status_code in (403, 429) or 'captcha' in r.text[:2000].lower() or 'just a moment' in r.text[:2000].lower():
        raise Refused(f'Savant refused the request (HTTP {r.status_code}): {url}')
    if r.status_code != 200:
        print(f'[_savant_get] HTTP {r.status_code}: {url}')
        return None
    return r.text


def _read_csv(text: str) -> pd.DataFrame:
    # Savant CSVs start with a UTF-8 BOM, which would otherwise corrupt the first column name
    return pd.read_csv(io.StringIO(text.lstrip('﻿')), low_memory=False)


def season_dates(season: int) -> Optional[tuple[date, date]]:
    try:
        s = requests.get(f'{MLB}/seasons/{season}?sportId=1', timeout=30).json()['seasons'][0]
        return date.fromisoformat(s['regularSeasonStartDate']), date.fromisoformat(s['regularSeasonEndDate'])
    except Exception as e:
        print(f'[season_dates] {season}: {e}')
        return None


def statcast_chunk(start: date, end: date, refresh: bool = False) -> Optional[pd.DataFrame]:
    """One cached window; split in half if Savant's row cap was hit."""
    path = CACHE / 'statcast' / f'{start}_{end}.parquet'
    if path.exists() and not refresh:
        return pd.read_parquet(path)
    url = (f'{SAVANT}/statcast_search/csv?all=true&type=details&hfGT=R%7C&player_type=pitcher'
           f'&game_date_gt={start}&game_date_lt={end}')
    text = _savant_get(url)
    if text is None:
        return None
    df = _read_csv(text) if text.strip() else pd.DataFrame()
    if len(df) >= ROW_CAP:
        if start == end:
            print(f'[statcast_chunk] {start}: a single day hit the row cap ({len(df)}); cannot split further, skipping')
            return None
        mid = start + (end - start) // 2
        print(f'  {start}..{end}: {len(df):,} rows = cap, splitting')
        a, b = statcast_chunk(start, mid, refresh), statcast_chunk(mid + timedelta(days=1), end, refresh)
        return None if a is None or b is None else pd.concat([a, b], ignore_index=True)
    if len(df) and 'game_type' in df.columns:
        df = df[df['game_type'] == 'R']
    path.parent.mkdir(parents=True, exist_ok=True)
    df.to_parquet(path, index=False)
    return df


def statcast_season(season: int, refresh_last: bool = False) -> Optional[pd.DataFrame]:
    span = season_dates(season)
    if span is None:
        return None
    first, last = span
    last = min(last, date.today() - timedelta(days=1))
    windows, d = [], first
    while d <= last:
        windows.append((d, min(d + timedelta(days=CHUNK_DAYS - 1), last)))
        d += timedelta(days=CHUNK_DAYS)
    out, t0 = [], time.time()
    for i, (a, b) in enumerate(windows):
        cached = (CACHE / 'statcast' / f'{a}_{b}.parquet').exists()
        df = statcast_chunk(a, b, refresh=refresh_last and i == len(windows) - 1)
        if df is None:
            print(f'[statcast_season] {season}: window {a}..{b} failed; stopping so the season is not silently incomplete')
            return None
        out.append(df)
        if not cached or (i + 1) % 10 == 0 or i == len(windows) - 1:
            n = sum(len(x) for x in out)
            print(f'  {season} {i + 1}/{len(windows)}  {a}..{b}  {len(df):>6,} rows  {"cache" if cached else "fetched"}  total {n:,}  {time.time() - t0:,.0f}s', flush=True)
    return pd.concat(out, ignore_index=True)


def leaderboard(name: str, url: str) -> Optional[pd.DataFrame]:
    path = CACHE / f'{name}.parquet'
    if path.exists():
        return pd.read_parquet(path)
    text = _savant_get(url)
    if not text:
        return None
    df = _read_csv(text)
    df.to_parquet(path, index=False)
    print(f'  {name}: {len(df):,} rows')
    return df


def games(season: int) -> Optional[pd.DataFrame]:
    """gamePk -> venue, elevation (ft), roof type, temperature (F), roof closed, from one schedule call per month."""
    path = CACHE / f'games_{season}.parquet'
    if path.exists():
        return pd.read_parquet(path)
    span = season_dates(season)
    if span is None:
        return None
    rows, unknown = [], set()
    m = span[0].replace(day=1)
    while m <= span[1]:
        nxt = (m.replace(day=28) + timedelta(days=4)).replace(day=1)
        url = (f'{MLB}/schedule?sportId=1&gameType=R&startDate={max(m, span[0])}&endDate={min(nxt - timedelta(days=1), span[1])}'
               '&hydrate=weather,venue(location,fieldInfo)')
        try:
            d = requests.get(url, timeout=60).json()
        except Exception as e:
            print(f'[games] {season} {m:%Y-%m}: {e}')
            return None
        for day in d.get('dates', []):
            for g in day.get('games', []):
                v, w = g.get('venue', {}), g.get('weather') or {}
                temp = w.get('temp')
                cond = w.get('condition')
                rows.append({
                    'game_pk': g['gamePk'], 'game_date': day['date'], 'status': g.get('status', {}).get('detailedState'),
                    'venue_id': v.get('id'), 'venue_name': v.get('name'),
                    'elevation_ft': v.get('location', {}).get('elevation'), 'roof_type': v.get('fieldInfo', {}).get('roofType'),
                    'temp_f': int(temp) if temp not in (None, '') and str(temp).lstrip('-').isdigit() else None,
                    'condition': cond, 'roof_closed': None if cond is None else cond in ('Roof Closed', 'Dome'),
                })
                if cond is not None and cond not in ('Roof Closed', 'Dome') and v.get('fieldInfo', {}).get('roofType') != 'Open':
                    unknown.add(cond)
        m = nxt
        time.sleep(0.5)
    df = pd.DataFrame(rows).drop_duplicates('game_pk', keep='last')
    print(f'  games_{season}: {len(df):,} games, no temp {df.temp_f.isna().sum()}, conditions seen: {sorted(df.condition.dropna().unique())}')
    df.to_parquet(path, index=False)
    return df


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument('--seasons', type=int, nargs='+', default=[2025, 2026])
    ap.add_argument('--refresh-last', action='store_true')
    a = ap.parse_args()
    CACHE.mkdir(parents=True, exist_ok=True)
    try:
        for y in a.seasons:
            print(f'== {y}')
            g = games(y)
            sd = leaderboard(f'spin_dir_{y}', f'{SAVANT}/leaderboard/spin-direction-pitches?year={y}&min=100&sort=8&sortDir=desc&pitch_type=ALL&throws=&playerName=&team=&pov=Bat&csv=true')
            asp = leaderboard(f'active_spin_{y}', f'{SAVANT}/leaderboard/active-spin?year={y}_spin-based&min=50&hand=&csv=true')
            sc = statcast_season(y, a.refresh_last)
            if sc is None or g is None or sd is None or asp is None:
                print(f'[main] {y}: an input failed (see above)')
                return 1
            print(f'== {y}: {len(sc):,} pitches, {sc.game_pk.nunique():,} games in Statcast vs {len(g):,} on the schedule')
    except Refused as e:
        print(f'[main] STOPPED: {e}. Marking this source unavailable; not working around it.')
        return 2
    return 0


if __name__ == '__main__':
    sys.exit(main())
