"""Outfield fence outlines for the 30 current MLB parks, for the Statcast tab's 3D view. Writes src/lib/lab-profile/parks.json only.

Shapes: pybaseball's bundled mlbstadiums.csv (from the GeomMLBStadiums package), in Savant's hc coordinates.
Names, distances, position and orientation: MLB Stats API (venue fieldInfo and location), which is current.
An outline that disagrees with the published distances (a moved fence, a new ground) is replaced by a curve through those distances.

    python3 scripts/build_park_outlines.py
"""
from __future__ import annotations

import csv
import json
import math
import sys
from pathlib import Path

import requests
import pybaseball

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "src" / "lib" / "lab-profile" / "parks.json"
CSV = Path(pybaseball.__file__).parent / "data" / "mlbstadiums.csv"
HX, HY, FT = 125.42, 198.27, 2.5
# MLB team id -> the CSV's club key
KEYS = {108: "angels", 109: "diamondbacks", 110: "orioles", 111: "red_sox", 112: "cubs", 113: "reds", 114: "indians", 115: "rockies", 116: "tigers", 117: "astros",
        118: "royals", 119: "dodgers", 120: "nationals", 121: "mets", 133: "athletics", 134: "pirates", 135: "padres", 136: "mariners", 137: "giants", 138: "cardinals",
        139: "rays", 140: "rangers", 141: "blue_jays", 142: "twins", 143: "phillies", 144: "braves", 145: "white_sox", 146: "marlins", 147: "yankees", 158: "brewers"}
MARKS = [("leftLine", -45), ("left", -30), ("leftCenter", -22.5), ("center", 0), ("rightCenter", 22.5), ("right", 30), ("rightLine", 45)]
TOLERANCE_FT = 12
# Parks traced on public aerial photos; these win over both the old outlines and the published distances.
TRACES = json.loads((ROOT / "scripts" / "park_traces.json").read_text())
FT_PER_PIXEL = 0.2 * 3.28084


def from_trace(t: dict) -> list:
    """Traced pixels as (degrees from straight center, feet from home). The two foul poles fix which way center field is."""
    hx, hy = t["home"]
    rel = [(math.atan2(x - hx, hy - y), math.hypot(x - hx, y - hy) * FT_PER_PIXEL) for x, y in t["corners"]]
    mid = (rel[0][0] + rel[-1][0]) / 2
    return [(math.degrees(a - mid), r) for a, r in rel]


def straight(corners: list) -> list:
    """Points along the straight walls between corners, so distance by angle stays on the wall."""
    xy = [(m * math.sin(math.radians(d)), m * math.cos(math.radians(d))) for d, m in corners]
    pts = []
    for (ax, ay), (bx, by) in zip(xy, xy[1:]):
        n = max(1, round(math.hypot(bx - ax, by - ay) / 20))
        pts += [[round(ax + (bx - ax) * i / n, 1), round(ay + (by - ay) * i / n, 1)] for i in range(n)]
    return pts + [[round(xy[-1][0], 1), round(xy[-1][1], 1)]]


def feet(x: float, y: float) -> tuple:
    return ((x - HX) * FT, (HY - y) * FT)


def fence_at(pts: list, deg: float):
    """The farthest outline point within 3 degrees of a direction."""
    near = [math.hypot(x, y) for x, y in pts if y > 0 and abs(math.degrees(math.atan2(x, y)) - deg) <= 3]
    return max(near) if near else None


def corners_of(pts: list, tol: float = 6.0) -> list:
    """Keep only the points where a wall really turns (Ramer-Douglas-Peucker): fences are straight runs, the old traces are jittery."""
    if len(pts) < 3:
        return pts
    (ax, ay), (bx, by) = pts[0], pts[-1]
    length = math.hypot(bx - ax, by - ay) or 1.0
    off = [abs((bx - ax) * (ay - y) - (ax - x) * (by - ay)) / length for x, y in pts[1:-1]]
    i = max(range(len(off)), key=off.__getitem__)
    if off[i] <= tol:
        return [pts[0], pts[-1]]
    return corners_of(pts[: i + 2], tol)[:-1] + corners_of(pts[i + 1 :], tol)


def main() -> None:
    rows = list(csv.DictReader(CSV.open()))
    r = requests.get("https://statsapi.mlb.com/api/v1/teams?sportId=1&hydrate=venue(location,fieldInfo)", timeout=60)
    r.raise_for_status()
    out = []
    for t in r.json()["teams"]:
        v, key = t.get("venue", {}), KEYS.get(t["id"])
        fi, loc = v.get("fieldInfo") or {}, v.get("location") or {}
        marks = [(d, fi[k]) for k, d in MARKS if fi.get(k)]
        if not key or len(marks) < 3:
            print(f"SKIPPED {t.get('name')}: no club key or too few published distances")
            continue
        # one point per degree, so the fence is in order from left to right
        raw = [feet(float(x["x"]), float(x["y"])) for x in rows if x["team"] == key and x["segment"] == "outfield_outer"]
        curve = [(d, fence_at(raw, d)) for d in range(-45, 46, 3)]
        curve = [(d, m) for d, m in curve if m]
        checks = [(d, m, fence_at(raw, d)) for d, m in marks if d in (-45, 0, 45)]
        worst = max((abs(f - m) for d, m, f in checks if f), default=999)
        traced = len(curve) >= 25 and worst <= TOLERANCE_FT
        if not traced:
            curve = marks
        fence = [[round(m * math.sin(math.radians(d)), 1), round(m * math.cos(math.radians(d)), 1)] for d, m in curve]
        if traced:
            corners = corners_of(fence)
            fence = straight([(math.degrees(math.atan2(x, y)), math.hypot(x, y)) for x, y in corners])
        aerial = TRACES.get(t.get("abbreviation"))
        labels = [(d, fi[k]) for k, d in (("leftLine", -45), ("leftCenter", -22.5), ("center", 0), ("rightCenter", 22.5), ("rightLine", 45)) if fi.get(k)]
        if aerial:
            traced, fence, labels = False, straight(from_trace(aerial)), aerial.get("labels", labels)
            poles = from_trace(aerial)
            print(f"     traced: left line {poles[0][1]:.0f} ft ({fi.get('leftLine')}), right line {poles[-1][1]:.0f} ft ({fi.get('rightLine')}), angle between {poles[-1][0] - poles[0][0]:.1f}")
        out.append({"teamId": t["id"], "abbr": t.get("abbreviation"), "name": v.get("name"), "club": t.get("teamName"), "traced": traced, "fence": fence, "labels": labels, "aerialYear": aerial["year"] if aerial else None,
                    "marks": {k: fi[k] for k, _ in MARKS if fi.get(k)}, "lat": (loc.get("defaultCoordinates") or {}).get("latitude"),
                    "lon": (loc.get("defaultCoordinates") or {}).get("longitude"), "azimuth": loc.get("azimuthAngle")})
        print(f"{t.get('abbreviation'):4} {v.get('name'):32} worst gap {worst:6.1f} ft -> {'outline' if traced else 'published distances'}")
    if len(out) < 28:
        sys.exit("[build_park_outlines] Too few parks; file left as it was.")
    out.sort(key=lambda p: p["name"])
    OUT.write_text(json.dumps(out, separators=(",", ":")) + "\n")
    print(f"wrote {OUT.relative_to(ROOT)}: {len(out)} parks, {sum(p['traced'] for p in out)} with outlines")


if __name__ == "__main__":
    main()
