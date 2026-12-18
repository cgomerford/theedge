#!/usr/bin/env python3
"""
scripts/fetch_statcast_events.py

Pulls pitch-by-pitch Statcast data for a date range from Baseball Savant
(via pybaseball) and writes it into two Supabase tables:

  - pitch_events        every pitch, needed for the "AVG/wOBA allowed on
                         97mph+ pitches" range leaderboard and (2026-10-28, columns from
                         supabase/migrations/20261030100000_pitch_events_location.sql) the
                         Sequencing Lab: plate location, movement, speed, spin, batter and
                         pitcher hand, the count before the pitch and the batted ball's launch
  - batted_ball_events  every ball in play (a subset of pitches, filtered
                         to launch_speed not null), needed for the
                         hardest-hit-balls and HR-by-distance boards, and
                         (with estimated_woba / woba_value / launch_speed_angle)
                         the postgame "Hitters: drop-off or turning a corner?"
                         last-15-games baselines

TABLE OWNERSHIP: this script is the SINGLE writer of pitch_events and
batted_ball_events. Do not write these tables from anywhere else.

Usage:
    python3 scripts/fetch_statcast_events.py                     # yesterday only
    python3 scripts/fetch_statcast_events.py --start-date 2026-07-01 --end-date 2026-07-31
    python3 scripts/fetch_statcast_events.py --start-date 2026-03-27 --end-date 2026-08-16 --batted-only
        # --batted-only skips pitch_events (use it to re-fill new batted_ball_events columns)

Designed to run as a daily GitHub Actions cron (yesterday's games), with
manual backfill via --start-date/--end-date for historical ranges.
"""

from __future__ import annotations

import argparse
import sys
import time
from datetime import date, timedelta
from typing import Optional

import pandas as pd
from dotenv import load_dotenv
import os

from pathlib import Path

for env_file in (".env.local", ".env"):
    if Path(env_file).exists():
        load_dotenv(env_file)
        break

# Dual env-var fallback: GitHub Actions secrets use SUPABASE_URL /
# SUPABASE_SERVICE_KEY; .env.local uses the NEXT_PUBLIC_ prefixed pair.
SUPABASE_URL = os.environ.get("SUPABASE_URL") or os.environ.get("NEXT_PUBLIC_SUPABASE_URL")
SUPABASE_KEY = os.environ.get("SUPABASE_SERVICE_KEY") or os.environ.get("SUPABASE_SERVICE_ROLE_KEY")

if not SUPABASE_URL or not SUPABASE_KEY:
    print("ERROR: Missing Supabase credentials. Set SUPABASE_URL/SUPABASE_SERVICE_KEY "
          "(GitHub Actions) or NEXT_PUBLIC_SUPABASE_URL/SUPABASE_SERVICE_ROLE_KEY (.env.local).")
    sys.exit(1)

from supabase import create_client, Client  # noqa: E402

supabase: Client = create_client(SUPABASE_URL, SUPABASE_KEY)

BATCH_SIZE = 500  # Supabase REST payload limit headroom


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Fetch Statcast pitch/batted-ball events into Supabase.")
    parser.add_argument("--start-date", type=str, default=None, help="YYYY-MM-DD, defaults to yesterday")
    parser.add_argument("--end-date", type=str, default=None, help="YYYY-MM-DD, defaults to yesterday")
    parser.add_argument("--batted-only", action="store_true",
                        help="Only write batted_ball_events (skip the much larger pitch_events table)")
    parser.add_argument("--pitches-only", action="store_true",
                        help="Only write pitch_events (skip batted_ball_events): used by the historical backfill so older seasons do not change the batted-ball boards")
    return parser.parse_args()


def resolve_date_range(args: argparse.Namespace) -> tuple[str, str]:
    if args.start_date and args.end_date:
        return args.start_date, args.end_date
    yesterday = (date.today() - timedelta(days=1)).isoformat()
    return yesterday, yesterday


def fetch_statcast_data(start_date: str, end_date: str) -> Optional[pd.DataFrame]:
    """Pulls raw Statcast data via pybaseball. Returns None on failure."""
    try:
        from pybaseball import statcast  # imported lazily so --help works without it installed
    except ImportError:
        print("ERROR: pybaseball not installed. Run: pip3 install pybaseball --break-system-packages")
        return None

    print(f"Fetching Statcast data: {start_date} to {end_date} ...")
    try:
        df = statcast(start_dt=start_date, end_dt=end_date)
    except Exception as e:
        print(f"ERROR: pybaseball statcast() call failed: {e}")
        return None

    if df is None or df.empty:
        print(f"No Statcast data returned for {start_date} to {end_date}. "
              f"(Normal for off-days / future dates / very recent games not yet processed.)")
        return None

    print(f"Fetched {len(df)} raw pitch rows.")
    return df


def _num(r, key, digits=None):
    """A float from the row, or None when Statcast left it blank. Never 0 for a missing value."""
    v = r.get(key)
    if v is None or pd.isna(v):
        return None
    return round(float(v), digits) if digits is not None else float(v)


def _int(r, key):
    v = r.get(key)
    return None if v is None or pd.isna(v) else int(v)


def _side(r, key):
    v = r.get(key)
    return v if isinstance(v, str) and v in ("L", "R", "S") else None


def build_pitch_events(df: pd.DataFrame) -> list[dict]:
    rows = []
    for _, r in df.iterrows():
        if pd.isna(r.get("game_pk")) or pd.isna(r.get("at_bat_number")) or pd.isna(r.get("pitch_number")):
            continue  # skip rows missing the natural key
        rows.append({
            "game_pk": int(r["game_pk"]),
            "game_date": str(r["game_date"]),
            "at_bat_number": int(r["at_bat_number"]),
            "pitch_number": int(r["pitch_number"]),
            "pitcher_id": int(r["pitcher"]) if not pd.isna(r.get("pitcher")) else None,
            "batter_id": int(r["batter"]) if not pd.isna(r.get("batter")) else None,
            "pitch_type": r.get("pitch_type") if not pd.isna(r.get("pitch_type")) else None,
            "release_speed": float(r["release_speed"]) if not pd.isna(r.get("release_speed")) else None,
            "description": r.get("description") if not pd.isna(r.get("description")) else None,
            "events": r.get("events") if not pd.isna(r.get("events")) else None,
            "zone": int(r["zone"]) if not pd.isna(r.get("zone")) else None,
            # Added 2026-10-28 (all nullable; Statcast column names verified against pybaseball's statcast() output)
            "plate_x": _num(r, "plate_x", 3), "plate_z": _num(r, "plate_z", 3),
            "sz_top": _num(r, "sz_top", 3), "sz_bot": _num(r, "sz_bot", 3),
            "pfx_x": _num(r, "pfx_x", 3), "pfx_z": _num(r, "pfx_z", 3),
            "effective_speed": _num(r, "effective_speed", 1), "release_spin_rate": _int(r, "release_spin_rate"),
            "release_extension": _num(r, "release_extension", 2),
            "arm_angle": _num(r, "arm_angle", 1),   # added 2026-11-13 (migration 20261113110000); older rows stay NULL until a date range is re-run
            "release_pos_x": _num(r, "release_pos_x", 2), "release_pos_z": _num(r, "release_pos_z", 2),
            "launch_speed": _num(r, "launch_speed", 1), "launch_angle": _num(r, "launch_angle", 1),
            "bb_type": r.get("bb_type") if isinstance(r.get("bb_type"), str) else None,
            "stand": _side(r, "stand"), "p_throws": _side(r, "p_throws"),
            "balls": _int(r, "balls"), "strikes": _int(r, "strikes"), "outs_when_up": _int(r, "outs_when_up"), "inning": _int(r, "inning"),
            "estimated_woba": _num(r, "estimated_woba_using_speedangle", 3), "woba_value": _num(r, "woba_value", 3), "woba_denom": _int(r, "woba_denom"),
            # Battery columns (supabase/migrations/20261030150000): catcher = Statcast fielder_2; on_1b/2b/3b are runner ids (blank = base empty).
            "catcher_id": _int(r, "fielder_2"), "on_1b": _int(r, "on_1b"), "on_2b": _int(r, "on_2b"), "on_3b": _int(r, "on_3b"),
            "delta_run_exp": _num(r, "delta_run_exp", 3), "times_through_order": _int(r, "n_thruorder_pitcher"),
            # Added 2026-12-17 (migration 20261217100000): expected BA / SLG of the batted ball; blank for pitches not in play. Older rows stay NULL until a date range is re-run.
            "estimated_ba": _num(r, "estimated_ba_using_speedangle", 3), "estimated_slg": _num(r, "estimated_slg_using_speedangle", 3),
            # Approach-angle inputs and spin axis (same migration): Statcast column names checked against a live CSV 2026-12-17.
            "vx0": _num(r, "vx0", 3), "vy0": _num(r, "vy0", 3), "vz0": _num(r, "vz0", 3), "ax": _num(r, "ax", 3), "ay": _num(r, "ay", 3), "az": _num(r, "az", 3),
            "release_pos_y": _num(r, "release_pos_y", 3), "spin_axis": _num(r, "spin_axis", 1),
        })
    return rows


def build_batted_ball_events(df: pd.DataFrame) -> list[dict]:
    # A batted ball is any pitch with a recorded launch_speed — Statcast
    # only populates that field when the ball was actually put in play.
    batted = df[df["launch_speed"].notna()]
    rows = []
    for _, r in batted.iterrows():
        if pd.isna(r.get("game_pk")) or pd.isna(r.get("at_bat_number")) or pd.isna(r.get("pitch_number")):
            continue
        if pd.isna(r.get("events")):
            continue  # a batted-ball row without a recorded outcome isn't useful here
        rows.append({
            "game_pk": int(r["game_pk"]),
            "game_date": str(r["game_date"]),
            "at_bat_number": int(r["at_bat_number"]),
            "pitch_number": int(r["pitch_number"]),
            "batter_id": int(r["batter"]) if not pd.isna(r.get("batter")) else None,
            "pitcher_id": int(r["pitcher"]) if not pd.isna(r.get("pitcher")) else None,
            "launch_speed": float(r["launch_speed"]),
            "launch_angle": float(r["launch_angle"]) if not pd.isna(r.get("launch_angle")) else None,
            "hit_distance_sc": float(r["hit_distance_sc"]) if not pd.isna(r.get("hit_distance_sc")) else None,
            "events": str(r["events"]),
            # Column names verified against a live Savant CSV (2026-08-16). xwOBA / launch_speed_angle are
            # blank on sac bunts (5 of 754 in that sample) - keep those as NULL, never 0.
            "estimated_woba": float(r["estimated_woba_using_speedangle"]) if not pd.isna(r.get("estimated_woba_using_speedangle")) else None,
            "woba_value": float(r["woba_value"]) if not pd.isna(r.get("woba_value")) else None,
            "launch_speed_angle": int(r["launch_speed_angle"]) if not pd.isna(r.get("launch_speed_angle")) else None,
        })
    return rows


def sanity_check_and_confirm(label: str, rows: list[dict]) -> bool:
    """Prints a 5-row sample and gives a 5-second window to Ctrl+C before writing."""
    if not rows:
        print(f"{label}: 0 rows to write, skipping.")
        return False

    print(f"\n--- {label}: {len(rows)} rows total. Sample of first 5: ---")
    for row in rows[:5]:
        print(row)
    print(f"--- Writing to Supabase in 5 seconds. Ctrl+C to abort. ---")
    try:
        time.sleep(5)
    except KeyboardInterrupt:
        print("Aborted by user.")
        return False
    return True


def upsert_batched(table: str, rows: list[dict], on_conflict: str) -> None:
    total = len(rows)
    for i in range(0, total, BATCH_SIZE):
        batch = rows[i:i + BATCH_SIZE]
        try:
            supabase.table(table).upsert(batch, on_conflict=on_conflict).execute()
            print(f"  {table}: upserted rows {i + 1}-{min(i + BATCH_SIZE, total)} of {total}")
        except Exception as e:
            print(f"  {table}: ERROR on batch {i + 1}-{min(i + BATCH_SIZE, total)}: {e}")


def main() -> None:
    args = parse_args()
    start_date, end_date = resolve_date_range(args)

    df = fetch_statcast_data(start_date, end_date)
    if df is None:
        sys.exit(0)  # not an error — just nothing to do (off-day, etc.)

    if args.pitches_only and "game_type" in df.columns:
        df = df[df["game_type"] == "R"]   # the lab's tables are regular season only
    pitch_rows = [] if args.batted_only else build_pitch_events(df)
    batted_rows = [] if args.pitches_only else build_batted_ball_events(df)

    if sanity_check_and_confirm("pitch_events", pitch_rows):
        upsert_batched("pitch_events", pitch_rows, on_conflict="game_pk,at_bat_number,pitch_number")

    if batted_rows and sanity_check_and_confirm("batted_ball_events", batted_rows):
        upsert_batched("batted_ball_events", batted_rows, on_conflict="game_pk,at_bat_number,pitch_number")

    print("\nDone.")


if __name__ == "__main__":
    main()