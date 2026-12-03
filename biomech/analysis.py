"""Biomech Lab: analysis over the clean pitches of a run. Pure Python, no video, no network. Output is plain JSON for the admin page.

  profile()    A. delivery profile: each measure by pitch type, mean / SD / n, and the gap from his fastball average
  crosscheck() video arm slot vs Statcast arm_angle, video release height vs Statcast release_pos_z (r, mean error)
  gates()      B (tipping), C (velocity) and D (count splits) need far more pitches than a handful. Below the minimum the answer is 'too few pitches', never a result.

Wording rule: these describe what was measured. Measures that move together are associations, never causes.
"""
from __future__ import annotations

import math

from .measures import MEASURES

FASTBALL_ORDER = ["FF", "SI", "FT", "FC"]
MIN_PER_SIDE_TIPPING = 150   # clean clips on EACH side of a comparison (fastball vs not)
MIN_FASTBALLS_VELOCITY = 100  # clean fastballs by one pitcher
MIN_PER_SPLIT = 30            # clean clips in one count / inning / runner group
MIN_FOR_PROFILE_SD = 3        # an SD from fewer than three pitches is not shown


def _mean_sd(xs: list[float]) -> tuple[float | None, float | None]:
    if not xs:
        return None, None
    m = sum(xs) / len(xs)
    sd = math.sqrt(sum((x - m) ** 2 for x in xs) / (len(xs) - 1)) if len(xs) >= MIN_FOR_PROFILE_SD else None
    return round(m, 3), round(sd, 3) if sd is not None else None


def clean_rows(pitches: list[dict]) -> list[dict]:
    """Passed every quality check. Used for statistics ACROSS pitches (profile, gates), where one weak clip would distort the group."""
    return [p for p in pitches if p.get("quality", {}).get("flag") == "ok"]


def usable_rows(pitches: list[dict]) -> list[dict]:
    """Any clip that gave at least one measure and was not rejected as the wrong shot, a camera cut or too low a frame rate.
    Used for the INDIVIDUAL analysis, which must work on 1 or 2 clips: a clip missing one event still gets every measure that could be taken."""
    bad = {"wrong_shot", "camera_cut", "low_fps"}
    return [p for p in pitches if p.get("quality", {}).get("flag") not in bad and any(v is not None for v in (p.get("measures") or {}).values())]


def profile(pitches: list[dict]) -> dict:
    rows = clean_rows(pitches)
    by: dict[str, list[dict]] = {}
    for p in rows:
        t = p.get("statcast", {}).get("pitch_type")
        if t:
            by.setdefault(t, []).append(p)
    ref = next((t for t in FASTBALL_ORDER if t in by), None)
    out: dict[str, dict] = {}
    for t, ps in by.items():
        ms = {}
        for name in MEASURES:
            xs = [p["measures"][name] for p in ps if p["measures"].get(name) is not None]
            m, sd = _mean_sd(xs)
            ms[name] = {"n": len(xs), "mean": m, "sd": sd}
        out[t] = {"n": len(ps), "measures": ms}
    if ref:
        for t, d in out.items():
            for name, c in d["measures"].items():
                r = out[ref]["measures"][name]
                c["gap_vs_fastball"] = None if t == ref or c["mean"] is None or r["mean"] is None else round(c["mean"] - r["mean"], 3)
                c["outside_1sd"] = None if c["gap_vs_fastball"] is None or r["sd"] is None else abs(c["gap_vs_fastball"]) > r["sd"]
    return {"fastball_type": ref, "pitch_types": out, "n_clean": len(rows), "n_total": len(pitches)}


def _corr(a: list[float], b: list[float]) -> float | None:
    n = len(a)
    if n < 3:
        return None
    ma, mb = sum(a) / n, sum(b) / n
    va, vb = sum((x - ma) ** 2 for x in a), sum((y - mb) ** 2 for y in b)
    return None if va == 0 or vb == 0 else round(sum((x - ma) * (y - mb) for x, y in zip(a, b)) / math.sqrt(va * vb), 3)


def crosscheck(pitches: list[dict]) -> dict:
    rows = usable_rows(pitches)  # pair by pair, so it works from a single clip; r needs 3 or more

    def pair(video_key: str, sc_key: str) -> dict:
        xs = [(p["measures"].get(video_key), p.get("statcast", {}).get(sc_key)) for p in rows]
        xs = [(v, s) for v, s in xs if v is not None and s is not None]
        v, s = [x[0] for x in xs], [x[1] for x in xs]
        return {
            "n": len(xs), "r": _corr(v, s),
            "mean_error": round(sum(a - b for a, b in xs) / len(xs), 3) if xs else None,       # video minus Statcast, signed
            "mean_abs_error": round(sum(abs(a - b) for a, b in xs) / len(xs), 3) if xs else None,
            "points": [{"video": round(a, 2), "statcast": round(b, 2)} for a, b in xs],
            "note": "r needs at least 3 clean pitches, and is only meaningful with many more" if len(xs) < 20 else None,
        }
    return {"arm_slot": pair("rel_arm_slot_deg", "arm_angle"), "release_height": pair("rel_height_ft_est", "release_pos_z")}


def gates(pitches: list[dict]) -> dict:
    rows = clean_rows(pitches)
    fb = sum(1 for p in rows if p.get("statcast", {}).get("pitch_type") in FASTBALL_ORDER)
    other = len(rows) - fb
    tip_n = min(fb, other)
    return {
        "tipping": {"status": "ok_to_run" if tip_n >= MIN_PER_SIDE_TIPPING else "too_few_pitches", "n_fastball": fb, "n_other": other, "min_per_side": MIN_PER_SIDE_TIPPING},
        "velocity": {"status": "ok_to_run" if fb >= MIN_FASTBALLS_VELOCITY else "too_few_pitches", "n_fastball": fb, "min": MIN_FASTBALLS_VELOCITY},
        "splits": {"status": "ok_to_run" if len(rows) >= 4 * MIN_PER_SPLIT else "too_few_pitches", "n_clean": len(rows), "min_per_group": MIN_PER_SPLIT},
    }
