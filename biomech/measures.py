"""Biomech Lab: measures at each delivery event.

Everything is 2D and camera-relative (broadcast centre-field view, from behind the pitcher). Percent measures are percent of one body unit (nose to mid-ankle, in pixels, from
events.body_unit). A measure that cannot be taken from trusted keypoints is None with a note in flags: never estimated.

Honest limits of this camera angle (also stated on the page):
  * Depth is squashed into the vertical axis, so stride length, trunk forward lean and hip-shoulder separation are APPROXIMATIONS, flagged 'approx'.
  * Hip-shoulder separation uses the apparent width of the shoulder and hip lines: rotation = acos(width / widest width seen in the clip), shoulders minus hips.
  * Trunk forward lean / finish flexion use the apparent trunk length: acos(length / longest length seen in the clip).
  * rel_height_ft_est uses standard body proportions (nose at 93.6% of stature, ankle at 3.9%) and his listed height. Compare with Statcast release_pos_z.
"""
from __future__ import annotations

import math

import numpy as np

from . import events as E

NOSE_FRAC, ANKLE_FRAC = 0.936, 0.039  # standard anthropometry, fraction of stature

# measure name -> (event it is read at, label for the page)
MEASURES = {
    "set_hand_height_pct": "Hands height at the set (% of body)", "set_glove_x_pct": "Glove side-to-side vs chest at the set", "set_glove_y_pct": "Glove height vs chest at the set",
    "set_head_x_pct": "Head side-to-side at the set", "set_head_y_pct": "Head height at the set",
    "lift_knee_height_pct": "Knee height at peak leg lift", "lift_time_to_peak_ms": "Time from first move to peak leg lift (ms)",
    "fs_stride_len_pct": "Stride length at foot strike (approx)", "fs_stride_dir_deg": "Stride direction, open + / closed - (approx)",
    "fs_hip_shoulder_sep_deg": "Hip-shoulder separation at foot strike (approx)", "fs_elbow_height_pct": "Elbow height vs shoulder at foot strike",
    "fs_glove_x_pct": "Glove side-to-side vs chest at foot strike", "fs_glove_y_pct": "Glove height vs chest at foot strike", "fs_trunk_lean_deg": "Trunk lean at foot strike",
    "layback_deg": "Max layback", "rel_arm_slot_deg": "Arm slot at release", "rel_height_pct": "Release height (% of body)", "rel_height_ft_est": "Release height (ft, estimate)",
    "rel_side_pct": "Release side vs hips (toward throwing arm +)", "rel_trunk_fwd_deg": "Trunk forward tilt at release (approx)", "rel_trunk_lat_deg": "Trunk lateral tilt at release",
    "rel_lead_knee_deg": "Lead-knee angle at release", "rel_head_x_pct": "Head side-to-side at release", "rel_head_y_pct": "Head height at release",
    "fin_trunk_flexion_deg": "Trunk flexion at the finish (approx)", "fin_balance_pct": "Balance: body centre vs lead foot at the finish", "fin_arm_past_lead_leg_pct": "Throwing wrist below lead knee at the finish",
    "t_set_to_first_move_ms": "Set to first move (ms)", "t_lift_to_foot_strike_ms": "Leg lift to foot strike (ms)", "t_foot_strike_to_release_ms": "Foot strike to release (ms)",
}


def _f(x) -> float | None:
    try:
        x = float(x)
    except (TypeError, ValueError):
        return None
    return None if math.isnan(x) or math.isinf(x) else round(x, 3)


def _pt(P, name, k):
    p = P[name][k]
    return None if np.any(np.isnan(p)) else p


def _angle3(a, b, c):
    ba, bc = a - b, c - b
    d = np.linalg.norm(ba) * np.linalg.norm(bc)
    return math.degrees(math.acos(max(-1.0, min(1.0, float(np.dot(ba, bc) / d))))) if d else None


def compute(P: dict[str, np.ndarray], ev: dict, unit: float, aux: dict, fps: float, throws: str, height_ft: float | None) -> tuple[dict, dict]:
    """-> (measures {name: float|None}, flags {name: note})"""
    thr, lead, glove = E.sides(throws)
    rear = "l" if lead == "r" else "r"
    m: dict[str, float | None] = {k: None for k in MEASURES}
    flags: dict[str, str] = {}
    T = len(P["nose"])

    def frame(name):
        return ev[name]["frame"] if name in ev else None

    def need(measure, *pts):
        if any(p is None for p in pts):
            flags[measure] = "keypoint not trusted at that frame"
            return False
        return True

    sh_mid = lambda k: None if (_pt(P, "l_shoulder", k) is None or _pt(P, "r_shoulder", k) is None) else (P["l_shoulder"][k] + P["r_shoulder"][k]) / 2
    hip_mid = lambda k: None if (_pt(P, "l_hip", k) is None or _pt(P, "r_hip", k) is None) else (P["l_hip"][k] + P["r_hip"][k]) / 2
    chest = lambda k: None if (sh_mid(k) is None or hip_mid(k) is None) else sh_mid(k) + .25 * (hip_mid(k) - sh_mid(k))
    ground_y = _f(np.nanmedian(P[f"{rear}_ankle"][: max(3, frame("set") + 3 if frame("set") is not None else 3), 1]))

    # widest apparent widths and longest trunk seen in the clip = the "face on" / upright references
    sw = np.linalg.norm(P["l_shoulder"] - P["r_shoulder"], axis=1)
    hw = np.linalg.norm(P["l_hip"] - P["r_hip"], axis=1)
    sw_ref, hw_ref, tr_ref = np.nanmax(sw), np.nanmax(hw), np.nanmax(aux["trunk"])
    rot = lambda w, ref: math.degrees(math.acos(max(-1.0, min(1.0, w / ref)))) if ref else None
    tilt = lambda k: None if np.isnan(aux["trunk"][k]) else rot(aux["trunk"][k], tr_ref)

    def head(k):
        n, h = _pt(P, "nose", k), hip_mid(k)
        return None if n is None or h is None else ((n[0] - h[0]) / unit * 100, (h[1] - n[1]) / unit * 100)

    def lean(k):  # trunk lean from vertical, + toward the right of the picture
        s, h = sh_mid(k), hip_mid(k)
        return None if s is None or h is None else math.degrees(math.atan2(s[0] - h[0], h[1] - s[1]))

    # ---- set
    if (k := frame("set")) is not None:
        lw, rw, ch = _pt(P, "l_wrist", k), _pt(P, "r_wrist", k), chest(k)
        gl = _pt(P, f"{glove}_wrist", k)
        if need("set_hand_height_pct", lw, rw) and ground_y is not None:
            m["set_hand_height_pct"] = _f((ground_y - (lw[1] + rw[1]) / 2) / unit * 100)
        if need("set_glove_x_pct", gl, ch):
            m["set_glove_x_pct"], m["set_glove_y_pct"] = _f((gl[0] - ch[0]) / unit * 100), _f((ch[1] - gl[1]) / unit * 100)
        if (h := head(k)) is not None:
            m["set_head_x_pct"], m["set_head_y_pct"] = _f(h[0]), _f(h[1])
        else:
            flags["set_head_x_pct"] = "keypoint not trusted at that frame"
        if "set" in ev and ev["set"]["method"].endswith("lower bound)"):
            flags["t_set_to_first_move_ms"] = "clip opens already still: a lower bound"
    if "set" in ev and "first_move" in ev:
        m["t_set_to_first_move_ms"] = _f(ev["first_move"]["t_ms"] - ev["set"]["t_ms"])

    # ---- leg lift
    if (k := frame("leg_lift")) is not None and ground_y is not None:
        kn = _pt(P, f"{lead}_knee", k)
        if need("lift_knee_height_pct", kn):
            m["lift_knee_height_pct"] = _f((ground_y - kn[1]) / unit * 100)
    if "leg_lift" in ev and "first_move" in ev:
        m["lift_time_to_peak_ms"] = _f(ev["leg_lift"]["t_ms"] - ev["first_move"]["t_ms"])

    # ---- foot strike
    if (k := frame("foot_strike")) is not None:
        la, ra = _pt(P, f"{lead}_ankle", k), _pt(P, f"{rear}_ankle", k)
        if need("fs_stride_len_pct", la, ra):
            d = la - ra
            m["fs_stride_len_pct"] = _f(float(np.linalg.norm(d)) / unit * 100)
            open_sign = -1.0 if throws == "R" else 1.0  # RHP lead foot is his left: landing further left = open
            m["fs_stride_dir_deg"] = _f(math.degrees(math.atan2(open_sign * d[0], ra[1] - la[1])))
            flags["fs_stride_len_pct"] = flags["fs_stride_dir_deg"] = "approx: depth is squashed in this view"
        rs, rh = rot(sw[k], sw_ref), rot(hw[k], hw_ref)
        m["fs_hip_shoulder_sep_deg"] = _f(rs - rh) if rs is not None and rh is not None else None
        flags["fs_hip_shoulder_sep_deg"] = "approx: from apparent shoulder and hip widths"
        el, shd = _pt(P, f"{thr}_elbow", k), _pt(P, f"{thr}_shoulder", k)
        if need("fs_elbow_height_pct", el, shd):
            m["fs_elbow_height_pct"] = _f((shd[1] - el[1]) / unit * 100)
        gl, ch = _pt(P, f"{glove}_wrist", k), chest(k)
        if need("fs_glove_x_pct", gl, ch):
            m["fs_glove_x_pct"], m["fs_glove_y_pct"] = _f((gl[0] - ch[0]) / unit * 100), _f((ch[1] - gl[1]) / unit * 100)
        m["fs_trunk_lean_deg"] = _f(lean(k))
    if "leg_lift" in ev and "foot_strike" in ev:
        m["t_lift_to_foot_strike_ms"] = _f(ev["foot_strike"]["t_ms"] - ev["leg_lift"]["t_ms"])

    # ---- layback (only produced at >= 120 fps by events.detect)
    if (k := frame("max_layback")) is not None:
        a, b = _pt(P, f"{thr}_shoulder", k), _pt(P, f"{thr}_wrist", k)
        if need("layback_deg", a, b):
            m["layback_deg"] = _f(math.degrees(math.atan2(a[1] - b[1], abs(b[0] - a[0]))))
    else:
        flags["layback_deg"] = f"not measured: needs >= 120 fps and a side view (clip is {fps:.0f} fps)"

    # ---- release
    if (k := frame("release")) is not None:
        wr, shd = _pt(P, f"{thr}_wrist", k), _pt(P, f"{thr}_shoulder", k)
        hm = hip_mid(k)
        if need("rel_arm_slot_deg", wr, shd):
            m["rel_arm_slot_deg"] = _f(math.degrees(math.atan2(shd[1] - wr[1], abs(wr[0] - shd[0]))))  # 0 = level with the shoulder, 90 = straight up
        if wr is not None and ground_y is not None:
            m["rel_height_pct"] = _f((ground_y - wr[1]) / unit * 100)
            if height_ft:
                stature_px = unit / (NOSE_FRAC - ANKLE_FRAC)
                g = ground_y + ANKLE_FRAC * stature_px
                m["rel_height_ft_est"] = _f((g - wr[1]) / stature_px * height_ft)
        if wr is not None and hm is not None:
            m["rel_side_pct"] = _f((wr[0] - hm[0]) / unit * 100 * (1 if throws == "R" else -1))
        m["rel_trunk_fwd_deg"] = _f(tilt(k))
        flags["rel_trunk_fwd_deg"] = "approx: from apparent trunk length"
        m["rel_trunk_lat_deg"] = _f(lean(k))
        h_, kn_, a_ = _pt(P, f"{lead}_hip", k), _pt(P, f"{lead}_knee", k), _pt(P, f"{lead}_ankle", k)
        if need("rel_lead_knee_deg", h_, kn_, a_):
            m["rel_lead_knee_deg"] = _f(_angle3(h_, kn_, a_))
        if (h := head(k)) is not None:
            m["rel_head_x_pct"], m["rel_head_y_pct"] = _f(h[0]), _f(h[1])
    if "foot_strike" in ev and "release" in ev:
        m["t_foot_strike_to_release_ms"] = _f(ev["release"]["t_ms"] - ev["foot_strike"]["t_ms"])

    # ---- finish
    if (k := frame("finish")) is not None:
        m["fin_trunk_flexion_deg"] = _f(tilt(k))
        flags["fin_trunk_flexion_deg"] = "approx: from apparent trunk length"
        s, h, la, wr, kn = sh_mid(k), hip_mid(k), _pt(P, f"{lead}_ankle", k), _pt(P, f"{thr}_wrist", k), _pt(P, f"{lead}_knee", k)
        if need("fin_balance_pct", s, h, la):
            m["fin_balance_pct"] = _f(((s[0] + h[0]) / 2 - la[0]) / unit * 100)
        if need("fin_arm_past_lead_leg_pct", wr, kn):
            m["fin_arm_past_lead_leg_pct"] = _f((wr[1] - kn[1]) / unit * 100)

    return m, flags


def kinetic_chain(P: dict[str, np.ndarray], ev: dict, fps: float, unit: float, throws: str) -> dict:
    """Time of peak speed of the pelvis, trunk and throwing wrist between foot strike and the finish (or 0.3 s after release); and whether they peak in that order."""
    out = {"peak_speed_pelvis_ms": None, "peak_speed_trunk_ms": None, "peak_speed_arm_ms": None, "kinetic_order_ok": None}
    if "foot_strike" not in ev or "release" not in ev:
        return out
    a = ev["foot_strike"]["frame"]
    b = ev["finish"]["frame"] if "finish" in ev else min(len(P["nose"]) - 1, ev["release"]["frame"] + int(.3 * fps))
    if b - a < 3:
        return out
    thr = E.sides(throws)[0]
    series = {"pelvis": (P["l_hip"] + P["r_hip"]) / 2, "trunk": (P["l_shoulder"] + P["r_shoulder"]) / 2, "arm": P[f"{thr}_wrist"]}
    peaks = {}
    for name, s in series.items():
        sp = E.speed(s, fps, unit)[a:b + 1]
        if np.all(np.isnan(sp)):
            return out
        peaks[name] = (int(np.nanargmax(sp)) + a) / fps * 1000
    out.update(peak_speed_pelvis_ms=_f(peaks["pelvis"]), peak_speed_trunk_ms=_f(peaks["trunk"]), peak_speed_arm_ms=_f(peaks["arm"]),
               kinetic_order_ok=bool(peaks["pelvis"] <= peaks["trunk"] <= peaks["arm"]))
    return out
