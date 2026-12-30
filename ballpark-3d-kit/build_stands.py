#!/usr/bin/env python3
"""Measure the seating decks of a park from its laser scan and save web/stands/<ID>.json.

    ~/ballpark-scans/venv/bin/python build_stands.py PHI

At each station the viewer uses around the field, a 7 ft wide slice of the scan is taken going
outward from the fence. Distances ("o") are feet outward from the fence, heights ("h") feet above
the grass. Anything listed in a part's "est" was not measured.
"""
from __future__ import annotations

import json
import subprocess
import sys
import warnings

warnings.filterwarnings("ignore")

import numpy as np
from scipy import ndimage

import build_lidar_park as B

HERE = B.HERE
STEP = 1.0              # feet between samples along a slice
REACH = 260             # furthest a slice looks from the fence, feet
JUMP = 3.5              # a height change this sharp between samples is a real break
TOL = 1.2               # how far a straight part may stray from the scan, feet
ALL = ["o0", "o1", "h0", "h1"]


def stations(ident):
    out = subprocess.run(["node", str(HERE / "ring.js"), "stations", ident], capture_output=True, check=True)
    return json.loads(out.stdout)


def slice_scan(pts, st):
    """Top surface, and any surface seen underneath it, every STEP feet outward from one station."""
    rx, ry = pts[:, 0] - st["x"], pts[:, 1] - st["y"]
    o = rx * st["nx"] + ry * st["ny"]
    side = ry * st["nx"] - rx * st["ny"]
    m = (o >= 0) & (o < REACH) & (np.abs(side) < 3.5) & (pts[:, 2] < 200)
    n, lanes = int(REACH / STEP), 7
    cell = (o[m] / STEP).astype(int) * lanes + np.clip((side[m] + 3.5).astype(int), 0, lanes - 1)
    z = pts[m, 2]

    def highest(mask, need):
        t = np.full(n * lanes, -np.inf)
        np.maximum.at(t, cell[mask], z[mask])
        t[~np.isfinite(t)] = np.nan
        t = t.reshape(n, lanes)
        seen = np.isfinite(t).sum(1)
        return np.where(seen >= need, np.nanmedian(t, axis=1), np.nan)

    top = highest(np.ones(len(z), bool), 1)
    under = highest(z < np.repeat(np.nan_to_num(top, nan=-99.0), lanes)[cell] - 9, 3)
    under[under < 3] = np.nan      # the ground is not a deck
    return top, under


def outline_of(ident):
    """The outer wall traced by hand from the scan, if this park has one."""
    path = HERE / "web" / "stands" / (ident + "_outline.json")
    return np.array(json.loads(path.read_text())["outer_wall"], float) if path.exists() else None


def outer_edge(top, st, wall):
    """Where the stands end. From the traced outline when there is one. Otherwise: past the highest
    point, where the surface drops under 30 ft (street level here is about 23 ft above the grass)."""
    if wall is not None:
        p, d = np.array([st["x"], st["y"]]), np.array([st["nx"], st["ny"]])
        hits = []
        for a, b in zip(wall, np.roll(wall, -1, axis=0)):
            e = b - a
            det = e[0] * d[1] - e[1] * d[0]
            if abs(det) < 1e-9:
                continue
            t = (e[0] * (a - p)[1] - e[1] * (a - p)[0]) / det       # distance along the ray
            u = (d[0] * (a - p)[1] - d[1] * (a - p)[0]) / det       # position along the wall
            if t > 3 and 0 <= u <= 1:
                hits.append(t)
        if hits:
            return int(min(min(hits), len(top) * STEP - 1) / STEP), False
    h = np.nan_to_num(top, nan=0.0)
    peak = int(np.argmax(h[:int(200 / STEP)]))
    for i in range(max(peak, int(20 / STEP)), len(top) - 12):
        if (h[i:i + 12] < 30).all():
            return i, False
    return int(230 / STEP), True


def straight_parts(h, a, b):
    """Split samples [a, b) into straight runs, breaking sharply at real jumps."""
    cuts = [a] + [i for i in range(a + 1, b) if abs(h[i] - h[i - 1]) > JUMP] + [b]
    runs = []

    def split(i, j):
        if j - i > 7:
            line = np.linspace(h[i], h[j - 1], j - i)
            off = np.abs(h[i:j] - line)
            k = i + int(np.argmax(off))
            if off.max() > TOL:
                k = min(max(k, i + 3), j - 3)
                split(i, k)
                split(k, j)
                return
        runs.append((i, j))

    for i, j in zip(cuts, cuts[1:]):
        split(i, j)
    return runs


def fit(h, i, j):
    """Straight line through samples [i, j) as o0, o1, h0, h1."""
    o = (np.arange(i, j) + 0.5) * STEP
    if j - i < 3:
        level = float(np.median(h[i:j]))
        return [i * STEP, j * STEP, level, level]
    slope, base = np.polyfit(o, h[i:j], 1)
    return [i * STEP, j * STEP, float(base + slope * i * STEP), float(base + slope * j * STEP)]


def kind_of(part, covered):
    o0, o1, h0, h1 = part
    slope = (h1 - h0) / (o1 - o0)
    if 0.09 <= slope <= 1.3 and o1 - o0 >= 5:          # the lowest rows rise only about 1 ft in 7
        return "seats"
    if covered and h0 > 20 and abs(slope) < 0.3:
        return "roof"
    return "walk" if abs(slope) < 0.09 else "block"


def parts_for(pts, st, wall):
    top, under = slice_scan(pts, st)
    end, open_end = outer_edge(top, st, wall)
    good = np.isfinite(top)
    h = np.interp(np.arange(len(top)), np.flatnonzero(good), top[good]) if good.any() else np.zeros(len(top))
    # single-sample spikes are rails, poles and flags
    smooth = np.array([np.median(h[max(0, i - 1):i + 2]) for i in range(len(h))])
    # light towers: anything under 11 ft deep that stands 25 ft clear of its surroundings is not seating
    opened = ndimage.grey_opening(smooth, size=int(11 / STEP))
    smooth = np.where(smooth - opened > 25, opened, smooth)
    parts = []
    for i, j in straight_parts(smooth, 0, end):
        o0, o1, h0, h1 = fit(smooth, i, j)
        covered = np.isfinite(under[i:j]).mean() > 0.5
        est = [] if good[i:j].mean() > 0.6 else list(ALL)
        parts.append({"kind": kind_of([o0, o1, h0, h1], covered), "o0": o0, "o1": o1, "h0": h0, "h1": h1, "est": est, "under": False})
    if open_end and parts:
        parts[-1]["est"] = sorted(set(parts[-1]["est"] + ["o1"]))
    # the measured fence can sit inside the scanned stand: the rows in front of it are cut off
    if parts and parts[0]["h0"] > st["h"] + 3:
        parts[0]["est"] = sorted(set(parts[0]["est"] + ["o0", "h0"]))

    # what is under an overhanging deck or roof
    seen = np.isfinite(under[:end])
    i = 0
    while i < end:
        if not seen[i]:
            i += 1
            continue
        j = i
        while j < end and seen[j] and (j == i or abs(under[j] - under[j - 1]) <= JUMP):
            j += 1
        if j - i >= 5:
            o0, o1, h0, h1 = fit(under, i, j)
            parts.append({"kind": kind_of([o0, o1, h0, h1], False), "o0": o0, "o1": o1, "h0": h0, "h1": h1, "est": [], "under": True})
        i = j
    return parts, end * STEP


def hidden_rows(parts):
    """Where a deck hangs over seats the scan could not see, carry the front deck's slope back. Estimated."""
    top = [p for p in parts if not p["under"]]
    for front, back in zip(top, top[1:]):
        if front["kind"] == "seats" and back["h0"] - front["h1"] > 9 and not any(
                p["under"] and p["o1"] > back["o0"] and p["o0"] < back["o0"] + 12 for p in parts):
            slope = (front["h1"] - front["h0"]) / (front["o1"] - front["o0"])
            depth = min(back["o1"] - back["o0"], 30, max(0, back["h0"] - 9 - front["h1"]) / max(slope, 0.2))
            if depth >= 5:
                parts.append({"kind": "seats", "o0": front["o1"], "o1": front["o1"] + depth, "h0": front["h1"],
                              "h1": front["h1"] + slope * depth, "est": list(ALL), "under": True})


def chain(all_parts):
    """Give parts that continue from one station to the next the same id."""
    next_id = 0
    previous = []
    for parts in all_parts:
        scores = []
        for a, p in enumerate(parts):
            for b, q in enumerate(previous):
                if p["kind"] != q["kind"] or p["under"] != q["under"]:
                    continue
                both = min(p["o1"], q["o1"]) - max(p["o0"], q["o0"])
                either = max(p["o1"], q["o1"]) - min(p["o0"], q["o0"])
                rise = abs((p["h0"] + p["h1"]) - (q["h0"] + q["h1"])) / 2
                if both / either > 0.35 and rise < 6:
                    scores.append((both / either - rise / 20, a, b))
        used_a, used_b = set(), set()
        for _, a, b in sorted(scores, reverse=True):
            if a not in used_a and b not in used_b:
                parts[a]["id"] = previous[b]["id"]
                used_a.add(a)
                used_b.add(b)
        for p in parts:
            if "id" not in p:
                p["id"] = next_id
                next_id += 1
        previous = parts


def smooth_chains(all_parts):
    """Median of five along each chain. Chains end at real breaks, so those stay sharp."""
    chains = {}
    for parts in all_parts:
        for p in parts:
            chains.setdefault(p["id"], []).append(p)
    for run in chains.values():
        for key in ALL:
            raw = [p[key] for p in run]
            for i, p in enumerate(run):
                p[key] = float(np.median(raw[max(0, i - 2):i + 3]))


def main():
    ident = (sys.argv[1] if len(sys.argv) > 1 else "PHI").upper()
    _, args = B.arguments([ident])
    park = {p["id"]: p for p in json.loads(args.data.read_text())}[ident]
    pts, _, _, found, _ = B.load(park, args)
    ring = stations(ident)
    near = pts[(np.abs(pts[:, 0]) < 700) & (pts[:, 1] > -450) & (pts[:, 1] < 750) & (pts[:, 2] > -3)]
    all_parts, edges, wall = [], [], outline_of(ident)
    for st in ring:
        parts, edge = parts_for(near, st, wall)
        hidden_rows(parts)
        all_parts.append(parts)
        edges.append(edge)
    chain(all_parts)
    smooth_chains(all_parts)

    out = []
    for st, parts, edge in zip(ring, all_parts, edges):
        if wall is not None:      # the far end comes from the hand-traced outline
            for p in parts:
                if not p["under"] and p["o1"] >= edge - 1.5:
                    p["est"] = sorted(set(p["est"] + ["o1"]))
        # "from" is the height of whatever is in front, so the viewer can close the step with a face
        front = st["h"]
        for p in sorted((p for p in parts if not p["under"]), key=lambda p: p["o0"]):
            p["from"] = front
            front = p["h1"]
        for p in parts:
            p.setdefault("from", p["h0"])
            for key in ALL + ["from"]:
                p[key] = round(float(p[key]), 1)
        tops = [p for p in parts if not p["under"]]
        if tops:
            max(tops, key=lambda p: p["o1"])["last"] = True
        out.append({"x": round(st["x"], 2), "y": round(st["y"], 2), "nx": round(st["nx"], 4), "ny": round(st["ny"], 4),
                    "fence_h": round(st["h"], 1), "parts": parts})
    data = {
        "park": ident,
        "about": "o = feet outward from the fence, h = feet above the grass. Fields named in a part's est list are "
                 "estimated; all others are measured from the scan. Aisle spacing is estimated.",
        "scan": found["scan"],
        "alignment": {k: found[k] for k in ("east_ft", "north_ft", "azimuth_deg", "method")},
        "aisle_every": {"stations": 5, "source": "estimated"},
        "stations": out,
    }
    target = HERE / "web" / "stands" / (ident + ".json")
    target.write_text(json.dumps(data, separators=(",", ":")))
    parts = [p for s in out for p in s["parts"]]
    print("  saved %s  %d stations, %d parts, %d with something estimated, %.0f KB"
          % (target, len(out), len(parts), sum(bool(p["est"]) for p in parts), target.stat().st_size / 1024))


if __name__ == "__main__":
    main()
