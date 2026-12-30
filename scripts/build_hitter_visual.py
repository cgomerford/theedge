"""
scripts/build_hitter_visual.py

TABLE OWNERSHIP: the ONLY writer of public.hitter_visual_season and public.hitter_visual_league on GCP Cloud SQL.
Read by src/lib/lab-profile/hitter-visual.ts (Batting Lab, Swing and Contact tabs).

Depends on: load_statcast_pitches.py (statcast_pitches) and load_pitch_swing.py (pitch_swing). Run after both.
Regular season only. A value that was not measured is null: never zero, never filled in.

Usage:
  python3 scripts/build_hitter_visual.py --seasons 2024 2025 2026 --dry-run   # builds, prints 5 rows and the checks, writes nothing
  python3 scripts/build_hitter_visual.py --seasons 2024 2025 2026             # the same, then 10s to abort, then upsert
  python3 scripts/build_hitter_visual.py --seasons 2026 --yes                 # nightly

Python 3.9 compatible.
"""
from __future__ import annotations

import argparse
import json
import math
import sys
import time
from collections import defaultdict
from pathlib import Path

from load_statcast_pitches import connect

SQL = Path(__file__).resolve().parent / "sql" / "2026-12-30_hitter_visual.sql"
FAMILY = {**dict.fromkeys(("FF", "SI", "FC", "FA"), 0), **dict.fromkeys(("SL", "ST", "CU", "KC", "SV", "CS", "KN"), 1),
          **dict.fromkeys(("CH", "FS", "FO", "SC"), 2)}            # 0 fastballs, 1 breaking, 2 offspeed, 3 other: as in hitter-swing.ts
FAM_KEYS = ("fb", "brk", "off")
MISSED = {"swinging_strike", "swinging_strike_blocked", "foul_tip", "missed_bunt", "bunt_foul_tip", "swinging_pitchout"}
LEAGUE_MIN, PITCH_MIN = 200, 25
FT_PER_UNIT = 2.495                                                # feet per step of Savant's hit coordinates
ZONE_X, BALL_R = 0.83, 0.121                                       # feet; with these edges 99.8% of pitches fall on the same side as Savant's own zone
MEASURES = ("bs", "fast", "len", "tilt", "aa", "ad", "depth")
CONTACT = ("miss", "hard", "barrel", "gb", "ev90")

QUERY = """
SELECT s.batter_id, p.stand, to_char(p.game_date::date, 'MM'), p.pitch_type, s.description, s.bat_speed, s.swing_length, s.attack_angle,
       s.attack_direction, s.swing_tilt, s.contact_y_in, p.plate_x, p.plate_z, p.sz_top, p.sz_bot,
       s.exit_velo, s.launch_angle, s.hc_x, s.hc_y, s.hit_distance, s.launch_speed_angle, s.bb_type, p.events, p.estimated_woba_using_speedangle
  FROM pitch_swing s
  JOIN statcast_pitches p ON p.game_pk = s.game_pk AND p.at_bat_number = s.at_bat_number AND p.pitch_number = s.pitch_number
 WHERE s.season = %s AND s.game_pk = ANY(%s) AND p.game_pk = ANY(%s) AND p.game_type = 'R' AND p.stand IN ('L', 'R')
"""
F = ("batter", "stand", "month", "pt", "desc", "bs", "len", "aa", "ad", "tilt", "depth", "px", "pz", "top", "bot",
     "ev", "la", "hx", "hy", "dist", "lsa", "bb", "event", "xw")
NUM = ("bs", "len", "aa", "ad", "tilt", "depth", "px", "pz", "top", "bot", "ev", "la", "hx", "hy", "dist", "xw")


def pctl(sorted_vals: list, q: float):
    """percentile_cont, the way Postgres and src/lib/lab-profile/competitive.ts do it."""
    if not sorted_vals:
        return None
    at = (len(sorted_vals) - 1) * q
    lo = math.floor(at)
    hi = min(lo + 1, len(sorted_vals) - 1)
    return sorted_vals[lo] + (sorted_vals[hi] - sorted_vals[lo]) * (at - lo)


def mean(vals, d: int):
    v = [x for x in vals if x is not None]
    return round(math.fsum(v) / len(v), d) if v else None                # fsum: the same answer whatever order the swings are read in


def ratio(a: int, b: int):
    return round(a / b, 4) if b else None


def averages(full: list) -> dict:
    return {"n": len(full), "bs": mean((r["bs"] for r in full), 2), "fast": ratio(sum(r["bs"] >= 75 for r in full), len(full)),
            "len": mean((r["len"] for r in full), 3), "tilt": mean((r["tilt"] for r in full), 2), "aa": mean((r["aa"] for r in full), 2),
            "ad": mean((r["ad"] for r in full), 2), "depth": mean((r["depth"] for r in full), 2)}


def bins(vals: list, width: int):
    """{lo, w, c}: counts from the first bin that holds anything to the last."""
    v = [math.floor(x / width) for x in vals if x is not None]
    if not v:
        return None
    lo, c = min(v), [0] * (max(v) - min(v) + 1)
    for x in v:
        c[x - lo] += 1
    return {"lo": lo * width, "w": width, "c": c, "mean": mean(vals, 2)}


def outcome(r: dict) -> int:
    """0 missed, 1 foul, 2 in play under 95 mph (or not tracked), 3 in play at 95+ mph."""
    if r["desc"] in MISSED:
        return 0
    if r["desc"] != "hit_into_play":
        return 1
    return 3 if r["ev"] is not None and r["ev"] >= 95 else 2


def depth_outcome(full: list):
    out = {}
    for r in full:
        if r["depth"] is not None:
            out.setdefault(math.floor(r["depth"] / 4) * 4, [0, 0, 0, 0])[outcome(r)] += 1
    return [[k, *out[k]] for k in sorted(out)]


def zone_box(r: dict):
    """(row, column) in the 5x5 grid, catcher's view: the middle 3x3 is the strike zone from his own top and bottom, the ring is everything outside it."""
    if None in (r["px"], r["pz"], r["top"], r["bot"]) or r["top"] <= r["bot"]:
        return None
    top, bot = r["top"] + BALL_R, r["bot"] - BALL_R
    cut = lambda f: 0 if f < 0 else 4 if f > 1 else 1 + min(int(f * 3), 2)
    return cut((top - r["pz"]) / (top - bot)), cut((r["px"] + ZONE_X) / (2 * ZONE_X))


def zone(rows: list) -> list:
    """25 boxes, top left first: [swings, misses, full swings, sum bat speed, sum swing length, balls in play, tracked, sum exit speed, with xwOBA, sum xwOBA]"""
    g = [[0] * 10 for _ in range(25)]
    for r in rows:
        at = zone_box(r)
        if at is None:
            continue
        b = g[at[0] * 5 + at[1]]
        b[0] += 1
        b[1] += r["desc"] in MISSED
        if r["full"]:
            b[2] += 1; b[3] += r["bs"]; b[4] += r["len"] or 0
        if r["desc"] == "hit_into_play":
            b[5] += 1
            if r["ev"] is not None:
                b[6] += 1; b[7] += r["ev"]
            if r["xw"] is not None:
                b[8] += 1; b[9] += r["xw"]
    return [[round(x, 2) for x in b] for b in g]


def build(rows: list) -> dict:
    """Every block for one hitter, season and side. `rows` = all his swings from that side, already marked full or not."""
    full = [r for r in rows if r["full"]]
    bip = [r for r in rows if r["desc"] == "hit_into_play"]
    by_month, by_pitch = defaultdict(list), defaultdict(list)
    for r in full:
        by_month[r["month"]].append(r)
        if r["pt"]:
            by_pitch[r["pt"]].append(r)
    fam = {"all": full, **{k: [r for r in full if r["fam"] == i] for i, k in enumerate(FAM_KEYS)}}
    launch = [[0, 0, 0.0] for _ in range(13)]                      # 10 degree bins from -50 to 80; anything steeper counts in the end bin
    n_la = 0
    for r in bip:
        if r["la"] is None:
            continue
        n_la += 1
        b = launch[min(max(math.floor(r["la"] / 10) + 5, 0), 12)]
        b[0] += 1
        if r["ev"] is not None:
            b[1] += 1; b[2] += r["ev"]
    # [spray angle (+ = right field), projected distance ft, launch angle, exit speed, home run, ground ball, distance to where it was fielded ft]
    balls = []
    for r in bip:
        spray = round(math.degrees(math.atan2(r["hx"] - 125.42, 198.27 - r["hy"])), 1) if r["hx"] is not None and r["hy"] is not None else None
        balls.append([spray, None if r["dist"] is None else round(r["dist"]), r["la"], r["ev"], int(r["event"] == "home_run"),
                      None if not r["bb"] else int(r["bb"] == "ground_ball"),
                      None if spray is None else round(FT_PER_UNIT * math.hypot(r["hx"] - 125.42, 198.27 - r["hy"]))])
    return {
        "averages": averages(full),
        "months": {m: averages(v) for m, v in sorted(by_month.items())},
        "by_pitch": {p: {k: a for k, a in averages(v).items() if k in ("n", "aa", "tilt", "depth")} for p, v in by_pitch.items()},
        "bat_speed_bins": {k: bins([r["bs"] for r in v], 1) for k, v in fam.items()},
        "depth_bins": {m: bins([r["depth"] for r in v], 2) for m, v in sorted(by_month.items())},
        "depth_outcome": {k: depth_outcome(v) for k, v in fam.items()},
        # [depth in, distance from the middle of the plate in inches (catcher's view, + = right), outcome, family]
        "swing_dots": [[round(r["depth"], 1), round(r["px"] * 12, 1), outcome(r), r["fam"]] for r in full if r["depth"] is not None and r["px"] is not None],
        "zone": zone(rows),
        "batted_balls": balls,
        "launch_bins": [[-50 + 10 * i, b[0], ratio(b[0], n_la), round(round(b[2], 1) / b[1], 1) if b[1] else None] for i, b in enumerate(launch)],
        "contact": contact_line(rows),
    }


def contact_line(rows: list) -> dict:
    """Hard-hit over every ball in play, barrels over tracked ones: the same rules as src/lib/lab-profile/stats.ts."""
    bip = [r for r in rows if r["desc"] == "hit_into_play"]
    ev = sorted(r["ev"] for r in bip if r["ev"] is not None)
    return {"swings": len(rows), "missN": sum(r["desc"] in MISSED for r in rows), "miss": ratio(sum(r["desc"] in MISSED for r in rows), len(rows)),
            "bip": len(bip), "tracked": len(ev), "hard": ratio(sum(v >= 95 for v in ev), len(bip)), "barrel": ratio(sum(r["lsa"] == 6 for r in bip), len(ev)) if any(r["lsa"] is not None for r in bip) else None,
            "gb": ratio(sum(r["bb"] == "ground_ball" for r in bip), len(bip)), "ev90": None if not ev else round(pctl(ev, 0.9), 1)}


BLOCKS = ("averages", "months", "by_pitch", "bat_speed_bins", "depth_bins", "depth_outcome", "swing_dots", "zone", "batted_balls", "launch_bins", "contact")


def season_rows(conn, season: int):
    """-> ({(batter, stand): blocks}, league averages, league by pitch)"""
    hitters = defaultdict(list)
    with conn.cursor() as cur:
        # A hundred games at a time, through the (game_pk, at_bat_number, pitch_number) index on both tables. One join over a whole season makes
        # Postgres read all of statcast_pitches (8 million rows, 2 GB), which ran past the five-minute limit on 2026-12-30.
        cur.execute("SELECT DISTINCT game_pk FROM pitch_swing WHERE season = %s ORDER BY 1", (season,))
        games = [g for (g,) in cur.fetchall()]
        for i in range(0, len(games), 100):
            part = games[i:i + 100]
            # Read ahead instead of one block at a time: the 2026 rows are scattered over the disk and took 13 minutes without this. This transaction only.
            cur.execute("SET LOCAL effective_io_concurrency = 64; SET LOCAL enable_indexscan = off")
            cur.execute(QUERY, (season, part, part))
            for t in cur:
                r = dict(zip(F, t))
                for k in NUM:
                    if r[k] is not None:
                        r[k] = float(r[k])
                r["fam"] = FAMILY.get(r["pt"], 3)
                hitters[r["batter"]].append(r)
            conn.commit()
    conn.commit()
    out, pool, pitch_pool = {}, defaultdict(list), defaultdict(list)
    for batter, rows in hitters.items():
        # One full-swing cut per hitter and season, both sides together, the way every other tab does it.
        cut = pctl(sorted(r["bs"] for r in rows if r["bs"] is not None), 0.1)
        for r in rows:
            r["full"] = r["bs"] is not None and (r["bs"] >= cut or (r["bs"] >= 60 and r["ev"] is not None and r["ev"] >= 90))
        full = [r for r in rows if r["full"]]
        if len(full) >= LEAGUE_MIN:
            a = averages(full)
            for k in MEASURES:
                if a[k] is not None:
                    pool[k].append(a[k])
            c = contact_line(rows)
            for k in CONTACT:
                if c[k] is not None:
                    pool[k].append(c[k])
            pool["n"].append(1)
        types = defaultdict(list)
        for r in full:
            types[r["pt"]].append(r)
        for p, v in types.items():
            if p and len(v) >= PITCH_MIN:
                pitch_pool[p].append(averages(v))
        for side in ("L", "R"):
            mine = [r for r in rows if r["stand"] == side]
            if mine:
                out[(batter, side)] = build(mine)
    mid = lambda v, q: None if not v else round(pctl(sorted(v), q), 3)
    league = {"hitters": len(pool["n"]), **{k: {"p10": mid(pool[k], .1), "p50": mid(pool[k], .5), "p90": mid(pool[k], .9)} for k in MEASURES + CONTACT}}
    by_pitch = {p: {"hitters": len(v), **{k: mid([a[k] for a in v if a[k] is not None], .5) for k in ("aa", "tilt", "depth")}} for p, v in pitch_pool.items() if len(v) >= 10}
    return out, league, by_pitch


def spray_shares(b: dict, side: str):
    a = [x[0] if side == "L" else -x[0] for x in b["batted_balls"] if x[0] is not None]
    return [round(100 * sum(f(x) for x in a) / len(a)) for f in (lambda x: x < -15, lambda x: abs(x) <= 15, lambda x: x > 15)] if a else None


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--seasons", type=int, nargs="+", required=True)
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--yes", action="store_true", help="skip the abort window (cron)")
    ap.add_argument("--show", type=int, nargs="*", default=[547180])
    a = ap.parse_args()
    conn = connect()
    built = {}
    for s in a.seasons:
        t = time.time()
        built[s] = season_rows(conn, s)
        rows, lg, _ = built[s]
        print(f"{s}: {len(rows)} hitter-sides, league pool {lg['hitters']} hitters, {time.time() - t:.0f}s", flush=True)
        if not rows:                                               # before opening day there is nothing to build
            print(f"{s}: no regular-season swings stored yet, skipped", flush=True)
            del built[s]
            continue
        located = sum(x[0] is not None for b in rows.values() for x in b["batted_balls"])
        balls = sum(len(b["batted_balls"]) for b in rows.values())
        print(f"  balls in play {balls}, with a hit location {located}", flush=True)
        if located < 0.95 * balls and not a.dry_run:
            sys.exit(f"{s}: hit locations are missing. Run load_pitch_swing.py --seasons {s} first. Nothing written.")
        for batter in a.show:
            for side in "LR":
                b = rows.get((batter, side))
                if b:
                    v, c = b["averages"], b["contact"]
                    print(f"  {batter} {side}: full swings {v['n']} | bat speed {v['bs']} tilt {v['tilt']} attack {v['aa']} length {v['len']} depth {v['depth']} 75+ {v['fast']}"
                          f" | in play {c['bip']} opp/center/pull {spray_shares(b, side)} missed {c['miss']} hard {c['hard']} barrel {c['barrel']} gb {c['gb']} ev90 {c['ev90']}", flush=True)
    a.seasons = [s for s in a.seasons if s in built]
    if not a.seasons:
        return
    first = a.seasons[-1]
    print("5 sample rows:")
    for (batter, side), b in list(built[first][0].items())[:5]:
        print(f"  {first} {batter} {side} averages={json.dumps(b['averages'])} contact={json.dumps(b['contact'])}")
    if a.dry_run:
        return
    if not a.yes:
        print("\nUpserting into Cloud SQL hitter_visual_season and hitter_visual_league in 10s. Ctrl-C to abort.", flush=True)
        time.sleep(10)
    from psycopg2.extras import execute_values
    with conn.cursor() as cur:
        cur.execute(SQL.read_text())
    conn.commit()
    todo = [(s, batter, side, *(json.dumps(b[k], separators=(",", ":")) for k in BLOCKS)) for s in a.seasons for (batter, side), b in built[s][0].items()]
    done, mark = 0, 20
    for i in range(0, len(todo), 100):
        with conn.cursor() as cur:
            execute_values(cur, f"INSERT INTO hitter_visual_season (season, batter_id, stand, {', '.join(BLOCKS)}) VALUES %s ON CONFLICT (season, batter_id, stand) "
                                f"DO UPDATE SET {', '.join(f'{k} = EXCLUDED.{k}' for k in BLOCKS)}, updated_at = now()", todo[i:i + 100])
        conn.commit()
        done += len(todo[i:i + 100])
        while done * 100 >= mark * len(todo) and mark <= 100:
            print(f"MILESTONE {mark}%: {done} rows", flush=True)
            mark += 20
    with conn.cursor() as cur:
        for s in a.seasons:
            cur.execute("INSERT INTO hitter_visual_league (season, averages, by_pitch) VALUES (%s, %s, %s) ON CONFLICT (season) DO UPDATE SET "
                        "averages = EXCLUDED.averages, by_pitch = EXCLUDED.by_pitch, updated_at = now()", (s, json.dumps(built[s][1]), json.dumps(built[s][2])))
        conn.commit()
        cur.execute("SELECT season, count(*), count(*) FILTER (WHERE (averages->>'n')::int >= 200), pg_size_pretty(sum(pg_column_size(h.*))) FROM hitter_visual_season h GROUP BY 1 ORDER BY 1")
        print("DONE. season, rows, sides with 200+ full swings, stored size:", cur.fetchall(), flush=True)
    conn.close()


if __name__ == "__main__":
    main()
