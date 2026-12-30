#!/usr/bin/env python3
"""
scripts/build_bullpen.py

Fills bullpen_apps, bullpen_pas, bullpen_people and bullpen_days (scripts/sql/create_bullpen_gcp.sql) in GCP Cloud SQL for the Bullpen Lab: every club's
pitchers in pitching order for every regular-season game, with the inning, outs and score when each came in, his line, decisions, inherited
runners, and the batting side of the first 3 batters he faced.

TABLE OWNERSHIP: this script is the SINGLE writer of bullpen_apps, bullpen_pas, bullpen_people and bullpen_days.
bullpen_pas: one row per plate appearance (inning, outs, runners, score, lineup spot), joinable to league_pitch_seq on (season, game_pk, ab).

Source: the MLB Stats API (box score + play-by-play per game), only through pipeline/adapters/mlb_stats_api.py (CLAUDE.md 10.2).
A game day is loaded only when every game on it is final, in ONE transaction with its bullpen_days row (its games' rows are replaced, so a
re-run is safe). Days already in bullpen_days are skipped; --rebuild clears the season first.

lineup_same: the share of the opponent's 9 starters who would bat on the pitcher's side against his hand (switch hitters never do). It is the
"lineup alone" baseline the lab sets each reliever's first 3 batters against.

Depends on: nothing of ours. Nightly at 11:30 UTC, after the last West Coast game of the previous day is final.

Usage:
  python3 scripts/build_bullpen.py --season 2026 [--start 2026-03-26] [--end 2026-09-28] [--rebuild] [--dry-run] [--yes]
Without --yes it prints a 5-row sample and waits 5 seconds (Ctrl+C aborts) before the first write.
Needs: pip install python-dotenv psycopg2-binary
"""

from __future__ import annotations

import argparse
import os
import sys
import time
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from typing import Dict, List, Optional, Set

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from pipeline.adapters.base import GamePitchingLog, Person  # noqa: E402
from pipeline.adapters.mlb_stats_api import MlbStatsApiAdapter  # noqa: E402

try:
    from dotenv import load_dotenv
    load_dotenv(ROOT / ".env.local")
    load_dotenv(ROOT / ".env")
except ImportError:
    pass

DB_URL = os.environ.get("GCP_DATABASE_URL") or os.environ.get("GCP_CONTRACTS_DATABASE_URL") or os.environ.get("DATABASE_URL")

APP_COLS = ("season", "game_pk", "team", "seq", "game_date", "team_id", "opp", "player_id", "is_start", "inn", "outs_in", "margin",
            "ir", "irs", "r", "er", "outs", "h", "bb", "k", "bf", "w", "l", "sv", "hld", "bs", "hand", "faced", "lineup_same",
            "team_runs", "opp_runs", "pitches")
PA_COLS = ("season", "game_pk", "ab", "game_date", "team", "team_id", "pitcher", "batter", "inning", "outs_before", "bases", "margin",
           "spot", "stand", "p_throws", "event", "runs")


def lineup_same(lineup: List[int], hand: str, people: Dict[int, Person]) -> Optional[float]:
    sides = [people[b].bats for b in lineup if b in people and people[b].bats in ("L", "R", "S")]
    if not sides or hand not in ("L", "R"):
        return None
    return round(sum(1 for s in sides if s == hand) / len(sides), 4)


def rows_for(season: int, logs: List[GamePitchingLog], people: Dict[int, Person]) -> List[tuple]:
    out = []
    for g in logs:
        for c in g.clubs:
            for a in c.appearances:
                out.append((season, g.game_pk, c.team, a.seq, g.game_date, c.team_id, c.opp, a.player_id, a.is_start, a.inn, a.outs_in,
                            a.margin, a.ir, a.irs, a.r, a.er, a.outs, a.h, a.bb, a.k, a.bf, a.w, a.l, a.sv, a.hld, a.bs, a.hand or "R",
                            a.faced_sides, lineup_same(c.opp_lineup, a.hand, people), c.runs, c.opp_runs, a.pitches))
    return out


def connect():
    """Connection with TCP keepalives and a 2-minute statement timeout, so a dead proxy link errors out instead of hanging."""
    import psycopg2
    return psycopg2.connect(DB_URL, connect_timeout=20, keepalives=1, keepalives_idle=30, keepalives_interval=10, keepalives_count=3,
                            options="-c statement_timeout=120000")


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--season", type=int, default=datetime.now(timezone.utc).year)
    ap.add_argument("--start", help="YYYY-MM-DD (default March 1)")
    ap.add_argument("--end", help="YYYY-MM-DD (default yesterday, UTC)")
    ap.add_argument("--rebuild", action="store_true", help="clear the season and load it again")
    ap.add_argument("--dry-run", action="store_true", help="fetch the first day with final games, print a sample, write nothing")
    ap.add_argument("--yes", action="store_true", help="skip the 5-second abort window")
    a = ap.parse_args()

    start = date.fromisoformat(a.start) if a.start else date(a.season, 3, 1)
    end = date.fromisoformat(a.end) if a.end else min(date(a.season, 11, 30), (datetime.now(timezone.utc) - timedelta(days=1)).date())
    api = MlbStatsApiAdapter()

    conn = None
    done: Set[date] = set()
    if not a.dry_run:
        if not DB_URL:
            print("[build_bullpen] No GCP_DATABASE_URL / GCP_CONTRACTS_DATABASE_URL / DATABASE_URL set.", file=sys.stderr)
            sys.exit(1)
        import psycopg2
        from psycopg2.extras import execute_values
        conn = connect()
        with conn, conn.cursor() as cur:
            if a.rebuild:
                print(f"--- Clearing season {a.season} from bullpen_apps / bullpen_pas / bullpen_people / bullpen_days in 5 seconds. Ctrl+C to abort. ---")
                time.sleep(5)
                for t in ("bullpen_apps", "bullpen_pas", "bullpen_people", "bullpen_days"):
                    cur.execute(f"DELETE FROM {t} WHERE season = %s", (a.season,))
            cur.execute("SELECT game_date FROM bullpen_days WHERE season = %s", (a.season,))
            done = {r[0] for r in cur.fetchall()}

    sched = api.regular_season_games(a.season, start, end)
    by_day: Dict[date, list] = defaultdict(list)
    for s in sched:
        by_day[s.game_date].append(s)
    days = [d for d in sorted(by_day) if d not in done]
    print(f"[build_bullpen] season {a.season}: {len(by_day)} game days in range, {len(done)} already loaded, {len(days)} to do")

    warned = a.yes
    loaded_days = loaded_rows = 0
    known_people: Set[int] = set()
    for d in days:
        games = by_day[d]
        if not all(g.final for g in games):
            print(f"  {d}: not every game is final yet, skipped (it loads on a later run)")
            continue
        with ThreadPoolExecutor(6) as ex:
            logs = list(ex.map(lambda g: api.game_pitching_log(g.game_pk, g.game_date), games))
        ids: Set[int] = set()
        for g in logs:
            for c in g.clubs:
                ids.update(c.opp_lineup)
                ids.update(x.player_id for x in c.appearances)
        people = api.people(ids)
        rows = rows_for(a.season, logs, people)
        if not rows:
            print(f"  {d}: no pitching rows, skipped")
            continue

        if a.dry_run or not warned:
            print(f"--- Sample from {d} ({len(games)} games, {len(rows)} rows) ---")
            for r in rows[:5]:
                print("   ", dict(zip(APP_COLS, r)))
            pas = [x for g in logs for x in g.pas][:3]
            for x in pas:
                print("    PA", x)
            if a.dry_run:
                print("[build_bullpen] Dry run: nothing written.")
                return
            print("--- Writing to Cloud SQL in 5 seconds. Ctrl+C to abort. ---")
            time.sleep(5)
            warned = True

        pitchers = {x.player_id for g in logs for c in g.clubs for x in c.appearances}
        new_people = [(a.season, p.player_id, p.name, p.primary_pos, p.throws) for pid, p in people.items() if pid in pitchers and pid not in known_people]
        # One transaction per day. If the connection drops (the Cloud SQL proxy resets idle or long links), reconnect and redo the
        # whole day: the transaction rolled back, and the DELETEs make the retry safe. Keepalives + a statement timeout stop a hang.
        for attempt in range(4):
            try:
                with conn, conn.cursor() as cur:  # one transaction per day
                    cur.execute("DELETE FROM bullpen_apps WHERE season = %s AND game_pk = ANY(%s)", (a.season, [g.game_pk for g in logs]))
                    execute_values(cur, f"INSERT INTO bullpen_apps ({', '.join(APP_COLS)}) VALUES %s", rows)
                    cur.execute("DELETE FROM bullpen_pas WHERE season = %s AND game_pk = ANY(%s)", (a.season, [g.game_pk for g in logs]))
                    pa_rows = [(a.season, g.game_pk, x.ab, g.game_date, x.team, x.team_id, x.pitcher, x.batter, x.inning, x.outs_before, x.bases, x.margin,
                                x.spot, x.stand or None, x.p_throws or None, x.event, x.runs) for g in logs for x in g.pas]
                    if pa_rows:
                        execute_values(cur, f"INSERT INTO bullpen_pas ({', '.join(PA_COLS)}) VALUES %s ON CONFLICT DO NOTHING", pa_rows)
                    if new_people:
                        execute_values(cur, "INSERT INTO bullpen_people (season, player_id, name, primary_pos, throws) VALUES %s "
                                            "ON CONFLICT (season, player_id) DO UPDATE SET name = EXCLUDED.name, primary_pos = EXCLUDED.primary_pos, throws = EXCLUDED.throws",
                                       new_people)
                    cur.execute("INSERT INTO bullpen_days (season, game_date, games) VALUES (%s, %s, %s) "
                                "ON CONFLICT (season, game_date) DO UPDATE SET games = EXCLUDED.games, loaded_at = now()", (a.season, d, len(games)))
                break
            except (psycopg2.OperationalError, psycopg2.InterfaceError) as e:
                print(f"[build_bullpen] {d}: connection lost ({str(e).strip()[:80]}); reconnecting, try {attempt + 2} of 5")
                try:
                    conn.close()
                except Exception:
                    pass
                time.sleep(5 * (attempt + 1))
                conn = connect()
        else:
            raise SystemExit(f"[build_bullpen] {d}: gave up after 5 tries")
        known_people.update(p[1] for p in new_people)
        loaded_days += 1
        loaded_rows += len(rows)
        if loaded_days % 20 == 0:
            print(f"  ... {loaded_days}/{len(days)} days, {loaded_rows} rows")

    if conn is not None:
        with conn, conn.cursor() as cur:
            cur.execute("SELECT count(*), count(DISTINCT game_pk), count(DISTINCT team) FROM bullpen_apps WHERE season = %s", (a.season,))
            n, g, t = cur.fetchone()
        conn.close()
        print(f"[build_bullpen] Done: {loaded_days} days, {loaded_rows} rows this run. Season {a.season} now holds {n} rows, {g} games, {t} clubs.")


if __name__ == "__main__":
    main()
