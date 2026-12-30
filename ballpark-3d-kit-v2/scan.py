#!/usr/bin/env python3
"""Download the laser scan round one park, put it in field coordinates and draw it from above.

    ~/ballpark-scans/venv/bin/python scan.py BOS

Field coordinates are feet: home plate 0,0,0, x toward right field, y toward centre, z above the grass.
Saves ~/ballpark-scans/points/<ID>.npz and pictures in ~/ballpark-scans/checks/.
An optional ~/ballpark-scans/points/<ID>_nudge.json {"x":..,"y":..,"turn":..} moves home plate after a visual check.
"""
from __future__ import annotations

import io
import json
import math
import sys
import warnings
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

warnings.filterwarnings("ignore")
sys.dont_write_bytecode = True

import laspy
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from pyproj import Transformer

import build_lidar_park as B

STORE = Path.home() / "ballpark-scans"
HERE = Path(__file__).resolve().parent
_download = B.get


def cached(url):
    import hashlib
    f = STORE / "cache" / hashlib.sha1(url.encode()).hexdigest()
    if not f.exists():
        f.parent.mkdir(parents=True, exist_ok=True)
        part = f.with_suffix(".part")
        part.write_bytes(_download(url))
        part.replace(f)
    return f.read_bytes()


def fetch(base, lat, lon, half_ft, res_ft):
    """Same octree walk as build_lidar_park.fetch_points, but keeps laser brightness too."""
    ept = json.loads(cached(base + "/ept.json"))
    assert ept["srs"]["horizontal"] == "3857", ept["srs"]
    cx, cy = Transformer.from_crs(4326, 3857, always_xy=True).transform(lon, lat)
    k = math.cos(math.radians(lat))
    half = half_ft / B.FT / k
    x0, y0, _, x1 = ept["bounds"][:4]
    side = x1 - x0
    deepest = max(0, math.ceil(math.log2(side / ept["span"] / (res_ft / B.FT / k / 2))))
    pages, keep = {}, []

    def page(key):
        if key not in pages:
            pages[key] = json.loads(cached("%s/ept-hierarchy/%s.json" % (base, key)))
        return pages[key]

    def walk(d, x, y, z, tree):
        s = side / 2 ** d
        ax, ay = x0 + x * s, y0 + y * s
        if ax > cx + half or ax + s < cx - half or ay > cy + half or ay + s < cy - half:
            return
        key = "%d-%d-%d-%d" % (d, x, y, z)
        n = tree.get(key)
        if n is None:
            return
        if n == -1:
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
        las = laspy.read(io.BytesIO(cached("%s/ept-data/%s.laz" % (base, key))))
        x, y, z = np.asarray(las.x), np.asarray(las.y), np.asarray(las.z)
        ok = (abs(x - cx) < half) & (abs(y - cy) < half) & ~np.isin(np.asarray(las.classification), (7, 18))
        return np.column_stack([(x[ok] - cx) * k * B.FT, (y[ok] - cy) * k * B.FT, z[ok] * B.FT]).astype(np.float32), np.asarray(las.intensity)[ok]

    with ThreadPoolExecutor(8) as pool:
        parts = list(pool.map(read, keep))
    return np.concatenate([p[0] for p in parts]), np.concatenate([p[1] for p in parts])


def to_field(pts, azimuth, dx, dy, level):
    a = math.radians(azimuth)
    e, n = pts[:, 0] - dx, pts[:, 1] - dy
    return np.column_stack([e * math.cos(a) - n * math.sin(a), e * math.sin(a) + n * math.cos(a), pts[:, 2] - level]).astype(np.float32)


def raster(pts, val, x0, x1, y0, y1, res, how):
    nx, ny = int((x1 - x0) / res), int((y1 - y0) / res)
    m = (pts[:, 0] >= x0) & (pts[:, 0] < x0 + nx * res) & (pts[:, 1] >= y0) & (pts[:, 1] < y0 + ny * res)
    at = ((pts[m, 1] - y0) / res).astype(int) * nx + ((pts[m, 0] - x0) / res).astype(int)
    if how == "max":
        g = np.full(nx * ny, np.nan)
        np.fmax.at(g, at, val[m])
    else:
        c = np.bincount(at, minlength=nx * ny)
        g = np.bincount(at, val[m].astype(float), nx * ny) / np.maximum(c, 1)
    return g.reshape(ny, nx)


def draw(ident, park, name, pts, inten, box, res, kind, scale=1):
    x0, x1, y0, y1 = box
    bright = raster(pts, inten, x0, x1, y0, y1, res, "mean")
    bright = np.sqrt(np.clip(bright / np.percentile(bright[bright > 0], 98), 0, 1))
    if kind == "bright":
        g = np.dstack([bright * 255] * 3)
    else:       # height as colour, brightness as shading
        h = np.nan_to_num(raster(pts, pts[:, 2], x0, x1, y0, y1, res, "max"), nan=-10)
        t = np.clip((h + 5) / 150, 0, 1) ** .7
        stops = np.array([[40, 40, 60], [40, 110, 190], [50, 170, 90], [230, 200, 60], [220, 80, 40], [250, 240, 235]], float)
        i = np.clip(t * 5, 0, 4.999)
        col = stops[i.astype(int)] + (stops[i.astype(int) + 1] - stops[i.astype(int)]) * (i % 1)[..., None]
        g = col * (0.45 + 0.55 * bright)[..., None]
    im = Image.fromarray(g[::-1].astype(np.uint8))
    im = im.resize((im.width * scale, im.height * scale), Image.NEAREST)
    d = ImageDraw.Draw(im)
    f = ImageFont.truetype("/System/Library/Fonts/Helvetica.ttc", 13)
    X = lambda x, y: ((x - x0) / res * scale, (y1 - y) / res * scale)
    step = 100 if x1 - x0 > 500 else 50
    for x in range(int(x0 // step + 1) * step, int(x1), step):
        d.line([X(x, y0), X(x, y1)], fill=(130, 130, 150))
        d.text((X(x, y1)[0] + 2, 2), str(x), font=f, fill=(255, 255, 255))
    for y in range(int(y0 // step + 1) * step, int(y1), step):
        d.line([X(x0, y), X(x1, y)], fill=(130, 130, 150))
        d.text((2, X(x0, y)[1] + 2), str(y), font=f, fill=(255, 255, 255))
    w = park["wall"]
    d.line([X(w[i] * math.sin(math.radians(i - 45)), w[i] * math.cos(math.radians(i - 45))) for i in range(91)], fill=(255, 0, 200), width=2)
    d.line([X(*p) for p in park["foul"]], fill=(255, 0, 200), width=1)
    for px, py in ((0, 0), (0, 60.5), (63.64, 63.64), (-63.64, 63.64), (0, 127.3)):
        u, v = X(px, py)
        d.line([u - 4, v, u + 4, v], fill=(0, 255, 255))
        d.line([u, v - 4, u, v + 4], fill=(0, 255, 255))
    (STORE / "checks").mkdir(parents=True, exist_ok=True)
    im.save(STORE / "checks" / ("%s_%s.png" % (ident, name)))


def wall_errors(pts, park):
    out = []
    for deg in (-45, -22.5, 0, 22.5, 45):
        ray = max(-44.0, min(44.0, deg))
        listed = float(np.interp(ray, np.arange(-45, 46), park["wall"]))
        a = math.radians(ray)
        r = pts[:, 0] * math.sin(a) + pts[:, 1] * math.cos(a)
        side = pts[:, 0] * math.cos(a) - pts[:, 1] * math.sin(a)
        start = listed - 35
        m = (np.abs(side) < 2) & (r >= start) & (r < listed + 40) & (pts[:, 2] < 80)
        top = np.full(151, -99.0)
        np.maximum.at(top, ((r[m] - start) / 0.5).astype(int), pts[m, 2])
        hit = next((start + i * .5 for i in range(148) if (top[i:i + 3] > 2.5).sum() >= 2), float("nan"))
        out.append(round(float(hit - listed), 1))
    return out


def load(ident):
    d = np.load(STORE / "points" / (ident + ".npz"))
    return d["pts"], d["inten"]


def main():
    ident = sys.argv[1].upper()
    park = {p["id"]: p for p in json.loads((HERE / "web" / "parks.json").read_text())}[ident]
    base = B.BUCKET + "/" + park["lidar"]
    pts, inten = fetch(base, park["lat"], park["lon"], 1000.0, 2.0)
    print("  %s points" % format(len(pts), ","))
    half, res = 1000.0, 3.0
    h = B.grid(pts, half, res)
    sd, gx, gy = B.signed_distance(B.outline(park), half, res)
    (dx, dy, rot), level, fit = B.align(h, half, res, park, sd, gx, gy)
    azimuth = park["azimuth"] + rot
    nudge_file = STORE / "points" / (ident + "_nudge.json")
    (STORE / "points").mkdir(parents=True, exist_ok=True)
    if nudge_file.exists():
        n = json.loads(nudge_file.read_text())
        a = math.radians(azimuth)
        dx += n["x"] * math.cos(a) + n["y"] * math.sin(a)
        dy += -n["x"] * math.sin(a) + n["y"] * math.cos(a)
        azimuth += n.get("turn", 0)
        level += n.get("z", 0)
    print("  fence fit %.2f: home plate %.0f ft east, %.0f ft north, centre-field bearing %.1f, field height %.1f ft" % (fit, dx, dy, azimuth, level))
    f = to_field(pts, azimuth, dx, dy, level)
    keep = (np.abs(f[:, 0]) < 700) & (f[:, 1] > -450) & (f[:, 1] < 750) & (f[:, 2] < 320) & (f[:, 2] > -40)
    f, inten = f[keep], inten[keep]
    np.savez(STORE / "points" / (ident + ".npz"), pts=f, inten=inten)
    print("  wall error ft at -45,-22.5,0,22.5,45:", wall_errors(f, park))
    draw(ident, park, "top", f, inten, (-500, 500, -320, 600), 1.0, "height")
    draw(ident, park, "bright", f, inten, (-500, 500, -320, 600), 1.0, "bright")
    ground = np.abs(f[:, 2]) < 2.5
    draw(ident, park, "infield", f[ground], inten[ground], (-100, 100, -40, 160), 0.5, "bright", 2)


if __name__ == "__main__":
    main()
