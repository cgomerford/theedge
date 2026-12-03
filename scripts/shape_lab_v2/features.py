"""
scripts/shape_lab_v2/features.py

Shape Lab v2, step 2: turn the cached raw downloads (fetch.py) into one modelling table per season:
cache/features_{season}.parquet. Nothing is written to Supabase.

Coordinate frames (verified in docs/shape-lab-v2/data-sources.md §3):
  Savant release_pos_x, plate_x, pfx_x, vx0, ax are CATCHER'S VIEW, +x toward first base.
  We flip every horizontal value so that + = the pitcher's ARM SIDE for both hands (h = -1 for RHP, +1 for LHP):
    hb_arm_in, release_side_arm, plate_x_arm, haa_arm, axis_dev_arm. spin_axis_m is mirrored for lefties (360 - axis).
  Vertical values (ivb_in, release_height, plate_z, vaa) need no flip.

Derived physics:
  flight time T = t(plate) - t(release), from the 9-parameter fit (y(t) = 50 + vy0 t + ay t^2 / 2)
  ivb_in = 0.5 (az + 32.174) T^2 x 12, hb = 0.5 ax T^2 x 12   (matches Savant pfx to about half an inch on 25,000 pitches)
  vaa / haa = angle of the velocity vector at the front of the plate (y = 17/12 ft), degrees
  vaa_adj / haa_adj = location-neutral approach angle: the residual from an OLS fit of the angle on release height (side), plate height
                      (side) and speed, by pitch family. Coefficients are fitted on the TRAIN season only and reused for later seasons.
  axis_inferred = (180 + atan2(-pfx_x, pfx_z)) mod 360: the axis that pure Magnus lift would need to make the movement seen;
                  axis_dev = observed spin_axis - inferred, wrapped to +-180 (seam-shifted wake proxy)
  spin_eff = Savant active_spin (season level, pitcher x pitch type), Spin Direction leaderboard (100+), else Active Spin (50+), else null
Arsenal context (same season): each pitch minus the pitcher's primary fastball (most-thrown of FF / SI, else FC):
  d_speed, d_ivb, d_hb, d_angle (degrees between the two movement directions)
Environment: elevation_ft, temp_f, roof_closed from the MLB schedule; null stays null.

Usage:
    venv-shape/bin/python scripts/shape_lab_v2/features.py --train 2025 --seasons 2025 2026
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from typing import Optional

import numpy as np
import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parent))
from fetch import CACHE, season_dates  # noqa: E402

G = 32.174
PLATE_Y = 17 / 12

OUTCOME = {
    'ball': 'ball', 'blocked_ball': 'ball',
    'called_strike': 'called_strike',
    'swinging_strike': 'whiff', 'swinging_strike_blocked': 'whiff', 'foul_tip': 'whiff', 'bunt_foul_tip': 'whiff', 'missed_bunt': 'whiff',
    'foul': 'foul', 'foul_bunt': 'foul',
    'hit_into_play': 'in_play',
}   # automatic_ball / automatic_strike (no pitch thrown), pitchout and hit_by_pitch are dropped and counted
FAMILY = {'FF': 'fastball', 'SI': 'fastball', 'FC': 'fastball', 'FA': 'fastball',
          'SL': 'breaking', 'ST': 'breaking', 'CU': 'breaking', 'KC': 'breaking', 'SV': 'breaking', 'CS': 'breaking',
          'CH': 'offspeed', 'FS': 'offspeed', 'FO': 'offspeed', 'SC': 'offspeed'}
ACTIVE_SPIN_COL = {'FF': 'active_spin_fourseam', 'SI': 'active_spin_sinker', 'FC': 'active_spin_cutter', 'CH': 'active_spin_changeup',
                   'FS': 'active_spin_splitter', 'CU': 'active_spin_curve', 'KC': 'active_spin_curve', 'SL': 'active_spin_slider',
                   'ST': 'active_spin_sweeper', 'SV': 'active_spin_slurve'}
KEEP = ['game_pk', 'game_date', 'game_year', 'at_bat_number', 'pitch_number', 'pitcher', 'player_name', 'batter', 'p_throws', 'stand',
        'balls', 'strikes', 'outs_when_up', 'on_1b', 'on_2b', 'on_3b', 'pitch_type', 'pitch_name', 'description', 'events', 'zone',
        'release_speed', 'release_pos_x', 'release_pos_y', 'release_pos_z', 'release_extension', 'release_spin_rate', 'spin_axis',
        'arm_angle', 'pfx_x', 'pfx_z', 'plate_x', 'plate_z', 'sz_top', 'sz_bot', 'vx0', 'vy0', 'vz0', 'ax', 'ay', 'az',
        'delta_run_exp', 'estimated_woba_using_speedangle', 'woba_value', 'woba_denom', 'launch_speed', 'launch_angle', 'home_team']
PHYSICS = ['release_speed', 'release_pos_x', 'release_pos_y', 'release_pos_z', 'release_extension', 'release_spin_rate',
           'pfx_x', 'pfx_z', 'plate_x', 'plate_z', 'vx0', 'vy0', 'vz0', 'ax', 'ay', 'az']
OLS_V = ['release_pos_z', 'plate_z', 'release_speed']
OLS_H = ['release_side_arm', 'plate_x_arm', 'release_speed']


def load_raw(season: int) -> Optional[pd.DataFrame]:
    span = season_dates(season)
    files = sorted((CACHE / 'statcast').glob('*.parquet'))
    files = [f for f in files if span and span[0].isoformat() <= f.stem.split('_')[0] <= span[1].isoformat()]
    if not files:
        print(f'[load_raw] {season}: no cached Statcast chunks; run fetch.py first')
        return None
    df = pd.concat([pd.read_parquet(f) for f in files], ignore_index=True)
    missing = [c for c in KEEP if c not in df.columns]
    if missing:
        print(f'[load_raw] {season}: columns missing from Savant: {missing}')
        return None
    df = df[KEEP].drop_duplicates(['game_pk', 'at_bat_number', 'pitch_number']).reset_index(drop=True)
    text = {'game_date', 'player_name', 'p_throws', 'stand', 'pitch_type', 'pitch_name', 'description', 'events', 'home_team'}
    for c in KEEP:
        if c not in text:
            df[c] = pd.to_numeric(df[c], errors='coerce')   # chunks can disagree on dtype (an all-null column reads as object)
    return df


def clean(df: pd.DataFrame, season: int) -> pd.DataFrame:
    n0 = len(df)
    df = df.assign(outcome=df['description'].map(OUTCOME))
    dropped = df.loc[df.outcome.isna(), 'description'].value_counts()
    df = df[df.outcome.notna()]
    n1 = len(df)
    df = df.dropna(subset=PHYSICS + ['pitch_type', 'balls', 'strikes', 'delta_run_exp'])
    n2 = len(df)
    df = df[~df.pitch_type.isin(['PO', 'IN', 'UN', 'KN', 'EP', 'AB'])]   # pitchouts, intentional, unknown, knuckleball, eephus: no shape to grade
    print(f'  {season}: {n0:,} raw → {n1:,} after dropping non-pitches ({dict(dropped)}) → {n2:,} with full tracking → {len(df):,} gradeable pitch types')
    return df.copy()


def _t_at(df: pd.DataFrame, y) -> pd.Series:
    """seconds from the y = 50 ft fit point to reach y (negative before it)"""
    return (-df.vy0 - np.sqrt(df.vy0 ** 2 - 2 * df.ay * (50 - y))) / df.ay


def physics(df: pd.DataFrame) -> pd.DataFrame:
    h = np.where(df.p_throws == 'L', 1.0, -1.0)    # catcher's-view x times h = arm side positive
    tp, tr = _t_at(df, PLATE_Y), _t_at(df, df.release_pos_y)
    T = tp - tr
    vx, vy, vz = df.vx0 + df.ax * tp, df.vy0 + df.ay * tp, df.vz0 + df.az * tp
    inferred = (180 + np.degrees(np.arctan2(-df.pfx_x, df.pfx_z))) % 360
    dev = ((df.spin_axis - inferred + 180) % 360) - 180
    return df.assign(
        hand=h,
        flight_time=T,
        ivb_in=0.5 * (df.az + G) * T ** 2 * 12,
        hb_arm_in=h * 0.5 * df.ax * T ** 2 * 12,
        release_height=df.release_pos_z,
        release_side_arm=h * df.release_pos_x,
        plate_x_arm=h * df.plate_x,
        plate_z_rel=(df.plate_z - df.sz_bot) / (df.sz_top - df.sz_bot),
        vaa=np.degrees(np.arctan(vz / -vy)),
        haa_arm=h * np.degrees(np.arctan(vx / -vy)),
        spin_axis_m=np.where(df.p_throws == 'L', 360 - df.spin_axis, df.spin_axis),
        axis_inferred_m=np.where(df.p_throws == 'L', 360 - inferred, inferred),
        axis_dev_arm=-h * dev,     # mirrored for lefties so the sign means the same thing for both hands
        same_side=(df.stand == df.p_throws).astype(int),
        family=df.pitch_type.map(FAMILY).fillna('other'),
    )


def fit_ols(df: pd.DataFrame) -> dict:
    """location-neutral approach angle coefficients by pitch family, on the train season only"""
    out = {}
    for fam, g in df.groupby('family'):
        for tgt, xs in (('vaa', OLS_V), ('haa_arm', OLS_H)):
            X = np.column_stack([np.ones(len(g))] + [g[c].to_numpy() for c in xs])
            beta, *_ = np.linalg.lstsq(X, g[tgt].to_numpy(), rcond=None)
            r2 = 1 - np.var(g[tgt] - X @ beta) / np.var(g[tgt])
            out.setdefault(fam, {})[tgt] = {'cols': xs, 'beta': [float(b) for b in beta], 'r2': float(r2), 'n': int(len(g))}
    return out


def apply_ols(df: pd.DataFrame, coef: dict) -> pd.DataFrame:
    df = df.copy()
    for tgt, name in (('vaa', 'vaa_adj'), ('haa_arm', 'haa_adj')):
        df[name] = np.nan
        for fam, c in coef.items():
            m = df.family == fam
            b = c[tgt]['beta']
            df.loc[m, name] = df.loc[m, tgt] - (b[0] + sum(bi * df.loc[m, col] for bi, col in zip(b[1:], c[tgt]['cols'])))
    return df


def spin_efficiency(df: pd.DataFrame, season: int) -> pd.DataFrame:
    sd_p, as_p = CACHE / f'spin_dir_{season}.parquet', CACHE / f'active_spin_{season}.parquet'
    if not sd_p.exists() or not as_p.exists():
        print(f'[spin_efficiency] {season}: leaderboards not cached; spin_eff left empty')
        return df.assign(spin_eff=np.nan, spin_eff_src=None)
    sd = pd.read_parquet(sd_p)[['player_id', 'api_pitch_type', 'active_spin']].rename(columns={'player_id': 'pitcher', 'api_pitch_type': 'pitch_type', 'active_spin': 'eff_sd'})
    asp = pd.read_parquet(as_p)
    long = pd.concat([asp[['entity_id', col]].rename(columns={'entity_id': 'pitcher', col: 'eff_as'}).assign(pitch_type=pt)
                      for pt, col in ACTIVE_SPIN_COL.items() if col in asp.columns], ignore_index=True)
    long['eff_as'] = pd.to_numeric(long.eff_as, errors='coerce') / 100
    long = long.dropna(subset=['eff_as']).drop_duplicates(['pitcher', 'pitch_type'])
    df = df.merge(sd, on=['pitcher', 'pitch_type'], how='left').merge(long, on=['pitcher', 'pitch_type'], how='left')
    df['spin_eff'] = df.eff_sd.fillna(df.eff_as)
    df['spin_eff_src'] = np.where(df.eff_sd.notna(), 'spin_dir_100', np.where(df.eff_as.notna(), 'active_spin_50', None))
    return df.drop(columns=['eff_sd', 'eff_as'])


def arsenal(df: pd.DataFrame) -> pd.DataFrame:
    """each pitch relative to the pitcher's primary fastball in the same season"""
    fb = df[df.pitch_type.isin(['FF', 'SI', 'FC'])]
    counts = fb.groupby(['pitcher', 'pitch_type']).size().rename('n').reset_index()
    counts['rank'] = counts.pitch_type.map({'FF': 0, 'SI': 0, 'FC': 1})       # FC only when he throws no FF or SI
    prim = counts.sort_values(['pitcher', 'rank', 'n'], ascending=[True, True, False]).drop_duplicates('pitcher')[['pitcher', 'pitch_type']]
    ref = fb.merge(prim, on=['pitcher', 'pitch_type']).groupby('pitcher').agg(
        fb_type=('pitch_type', 'first'), fb_speed=('release_speed', 'mean'), fb_ivb=('ivb_in', 'mean'), fb_hb=('hb_arm_in', 'mean')).reset_index()
    df = df.merge(ref, on='pitcher', how='left')
    a1 = np.arctan2(df.ivb_in, df.hb_arm_in)
    a0 = np.arctan2(df.fb_ivb, df.fb_hb)
    return df.assign(d_speed=df.release_speed - df.fb_speed, d_ivb=df.ivb_in - df.fb_ivb, d_hb=df.hb_arm_in - df.fb_hb,
                     d_angle=np.degrees(np.abs(((a1 - a0) + np.pi) % (2 * np.pi) - np.pi)))


def environment(df: pd.DataFrame, season: int) -> pd.DataFrame:
    p = CACHE / f'games_{season}.parquet'
    if not p.exists():
        print(f'[environment] {season}: schedule not cached; park and weather left empty')
        return df.assign(elevation_ft=np.nan, temp_f=np.nan, roof_closed=np.nan, venue_id=np.nan)
    g = pd.read_parquet(p)[['game_pk', 'venue_id', 'venue_name', 'elevation_ft', 'temp_f', 'roof_closed']]
    df = df.merge(g, on='game_pk', how='left')
    print(f'  {season}: no park match {df.venue_id.isna().mean():.2%}, no temperature {df.temp_f.isna().mean():.2%}, roof closed {df.roof_closed.mean():.1%}')
    return df


def build(season: int, coef: Optional[dict]) -> tuple[Optional[pd.DataFrame], Optional[dict]]:
    raw = load_raw(season)
    if raw is None:
        return None, None
    df = physics(clean(raw, season))
    if coef is None:
        coef = fit_ols(df)
    df = environment(arsenal(spin_efficiency(apply_ols(df, coef), season)), season)
    df['season'] = season
    return df, coef


def report(df: pd.DataFrame, season: int) -> None:
    print(f'\n  {season} sanity sample (5 rows):')
    cols = ['player_name', 'p_throws', 'pitch_type', 'release_speed', 'ivb_in', 'hb_arm_in', 'vaa', 'vaa_adj', 'axis_dev_arm', 'spin_eff', 'd_speed', 'd_angle', 'temp_f', 'elevation_ft', 'outcome']
    print(df[cols].sample(5, random_state=1).round(2).to_string(index=False))
    print(f'\n  {season} means by pitch type and hand (arm side should be + for both hands on FF / SI / CH):')
    t = df[df.pitch_type.isin(['FF', 'SI', 'SL', 'ST', 'CH', 'CU'])].groupby(['pitch_type', 'p_throws'])[
        ['release_speed', 'ivb_in', 'hb_arm_in', 'release_side_arm', 'vaa', 'vaa_adj', 'axis_dev_arm', 'spin_eff']].mean()
    t['n'] = df.groupby(['pitch_type', 'p_throws']).size()
    print(t.round(2).to_string())
    print(f'\n  {season} null share: ' + ', '.join(f'{c} {df[c].isna().mean():.1%}' for c in ['arm_angle', 'spin_axis', 'spin_eff', 'fb_speed', 'temp_f', 'estimated_woba_using_speedangle']))


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument('--train', type=int, default=2025)
    ap.add_argument('--seasons', type=int, nargs='+', default=[2025, 2026])
    a = ap.parse_args()
    coef = None
    for y in [a.train] + sorted(set(a.seasons) - {a.train}):     # the train season first: its OLS fit is reused for the others
        df, coef = build(y, coef)
        if df is None:
            return 1
        if y == a.train:
            (CACHE / 'ols_approach.json').write_text(json.dumps(coef, indent=1))
            print('  OLS approach-angle fit (train season): ' + ', '.join(f"{f} vaa R² {v['vaa']['r2']:.2f} haa R² {v['haa_arm']['r2']:.2f}" for f, v in coef.items()))
        report(df, y)
        df.to_parquet(CACHE / f'features_{y}.parquet', index=False)
        print(f'  wrote features_{y}.parquet: {len(df):,} rows, {df.shape[1]} columns\n')
    return 0


if __name__ == '__main__':
    sys.exit(main())
