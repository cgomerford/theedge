"""
scripts/backfill_statcast_play_ids.py

COLUMN OWNERSHIP: the ONLY writer of public.statcast_pitches.play_id on GCP Cloud SQL.
scripts/load_statcast_pitches.py owns every other column and never lists play_id, so its upsert leaves it alone.
(The older scripts/backfill_play_ids.py fills pitch_events.play_id on the VM database; this is its Cloud SQL twin.)

What it does
  For each game already in statcast_pitches, reads Baseball Savant's game feed and stores each pitch's video id, so the
  Event Explorer (/admin/video-analysis) can open https://baseballsavant.mlb.com/sporty-videos?playId=<play_id>.
  Only UPDATEs rows that exist; never inserts. A re-run is safe (rows already holding the same id are not rewritten).

Source (curl-verified 2026-12-18, game 849809):
  https://baseballsavant.mlb.com/gf?game_pk=<pk> -> home_pitchers / away_pitchers -> <pitcher id> -> [pitch]
  with ab_number, pitch_number, play_id. (game_pk, ab_number, pitch_number) == our (game_pk, at_bat_number, pitch_number).
  One ~2.5 MB feed per game, fetched sequentially with a pause. Never in a render path.

Needs: scripts/sql/2026-12-18_statcast_pitches_video_movement.sql applied.
Depends on: load_statcast_pitches.py having loaded the games first (nightly: run as the step after it).

Usage (venv-xsit has requests, python-dotenv, psycopg2):
  venv-xsit/bin/python scripts/backfill_statcast_play_ids.py --start-date 2026-03-25 --end-date 2026-11-05   # sample, 10s abort window, then writes
  venv-xsit/bin/python scripts/backfill_statcast_play_ids.py --game-pk 849809 --dry-run
  venv-xsit/bin/python scripts/backfill_statcast_play_ids.py --days 3 --abort-seconds 0                     # nightly step
  Add --all to also revisit games whose pitches already all carry a play_id (default skips them).
Python 3.9 compatible.
"""
from __future__ import annotations

import argparse
import os
import re
import sys
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import requests

try:
    from dotenv import load_dotenv
    ROOT = Path(__file__).resolve().parent.parent
    load_dotenv(ROOT / ".env.local")
    load_dotenv(ROOT / ".env")
except ImportError:  # GitHub Actions sets env directly
    pass

DB_URL = os.environ.get("GCP_DATABASE_URL") or os.environ.get("GCP_CONTRACTS_DATABASE_URL") or os.environ.get("DATABASE_URL")
UA = {"User-Agent": "x9lab-play-id-backfill/1.0"}
PAUSE = 0.6  # seconds between games
UUID = re.compile(r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$", re.I)


def log(msg: str) -> None:
    print(msg, flush=True)


def connect():
    import psycopg2
    return psycopg2.connect(DB_URL, connect_timeout=30, keepalives=1, keepalives_idle=30,
                            keepalives_interval=10, keepalives_count=3, options="-c statement_timeout=120000")


def games_to_do(conn, start: str, end: str, include_done: bool) -> List[Tuple[int, str, int, int]]:
    """(game_pk, game_date, pitches, pitches already carrying a play_id) for games in the window."""
    having = "" if include_done else "HAVING COUNT(play_id) < COUNT(*)"
    with conn.cursor() as cur:
        cur.execute(f"""SELECT game_pk, MIN(game_date)::text, COUNT(*), COUNT(play_id)
                        FROM public.statcast_pitches WHERE game_date BETWEEN %s AND %s
                        GROUP BY game_pk {having} ORDER BY MIN(game_date), game_pk LIMIT 10000""", (start, end))
        return [(int(a), b, int(c), int(d)) for a, b, c, d in cur.fetchall()]


def feed_rows(pk: int) -> Optional[List[Dict[str, Any]]]:
    """None when the feed could not be read (logged); [] when it has no pitches."""
    for attempt in range(3):
        try:
            r = requests.get("https://baseballsavant.mlb.com/gf", params={"game_pk": pk}, headers=UA, timeout=60)
            if r.status_code == 200:
                j = r.json()
                break
            log(f"  game {pk}: Savant feed HTTP {r.status_code}, retry {attempt + 1}")
        except (requests.RequestException, ValueError) as e:
            log(f"  game {pk}: {str(e)[:80]}, retry {attempt + 1}")
        time.sleep(5 * (attempt + 1))
    else:
        return None
    out: Dict[Tuple[int, int], Dict[str, Any]] = {}
    for side in ("home_pitchers", "away_pitchers"):
        for _pid, pitches in (j.get(side) or {}).items():
            for p in pitches or []:
                pid, ab, pn = p.get("play_id"), p.get("ab_number"), p.get("pitch_number")
                if pid and UUID.match(str(pid)) and ab is not None and pn is not None:
                    out[(int(ab), int(pn))] = {"ab": int(ab), "pn": int(pn), "play_id": str(pid).lower(),
                                                "_t": p.get("pitch_type"), "_v": p.get("start_speed")}
    return list(out.values())


def write(conn, pk: int, rows: List[Dict[str, Any]]) -> int:
    from psycopg2.extras import execute_values
    sql = """UPDATE public.statcast_pitches s SET play_id = v.play_id::uuid
             FROM (VALUES %s) AS v(game_pk, ab, pn, play_id)
             WHERE s.game_pk = v.game_pk AND s.at_bat_number = v.ab AND s.pitch_number = v.pn
               AND s.play_id IS DISTINCT FROM v.play_id::uuid"""
    with conn.cursor() as cur:
        execute_values(cur, sql, [(pk, r["ab"], r["pn"], r["play_id"]) for r in rows], page_size=1000)
        n = cur.rowcount
    conn.commit()
    return n


def main() -> int:
    ap = argparse.ArgumentParser(description="Fill statcast_pitches.play_id (Cloud SQL) from Savant's game feed.")
    ap.add_argument("--start-date")
    ap.add_argument("--end-date")
    ap.add_argument("--days", type=int, help="last N days (UTC), for the nightly step")
    ap.add_argument("--game-pk", type=int, action="append", help="one game (repeatable)")
    ap.add_argument("--all", action="store_true", help="also revisit games that already have every play_id")
    ap.add_argument("--dry-run", action="store_true", help="print the sample, write nothing")
    ap.add_argument("--abort-seconds", type=int, default=10)
    a = ap.parse_args()

    if not DB_URL:
        log("[backfill_statcast_play_ids] No GCP_DATABASE_URL / GCP_CONTRACTS_DATABASE_URL / DATABASE_URL set")
        return 1
    conn = connect()

    if a.game_pk:
        games = [(pk, "?", 0, 0) for pk in a.game_pk]
    else:
        today = datetime.now(timezone.utc).date()
        end = a.end_date or (today - timedelta(days=1)).isoformat()
        start = a.start_date or (today - timedelta(days=a.days or 3)).isoformat()
        games = games_to_do(conn, start, end, a.all)
        log(f"Window {start} .. {end}: {len(games)} games need play ids")
    if not games:
        log("Nothing to do.")
        return 0

    written = failed = 0
    first = True
    milestones = {20, 40, 60, 80, 100}
    started = time.time()
    for i, (pk, gdate, n_rows, n_done) in enumerate(games, start=1):
        rows = feed_rows(pk)
        if rows is None:
            failed += 1
            log(f"  game {pk}: feed unreadable after 3 tries, skipped (re-run picks it up)")
            continue
        if first and rows:
            log(f"\nSanity sample (game {pk}, {gdate}, first 5 feed pitches):")
            for r in sorted(rows, key=lambda r: (r["ab"], r["pn"]))[:5]:
                log(f"  ab {r['ab']} pitch {r['pn']} {r['_t']} {r['_v']} mph -> {r['play_id']}")
            if a.dry_run:
                log("Dry run: nothing written.")
                return 0
            if a.abort_seconds > 0:
                log(f"\nWriting play ids for {len(games)} games in {a.abort_seconds}s. Ctrl-C to abort.")
                time.sleep(a.abort_seconds)
            first = False
        n = write(conn, pk, rows) if rows else 0
        written += n
        pct = i * 100 // len(games)
        log(f"[{gdate}] game {pk}: {len(rows)} feed pitches, {n} rows updated · {i}/{len(games)} · {pct}% · {(time.time() - started) / 60:.1f} min")
        hit = [m for m in sorted(milestones) if pct >= m]
        if hit:
            for m in hit:
                milestones.discard(m)
            log(f"=== {hit[-1]}% DONE: {i}/{len(games)} games, {written:,} rows updated ===")
        time.sleep(PAUSE)

    with conn.cursor() as cur:
        cur.execute("SELECT game_year, COUNT(*), COUNT(play_id) FROM public.statcast_pitches "
                    "WHERE game_year >= 2024 GROUP BY 1 ORDER BY 1 LIMIT 10")
        log(f"\nUpdated {written:,} rows; {failed} games skipped. Coverage now (season, pitches, with play id):")
        for y, n, k in cur.fetchall():
            log(f"  {y} {n:,} {k:,} ({k * 100 / n:.1f}%)")
    conn.close()
    return 0


if __name__ == "__main__":
    sys.exit(main())
