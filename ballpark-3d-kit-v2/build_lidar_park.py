#!/usr/bin/env python3
"""Turn public-domain USGS laser scans into 3D ballpark models (.glb) for ballpark.js.

    pip3 install numpy scipy requests "laspy[lazrs]" pyproj trimesh
    python3 build_lidar_park.py PHI            # one park
    python3 build_lidar_park.py --all          # every park that has a scan

Each model is saved in feet with home plate at 0,0,0, so it drops straight onto the
measured field. Reads parks.json, writes models/<ID>.glb.
"""
from __future__ import annotations

import argparse
import io
import json
import math
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import laspy
import numpy as np
import requests
import trimesh
from pyproj import Transformer
from scipy import ndimage

BUCKET = "https://s3-us-west-2.amazonaws.com/usgs-lidar-public"
FT = 3.280839895
WEB = requests.Session()


def get(url: str) -> bytes:
    for attempt in range(3):
        try:
            r = WEB.get(url, timeout=90)
            r.raise_for_status()
            return r.content
        except requests.RequestException as err:
            if attempt == 2:
                raise SystemExit("Could not download %s\n  %s" % (url, err))
    return b""


def fetch_points(base: str, lat: float, lon: float, radius_ft: float, res_ft: float):
    """Points around lat/lon as local east, north, up in feet. EPT is an octree, so only nearby tiles are read."""
    ept = json.loads(get(base + "/ept.json"))
    if "3857" not in json.dumps(ept.get("srs", {})):
        raise SystemExit("Expected web-mercator tiles, got %s" % ept.get("srs"))
    cx, cy = Transformer.from_crs(4326, 3857, always_xy=True).transform(lon, lat)
    k = math.cos(math.radians(lat))           # mercator metres -> true metres
    half = radius_ft / FT / k
    x0, y0, z0, x1 = ept["bounds"][:4]
    side = x1 - x0
    # stop once tile spacing is finer than half a grid cell
    want = res_ft / FT / k / 2
    deepest = max(0, math.ceil(math.log2(side / ept["span"] / want)))

    pages = {}

    def page(key):
        if key not in pages:
            pages[key] = json.loads(get("%s/ept-hierarchy/%s.json" % (base, key)))
        return pages[key]

    keep = []

    def walk(d, x, y, z, tree):
        s = side / 2 ** d
        ax, ay = x0 + x * s, y0 + y * s
        if ax > cx + half or ax + s < cx - half or ay > cy + half or ay + s < cy - half:
            return
        key = "%d-%d-%d-%d" % (d, x, y, z)
        n = tree.get(key)
        if n is None:
            return
        if n == -1:                            # the rest of this branch lives in its own file
            tree = page(key)
            n = tree.get(key, 0)
        if n > 0:
            keep.append(key)
        if d < deepest:
            for i in range(8):
                walk(d + 1, 2 * x + (i & 1), 2 * y + (i >> 1 & 1), 2 * z + (i >> 2), tree)

    walk(0, 0, 0, 0, page("0-0-0-0"))
    print("  %d tiles to read" % len(keep))

    def read(key):
        las = laspy.read(io.BytesIO(get("%s/ept-data/%s.laz" % (base, key))))
        x, y, z = np.asarray(las.x), np.asarray(las.y), np.asarray(las.z)
        ok = (abs(x - cx) < half) & (abs(y - cy) < half) & ~np.isin(np.asarray(las.classification), (7, 18))
        return np.column_stack([(x[ok] - cx) * k, (y[ok] - cy) * k, z[ok]])

    with ThreadPoolExecutor(8) as pool:
        parts = list(pool.map(read, keep))
    pts = np.concatenate(parts) if parts else np.empty((0, 3))
    if len(pts) < 20000:
        raise SystemExit("Only %d points here. This scan may not cover the park." % len(pts))
    return pts * FT


def grid(pts, half, res):
    """Highest return per cell, gaps filled from the nearest cell."""
    n = int(2 * half / res)
    ij = np.floor((pts[:, :2] + half) / res).astype(int)
    ok = ((ij >= 0) & (ij < n)).all(1)
    h = np.full(n * n, -np.inf)
    np.maximum.at(h, ij[ok, 1] * n + ij[ok, 0], pts[ok, 2])
    h = h.reshape(n, n)
    empty = ~np.isfinite(h)
    idx = ndimage.distance_transform_edt(empty, return_distances=False, return_indices=True)
    h = h[tuple(idx)]
    spike = h - ndimage.median_filter(h, 3) > 40      # birds, cranes, stray returns
    h[spike] = ndimage.median_filter(h, 3)[spike]
    return h


def outline(park):
    a = np.radians(np.arange(-45, 46))
    w = np.array(park["wall"])
    return np.vstack([np.column_stack([w * np.sin(a), w * np.cos(a)]), np.array(park["foul"], float)])


def inside(poly, p):
    x, y, hit, j = p[:, 0], p[:, 1], np.zeros(len(p), bool), len(poly) - 1
    for i in range(len(poly)):
        (xi, yi), (xj, yj) = poly[i], poly[j]
        if yi != yj:
            hit ^= ((yi > y) != (yj > y)) & (x < (xj - xi) * (y - yi) / (yj - yi) + xi)
        j = i
    return hit


def signed_distance(poly, half, res):
    """Feet outside (+) or inside (-) the edge of the field, on a grid in field space."""
    c = np.arange(-half + res / 2, half, res)
    gx, gy = np.meshgrid(c, c)
    m = inside(poly, np.column_stack([gx.ravel(), gy.ravel()])).reshape(gx.shape)
    return (ndimage.distance_transform_edt(~m) - ndimage.distance_transform_edt(m)) * res, gx, gy


def align(h, half, res, park, sd, gx, gy):
    """Find home plate. The field is the only big flat area whose edge matches the fence line:
    slide and turn the outline until it is flat inside and built-up just outside."""
    rng = np.random.default_rng(1)

    def sample(inner, lo, hi, count):
        pin, pout = np.argwhere(sd < inner), np.argwhere((sd > lo) & (sd < hi))
        p = np.vstack([pin[rng.choice(len(pin), count)], pout[rng.choice(len(pout), count)]])
        return np.column_stack([gx[p[:, 0], p[:, 1]], gy[p[:, 0], p[:, 1]]])

    n = len(h)

    def score(F, dx, dy, rot):
        a = math.radians(park["azimuth"] + rot)
        e = F[:, 0] * math.cos(a) + F[:, 1] * math.sin(a) + dx
        m = -F[:, 0] * math.sin(a) + F[:, 1] * math.cos(a) + dy
        i = np.clip(((m + half) / res).astype(int), 0, n - 1)
        j = np.clip(((e + half) / res).astype(int), 0, n - 1)
        z = h[i, j]
        level = np.median(z[:len(F) // 2])
        low = np.abs(z - level) < 4
        return low[:len(F) // 2].mean() - low[len(F) // 2:].mean(), level

    F = sample(-12, 6, 45, 500)
    best, at = (-9, 0), (0, 0, 0)
    span = np.arange(-460, 461, 20)
    for rot in (-4, 0, 4):
        for dx in span:
            for dy in span:
                s = score(F, dx, dy, rot)
                if s[0] > best[0]:
                    best, at = s, (dx, dy, rot)
    # then pull it tight using only the strip either side of the edge
    F = sample(-4, 3, 24, 6000)
    best = score(F, *at)
    for d, r in ((10, 2), (5, 1), (2, .5), (1, .25)):
        moved = True
        while moved:
            moved = False
            for dx, dy, rot in [(x, y, t) for x in (-d, 0, d) for y in (-d, 0, d) for t in (-r, 0, r)]:
                c = (at[0] + dx, at[1] + dy, at[2] + rot)
                s = score(F, *c)
                if s[0] > best[0] + 1e-9:
                    best, at, moved = s, c, True
    return at, best[1], best[0]


def build(park, args):
    print("%s  %s" % (park["id"], park["name"]))
    if not park["lidar"]:
        print("  no public scan covers this park, keeping the drawn stands")
        return
    half, res = 1000.0, args.res
    pts = fetch_points(args.source.rstrip("/") + "/" + park["lidar"], park["lat"], park["lon"], half, res)
    print("  %s points" % format(len(pts), ","))
    h = grid(pts, half, res)
    sd, gx, gy = signed_distance(outline(park), half, res)
    (dx, dy, rot), level, fit = align(h, half, res, park, sd, gx, gy)
    print("  home plate found %.0f ft east, %.0f ft north of the venue point, turned %.1f deg, fit %.2f" % (dx, dy, rot, fit))
    if fit < args.min_fit:
        print("  SKIPPED: no field visible that matches the fence line. The roof was probably shut, or the park was not built yet.")
        return

    # resample the scan into field space
    a = math.radians(park["azimuth"] + rot)
    e = gx * math.cos(a) + gy * math.sin(a) + dx
    m = -gx * math.sin(a) + gy * math.cos(a) + dy
    f = ndimage.map_coordinates(h, [(m + half) / res - .5, (e + half) / res - .5], order=0, mode="nearest") - level

    # keep the building: raised cells joined to the edge of the field
    near = (sd > 1) & (sd < args.depth)
    lab, _ = ndimage.label(near & (f > 6))
    touching = np.unique(lab[(sd > 1) & (sd < 40)])
    keep = np.isin(lab, touching[touching > 0])
    keep = ndimage.binary_closing(keep, iterations=2) & near
    keep = ndimage.median_filter(keep.astype(np.uint8), 7) > 0     # smooth the ragged outer edge
    f = np.clip(ndimage.median_filter(f, 3), 0, 260)

    n = len(f)
    quad = keep[:-1, :-1] | keep[1:, :-1] | keep[:-1, 1:] | keep[1:, 1:]
    i, j = np.nonzero(quad)
    A, B, C, D = i * n + j, i * n + j + 1, (i + 1) * n + j + 1, (i + 1) * n + j
    faces = np.vstack([np.column_stack([A, B, C]), np.column_stack([A, C, D])])
    zz = np.where(keep, f, 0)
    verts = np.column_stack([gx.ravel(), zz.ravel(), -gy.ravel()])     # Three.js axes: x, up, -y
    mesh = trimesh.Trimesh(verts, faces, process=False)
    mesh.remove_unreferenced_vertices()
    args.out.mkdir(parents=True, exist_ok=True)
    target = args.out / (park["id"] + ".glb")
    target.write_bytes(trimesh.exchange.gltf.export_glb(trimesh.Scene(mesh)))
    print("  saved %s  %s triangles, %.1f MB, tallest %.0f ft" % (target, format(len(mesh.faces), ","), target.stat().st_size / 1e6, zz.max()))


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("parks", nargs="*", help="team codes, such as PHI BOS CHC")
    ap.add_argument("--all", action="store_true")
    ap.add_argument("--res", type=float, default=3.0, help="grid size in feet (smaller = sharper, bigger file)")
    ap.add_argument("--depth", type=float, default=300, help="how far behind the fence to keep, in feet")
    ap.add_argument("--min-fit", type=float, default=.45)
    ap.add_argument("--data", type=Path, default=Path(__file__).resolve().parent / "web" / "parks.json")
    ap.add_argument("--out", type=Path, default=Path("models"))
    ap.add_argument("--source", default=BUCKET)
    args = ap.parse_args()
    parks = {p["id"]: p for p in json.loads(args.data.read_text())}
    ids = list(parks) if args.all else [p.upper() for p in args.parks]
    unknown = [i for i in ids if i not in parks]
    if unknown or not ids:
        ap.error("choose from: " + " ".join(sorted(parks)))
    for i in ids:
        try:
            build(parks[i], args)
        except SystemExit as err:
            print("  FAILED:", err)
            if not args.all:
                sys.exit(1)


if __name__ == "__main__":
    main()
