#!/usr/bin/env python3
"""
scripts/build_league_zone17.py

Fills league_zone17 and league_zone17_days (scripts/sql/create_league_zone17_gcp.sql) in GCP Cloud SQL: every MLB regular-season pitch
counted into the Location Lab's 17 zones, by pitch type, throwing hand, hitter side and ball-strike count. The Pitching Lab Location tab's
"Against the league" panel reads it.

TABLE OWNERSHIP: this script is the SINGLE writer of league_zone17, batter_zone17 (each hitter's pitches, same zones) and league_zone17_days.

Source: Baseball Savant's public statcast_search CSV, one game day per request, regular season (hfGT=R), the same request shape the
pitcher log uses (src/lib/pitcher-pitch-log.ts). Field names verified on a live pull 2026-12-08 (the header carries a UTF-8 BOM: stripped).
The zone edges and the counting rules match src/lib/pitching-lab/zones17.ts and src/lib/zone-stats.ts exactly: change them together.

Each day is written in ONE transaction that adds its counts to the season rows and records the day in league_zone17_days, so a day
is never counted twice; days already recorded are skipped. --rebuild clears the season first.

Depends on: nothing of ours. Run nightly after the last game of the previous day is final (11:00 UTC).

Usage:
  python3 scripts/build_league_zone17.py --season 2026 [--start 2026-03-26] [--end 2026-09-28] [--rebuild] [--dry-run] [--yes]
Without --yes it prints a 5-row sample and waits 5 seconds (Ctrl+C aborts) before the first write.
Needs: pip install requests python-dotenv psycopg2-binary
"""

from __future__ import annotations

import argparse
import csv
import io
import math
import os
import sys
import time
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from typing import Dict, List, Optional, Tuple

import requests
from dotenv import load_dotenv

for env_file in (".env.local", ".env"):
    if Path(env_file).exists():
        load_dotenv(env_file)
        break

DB_URL = os.environ.get("GCP_DATABASE_URL") or os.environ.get("GCP_CONTRACTS_DATABASE_URL") or os.environ.get("DATABASE_URL")
SAVANT = ("https://baseballsavant.mlb.com/statcast_search/csv?all=true&hfGT=R%7C&hfSea={season}%7C&player_type=pitcher"
          "&game_date_gt={d}&game_date_lt={d}&type=details")
WORKERS = 4                        # Savant days fetched at once (writes stay one day at a time, in date order)

# ---- must match src/lib/pitching-lab/zones17.ts
ZX = (-0.83, -0.277, 0.277, 0.83)
ZZ = (1.5, 2.167, 2.833, 3.5)
INNER = ("z1", "z2", "z3", "z4", "z5", "z6", "z7", "z8", "z9")
NOT_A_PITCH = {"PO", "IN", "AB", "UN"}

# ---- must match src/lib/zone-stats.ts
SWING = {"swinging_strike", "swinging_strike_blocked", "foul", "foul_tip", "foul_bunt", "missed_bunt", "hit_into_play"}
WHIFF = {"swinging_strike", "swinging_strike_blocked", "missed_bunt"}
AB_EVENTS = {"single", "double", "triple", "home_run", "strikeout", "strikeout_double_play", "field_out", "force_out",
             "grounded_into_double_play", "double_play", "triple_play", "fielders_choice", "fielders_choice_out", "other_out"}
BASES = {"single": 1, "double": 2, "triple": 3, "home_run": 4}
HARD_HIT_MPH = 95

COLS = ("n", "swings", "whiffs", "called", "cs", "ab", "hits", "bases", "woba", "xwoba", "den", "bbe", "hard",
        "ev_sum", "la_sum", "la_n", "lsa_n", "barrels", "bbt_n", "gb")
IDX = {c: i for i, c in enumerate(COLS)}


def zone_of(x: float, z: float) -> Optional[str]:
    if not (math.isfinite(x) and math.isfinite(z)):
        return None
    col = 0 if x < ZX[0] else 1 if x < ZX[1] else 2 if x < ZX[2] else 3 if x <= ZX[3] else 4
    row = 0 if z > ZZ[3] else 1 if z > ZZ[2] else 2 if z > ZZ[1] else 3 if z >= ZZ[0] else 4
    if 1 <= row <= 3 and 1 <= col <= 3:
        return INNER[(row - 1) * 3 + (col - 1)]
    if row == 0:
        return "ut" if col == 0 else "uf" if col == 4 else "u"
    if row == 4:
        return "dt" if col == 0 else "df" if col == 4 else "d"
    return "t" if col == 0 else "f"


def num(v: str) -> Optional[float]:
    if v is None or v == "":
        return None
    try:
        x = float(v)
        return x if math.isfinite(x) else None
    except ValueError:
        return None


def fetch_day(season: int, d: date) -> List[Dict[str, str]]:
    url = SAVANT.format(season=season, d=d.isoformat())
    for attempt in range(4):
        try:
            r = requests.get(url, timeout=120, headers={"User-Agent": "x9lab-league-zones/1.0"})
            if r.status_code == 200:
                text = r.content.decode("utf-8-sig")       # strips the BOM on the first header
                if not text.strip() or text.lstrip().startswith("<"):
                    return []
                return list(csv.DictReader(io.StringIO(text)))
            print(f"  {d}: HTTP {r.status_code}, retry {attempt + 1}")
        except requests.RequestException as e:
            print(f"  {d}: {str(e)[:80]}, retry {attempt + 1}")
        time.sleep(5 * (attempt + 1))
    raise RuntimeError(f"Savant refused {d} four times")


def count_day(rows: List[Dict[str, str]]) -> Tuple[Dict[tuple, List[float]], int, Dict[tuple, List[float]]]:
    cells: Dict[tuple, List[float]] = defaultdict(lambda: [0.0] * len(COLS))
    bcells: Dict[tuple, List[float]] = defaultdict(lambda: [0.0] * len(COLS))   # the same counts per hitter
    seen = set()
    used = 0
    for r in rows:
        pt, hand, stand = r.get("pitch_type") or "", r.get("p_throws") or "", r.get("stand") or ""
        if not pt or pt in NOT_A_PITCH or hand not in ("L", "R") or stand not in ("L", "R"):
            continue
        ident = (r.get("game_pk"), r.get("at_bat_number"), r.get("pitch_number"))
        if all(ident):
            if ident in seen:
                continue
            seen.add(ident)
        px, pz = num(r.get("plate_x", "")), num(r.get("plate_z", ""))
        b, s = num(r.get("balls", "")), num(r.get("strikes", ""))
        if px is None or pz is None or b is None or s is None or not (0 <= b <= 3 and 0 <= s <= 2):
            continue
        z = zone_of(px, pz)
        if z is None:
            continue
        c = cells[(pt, hand, stand, int(b), int(s), z)]
        bat = num(r.get("batter", ""))
        bc = bcells[(int(bat), pt, hand, stand, int(b), int(s), z)] if bat is not None else None
        before = list(c)
        used += 1
        d, ev = r.get("description") or "", r.get("events") or ""
        c[IDX["n"]] += 1
        if d in SWING:
            c[IDX["swings"]] += 1
            if d in WHIFF:
                c[IDX["whiffs"]] += 1
        if d == "called_strike":
            c[IDX["called"]] += 1
        if d in ("called_strike", "swinging_strike", "swinging_strike_blocked"):
            c[IDX["cs"]] += 1
        bip = d == "hit_into_play"
        evo = num(r.get("launch_speed", ""))
        if bip and evo is not None:
            c[IDX["bbe"]] += 1
            c[IDX["ev_sum"]] += evo
            if evo >= HARD_HIT_MPH:
                c[IDX["hard"]] += 1
        if bip:
            la = num(r.get("launch_angle", ""))
            if la is not None:
                c[IDX["la_sum"]] += la
                c[IDX["la_n"]] += 1
            lsa = num(r.get("launch_speed_angle", ""))
            if lsa is not None:
                c[IDX["lsa_n"]] += 1
                if int(lsa) == 6:
                    c[IDX["barrels"]] += 1
            if r.get("bb_type"):
                c[IDX["bbt_n"]] += 1
                if r["bb_type"] == "ground_ball":
                    c[IDX["gb"]] += 1
        wd = num(r.get("woba_denom", ""))
        if wd is not None and wd > 0:
            wv = num(r.get("woba_value", "")) or 0.0
            xw = num(r.get("estimated_woba_using_speedangle", ""))
            c[IDX["den"]] += wd
            c[IDX["woba"]] += wv
            c[IDX["xwoba"]] += xw if (bip and xw is not None) else wv
        if ev in AB_EVENTS:
            c[IDX["ab"]] += 1
            if ev in BASES:
                c[IDX["hits"]] += 1
                c[IDX["bases"]] += BASES[ev]
        if bc is not None:
            for i in range(len(COLS)):
                bc[i] += c[i] - before[i]
    return cells, used, bcells


BUPSERT = (
    "INSERT INTO batter_zone17 (season, batter, pitch_type, p_throws, stand, balls, strikes, zone, " + ", ".join(COLS) + ") VALUES %s "
    "ON CONFLICT (season, batter, p_throws, pitch_type, stand, balls, strikes, zone) DO UPDATE SET "
    + ", ".join(f"{c} = batter_zone17.{c} + EXCLUDED.{c}" for c in COLS) + ", updated_at = now()"
)
UPSERT = (
    "INSERT INTO league_zone17 (season, pitch_type, p_throws, stand, balls, strikes, zone, " + ", ".join(COLS) + ") VALUES %s "
    "ON CONFLICT (season, p_throws, pitch_type, stand, balls, strikes, zone) DO UPDATE SET "
    + ", ".join(f"{c} = league_zone17.{c} + EXCLUDED.{c}" for c in COLS) + ", updated_at = now()"
)


def _vals(vals: List[float]) -> list:
    return [round(v, 4) if isinstance(v, float) and not v.is_integer() else int(v) for v in vals]


def write_day(conn, season: int, d: date, cells: Dict[tuple, List[float]], used: int, bcells: Dict[tuple, List[float]]) -> None:
    from psycopg2.extras import execute_values
    rows = [(season, *k, *_vals(vals)) for k, vals in cells.items()]
    brows = [(season, *k, *_vals(vals)) for k, vals in bcells.items()]
    with conn:                      # one transaction: the counts and the day record together
        with conn.cursor() as cur:
            if rows:
                execute_values(cur, UPSERT, rows, page_size=500)
            if brows:
                execute_values(cur, BUPSERT, brows, page_size=1000)
            cur.execute("INSERT INTO league_zone17_days (season, game_date, pitches) VALUES (%s, %s, %s)", (season, d, used))


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--season", type=int, required=True)
    ap.add_argument("--start", help="YYYY-MM-DD (default: March 1 of the season)")
    ap.add_argument("--end", help="YYYY-MM-DD (default: yesterday UTC, or November 30)")
    ap.add_argument("--rebuild", action="store_true", help="clear the season from both tables first")
    ap.add_argument("--dry-run", action="store_true", help="fetch and count the first day with games, print a sample, write nothing")
    ap.add_argument("--yes", action="store_true", help="skip the 5-second abort window")
    ap.add_argument("--workers", type=int, default=WORKERS, help=f"days fetched at once (default {WORKERS}, max 6)")
    a = ap.parse_args()

    yesterday = datetime.now(timezone.utc).date() - timedelta(days=1)
    start = date.fromisoformat(a.start) if a.start else date(a.season, 3, 1)
    end = date.fromisoformat(a.end) if a.end else min(yesterday, date(a.season, 11, 30))
    if start.year != a.season or end.year != a.season or end < start:
        sys.exit(f"Dates must fall inside {a.season} and run forward ({start} to {end}).")

    conn = None
    done: set = set()
    if not a.dry_run:
        if not DB_URL:
            sys.exit("[build_league_zone17] No Cloud SQL URL (GCP_DATABASE_URL / GCP_CONTRACTS_DATABASE_URL / DATABASE_URL).")
        import psycopg2
        conn = psycopg2.connect(DB_URL)
        if a.rebuild:
            if not a.yes:
                print(f"--- Clearing season {a.season} from league_zone17 and league_zone17_days in 5 seconds. Ctrl+C to abort. ---")
                time.sleep(5)
            with conn:
                with conn.cursor() as cur:
                    cur.execute("DELETE FROM league_zone17 WHERE season = %s", (a.season,))
                    cur.execute("DELETE FROM batter_zone17 WHERE season = %s", (a.season,))
                    cur.execute("DELETE FROM league_zone17_days WHERE season = %s", (a.season,))
        with conn.cursor() as cur:
            cur.execute("SELECT game_date FROM league_zone17_days WHERE season = %s LIMIT 400", (a.season,))
            done = {r[0] for r in cur.fetchall()}

    days = [start + timedelta(days=i) for i in range((end - start).days + 1)]
    todo = [d for d in days if d not in done]
    print(f"[build_league_zone17] season {a.season}: {len(days)} days in range, {len(done)} already loaded, {len(todo)} to fetch.")
    warned = False
    total = 0
    t0 = time.time()
    workers = max(1, min(6, a.workers))
    # Fetch and count in parallel (network-bound), then write in date order on this thread (one DB connection, one transaction a day).
    with ThreadPoolExecutor(max_workers=workers) as pool:
        results = pool.map(lambda d: (d, *count_day(fetch_day(a.season, d))), todo)
        for i, (d, cells, used, bcells) in enumerate(results):
            if a.dry_run or not warned:
                if used:
                    print(f"\n{d}: {used:,} pitches counted into {len(cells):,} cells. First 5:")
                    for k, v in list(cells.items())[:5]:
                        print("  ", dict(zip(("pitch_type", "p_throws", "stand", "balls", "strikes", "zone"), k)), dict(zip(COLS, v)))
                    if a.dry_run:
                        print("Dry run: nothing written.")
                        pool.shutdown(wait=False, cancel_futures=True)
                        return
                    if not a.yes:
                        print("--- Writing to Cloud SQL in 5 seconds. Ctrl+C to abort. ---")
                        time.sleep(5)
                    warned = True
            if not a.dry_run:
                write_day(conn, a.season, d, cells, used, bcells)
            total += used
            if used or (i + 1) % 20 == 0:
                print(f"  {d}: {used:,} pitches ({i + 1}/{len(todo)}, {total:,} so far, {time.time() - t0:.0f}s)", flush=True)
    if a.dry_run:
        print("Dry run: no day in range had games. Nothing written.")
        return
    if conn is not None:
        with conn.cursor() as cur:
            cur.execute("SELECT COALESCE(SUM(n), 0)::bigint, COUNT(*) FROM league_zone17 WHERE season = %s", (a.season,))
            n, cnt = cur.fetchone()
            cur.execute("SELECT COALESCE(SUM(pitches), 0)::bigint, COUNT(*) FROM league_zone17_days WHERE season = %s", (a.season,))
            pn, dn = cur.fetchone()
            cur.execute("SELECT COALESCE(SUM(n), 0)::bigint, COUNT(*), COUNT(DISTINCT batter) FROM batter_zone17 WHERE season = %s", (a.season,))
            bn, bcnt, bb = cur.fetchone()
        print(f"batter_zone17: {bn:,} pitches in {bcnt:,} rows for {bb:,} hitters.")
        print(f"Done. Season {a.season}: {n:,} pitches in {cnt:,} rows; day log {pn:,} pitches over {dn} days"
              f"{'' if n == pn else '  <-- MISMATCH, run with --rebuild'}.")
        conn.close()


if __name__ == "__main__":
    main()
