#!/usr/bin/env python3
"""How far is the rebuilt model from the scan? Run after build_stands.py.

    ~/ballpark-scans/venv/bin/python compare_stands.py PHI

Both are turned into "highest surface in each 3 ft square" and compared, outward of the fence.
Writes a map of the errors to ~/ballpark-scans/shots/<ID>_errors.png.
"""
from __future__ import annotations

import json
import subprocess
import sys
import warnings

warnings.filterwarnings("ignore")

import numpy as np
from PIL import Image
from scipy import ndimage

import build_lidar_park as B

HERE = B.HERE
RES, HALF = 3.0, 700.0


def top_of_mesh(tri):
    """Highest point of the triangles over each grid square. tri is (n, 3, 3) as x, height, -y."""
    n = int(2 * HALF / RES)
    c = B.centres(HALF, RES)
    out = np.zeros((n, n))
    for t in tri:
        x, h, y = t[:, 0], t[:, 1], -t[:, 2]
        area = (y[1] - y[2]) * (x[0] - x[2]) + (x[2] - x[1]) * (y[0] - y[2])
        if abs(area) < 0.05:
            continue                                        # a vertical face covers no ground
        i0, i1 = np.searchsorted(c, [x.min(), x.max()])
        j0, j1 = np.searchsorted(c, [y.min(), y.max()])
        if i1 <= i0 or j1 <= j0:
            continue
        gx, gy = np.meshgrid(c[i0:i1], c[j0:j1])
        a = ((y[1] - y[2]) * (gx - x[2]) + (x[2] - x[1]) * (gy - y[2])) / area
        b = ((y[2] - y[0]) * (gx - x[2]) + (x[0] - x[2]) * (gy - y[2])) / area
        k = 1 - a - b
        inside = (a >= -0.02) & (b >= -0.02) & (k >= -0.02)
        z = a * h[0] + b * h[1] + k * h[2]
        view = out[j0:j1, i0:i1]
        view[inside] = np.maximum(view[inside], z[inside])
    return out


def report(name, diff, mask):
    d = np.abs(diff[mask])
    print("  %-28s %7.0f sq ft   median error %5.1f ft   within 5 ft %4.0f%%"
          % (name, mask.sum() * RES * RES, np.median(d), 100 * (d <= 5).mean()))
    return {"area_sqft": int(mask.sum() * RES * RES), "median_error_ft": round(float(np.median(d)), 2),
            "within_5ft_pct": round(float(100 * (d <= 5).mean()), 1)}


def main():
    ident = (sys.argv[1] if len(sys.argv) > 1 else "PHI").upper()
    _, args = B.arguments([ident])
    park = {p["id"]: p for p in json.loads(args.data.read_text())}[ident]
    pts, _, _, _, _ = B.load(park, args)
    data = json.loads((HERE / "web" / "stands" / (ident + ".json")).read_text())
    mesh = json.loads(subprocess.run(["node", str(HERE / "ring.js"), "mesh", ident], capture_output=True, check=True).stdout)
    tri = np.array(mesh["pos"]).reshape(-1, 3, 3)
    print("  model has %s triangles" % format(len(tri), ","))

    scan = ndimage.median_filter(B.grid(pts, HALF, RES), 3)
    model = top_of_mesh(tri)
    sd, _, _ = B.signed_distance(B.outline(park), HALF, RES)

    # What gets scored comes from the scan side, never from the model, so anything the model leaves
    # out counts against it: everything between the fence and the traced outer wall.
    path = HERE / "web" / "stands" / (ident + "_outline.json")
    if not path.exists():
        raise SystemExit("Trace the outer wall into %s first." % path.name)
    wall = np.array(json.loads(path.read_text())["outer_wall"], float)
    c = B.centres(HALF, RES)
    gx, gy = np.meshgrid(c, c)
    stands = B.inside(wall, np.column_stack([gx.ravel(), gy.ravel()])).reshape(gx.shape) & (sd > 1.5)
    # seating: the parts of it where the scan itself shows a sloping surface (rows), not flat or a drop
    rise, run = np.gradient(scan, RES)
    slope = ndimage.median_filter(np.hypot(rise, run), 5)
    seats = stands & (slope > 0.09) & (slope < 1.3)
    diff = model - scan
    built = stands & (model > 0.5)
    print("  the model covers %.0f%% of the footprint" % (100 * built.sum() / stands.sum()))
    result = {
        "covered_pct": round(float(100 * built.sum() / stands.sum()), 1),
        "seating": report("Sloping (seating) areas", diff, seats),
        "whole": report("Everything fence to outer wall", diff, stands),
        "triangles": len(tri),
    }
    (B.STORE / (ident + "_compare.json")).write_text(json.dumps(result, indent=1))

    rgb = np.full(scan.shape + (3,), 30, np.uint8)
    rgb[stands] = (225, 222, 214)
    rgb[stands & (np.abs(diff) > 5)] = (255, 87, 34)
    rgb[stands & (np.abs(diff) > 15)] = (150, 20, 20)
    n = len(scan)
    cols, rows = np.flatnonzero(stands.any(0)), np.flatnonzero(stands.any(1))
    crop = rgb[rows[0]:rows[-1] + 1, cols[0]:cols[-1] + 1][::-1]
    im = Image.fromarray(crop)
    im.resize((im.width * 3, im.height * 3), Image.NEAREST).save(B.STORE / "shots" / (ident + "_errors.png"))


if __name__ == "__main__":
    main()
