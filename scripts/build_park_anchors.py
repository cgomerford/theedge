"""Where home plate sits and which way center field faces, for laying balls over a real map. Writes src/lib/lab-profile/park-anchors.json only.

Sources: OpenStreetMap baseball field outlines (open data, ODbL), MLB Stats API venue coordinates, azimuth and center-field distance.
Nothing is taken from Google imagery. `source` says how good each one is: "field" (from a mapped field) or "rough" (MLB's venue point).

    python3 -I scripts/build_park_anchors.py
"""
import json
import math
import time
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PARKS = ROOT / "src" / "lib" / "lab-profile" / "parks.json"
OUT = ROOT / "src" / "lib" / "lab-profile" / "park-anchors.json"
TRACES = json.loads((ROOT / "scripts" / "park_traces.json").read_text())
M_PER_DEG = 111_320.0
BACKSTOP_M = 16.0  # typical distance from home plate to the back of the field
VENUE_TO_HOME_M = 35.0  # where the field was mapped, MLB's venue point sat about this far out from home
MAX_FROM_VENUE_M = 100.0  # a matching field farther off than this is some other diamond


def fields(lat, lon):
    """Outlines of baseball fields near a point, as lists of (east, north) metres from it."""
    url = f"https://api.openstreetmap.org/api/0.6/map?bbox={lon-.0022},{lat-.0017},{lon+.0022},{lat+.0017}"
    root = ET.fromstring(urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "park-geometry-check"}), timeout=90).read())
    k = math.cos(math.radians(lat))
    nodes = {n.get("id"): ((float(n.get("lon")) - lon) * M_PER_DEG * k, (float(n.get("lat")) - lat) * M_PER_DEG) for n in root.findall("node")}
    out = []
    for w in root.findall("way"):
        tags = {t.get("k"): t.get("v") for t in w.findall("tag")}
        if tags.get("leisure") == "pitch" and tags.get("sport") in ("baseball", "softball"):
            pts = [nodes[n.get("ref")] for n in w.findall("nd") if n.get("ref") in nodes]
            if len(pts) > 2:
                out.append(pts)
    return out


def main():
    res = {}
    for p in json.loads(PARKS.read_text()):
        lat, lon, az, cf = p["lat"], p["lon"], p["azimuth"], p["marks"].get("center")
        if lat is None or az is None or not cf:
            print(f"{p['abbr']:4} no coordinates or azimuth: left out")
            continue
        cf_m = cf * 0.3048
        fwd = (math.sin(math.radians(az)), math.cos(math.radians(az)))
        side = (fwd[1], -fwd[0])
        best = None
        try:
            for pts in fields(lat, lon):
                along = [x * fwd[0] + y * fwd[1] for x, y in pts]
                across = [x * side[0] + y * side[1] for x, y in pts]
                length = length_of(along)
                off = abs(length - (cf_m + BACKSTOP_M))
                x0, y0 = (min(along) + BACKSTOP_M), (max(across) + min(across)) / 2
                if off < 18 and math.hypot(x0, y0) <= MAX_FROM_VENUE_M and (best is None or off < best[0]):
                    best = (off, min(along) + BACKSTOP_M, (max(across) + min(across)) / 2, length)
        except Exception as e:  # keep going: this park falls back to the MLB point
            print(f"{p['abbr']:4} map read failed: {e}")
        if best:
            _, a, c, length = best
            x, y = a * fwd[0] + c * side[0], a * fwd[1] + c * side[1]
            source = "field"
        else:
            x, y = -VENUE_TO_HOME_M * fwd[0], -VENUE_TO_HOME_M * fwd[1]
            source = "rough"
        heading = az
        t = TRACES.get(p["abbr"])
        if t:  # home plate and heading read straight off the aerial photo
            hx, hy = t["home"]
            ends = [math.atan2(x - hx, hy - y) for x, y in (t["corners"][0], t["corners"][-1])]
            heading = round(math.degrees(sum(ends) / 2) % 360, 1)
            lat, lon = t["centre"]
            x, y = (hx - 575) * 0.2, (575 - hy) * 0.2
            source = "aerial"
        res[str(p["teamId"])] = {"lat": round(lat + y / M_PER_DEG, 7), "lon": round(lon + x / (M_PER_DEG * math.cos(math.radians(lat))), 7), "heading": heading, "source": source}
        print(f"{p['abbr']:4} {source:5}" + (f" field {best[3]:.0f} m long, expected {cf_m + BACKSTOP_M:.0f}" if best else ""))
        time.sleep(1)
    OUT.write_text(json.dumps(res, separators=(",", ":")) + "\n")
    print(f"wrote {len(res)} parks, {sum(v['source'] == 'field' for v in res.values())} from a mapped field")


def length_of(values):
    return max(values) - min(values)


if __name__ == "__main__":
    main()
