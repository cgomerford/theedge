"""Biomech Lab: find the delivery events from keypoint tracks.

Input: tracks {name: (T,2)} in pixels, y DOWN, NaN where a point was not trusted. fps. throws 'R' or 'L'.
Output: {event: {"frame", "t_ms", "method", "ok"}}  and a body unit. An event that cannot be found is simply absent (never guessed).

The broadcast centre-field camera sees the pitcher from BEHIND, so left/right on screen match his left/right, 'up the screen' is toward the plate, and depth is
squashed into the vertical axis. Rules below are starting points, tuned and checked against Statcast in Phase 3; each carries its method string.

Event        Rule
set          start of the stillness that ends at the first move (frame 0 if the clip opens on a still pitcher: a lower bound, flagged)
first_move   first sustained rise of whole-body speed above a still baseline
leg_lift     highest lead knee (knee height above the hips) after the first move
hand_break   hands separate after being together
foot_strike  lead ankle comes back down level with the rear ankle after the lift
release      highest point of the throwing wrist in the short window after foot strike
finish       trunk at its most shortened (forward flexion) after release
max_layback  only at >= 120 fps: throwing wrist furthest from the shoulder before release
"""
from __future__ import annotations

import logging
import warnings

import numpy as np

warnings.filterwarnings("ignore", message="Mean of empty slice")  # an all-NaN joint just means 'not trusted'

log = logging.getLogger("biomech.events")

BODY = ["l_shoulder", "r_shoulder", "l_elbow", "r_elbow", "l_wrist", "r_wrist", "l_hip", "r_hip", "l_knee", "r_knee", "l_ankle", "r_ankle"]
ORDER = ["set", "first_move", "leg_lift", "hand_break", "foot_strike", "max_layback", "release", "finish"]


def mid(P, a, b):
    return np.nanmean(np.stack([P[a], P[b]]), axis=0)


def sides(throws: str):
    """(throwing side prefix, lead-leg side prefix, glove-hand side prefix). Lead leg is the one opposite the throwing arm."""
    return ("r", "l", "l") if throws == "R" else ("l", "r", "r")


def body_unit(P, frames: slice) -> float | None:
    """One 'body height' in pixels = nose to mid-ankle, taken at the still frames at the start. Every percent measure is relative to this."""
    nose = P["nose"][frames, 1]
    ank = mid(P, "l_ankle", "r_ankle")[frames, 1]
    d = ank - nose
    d = d[~np.isnan(d)]
    return float(np.median(d)) if len(d) >= 2 and np.median(d) > 20 else None


def speed(series: np.ndarray, fps: float, unit: float) -> np.ndarray:
    """Speed in body-heights per second of an (T,2) track, length T (first frame copies the second)."""
    v = np.linalg.norm(np.diff(series, axis=0), axis=1) * fps / unit
    return np.concatenate([v[:1], v]) if len(v) else np.zeros(len(series))


def _smooth(a: np.ndarray, w: int = 3) -> np.ndarray:
    a = np.nan_to_num(a, nan=0.0)
    return np.convolve(a, np.ones(w) / w, mode="same")


def detect(P: dict[str, np.ndarray], fps: float, throws: str) -> tuple[dict, float | None, dict]:
    """-> (events, unit_px, aux). aux carries arrays other modules reuse (energy, trunk length)."""
    T = len(P["nose"])
    thr, lead, _glove = sides(throws)
    unit = body_unit(P, slice(0, max(5, int(.3 * fps))))
    if unit is None:
        log.error("[events.detect] no usable standing pose to set the body unit")
        return {}, None, {}
    ev: dict[str, dict] = {}

    def put(name: str, frame: int | None, method: str):
        if frame is not None and 0 <= frame < T:
            ev[name] = {"frame": int(frame), "t_ms": round(frame / fps * 1000, 1), "method": method, "ok": True}

    # whole-body energy: mean speed of the body joints, body heights per second
    # (mean of the four fastest joints: in a real leg lift only a few joints move quickly, a mean over all twelve would bury it)
    stack = np.nan_to_num(np.stack([speed(P[n], fps, unit) for n in BODY]), nan=0.0)
    energy = _smooth(np.sort(stack, axis=0)[-4:].mean(axis=0), 3)
    base = np.median(energy[: max(3, int(.25 * fps))])
    thresh = max(0.25, 3.0 * base)

    # first_move: the first frame from which the body stays above the threshold for 3 frames
    fm = next((k for k in range(1, T - 3) if np.all(energy[k:k + 3] > thresh)), None)
    if fm is not None:
        s = fm - 1
        while s > 0 and energy[s - 1] < thresh:
            s -= 1
        put("set", s, "start of the stillness before the first move" + (" (clip opens already still: lower bound)" if s == 0 else ""))
        put("first_move", fm, f"whole-body speed above {thresh:.2f} body heights/s for 3 frames")
    first = fm if fm is not None else 0

    # leg_lift: lead knee highest above the hips after the first move
    hip_y = mid(P, "l_hip", "r_hip")[:, 1]
    knee_h = (hip_y - P[f"{lead}_knee"][:, 1]) / unit  # positive = knee above the hips
    win_end = min(T, first + int(1.6 * fps))
    lift = None
    seg = knee_h[first:win_end]
    if len(seg) and not np.all(np.isnan(seg)):
        k = int(np.nanargmax(seg)) + first
        if knee_h[k] > 0.05:
            lift = k
            put("leg_lift", k, "lead knee highest above the hips")

    # hand_break: wrists together at the set, then apart
    wsep = np.linalg.norm(P["l_wrist"] - P["r_wrist"], axis=1) / unit
    if "set" in ev:
        s0 = ev["set"]["frame"]
        together = np.nanmedian(wsep[s0:s0 + 3])
        lim = max(0.25, 1.8 * together) if not np.isnan(together) else 0.25
        end = lift + int(.8 * fps) if lift is not None else min(T, first + int(1.2 * fps))
        hb = next((k for k in range(s0, min(T, end)) if wsep[k] > lim), None)
        if hb is not None and together < 0.3:
            put("hand_break", hb, f"wrists {lim:.2f} body heights apart after being together")

    # foot_strike: after the lift, lead ankle comes down level with the rear ankle
    fs = None
    if lift is not None:
        rear = "l" if lead == "r" else "r"
        d = (P[f"{lead}_ankle"][:, 1] - P[f"{rear}_ankle"][:, 1]) / unit  # negative while the lead foot is raised
        fs = next((k for k in range(lift + 1, T) if not np.isnan(d[k]) and d[k] >= -0.04), None)
        if fs is not None:
            put("foot_strike", fs, "lead ankle back level with the rear ankle after the lift")

    # release: the throwing wrist at its highest point after foot strike.
    # (Tried first: peak 2D wrist speed. From behind the pitcher that peak comes AFTER the ball is gone, as the arm whips down, so it picked the follow-through:
    #  on a real clip it was ~3 frames late, which put the hand at waist height and gave an arm slot of -69 degrees. Checked by eye on the frames.)
    # The hand is highest at or just before release for an over-the-top or three-quarter arm. It must be near or above the shoulder, or the clip's arm path is
    # not one this rule can read (a sidearm slot would sit level with the shoulder) and no release is reported rather than a guess.
    rel = None
    if fs is not None:
        wy = P[f"{thr}_wrist"][:, 1]
        sy = P[f"{thr}_shoulder"][:, 1]
        a, b = fs, min(T, fs + int(.35 * fps) + 1)
        if b - a >= 2 and not np.all(np.isnan(wy[a:b])):
            k = int(np.nanargmin(wy[a:b])) + a
            if not np.isnan(sy[k]) and wy[k] <= sy[k] + 0.10 * unit:
                rel = k
                put("release", k, "throwing wrist at its highest after foot strike (within 0.35 s), near or above the shoulder")

    # trunk length (shoulder-mid to hip-mid): shortens as the trunk flexes toward the camera axis
    trunk = np.linalg.norm(mid(P, "l_shoulder", "r_shoulder") - mid(P, "l_hip", "r_hip"), axis=1)

    # finish: trunk at its shortest after release
    if rel is not None:
        a, b = rel, min(T, rel + int(.6 * fps) + 1)
        seg = trunk[a:b]
        if len(seg) and not np.all(np.isnan(seg)):
            put("finish", int(np.nanargmin(seg)) + a, "trunk at its shortest (most forward flexion) within 0.6 s of release")

    # max_layback: only trustworthy at >= 120 fps
    if fps >= 120 and "foot_strike" in ev and rel is not None:
        d = np.linalg.norm(P[f"{thr}_wrist"] - P[f"{thr}_shoulder"], axis=1)
        a, b = ev["foot_strike"]["frame"], rel
        if b > a and not np.all(np.isnan(d[a:b])):
            put("max_layback", int(np.nanargmax(d[a:b])) + a, "throwing wrist furthest from the shoulder before release")

    return ev, unit, {"energy": energy, "trunk": trunk, "thresh": thresh}


def timing(ev: dict) -> dict[str, float]:
    """Milliseconds between every pair of detected events, in delivery order, e.g. {'set_to_first_move': 850.0}."""
    names = [n for n in ORDER if n in ev]
    return {f"{a}_to_{b}": round(ev[b]["t_ms"] - ev[a]["t_ms"], 1) for i, a in enumerate(names) for b in names[i + 1:]}
