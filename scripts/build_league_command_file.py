"""
Writes src/lib/lab-profile/league-command.json: for each pitch type, the spread across pitchers of typical miss, zone and area shares.
Reads Cloud SQL statcast_pitches only; writes only that file. Definitions repeat src/components/lab-profile/locationMath.ts.
Usage: venv-xsit/bin/python3 scripts/build_league_command_file.py --season 2026   (needs a re-run as a season goes on)
"""
from __future__ import annotations

import argparse
import json
import math
from collections import defaultdict
from statistics import median

from load_pitch_tempo import ROOT, connect

HALF_W, BALL, MIN_SPOT, MIN_PITCHER = 9.96, 1.45, 25, 100
KEYS = ["miss", "zone", "heart", "edge", "chase", "waste", "strike"]
STRIKES = {"called_strike", "swinging_strike", "swinging_strike_blocked", "foul", "foul_tip", "foul_bunt", "missed_bunt",
           "bunt_foul_tip", "hit_into_play"}


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--season", type=int, required=True)
    season = ap.parse_args().season
    conn = connect()
    groups = defaultdict(list)
    through = ""
    with conn.cursor(name="command") as cur:
        cur.itersize = 20000
        cur.execute("""SELECT pitcher, pitch_type, stand, balls, strikes, plate_x, plate_z, sz_top, sz_bot, description, game_date::date::text
                         FROM statcast_pitches WHERE game_year = %s AND game_type = 'R' AND plate_x IS NOT NULL AND plate_z IS NOT NULL
                          AND pitch_type IS NOT NULL AND pitch_type NOT IN ('PO', 'UN') LIMIT 1500000""", (season,))
        for pid, pt, stand, b, k, x, z, top, bot, desc, day in cur:
            top, bot = float(top or 3.4), float(bot or 1.6)
            v = (float(z) - (top + bot) / 2) * 12
            h = (top - bot) * 6 + BALL
            group = "ahead" if k > b else "behind" if b > k else "even"
            groups[(pid, pt)].append((stand, group, float(x) * 12, v, h, desc))
            through = max(through, day)
    conn.close()

    by_type = defaultdict(lambda: {k: [] for k in KEYS})
    for (_, pt), ps in groups.items():
        if len(ps) < MIN_PITCHER:
            continue
        fine, side = defaultdict(list), defaultdict(list)
        for p in ps:
            fine[(p[0], p[1])].append(p)
            side[p[0]].append(p)
        spot = lambda rows: (sum(r[2] for r in rows) / len(rows), sum(r[3] for r in rows) / len(rows))
        overall = spot(ps)
        sides = {k: spot(v) for k, v in side.items() if len(v) >= MIN_SPOT}
        fines = {k: spot(v) for k, v in fine.items() if len(v) >= MIN_SPOT}
        misses, n = [], len(ps)
        counts = dict.fromkeys(KEYS[1:], 0)
        for stand, group, x, v, h, desc in ps:
            sx, sv = fines.get((stand, group)) or sides.get(stand) or overall
            misses.append(math.hypot(x - sx, v - sv))
            m = max(abs(x) / HALF_W, abs(v) / h)
            counts["zone"] += m <= 1
            counts["heart" if m < 2 / 3 else "edge" if m < 4 / 3 else "chase" if m < 2 else "waste"] += 1
            counts["strike"] += desc in STRIKES
        out = by_type[pt]
        out["miss"].append(median(misses))
        for k, c in counts.items():
            out[k].append(100 * c / n)

    def quantiles(values):
        s = sorted(values)
        return [round(s[round(i / 100 * (len(s) - 1))], 2) for i in range(101)]

    types = {pt: {"pitchers": len(v["miss"]), **{k: quantiles(v[k]) for k in KEYS}} for pt, v in by_type.items() if len(v["miss"]) >= 30}
    path = ROOT / "src/lib/lab-profile/league-command.json"
    path.write_text(json.dumps({"season": season, "through": through, "types": types}, separators=(",", ":")))
    for pt, v in sorted(types.items()):
        print(f"{pt}: {v['pitchers']} pitchers, median miss {v['miss'][50]} in, zone {v['zone'][50]}%, heart {v['heart'][50]}%")
    print("wrote", path)


if __name__ == "__main__":
    main()
