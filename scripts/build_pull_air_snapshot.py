"""
build_pull_air_snapshot.py: a ONE-OFF SNAPSHOT for the /dev/pull-air-mockup page (mockup-first; not the production precompute).

Reads mlb_batted_balls (writer: build_mlb_batted_balls.py) and writes two local JSON files; it writes NOTHING to Supabase, so there is no upsert and no table ownership to document.
  src/app/dev/pull-air-mockup/league.json   league row per hitter (small, imported by the page)
  public/dev/pull-air-detail.json           per-hitter detail: category splits, monthly trend, hexes, park-fit counts (fetched when a hitter is picked)

Definitions (all from ball-in-play rows, because the table has no walks or strikeouts):
  woba / xwoba   wOBA and xwOBA ON CONTACT (Savant's wOBAcon / xwOBAcon, taken from its Custom Leaderboard so they match its page). The field map and pitch-type splits use ball-level rows. Not a season wOBA.
  air            launch_angle >= 10;  fly >= 20;  pulled = spray_angle_pull > 15 (the outer third of the field on his pull side; the Spray Lab's rule)
  pull_air       pulled air balls / all balls in play;  pull_gb = pulled balls with launch_angle < 10 / all balls in play
  ev90           90th-percentile exit velocity
  Park line      the OBSERVED home-run line of each park: for each 10-degree spray bin, the 10th-percentile distance of home runs hit there 2023-2026 (needs 8+ home runs in the bin; else null).
                 It is where balls have actually left the yard, not a surveyed fence, so wall height is not shown. Distance = sqrt(x^2+y^2) feet, x = 2.5*(hc_x-125.42), y = 2.5*(198.27-hc_y).
  wobaPA / xwobaPA / pa   the same hitter's season wOBA and xwOBA over ALL plate appearances (walks, strikeouts and balls in play), from the same Savant Custom Leaderboard CSV (one request).
                 Hitters missing from that file get null, never a copy of the on-contact number.
Run:  python3 scripts/build_pull_air_snapshot.py
"""
from __future__ import annotations
import json, math, os, sys
import numpy as np
import pandas as pd
import io
import requests
from dotenv import load_dotenv

load_dotenv('.env.local'); load_dotenv('.env')
URL = (os.environ.get('SUPABASE_URL') or os.environ.get('NEXT_PUBLIC_SUPABASE_URL') or '').rstrip('/')
KEY = os.environ.get('SUPABASE_SERVICE_KEY') or os.environ.get('SUPABASE_SERVICE_ROLE_KEY') or ''
H = {'apikey': KEY, 'Authorization': 'Bearer ' + KEY}
SEASON, MIN_BBE, M_PRIOR, HEX_R, ANG_K = 2026, 150, 160, 24.0, 8.0   # polar hexbin: plane u = spray angle (degrees) x 8, v = distance (feet); hexagons of circumradius 24 in that plane
COLS = 'game_pk,at_bat_number,pitch_number,batter_id,stand,home_team,bat_team,game_date,events,launch_speed,launch_angle,hc_x,hc_y,spray_angle_pull,xwoba,woba_value,woba_denom'


def pages(params: dict) -> pd.DataFrame:
    """one season-wide query times out, so it is read a month at a time (game_date windows), each paged in 1,000s"""
    frames = []
    for yr in [int(x) for x in params['season'].replace('eq.', '').replace('in.(', '').replace(')', '').split(',')]:
        for mo in range(3, 12):
            end = '%d-%02d-01' % (yr + (mo == 11), 1 if mo == 11 else mo + 1)
            frames.append(_page(dict({k: v for k, v in params.items() if k != 'season'}, season='eq.%d' % yr, game_date=['gte.%d-%02d-01' % (yr, mo), 'lt.' + end])))
    return pd.concat(frames, ignore_index=True)


def _page(params: dict) -> pd.DataFrame:
    out, off = [], 0
    while True:
        r = requests.get(URL + '/rest/v1/mlb_batted_balls', params=dict(params, select=COLS, order='game_pk,at_bat_number,pitch_number', limit=1000, offset=off), headers=H, timeout=120)
        r.raise_for_status()
        j = r.json(); out += j
        if off % 20000 == 0: print('  ...%d rows' % len(out), file=sys.stderr)
        if len(j) < 1000: break
        off += 1000
    return pd.DataFrame(out)


def savant_stats(season: int) -> dict:
    """Savant's own season numbers per batter id: (pa, wOBA, xwOBA, wOBAcon, xwOBAcon). Custom Leaderboard CSV, curl-verified 2026-11-18 (leading BOM stripped).
    Used for the headline numbers so they match Savant's page exactly; the ball-level rows below still drive the field map and the pitch-type splits."""
    r = requests.get('https://baseballsavant.mlb.com/leaderboard/custom', params={'year': season, 'type': 'batter', 'filter': '', 'min': 1, 'selections': 'pa,woba,xwoba,wobacon,xwobacon', 'csv': 'true'}, timeout=120)
    r.raise_for_status()
    d = pd.read_csv(io.StringIO(r.content.decode('utf-8-sig')))
    return {int(x.player_id): (int(x.pa), float(x.woba), float(x.xwoba), float(x.wobacon), float(x.xwobacon)) for x in d.itertuples() if pd.notna(x.woba) and pd.notna(x.xwoba) and pd.notna(x.wobacon) and pd.notna(x.xwobacon)}


def hex_of(x, y):
    q = (math.sqrt(3) / 3 * x - 1 / 3 * y) / HEX_R
    r = (2 / 3 * y) / HEX_R
    qr, rr, sr = round(q), round(r), round(-q - r)
    dq, dr, ds = abs(qr - q), abs(rr - r), abs(sr + q + r)
    if dq > dr and dq > ds: qr = -rr - sr
    elif dr > ds: rr = -qr - sr
    return int(qr), int(rr)


def main() -> None:
    df = pages({'season': 'eq.%d' % SEASON})
    hr = pages({'events': 'eq.home_run', 'season': 'in.(2023,2024,2025,2026)'})
    print('2026 balls %d, home runs 2023-26 %d' % (len(df), len(hr)))
    for d in (df, hr):
        for c in ['launch_speed', 'launch_angle', 'hc_x', 'hc_y', 'spray_angle_pull', 'xwoba', 'woba_value', 'woba_denom']:
            d[c] = pd.to_numeric(d[c], errors='coerce')
        d['x'] = 2.5 * (d.hc_x - 125.42); d['y'] = 2.5 * (198.27 - d.hc_y)
        d['dist'] = np.hypot(d.x, d.y); d['ang'] = np.degrees(np.arctan2(d.x, d.y))
    # ---- parks: observed home-run line by 10-degree bin of the real field angle (-45 left line .. +45 right line)
    centres = list(range(-40, 41, 10))
    parks = {}
    for team, g in hr.groupby('home_team'):
        line = []
        for c in centres:
            s = g[(g.ang >= c - 5) & (g.ang < c + 5)].dist
            line.append(round(float(s.quantile(0.10)), 0) if len(s) >= 8 else None)
        parks[team] = {'line': line, 'nHr': int(len(g))}
    # the table carries woba_value 0.9 for reached-on-error and fielder's-choice balls; Savant scores them as outs, so they are zeroed here (this alone closes about .011 of the gap to Savant's wOBAcon)
    for d in (df, hr): d.loc[d.events.isin(['field_error', 'fielders_choice']), 'woba_value'] = 0.0
    df['pull'] = df.spray_angle_pull > 15
    df['air'] = df.launch_angle >= 10; df['fly'] = df.launch_angle >= 20
    df['month'] = df.game_date.str[:7]
    lg_n = len(df)
    mu = float((df.pull & df.air).sum() / lg_n)
    lg = {'pullAir': mu, 'pullGb': float((df.pull & ~df.air).sum() / lg_n), 'woba': float(df.woba_value.sum() / df.woba_denom.sum()), 'xwoba': float(df.xwoba.mean()), 'bbe': lg_n}
    print('league pull-air %.3f, pull-gb %.3f' % (lg['pullAir'], lg['pullGb']))
    names = {}
    for x in requests.get(URL + '/rest/v1/mlb_hitter_spray_season', params={'select': 'batter_id,name,team', 'season': 'eq.%d' % SEASON, 'limit': 1000}, headers=H, timeout=60).json():
        names[x['batter_id']] = (x['name'], x['team'])
    def stat(g):
        if len(g) == 0: return None
        return {'n': int(len(g)), 'woba': round(float(g.woba_value.sum() / g.woba_denom.sum()), 3), 'xwoba': round(float(g.xwoba.mean()), 3) if g.xwoba.notna().any() else None}
    sv = savant_stats(SEASON)
    print('Savant rows: %d' % len(sv))
    league, detail = [], {}
    for bid, g in df.groupby('batter_id'):
        if len(g) < MIN_BBE or not names.get(bid, (None,))[0] or int(bid) not in sv: continue   # no Savant row: left out, not estimated   # no name on file: left out, not guessed
        n = len(g)
        stand = g.stand.mode().iloc[0]
        pa, pg = g[g.pull & g.air], g[g.pull & ~g.air]
        league.append({'id': int(bid), 'name': names[bid][0], 'team': names[bid][1], 'stand': stand, 'bbe': n, 'woba': sv[int(bid)][3], 'xwoba': sv[int(bid)][4],
                       'pullAir': round(len(pa) / n, 4), 'pullAirN': int(len(pa)), 'pullFly': round(len(g[g.pull & g.fly]) / n, 4), 'pullGb': round(len(pg) / n, 4), 'ev90': round(float(g.launch_speed.quantile(0.90)), 1),
                       'pa': sv[int(bid)][0], 'wobaPA': sv[int(bid)][1], 'xwobaPA': sv[int(bid)][2]})
        hexes = {}
        for key, sub in (('air', g[g.air]), ('fly', g[g.fly])):
            acc = {}
            for ang, dist, wv, xw in zip(sub.ang, sub.dist, sub.woba_value, sub.xwoba):
                if dist < 60 or abs(ang) > 50: continue
                q, r = hex_of(ang * ANG_K, dist)
                a = acc.setdefault((q, r), [0, 0, 0.0, 0.0]); a[0] += 1; a[2] += wv
                if not np.isnan(xw): a[1] += 1; a[3] += xw
            hexes[key] = [[q, r, a[0], a[1], round(a[2], 2), round(a[3], 2)] for (q, r), a in acc.items()]
        # foul-line zones on his pull side (spray_angle_pull: 30+ = pull line, 15-30 = pull gap, -15..15 = middle, then the oppo gap and oppo line)
        zb = [(30, 99, 'pullLine'), (15, 30, 'pullGap'), (-15, 15, 'mid'), (-30, -15, 'oppoGap'), (-99, -30, 'oppoLine')]
        zones = {}
        for key, sub in (('air', g[g.air]), ('fly', g[g.fly])):
            zz = {}
            for lo, hi, nm in zb:
                zs = sub[(sub.spray_angle_pull > lo) & (sub.spray_angle_pull <= hi)] if nm != 'mid' else sub[(sub.spray_angle_pull >= lo) & (sub.spray_angle_pull <= hi)]
                zz[nm] = [int(len(zs)), int(zs.xwoba.notna().sum()), round(float(zs.woba_value.sum()), 2), round(float(zs.xwoba.sum()), 2)]
            zones[key] = zz
        trend = []
        for m, mg in g.groupby('month'):
            trend.append({'m': m, 'n': int(len(mg)), 'pullAir': round(float((mg.pull & mg.air).mean()), 4), 'pullGb': round(float((mg.pull & ~mg.air).mean()), 4)})
        fit = {}
        fl = g[g.fly & (g.launch_angle < 45)]
        for team, p in parks.items():
            n_clear = 0; n_known = 0; n_pull_clear = 0; n_pull_known = 0
            for a, d, pl in zip(fl.ang, fl.dist, fl.pull):
                b = min(max(int(round((a + 40) / 10)), 0), 8)
                L = p['line'][b]
                if L is None: continue
                n_known += 1; n_clear += d >= L
                if pl: n_pull_known += 1; n_pull_clear += d >= L
            fit[team] = [int(n_clear), int(n_known), int(n_pull_clear), int(n_pull_known)]
        detail[str(int(bid))] = {'cats': {'pullFly': stat(g[g.pull & g.fly]), 'pullMid': stat(g[g.pull & (g.launch_angle >= 10) & (g.launch_angle < 20)]), 'cenAir': stat(g[~g.pull & g.air]), 'pullGb': stat(pg), 'all': stat(g)},
                                 'trend': trend, 'hexes': hexes, 'zones': zones, 'fit': fit, 'home': g.bat_team.mode().iloc[0] if g.bat_team.notna().any() else None}
    league.sort(key=lambda r: -r['bbe'])
    json.dump({'season': SEASON, 'league': lg, 'm': M_PRIOR, 'parks': parks, 'hitters': league}, open('src/app/dev/pull-air-mockup/league.json', 'w'), separators=(',', ':'))
    os.makedirs('public/dev', exist_ok=True)
    json.dump(detail, open('public/dev/pull-air-detail.json', 'w'), separators=(',', ':'))
    print('hitters %d; parks %d; sample:' % (len(league), len(parks)))
    for r in league[:5]: print('  ', r)
    print('  park NYY line', parks.get('NYY'))


if __name__ == '__main__':
    main()
