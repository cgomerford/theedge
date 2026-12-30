"""Every ball in play with where it landed, who fielded it and how the fielders were set.

Source: Baseball Savant's statcast_search CSV (the pitch data we already pull, keeping columns statcast_pitches does not store).
Single writer of Cloud SQL table mlb_batted_ball_field. Read by the pitcher Statcast tab (src/lib/lab-profile/batted.ts).
Run by hand for a finished season; a live season needs a nightly job after load-statcast-pitches.

    venv-xsit/bin/python scripts/build_bip_fielding.py --season 2026 --cache /tmp/bip.json --dry-run
    venv-xsit/bin/python scripts/build_bip_fielding.py --season 2026 --cache /tmp/bip.json
"""
from __future__ import annotations

import argparse
import csv
import io
import json
import os
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta
from pathlib import Path
from typing import List, Optional

import psycopg2
import requests
from dotenv import load_dotenv
from psycopg2.extras import execute_values

ROOT = Path(__file__).resolve().parent.parent
for env_file in (ROOT / ".env.local", ROOT / ".env"):
    if env_file.exists():
        load_dotenv(env_file)
DB_URL = os.environ.get("GCP_DATABASE_URL") or os.environ.get("GCP_CONTRACTS_DATABASE_URL") or os.environ.get("DATABASE_URL")
SAVANT = ("https://baseballsavant.mlb.com/statcast_search/csv?all=true&hfGT=R%7C&hfSea={season}%7C&player_type=pitcher"
          "&game_date_gt={d}&game_date_lt={d}&type=details")
COLS = ("season", "game_pk", "at_bat_number", "pitcher", "stand", "p_throws", "bb_type", "hc_x", "hc_y", "events",
        "hit_location", "if_align", "of_align", "xwoba", "launch_speed",
        "fielder_id", "fielder_name")
DDL = """
CREATE TABLE IF NOT EXISTS mlb_batted_ball_field (
  season int NOT NULL, game_pk bigint NOT NULL, at_bat_number int NOT NULL, pitcher int NOT NULL,
  stand text, p_throws text, bb_type text, hc_x real, hc_y real, events text, hit_location smallint,
  if_align text, of_align text, xwoba real, launch_speed real,
  PRIMARY KEY (game_pk, at_bat_number));
ALTER TABLE mlb_batted_ball_field ADD COLUMN IF NOT EXISTS fielder_id int, ADD COLUMN IF NOT EXISTS fielder_name text;
CREATE INDEX IF NOT EXISTS mlb_batted_ball_field_pitcher ON mlb_batted_ball_field (season, pitcher);
"""


def num(v: str) -> Optional[float]:
    try:
        return float(v)
    except (TypeError, ValueError):
        return None


def day_rows(season: int, d: str) -> List[list]:
    for attempt in range(4):
        try:
            r = requests.get(SAVANT.format(season=season, d=d), headers={"User-Agent": "Mozilla/5.0"}, timeout=120)
            r.raise_for_status()
            text = r.content.decode("utf-8-sig")
            break
        except requests.RequestException as e:
            if attempt == 3:
                raise RuntimeError(f"[build_bip_fielding] {d}: {e}")
            time.sleep(5 * (attempt + 1))
    out = []
    for x in csv.DictReader(io.StringIO(text)):
        if x.get("description") != "hit_into_play":
            continue
        loc = num(x.get("hit_location", ""))
        # who was standing at the position that handled it (1 = the pitcher himself)
        who = None if loc is None else num(x.get("pitcher" if int(loc) == 1 else f"fielder_{int(loc)}", ""))
        out.append([season, int(x["game_pk"]), int(x["at_bat_number"]), int(x["pitcher"]), x.get("stand") or None,
                    x.get("p_throws") or None, x.get("bb_type") or None, num(x.get("hc_x", "")), num(x.get("hc_y", "")),
                    x.get("events") or None, None if loc is None else int(loc), x.get("if_fielding_alignment") or None,
                    x.get("of_fielding_alignment") or None, num(x.get("estimated_woba_using_speedangle", "")),
                    num(x.get("launch_speed", "")), None if who is None else int(who), None])
    return out


def fetch(season: int) -> List[list]:
    days, d = [], date(season, 3, 15)
    while d <= min(date(season, 10, 5), date.today()):
        days.append(d.isoformat())
        d += timedelta(days=1)
    rows: dict = {}
    with ThreadPoolExecutor(max_workers=4) as pool:
        for i, got in enumerate(pool.map(lambda x: day_rows(season, x), days), 1):
            for r in got:
                rows[(r[1], r[2])] = r  # Savant lists some balls in play twice
            if i % max(1, len(days) // 5) == 0:
                print(f"fetched {i}/{len(days)} days, {len(rows):,} balls in play", flush=True)
    got = list(rows.values())
    add_names(got)
    return got


def add_names(rows: List[list]) -> None:
    """Fill the last column from the MLB Stats API, 100 players a call."""
    ids = sorted({r[-2] for r in rows if r[-2]})
    names = {}
    for i in range(0, len(ids), 100):
        r = requests.get("https://statsapi.mlb.com/api/v1/people", params={"personIds": ",".join(map(str, ids[i:i + 100]))}, timeout=60)
        r.raise_for_status()
        names.update({p["id"]: p.get("fullName") for p in r.json().get("people", [])})
    for r in rows:
        r[-1] = names.get(r[-2])


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--season", type=int, required=True)
    ap.add_argument("--cache", help="JSON file to keep the pulled rows in, so a second run does not pull again")
    ap.add_argument("--dry-run", action="store_true")
    a = ap.parse_args()
    cache = Path(a.cache) if a.cache else None
    if cache and cache.exists():
        rows = json.loads(cache.read_text())
    else:
        rows = fetch(a.season)
        if cache:
            cache.write_text(json.dumps(rows))
    if not rows:
        sys.exit("[build_bip_fielding] Nothing pulled; nothing written.")
    print(f"{len(rows):,} balls in play. Sample:")
    for r in rows[:5]:
        print("  ", dict(zip(COLS, r)))
    print("filled:", {c: f"{sum(1 for r in rows if r[i] is not None) / len(rows):.1%}" for i, c in enumerate(COLS) if i > 3})
    if a.dry_run:
        print("Dry run: nothing written.")
        return
    if not DB_URL:
        sys.exit("[build_bip_fielding] No Cloud SQL URL.")
    print("Writing to mlb_batted_ball_field in 10 seconds. Ctrl-C to stop.", flush=True)
    time.sleep(10)
    conn = psycopg2.connect(DB_URL)
    with conn, conn.cursor() as cur:
        cur.execute(DDL)
    sql = (f"INSERT INTO mlb_batted_ball_field ({','.join(COLS)}) VALUES %s ON CONFLICT (game_pk, at_bat_number) DO UPDATE SET "
           + ",".join(f"{c}=EXCLUDED.{c}" for c in COLS if c not in ("game_pk", "at_bat_number")))
    step, mark = 100, max(1, len(rows) // 5)
    for i in range(0, len(rows), step):
        with conn, conn.cursor() as cur:
            execute_values(cur, sql, rows[i:i + step])
        if (i + step) // mark > i // mark:
            print(f"wrote {min(i + step, len(rows)):,}/{len(rows):,}", flush=True)
    with conn.cursor() as cur:
        cur.execute("SELECT count(*), count(DISTINCT pitcher), count(DISTINCT game_pk) FROM mlb_batted_ball_field WHERE season=%s", (a.season,))
        print("in table (rows, pitchers, games):", cur.fetchone())
    conn.close()


if __name__ == "__main__":
    main()
