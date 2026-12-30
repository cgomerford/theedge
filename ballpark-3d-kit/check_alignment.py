#!/usr/bin/env python3
"""Compare the scan's outfield wall with the fence line in parks.json, in feet.

    ~/ballpark-scans/venv/bin/python check_alignment.py PHI

Reports both ways of placing home plate (the fence fit and the plate/mound tarps), then the best any
placement could possibly do. A positive error means the scan's wall is farther out than parks.json.
"""
from __future__ import annotations

import json
import math
import sys
import warnings

warnings.filterwarnings("ignore")

import numpy as np
from scipy import optimize

import build_lidar_park as B

ANGLES = (-45, -22.5, 0, 22.5, 45)


def wall_distance(pts, deg, listed, origin=(0.0, 0.0), turn=0.0):
    """First thing over 3 ft tall going outward from the plate, along one spray angle."""
    a = math.radians(deg + turn)
    rx, ry = pts[:, 0] - origin[0], pts[:, 1] - origin[1]
    r = rx * math.sin(a) + ry * math.cos(a)
    side = rx * math.cos(a) - ry * math.sin(a)
    start = listed - 45
    m = (np.abs(side) < 1.5) & (r >= start) & (r < listed + 45) & (pts[:, 2] < 60)
    top = np.full(181, -99.0)
    np.maximum.at(top, ((r[m] - start) / 0.5).astype(int), pts[m, 2])
    for i in range(len(top) - 3):
        if (top[i:i + 3] > 3).sum() >= 2:
            return start + i * 0.5
    return float("nan")


def errors(pts, park, origin=(0.0, 0.0), turn=0.0):
    out = []
    for deg in ANGLES:
        ray = max(-44.0, min(44.0, deg))          # stay just inside the foul poles
        listed = float(np.interp(ray, np.arange(-45, 46), park["wall"]))
        out.append(wall_distance(pts, ray, listed, origin, turn) - listed)
    return np.array(out)


def main():
    ident = (sys.argv[1] if len(sys.argv) > 1 else "PHI").upper()
    _, args = B.arguments([ident])
    park = {p["id"]: p for p in json.loads(args.data.read_text())}[ident]
    results = {}
    for label, fence_only in (("fence fit", True), ("tarps", False)):
        args.fence_fit = fence_only
        pts, _, _, found, _ = B.load(park, args)
        results[label] = (errors(pts, park), found)

    near = pts[(np.abs(np.hypot(pts[:, 0], pts[:, 1]) - 370) < 100) & (pts[:, 2] < 60)]

    def worst(v):
        e = errors(near, park, (v[0], v[1]), v[2])
        return np.nanmax(np.abs(e)) if np.isfinite(e).all() else 99.0

    best = min((optimize.minimize(worst, start, method="Nelder-Mead", options={"xatol": .1, "fatol": .1, "maxiter": 600})
                for start in ([0, 0, 0], [0, -8, 0], [0, -13, 0], [3, -5, 1], [-3, -5, -1])), key=lambda r: r.fun)
    results["best possible"] = (errors(near, park, best.x[:2], best.x[2]), None)

    print("\nWall error in feet (scan minus parks.json)")
    print("%-16s" % "angle" + "".join("%8s" % d for d in ANGLES) + "   worst")
    for label, (e, _) in results.items():
        print("%-16s" % label + "".join("%8.1f" % v for v in e) + "%8.1f" % np.nanmax(np.abs(e)))
    out = {k: {"error_ft": dict(zip(map(str, ANGLES), np.round(e, 1).tolist())), "alignment": f} for k, (e, f) in results.items()}
    target = B.STORE / (ident + "_alignment.json")
    target.write_text(json.dumps(out, indent=1))
    print("saved", target)


if __name__ == "__main__":
    main()
