"""
scripts/load_pitch_swing.py

TABLE OWNERSHIP: the ONLY writer of public.pitch_swing on GCP Cloud SQL.

Source: Baseball Savant statcast_search CSV, one day per request (same endpoint as load_statcast_pitches.py; columns checked
against a live pull 2026-12-23). Only swings are kept.

Usage:
  python3 scripts/load_pitch_swing.py --seasons 2026 --dry-run     # one day, prints a sample, writes nothing
  python3 scripts/load_pitch_swing.py --seasons 2024 2025 2026     # sample, 10s to abort, then upsert
  python3 scripts/load_pitch_swing.py --seasons 2026 --recent 5 --yes   # nightly

Python 3.9 compatible.
"""
from __future__ import annotations

import argparse
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import date, timedelta
from pathlib import Path

from load_statcast_pitches import GAME_TYPES, connect, conv, fetch_day_raw, season_window

SQL = Path(__file__).resolve().parent / "sql" / "2026-12-23_pitch_swing.sql"
SQL_HIT = Path(__file__).resolve().parent / "sql" / "2026-12-30_pitch_swing_hit_location.sql"   # hc_x, hc_y, hit_distance, launch_speed_angle
SWINGS = {"swinging_strike", "swinging_strike_blocked", "foul", "foul_tip", "hit_into_play", "foul_bunt", "missed_bunt",
          "bunt_foul_tip", "foul_pitchout", "swinging_pitchout"}
# (db column, savant column, kind)
FIELDS = [("game_pk", "game_pk", "i"), ("at_bat_number", "at_bat_number", "i"), ("pitch_number", "pitch_number", "i"),
          ("season", "game_year", "i"), ("pitcher_id", "pitcher", "i"), ("batter_id", "batter", "i"), ("description", "description", "s"),
          ("bat_speed", "bat_speed", "f"), ("swing_length", "swing_length", "f"), ("attack_angle", "attack_angle", "f"),
          ("attack_direction", "attack_direction", "f"), ("swing_tilt", "swing_path_tilt", "f"),
          ("contact_x_in", "intercept_ball_minus_batter_pos_x_inches", "f"), ("contact_y_in", "intercept_ball_minus_batter_pos_y_inches", "f"),
          ("miss_in", "miss_distance", "f"), ("exit_velo", "launch_speed", "f"), ("launch_angle", "launch_angle", "f"), ("bb_type", "bb_type", "s"),
          ("hc_x", "hc_x", "f"), ("hc_y", "hc_y", "f"), ("hit_distance", "hit_distance_sc", "f"), ("launch_speed_angle", "launch_speed_angle", "i")]
COLS = [f[0] for f in FIELDS]


def day(d: date):
    raw = fetch_day_raw(d)
    if raw and not {f[1] for f in FIELDS} <= set(raw[0]):
        raise RuntimeError(f"{d}: Savant CSV is missing {sorted({f[1] for f in FIELDS} - set(raw[0]))}")
    out = {}
    for r in raw:
        if r.get("game_type") not in GAME_TYPES or r.get("description") not in SWINGS:
            continue
        rec = tuple(conv(r.get(src), kind) for _, src, kind in FIELDS)
        if all(v is not None for v in rec[:7]):
            out[rec[:3]] = rec
    return list(out.values())


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--seasons", type=int, nargs="+", required=True)
    ap.add_argument("--recent", type=int, help="only the last N days")
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--yes", action="store_true", help="skip the abort window (cron)")
    a = ap.parse_args()

    days, today = [], date.today()
    for season in a.seasons:
        start, end = season_window(season)
        d, last = max(start, today - timedelta(days=a.recent)) if a.recent else start, min(end, today)
        while d <= last:
            days.append(d)
            d += timedelta(days=1)
    print(f"{len(days)} days to read", flush=True)
    if not days:
        return

    sample = []
    for d in reversed(days):
        sample = day(d)
        if sample:
            break
    tracked = sum(r[COLS.index("bat_speed")] is not None for r in sample)
    print(f"sample day: {len(sample)} swings, {tracked} with bat speed. 5 rows:")
    for row in sample[:5]:
        print("  " + ", ".join(f"{c}={round(v, 2) if isinstance(v, float) else v}" for c, v in zip(COLS, row)))
    if a.dry_run:
        return
    if not a.yes:
        print("\nUpserting into Cloud SQL pitch_swing in 10s. Ctrl-C to abort.", flush=True)
        time.sleep(10)

    from psycopg2.extras import execute_values
    conn = connect()
    with conn.cursor() as cur:
        cur.execute(SQL.read_text())
        cur.execute(SQL_HIT.read_text())
    conn.commit()
    insert = (f"INSERT INTO pitch_swing ({', '.join(COLS)}) VALUES %s ON CONFLICT (game_pk, at_bat_number, pitch_number) "
              f"DO UPDATE SET {', '.join(f'{c} = EXCLUDED.{c}' for c in COLS[3:])}")
    written, mark = 0, 20
    with ThreadPoolExecutor(4) as pool:
        jobs = {pool.submit(day, d): d for d in days}
        for i, job in enumerate(as_completed(jobs), 1):
            rows = job.result()
            if rows:
                with conn.cursor() as cur:
                    execute_values(cur, insert, rows, page_size=1000)
                conn.commit()
                written += len(rows)
            if i * 100 >= mark * len(days):
                print(f"MILESTONE {mark}%: {i} days, {written} swings", flush=True)
                mark += 20
    with conn.cursor() as cur:
        cur.execute("SELECT season, count(*), count(bat_speed), count(DISTINCT game_pk), count(hc_x), count(hit_distance) FROM pitch_swing GROUP BY 1 ORDER BY 1")
        print("DONE. season, swings, with bat speed, games, with hit location, with distance:", cur.fetchall(), flush=True)
    conn.close()


if __name__ == "__main__":
    main()
