"""
scripts/load_statcast_pitches.py

TABLE OWNERSHIP: the ONLY writer of public.statcast_pitches (Ask the Stats), on GCP Cloud SQL,
EXCEPT the play_id column, which only scripts/backfill_statcast_play_ids.py writes (this loader never lists it).
(scripts/load_ask_stats_gcp.mjs keeps players + games only; its old demo seed is gone.)
pfx_x / pfx_z (movement, feet) added 2026-12-18 for the Event Explorer; needs
scripts/sql/2026-12-18_statcast_pitches_video_movement.sql applied first.

What it does
  Pulls Baseball Savant pitch-by-pitch data ONE DAY AT A TIME (regular season + postseason) and
  upserts every pitch on its Savant identity (game_pk, at_bat_number, pitch_number), so a re-run
  never double-counts.

Source (curl-verified 2026-12-10, not assumed):
  https://baseballsavant.mlb.com/statcast_search/csv?all=true&type=details&player_type=pitcher
      &hfGT=R|F|D|L|W|&hfSea=YYYY|&game_date_gt=D&game_date_lt=D
  - first header carries a UTF-8 BOM (stripped with utf-8-sig)
  - Savant labels Arizona 'AZ'; our games table and team lookup use 'ARI', so it is mapped here.
    Oakland already comes back as 'ATH' for every season, 2015 included.
  Season windows: https://statsapi.mlb.com/api/v1/seasons/YYYY?sportId=1
      regularSeasonStartDate .. postSeasonEndDate (so off-season days are never requested)

Cache: one gzip CSV per finished day in ~/.cache/x9lab/statcast_days (outside iCloud Drive),
only the columns we store. A re-run reads finished days from disk. A cached day that lacks a column
we now store (e.g. pfx_x, added later) is re-downloaded, because the upsert writes every column and
would otherwise overwrite stored values with NULL.

Usage (venv-xsit has requests, python-dotenv, psycopg2):
  venv-xsit/bin/python scripts/load_statcast_pitches.py --seasons 2015-2026 --backfill
  venv-xsit/bin/python scripts/load_statcast_pitches.py --recent 3 --yes        # nightly cron
  venv-xsit/bin/python scripts/load_statcast_pitches.py --start 2023-04-01 --end 2023-04-07 --dry-run

  --backfill  drops the secondary indexes before writing and rebuilds them at the end
              (millions of inserts into 8 indexes on a db-f1-micro is far slower than one rebuild).
              Ask the Stats is slow while they are missing.

Depends on: nothing upstream in our crons (Savant + MLB Stats API only).
Python 3.9 compatible.
"""
from __future__ import annotations

import argparse
import csv
import gzip
import io
import os
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from typing import Dict, List, Optional, Tuple

import requests

try:
    from dotenv import load_dotenv
    ROOT = Path(__file__).resolve().parent.parent
    load_dotenv(ROOT / ".env.local")
    load_dotenv(ROOT / ".env")
except ImportError:  # GitHub Actions sets env directly
    pass

DB_URL = os.environ.get("GCP_DATABASE_URL") or os.environ.get("GCP_CONTRACTS_DATABASE_URL") or os.environ.get("DATABASE_URL")
SAVANT = ("https://baseballsavant.mlb.com/statcast_search/csv?all=true&type=details&player_type=pitcher"
          "&hfGT=R%7CF%7CD%7CL%7CW%7C&hfSea={season}%7C&game_date_gt={d}&game_date_lt={d}")
SEASONS_API = "https://statsapi.mlb.com/api/v1/seasons/{season}?sportId=1"
CACHE = Path(os.path.expanduser("~/.cache/x9lab/statcast_days"))
WORKERS = 4
GAME_TYPES = {"R", "F", "D", "L", "W"}
TEAM_FIX = {"AZ": "ARI"}

# (db column, savant column, kind)  kind: i=int, f=float, s=text
FIELDS: List[Tuple[str, str, str]] = [
    ("game_pk", "game_pk", "i"), ("game_date", "game_date", "s"), ("game_year", "game_year", "i"),
    ("game_type", "game_type", "s"), ("home_team", "home_team", "s"), ("away_team", "away_team", "s"),
    ("inning", "inning", "i"), ("inning_topbot", "inning_topbot", "s"),
    ("at_bat_number", "at_bat_number", "i"), ("pitch_number", "pitch_number", "i"),
    ("batter", "batter", "i"), ("pitcher", "pitcher", "i"), ("stand", "stand", "s"), ("p_throws", "p_throws", "s"),
    ("balls", "balls", "i"), ("strikes", "strikes", "i"), ("outs_when_up", "outs_when_up", "i"),
    ("on_1b", "on_1b", "i"), ("on_2b", "on_2b", "i"), ("on_3b", "on_3b", "i"),
    ("pitch_type", "pitch_type", "s"), ("release_speed", "release_speed", "f"),
    ("events", "events", "s"), ("description", "description", "s"), ("bb_type", "bb_type", "s"),
    ("zone", "zone", "i"), ("plate_x", "plate_x", "f"), ("plate_z", "plate_z", "f"),
    ("sz_top", "sz_top", "f"), ("sz_bot", "sz_bot", "f"),
    ("launch_speed", "launch_speed", "f"), ("launch_angle", "launch_angle", "f"),
    ("estimated_woba_using_speedangle", "estimated_woba_using_speedangle", "f"),
    ("woba_value", "woba_value", "f"), ("woba_denom", "woba_denom", "i"), ("delta_run_exp", "delta_run_exp", "f"),
    ("pfx_x", "pfx_x", "f"), ("pfx_z", "pfx_z", "f"),
]
DB_COLS = [f[0] for f in FIELDS]
SAV_COLS = [f[1] for f in FIELDS]
REQUIRED = ("game_pk", "game_date", "game_year", "home_team", "away_team", "inning", "inning_topbot",
            "at_bat_number", "pitch_number", "batter", "pitcher")

# Secondary indexes dropped/rebuilt by --backfill (the UNIQUE key always stays: the upsert needs it).
SECONDARY_INDEXES = {
    "idx_statcast_pitches_batter_year": "(batter, game_year)",
    "idx_statcast_pitches_pitcher_year": "(pitcher, game_year)",
    "idx_statcast_pitches_batting_team_year": "(batting_team, game_year)",
    "idx_statcast_pitches_fielding_team_year": "(fielding_team, game_year)",
    "idx_statcast_pitches_count_outs": "(balls, strikes, outs_when_up)",
    "idx_statcast_pitches_game_pk": "(game_pk)",
    "idx_statcast_pitches_type_year": "(pitch_type, game_year)",
}


def log(msg: str) -> None:
    print(msg, flush=True)


def conv(v: Optional[str], kind: str):
    if v is None:
        return None
    v = v.strip()
    if v == "" or v.lower() in ("null", "na", "nan"):
        return None
    if kind == "s":
        return v
    try:
        x = float(v)
    except ValueError:
        return None
    if x != x or x in (float("inf"), float("-inf")):
        return None
    return int(x) if kind == "i" else x


def season_window(season: int) -> Tuple[date, date]:
    r = requests.get(SEASONS_API.format(season=season), timeout=30)
    r.raise_for_status()
    s = r.json()["seasons"][0]
    start = s.get("regularSeasonStartDate")
    end = s.get("postSeasonEndDate") or s.get("regularSeasonEndDate")
    if not start or not end:
        raise RuntimeError(f"MLB Stats API gave no season dates for {season}: {s}")
    return date.fromisoformat(start), date.fromisoformat(end)


def fetch_day_raw(d: date) -> List[Dict[str, str]]:
    url = SAVANT.format(season=d.year, d=d.isoformat())
    for attempt in range(5):
        try:
            r = requests.get(url, timeout=180, headers={"User-Agent": "x9lab-statcast-loader/1.0"})
            if r.status_code == 200:
                text = r.content.decode("utf-8-sig")          # strips the BOM on the first header
                if not text.strip() or text.lstrip().startswith("<"):
                    return []
                return list(csv.DictReader(io.StringIO(text)))
            log(f"  {d}: HTTP {r.status_code}, retry {attempt + 1}")
        except requests.RequestException as e:
            log(f"  {d}: {str(e)[:80]}, retry {attempt + 1}")
        time.sleep(6 * (attempt + 1))
    raise RuntimeError(f"Savant refused {d} five times; stopping so no day is silently skipped")


def fetch_day(d: date, today: date) -> List[Dict[str, str]]:
    """Cached for days at least 3 days old (Savant corrects recent days)."""
    path = CACHE / f"{d.isoformat()}.csv.gz"
    if path.exists():
        with gzip.open(path, "rt", encoding="utf-8", newline="") as fh:
            reader = csv.DictReader(fh)
            if set(SAV_COLS) <= set(reader.fieldnames or []):
                return list(reader)
        # cached before a column was added: fall through and re-download the day
    raw = fetch_day_raw(d)
    rows = [{c: r.get(c, "") for c in SAV_COLS} for r in raw]
    if (today - d).days >= 3:
        CACHE.mkdir(parents=True, exist_ok=True)
        tmp = path.with_suffix(".tmp")
        with gzip.open(tmp, "wt", encoding="utf-8", newline="") as fh:
            w = csv.DictWriter(fh, fieldnames=SAV_COLS)
            w.writeheader()
            w.writerows(rows)
        tmp.replace(path)
    return rows


def to_tuples(rows: List[Dict[str, str]]) -> Tuple[List[tuple], int, int]:
    """Returns (tuples, skipped_missing_key, skipped_other_game_type). De-duplicated on the pitch key."""
    out: Dict[Tuple[int, int, int], tuple] = {}
    missing = other = 0
    for r in rows:
        rec = {db: conv(r.get(sav), kind) for db, sav, kind in FIELDS}
        if rec["game_type"] not in GAME_TYPES:
            other += 1
            continue
        if any(rec[k] is None for k in REQUIRED):
            missing += 1
            continue
        rec["home_team"] = TEAM_FIX.get(rec["home_team"], rec["home_team"])
        rec["away_team"] = TEAM_FIX.get(rec["away_team"], rec["away_team"])
        out[(rec["game_pk"], rec["at_bat_number"], rec["pitch_number"])] = tuple(rec[c] for c in DB_COLS)
    return list(out.values()), missing, other


def connect():
    """TCP keepalives + a statement timeout, so a connection the Cloud SQL proxy drops
    raises an error in minutes instead of leaving the loader waiting forever (2026-12-10)."""
    import psycopg2
    return psycopg2.connect(DB_URL, connect_timeout=30, keepalives=1, keepalives_idle=30,
                            keepalives_interval=10, keepalives_count=3,
                            options="-c statement_timeout=300000")


def upsert_with_retry(conn, tuples: List[tuple], d: date):
    """Writes one day; on a dropped connection, reconnects and rewrites that same day
    (safe: the upsert key means a rewrite never double-counts). Returns the live connection."""
    import psycopg2
    for attempt in range(5):
        try:
            upsert(conn, tuples)
            return conn
        except (psycopg2.OperationalError, psycopg2.InterfaceError) as e:
            log(f"  {d}: database connection lost ({str(e).strip()[:80]}), reconnect {attempt + 1}")
            try:
                conn.close()
            except Exception:
                pass
            time.sleep(10 * (attempt + 1))
            conn = connect()
    raise RuntimeError(f"Could not write {d} after 5 reconnects; stopping")


def upsert(conn, tuples: List[tuple]) -> None:
    from psycopg2.extras import execute_values
    cols = ", ".join(DB_COLS)
    updates = ", ".join(f"{c} = EXCLUDED.{c}" for c in DB_COLS if c not in ("game_pk", "at_bat_number", "pitch_number"))
    sql = (f"INSERT INTO public.statcast_pitches ({cols}) VALUES %s "
           f"ON CONFLICT (game_pk, at_bat_number, pitch_number) DO UPDATE SET {updates}, updated_at = now()")
    with conn.cursor() as cur:
        execute_values(cur, sql, tuples, page_size=1000)
    conn.commit()


def drop_indexes(conn) -> None:
    with conn.cursor() as cur:
        for name in SECONDARY_INDEXES:
            cur.execute(f"DROP INDEX IF EXISTS public.{name}")
    conn.commit()
    log(f"Dropped {len(SECONDARY_INDEXES)} secondary indexes for the backfill.")


def build_indexes(conn) -> None:
    with conn.cursor() as cur:
        for name, cols in SECONDARY_INDEXES.items():
            t = time.time()
            cur.execute(f"CREATE INDEX IF NOT EXISTS {name} ON public.statcast_pitches {cols}")
            conn.commit()
            log(f"  built {name} in {time.time() - t:.0f}s")
        cur.execute("ANALYZE public.statcast_pitches")
    conn.commit()


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--seasons", help="e.g. 2015-2026 or 2023")
    ap.add_argument("--start")
    ap.add_argument("--end")
    ap.add_argument("--recent", type=int, help="re-pull the last N days (nightly cron)")
    ap.add_argument("--backfill", action="store_true", help="drop secondary indexes, rebuild at the end")
    ap.add_argument("--dry-run", action="store_true", help="fetch + parse, write nothing")
    ap.add_argument("--resume-from", help="skip days before this date (after an interrupted run)")
    ap.add_argument("--yes", action="store_true", help="skip the 10s abort window (cron)")
    a = ap.parse_args()

    today = datetime.now(timezone.utc).date()
    days: List[date] = []
    if a.recent:
        days = [today - timedelta(days=i) for i in range(a.recent, 0, -1)]
    elif a.start and a.end:
        d, end = date.fromisoformat(a.start), date.fromisoformat(a.end)
        while d <= end:
            days.append(d)
            d += timedelta(days=1)
    elif a.seasons:
        lo, _, hi = a.seasons.partition("-")
        for season in range(int(lo), int(hi or lo) + 1):
            s, e = season_window(season)
            e = min(e, today - timedelta(days=1))
            log(f"Season {season}: {s} .. {e}")
            d = s
            while d <= e:
                days.append(d)
                d += timedelta(days=1)
    else:
        ap.error("give --seasons, --start/--end, or --recent")

    if a.resume_from:
        days = [d for d in days if d >= date.fromisoformat(a.resume_from)]
    if not days:
        log("No days to load.")
        return 0
    if not DB_URL and not a.dry_run:
        log("[load_statcast_pitches] No GCP_DATABASE_URL / GCP_CONTRACTS_DATABASE_URL / DATABASE_URL set")
        return 1

    log(f"Days to load: {len(days)} ({days[0]} .. {days[-1]}), {WORKERS} Savant fetches at a time, writes in date order.")

    conn = None
    if not a.dry_run:
        conn = connect()

    total = missing_all = other_all = 0
    milestones = {20, 40, 60, 80, 100}
    sampled = False
    started = time.time()
    try:
        with ThreadPoolExecutor(max_workers=WORKERS) as pool:
            # Fetch at most LOOKAHEAD days ahead of the writer (the first run queued every day at once,
            # so downloads raced a year ahead while the writer sat on a dead connection).
            LOOKAHEAD = WORKERS * 4
            futures: Dict[int, object] = {}
            for i, d in enumerate(days, start=1):
                for j in range(i, min(i + LOOKAHEAD, len(days) + 1)):
                    if j not in futures:
                        futures[j] = pool.submit(fetch_day, days[j - 1], today)
                tuples, missing, other = to_tuples(futures.pop(i).result())
                missing_all += missing
                other_all += other

                if tuples and not sampled:
                    sampled = True
                    log("\nSanity sample (first 5 rows, key columns):")
                    show = ("game_date", "game_type", "home_team", "away_team", "at_bat_number", "pitch_number",
                            "batter", "pitcher", "balls", "strikes", "pitch_type", "release_speed", "pfx_x", "pfx_z", "events")
                    idx = [DB_COLS.index(c) for c in show]
                    log("  " + " | ".join(show))
                    for t in tuples[:5]:
                        log("  " + " | ".join(str(t[j]) for j in idx))
                    if not a.dry_run and not a.yes:
                        log("\nWriting in 10s. Ctrl-C to abort.")
                        time.sleep(10)
                    if a.backfill and conn is not None:
                        drop_indexes(conn)

                if tuples and conn is not None:
                    conn = upsert_with_retry(conn, tuples, d)
                total += len(tuples)

                pct = i * 100 // len(days)
                mins = (time.time() - started) / 60
                log(f"[{d}] {len(tuples):>5,} pitches · running total {total:,} · day {i}/{len(days)} · {pct}% · {mins:.1f} min")
                hit = [m for m in sorted(milestones) if pct >= m]
                if hit:
                    for m in hit:
                        milestones.discard(m)
                    log(f"=== {hit[-1]}% DONE: {i}/{len(days)} days, {total:,} pitches, {mins:.1f} min ===")

        if a.backfill and conn is not None:
            log("\nRebuilding secondary indexes...")
            build_indexes(conn)
    finally:
        log(f"\nParsed {total:,} pitches. Skipped {missing_all:,} rows missing a key field, {other_all:,} non-MLB-game rows.")
        if conn is not None:
            try:
                conn.rollback()   # clears a failed transaction so the count below still runs
            except Exception:
                conn = connect()
            with conn.cursor() as cur:
                cur.execute("SELECT game_year, game_type, COUNT(*) FROM public.statcast_pitches "
                            "GROUP BY 1, 2 ORDER BY 1, 2 LIMIT 200")
                log("Table now holds (season, game type, pitches):")
                for y, gt, n in cur.fetchall():
                    log(f"  {y} {gt} {n:,}")
            conn.close()
    return 0


if __name__ == "__main__":
    sys.exit(main())
