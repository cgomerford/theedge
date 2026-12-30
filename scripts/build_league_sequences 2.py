#!/usr/bin/env python3
"""
scripts/build_league_sequences.py

Fills league_pitch_seq and league_seq_days (scripts/sql/create_league_pitch_seq_gcp.sql) in GCP Cloud SQL: every MLB regular-season pitch in
thrown order, with its 17-zone, result, count, flight and batted-ball detail. The Sequencing Lab's at-bat builder reads it.

TABLE OWNERSHIP: this script is the SINGLE writer of league_pitch_seq, league_seq_days and league_batter_groups (recomputed from
league_pitch_seq at the end of every run).

Source: Baseball Savant's public statcast_search CSV, one game day per request (fetch and 17-zone placement shared with
scripts/build_league_zone17.py, so both tables use the same zones). Each day is written in ONE transaction with its day record; days already
recorded are skipped; --rebuild clears the season first. Re-inserting a pitch that exists is ignored (ON CONFLICT DO NOTHING).
Result classes match src/lib/sequencing-lab/sequence.ts: B ball (hit by pitch included), C called strike, W swinging strike (foul tips
included), F foul, XH in play a hit, XO in play an out; anything else O.

Depends on: nothing of ours. Nightly at 11:15 UTC, after the zone job's slot.

Usage:
  python3 scripts/build_league_sequences.py --season 2026 [--start ...] [--end ...] [--rebuild] [--dry-run] [--yes] [--workers 4]
Needs: pip install requests python-dotenv psycopg2-binary
"""

from __future__ import annotations

import argparse
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from typing import Dict, List, Optional, Tuple

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_league_zone17 import DB_URL, NOT_A_PITCH, fetch_day, num, zone_of  # noqa: E402  (same fetch, same zones)

BALLS = {"ball", "blocked_ball", "pitchout", "automatic_ball", "intent_ball", "hit_by_pitch"}
CALLED = {"called_strike", "automatic_strike"}
WHIFFS = {"swinging_strike", "swinging_strike_blocked", "foul_tip", "missed_bunt"}
FOULS = {"foul", "foul_bunt", "bunt_foul_tip", "foul_pitchout"}
HITS = {"single", "double", "triple", "home_run"}
TRAJ = ("vx0", "vy0", "vz0", "ax", "ay", "az", "release_pos_y", "release_pos_x", "release_pos_z")
COLS = ("season", "game_pk", "ab", "pn", "game_date", "pitcher", "batter", "pitcher_name", "p_throws", "stand", "balls", "strikes",
        "pitch_type", "zone", "res", "events", "speed", "plate_x", "plate_z", "pfx_x", "pfx_z", "traj",
        "launch_speed", "launch_angle", "bb_type", "hc_x", "hc_y", "woba_value", "woba_denom", "xwoba",
        "next_type", "next_zone", "next_res", "ab_events", "ab_woba", "ab_den", "ab_xwoba", "ab_len")


def res_of(desc: str, ev: str) -> str:
    if desc in BALLS: return "B"
    if desc in CALLED: return "C"
    if desc in WHIFFS: return "W"
    if desc in FOULS: return "F"
    if desc.startswith("hit_into_play"): return "XH" if ev in HITS else "XO"
    return "O"


def rows_of(season: int, d: date, raw: List[Dict[str, str]]) -> List[tuple]:
    out: Dict[Tuple[int, int, int], tuple] = {}
    for r in raw:
        pt, hand, stand = r.get("pitch_type") or "", r.get("p_throws") or "", r.get("stand") or ""
        if not pt or pt in NOT_A_PITCH or hand not in ("L", "R") or stand not in ("L", "R"):
            continue
        g, ab, pn = num(r.get("game_pk", "")), num(r.get("at_bat_number", "")), num(r.get("pitch_number", ""))
        p, b = num(r.get("pitcher", "")), num(r.get("batter", ""))
        balls, strikes = num(r.get("balls", "")), num(r.get("strikes", ""))
        if None in (g, ab, pn, p, b, balls, strikes) or not (0 <= balls <= 3 and 0 <= strikes <= 2):
            continue
        key = (int(g), int(ab), int(pn))
        if key in out:
            continue
        px, pz = num(r.get("plate_x", "")), num(r.get("plate_z", ""))
        tr = [num(r.get(k, "")) for k in TRAJ]
        desc, ev = r.get("description") or "", r.get("events") or ""
        wd = num(r.get("woba_denom", ""))
        out[key] = (
            season, key[0], key[1], key[2], d, int(p), int(b), r.get("player_name") or None, hand, stand, int(balls), int(strikes),
            pt, zone_of(px, pz) if px is not None and pz is not None else None, res_of(desc, ev), ev or None,
            num(r.get("release_speed", "")), px, pz, num(r.get("pfx_x", "")), num(r.get("pfx_z", "")),
            [round(x, 4) for x in tr] if all(x is not None for x in tr) else None,
            num(r.get("launch_speed", "")), num(r.get("launch_angle", "")), r.get("bb_type") or None,
            num(r.get("hc_x", "")), num(r.get("hc_y", "")),
            num(r.get("woba_value", "")), int(wd) if wd is not None else None, num(r.get("estimated_woba_using_speedangle", "")),
        )
    # Each pitch also carries its at-bat's next pitch and how the at-bat ended, so the builder never joins (see the SQL file).
    by_ab: Dict[Tuple[int, int], List[tuple]] = {}
    for k, v in out.items():
        by_ab.setdefault((k[0], k[1]), []).append(v)
    rows: List[tuple] = []
    for pitches in by_ab.values():
        pitches.sort(key=lambda t: t[3])
        last = next((t for t in reversed(pitches) if t[15]), None)
        if last is not None:
            woba, den, xw = last[27], last[28], last[29]   # woba_value, woba_denom, xwoba (positions follow COLS)
            ab = (last[15], woba if den else None, den, (xw if last[14] in ("XH", "XO") and xw is not None else woba) if den else None)
        else:
            ab = (None, None, None, None)
        for i, t in enumerate(pitches):
            nx = pitches[i + 1] if i + 1 < len(pitches) and pitches[i + 1][3] == t[3] + 1 else None
            rows.append(t + ((nx[12], nx[13], nx[14]) if nx else (None, None, None)) + ab + (len(pitches),))
    return rows


GROUPS_SQL = """
DELETE FROM league_batter_groups WHERE season = %(s)s;
WITH pa AS (
  SELECT batter, events, bb_type, hc_x, hc_y, stand FROM league_pitch_seq WHERE season = %(s)s AND events IS NOT NULL
), line AS (
  SELECT batter, COUNT(*) AS pa,
    COUNT(*) FILTER (WHERE events IN ('single','double','triple','home_run')) AS h,
    COUNT(*) FILTER (WHERE events IN ('walk','intent_walk')) AS bb,
    COUNT(*) FILTER (WHERE events = 'hit_by_pitch') AS hbp,
    COUNT(*) FILTER (WHERE events IN ('sac_fly','sac_fly_double_play')) AS sf,
    COUNT(*) FILTER (WHERE events IN ('sac_bunt','sac_bunt_double_play','catcher_interf','truncated_pa')) AS other,
    SUM(CASE events WHEN 'single' THEN 1 WHEN 'double' THEN 2 WHEN 'triple' THEN 3 WHEN 'home_run' THEN 4 ELSE 0 END) AS tb,
    COUNT(*) FILTER (WHERE bb_type IS NOT NULL) AS bbt, COUNT(*) FILTER (WHERE bb_type = 'ground_ball') AS gb,
    COUNT(*) FILTER (WHERE hc_x IS NOT NULL AND hc_y IS NOT NULL AND bb_type IS NOT NULL) AS spr,
    COUNT(*) FILTER (WHERE hc_x IS NOT NULL AND hc_y IS NOT NULL AND bb_type IS NOT NULL AND
      (CASE WHEN stand = 'R' THEN -1 ELSE 1 END) * degrees(atan2(hc_x - 125.42, 198.27 - hc_y)) > 15) AS pull
  FROM pa GROUP BY batter
), ch AS (
  SELECT batter, COUNT(*) AS outside, COUNT(*) FILTER (WHERE res IN ('W','F','XH','XO')) AS sw
  FROM league_pitch_seq WHERE season = %(s)s AND zone IS NOT NULL AND zone NOT LIKE 'z_' GROUP BY batter
), r AS (
  SELECT l.batter, l.pa,
    CASE WHEN l.pa - l.bb - l.hbp - l.sf - l.other > 0 AND l.pa - l.other > 0
      THEN (l.h + l.bb + l.hbp)::real / (l.pa - l.other) + l.tb::real / (l.pa - l.bb - l.hbp - l.sf - l.other) END AS ops,
    CASE WHEN l.bbt >= 100 THEN l.gb::real / l.bbt END AS gb_pct,
    CASE WHEN l.spr >= 100 THEN l.pull::real / l.spr END AS pull_pct,
    CASE WHEN c.outside >= 300 THEN c.sw::real / c.outside END AS chase_pct
  FROM line l LEFT JOIN ch c USING (batter)
)
INSERT INTO league_batter_groups (season, batter, pa, ops, gb_pct, pull_pct, chase_pct, ops_grp, gb_grp, pull_grp, chase_grp)
SELECT %(s)s, batter, pa, ops, gb_pct, pull_pct, chase_pct,
  CASE WHEN pa >= 150 AND ops IS NOT NULL THEN CASE WHEN ops >= 0.8 THEN 'hi' ELSE 'lo' END END,
  CASE WHEN gb_pct IS NOT NULL THEN (ARRAY['lo','mid','hi'])[ntile(3) OVER (PARTITION BY gb_pct IS NOT NULL ORDER BY gb_pct)] END,
  CASE WHEN pull_pct IS NOT NULL THEN (ARRAY['lo','mid','hi'])[ntile(3) OVER (PARTITION BY pull_pct IS NOT NULL ORDER BY pull_pct)] END,
  CASE WHEN chase_pct IS NOT NULL THEN (ARRAY['lo','mid','hi'])[ntile(3) OVER (PARTITION BY chase_pct IS NOT NULL ORDER BY chase_pct)] END
FROM r;
"""


def write_groups(conn, season: int) -> None:
    with conn:
        with conn.cursor() as cur:
            cur.execute(GROUPS_SQL, {"s": season})
            cur.execute("SELECT COUNT(*), COUNT(ops_grp), COUNT(*) FILTER (WHERE ops_grp = 'hi'), COUNT(gb_grp), COUNT(pull_grp), COUNT(chase_grp) "
                        "FROM league_batter_groups WHERE season = %s", (season,))
            n, o, hi, g, p, c = cur.fetchone()
    print(f"league_batter_groups: {n} hitters; OPS groups {o} ({hi} at .800+), ground-ball {g}, pull {p}, chase {c}.")


INSERT = f"INSERT INTO league_pitch_seq ({', '.join(COLS)}) VALUES %s ON CONFLICT (season, game_pk, ab, pn) DO NOTHING"


def write_day(conn, season: int, d: date, rows: List[tuple]) -> None:
    from psycopg2.extras import execute_values
    with conn:
        with conn.cursor() as cur:
            if rows:
                execute_values(cur, INSERT, rows, page_size=1000)
            cur.execute("INSERT INTO league_seq_days (season, game_date, pitches) VALUES (%s, %s, %s)", (season, d, len(rows)))


def main() -> None:
    import psycopg2
    ap = argparse.ArgumentParser()
    ap.add_argument("--season", type=int, required=True)
    ap.add_argument("--start")
    ap.add_argument("--end")
    ap.add_argument("--rebuild", action="store_true")
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--yes", action="store_true")
    ap.add_argument("--workers", type=int, default=4)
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
            sys.exit("[build_league_sequences] No Cloud SQL URL (GCP_DATABASE_URL / GCP_CONTRACTS_DATABASE_URL / DATABASE_URL).")
        conn = psycopg2.connect(DB_URL)
        if a.rebuild:
            if not a.yes:
                print(f"--- Clearing season {a.season} from league_pitch_seq and league_seq_days in 5 seconds. Ctrl+C to abort. ---")
                time.sleep(5)
            with conn:
                with conn.cursor() as cur:
                    cur.execute("DELETE FROM league_pitch_seq WHERE season = %s", (a.season,))
                    cur.execute("DELETE FROM league_seq_days WHERE season = %s", (a.season,))
        with conn.cursor() as cur:
            cur.execute("SELECT game_date FROM league_seq_days WHERE season = %s LIMIT 400", (a.season,))
            done = {r[0] for r in cur.fetchall()}

    days = [start + timedelta(days=i) for i in range((end - start).days + 1)]
    todo = [d for d in days if d not in done]
    print(f"[build_league_sequences] season {a.season}: {len(days)} days in range, {len(done)} already loaded, {len(todo)} to fetch.")
    warned, total, t0 = False, 0, time.time()
    with ThreadPoolExecutor(max_workers=max(1, min(6, a.workers))) as pool:
        for i, (d, rows) in enumerate(pool.map(lambda d: (d, rows_of(a.season, d, fetch_day(a.season, d))), todo)):
            if rows and (a.dry_run or not warned):
                print(f"\n{d}: {len(rows):,} pitches. First 5:")
                for r in rows[:5]:
                    print("  ", {k: v for k, v in zip(COLS, r) if k != "traj"})
                if a.dry_run:
                    print("Dry run: nothing written.")
                    pool.shutdown(wait=False, cancel_futures=True)
                    return
                if not a.yes:
                    print("--- Writing to Cloud SQL in 5 seconds. Ctrl+C to abort. ---")
                    time.sleep(5)
                warned = True
            if not a.dry_run:
                # Cloud SQL sometimes drops a long-lived connection; the day's transaction rolled back, so reconnect and write the day again (3 tries).
                for attempt in range(3):
                    try:
                        write_day(conn, a.season, d, rows)
                        break
                    except (psycopg2.OperationalError, psycopg2.InterfaceError) as e:
                        if attempt == 2:
                            raise
                        print(f"  [build_league_sequences] connection lost on {d} ({e.__class__.__name__}); reconnecting", flush=True)
                        try:
                            conn.close()
                        except Exception:
                            pass
                        time.sleep(5)
                        conn = psycopg2.connect(DB_URL)
            total += len(rows)
            if rows or (i + 1) % 20 == 0:
                print(f"  {d}: {len(rows):,} pitches ({i + 1}/{len(todo)}, {total:,} so far, {time.time() - t0:.0f}s)", flush=True)
    if a.dry_run:
        print("Dry run: no day in range had games. Nothing written.")
        return
    with conn.cursor() as cur:
        cur.execute("SELECT COUNT(*) FROM league_pitch_seq WHERE season = %s", (a.season,))
        n = cur.fetchone()[0]
        cur.execute("SELECT COALESCE(SUM(pitches), 0)::bigint FROM league_seq_days WHERE season = %s", (a.season,))
        pn = cur.fetchone()[0]
    print(f"Done. Season {a.season}: {n:,} pitches stored; day log {pn:,}{'' if n == pn else '  <-- MISMATCH, run with --rebuild'}.")
    write_groups(conn, a.season)
    conn.close()


if __name__ == "__main__":
    main()
