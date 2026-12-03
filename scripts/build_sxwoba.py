#!/usr/bin/env python3
"""
scripts/build_sxwoba.py

Builds the Spray Lab's model and its per-hitter numbers (/mlb/lab/spray):
  1. trains sxwOBA, a spray-aware expected wOBA on contact, from exit velocity, launch angle, spray angle (positive = pulled, both hands) and the batter's side;
  2. tests it OUT OF SAMPLE and records the result in `mlb_sxwoba_model` (one row per model version);
  3. writes one row per batter x season to `mlb_hitter_spray_season`.

TABLE OWNERSHIP: this script is the ONLY writer of mlb_sxwoba_model and mlb_hitter_spray_season (migration 20261117130000_spray_lab.sql).
RUN AFTER: scripts/build_mlb_batted_balls.py has filled mlb_batted_balls for every season used (it is the only input; no Savant fetch here).

THE STATS, ALL ON CONTACT (balls in play only; strikeouts and walks are not in this table):
  woba    the hitter's mean wOBA on his balls in play (woba_value, weight woba_denom): what the contact actually produced.
  xwoba   the mean of Statcast's estimated_woba_using_speedangle on the same balls (Savant's expected stat; it uses exit velocity and launch angle and no direction).
  sxwoba  our model's mean on the same balls. spray_gap = sxwoba - xwoba, in wOBA (the page shows points: .010 = 10 points).

THE MODEL (version knn-v1): k-nearest neighbours, k = 100, on z-scored [launch_speed, launch_angle, spray_angle_pull, stand_R]; the target is woba_value per ball. A ball's score is the mean woba_value of the
100 most similar balls in the training seasons. LightGBM is not installed here and is NOT tried; this version is kNN only.

THE TEST (the rule: nothing is published until sxwOBA beats xwOBA on data it has never seen; train and test are split by SEASON, never at random):
  train 2023-24, test 2025.
  Ball level      RMSE against woba_value on the 2025 balls for sxwOBA, for Savant's xwOBA, and for a CONTROL model (the same kNN on exit velocity and launch angle only, no direction).
  Hitter level    (the main test) does a hitter's 2024 sxwOBA predict his 2025 wOBA on contact better than his 2024 xwOBA does? Pearson r for both, over hitters with 150+ balls in both seasons.
                  The 2024 sxwOBA is OUT OF FOLD (5 folds grouped by batter within 2023-24), so no ball is scored by a model that saw it or its hitter. A 90% bootstrap interval for r_sx - r_x is stored in params.
  beats_xwoba = r_sxwoba > r_xwoba. This script NEVER sets published = true by itself; after reading the result run  --publish knn-v1  (it refuses unless beats_xwoba is true).

THE HITTER TABLE (descriptive, "what this contact has usually produced"): each season's balls are scored by the same kNN trained on the OTHER seasons (leave one season out), so a ball is never scored by a model that saw it.
  Minimums: 150 balls for the full row (below it only the sample is kept and sample_flag = 'small_bbe'; hitters under 50 balls are not stored), 40 pulled fly balls and line drives for the wall-scraper fields,
  20 pulled grounders for the grounder tax. A field under its minimum is NULL, never an estimate.
  pull > 15 degrees; pulled fly ball or line drive = bb_type fly_ball | line_drive; wall-scraper = pulled fly ball or line drive, 95-105 mph, 20-35 degrees.
  wall_scraper_gain = sum(sxwoba - xwoba over wall-scrapers) / all his balls; grounder_tax = mean(woba_value - xwoba) over pulled grounders (signed; negative is a cost);
  net_pull_value = wall_scraper_gain + sum(woba_value - xwoba over pulled grounders) / all his balls (the tax on the same per-ball scale as the gain).
  team = the club he batted for most often; Savant's home_team code is the park, so `team` is also the park the page groups by.

USAGE (Python 3.9: `from __future__ import annotations`; needs pandas, numpy, scikit-learn, requests)
  python3 scripts/build_sxwoba.py                          # dry run: trains, tests, prints the result, the 10 biggest gaps each way and 5 sample rows; writes nothing
  python3 scripts/build_sxwoba.py --write                  # 10 s to abort, then upserts the model row (published = false) and the hitter rows
  python3 scripts/build_sxwoba.py --publish knn-v1         # flips published = true, only when that version's beats_xwoba is true
  python3 scripts/build_sxwoba.py --publish knn-v1 --experimental   # flips published = true even though it did NOT beat xwOBA: the page then labels it EXPERIMENTAL and shows the test beside it
"""
from __future__ import annotations

import argparse
import os
import sys
import time
from datetime import date, datetime, timezone
from pathlib import Path

import numpy as np
import pandas as pd
import requests

PAGE = 1000
API = 'https://statsapi.mlb.com/api/v1'
VERSION = 'knn-v1'
K = 100
FEATURES = ['launch_speed', 'launch_angle', 'spray_angle_pull', 'stand_r']
CONTROL = ['launch_speed', 'launch_angle']
PULL = 15.0
MIN_BBE, MIN_STORE, MIN_PFL, MIN_PGB = 150, 50, 40, 20
MIN_ROWS_SEASON = 90000      # a season with fewer balls than this is a partial backfill: stop rather than train on it
COLS = 'game_date,batter_id,bat_team,stand,bb_type,launch_speed,launch_angle,spray_angle_pull,xwoba,woba_value,woba_denom'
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


class Db:
    def __init__(self):
        self.url, key = creds()
        self.key = key
        self.s = requests.Session()
        self.s.headers.update({'apikey': key, 'Authorization': 'Bearer ' + key})

    def get(self, table: str, params: dict, tries: int = 6) -> list:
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

    def post(self, path: str, rows, conflict: str):
        for i in range(0, len(rows), BATCH):
            chunk = rows[i:i + BATCH]
            for k in range(5):
                r = self.s.post('%s/rest/v1/%s?on_conflict=%s' % (self.url, path, conflict), json=chunk, timeout=120,
                                headers={'Prefer': 'resolution=merge-duplicates,return=minimal', 'Content-Type': 'application/json'})
                if r.status_code in (200, 201, 204):
                    break
                if k == 4:
                    raise RuntimeError('[upsert %s] HTTP %s %s' % (path, r.status_code, r.text[:200]))
                time.sleep(3 * (k + 1))


def month_slices(season: int):
    for m in range(3, 12):
        a = date(season, m, 1)
        b = date(season + (m == 12), (m % 12) + 1, 1)
        yield a, b


def load_season(db: Db, season: int) -> pd.DataFrame:
    """Every stored ball in play of one season, read a month at a time (PostgREST returns at most 1,000 rows a request). numeric columns arrive as strings, so they are coerced."""
    rows: list = []
    for a, b in month_slices(season):
        params = {'select': COLS, 'season': 'eq.%d' % season, 'and': '(game_date.gte.%s,game_date.lt.%s)' % (a.isoformat(), b.isoformat()), 'order': 'game_pk,at_bat_number,pitch_number'}
        rows.extend(db.pages('mlb_batted_balls', params))
    df = pd.DataFrame(rows)
    if df.empty:
        return df
    for c in ['launch_speed', 'launch_angle', 'spray_angle_pull', 'xwoba', 'woba_value', 'woba_denom']:
        df[c] = pd.to_numeric(df[c], errors='coerce')
    df['batter_id'] = df['batter_id'].astype(int)
    df['stand_r'] = (df['stand'] == 'R').astype(float)
    df['season'] = season
    return df[df['woba_denom'] > 0].reset_index(drop=True)


def knn(features: list):
    from sklearn.neighbors import KNeighborsRegressor
    from sklearn.pipeline import make_pipeline
    from sklearn.preprocessing import StandardScaler
    return make_pipeline(StandardScaler(), KNeighborsRegressor(n_neighbors=K, weights='uniform', n_jobs=-1))


def fit_predict(train: pd.DataFrame, test: pd.DataFrame, features: list) -> np.ndarray:
    m = knn(features)
    m.fit(train[features].to_numpy(), train['woba_value'].to_numpy())
    return m.predict(test[features].to_numpy())


def oof_predict(df: pd.DataFrame, features: list, folds: int = 5) -> np.ndarray:
    """Out-of-fold scores: each ball is scored by a model that never saw any ball of its batter."""
    from sklearn.model_selection import GroupKFold
    out = np.full(len(df), np.nan)
    for tr, te in GroupKFold(n_splits=folds).split(df, groups=df['batter_id']):
        out[te] = fit_predict(df.iloc[tr], df.iloc[te], features)
    return out


def rmse(a, b) -> float:
    return float(np.sqrt(np.mean((np.asarray(a) - np.asarray(b)) ** 2)))


def pearson(x, y) -> float:
    return float(np.corrcoef(x, y)[0, 1])


def hitter_means(df: pd.DataFrame, cols: list) -> pd.DataFrame:
    g = df.groupby('batter_id')
    out = g[cols].mean()
    out['bbe'] = g.size()
    return out


def the_test(train_seasons: list, test_season: int, data: dict) -> dict:
    tr = pd.concat([data[s] for s in train_seasons], ignore_index=True)
    te = data[test_season].copy()
    print('\nTRAIN %s: %d balls   TEST %d: %d balls' % (train_seasons, len(tr), test_season, len(te)))
    te['sx'] = fit_predict(tr, te, FEATURES)
    te['ctrl'] = fit_predict(tr, te, CONTROL)
    ball = te.dropna(subset=['xwoba'])
    res = {'n_train': len(tr), 'n_test': len(ball),
           'rmse_sx': rmse(ball['sx'], ball['woba_value']), 'rmse_x': rmse(ball['xwoba'], ball['woba_value']), 'rmse_ctrl': rmse(ball['ctrl'], ball['woba_value'])}
    print('BALL LEVEL (RMSE against what happened, %d test balls; lower is better):  sxwOBA %.4f   Savant xwOBA %.4f   control (no direction) %.4f' % (res['n_test'], res['rmse_sx'], res['rmse_x'], res['rmse_ctrl']))

    prev = train_seasons[-1]
    base = tr[tr['season'] == prev].copy().reset_index(drop=True)
    pool = tr.reset_index(drop=True)
    pool['sx'] = oof_predict(pool, FEATURES)
    pool['ctrl'] = oof_predict(pool, CONTROL)
    last = pool[pool['season'] == prev].dropna(subset=['xwoba'])
    a = hitter_means(last, ['sx', 'ctrl', 'xwoba'])
    b = hitter_means(te, ['woba_value'])
    j = a.join(b, how='inner', lsuffix='_a', rsuffix='_b')
    j = j[(j['bbe_a'] >= MIN_BBE) & (j['bbe_b'] >= MIN_BBE)]
    y = j['woba_value'].to_numpy()
    res['n_hitters'] = len(j)
    res['r_sx'], res['r_x'], res['r_ctrl'] = pearson(j['sx'], y), pearson(j['xwoba'], y), pearson(j['ctrl'], y)
    rng = np.random.default_rng(7)
    diffs = []
    arr = j[['sx', 'xwoba', 'woba_value']].to_numpy()
    for _ in range(2000):
        s = arr[rng.integers(0, len(arr), len(arr))]
        diffs.append(pearson(s[:, 0], s[:, 2]) - pearson(s[:, 1], s[:, 2]))
    res['ci_lo'], res['ci_hi'] = float(np.percentile(diffs, 5)), float(np.percentile(diffs, 95))
    res['beats'] = res['r_sx'] > res['r_x']
    print('HITTER LEVEL (%d hitters with %d+ balls in %d and %d): does %d predict %d wOBA on contact?' % (res['n_hitters'], MIN_BBE, prev, test_season, prev, test_season))
    print('   r(sxwOBA) = %.3f   r(Savant xwOBA) = %.3f   r(control, no direction) = %.3f' % (res['r_sx'], res['r_x'], res['r_ctrl']))
    print('   r_sx - r_x = %+.3f, 90%% bootstrap interval [%+.3f, %+.3f]%s' % (res['r_sx'] - res['r_x'], res['ci_lo'], res['ci_hi'], ' (the interval includes zero: not a clear difference)' if res['ci_lo'] <= 0 <= res['ci_hi'] else ''))
    print('RESULT: sxwOBA %s xwOBA at the hitter level.' % ('BEATS' if res['beats'] else 'does NOT beat'))
    return res


def per_season(data: dict) -> pd.DataFrame:
    """Every season's balls scored by the same kNN trained on the other seasons."""
    parts = []
    for s, df in data.items():
        others = [d for t, d in data.items() if t != s and len(d) >= MIN_ROWS_SEASON]
        d = df.copy()
        if others:
            d['sx'] = fit_predict(pd.concat(others, ignore_index=True), d, FEATURES)
        else:
            d['sx'] = np.nan
        parts.append(d)
    return pd.concat(parts, ignore_index=True)


def quant(s: pd.Series, q: float):
    return float(np.percentile(s, q * 100)) if len(s) else None


def hitter_rows(scored: pd.DataFrame, version: str) -> list:
    rows: list = []
    now = datetime.now(timezone.utc).isoformat()
    for (season, bid), g in scored.groupby(['season', 'batter_id']):
        n = len(g)
        if n < MIN_STORE:
            continue
        team = g['bat_team'].mode().iat[0] if g['bat_team'].notna().any() else None
        row = {'season': int(season), 'batter_id': int(bid), 'name': None, 'team': team, 'bbe': int(n), 'sample_flag': 'ok', 'model_version': version,
               'woba': None, 'xwoba': None, 'sxwoba': None, 'spray_gap': None, 'pull_fly_line_rate': None, 'n_pull_fly_line': None, 'wall_scraper_rate': None, 'n_wall_scraper': None,
               'wall_scraper_gain': None, 'grounder_tax': None, 'n_pulled_gb': None, 'net_pull_value': None, 'ev90': None, 'power_tier': None, 'updated_at': now}
        if n < MIN_BBE:
            row['sample_flag'] = 'small_bbe'
            rows.append(row)
            continue
        h = g.dropna(subset=['xwoba', 'sx'])
        row['woba'] = round(float(g['woba_value'].mean()), 4)
        row['xwoba'] = round(float(h['xwoba'].mean()), 4)
        row['sxwoba'] = round(float(h['sx'].mean()), 4)
        row['spray_gap'] = round(row['sxwoba'] - row['xwoba'], 4)
        row['ev90'] = round(quant(g['launch_speed'], 0.9), 1)
        pull = g['spray_angle_pull'] > PULL
        air = g['bb_type'].isin(['fly_ball', 'line_drive'])
        pfl = g[pull & air]
        pgb = g[pull & (g['bb_type'] == 'ground_ball')]
        row['pull_fly_line_rate'] = round(len(pfl) / n, 4)
        row['n_pull_fly_line'] = int(len(pfl))
        if len(pfl) < MIN_PFL:
            row['sample_flag'] = 'few_pull_fly_line'
        else:
            ws = pfl[(pfl['launch_speed'] >= 95) & (pfl['launch_speed'] <= 105) & (pfl['launch_angle'] >= 20) & (pfl['launch_angle'] <= 35)]
            wsx = ws.dropna(subset=['xwoba', 'sx'])
            row['n_wall_scraper'] = int(len(ws))
            row['wall_scraper_rate'] = round(len(ws) / n, 4)
            row['wall_scraper_gain'] = round(float((wsx['sx'] - wsx['xwoba']).sum()) / n, 4)
            pgbx = pgb.dropna(subset=['xwoba'])
            row['n_pulled_gb'] = int(len(pgb))
            if len(pgbx) >= MIN_PGB:
                row['grounder_tax'] = round(float((pgbx['woba_value'] - pgbx['xwoba']).mean()), 4)
                row['net_pull_value'] = round(row['wall_scraper_gain'] + float((pgbx['woba_value'] - pgbx['xwoba']).sum()) / n, 4)
        rows.append(row)
    # power group: quartile of ev90 within each season among hitters with the full row (4 = hardest)
    df = pd.DataFrame(rows)
    for season, g in df[df['ev90'].notna()].groupby('season'):
        cuts = np.percentile(g['ev90'], [25, 50, 75])
        for idx, v in g['ev90'].items():
            rows_idx = int(np.searchsorted(cuts, v, side='right')) + 1
            rows[idx]['power_tier'] = rows_idx
    return rows


def names(ids: list) -> dict:
    out: dict = {}
    for i in range(0, len(ids), 100):
        chunk = ids[i:i + 100]
        for k in range(5):
            try:
                r = requests.get(API + '/people', params={'personIds': ','.join(str(x) for x in chunk)}, timeout=60)
                r.raise_for_status()
                for p in r.json().get('people', []):
                    out[int(p['id'])] = p.get('fullName')
                break
            except requests.RequestException:
                time.sleep(3 * (k + 1))
        time.sleep(0.2)
    return out


def publish(db: Db, version: str, experimental: bool = False) -> None:
    rows = db.get('mlb_sxwoba_model', {'select': 'version,beats_xwoba,published', 'version': 'eq.%s' % version})
    if not rows:
        print('ERROR: no model row %s; run --write first.' % version)
        sys.exit(1)
    if not rows[0]['beats_xwoba'] and not experimental:
        print('REFUSED: %s did not beat xwOBA out of sample (beats_xwoba is false). Nothing is published. Pass --experimental to publish it labelled as experimental.' % version)
        sys.exit(1)
    r = db.s.patch('%s/rest/v1/mlb_sxwoba_model?version=eq.%s' % (db.url, version), json={'published': True}, headers={'Prefer': 'return=minimal'}, timeout=60)
    if r.status_code not in (200, 204):
        raise RuntimeError('[publish] HTTP %s %s' % (r.status_code, r.text[:200]))
    print('Published %s%s.' % (version, ' as EXPERIMENTAL (it did not beat xwOBA out of sample; the page shows that)' if not rows[0]['beats_xwoba'] else ''))


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument('--seasons', default='2023,2024,2025,2026')
    ap.add_argument('--test-season', type=int, default=2025)
    ap.add_argument('--write', action='store_true')
    ap.add_argument('--wait', type=int, default=10)
    ap.add_argument('--publish', default='')
    ap.add_argument('--experimental', action='store_true')
    ap.add_argument('--allow-partial', action='store_true')
    a = ap.parse_args()
    db = Db()
    if a.publish:
        publish(db, a.publish, a.experimental)
        return

    seasons = [int(x) for x in a.seasons.split(',') if x.strip()]
    data: dict = {}
    for s in seasons:
        df = load_season(db, s)
        print('season %d: %d balls in play loaded' % (s, len(df)))
        data[s] = df
    train = [s for s in seasons if s < a.test_season]
    short = [s for s in train + [a.test_season] if len(data.get(s, [])) < MIN_ROWS_SEASON]
    if short and not a.allow_partial:
        print('STOP: %s has under %d balls: the batted-ball backfill is not finished for it (build_mlb_batted_balls.py). Nothing was trained.' % (short, MIN_ROWS_SEASON))
        sys.exit(1)

    res = the_test(train, a.test_season, data)
    scored = per_season({s: d for s, d in data.items() if len(d)})
    rows = hitter_rows(scored, VERSION)
    q = [r['batter_id'] for r in rows if r['sample_flag'] != 'small_bbe']
    nm = names(sorted(set(q)))
    for r in rows:
        r['name'] = nm.get(r['batter_id'])
    latest = max(r['season'] for r in rows)
    cal = scored.dropna(subset=['xwoba', 'sx'])
    print('CALIBRATION over %d scored balls: mean woba_value %.4f   mean Savant xwOBA %.4f   mean sxwOBA %.4f   (a model that is centred on the league has a mean gap near 0 across hitters)' % (
        len(cal), cal['woba_value'].mean(), cal['xwoba'].mean(), cal['sx'].mean()))
    full = [r for r in rows if r['season'] == latest and r['spray_gap'] is not None]
    full.sort(key=lambda r: r['spray_gap'])
    print('\n%d hitter-season rows (%d with a full row). Biggest gaps in %d, sxwOBA minus xwOBA on contact (points of wOBA; n = balls in play):' % (len(rows), sum(1 for r in rows if r['spray_gap'] is not None), latest))
    print('  Most positive (direction helped):')
    for r in reversed(full[-10:]):
        print('    %-24s %-4s %+6.1f  (n=%d)' % (r['name'], r['team'], 1000 * r['spray_gap'], r['bbe']))
    print('  Most negative (direction hurt):')
    for r in full[:10]:
        print('    %-24s %-4s %+6.1f  (n=%d)' % (r['name'], r['team'], 1000 * r['spray_gap'], r['bbe']))
    print('\nSample (5 rows):')
    for r in [x for x in rows if x['spray_gap'] is not None][:5]:
        print('  ', r)

    model = {'version': VERSION, 'algorithm': 'knn', 'features': FEATURES, 'train_seasons': train, 'test_season': a.test_season, 'n_train': res['n_train'], 'n_test': res['n_test'],
             'rmse_sxwoba': round(res['rmse_sx'], 5), 'rmse_xwoba': round(res['rmse_x'], 5), 'r_sxwoba_next': round(res['r_sx'], 4), 'r_xwoba_next': round(res['r_x'], 4), 'n_hitters': res['n_hitters'],
             'beats_xwoba': bool(res['beats']), 'published': False,
             'params': {'k': K, 'control_rmse': round(res['rmse_ctrl'], 5), 'control_r': round(res['r_ctrl'], 4), 'r_diff_ci90': [round(res['ci_lo'], 4), round(res['ci_hi'], 4)], 'min_bbe': MIN_BBE,
                        'hitter_test': 'out-of-fold 2024 sxwOBA on contact vs 2025 wOBA on contact', 'pull_degrees': PULL, 'origin': [126.5, 199.0]}}
    if not a.write:
        print('\nDry run: nothing written. Pass --write to store the model row (published = false) and %d hitter rows.' % len(rows))
        return
    print('\nWriting in %d s. Ctrl-C to abort.' % a.wait)
    time.sleep(a.wait)
    db.post('mlb_sxwoba_model', [model], 'version')
    db.post('mlb_hitter_spray_season', rows, 'season,batter_id')
    print('Wrote the model row (published = false) and %d hitter rows.' % len(rows))


if __name__ == '__main__':
    main()
