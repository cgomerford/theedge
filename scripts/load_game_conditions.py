"""
scripts/load_game_conditions.py

TABLE OWNERSHIP: the ONLY writer of public.game_conditions on GCP Cloud SQL (day or night, sky, temperature, wind, roof, turf).

Source (curl-verified 2026-12-23): one request per season, or per date range:
  https://statsapi.mlb.com/api/v1/schedule?sportId=1&startDate=D&endDate=D&gameType=R,F,D,L,W&hydrate=weather,venue(fieldInfo)
  weather = {condition: 'Roof Closed', temp: '72', wind: '6 mph, Out To LF'}

Usage:
  python3 scripts/load_game_conditions.py --seasons 2015-2026 --dry-run   # sample only, writes nothing
  python3 scripts/load_game_conditions.py --seasons 2015-2026             # sample, 10s to abort, then upsert
  python3 scripts/load_game_conditions.py --recent 5 --yes                # nightly

Needs scripts/sql/2026-12-23_game_conditions_and_saved_charts.sql applied (--apply-schema does it).
Depends on: nothing upstream in our crons (MLB Stats API only). Python 3.9 compatible.
"""
from __future__ import annotations

import argparse
import os
import re
import sys
import time
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from typing import Dict, List, Optional, Tuple

import requests

ROOT = Path(__file__).resolve().parent.parent
try:
    from dotenv import load_dotenv
    load_dotenv(ROOT / ".env.local")
    load_dotenv(ROOT / ".env")
except ImportError:  # GitHub Actions sets env directly
    pass

DB_URL = os.environ.get("GCP_DATABASE_URL") or os.environ.get("GCP_CONTRACTS_DATABASE_URL") or os.environ.get("DATABASE_URL")
URL = "https://statsapi.mlb.com/api/v1/schedule"
COLS = ["game_pk", "game_date", "season", "game_type", "day_night", "sky", "temp_f", "wind_mph", "wind_dir",
        "venue_id", "venue_name", "turf_type", "roof_type"]


def num(v) -> Optional[int]:
    try:
        return int(v)
    except (TypeError, ValueError):
        return None


def wind(s: Optional[str]) -> Tuple[Optional[int], Optional[str]]:
    m = re.match(r"\s*(\d+)\s*mph,\s*(.+)", s or "")
    return (int(m.group(1)), m.group(2).strip()) if m else (None, None)


def fetch(start: str, end: str) -> List[tuple]:
    r = requests.get(URL, params={"sportId": 1, "startDate": start, "endDate": end, "gameType": "R,F,D,L,W",
                                  "hydrate": "weather,venue(fieldInfo)"}, timeout=180)
    r.raise_for_status()
    rows: Dict[int, tuple] = {}  # a suspended game is listed twice
    for day in r.json().get("dates", []):
        for g in day.get("games", []):
            w = g.get("weather") or {}
            if g.get("status", {}).get("abstractGameState") != "Final" or not w:
                continue  # not played, or MLB recorded no conditions
            venue = g.get("venue") or {}
            info = venue.get("fieldInfo") or {}
            mph, direction = wind(w.get("wind"))
            rows[g["gamePk"]] = (g["gamePk"], g["officialDate"], int(g["season"]), g["gameType"], g.get("dayNight"),
                                 w.get("condition"), num(w.get("temp")), mph, direction, venue.get("id"),
                                 venue.get("name"), info.get("turfType"), info.get("roofType"))
    return list(rows.values())


def connect():
    import psycopg2
    if not DB_URL:
        sys.exit("No Cloud SQL URL (GCP_DATABASE_URL / GCP_CONTRACTS_DATABASE_URL / DATABASE_URL)")
    return psycopg2.connect(DB_URL, connect_timeout=20)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--seasons", help="e.g. 2015-2026 or 2026")
    ap.add_argument("--recent", type=int, help="the last N days")
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--apply-schema", action="store_true")
    ap.add_argument("--yes", action="store_true", help="skip the abort window (cron)")
    a = ap.parse_args()

    if a.recent:
        today = datetime.now(timezone.utc).date()
        ranges = [((today - timedelta(days=a.recent)).isoformat(), today.isoformat())]
    elif a.seasons:
        lo, _, hi = a.seasons.partition("-")
        ranges = [(f"{y}-02-01", min(date(y, 11, 30), date.today()).isoformat()) for y in range(int(lo), int(hi or lo) + 1)]
    else:
        sys.exit("Give --seasons or --recent")

    rows: List[tuple] = []
    for start, end in ranges:
        got = fetch(start, end)
        print(f"{start} .. {end}: {len(got)} games", flush=True)
        rows += got
        time.sleep(1)
    if not rows:
        print("Nothing to load.")
        return

    print(f"\n{len(rows)} games. 5-row sample:")
    step = max(1, len(rows) // 5)
    for row in rows[::step][:5]:
        print("  " + ", ".join(f"{c}={v}" for c, v in zip(COLS, row)))
    if a.dry_run:
        print("\n--dry-run: nothing written.")
        return
    if not a.yes:
        print("\nUpserting into Cloud SQL game_conditions in 10s. Ctrl-C to abort.", flush=True)
        time.sleep(10)

    from psycopg2.extras import execute_values
    conn = connect()
    try:
        with conn.cursor() as cur:
            if a.apply_schema:
                cur.execute((ROOT / "scripts/sql/2026-12-23_game_conditions_and_saved_charts.sql").read_text())
                conn.commit()
            sets = ", ".join(f"{c} = EXCLUDED.{c}" for c in COLS[1:]) + ", updated_at = now()"
            for i in range(0, len(rows), 2000):
                execute_values(cur, f"INSERT INTO game_conditions ({', '.join(COLS)}) VALUES %s "
                                    f"ON CONFLICT (game_pk) DO UPDATE SET {sets}", rows[i:i + 2000])
                conn.commit()
                print(f"  {min(i + 2000, len(rows))}/{len(rows)}", flush=True)
            cur.execute("SELECT count(*), min(game_date), max(game_date) FROM game_conditions")
            print("game_conditions now:", cur.fetchone())
    finally:
        conn.close()


if __name__ == "__main__":
    main()
