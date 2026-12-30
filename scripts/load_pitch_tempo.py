"""
scripts/load_pitch_tempo.py

TABLE OWNERSHIP: the ONLY writer of public.pitch_tempo on GCP Cloud SQL (time of each pitch and the catcher).

Source (curl-verified 2026-12-23): https://statsapi.mlb.com/api/v1.1/game/{gamePk}/feed/live
  playEvents[] with isPitch carry startTime, endTime and pitchNumber. There is no catcher on a pitch, so it is
  followed from the boxscore's starting catcher through the substitution events. --verify checks that against
  Savant's fielder_2 and writes nothing.

Usage (venv-xsit has psycopg2):
  python3 scripts/load_pitch_tempo.py --seasons 2023-2026 --verify 12
  python3 scripts/load_pitch_tempo.py --seasons 2023-2026            # sample, 10s to abort, then upsert; skips games already loaded
  python3 scripts/load_pitch_tempo.py --recent 5 --yes               # nightly

Depends on: game_conditions (the list of finished games; load_game_conditions.py). Python 3.9 compatible.
"""
from __future__ import annotations

import argparse
import csv
import io
import os
import sys
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import date, timedelta
from pathlib import Path
from typing import Dict, List, Optional

import requests

ROOT = Path(__file__).resolve().parent.parent
try:
    from dotenv import load_dotenv
    load_dotenv(ROOT / ".env.local")
    load_dotenv(ROOT / ".env")
except ImportError:  # GitHub Actions sets env directly
    pass

DB_URL = os.environ.get("GCP_DATABASE_URL") or os.environ.get("GCP_CONTRACTS_DATABASE_URL") or os.environ.get("DATABASE_URL")
COLS = ["game_pk", "at_bat_number", "pitch_number", "pitcher_id", "catcher_id", "start_time", "end_time"]
MAX_CONCURRENT = 6  # the MLB Stats API resets connections above this


# only what parse() reads: about a tenth of the whole feed, and the same rows (checked 2026-12-23)
FIELDS = "liveData,boxscore,teams,home,away,players,person,id,allPositions,code,battingOrder,plays,allPlays,about,isTopInning,atBatIndex,matchup,pitcher,playEvents,details,eventType,position,player,isPitch,pitchNumber,startTime,endTime"


def get(url: str, **params) -> requests.Response:
    for attempt in range(4):
        try:
            r = requests.get(url, params=params or None, timeout=90)
            r.raise_for_status()
            return r
        except requests.RequestException:
            if attempt == 3:
                raise
            time.sleep(2 * (attempt + 1))


def parse(pk: int) -> List[tuple]:
    d = get(f"https://statsapi.mlb.com/api/v1.1/game/{pk}/feed/live", fields=FIELDS).json()["liveData"]
    catcher: Dict[str, Optional[int]] = {"home": None, "away": None}
    for side in catcher:
        for p in d["boxscore"]["teams"][side]["players"].values():
            spots = p.get("allPositions") or []
            if spots and spots[0].get("code") == "2" and str(p.get("battingOrder", "")).endswith("00"):
                catcher[side] = p["person"]["id"]
    rows = []
    for play in d["plays"]["allPlays"]:
        field = "home" if play["about"]["isTopInning"] else "away"
        for e in play.get("playEvents", []):
            kind = (e.get("details") or {}).get("eventType")
            if kind in ("defensive_substitution", "defensive_switch") and (e.get("position") or {}).get("code") == "2":
                catcher[field] = e["player"]["id"]
            if e.get("isPitch"):
                rows.append((pk, play["atBatIndex"] + 1, e["pitchNumber"], play["matchup"]["pitcher"]["id"],
                             catcher[field], e.get("startTime"), e.get("endTime")))
    return list({r[:3]: r for r in rows}.values())


def connect():
    import psycopg2
    if not DB_URL:
        sys.exit("No Cloud SQL URL (GCP_DATABASE_URL / GCP_CONTRACTS_DATABASE_URL / DATABASE_URL)")
    return psycopg2.connect(DB_URL, connect_timeout=20)


def verify(games: List[int], n: int) -> None:
    step = max(1, len(games) // n)
    total = same = missing = 0
    for pk in games[::step][:n]:
        ours = {(r[1], r[2]): r for r in parse(pk)}
        text = get("https://baseballsavant.mlb.com/statcast_search/csv", all="true", type="details", game_pk=pk).content.decode("utf-8-sig")
        g_total = g_same = 0
        for row in csv.DictReader(io.StringIO(text)):
            r = ours.get((int(row["at_bat_number"]), int(row["pitch_number"])))
            if r is None or str(r[3]) != row["pitcher"]:
                missing += 1
                continue
            g_total += 1
            g_same += str(r[4]) == row["fielder_2"]
        total, same = total + g_total, same + g_same
        print(f"  game {pk}: catcher matches {g_same}/{g_total}", flush=True)
        time.sleep(1)
    print(f"catcher matches Savant on {same}/{total} pitches; {missing} Savant pitches had no matching pitch and pitcher")


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--seasons", help="e.g. 2023-2026")
    ap.add_argument("--recent", type=int, help="the last N days")
    ap.add_argument("--verify", type=int, metavar="GAMES", help="compare the catcher with Savant on this many games, write nothing")
    ap.add_argument("--yes", action="store_true", help="skip the abort window (cron)")
    a = ap.parse_args()

    if a.recent:
        where, args = "game_date >= %s", [date.today() - timedelta(days=a.recent)]
    elif a.seasons:
        lo, _, hi = a.seasons.partition("-")
        where, args = "season BETWEEN %s AND %s", [int(lo), int(hi or lo)]
    else:
        sys.exit("Give --seasons or --recent")

    conn = connect()
    with conn.cursor() as cur:
        cur.execute(f"SELECT game_pk FROM game_conditions WHERE {where} ORDER BY game_date DESC, game_pk DESC LIMIT 20000", args)
        games = [r[0] for r in cur.fetchall()]
    print(f"{len(games)} finished games")
    if not games:
        return
    if a.verify:
        conn.close()
        verify(games, a.verify)
        return

    print("5-row sample:")
    for row in parse(games[len(games) // 2])[::40][:5]:
        print("  " + ", ".join(f"{c}={v}" for c, v in zip(COLS, row)))
    if not a.yes:
        print("\nUpserting into Cloud SQL pitch_tempo in 10s. Ctrl-C to abort.", flush=True)
        time.sleep(10)

    from psycopg2.extras import execute_values
    with conn.cursor() as cur:
        cur.execute((ROOT / "scripts/sql/2026-12-23_pitch_tempo.sql").read_text())
        conn.commit()
        cur.execute("SELECT DISTINCT game_pk FROM pitch_tempo WHERE game_pk = ANY(%s)", (games,))
        done = {r[0] for r in cur.fetchall()} if not a.recent else set()
    todo = [g for g in games if g not in done]
    print(f"{len(done)} games already loaded, {len(todo)} to load", flush=True)

    sets = ", ".join(f"{c} = EXCLUDED.{c}" for c in COLS[3:])
    failed, written, mark = [], 0, 20
    with ThreadPoolExecutor(MAX_CONCURRENT) as pool, conn.cursor() as cur:
        jobs = {pool.submit(parse, g): g for g in todo}
        for i, job in enumerate(as_completed(jobs), 1):
            try:
                rows = job.result()
                if rows:
                    execute_values(cur, f"INSERT INTO pitch_tempo ({', '.join(COLS)}) VALUES %s "
                                        f"ON CONFLICT (game_pk, at_bat_number, pitch_number) DO UPDATE SET {sets}", rows, page_size=1000)
                    conn.commit()
                    written += len(rows)
                print(f"  {i}/{len(todo)} game {jobs[job]}: {len(rows)} pitches", flush=True)
            except Exception as e:  # keep going; failures are listed and a re-run picks them up
                conn.rollback()
                failed.append(jobs[job])
                print(f"  game {jobs[job]} FAILED: {type(e).__name__}: {e}", flush=True)
            if i * 100 >= mark * len(todo):
                print(f"MILESTONE {mark}%: {i} games, {written} pitches, {len(failed)} failed", flush=True)
                mark += 20
        cur.execute("SELECT count(*), count(DISTINCT game_pk), count(catcher_id) FROM pitch_tempo")
        print("DONE. pitch_tempo rows, games, rows with a catcher:", cur.fetchone(), "failed:", failed, flush=True)
    conn.close()


if __name__ == "__main__":
    main()
