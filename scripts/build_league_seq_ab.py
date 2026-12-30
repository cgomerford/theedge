"""
scripts/build_league_seq_ab.py

TABLE OWNERSHIP: the ONLY writer of public.league_seq_ab (GCP Cloud SQL), and of src/lib/lab-profile/seq-baseline.json.

Reads statcast_pitches (regular season), game_conditions and batter_contact_profile. One row per plate appearance with every
pitch coded, the situation and the hitter's type that season. The JSON holds what usually happens from each count, in each
situation, which the Sequencing tab compares a sequence with.

Usage:
  python3 scripts/build_league_seq_ab.py --seasons 2024 2025 2026 --dry-run
  python3 scripts/build_league_seq_ab.py --seasons 2024 2025 2026          # sample, 10s to abort, then upsert

Hitter types use the whole season's numbers (100+ PA). Depends on: load_statcast_pitches, load_game_conditions.
Python 3.9 compatible.
"""
from __future__ import annotations

import argparse
import json
import time
from collections import defaultdict

from load_pitch_tempo import ROOT, connect

TYPES = ["FF", "SI", "FC", "SL", "ST", "CU", "KC", "CH", "FS", "SV", "KN", "FO", "SC", "EP", "CS", "FA"]  # index + 1; 0 = other
RESULT = {"ball": 0, "blocked_ball": 0, "automatic_ball": 0, "pitchout": 0, "intent_ball": 0,
          "called_strike": 1, "automatic_strike": 1,
          "swinging_strike": 2, "swinging_strike_blocked": 2, "foul_tip": 2, "missed_bunt": 2,
          "foul": 3, "foul_bunt": 3, "bunt_foul_tip": 3, "foul_pitchout": 3, "hit_by_pitch": 6}
HITS = {"single", "double", "triple", "home_run"}
COLS = ["season", "game_pk", "ab", "pitcher", "batter", "stand", "p_throws", "inning", "outs", "risp", "bases_empty",
        "roof_closed", "temp_f", "wind", "hitter", "outcome", "woba", "woba_den", "seq", "states"]
BATCH = 100
BASELINE = ROOT / "src/lib/lab-profile/seq-baseline.json"


def outcome_of(event: str) -> int:
    if event.startswith("strikeout"):
        return 1
    if event in ("walk", "intent_walk"):
        return 2
    if event == "home_run":
        return 4
    if event in HITS:
        return 3
    if "out" in event or event in ("grounded_into_double_play", "double_play", "triple_play", "sac_fly", "sac_bunt", "fielders_choice"):
        return 0
    return 5


def hitter_flags(cur, season: int, abs_) -> dict:
    """{batter: bits} from that season's own plate appearances, plus pull share from batter_contact_profile."""
    s = defaultdict(lambda: defaultdict(int))
    for a in abs_:
        e, b = a["event"], s[a["batter"]]
        b["pa"] += 1
        b["h"] += e in HITS
        b["tb"] += {"single": 1, "double": 2, "triple": 3, "home_run": 4}.get(e, 0)
        b["hr"] += e == "home_run"
        b["bb"] += e in ("walk", "intent_walk")
        b["hbp"] += e == "hit_by_pitch"
        b["sf"] += e.startswith("sac_fly")
        b["noab"] += e in ("walk", "intent_walk", "hit_by_pitch", "catcher_interf") or e.startswith("sac_")
        b["bbe"] += a["bb_type"] is not None
        b["gb"] += a["bb_type"] == "ground_ball"
    cur.execute("SELECT batter_id, (pull_gb + pull_air)::float / NULLIF(n_bbe, 0) FROM batter_contact_profile "
                "WHERE season = %s AND period = 'season' AND batter_id > 0", (season,))
    pull = {int(i): v for i, v in cur.fetchall() if v is not None}
    regular = {i: v for i, v in s.items() if v["pa"] >= 100}

    def top_third(values: dict) -> float:
        ordered = sorted(values.values())
        return ordered[int(len(ordered) * 2 / 3)]

    gb = {i: v["gb"] / v["bbe"] for i, v in regular.items() if v["bbe"]}
    hr = {i: v["hr"] / v["pa"] for i, v in regular.items()}
    pl = {i: pull[i] for i in regular if i in pull}
    cut_gb, cut_hr, cut_pull = top_third(gb), top_third(hr), top_third(pl)
    flags = {}
    for i, v in regular.items():
        ab = v["pa"] - v["noab"]
        obp_den = ab + v["bb"] + v["hbp"] + v["sf"]
        ops = (v["h"] + v["bb"] + v["hbp"]) / obp_den + v["tb"] / ab if ab and obp_den else 0
        flags[i] = ((1 if gb.get(i, 0) >= cut_gb else 0) | (2 if pl.get(i, 0) >= cut_pull else 0)
                    | (4 if ops >= 0.8 else 0) | (8 if hr[i] >= cut_hr else 0))
    print(f"  hitter types: {len(regular)} hitters with 100+ PA; cuts GB {cut_gb:.3f}, pull {cut_pull:.3f}, HR/PA {cut_hr:.3f}", flush=True)
    return flags


def read_season(db, season: int):
    cur = db.cursor()
    cur.execute("SELECT game_pk, roof_type, sky, temp_f, wind_mph, wind_dir FROM game_conditions WHERE season = %s AND game_type = 'R'", (season,))
    games = {}
    for pk, roof, sky, temp, mph, wdir in cur.fetchall():
        closed = roof == "Dome" or (sky or "") in ("Dome", "Roof Closed")
        d = (wdir or "").lower()
        wind = 0 if closed or (mph or 0) < 8 else 1 if d.startswith("out") else -1 if d.startswith("in ") else 0
        games[pk] = (closed, temp, wind)

    stream = db.cursor(name=f"seq{season}")
    stream.itersize = 20000
    stream.execute("SELECT game_pk, at_bat_number, pitch_number, pitcher, batter, stand, p_throws, inning, outs_when_up, "
                   "on_1b, on_2b, on_3b, pitch_type, zone, description, events, balls, strikes, woba_value, woba_denom, bb_type "
                   "FROM statcast_pitches WHERE game_year = %s AND game_type = 'R'", (season,))
    by_ab = defaultdict(dict)
    for n, r in enumerate(stream, 1):
        by_ab[(r[0], r[1])][r[2]] = r
        if n % 150000 == 0:
            print(f"  {season}: read {n:,} pitches", flush=True)
    stream.close()

    abs_, skipped = [], 0
    for (pk, ab), pitches in by_ab.items():
        order = sorted(pitches)
        first, last = pitches[order[0]], pitches[order[-1]]
        event = last[15]
        if not event or order != list(range(1, len(order) + 1)) or len(order) > 20 or pk not in games or not first[5] or not first[6]:
            skipped += 1
            continue
        seq, states = [], []
        for n in order:
            p = pitches[n]
            t = TYPES.index(p[12]) + 1 if p[12] in TYPES else 0
            res = RESULT.get(p[14], (5 if p[15] in HITS else 4) if p[14] == "hit_into_play" else 0)
            code = (t * 15 + int(p[13] or 0)) * 8 + res
            seq.append(code)
            states.append((min(int(p[16] or 0), 3) * 3 + min(int(p[17] or 0), 2)) * 10000 + code)
        bb_types = [pitches[n][20] for n in order if pitches[n][20]]
        abs_.append({"season": season, "game_pk": pk, "ab": ab, "pitcher": first[3], "batter": first[4], "stand": first[5],
                     "p_throws": first[6], "inning": first[7], "outs": first[8], "risp": bool(first[10] or first[11]),
                     "bases_empty": not (first[9] or first[10] or first[11]), "cond": games[pk], "event": event,
                     "outcome": outcome_of(event), "woba": float(last[18]) if last[18] is not None else None,
                     "woba_den": int(last[19] or 0), "seq": seq, "states": states, "bb_type": bb_types[-1] if bb_types else None})
    print(f"  {season}: {len(abs_):,} plate appearances, {skipped:,} skipped (unfinished, gaps or no conditions)", flush=True)
    flags = hitter_flags(cur, season, abs_)
    for a in abs_:
        a["roof_closed"], a["temp_f"], a["wind"] = a.pop("cond")
        a["hitter"] = flags.get(a["batter"], 0)
    return abs_


def situations(a: dict):
    """The same keys the app's query uses (src/lib/lab-profile/sequence.ts)."""
    h, inn, t = a["hitter"], a["inning"] or 0, a["temp_f"]
    checks = {"all": True, "inn13": 1 <= inn <= 3, "inn46": 4 <= inn <= 6, "inn7": inn >= 7, "risp": a["risp"], "empty": a["bases_empty"],
              "outs2": a["outs"] == 2, "roof": bool(a["roof_closed"]), "hot": t is not None and t >= 80 and not a["roof_closed"],
              "cold": t is not None and t < 60 and not a["roof_closed"], "windout": a["wind"] == 1, "windin": a["wind"] == -1,
              "gb": bool(h & 1), "pull": bool(h & 2), "ops": bool(h & 4), "hr": bool(h & 8)}
    return [k for k, on in checks.items() if on]


def add_baseline(base: dict, a: dict) -> None:
    """[PA, wOBA PA, wOBA sum, strikeouts, walks, hits incl HR, home runs] for every count this PA went through."""
    counts = {s // 10000 for s in a["states"]}
    add = (1, a["woba_den"], (a["woba"] or 0) * a["woba_den"], a["outcome"] == 1, a["outcome"] == 2, a["outcome"] in (3, 4), a["outcome"] == 4)
    for k in situations(a):
        for c in counts:
            row = base[f"{a['season']}|{a['stand']}{a['p_throws']}|{c}|{k}"]
            for i, v in enumerate(add):
                row[i] += v


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--seasons", nargs="+", type=int, required=True)
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--yes", action="store_true")
    args = ap.parse_args()
    db = connect()
    base = defaultdict(lambda: [0] * 7)
    if BASELINE.exists():  # keep seasons not being rebuilt
        for k, v in json.loads(BASELINE.read_text()).items():
            if int(k.split("|")[0]) not in args.seasons:
                base[k] = v
    rows = []
    for season in args.seasons:
        for a in read_season(db, season):
            add_baseline(base, a)
            rows.append(tuple(a[c] for c in COLS))
    db.rollback()

    print(f"\n{len(rows):,} rows to write. 5-row sample:")
    for r in rows[:5]:
        print("  ", dict(zip(COLS, r)))
    if args.dry_run:
        print("Dry run: nothing written.")
        return
    if not args.yes:
        print("Writing in 10 seconds. Ctrl-C to abort.", flush=True)
        time.sleep(10)

    from psycopg2.extras import execute_values
    cur = db.cursor()
    cur.execute((ROOT / "scripts/sql/2026-12-24_league_seq_ab.sql").read_text())
    db.commit()
    sql = (f"INSERT INTO league_seq_ab ({','.join(COLS)}) VALUES %s ON CONFLICT (game_pk, ab) DO UPDATE SET "
           + ",".join(f"{c}=EXCLUDED.{c}" for c in COLS if c not in ("game_pk", "ab")))
    total, mark = len(rows), 20
    for i in range(0, total, BATCH):
        execute_values(cur, sql, rows[i:i + BATCH], page_size=BATCH)
        db.commit()
        done = min(i + BATCH, total)
        print(f"  batch {i // BATCH + 1}: {done:,}/{total:,}", flush=True)
        while mark <= 100 and done * 100 >= total * mark:
            print(f"MILESTONE {mark}% written ({done:,} rows)", flush=True)
            mark += 20
    BASELINE.write_text(json.dumps(base, separators=(",", ":")))
    cur.execute("ANALYZE league_seq_ab")
    cur.execute("SELECT season, count(*) FROM league_seq_ab GROUP BY 1 ORDER BY 1")
    print("VERIFY rows in table by season:", cur.fetchall())
    db.commit()


if __name__ == "__main__":
    main()
