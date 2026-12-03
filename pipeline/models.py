"""
pipeline/models.py: Phase 1.3 of Situational Craft (xSit+). The five model components, written so experiments.py can swap variants.

  Model A  ModelA          what a ball in play is worth with runners on, and what it WOULD be worth with league-average runners and outfield arms, a standard defensive alignment and the average ballpark (xRE24_neutral).
  Model B  fit_spray       the opposite-field shift a batter makes in advancing states on the same pitch type and location (delta_spray_sit, degrees), by batter or by team.
  Model C  fit_swing       how much shorter a batter's swing is with two strikes on the same pitch type and location (delta_sl_2k, feet), bat-tracking seasons 2024+.
  SVA      sva_table       xRE24_neutral per ROB plate appearance minus what his contact quality (xwOBA) and the base-out states he faced predict.
  EB       shrink          Tango-style shrinkage; M comes from the odd/even split-half correlation of each measure.

Every function here takes plain DataFrames and returns plain DataFrames/dicts. Nothing is written to a database.
"""
from __future__ import annotations
import numpy as np
import pandas as pd
import xgboost as xgb
from scipy import sparse
from sklearn.compose import ColumnTransformer
from sklearn.linear_model import Ridge
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, SplineTransformer

from features import ADV_STATES, LEAGUE_ARM, LEAGUE_SPEED, WALKS

# ------------------------------------------------------------------ states
STATES = [f'{a}{b}{c}_{o}' for o in range(3) for a in (0, 1) for b in (0, 1) for c in (0, 1)]
STATE_CODE = {s: i for i, s in enumerate(STATES)}
ALIGN_CODE = {'Standard': 0, 'Infield shift': 1, 'Strategic': 2, '4th outfielder': 3, 'Extreme outfield shift': 4}
BATTER_FEATS = ['outs', 'r1', 'r2', 'r3', 'state_code', 'stand_R', 'launch_speed', 'launch_angle', 'raw_spray', 'hit_distance_sc', 'is_bunt']
SPEED_FEATS = ['on_1b_speed', 'on_2b_speed', 'on_3b_speed']
ARM_FEATS = ['lf_arm', 'cf_arm', 'rf_arm']
DEF_FEATS = ARM_FEATS + ['if_align', 'of_align']
ALL_FEATS = BATTER_FEATS + SPEED_FEATS + DEF_FEATS + ['park']
PARKS: list[str] = []   # filled by set_parks(); one code per home team so the model can be averaged across ballparks


def set_parks(teams) -> None:
    PARKS[:] = sorted(set(map(str, teams)))


def split_state(s: str) -> tuple[int, int, int, int]:
    if s == 'END_3': return 0, 0, 0, 3
    return int(s[0]), int(s[1]), int(s[2]), int(s[4])


def design(df: pd.DataFrame) -> pd.DataFrame:
    """the model's feature table from plate-appearance rows (columns as built by features.py)"""
    st = df.pre_state
    x = pd.DataFrame(index=df.index)
    x['outs'] = df.outs_when_up.astype(float)
    x['r1'] = df.on_1b.notna().astype(float); x['r2'] = df.on_2b.notna().astype(float); x['r3'] = df.on_3b.notna().astype(float)
    x['state_code'] = st.map(STATE_CODE).astype(float)
    x['stand_R'] = (df.stand == 'R').astype(float)
    for c in ['launch_speed', 'launch_angle', 'raw_spray', 'hit_distance_sc']: x[c] = df[c].astype(float)
    x['is_bunt'] = df.is_bunt.astype(float)
    for c in SPEED_FEATS: x[c] = df[c].astype(float)
    for c in ['lf_arm', 'cf_arm', 'rf_arm']: x[c] = df[c].astype(float)
    x['if_align'] = df.if_fielding_alignment.map(ALIGN_CODE).astype(float)
    x['of_align'] = df.of_fielding_alignment.map(ALIGN_CODE).astype(float)
    x['park'] = df.home_team.map({t: i for i, t in enumerate(PARKS)}).astype(float)
    return x


def neutralise(x: pd.DataFrame, park: int | None = None, keep_speed: bool = False) -> pd.DataFrame:
    """the counterfactual: every occupied base gets a 27.0 ft/s runner (empty bases stay NaN), every outfield arm is 85.0 mph, both alignments are Standard; park is set by the caller"""
    n = x.copy()
    if not keep_speed:
        for c in SPEED_FEATS: n[c] = np.where(n[c].notna(), LEAGUE_SPEED, np.nan)
    for c in ARM_FEATS: n[c] = LEAGUE_ARM
    n['if_align'] = 0.0; n['of_align'] = 0.0
    if park is not None: n['park'] = float(park)
    return n


def runs_between(pre: str, post: str) -> int:
    """runs the play scored, from conservation: runners before + batter = runners after + runs + outs on the play"""
    if post == 'END_3': return 0   # the runners left on base when the inning ends are not recorded, so the count cannot be worked out; a run scoring on a third-out play is rare, so it is taken as none
    r1, r2, r3, o = split_state(pre); a1, a2, a3, p = split_state(post)
    return max(0, (r1 + r2 + r3) + 1 - (a1 + a2 + a3) - (p - o))


def analytic_post(pre: str, event: str) -> tuple[str, int] | None:
    """deterministic plays: a walk/hit by pitch/catcher interference forces runners along; a strikeout is one out. Returns (post_state, runs) or None when the event is not deterministic."""
    r1, r2, r3, o = split_state(pre)
    if event in WALKS:
        runs = 0
        if r1:
            if r2:
                if r3: runs = 1
                else: r3 = 1
            r2 = 1
        r1 = 1
        return f'{r1}{r2}{r3}_{o}', runs
    if event == 'strikeout':
        return ('END_3', 0) if o == 2 else (f'{r1}{r2}{r3}_{o + 1}', 0)
    return None


# ------------------------------------------------------------------ Model A
class ModelA:
    """kind='reg': one XGBoost regressor of pa_re24.  kind='cls': an XGBoost classifier of the post-play state (the runs follow from the states), giving xRE24 AND P(runs >= 1)."""
    def __init__(self, kind: str = 'reg', constrained: bool = True, feats: list[str] | None = None, n_estimators: int = 300, depth: int = 6, seed: int = 7):
        self.kind, self.constrained, self.feats = kind, constrained, feats or ALL_FEATS
        self.n_estimators, self.depth, self.seed = n_estimators, depth, seed
        self.model = None; self.classes: list[str] = []

    def _mono(self) -> tuple[int, ...] | None:
        if not self.constrained: return None
        return tuple(1 if f in SPEED_FEATS else -1 if f in ARM_FEATS or f in ('lf_oaa', 'cf_oaa', 'rf_oaa') else 0 for f in self.feats)

    def fit(self, df: pd.DataFrame) -> 'ModelA':
        x = design(df)[self.feats]
        if self.kind == 'reg':
            self.model = xgb.XGBRegressor(n_estimators=self.n_estimators, max_depth=self.depth, learning_rate=0.05, subsample=0.8, colsample_bytree=0.8, min_child_weight=20, tree_method='hist',
                                          monotone_constraints=self._mono(), random_state=self.seed, n_jobs=-1)
            self.model.fit(x, df.pa_re24.values)
        else:
            self.classes = sorted(df.post_state.unique())
            y = df.post_state.map({c: i for i, c in enumerate(self.classes)}).values
            self.model = xgb.XGBClassifier(objective='multi:softprob', n_estimators=self.n_estimators, max_depth=self.depth, learning_rate=0.08, subsample=0.8, colsample_bytree=0.8, min_child_weight=10,
                                           tree_method='hist', monotone_constraints=self._mono(), random_state=self.seed, n_jobs=-1)
            self.model.fit(x, y)
        return self

    def _raw(self, x: pd.DataFrame, pre: pd.Series, re24: dict, p1: dict) -> tuple[np.ndarray, np.ndarray | None]:
        xx = x[self.feats]
        if self.kind == 'reg': return self.model.predict(xx), None
        proba = self.model.predict_proba(xx)
        re = np.array([re24.get(c, 0.0) for c in self.classes]); pz = np.array([p1.get(c, 0.0) for c in self.classes])
        pre_idx = pre.values
        runs = np.zeros((len(x), len(self.classes)))
        cache: dict[tuple[str, str], int] = {}
        for j, c in enumerate(self.classes):
            for s in set(pre_idx):
                cache[(s, c)] = runs_between(s, c)
        for j, c in enumerate(self.classes): runs[:, j] = [cache[(s, c)] for s in pre_idx]
        pre_re = np.array([re24[s] for s in pre_idx])
        xre = (proba * (re[None, :] + runs)).sum(axis=1) - pre_re
        p_run = (proba * np.where(runs > 0, 1.0, pz[None, :])).sum(axis=1)
        return xre, p_run

    def predict(self, df: pd.DataFrame, re24: dict, p1: dict, neutral: bool = False) -> tuple[np.ndarray, np.ndarray | None]:
        """(expected run change, P(runs >= 1) or None). neutral=True averages over every ballpark with speeds, arms and alignments locked to the league baseline."""
        x = design(df)
        if not neutral: return self._raw(x, df.pre_state, re24, p1)
        outs, ps = [], []
        for k in range(len(PARKS)):
            a, b = self._raw(neutralise(x, k), df.pre_state, re24, p1); outs.append(a); ps.append(b)
        return np.mean(outs, axis=0), (np.mean(ps, axis=0) if ps[0] is not None else None)


def bip_rob(df: pd.DataFrame) -> pd.DataFrame:
    return df[df.is_bip & df.is_rob & df.post_state.notna() & df.pa_re24.notna()]


def score_neutral(pa: pd.DataFrame, model: ModelA, re24: dict[int, dict], p1: dict[int, dict]) -> pd.DataFrame:
    """xre24_neutral for every runners-on PA: Model A for balls in play, the exact analytic value for walks, hit-by-pitch and strikeouts. Adds: xre24_neutral, xre24_env (the model with the real speeds/arms), p_run_neutral."""
    r = pa[pa.is_rob].copy()
    r['xre24_neutral'] = np.nan; r['xre24_env'] = np.nan; r['p_run_neutral'] = np.nan
    for y, d in r.groupby('game_year'):
        y = int(y); rt, pt = re24[y], p1[y]
        bi = d.index[d.is_bip]
        if len(bi):
            xn, pn = model.predict(r.loc[bi], rt, pt, neutral=True); xe, _ = model.predict(r.loc[bi], rt, pt, neutral=False)
            r.loc[bi, 'xre24_neutral'] = xn; r.loc[bi, 'xre24_env'] = xe
            if pn is not None: r.loc[bi, 'p_run_neutral'] = pn
        for i in d.index[~d.is_bip]:
            res = analytic_post(r.at[i, 'pre_state'], r.at[i, 'events'])
            if res is None:
                r.at[i, 'xre24_neutral'] = r.at[i, 'pa_re24']; r.at[i, 'xre24_env'] = r.at[i, 'pa_re24']; continue
            post, runs = res
            v = rt[post] + runs - rt[r.at[i, 'pre_state']]
            r.at[i, 'xre24_neutral'] = v; r.at[i, 'xre24_env'] = v
    r['speed_distortion'] = r.xre24_env - r.xre24_neutral
    # bunt execution: how much better than the average bunt in the same state (same expected value basis), so a hitter is graded on the bunt, not on whether the manager called it
    b = r[r.is_bunt & r.is_bip]
    r['bunt_exec'] = np.nan
    r.loc[b.index, 'bunt_exec'] = b.xre24_neutral - b.groupby(['game_year', 'pre_state']).xre24_neutral.transform('mean')
    return r


# ------------------------------------------------------------------ Model B / C
def _spline_ridge(cats: list[str], alpha: float, knots: int) -> Pipeline:
    pre = ColumnTransformer([('sp', SplineTransformer(n_knots=knots, degree=3, extrapolation='constant'), ['plate_x', 'plate_z']),
                             ('oh', OneHotEncoder(handle_unknown='ignore', min_frequency=1), cats)], sparse_threshold=1.0)
    return Pipeline([('pre', pre), ('ridge', Ridge(alpha=alpha, solver='sparse_cg', max_iter=2000, tol=1e-4))])


def _coefs(pipe: Pipeline, cats: list[str], key: str) -> dict[str, float]:
    names = pipe.named_steps['pre'].get_feature_names_out()
    coef = pipe.named_steps['ridge'].coef_
    pref = f'oh__{key}_'
    return {n[len(pref):]: float(c) for n, c in zip(names, coef) if n.startswith(pref)}


def fit_spray(bip: pd.DataFrame, alpha: float = 50, knots: int = 6, level: str = 'batter') -> dict[str, float]:
    """degrees toward the opposite field the batter (or team) hits in advancing states, holding pitch type, location, handedness, count of strikes and his own average fixed. Rows: balls in play with hit coordinates."""
    d = bip[bip.pull_oppo_angle.notna() & bip.plate_x.notna() & bip.plate_z.notna() & bip.pitch_type.notna()].copy()
    ent = 'batter' if level == 'batter' else 'bat_team'
    d['ent'] = d[ent].astype(str); d['ent_x_adv'] = np.where(d.is_adv_state, d.ent, 'none'); d['strikes_s'] = d.strikes.astype(str)
    cats = ['pitch_type', 'stand', 'p_throws', 'strikes_s', 'ent', 'ent_x_adv']
    pipe = _spline_ridge(cats, alpha, knots).fit(d[['plate_x', 'plate_z'] + cats], d.pull_oppo_angle.values)
    c = _coefs(pipe, cats, 'ent_x_adv'); c.pop('none', None)
    return c


def fit_swing(sw: pd.DataFrame, alpha: float = 50, knots: int = 6, level: str = 'batter') -> dict[str, float]:
    """feet of swing length gained (negative = shorter) with two strikes, same pitch type and location. Rows: bat-tracked swings."""
    d = sw[sw.plate_x.notna() & sw.plate_z.notna() & sw.pitch_type.notna()].copy()
    ent = 'batter' if level == 'batter' else 'bat_team'
    d['ent'] = d[ent].astype(str); d['ent_x_2k'] = np.where(d.two_strike, d.ent, 'none'); d['balls_s'] = d.balls.astype(str)
    cats = ['pitch_type', 'stand', 'p_throws', 'balls_s', 'ent', 'ent_x_2k']
    pipe = _spline_ridge(cats, alpha, knots).fit(d[['plate_x', 'plate_z'] + cats], d.swing_length.values)
    c = _coefs(pipe, cats, 'ent_x_2k'); c.pop('none', None)
    return c


# ------------------------------------------------------------------ SVA and shrinkage
def sva_table(scored: pd.DataFrame, min_pa: int = 1) -> pd.DataFrame:
    """per batter-season: ROB plate appearances, observed and neutral run values, and SVA = neutral run value per PA minus what xwOBA and the base-out mix predict.
    The base-out mix (mean run expectancy of the states faced) is a second predictor: without it a hitter who batted with a man on third would 'beat' xwOBA just for the state he was in."""
    g = scored.groupby(['game_year', 'batter'])
    t = g.agg(pa_rob=('pa_re24', 'size'), raw_re24_rob=('pa_re24', 'sum'), xre24_neutral=('xre24_neutral', 'sum'), xre24_env=('xre24_env', 'sum'), speed_distortion=('speed_distortion', 'sum'),
              woba=('woba_value', 'mean'), xwoba=('xwoba_pa', 'mean'), mean_re_pre=('re_pre', 'mean'), team=('bat_team', lambda s: s.mode().iloc[0] if len(s) else None),
              k_pct=('events', lambda s: (s == 'strikeout').mean())).reset_index()
    t = t[t.pa_rob >= min_pa].copy()
    t['x_per_pa'] = t.xre24_neutral / t.pa_rob
    ok = t.xwoba.notna()
    X = np.column_stack([np.ones(ok.sum()), t.xwoba[ok], t.mean_re_pre[ok]]); w = t.pa_rob[ok].values
    beta = np.linalg.lstsq(X * np.sqrt(w)[:, None], t.x_per_pa[ok].values * np.sqrt(w), rcond=None)[0]
    t['sva_per_pa'] = np.nan; t.loc[ok, 'sva_per_pa'] = t.x_per_pa[ok] - X @ beta
    t['sva_per_100'] = t.sva_per_pa * 100
    t.attrs['sva_beta'] = beta.tolist()
    return t


def split_half_m(vals_odd: pd.Series, vals_even: pd.Series, n_half: float) -> tuple[float, float]:
    """(r_half, M) with M = n_half * (1 - r) / r; M is infinite when the halves do not agree at all (r <= 0): the measure is then pure noise at this sample size"""
    ok = vals_odd.notna() & vals_even.notna()
    r = float(np.corrcoef(vals_odd[ok], vals_even[ok])[0, 1]) if ok.sum() > 5 else float('nan')
    return r, (n_half * (1 - r) / r if r and r > 0 else float('inf'))


def shrink(obs: pd.Series, n: pd.Series, mean: float, m: float) -> pd.Series:
    """theta_true = (N * theta_obs + M * league_mean) / (N + M)"""
    if not np.isfinite(m): return pd.Series(mean, index=obs.index)
    return (n * obs.fillna(mean) + m * mean) / (n + m)


# ================================================================== v2 (2026-11-20): four confounders, the itemised ledger, the tag-up model, GIDP
# Nothing above this line changed except _mono (OAA columns are -1, and v1 never passes them). The v1 page/export keep working unchanged.
OAA_FEATS = ['lf_oaa', 'cf_oaa', 'rf_oaa']
ALIGN_FEATS = ['if_align', 'of_align']
V2_FEATS = BATTER_FEATS + SPEED_FEATS + ARM_FEATS + OAA_FEATS + ALIGN_FEATS + ['park']


def design_v2(df: pd.DataFrame) -> pd.DataFrame:
    """v1 design plus OAA, with the alignments read from features.ALIGN_V2 codes (which include 'Infield shade')"""
    x = design(df)
    for c in OAA_FEATS: x[c] = df[c].astype(float)
    x['if_align'] = df.if_align.astype(float); x['of_align'] = df.of_align.astype(float)
    return x


def lock(x: pd.DataFrame, base: dict, speed: bool = False, arm: str | None = None, oaa: bool = False, park: int | None = None) -> pd.DataFrame:
    """the counterfactual, one confounder at a time. speed: every occupied base gets 27.0 ft/s (empty stays NaN). arm: 'positional' = that season's LF/CF/RF averages, 'flat' = the season's outfield average at all three.
    oaa: every outfielder 0 OAA and both alignments Standard. park: a park code, or None to keep the real one."""
    n = x.copy()
    if speed:
        for c in SPEED_FEATS: n[c] = np.where(n[c].notna(), LEAGUE_SPEED, np.nan)
    if arm == 'positional': n['lf_arm'], n['cf_arm'], n['rf_arm'] = base['lf'], base['cf'], base['rf']
    elif arm == 'flat': n['lf_arm'] = n['cf_arm'] = n['rf_arm'] = base['of']
    if oaa:
        for c in OAA_FEATS:
            if c in n: n[c] = 0.0
        n['if_align'] = 0.0; n['of_align'] = 0.0
    if park is not None: n['park'] = float(park)
    return n


class ModelA2(ModelA):
    """Model A on the v2 design (speed +1, arm -1, OAA -1). predict_x takes an already-built (and possibly locked) design table."""
    def __init__(self, kind: str = 'reg', constrained: bool = True, feats: list[str] | None = None, **kw):
        super().__init__(kind, constrained, feats or V2_FEATS, **kw)

    def fit(self, df: pd.DataFrame) -> 'ModelA2':
        x = design_v2(df)[self.feats]; mono = self._mono()
        if self.kind == 'reg':
            self.model = xgb.XGBRegressor(n_estimators=self.n_estimators, max_depth=self.depth, learning_rate=0.05, subsample=0.8, colsample_bytree=0.8, min_child_weight=20, tree_method='hist', monotone_constraints=mono, random_state=self.seed, n_jobs=-1)
            self.model.fit(x, df.pa_re24.values)
        else:
            self.classes = sorted(df.post_state.unique()); y = df.post_state.map({c: i for i, c in enumerate(self.classes)}).values
            self.model = xgb.XGBClassifier(objective='multi:softprob', n_estimators=self.n_estimators, max_depth=self.depth, learning_rate=0.08, subsample=0.8, colsample_bytree=0.8, min_child_weight=10, tree_method='hist', monotone_constraints=mono, random_state=self.seed, n_jobs=-1)
            self.model.fit(x, y)
        return self

    def predict_x(self, x: pd.DataFrame, pre: pd.Series, re24: dict, p1: dict):
        return self._raw(x, pre, re24, p1)

    def predict(self, df: pd.DataFrame, re24: dict, p1: dict, neutral: bool = False):
        return self._raw(design_v2(df), df.pre_state, re24, p1)


def park_mean(model: ModelA2, x: pd.DataFrame, pre: pd.Series, re24: dict, p1: dict, parks: list[tuple[int, float]] | None = None):
    """average over ballparks: every park equally (parks=None, the exact 30-park marginalisation) or a weighted list of (park code, weight)"""
    parks = parks or [(k, 1.0) for k in range(len(PARKS))]
    w = np.array([p[1] for p in parks]); w = w / w.sum()
    xs, ps = [], []
    for (k, _) in parks:
        a, b = model.predict_x(lock(x, {}, park=k), pre, re24, p1); xs.append(a); ps.append(b)
    xre = np.tensordot(w, np.array(xs), axes=1)
    return xre, (np.tensordot(w, np.array(ps), axes=1) if ps[0] is not None else None)


def ledger(model: ModelA2, rows: pd.DataFrame, re24: dict, p1: dict, base: dict, arm: str = 'positional', parks=None) -> pd.DataFrame:
    """the sequential swaps, for balls in play: actual -> speed 27 -> + average arms -> + 0 OAA/Standard (= park-actual) -> + every park (= neutral). The four biases add up to actual minus neutral exactly."""
    x = design_v2(rows); pre = rows.pre_state
    a = model.predict_x(x, pre, re24, p1)[0]
    s = model.predict_x(lock(x, base, speed=True), pre, re24, p1)[0]
    sa = model.predict_x(lock(x, base, speed=True, arm=arm), pre, re24, p1)[0]
    xl = lock(x, base, speed=True, arm=arm, oaa=True)
    pk = model.predict_x(xl, pre, re24, p1)[0]
    ne = park_mean(model, xl, pre, re24, p1, parks)[0]
    return pd.DataFrame({'xre24_actual_env': a, 'xre24_park_actual': pk, 'xre24_neutral': ne, 'speed_bias': a - s, 'arm_bias': s - sa, 'oaa_bias': sa - pk, 'park_bias': pk - ne}, index=rows.index)


def score_neutral_v2(pa: pd.DataFrame, model: ModelA2, re24: dict, p1: dict, env: dict, arm: str = 'positional', parks=None) -> pd.DataFrame:
    """every runners-on PA: the ledger for balls in play, the exact analytic value for walks/HBP/strikeouts (all biases 0). Keeps the v1 column names xre24_env and speed_distortion so sva_table works on it."""
    r = pa[pa.is_rob].copy()
    cols = ['xre24_actual_env', 'xre24_park_actual', 'xre24_neutral', 'speed_bias', 'arm_bias', 'oaa_bias', 'park_bias']
    for c in cols: r[c] = np.nan
    for y, d in r.groupby('game_year'):
        y = int(y); rt, pt = re24[y], p1[y]; base = env['arm_baselines'][str(y)] if str(y) in env['arm_baselines'] else env['arm_baselines'][y]
        bi = d.index[d.is_bip]
        if len(bi): r.loc[bi, cols] = ledger(model, r.loc[bi], rt, pt, base, arm, parks)[cols].values
        nb = d.index[~d.is_bip]
        vals = []
        for pre, ev, obs in zip(r.loc[nb, 'pre_state'], r.loc[nb, 'events'], r.loc[nb, 'pa_re24']):
            res = analytic_post(pre, ev)
            vals.append(obs if res is None else rt[res[0]] + res[1] - rt[pre])
        r.loc[nb, ['xre24_actual_env', 'xre24_park_actual', 'xre24_neutral']] = np.repeat(np.array(vals)[:, None], 3, axis=1)
        r.loc[nb, ['speed_bias', 'arm_bias', 'oaa_bias', 'park_bias']] = 0.0
    r['xre24_env'] = r.xre24_actual_env; r['speed_distortion'] = r.speed_bias
    r['total_env_bias'] = r.speed_bias + r.arm_bias + r.oaa_bias + r.park_bias
    b = r[r.is_bunt & r.is_bip]
    r['bunt_exec'] = np.nan
    r.loc[b.index, 'bunt_exec'] = b.xre24_neutral - b.groupby(['game_year', 'pre_state']).xre24_neutral.transform('mean')
    return r


# ------------------------------------------------------------------ Model B: the tag-up from third
SAC_FEATS = ['hit_distance_sc', 'launch_angle', 'raw_spray', 'on_3b_speed', 'lf_arm', 'cf_arm', 'rf_arm', 'sector_arm', 'lf_oaa', 'cf_oaa', 'rf_oaa', 'park']
SAC_MONO = (1, 0, 0, 1, -1, -1, -1, -1, -1, -1, -1, 0)   # deeper never lowers the chance (added beyond the spec), faster runner never lowers it, stronger arm / more range never raises it


def sac_rows(pa: pd.DataFrame) -> pd.DataFrame:
    """caught outfield flies (150 ft+) with a runner on third and fewer than two outs"""
    return pa[pa.is_sacfly_opp & pa.is_caught_of_fly & pa.hit_distance_sc.notna() & pa.on_3b_speed.notna()]


def sac_design(df: pd.DataFrame) -> pd.DataFrame:
    x = df[SAC_FEATS[:-1]].astype(float).copy()
    x['park'] = df.home_team.map({t: i for i, t in enumerate(PARKS)}).astype(float)
    return x


class SacFlyModel:
    def __init__(self, constrained: bool = True, seed: int = 7):
        self.constrained, self.seed, self.model = constrained, seed, None

    def fit(self, df: pd.DataFrame) -> 'SacFlyModel':
        self.model = xgb.XGBClassifier(n_estimators=250, max_depth=4, learning_rate=0.05, subsample=0.8, colsample_bytree=0.8, min_child_weight=10, tree_method='hist',
                                       monotone_constraints=SAC_MONO if self.constrained else None, random_state=self.seed, n_jobs=-1, eval_metric='logloss')
        self.model.fit(sac_design(df), df.r3_scored.astype(int).values)
        return self

    def proba_x(self, x: pd.DataFrame) -> np.ndarray:
        return self.model.predict_proba(x[SAC_FEATS])[:, 1]

    def proba_neutral(self, x: pd.DataFrame, base: dict) -> np.ndarray:
        """27.0 ft/s runner, positional average arms (the sector arm follows the sector), 0 OAA, averaged over every park"""
        n = x.copy(); n['on_3b_speed'] = LEAGUE_SPEED
        n['lf_arm'], n['cf_arm'], n['rf_arm'] = base['lf'], base['cf'], base['rf']
        n['sector_arm'] = np.select([n.raw_spray < -15, n.raw_spray > 15], [base['lf'], base['rf']], base['cf'])
        for c in ('lf_oaa', 'cf_oaa', 'rf_oaa'): n[c] = 0.0
        return np.mean([self.proba_x(n.assign(park=float(k))) for k in range(len(PARKS))], axis=0)


def sac_run_value(p: np.ndarray, re: dict) -> np.ndarray:
    """expected run change for a caught fly with a runner on third and one out: scores -> 000_2 plus a run, otherwise the runner holds at 001_2.
    (A runner thrown out at home ends the inning; that is about 9% of the non-scoring outcomes and is valued here as a hold, which slightly flatters the non-scoring side.)"""
    return p * (re['000_2'] + 1) + (1 - p) * re['001_2'] - re['001_1']
