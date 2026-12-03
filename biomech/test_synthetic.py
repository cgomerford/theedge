"""Checks events.py and measures.py on a SYNTHETIC delivery whose true event times are known (no video, no model). Run:
    venv-biomech/bin/python -m biomech.test_synthetic
This tests the logic only. It says nothing about how well the pose model sees real broadcast footage; that is checked on real clips in Phase 3."""
from __future__ import annotations

import numpy as np
from scipy.signal import savgol_filter

from . import events as E
from . import measures as M

FPS, T = 60.0, 180
TRUE = {"first_move": 0.6, "leg_lift": 1.3, "foot_strike": 1.9, "release": 2.05}


def smooth(t, a, b):
    x = np.clip((t - a) / (b - a), 0, 1)
    return x * x * (3 - 2 * x)


def make(noise=1.0, seed=1):
    rng = np.random.default_rng(seed)
    t = np.arange(T) / FPS
    P = {}
    X0 = 960.0
    drift = 60 * smooth(t, .6, 1.9)
    sh_y = 540 + 80 * smooth(t, 2.1, 2.4)
    z = np.zeros(T)
    def pt(x, y): return np.stack([x + z, y + z], axis=1)
    P["nose"] = pt(X0 + drift, 500 + 70 * smooth(t, 2.1, 2.4))
    for n in ("l_eye", "r_eye", "l_ear", "r_ear"): P[n] = P["nose"].copy()
    P["l_shoulder"] = pt(X0 - 60 + drift, sh_y); P["r_shoulder"] = pt(X0 + 60 + drift, sh_y)
    P["l_hip"] = pt(X0 - 40 + drift * .8, 640 + z); P["r_hip"] = pt(X0 + 40 + drift * .8, 640 + z)
    P["l_elbow"] = pt(X0 - 80 + drift, 600 + z); P["r_elbow"] = pt(X0 + 80 + drift, 600 + z)
    down = np.clip((t - 1.3) / 0.6, 0, 1) ** 2  # accelerates toward the ground and stops abruptly at 1.9 s
    lift = 160 * smooth(t, .6, 1.3) - 160 * down
    P["l_knee"] = pt(X0 - 40 + drift * .8, 720 - lift); P["r_knee"] = pt(X0 + 40 + drift * .8, 720 + z)
    P["l_ankle"] = pt(X0 - 40 + drift * .8 - 40 * smooth(t, 1.3, 1.9), 800 - 160 * smooth(t, .6, 1.3) + 160 * down)
    P["r_ankle"] = pt(X0 + 40 + z, 800 + z)
    # hands together at the chest until 1.3 s, then apart; throwing wrist whips forward from 1.95 to 2.15 s
    glove_x = X0 - 20 + drift - 90 * smooth(t, 1.3, 1.6)
    wr_x = X0 + 20 + drift + 60 * smooth(t, 1.3, 1.6) - 70 * smooth(t, 1.95, 2.05) - 20 * smooth(t, 2.05, 2.25)
    # the hand rises to its HIGHEST point at release (2.05 s), then whips down. On a real clip peak 2D wrist speed came in that downswing, after the ball was gone, and
    # gave an arm slot of -69 degrees. NOTE: this synthetic does not reproduce that failure (the old rule is only 3 frames off here), so the real check is a real clip.
    wr_y = 600 - 60 * smooth(t, 1.3, 1.6) - 180 * smooth(t, 1.95, 2.05) + 260 * smooth(t, 2.05, 2.25)
    P["l_wrist"] = pt(glove_x, 600 - 40 * smooth(t, 1.3, 1.6)); P["r_wrist"] = pt(wr_x, wr_y)
    for n in list(P):
        noisy = P[n] + rng.normal(0, noise, P[n].shape)
        P[n] = savgol_filter(noisy, 7, 2, axis=0)
    return P


def main():
    P = make()
    ev, unit, aux = E.detect(P, FPS, "R")
    print(f"body unit {unit:.0f} px (true 300)")
    bad = 0
    for k, tv in TRUE.items():
        got = ev.get(k)
        if not got:
            print(f"  {k:12s} MISSING (true {tv:.2f} s)"); bad += 1; continue
        err = abs(got["frame"] - tv * FPS)
        print(f"  {k:12s} frame {got['frame']:3d}  true {tv * FPS:5.1f}  error {err:4.1f} frames  [{got['method']}]")
        bad += err > (12 if k == 'first_move' else 4)  # first_move starts slowly, so it is judged more loosely
    print("  also found:", [k for k in ev if k not in TRUE])
    m, flags = M.compute(P, ev, unit, aux, FPS, "R", 6.58)
    got = {k: v for k, v in m.items() if v is not None}
    print(f"measures taken: {len(got)} of {len(m)}; not taken: {[k for k, v in m.items() if v is None]}")
    print("  arm slot", m["rel_arm_slot_deg"], " release height ft", m["rel_height_ft_est"], " knee lift %", m["lift_knee_height_pct"], " tempo set->move ms", m["t_set_to_first_move_ms"])
    kc = M.kinetic_chain(P, ev, FPS, unit, "R")
    print("kinetic chain (the synthetic body has no designed pelvis-trunk-arm order, so only that it runs is checked):", kc)
    assert bad == 0, "event detection error larger than 4 frames on the synthetic delivery"
    # a clip with the pitcher lost for the whole delivery must give no events, not invented ones
    Q = {k: np.full_like(v, np.nan) for k, v in P.items()}
    ev2, unit2, _ = E.detect(Q, FPS, "R")
    assert not ev2 and unit2 is None
    print("empty tracks -> no events: ok")
    print("PASS")


if __name__ == "__main__":
    main()
