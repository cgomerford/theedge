#!/usr/bin/env python3
"""How close is a hand-built park to its scan?  ~/ballpark-scans/venv/bin/python score.py BOS mesh.json"""
from __future__ import annotations

import json
import sys
import warnings

warnings.filterwarnings("ignore")
sys.dont_write_bytecode = True

import numpy as np
from PIL import Image
from scipy import ndimage

import build_lidar_park as B
import scan

RES, HALF = 3.0, 650.0


def top_of_mesh(tri, c):
    n = len(c)
    out = np.zeros((n, n))
    for t in tri:
        x, h, y = t[:, 0], t[:, 1], -t[:, 2]
        area = (y[1] - y[2]) * (x[0] - x[2]) + (x[2] - x[1]) * (y[0] - y[2])
        if abs(area) < 0.05:
            continue
        i0, i1 = np.searchsorted(c, [x.min(), x.max()])
        j0, j1 = np.searchsorted(c, [y.min(), y.max()])
        if i1 <= i0 or j1 <= j0:
            continue
        gx, gy = np.meshgrid(c[i0:i1], c[j0:j1])
        a = ((y[1] - y[2]) * (gx - x[2]) + (x[2] - x[1]) * (gy - y[2])) / area
        b = ((y[2] - y[0]) * (gx - x[2]) + (x[0] - x[2]) * (gy - y[2])) / area
        inside = (a >= -0.02) & (b >= -0.02) & (1 - a - b >= -0.02)
        view = out[j0:j1, i0:i1]
        view[inside] = np.maximum(view[inside], (a * h[0] + b * h[1] + (1 - a - b) * h[2])[inside])
    return out


def main():
    ident, mesh = sys.argv[1], sys.argv[2]
    park = {p["id"]: p for p in json.loads((scan.HERE / "web" / "parks.json").read_text())}[ident]
    wall = np.array(json.loads((scan.HERE / "footprints.json").read_text())[ident], float)
    pts, _ = scan.load(ident)
    n = int(2 * HALF / RES)
    c = -HALF + RES / 2 + RES * np.arange(n)
    real = ndimage.median_filter(B.grid(pts, HALF, RES), 3)[:n, :n]
    model = top_of_mesh(np.array(json.loads(open(mesh).read())).reshape(-1, 3, 3), c)
    gx, gy = np.meshgrid(c, c)
    at = np.column_stack([gx.ravel(), gy.ravel()])
    field = B.inside(B.outline(park), at).reshape(gx.shape)
    stands = B.inside(wall, at).reshape(gx.shape) & ~ndimage.binary_dilation(field, iterations=1)
    diff = model - real
    d = np.abs(diff[stands])
    print("  %s: area %.0f sq ft, median error %.1f ft, within 5 ft %.0f%%, within 10 ft %.0f%%, model covers %.0f%%"
          % (ident, stands.sum() * 9, np.median(d), 100 * (d <= 5).mean(), 100 * (d <= 10).mean(), 100 * (model[stands] > 0.5).mean()))
    rgb = np.full(real.shape + (3,), 30, np.uint8)
    rgb[stands] = (225, 222, 214)
    rgb[stands & (diff > 8)] = (255, 87, 34)       # model too high
    rgb[stands & (diff < -8)] = (63, 124, 196)     # model too low
    rows, cols = np.flatnonzero(stands.any(1)), np.flatnonzero(stands.any(0))
    im = Image.fromarray(rgb[rows[0]:rows[-1] + 1, cols[0]:cols[-1] + 1][::-1])
    im.resize((im.width * 3, im.height * 3), Image.NEAREST).save(scan.STORE / "checks" / (ident + "_errors.png"))


def blobs(ident, mesh, least=1500):
    """Print the biggest patches where model and scan differ by more than 8 ft."""
    park = {p["id"]: p for p in json.loads((scan.HERE / "web" / "parks.json").read_text())}[ident]
    wall = np.array(json.loads((scan.HERE / "footprints.json").read_text())[ident], float)
    pts, _ = scan.load(ident)
    n = int(2 * HALF / RES)
    c = -HALF + RES / 2 + RES * np.arange(n)
    real = ndimage.median_filter(B.grid(pts, HALF, RES), 3)[:n, :n]
    model = top_of_mesh(np.array(json.loads(open(mesh).read())).reshape(-1, 3, 3), c)
    gx, gy = np.meshgrid(c, c)
    at = np.column_stack([gx.ravel(), gy.ravel()])
    stands = B.inside(wall, at).reshape(gx.shape) & ~ndimage.binary_dilation(B.inside(B.outline(park), at).reshape(gx.shape), iterations=1)
    for sign, word in ((1, "too high"), (-1, "too low")):
        lab, k = ndimage.label(ndimage.binary_opening(stands & (sign * (model - real) > 8)))
        for i in sorted(range(1, k + 1), key=lambda i: -(lab == i).sum()):
            m = lab == i
            if m.sum() * 9 < least:
                break
            print("   %-8s %6d sq ft  x %4.0f..%4.0f  y %4.0f..%4.0f  scan %3.0f  model %3.0f" % (word, m.sum() * 9, gx[m].min(), gx[m].max(), gy[m].min(), gy[m].max(), np.median(real[m]), np.median(model[m])))


if __name__ == "__main__":
    main()
    blobs(sys.argv[1], sys.argv[2])
