"""
pipeline/export.py: Phase 3 of Situational Craft. Turns the cached Statcast plate appearances into the three Supabase tables behind /mlb/lab/situational-craft and the browser lookup grid.

OWNERSHIP (single writer): this script is the only writer of situational_craft_team, situational_craft_player and situational_craft_meta (migration 20261119120000_situational_craft.sql), and of src/lib/situational-craft/xsit_sim_grid.json (the simulator's lookup table, loaded by the page as a code-split chunk).

WHAT IS PUBLISHED, AND WHY (see pipeline/MODEL_BENCHMARK.md): the benchmark found that a single blended "xSit+" score does not predict next season's runners-on value better than plain xwOBA, so no composite score is written.
What is written are the pieces that held up:
  speed_bias_runs   runs the actual runners on base added to (or took from) a hitter's runners-on plate appearances, against the average runner in the same base-out state that season (so the league sums to zero).
                    Model-based: the same batted ball with the real runner speeds vs the league-average-state speeds, arms, alignments and park held at league average. The observed run value (raw_re24_rob) is never changed.
  xre24_neutral     what his runners-on plate appearances were worth with league-average runners, arms, alignments and park.
  conversions       by situation (A runner on 3rd, B on 2nd, C on 1st only; fewer than 2 outs): n situations, done = how many moved the runner (A scored, B reached 3rd or scored, C reached scoring position or better),
                    credit = how many of the conversions the runners' speed added (classifier, centred on the same-state average; the league sums to zero).
  delta_sl_2k       feet shorter (negative) his bat-tracked swing is with two strikes, same pitch type and location (2023+), shrunk toward the league mean by n / (n + M); M from this season's odd/even split-half.
  p_run_ge1         the share of his runners-on plate appearances after which a run scored before the inning ended, and the model's league-average-runner figure beside it.
Each season is scored by a model that did NOT train on that season (leave-one-season-out), so no number is the model remembering its own training data.

  bash pipeline/run.sh pipeline/export.py --seasons 2021-2026              # dry run: builds everything, writes pipeline/out/*.json and the grid, prints a sample
  bash pipeline/run.sh pipeline/export.py --seasons 2026 --write           # also upserts to Supabase after a 10 s abort window
"""
from __future__ import annotations
import argparse, gzip, json, os, sys, time, warnings
import numpy as np
import pandas as pd
import requests

sys.path.insert(0, os.path.dirname(__file__))
import features as F
import models as M

warnings.filterwarnings('ignore')
HERE = os.path.dirname(__file__)
ROOT = os.path.dirname(HERE)
CACHE = os.path.join(HERE, 'cache')
OUT = os.path.join(HERE, 'out')
ALL_SEASONS = list(range(2021, 2027))
MODEL_VERSION = 'xgb-reg-mono-v1'
MIN_SWINGS_2K = 25          # two-strike swings below which a hitter's shortening is left empty
GRID_STATES = ['100_0', '010_0', '001_1', '011_1']
GRID_EV = list(range(70, 111, 5)); GRID_LA = list(range(-10, 36, 5)); GRID_SPRAY = list(range(-35, 36, 10))
GRID_SPEEDS = [23.0 + 0.5 * i for i in range(16)]     # 23.0 .. 30.5


def load(last: int, rebuild: bool = False):
    """every season from 2021 to `last`. rebuild=True deletes the cached plate-appearance tables first, so new Statcast days are picked up (the nightly job does this)."""
    seasons = list(range(2021, last + 1))
    if rebuild:
        for f in ('pa_%d_%d.parquet', 're24_%d_%d.json', 'swings_%d_%d.parquet'):
            q = os.path.join(CACHE, f % (min(seasons), max(seasons)))
            if os.path.exists(q): os.remove(q)
    pa, re24, p1 = F.build_all(seasons)
    sw = pd.read_parquet(os.path.join(CACHE, 'swings_%d_%d.parquet' % (min(seasons), max(seasons))))
    M.set_parks(pa.home_team.unique())
    return pa, re24, p1, sw


def clean(o):
    """JSON has no Infinity/NaN: a stabilisation constant that is infinite (the halves did not agree) becomes null"""
    if isinstance(o, dict): return {k: clean(v) for k, v in o.items()}
    if isinstance(o, (list, tuple)): return [clean(v) for v in o]
    if isinstance(o, float) and not np.isfinite(o): return None
    return o


def rmse(a, b) -> float:
    return float(np.sqrt(np.mean((np.asarray(a) - np.asarray(b)) ** 2)))


def park_average(model: M.ModelA, rows: pd.DataFrame, re: dict, p1: dict, keep_speed: bool) -> tuple[np.ndarray, np.ndarray | None]:
    """the model's value for each row averaged over every ballpark, arms 85 mph and Standard alignments; keep_speed=False also sets every runner to 27.0 ft/s"""
    x = M.design(rows)
    a, b = [], []
    for k in range(len(M.PARKS)):
        v, p = model._raw(M.neutralise(x, k, keep_speed=keep_speed), rows.pre_state, re, p1)
        a.append(v); b.append(p)
    return np.mean(a, axis=0), (np.mean(b, axis=0) if b[0] is not None else None)


# ------------------------------------------------------------------ conversions
KIND_LABEL = {'A': 'Runner on 3rd, fewer than 2 outs: scored', 'B': 'Runner on 2nd (3rd empty), fewer than 2 outs: reached 3rd or scored', 'C': 'Runner on 1st only, fewer than 2 outs: reached scoring position or better'}


def kind_of(pre: str) -> str | None:
    """which conversion situation a base-out state is (None when two outs, the inning ended, or the bases are empty). A takes priority over B over C."""
    if pre == 'END_3': return None
    r1, r2, r3, o = M.split_state(pre)
    if o >= 2: return None
    return 'A' if r3 else 'B' if r2 else 'C' if r1 else None


def is_conv(kind: str, post: str, runs: int) -> bool:
    """was the runner converted: a run scored, or (B) a runner stands on 3rd, or (C) a runner stands on 2nd or 3rd after the play"""
    if runs >= 1: return True
    if kind == 'A' or post == 'END_3': return False
    _, a2, a3, _ = M.split_state(post)
    return bool(a3) if kind == 'B' else bool(a2 or a3)


def conv_prob(model: M.ModelA, rows: pd.DataFrame, keep_speed: bool) -> np.ndarray:
    """the classifier's chance each play converts its runner, averaged over every ballpark (arms and alignments at league average; keep_speed=False also sets every runner to 27.0 ft/s)"""
    x = M.design(rows); pre = rows.pre_state.values
    ind = {st: np.array([1.0 if is_conv(kind_of(st), c, M.runs_between(st, c)) else 0.0 for c in model.classes]) for st in set(pre)}
    I = np.vstack([ind[st] for st in pre])
    out = [(model.model.predict_proba(M.neutralise(x, k, keep_speed=keep_speed)[model.feats]) * I).sum(axis=1) for k in range(len(M.PARKS))]
    return np.mean(out, axis=0)


# ------------------------------------------------------------------ scoring one season
def score_season(pa: pd.DataFrame, re24: dict, p1: dict, season: int) -> tuple[pd.DataFrame, dict]:
    """runners-on plate appearances of `season`, each with xre24_neutral and xre24_speed (real runner speeds, everything else neutral). The model never saw `season`."""
    train = M.bip_rob(pa[pa.game_year != season])
    model = M.ModelA('reg', constrained=True).fit(train)
    s = pa[pa.game_year == season]
    r = M.score_neutral(s, model, re24, p1)
    bi = r.index[r.is_bip & r.post_state.notna() & r.pa_re24.notna()]
    r['xre24_speed'] = r.xre24_neutral
    xs, _ = park_average(model, r.loc[bi], re24[season], p1[season], keep_speed=True)
    r.loc[bi, 'xre24_speed'] = xs
    r['speed_bias'] = r.xre24_speed - r.xre24_neutral
    # runners on base are faster than the 27.0 ft/s league-average sprinter (about 27.4), so against 27.0 every club would gain. The ledger is therefore centred: each play is compared with the average of the same base-out state this season, so the league adds to zero.
    r['speed_bias'] = r.speed_bias - r.groupby('pre_state').speed_bias.transform('mean')
    # conversions: of the plays that started with a runner who could be moved up, how many moved him, and how many of those the runners' speed added (classifier, real speeds vs league-average speed, centred like the run credit)
    r['kind'] = r.pre_state.map(kind_of)
    ok = r.kind.notna() & r.post_state.notna()
    r['conv_done'] = np.nan
    r.loc[ok, 'conv_done'] = [float(is_conv(k, po, int(ru) if pd.notna(ru) else 0)) for k, po, ru in zip(r.loc[ok, 'kind'], r.loc[ok, 'post_state'], r.loc[ok, 'runs_on_play'])]
    r['conv_credit'] = 0.0
    cls = M.ModelA('cls', constrained=True).fit(train)
    cb = r.index[ok & r.is_bip]
    r.loc[cb, 'conv_credit'] = conv_prob(cls, r.loc[cb], True) - conv_prob(cls, r.loc[cb], False)
    r.loc[ok, 'conv_credit'] = r.loc[ok, 'conv_credit'] - r[ok].groupby('pre_state').conv_credit.transform('mean')
    # out-of-season accuracy of the model against a plain base-out lookup, on the same balls in play
    va = M.bip_rob(s)
    pred, _ = model.predict(va, re24[season], p1[season])
    naive = train.groupby('pre_state').pa_re24.mean()
    acc = {'rmse': rmse(pred, va.pa_re24), 'rmse_naive': rmse(va.pre_state.map(naive).fillna(0.0), va.pa_re24), 'n_bip_rob': int(len(va))}
    return r, acc


def runner_speed(r: pd.DataFrame) -> pd.Series:
    """mean sprint speed of the runners on base ahead of the hitter, per plate appearance"""
    return r[['on_1b_speed', 'on_2b_speed', 'on_3b_speed']].mean(axis=1, skipna=True)


# ------------------------------------------------------------------ swing shortening and its stabilisation
def swing_half_m(sw: pd.DataFrame) -> dict:
    a = pd.Series(M.fit_swing(sw[sw.at_bat_number % 2 == 1], 50, 6)); b = pd.Series(M.fit_swing(sw[sw.at_bat_number % 2 == 0], 50, 6))
    n1 = sw[(sw.at_bat_number % 2 == 1) & sw.two_strike].groupby('batter').size(); n2 = sw[(sw.at_bat_number % 2 == 0) & sw.two_strike].groupby('batter').size()
    keep = [k for k in a.index.intersection(b.index) if n1.get(int(k), 0) >= 25 and n2.get(int(k), 0) >= 25]
    if len(keep) <= 10: return {'r_half': None, 'M': None, 'n_half': 0, 'n_batters': len(keep)}
    n_half = float(np.mean([n1.get(int(k), 0) + n2.get(int(k), 0) for k in keep]) / 2)
    r, m = M.split_half_m(a[keep], b[keep], n_half)
    return {'r_half': r, 'M': (m if np.isfinite(m) else None), 'n_half': n_half, 'n_batters': len(keep)}


def swing_tables(sw: pd.DataFrame, season: int) -> tuple[pd.DataFrame, pd.DataFrame, dict]:
    """(player table indexed by batter, team table indexed by team, stabilisation) for one season; empty tables when the season has no bat tracking"""
    s = sw[sw.game_year == season]
    if s.empty: return pd.DataFrame(), pd.DataFrame(), {}
    half = swing_half_m(s)
    cb = pd.Series(M.fit_swing(s, 50, 6)); cb.index = cb.index.astype(int)
    n = s[s.two_strike].groupby('batter').size()
    p = pd.DataFrame({'delta_sl_2k_raw': cb, 'two_k_swings': n}).dropna(subset=['two_k_swings'])
    p = p[p.two_k_swings >= MIN_SWINGS_2K].copy()
    mean = float(np.average(p.delta_sl_2k_raw, weights=p.two_k_swings)) if len(p) else 0.0
    m = half['M']
    p['delta_sl_2k'] = M.shrink(p.delta_sl_2k_raw, p.two_k_swings, mean, m) if m else np.nan
    ct = pd.Series(M.fit_swing(s, 50, 6, level='team'))
    t = pd.DataFrame({'delta_sl_2k': ct, 'two_k_swings': s[s.two_strike].groupby('bat_team').size()}).dropna()
    half['league_mean'] = mean
    return p, t, half


# ------------------------------------------------------------------ names
def names_for(ids: list[int]) -> dict[int, str]:
    path = os.path.join(CACHE, 'names.json')
    have = {int(k): v for k, v in json.load(open(path)).items()} if os.path.exists(path) else {}
    need = [i for i in ids if i not in have]
    for i in range(0, len(need), 150):
        chunk = need[i:i + 150]
        try:
            j = requests.get('https://statsapi.mlb.com/api/v1/people', params={'personIds': ','.join(map(str, chunk))}, timeout=30).json()
            for p in j.get('people', []): have[int(p['id'])] = p['fullName']
        except Exception as e:
            print('[names_for] MLB Stats API error:', e)
    json.dump(have, open(path, 'w'))
    return have


# ------------------------------------------------------------------ the tables
def build_tables(pa, re24, p1, sw, seasons: list[int]):
    team_rows, player_rows, meta_rows = [], [], []
    for season in seasons:
        t0 = time.time()
        r, acc = score_season(pa, re24, p1, season)
        r['runner_speed'] = runner_speed(r)
        # observed runs above the average of the same base-out state that season (the league sums to about zero), so "observed" and "speed credit" are on the same footing
        r['obs_c'] = r.pa_re24 - r.groupby('pre_state').pa_re24.transform('mean')
        r['run_after'] = (r.runs_to_end > 0).astype(float)   # a run scored between this plate appearance and the end of the inning
        sp, st, half = swing_tables(sw, season)
        mk = lambda g: g.agg(pa_rob=('pa_re24', 'size'), raw_re24_rob=('obs_c', 'sum'), xre24_neutral=('xre24_neutral', 'sum'), speed_bias_runs=('speed_bias', 'sum'), avg_runner_speed=('runner_speed', 'mean'),
                             p_run_obs=('run_after', 'mean'))
        gt = mk(r.groupby('bat_team'))
        gp = mk(r.groupby('batter'))
        gp['team'] = r.groupby('batter').bat_team.agg(lambda s: s.mode().iloc[0])
        gp['woba'] = r.groupby('batter').woba_value.mean(); gp['xwoba'] = r.groupby('batter').xwoba_pa.mean()
        cv = r[r.conv_done.notna()]
        conv_of = lambda g: {k: {'n': int(len(x)), 'done': int(x.conv_done.sum()), 'credit': round(float(x.conv_credit.sum()), 2)} for k, x in g.groupby('kind')}
        conv_team = {k: conv_of(g) for k, g in cv.groupby('bat_team')}; conv_pl = {int(k): conv_of(g) for k, g in cv.groupby('batter')}
        gp['k_pct'] = r.groupby('batter').events.agg(lambda s: float((s == 'strikeout').mean()))
        for team, row in gt.iterrows():
            sl = st.loc[team] if len(st) and team in st.index else None
            team_rows.append({'season': season, 'team_abbr': team, 'pa_rob': int(row.pa_rob), 'raw_re24_rob': round(float(row.raw_re24_rob), 2), 'xre24_neutral': round(float(row.xre24_neutral), 2),
                              'speed_bias_runs': round(float(row.speed_bias_runs), 2), 'avg_runner_speed': round(float(row.avg_runner_speed), 3), 'p_run_obs': round(float(row.p_run_obs), 4),
                              'delta_sl_2k': None if sl is None else round(float(sl.delta_sl_2k), 4), 'two_k_swings': None if sl is None else int(sl.two_k_swings), 'conversions': conv_team.get(team) or None})
        ids = [int(i) for i in gp.index]
        nm = names_for(ids)
        for b, row in gp.iterrows():
            b = int(b)
            has = len(sp) and b in sp.index
            player_rows.append({'season': season, 'mlbam_id': b, 'player_name': nm.get(b), 'team': row.team, 'pa_rob': int(row.pa_rob), 'raw_re24_rob': round(float(row.raw_re24_rob), 2),
                                'xre24_neutral': round(float(row.xre24_neutral), 2), 'speed_bias_runs': round(float(row.speed_bias_runs), 2), 'avg_runner_speed': None if pd.isna(row.avg_runner_speed) else round(float(row.avg_runner_speed), 3),
                                'p_run_obs': round(float(row.p_run_obs), 4), 'woba': None if pd.isna(row.woba) else round(float(row.woba), 4), 'xwoba': None if pd.isna(row.xwoba) else round(float(row.xwoba), 4),
                                'k_pct': round(float(row.k_pct), 4), 'delta_sl_2k': (round(float(sp.at[b, 'delta_sl_2k']), 4) if has and pd.notna(sp.at[b, 'delta_sl_2k']) else None),
                                'delta_sl_2k_raw': round(float(sp.at[b, 'delta_sl_2k_raw']), 4) if has else None, 'two_k_swings': int(sp.at[b, 'two_k_swings']) if has else None, 'conversions': conv_pl.get(b) or None})
        meta_rows.append({'season': season, 'model_version': MODEL_VERSION, 'rmse': round(acc['rmse'], 4), 'rmse_naive': round(acc['rmse_naive'], 4), 'n_bip_rob': acc['n_bip_rob'],
                          'swing_stability': half or None, 'league_runner_speed': round(float(r.runner_speed.mean()), 3), 'league_speed_bias_per_100': round(float(r.speed_bias.mean() * 100), 3),
                          'league_p_run_obs': round(float(r.run_after.mean()), 4)})
        print('season %d scored in %.0fs: %d ROB PAs, RMSE %.4f vs naive %.4f' % (season, time.time() - t0, len(r), acc['rmse'], acc['rmse_naive']), flush=True)
    return team_rows, player_rows, meta_rows


# ------------------------------------------------------------------ the browser lookup grid
def hit_distance_lookup(pa: pd.DataFrame) -> pd.DataFrame:
    """Statcast's projected distance is a model input and is not a free slider, so the grid fills it with the median distance of real balls with the same exit velocity and launch angle (5-unit bins)"""
    b = pa[pa.is_bip & pa.hit_distance_sc.notna() & pa.launch_speed.notna() & pa.launch_angle.notna()]
    key = (b.launch_speed.sub(70).div(5).round().clip(0, 8) * 5 + 70, b.launch_angle.sub(-10).div(5).round().clip(0, 9) * 5 - 10)
    return b.groupby([key[0], key[1]]).hit_distance_sc.median().unstack()


def grid_rows(pa: pd.DataFrame, pre: str, speed: float, evs, las, sprays, dist: pd.DataFrame, bunt: bool = False) -> pd.DataFrame:
    r1, r2, r3, o = M.split_state(pre)
    ev, la, sp = np.meshgrid(evs, las, sprays, indexing='ij')
    ev, la, sp = ev.ravel(), la.ravel(), sp.ravel()
    d = np.array([dist.at[e, l] if (e in dist.index and l in dist.columns and pd.notna(dist.at[e, l])) else 0.0 for e, l in zip(ev, la)])
    n = len(ev)
    base = {'pre_state': pre, 'outs_when_up': o, 'on_1b': 1.0 if r1 else np.nan, 'on_2b': 1.0 if r2 else np.nan, 'on_3b': 1.0 if r3 else np.nan, 'stand': 'R', 'is_bunt': bunt,
            'on_1b_speed': speed if r1 else np.nan, 'on_2b_speed': speed if r2 else np.nan, 'on_3b_speed': speed if r3 else np.nan, 'lf_arm': 85.0, 'cf_arm': 85.0, 'rf_arm': 85.0,
            'if_fielding_alignment': 'Standard', 'of_fielding_alignment': 'Standard', 'home_team': M.PARKS[0]}
    df = pd.DataFrame({k: [v] * n for k, v in base.items()})
    df['launch_speed'] = ev; df['launch_angle'] = la; df['raw_spray'] = sp; df['hit_distance_sc'] = d
    return df


def build_grid(pa, re24, p1) -> dict:
    t0 = time.time()
    train = M.bip_rob(pa)
    reg = M.ModelA('reg', constrained=True).fit(train)
    cls = M.ModelA('cls', constrained=True).fit(train)
    print('grid models fitted in %.0fs' % (time.time() - t0), flush=True)
    yr = int(pa.game_year.max()); re, pz = re24[yr], p1[yr]
    dist = hit_distance_lookup(pa)
    neutral, p_neutral = [], []
    raw, p_raw = [], []
    for st in GRID_STATES:
        rows = grid_rows(pa, st, M.LEAGUE_SPEED if hasattr(M, 'LEAGUE_SPEED') else F.LEAGUE_SPEED, GRID_EV, GRID_LA, GRID_SPRAY, dist)
        v, _ = park_average(reg, rows, re, pz, keep_speed=False); _, pn = park_average(cls, rows, re, pz, keep_speed=False)
        neutral.append(v); p_neutral.append(pn)
        rs, ps = [], []
        for sp in GRID_SPEEDS:
            rows = grid_rows(pa, st, sp, GRID_EV, GRID_LA, GRID_SPRAY, dist)
            v, _ = park_average(reg, rows, re, pz, keep_speed=True); _, pq = park_average(cls, rows, re, pz, keep_speed=True)
            rs.append(v); ps.append(pq)
        raw.append(rs); p_raw.append(ps)
        print('  state %s done' % st, flush=True)
    # specials that are not a point on the exit-velocity grid: a strikeout (exact, runners do not matter) and a sacrifice bunt (a typical bunt: 35 mph, -22 degrees, straight ahead)
    special = {'strikeout': {}, 'bunt': {}}
    for st in GRID_STATES:
        post, runs = M.analytic_post(st, 'strikeout')
        special['strikeout'][st] = {'value': round(re[post] + runs - re[st], 4), 'p': round(pz[post], 4)}
        rows = [grid_rows(pa, st, sp, [35], [-22], [0], dist, bunt=True) for sp in GRID_SPEEDS]
        rows = pd.concat(rows, ignore_index=True)
        v, _ = park_average(reg, rows, re, pz, keep_speed=True); _, p = park_average(cls, rows, re, pz, keep_speed=True)
        nrow = grid_rows(pa, st, F.LEAGUE_SPEED, [35], [-22], [0], dist, bunt=True)
        nv, _ = park_average(reg, nrow, re, pz, keep_speed=False); _, npv = park_average(cls, nrow, re, pz, keep_speed=False)
        special['bunt'][st] = {'neutral': round(float(nv[0]), 4), 'raw': [round(float(z), 4) for z in v], 'p_neutral': round(float(npv[0]), 4), 'p_raw': [round(float(z), 4) for z in p]}
    q = lambda a: np.round(np.asarray(a) * 1000).astype(int).ravel().tolist()
    qp = lambda a: np.round(np.asarray(a) * 1000).astype(int).ravel().tolist()
    grid = {'version': MODEL_VERSION, 'season_matrices': yr, 'generated': pd.Timestamp.now('UTC').strftime('%Y-%m-%d'), 'hand': 'R',
            'note': 'values are thousandths of a run (value) or of a probability (p); index order is [state][ev][la][spray] for neutral and [state][speed][ev][la][spray] for raw',
            'states': GRID_STATES, 'ev': GRID_EV, 'la': GRID_LA, 'spray': GRID_SPRAY, 'speeds': GRID_SPEEDS,
            'neutral': q(neutral), 'raw': q(raw), 'pNeutral': qp(p_neutral), 'pRaw': qp(p_raw), 'special': special}
    return grid


# ------------------------------------------------------------------ writing
def db():
    try:
        from dotenv import load_dotenv
        load_dotenv(os.path.join(ROOT, '.env.local')); load_dotenv('.env.local')
    except ImportError:
        pass
    url = (os.environ.get('SUPABASE_URL') or os.environ.get('NEXT_PUBLIC_SUPABASE_URL') or '').strip().rstrip('/')
    key = (os.environ.get('SUPABASE_SERVICE_KEY') or os.environ.get('SUPABASE_SERVICE_ROLE_KEY') or '').strip()
    if not url or not key: sys.exit('ERROR: set SUPABASE_URL/SUPABASE_SERVICE_KEY (GitHub Actions) or NEXT_PUBLIC_SUPABASE_URL/SUPABASE_SERVICE_ROLE_KEY (.env.local).')
    return url, key


def upsert(table: str, rows: list[dict], conflict: str) -> None:
    url, key = db()
    h = {'apikey': key, 'Authorization': 'Bearer ' + key, 'Prefer': 'resolution=merge-duplicates,return=minimal', 'Content-Type': 'application/json'}
    for i in range(0, len(rows), 100):
        res = requests.post('%s/rest/v1/%s?on_conflict=%s' % (url, table, conflict), headers=h, data=json.dumps(rows[i:i + 100], allow_nan=False), timeout=60)
        if res.status_code >= 300: sys.exit('[upsert] %s failed (%d): %s' % (table, res.status_code, res.text[:300]))
    print('wrote %d rows to %s' % (len(rows), table))


def freeze_benchmark() -> dict:
    """the Phase 2 numbers the page shows next to the methodology: read from the experiment caches when they exist, else from the committed pipeline/benchmark.json"""
    path = os.path.join(HERE, 'benchmark.json')
    e = lambda n: json.load(open(os.path.join(CACHE, n))) if os.path.exists(os.path.join(CACHE, n)) else None
    e1, e2, e4, e5 = e('exp1.json'), e('exp2.json'), e('exp4.json'), e('exp5.json')
    if e1 and e2 and e4 and e5:
        b = {'rmse_by_season': {t: {'naive': r['naive_rmse'], 'unconstrained': r['unconstrained']['rmse'], 'constrained': r['constrained']['rmse']} for t, r in e1['folds'].items()},
             'brier': {t: {'baseline': r['brier_baseline_p'] if 'brier_baseline_p' in r else None} for t, r in e2['folds'].items()},
             'oppo_shift_yoy_r': e4['best']['mean_r_yoy'], 'predict_next_season': {k: {'r2': v['oos_r2_weighted'], 'rmse': v['oos_rmse'], 'r': v['oos_r']} for k, v in e5['pairs'].items()},
             'stability': e5['halves']}
        json.dump(clean(b), open(path, 'w'), indent=1)
    return clean(json.load(open(path))) if os.path.exists(path) else {}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--seasons', default='2021-2026', help='e.g. 2026 or 2021-2026')
    ap.add_argument('--write', action='store_true'); ap.add_argument('--wait', type=int, default=10)
    ap.add_argument('--rebuild', action='store_true', help='rebuild the cached plate-appearance tables from the Statcast cache'); ap.add_argument('--no-grid', action='store_true'); ap.add_argument('--grid-only', action='store_true')
    a = ap.parse_args()
    lo, _, hi = a.seasons.partition('-'); seasons = list(range(int(lo), int(hi or lo) + 1))
    os.makedirs(OUT, exist_ok=True)
    pa, re24, p1, sw = load(max(seasons), a.rebuild)
    bench = freeze_benchmark()
    if not a.grid_only:
        teams, players, meta = build_tables(pa, re24, p1, sw, seasons)
        for m in meta: m['benchmark'] = bench
        json.dump(clean({'teams': teams, 'players': players, 'meta': meta}), open(os.path.join(OUT, 'tables.json'), 'w'))
        print('\nsample (5 rows each):')
        for name, rows in (('team', teams), ('player', players), ('meta', meta)):
            print(name); [print('  ', json.dumps({k: v for k, v in r.items() if k != 'benchmark'})[:260]) for r in rows[:5]]
    if not a.no_grid:
        g = build_grid(pa, re24, p1)
        path = os.path.join(ROOT, 'src', 'lib', 'situational-craft', 'xsit_sim_grid.json'); os.makedirs(os.path.dirname(path), exist_ok=True)
        s = json.dumps(g, separators=(',', ':')); open(path, 'w').write(s)
        print('grid: %d KB raw, %d KB gzipped' % (len(s) // 1024, len(gzip.compress(s.encode())) // 1024))
    if a.write and not a.grid_only:
        print('\nWriting %d team, %d player and %d meta rows in %d s. Ctrl-C to abort.' % (len(teams), len(players), len(meta), a.wait)); time.sleep(a.wait)
        upsert('situational_craft_team', clean(teams), 'season,team_abbr'); upsert('situational_craft_player', clean(players), 'season,mlbam_id'); upsert('situational_craft_meta', clean(meta), 'season')


if __name__ == '__main__':
    main()
