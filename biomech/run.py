"""Biomech Lab: the one command.

    venv-biomech/bin/python -m biomech.run --links-file data/biomech/links.txt --out data/biomech/analysis/latest
    venv-biomech/bin/python -m biomech.run URL [URL ...]
    venv-biomech/bin/python -m biomech.run --pitcher 694819 --start 2026-09-01 --end 2026-09-30 [--limit 40]
    add --upsert to also write the derived numbers to Supabase (after the migration has been applied)

Per clip: link -> play page + game feed (public) -> clip (biomech.clips, 1 request/s) -> first camera shot -> find and follow the pitcher -> RTMPose-wholebody ->
clean/smooth -> events -> measures -> join to Statcast -> local overlay video + freeze frames. Then the analysis over all clean clips.

Outputs (all local, under --out): result.json (what the admin page reads), status.json, and overlay videos / freeze frames in data/biomech/overlays/.
Footage never leaves this machine; only numbers can be upserted. A clip that fails a quality check is excluded and logged with the reason, never estimated.
"""
from __future__ import annotations

import argparse
import hashlib
import io
import json
import logging
import re
import subprocess
import sys
import time
import uuid
from datetime import datetime, timezone
from pathlib import Path

import cv2
import numpy as np
import pandas as pd

from . import analysis, clips, events as E, measures as M, pose, store

ROOT = Path(__file__).resolve().parent.parent
OVERLAYS = ROOT / "data" / "biomech" / "overlays"
CODE_VERSION = "biomech-0.1"
POSE_MODEL = "rtmw-dw-x-l 384x288 (RTMPose-wholebody via rtmlib)"
DETECTOR = "yolox-m (humanart)"
LOW_FPS = 29.0   # below this the arm measures are not trustworthy
FONT = ROOT / "src" / "lib" / "postgame" / "cards" / "fonts" / "RedHatDisplay-700.ttf"  # Red Hat only, even on a local overlay video

log = logging.getLogger("biomech.run")


def say(msg: str) -> None:
    print(msg, flush=True)


# ---- Statcast join ---------------------------------------------------------------------------------------------------------------------------------------
def statcast_rows(pitcher_id: int, year: int) -> pd.DataFrame | None:
    """The pitcher's Statcast pitch CSV for a season (public, cached 12 h under data/biomech/cache, 1 request/s)."""
    cache = clips.CACHE_DIR / f"statcast_{pitcher_id}_{year}.csv"
    if cache.exists() and time.time() - cache.stat().st_mtime < 12 * 3600:
        return pd.read_csv(cache)
    url = (f"{clips.SAVANT}/statcast_search/csv?all=true&type=details&hfGT=R%7CF%7CD%7CL%7CW%7C&hfSea={year}%7C&player_type=pitcher"
           f"&pitchers_lookup%5B%5D={pitcher_id}&min_pitches=0")
    r = clips._get(url, timeout=180)
    if r is None or r.status_code != 200 or r.text.lstrip().startswith("<"):
        log.error("[statcast_rows] Statcast CSV unavailable for %s %s (HTTP %s)", pitcher_id, year, getattr(r, "status_code", "n/a"))
        return None
    clips.CACHE_DIR.mkdir(parents=True, exist_ok=True)
    df = pd.read_csv(io.StringIO(r.content.decode("utf-8-sig")))  # strip the BOM that would corrupt the first header
    df.to_csv(cache, index=False)
    return df


STAT_FIELDS = ["game_date", "pitch_type", "pitch_name", "release_speed", "release_pos_x", "release_pos_z", "release_extension", "release_spin_rate", "spin_axis", "arm_angle",
               "balls", "strikes", "inning", "inning_topbot", "on_1b", "on_2b", "on_3b", "stand", "p_throws", "description", "pitcher_days_since_prev_game"]


def statcast_join(info: dict) -> dict:
    """The Statcast row for this clip on (game_pk, at_bat_number, pitch_number). Empty dict, logged, if it cannot be found."""
    year = int(str(info.get("game_date") or datetime.now().year)[:4])
    df = statcast_rows(int(info["pitcher_id"]), year)
    if df is None:
        return {}
    hit = df[(df.game_pk == info["game_pk"]) & (df.at_bat_number == info["at_bat_number"]) & (df.pitch_number == info["pitch_number"])]
    if hit.empty:
        log.error("[statcast_join] no Statcast row for %s/%s/%s", info["game_pk"], info["at_bat_number"], info["pitch_number"])
        return {}
    row = hit.iloc[0]
    out = {}
    for f in STAT_FIELDS:
        v = row.get(f)
        out[f] = None if v is None or (isinstance(v, float) and np.isnan(v)) else (v.item() if hasattr(v, "item") else v)
    for f in ("on_1b", "on_2b", "on_3b"):
        out[f] = out[f] is not None
    out["delivery"] = "stretch" if (out["on_1b"] or out["on_2b"] or out["on_3b"]) else "windup"  # approximation: some pitchers use the stretch with the bases empty
    return out


_height_cache: dict[int, float | None] = {}


def height_ft(pitcher_id: int) -> float | None:
    if pitcher_id in _height_cache:
        return _height_cache[pitcher_id]
    r = clips._get(f"https://statsapi.mlb.com/api/v1/people/{pitcher_id}")
    val = None
    try:
        m = re.match(r"(\d+)'\s*(\d+)", r.json()["people"][0]["height"]) if r is not None and r.status_code == 200 else None
        val = int(m.group(1)) + int(m.group(2)) / 12 if m else None
    except (ValueError, KeyError, IndexError):
        pass
    if val is None:
        log.error("[height_ft] no listed height for %s: release height in feet will not be estimated", pitcher_id)
    _height_cache[pitcher_id] = val
    return val


# ---- overlay video + freeze frames -----------------------------------------------------------------------------------------------------------------------
def _labels(img: np.ndarray, items: list[tuple[str, tuple[int, int]]], size: int = 24) -> np.ndarray:
    """Draw dark pills with white Red Hat text. One PIL pass per frame (a missing font must not lose the clip)."""
    if not items:
        return img
    try:
        from PIL import Image, ImageDraw, ImageFont

        im = Image.fromarray(cv2.cvtColor(img, cv2.COLOR_BGR2RGB))
        d = ImageDraw.Draw(im)
        f = ImageFont.truetype(str(FONT), size)
        for text, xy in items:
            w = d.textlength(text, font=f)
            d.rounded_rectangle([xy[0] - 8, xy[1] - 4, xy[0] + w + 8, xy[1] + size + 6], radius=6, fill=(26, 26, 26))
            d.text(xy, text, font=f, fill=(255, 255, 255))
        return cv2.cvtColor(np.array(im), cv2.COLOR_RGB2BGR)
    except Exception as e:
        log.error("[_labels] could not draw text: %s", e)
        return img


def _ang(a, b, c) -> float | None:
    if any(np.any(np.isnan(v)) for v in (a, b, c)):
        return None
    ba, bc = a - b, c - b
    d = np.linalg.norm(ba) * np.linalg.norm(bc)
    return float(np.degrees(np.arccos(np.clip(np.dot(ba, bc) / d, -1, 1)))) if d else None


def render(path: str, out_stem: str, kp: np.ndarray, ev: dict, fps: float, n: int, throws: str) -> dict:
    """Overlay -> data/biomech/overlays/{stem}.mp4 (h264, plays in a browser) and a JPEG at foot strike, release and finish.
    Drawn on every frame: skeleton (orange; throwing arm yellow), shoulder line (yellow) and hip line (blue) so the separation can be seen, angle labels on the
    throwing elbow and lead knee, the current phase, and a timeline with a tick per event."""
    OVERLAYS.mkdir(parents=True, exist_ok=True)
    cap = cv2.VideoCapture(path)
    W, H = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH)), int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
    tmp = OVERLAYS / f"{out_stem}.tmp.mp4"
    vw = cv2.VideoWriter(str(tmp), cv2.VideoWriter_fourcc(*"mp4v"), fps, (W, H))
    order = [e_ for e_ in E.ORDER if e_ in ev]
    freeze_at = {ev[k]["frame"]: k for k in ("foot_strike", "release", "finish") if k in ev}
    freeze: dict[str, str] = {}
    ORANGE, WHITE, YELLOW, BLUE = (34, 87, 255), (255, 255, 255), (71, 224, 253), (228, 123, 43)  # BGR
    names = pose.NAMES
    ix = names.index
    thr, lead, _ = E.sides(throws)
    arm_pts = {f"{thr}_shoulder", f"{thr}_elbow", f"{thr}_wrist"}

    def pt(t, nm):
        v = kp[t, ix(nm)]
        return None if np.any(np.isnan(v)) else (int(v[0]), int(v[1]))

    for t in range(n):
        ok, frame = cap.read()
        if not ok:
            break
        for a, b in pose.SKELETON:
            pa, pb = pt(t, a), pt(t, b)
            if pa and pb:
                cv2.line(frame, pa, pb, YELLOW if (a in arm_pts and b in arm_pts) else ORANGE, 4 if (a in arm_pts and b in arm_pts) else 3, cv2.LINE_AA)
        for a, b, col in (("l_shoulder", "r_shoulder", YELLOW), ("l_hip", "r_hip", BLUE)):  # the two lines whose angle is the hip-shoulder separation
            pa, pb = pt(t, a), pt(t, b)
            if pa and pb:
                cv2.line(frame, pa, pb, col, 6, cv2.LINE_AA)
        for i, nm in enumerate(names):
            if not np.any(np.isnan(kp[t, i])):
                cv2.circle(frame, (int(kp[t, i, 0]), int(kp[t, i, 1])), 3 if "tip" in nm else 5, WHITE, -1, cv2.LINE_AA)
        y = H - 24
        cv2.line(frame, (40, y), (W - 40, y), (200, 200, 200), 3)
        for k in order:
            x = 40 + int((W - 80) * ev[k]["frame"] / max(1, n - 1))
            cv2.line(frame, (x, y - 10), (x, y + 10), ORANGE, 3)
        cv2.circle(frame, (40 + int((W - 80) * t / max(1, n - 1)), y), 8, WHITE, -1)
        labels = []
        phase = next((k for k in reversed(order) if ev[k]["frame"] <= t), None)
        labels.append((f"{phase.replace('_', ' ').upper() if phase else 'BEFORE SET'}  ·  {t / fps:0.2f}s", (24, 20)))
        for a, b, c in ((f"{thr}_shoulder", f"{thr}_elbow", f"{thr}_wrist"), (f"{lead}_hip", f"{lead}_knee", f"{lead}_ankle")):
            pa, pb, pc = (kp[t, ix(v)] for v in (a, b, c))
            g = _ang(pa, pb, pc)
            if g is not None:
                labels.append((f"{g:.0f}°", (int(pb[0]) + 10, int(pb[1]) - 14)))
        frame = _labels(frame, labels, 22)
        vw.write(frame)
        if t in freeze_at:
            jpg = f"{out_stem}_{freeze_at[t]}.jpg"
            cv2.imwrite(str(OVERLAYS / jpg), frame, [cv2.IMWRITE_JPEG_QUALITY, 88])
            freeze[freeze_at[t]] = jpg
    cap.release()
    vw.release()
    final = OVERLAYS / f"{out_stem}.mp4"
    try:
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(tmp), "-c:v", "libx264", "-pix_fmt", "yuv420p", "-movflags", "+faststart", str(final)], check=True, timeout=600)
    except (subprocess.SubprocessError, OSError) as e:
        log.error("[render] ffmpeg re-encode failed for %s: %s", out_stem, e)
        return {"overlay": None, "freeze": freeze}
    finally:
        tmp.unlink(missing_ok=True)
    return {"overlay": final.name, "freeze": freeze}


# ---- one clip --------------------------------------------------------------------------------------------------------------------------------------------
def process_clip(info: dict, path: Path, run_id: str, con, idx: int, total: int) -> dict:
    key = (int(info["game_pk"]), int(info["at_bat_number"]), int(info["pitch_number"]))
    stem = path.stem
    sc = statcast_join(info)
    throws = (sc.get("p_throws") or "R")
    sha = hashlib.sha256(path.read_bytes()).hexdigest()
    cap = cv2.VideoCapture(str(path))
    fps = cap.get(cv2.CAP_PROP_FPS) or 0.0
    meta = {"fps": round(fps, 3), "width": int(cap.get(cv2.CAP_PROP_FRAME_WIDTH)), "height": int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT)), "n": int(cap.get(cv2.CAP_PROP_FRAME_COUNT))}
    cap.release()
    out = {"key": {"pitcher_id": int(info["pitcher_id"]), "game_pk": key[0], "at_bat_number": key[1], "pitch_number": key[2]}, "play_id": info["play_id"], "title": info["title"],
           "filename": path.name, "statcast": sc, "clip": {**meta, "sha256": sha}, "events": {}, "timing_ms": {}, "measures": {}, "flags": {}, "chain": {}, "overlay": None, "freeze": {}}

    def finish(flag: str, detail: str | None, seg_end=None):
        out["quality"] = {"flag": flag, "detail": detail}
        store.save_clip(con, key, info["play_id"], str(path.relative_to(ROOT)) if path.is_relative_to(ROOT) else str(path), sha, meta, seg_end, flag, detail)
        if flag != "ok":
            log.error("[process_clip] %s excluded: %s (%s)", path.name, flag, detail)
        return out

    if fps < LOW_FPS:
        return finish("low_fps", f"{fps:.1f} fps")
    _, seg_end, problem = pose.first_segment(str(path), fps=fps)
    if problem == "camera_cut":
        return finish("camera_cut", f"the first camera shot ends at frame {seg_end}, too short for a delivery", seg_end)
    say(f"[run] clip {idx}/{total} {path.name}: tracking the pitcher ({meta['n']} frames)")
    raw = pose.extract(str(path), seg_end, on_frame=lambda t, n: say(f"[run]   frame {t + 1}/{n}") if (t + 1) % 25 == 0 else None)
    if raw is None:
        return finish("wrong_shot", "no pitcher found where he should be on the pitching camera", seg_end)
    found_frac = float(raw["found"].mean())
    cleaned, interp = pose.clean(raw["kp"], raw["conf"], raw["fps"] or fps)
    P = pose.tracks(cleaned)
    ev, unit, aux = E.detect(P, raw["fps"] or fps, throws)
    out["events"] = ev
    out["timing_ms"] = E.timing(ev)
    key_idx = [pose.NAMES.index(j) for j in pose.KEY_JOINTS]
    key_clear = float((raw["conf"][:, key_idx] >= pose.CONF_MIN).mean())  # share of key-joint readings above the confidence cut
    rows = store.save_keypoints(con, run_id, key, raw["fps"] or fps, raw["kp"], raw["conf"], cleaned, interp, raw["box"])
    say(f"[run]   {rows} keypoint rows saved locally; pitcher found in {found_frac:.0%} of frames, {key_clear:.0%} of key-joint readings clear")
    if found_frac < .7:
        finish("pitcher_lost", f"pitcher found in only {found_frac:.0%} of frames")
    elif key_clear < .7:
        finish("low_confidence", f"only {key_clear:.0%} of key-joint readings were clear")
    elif unit is None or not all(k in ev for k in ("foot_strike", "release")):
        finish("low_confidence", "delivery events (foot strike, release) not found: " + ", ".join(k for k in ("foot_strike", "release") if k not in ev))
    else:
        finish("ok", None, seg_end)
    if unit is not None:
        m, flags = M.compute(P, ev, unit, aux, raw["fps"] or fps, throws, height_ft(int(info["pitcher_id"])))
        out["measures"], out["flags"] = m, flags
        out["chain"] = M.kinetic_chain(P, ev, raw["fps"] or fps, unit, throws)
        out["body_unit_px"] = round(unit, 1)
    out.update(render(str(path), stem, cleaned, ev, raw["fps"] or fps, raw["n"], throws))
    return out


# ---- run -------------------------------------------------------------------------------------------------------------------------------------------------
def _json(o):
    """numpy numbers -> plain numbers (anything else unknown becomes text so a result file is always written)"""
    return o.item() if isinstance(o, np.generic) else str(o)


def pitch_row(p: dict, run_id: str) -> dict:
    """Flatten one pitch into a biomech_pitch row (column names exactly as in the migration)."""
    sc, m, ch = p["statcast"], p["measures"], p["chain"]
    row = {**p["key"], "run_id": run_id, "play_id": p["play_id"], "game_date": sc.get("game_date"), "pitch_type": sc.get("pitch_type"), "pitch_name": sc.get("pitch_name"),
           **{k: sc.get(k) for k in ("release_speed", "release_pos_x", "release_pos_z", "release_extension", "release_spin_rate", "spin_axis", "arm_angle", "balls", "strikes",
                                    "inning", "inning_topbot", "on_1b", "on_2b", "on_3b", "delivery", "stand", "p_throws", "description")},
           "days_since_prev_game": sc.get("pitcher_days_since_prev_game"),
           "clip_sha256": p["clip"]["sha256"], "clip_fps": p["clip"]["fps"], "clip_width": p["clip"]["width"], "clip_height": p["clip"]["height"], "clip_frames": p["clip"]["n"],
           "body_height_px": p.get("body_unit_px"), "quality_flag": p["quality"]["flag"], "quality_detail": p["quality"]["detail"],
           "events": p["events"], "timing_ms": p["timing_ms"], "measure_flags": p["flags"], **{k: v for k, v in m.items()}, **ch}
    return {k: (None if isinstance(v, float) and np.isnan(v) else v) for k, v in row.items()}


def links_for_pitcher(pitcher: int, start: str, end: str, limit: int | None) -> list[str]:
    """Play ids for a pitcher's pitches between two dates, from the Statcast CSV and each game's feed (public, 1 request/s)."""
    out: list[str] = []
    df = statcast_rows(pitcher, int(start[:4]))
    if df is None:
        return []
    df = df[(df.game_date >= start) & (df.game_date <= end)]
    for pk in sorted(df.game_pk.unique()):
        feed = clips.game_feed(int(pk))
        if not feed:
            continue
        for side in ("team_home", "team_away"):
            out += [p["play_id"] for p in feed.get(side) or [] if p.get("pitcher") == pitcher and p.get("play_id")]
        if limit and len(out) >= limit:
            break
    return out[:limit] if limit else out


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="Savant links -> biomechanics (local).")
    ap.add_argument("links", nargs="*")
    ap.add_argument("--links-file", help="one Savant play link per line")
    ap.add_argument("--pitcher", type=int)
    ap.add_argument("--start")
    ap.add_argument("--end")
    ap.add_argument("--limit", type=int)
    ap.add_argument("--out", default=str(ROOT / "data" / "biomech" / "analysis" / "latest"))
    ap.add_argument("--upsert", action="store_true", help="also write the derived numbers to Supabase")
    args = ap.parse_args(argv)
    logging.basicConfig(level=logging.INFO, format="%(message)s")
    out_dir = Path(args.out)
    out_dir.mkdir(parents=True, exist_ok=True)

    def status(state: str, **kw):
        (out_dir / "status.json").write_text(json.dumps({"status": state, "at": datetime.now(timezone.utc).isoformat(), **kw}))

    status("running")
    try:
        if args.pitcher and args.start and args.end:
            links = links_for_pitcher(args.pitcher, args.start, args.end, args.limit)
        elif args.links_file:
            links = [ln.strip() for ln in Path(args.links_file).read_text().splitlines() if ln.strip() and not ln.strip().startswith("#")]
        else:
            links = clips.read_links(args.links)
        if not links:
            status("failed", error="no links")
            say("[run] no links to process")
            return 1
        run_id = str(uuid.uuid4())
        con = store.connect()
        pitches: list[dict] = []
        failures: list[dict] = []
        refused = False
        for i, link in enumerate(links, 1):
            say(f"[run] link {i}/{len(links)}: resolving")
            info = clips.resolve(link)
            if not info:
                failures.append({"link": link[:120], "reason": "could not resolve the play id / pitch (see log)"})
                continue
            need = {"link": link[:120], "filename": info["filename"], "title": info["title"], "page": f"{clips.SAVANT}/sporty-videos?playId={info['play_id']}"}
            dest = clips.CLIPS_DIR / info["filename"]
            path = None
            if dest.exists():                       # saved earlier, by a previous run or by hand: use it, no request to the clip host
                path = dest
            elif refused:                           # the host already said no this run: do not ask again for the rest
                failures.append({**need, "reason": "needs the clip file (the clip host refused downloads this run)"})
                continue
            else:
                try:
                    path = clips.download(info)
                except clips.ClipRefused as e:
                    refused = True
                    failures.append({**need, "reason": f"{e}. Not retrying: choose the clip file for this pitch instead"})
                    continue
                if not path:
                    failures.append({**need, "reason": "download failed (see log)"})
                    continue
            pitches.append(process_clip(info, path, run_id, con, i, len(links)))
            status("running", done=i, total=len(links))
        result = {
            "run": {"run_id": run_id, "created_at": datetime.now(timezone.utc).isoformat(), "pose_model": POSE_MODEL, "detector_model": DETECTOR, "code_version": CODE_VERSION,
                    "n_links": len(links), "n_clips": len(pitches), "n_clean": len(analysis.clean_rows(pitches)), "n_usable": len(analysis.usable_rows(pitches)), "refused_by_host": refused},
            "pitches": pitches, "failures": failures,
            "profile": analysis.profile(pitches), "crosscheck": analysis.crosscheck(pitches), "gates": analysis.gates(pitches),
            "limits": "2D, camera-relative (centre-field camera, from behind the pitcher). Stride, trunk tilt and hip-shoulder separation are approximations. Estimates from a pose model, not MLB's internal tracking.",
        }
        (out_dir / "result.json").write_text(json.dumps(result, default=_json))
        if args.upsert and pitches:
            run_row = {"run_id": run_id, "pitcher_id": pitches[0]["key"]["pitcher_id"], "date_start": min(p["statcast"].get("game_date") for p in pitches if p["statcast"]),
                       "date_end": max(p["statcast"].get("game_date") for p in pitches if p["statcast"]), "pose_model": POSE_MODEL, "detector_model": DETECTOR, "code_version": CODE_VERSION,
                       "parameters": {"conf_min": pose.CONF_MIN, "max_gap": pose.MAX_GAP}, "n_clips": len(pitches), "n_clean": result["run"]["n_clean"],
                       "validation": result["crosscheck"]}
            if not store.upsert(run_row, [pitch_row(p, run_id) for p in pitches if p["statcast"]]):
                say("[run] Supabase upsert did not complete (see log). Local results are saved.")
        status("done", n_clips=len(pitches), n_clean=result["run"]["n_clean"], failures=len(failures))
        say(f"[run] done: {len(pitches)} clips processed, {result['run']['n_clean']} clean, {len(failures)} failed. result: {out_dir / 'result.json'}")
        return 0
    except Exception as e:  # last resort: say what happened rather than leave the page waiting
        log.exception("[run] failed")
        status("failed", error=str(e))
        return 2


if __name__ == "__main__":
    sys.exit(main())
