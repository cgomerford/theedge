"""
scripts/load_abs_challenges.py

TABLE OWNERSHIP: the ONLY writer of public.abs_challenges on GCP Cloud SQL.

Source (curl-verified 2026-12-23): /api/v1.1/game/{gamePk}/feed/live. A challenged pitch carries reviewDetails with reviewType "MJ";
when it ended the plate appearance the review sits on the play instead. ABS judges the ball at the MIDDLE of the plate, so the
crossing point is worked out there from the flight path (the feed's pX/pZ are at the front). --dry-run checks the rows against
each game's own challenge totals and against the geometry, and writes nothing.

Usage:
  python3 scripts/load_abs_challenges.py --season 2026 --dry-run
  python3 scripts/load_abs_challenges.py --season 2026            # sample, 10s to abort, then upsert
  python3 scripts/load_abs_challenges.py --season 2026 --recent 5 --yes   # nightly

Depends on: game_conditions (the list of finished games). Python 3.9 compatible.
"""
from __future__ import annotations

import argparse
import math
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import date, timedelta
from typing import List, Optional, Tuple

from load_pitch_tempo import MAX_CONCURRENT, ROOT, connect, get

COLS = ["game_pk", "at_bat_number", "pitch_number", "season", "pitcher_id", "batter_id", "challenger_id", "challenger_role",
        "final_strike", "overturned", "x_mid", "z_mid", "sz_top", "sz_bot", "edge_in"]
HALF_PLATE, BALL, MID_Y = 8.5, 1.45, 8.5 / 12


def mid_plate(c: dict) -> Optional[Tuple[float, float]]:
    try:
        t = (-c["vY0"] - math.sqrt(c["vY0"] ** 2 - 2 * c["aY"] * (c["y0"] - MID_Y))) / c["aY"]
        return ((c["x0"] + c["vX0"] * t + c["aX"] * t * t / 2) * 12, (c["z0"] + c["vZ0"] * t + c["aZ"] * t * t / 2) * 12)
    except (KeyError, ValueError, ZeroDivisionError):
        return None


def edge(x: float, z: float, top: float, bot: float) -> float:
    """Inches from the ball's edge to the zone: positive outside, negative inside."""
    dx, dz = abs(x) - HALF_PLATE, max(bot - z, z - top)
    d = math.hypot(max(dx, 0), max(dz, 0)) if dx > 0 or dz > 0 else max(dx, dz)
    return d - BALL


def parse(pk: int, season: int):
    d = get(f"https://statsapi.mlb.com/api/v1.1/game/{pk}/feed/live").json()
    rows = []
    for play in d["liveData"]["plays"]["allPlays"]:
        pitches = [e for e in play.get("playEvents", []) if e.get("isPitch")]
        if not pitches:
            continue
        on_play = play.get("reviewDetails") or {}
        for i, e in enumerate(pitches):
            r = e.get("reviewDetails") or {}
            if r.get("reviewType") != "MJ":
                if i != len(pitches) - 1 or on_play.get("reviewType") != "MJ":
                    continue
                r = on_play
            pd = e.get("pitchData") or {}
            at = mid_plate(pd.get("coordinates") or {})
            top, bot = pd.get("strikeZoneTop"), pd.get("strikeZoneBottom")
            call = (e.get("details") or {}).get("code")
            if call not in ("C", "B", "*B"):
                continue  # only a called ball or strike can be challenged
            m = play["matchup"]
            who = (r.get("player") or {}).get("id")
            role = "pitcher" if who == m["pitcher"]["id"] else "batter" if who == m["batter"]["id"] else "catcher" if who else None
            x, z = at if at else (None, None)
            top, bot = (top * 12 if top else None), (bot * 12 if bot else None)
            rows.append((pk, play["atBatIndex"] + 1, e["pitchNumber"], season, m["pitcher"]["id"], m["batter"]["id"], who, role,
                         call == "C", bool(r.get("isOverturned")), x, z, top, bot,
                         edge(x, z, top, bot) if at and top and bot else None))
    info = d["gameData"].get("absChallenges") or {}
    official = sum((info.get(s) or {}).get(k, 0) for s in ("away", "home") for k in ("usedSuccessful", "usedFailed"))
    return rows, official


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--season", type=int, required=True)
    ap.add_argument("--recent", type=int, help="only the last N days")
    ap.add_argument("--dry-run", action="store_true", help="check 40 games, write nothing")
    ap.add_argument("--yes", action="store_true", help="skip the abort window (cron)")
    a = ap.parse_args()

    conn = connect()
    with conn.cursor() as cur:
        cur.execute("SELECT game_pk FROM game_conditions WHERE season = %s AND game_date >= %s ORDER BY game_date DESC, game_pk LIMIT 4000",
                    (a.season, date.today() - timedelta(days=a.recent) if a.recent else date(a.season, 1, 1)))
        games = [r[0] for r in cur.fetchall()]
    print(f"{len(games)} finished games", flush=True)
    if not games:
        return

    if a.dry_run:
        conn.close()
        sample = games[:: max(1, len(games) // 40)][:40]
        rows, same = [], 0
        for pk in sample:
            got, official = parse(pk, a.season)
            rows += got
            same += len(got) == official
            if len(got) != official:
                print(f"  game {pk}: found {len(got)}, game says {official}")
        judged = [r for r in rows if r[14] is not None]
        agree = sum((r[14] <= 0) == r[8] for r in judged)
        near = [r for r in judged if (r[14] <= 0) != r[8]]
        print(f"{same}/{len(sample)} games match their own challenge totals; {len(rows)} challenges")
        print(f"geometry agrees with the call that stood on {agree}/{len(judged)}; the rest are {sorted(round(abs(r[14]), 2) for r in near)} inches from the edge")
        for row in rows[:: max(1, len(rows) // 5)][:5]:
            print("  " + ", ".join(f"{c}={round(v, 2) if isinstance(v, float) else v}" for c, v in zip(COLS, row)))
        return

    from psycopg2.extras import execute_values
    print("5-row sample:")
    for row in parse(games[0], a.season)[0][:5]:
        print("  " + ", ".join(f"{c}={v}" for c, v in zip(COLS, row)))
    if not a.yes:
        print("\nUpserting into Cloud SQL abs_challenges in 10s. Ctrl-C to abort.", flush=True)
        time.sleep(10)
    with conn.cursor() as cur:
        cur.execute((ROOT / "scripts/sql/2026-12-23_abs_challenges.sql").read_text())
        conn.commit()
    sets = ", ".join(f"{c} = EXCLUDED.{c}" for c in COLS[3:])
    failed, written, mark = [], 0, 20
    with ThreadPoolExecutor(MAX_CONCURRENT) as pool, conn.cursor() as cur:
        jobs = {pool.submit(parse, g, a.season): g for g in games}
        for i, job in enumerate(as_completed(jobs), 1):
            try:
                rows = job.result()[0]
                if rows:
                    execute_values(cur, f"INSERT INTO abs_challenges ({', '.join(COLS)}) VALUES %s "
                                        f"ON CONFLICT (game_pk, at_bat_number, pitch_number) DO UPDATE SET {sets}", rows, page_size=200)
                    conn.commit()
                    written += len(rows)
            except Exception as e:
                conn.rollback()
                failed.append(jobs[job])
                print(f"  game {jobs[job]} FAILED: {type(e).__name__}: {e}", flush=True)
            if i * 100 >= mark * len(games):
                print(f"MILESTONE {mark}%: {i} games, {written} challenges, {len(failed)} failed", flush=True)
                mark += 20
        cur.execute("SELECT count(*), count(DISTINCT game_pk), count(*) FILTER (WHERE overturned) FROM abs_challenges")
        print("DONE. abs_challenges rows, games, overturned:", cur.fetchone(), "failed:", failed, flush=True)
    conn.close()


if __name__ == "__main__":
    main()
