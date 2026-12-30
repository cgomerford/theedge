#!/usr/bin/env python3
"""Turn public laser scans into 3D ballpark models (.glb) for ballpark.js.

    ~/ballpark-scans/venv/bin/python build_lidar_park.py PHI           # cleaned model
    ~/ballpark-scans/venv/bin/python build_lidar_park.py PHI --raw     # the scan as it is
    ~/ballpark-scans/venv/bin/python build_lidar_park.py --all         # every park that has a scan

Each model is saved in feet with home plate at 0,0,0, so it drops straight onto the
measured field. Reads parks.json, writes web/models/<ID>.glb. Downloads are kept in
~/ballpark-scans (outside iCloud) and reused on the next run.
"""
from __future__ import annotations

import argparse
import hashlib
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
from pyproj import CRS, Transformer
from scipy import ndimage

BUCKET = "https://s3-us-west-2.amazonaws.com/usgs-lidar-public"
# Parks with a better scan than the USGS one named in parks.json.
# PHI: City of Philadelphia, flown 2022, hosted by NOAA (https://www.fisheries.noaa.gov/inport/item/70168)
SCANS = {"PHI": "https://noaa-nos-coastal-lidar-pds.s3.amazonaws.com/entwine/geoid18/9848"}
STORE = Path.home() / "ballpark-scans"
FT = 3.280839895                      # feet in a metre
HALF = 1000.0                         # feet either side of the venue point to read
NOISE = (7, 18)                       # LAS classes for low and high noise
HERE = Path(__file__).resolve().parent
WEB = requests.Session()


def get(url: str) -> bytes:
    """Download once, then read from ~/ballpark-scans/cache."""
    cached = STORE / "cache" / hashlib.sha1(url.encode()).hexdigest()
    if cached.exists():
        return cached.read_bytes()
    for attempt in range(3):
        try:
            r = WEB.get(url, timeout=90)
            r.raise_for_status()
            break
        except requests.RequestException as err:
            if attempt == 2:
                raise SystemExit("Could not download %s\n  %s" % (url, err))
    cached.parent.mkdir(parents=True, exist_ok=True)
    part = cached.with_suffix(".part")
    part.write_bytes(r.content)
    part.replace(cached)
    return r.content


def coordinate_system(srs: dict):
    """(horizontal CRS, true when the file says heights are in metres) from an ept.json "srs" block."""
    if not srs.get("horizontal"):
        raise SystemExit("The scan does not name its coordinate system: %s" % srs)
    crs = CRS.from_user_input("%s:%s" % (srs.get("authority", "EPSG"), srs["horizontal"]))
    wkt = srs.get("wkt", "")
    declared = "VERT_CS" in wkt
    if declared:
        vertical = wkt[wkt.index("VERT_CS"):]
        if 'UNIT["metre",1' not in vertical:
            raise SystemExit("Heights are not in metres, check before going on: %s" % vertical[:300])
    if crs.to_epsg() != 3857 and crs.axis_info[0].unit_name != "metre":
        raise SystemExit("Expected a map system in metres, got %s" % crs.name)
    return crs, declared


def fetch_points(base: str, lat: float, lon: float, res_ft: float):
    """Points around lat/lon as local east, north, up in feet, plus laser brightness and class.
    EPT is an octree, so only nearby tiles are read."""
    ept = json.loads(get(base + "/ept.json"))
    crs, declared = coordinate_system(ept.get("srs", {}))
    print("  scan is in %s, heights %s" % (crs.name, "in metres (NAVD88)" if declared else "NOT DECLARED, assumed metres"))
    to_map = Transformer.from_crs(4326, crs, always_xy=True)
    cx, cy = to_map.transform(lon, lat)
    # web mercator stretches distances by 1/cos(latitude); local systems such as UTM do not
    k = math.cos(math.radians(lat)) if crs.to_epsg() == 3857 else 1.0
    # angle between the map's "up" and true north, so azimuth means the same thing in every system
    nx, ny = to_map.transform(lon, lat + 0.001)
    skew = math.atan2(nx - cx, ny - cy)
    half = HALF / FT / k
    x0, y0, _, x1 = ept["bounds"][:4]
    side = x1 - x0
    want = res_ft / FT / k / 2        # stop once tile spacing is finer than half a grid cell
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
        cls = np.asarray(las.classification)
        ok = (abs(x - cx) < half) & (abs(y - cy) < half) & ~np.isin(cls, NOISE)
        e, n = (x[ok] - cx) * k, (y[ok] - cy) * k
        east = e * math.cos(skew) - n * math.sin(skew)
        north = e * math.sin(skew) + n * math.cos(skew)
        return (np.column_stack([east, north, z[ok]]) * FT).astype(np.float32), np.asarray(las.intensity)[ok], cls[ok]

    with ThreadPoolExecutor(8) as pool:
        parts = list(pool.map(read, keep))
    if not parts or sum(len(p[0]) for p in parts) < 20000:
        raise SystemExit("Too few points here. This scan may not cover the park.")
    return tuple(np.concatenate([p[i] for p in parts]) for i in range(3))


def centres(half, res):
    """Cell centres, exactly as many as the grids have."""
    return -half + res / 2 + res * np.arange(int(2 * half / res))


def cell_index(pts, half, res):
    n = int(2 * half / res)
    ij = np.floor((pts[:, :2] + half) / res).astype(int)
    ok = ((ij >= 0) & (ij < n)).all(1)
    return n, ok, ij[ok, 1] * n + ij[ok, 0]


def grid(pts, half, res):
    """Highest return per cell, gaps filled from the nearest cell."""
    n, ok, at = cell_index(pts, half, res)
    h = np.full(n * n, -np.inf)
    np.maximum.at(h, at, pts[ok, 2])
    h = h.reshape(n, n)
    empty = ~np.isfinite(h)
    idx = ndimage.distance_transform_edt(empty, return_distances=False, return_indices=True)
    h = h[tuple(idx)]
    spike = h - ndimage.median_filter(h, 3) > 40      # birds, cranes, stray returns
    h[spike] = ndimage.median_filter(h, 3)[spike]
    return h


def brightness(pts, intensity, half, res):
    """Average laser brightness per cell, scaled 0 to 1."""
    n, ok, at = cell_index(pts, half, res)
    total = np.bincount(at, weights=intensity[ok].astype(float), minlength=n * n)
    count = np.bincount(at, minlength=n * n)
    b = (total / np.maximum(count, 1)).reshape(n, n)
    lo, hi = np.percentile(b[b > 0], (2, 98))
    return np.clip((b - lo) / (hi - lo), 0, 1)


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
    c = centres(half, res)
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


def find_tarps(pts, intensity):
    """Independent check on home plate, using none of the fence data. Off-season the plate and mound often
    sit under round tarps that send back almost no laser signal. Takes points in roughly aligned field
    space. Returns ((home x, y), (mound x, y)), or None when no pair of circles 59 ft apart is there."""
    res, x0, x1, y0, y1 = 0.5, -40.0, 40.0, -30.0, 110.0
    m = (np.abs(pts[:, 2]) < 3) & (pts[:, 0] > x0) & (pts[:, 0] < x1) & (pts[:, 1] > y0) & (pts[:, 1] < y1)
    signal, _, _ = np.histogram2d(pts[m, 1], pts[m, 0], bins=[int((y1 - y0) / res), int((x1 - x0) / res)],
                                  range=[[y0, y1], [x0, x1]], weights=intensity[m].astype(float))
    signal = ndimage.uniform_filter(signal, 5)
    hole = ndimage.binary_opening(signal < 0.3 * np.median(signal), iterations=3)
    lab, n = ndimage.label(ndimage.binary_fill_holes(hole))
    circles = []
    for i in range(1, n + 1):
        row, col = np.nonzero(lab == i)
        wide, tall = np.ptp(col) + 1, np.ptp(row) + 1
        radius = math.sqrt(len(row) / math.pi) * res
        if 6 < radius < 20 and 0.85 < wide / tall < 1.18 and len(row) > 0.7 * wide * tall:
            circles.append((x0 + (col.mean() + .5) * res, y0 + (row.mean() + .5) * res))
    pairs = [(a, b) for a in circles for b in circles if a[1] < b[1] and abs(math.dist(a, b) - 59) < 2]
    return min(pairs, key=lambda p: abs(math.dist(*p) - 59)) if pairs else None


def to_field(pts, azimuth, dx, dy, level):
    """Scan east/north/up -> field x (right field), y (centre field), z (height above the grass)."""
    a = math.radians(azimuth)
    e, n = pts[:, 0] - dx, pts[:, 1] - dy
    return np.column_stack([e * math.cos(a) - n * math.sin(a), e * math.sin(a) + n * math.cos(a), pts[:, 2] - level])


def load(park, args):
    """Read the scan and find home plate. Returns points in field space and the alignment found."""
    base = SCANS.get(park["id"]) or args.source.rstrip("/") + "/" + park["lidar"]
    pts, intensity, cls = fetch_points(base, park["lat"], park["lon"], args.res)
    print("  %s points" % format(len(pts), ","))
    h = grid(pts, HALF, args.res)
    sd, gx, gy = signed_distance(outline(park), HALF, args.res)
    (dx, dy, rot), level, fit = align(h, HALF, args.res, park, sd, gx, gy)
    print("  home plate found %.0f ft east, %.0f ft north of the venue point, turned %.2f deg, fit %.2f" % (dx, dy, rot, fit))
    if fit < args.min_fit:
        raise SystemExit("No field visible that matches the fence line. The roof was probably shut, or the park was not built yet.")
    found = {"east_ft": float(dx), "north_ft": float(dy), "azimuth_deg": float(park["azimuth"] + rot),
             "field_height_ft_navd88": float(level), "fit": float(fit), "scan": base}
    field = to_field(pts, found["azimuth_deg"], dx, dy, level).astype(np.float32)
    found["method"] = "fence fit"
    tarps = None if args.fence_fit else find_tarps(field, intensity)
    if tarps:
        (hx, hy), (mx, my) = tarps
        a = math.radians(found["azimuth_deg"])
        dx += hx * math.cos(a) + hy * math.sin(a)
        dy += -hx * math.sin(a) + hy * math.cos(a)
        found.update(east_ft=float(dx), north_ft=float(dy), method="plate and mound tarps",
                     azimuth_deg=found["azimuth_deg"] + math.degrees(math.atan2(mx - hx, my - hy)),
                     tarp_spacing_ft=round(math.dist(*tarps), 2))
        print("  plate and mound tarps found %.1f ft apart (rulebook 59). Using them: plate moves %.1f ft, centre-field bearing %.2f deg"
              % (found["tarp_spacing_ft"], math.hypot(hx, hy), found["azimuth_deg"]))
        field = to_field(pts, found["azimuth_deg"], dx, dy, level).astype(np.float32)
    return field, intensity, cls, found, sd


def build(park, args):
    print("%s  %s" % (park["id"], park["name"]))
    if not park["lidar"] and park["id"] not in SCANS:
        print("  no public scan covers this park, keeping the drawn stands")
        return
    res = args.res
    pts, intensity, _, _, sd = load(park, args)
    c = centres(HALF, res)
    gx, gy = np.meshgrid(c, c)
    f = grid(pts, HALF, res)
    near = (sd > 1) & (sd < args.depth)
    if args.raw:
        # everything the scan saw, unsmoothed. The playing surface is left out so the measured field shows.
        keep = (sd > -4) & (sd < args.depth)
        f = np.clip(f, -30, 260)
    else:
        # keep the building: raised cells joined to the edge of the field
        lab, _ = ndimage.label(near & (f > 6))
        touching = np.unique(lab[(sd > 1) & (sd < 40)])
        keep = np.isin(lab, touching[touching > 0])
        keep = ndimage.binary_closing(keep, iterations=2) & near
        keep = ndimage.median_filter(keep.astype(np.uint8), 7) > 0     # smooth the ragged outer edge
        f = np.clip(ndimage.median_filter(f, 3), 0, 260)

    n = len(f)
    quad = keep[:-1, :-1] | keep[1:, :-1] | keep[:-1, 1:] | keep[1:, 1:]
    if args.raw:
        quad &= keep[:-1, :-1]
    i, j = np.nonzero(quad)
    A, B, C, D = i * n + j, i * n + j + 1, (i + 1) * n + j + 1, (i + 1) * n + j
    faces = np.vstack([np.column_stack([A, B, C]), np.column_stack([A, C, D])])
    zz = np.where(keep, f, 0)
    verts = np.column_stack([gx.ravel(), zz.ravel(), -gy.ravel()])     # Three.js axes: x, up, -y
    mesh = trimesh.Trimesh(verts, faces, process=False)
    if args.raw:
        # glTF vertex colours are linear light, hence the power of 2.2
        grey = (255 * (0.1 + 0.72 * np.sqrt(brightness(pts, intensity, HALF, res))) ** 2.2).ravel().astype(np.uint8)
        mesh.visual.vertex_colors = np.column_stack([grey, grey, grey, np.full(len(grey), 255, np.uint8)])
    mesh.remove_unreferenced_vertices()
    args.out.mkdir(parents=True, exist_ok=True)
    target = args.out / (park["id"] + ".glb")
    target.write_bytes(trimesh.exchange.gltf.export_glb(trimesh.Scene(mesh)))
    print("  saved %s  %s triangles, %.1f MB, tallest %.0f ft" % (target, format(len(mesh.faces), ","), target.stat().st_size / 1e6, zz.max()))


def arguments(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("parks", nargs="*", help="team codes, such as PHI BOS CHC")
    ap.add_argument("--all", action="store_true")
    ap.add_argument("--raw", action="store_true", help="export the scan unsmoothed, shaded by laser brightness")
    ap.add_argument("--res", type=float, default=3.0, help="grid size in feet (smaller = sharper, bigger file)")
    ap.add_argument("--depth", type=float, default=300, help="how far behind the fence to keep, in feet")
    ap.add_argument("--min-fit", type=float, default=.45)
    ap.add_argument("--fence-fit", action="store_true", help="place the park by the fence line only, ignoring tarps")
    ap.add_argument("--data", type=Path, default=HERE / "web" / "parks.json")
    ap.add_argument("--out", type=Path, default=HERE / "web" / "models")
    ap.add_argument("--source", default=BUCKET)
    return ap, ap.parse_args(argv)


def main():
    ap, args = arguments()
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
