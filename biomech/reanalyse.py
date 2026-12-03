"""Biomech Lab: recompute events, measures and overlays for a finished run from the keypoints already saved in DuckDB. No video download, no pose model.

    venv-biomech/bin/python -m biomech.reanalyse [--job data/biomech/jobs/<id>]      (default: the newest job)

Use after changing a rule in events.py or measures.py: the slow part (pose extraction, about a minute per clip) is not repeated. The clip must still be in
data/biomech/clips/ for the overlay video. Rewrites that job's result.json. Writes nothing to Supabase.
"""
from __future__ import annotations

import argparse
import json
import logging
import sys
from pathlib import Path

import numpy as np

from . import analysis, events as E, measures as M, pose, run as R, store

ROOT = Path(__file__).resolve().parent.parent
log = logging.getLogger("biomech.reanalyse")


def load_tracks(con, run_id: str, key: tuple[int, int, int], n: int) -> np.ndarray | None:
    """Smoothed keypoints (T,K,2) for one pitch from DuckDB, NaN where not trusted."""
    rows = con.execute("select frame, keypoint, x, y from keypoints where run_id=? and game_pk=? and at_bat_number=? and pitch_number=?", [run_id, *key]).fetchall()
    if not rows:
        log.error("[load_tracks] no saved keypoints for %s in run %s", key, run_id)
        return None
    T = max(r[0] for r in rows) + 1
    kp = np.full((T, len(pose.NAMES), 2), np.nan)
    idx = {n_: i for i, n_ in enumerate(pose.NAMES)}
    for f, name, x, y in rows:
        if x is not None and y is not None:
            kp[f, idx[name]] = (x, y)
    return kp


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--job")
    args = ap.parse_args(argv)
    logging.basicConfig(level=logging.INFO, format="%(message)s")
    jobs = ROOT / "data" / "biomech" / "jobs"
    job = Path(args.job) if args.job else max((d for d in jobs.iterdir() if d.is_dir()), key=lambda d: d.name)
    result = json.loads((job / "result.json").read_text())
    run_id = result["run"]["run_id"]
    con = store.connect()
    for p in result["pitches"]:
        key = (p["key"]["game_pk"], p["key"]["at_bat_number"], p["key"]["pitch_number"])
        kp = load_tracks(con, run_id, key, p["clip"]["n"])
        if kp is None:
            continue
        fps = p["clip"]["fps"]
        throws = p["statcast"].get("p_throws") or "R"
        P = pose.tracks(kp)
        ev, unit, aux = E.detect(P, fps, throws)
        old = {k: v["frame"] for k, v in p["events"].items()}
        p["events"], p["timing_ms"] = ev, E.timing(ev)
        if unit is not None:
            p["measures"], p["flags"] = M.compute(P, ev, unit, aux, fps, throws, R.height_ft(p["key"]["pitcher_id"]))
            p["chain"], p["body_unit_px"] = M.kinetic_chain(P, ev, fps, unit, throws), round(unit, 1)
        if p["quality"]["flag"] in ("ok", "low_confidence") and (unit is not None):
            has = all(k in ev for k in ("foot_strike", "release"))
            p["quality"] = {"flag": "ok", "detail": None} if has else {"flag": "low_confidence", "detail": "delivery events (foot strike, release) not found: " + ", ".join(k for k in ("foot_strike", "release") if k not in ev)}
        clip = ROOT / "data" / "biomech" / "clips" / p["filename"]
        if clip.exists():
            p.update(R.render(str(clip), clip.stem, kp, ev, fps, kp.shape[0], throws))
        else:
            log.error("[reanalyse] clip %s is not on disk: overlay not redrawn", p["filename"])
        print(f"{p['filename']}: events {old} -> {({k: v['frame'] for k, v in ev.items()})}")
        sc = p["statcast"]
        print(f"   arm slot {p['measures'].get('rel_arm_slot_deg')} (Statcast {sc.get('arm_angle')}) | release height ft {p['measures'].get('rel_height_ft_est')} (Statcast {sc.get('release_pos_z')})")
    P_ = result["pitches"]
    result["run"]["n_clean"], result["run"]["n_usable"] = len(analysis.clean_rows(P_)), len(analysis.usable_rows(P_))
    result["profile"], result["crosscheck"], result["gates"] = analysis.profile(P_), analysis.crosscheck(P_), analysis.gates(P_)
    (job / "result.json").write_text(json.dumps(result, default=R._json))
    print("rewrote", job / "result.json")
    return 0


if __name__ == "__main__":
    sys.exit(main())
