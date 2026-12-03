"""Biomech Lab: clip -> clean keypoint tracks for ONE pitcher.

  first_segment()  PySceneDetect: where the first continuous camera shot ends (we only trust the pitching-camera shot at the start of the clip)
  extract()        per frame: find people, follow the pitcher, run RTMPose-wholebody on his box, keep 29 keypoints with confidence
  clean()          drop low-confidence points, fill gaps of <= 2 frames (marked), Savitzky-Golay smooth the rest

Model: RTMPose-wholebody (RTMW-x, 384x288) via rtmlib / onnxruntime, with its YOLOX-m person detector. Chosen after a check on a real broadcast frame: it found the pitcher, batter,
catcher and umpire and put clean skeletons on all four, including hands and feet (see docs/biomech/phase0-findings.md).
Everything is 2D and camera-relative (pixels). Nothing here is written to Supabase.
"""
from __future__ import annotations

import logging
from typing import Callable

import cv2
import numpy as np
from scipy.signal import savgol_filter

log = logging.getLogger("biomech.pose")

# The 29 keypoints we keep, as COCO-WholeBody indices: 17 body + 6 foot + thumb/index/pinky fingertip on each hand (the glove hand).
KP = {
    "nose": 0, "l_eye": 1, "r_eye": 2, "l_ear": 3, "r_ear": 4,
    "l_shoulder": 5, "r_shoulder": 6, "l_elbow": 7, "r_elbow": 8, "l_wrist": 9, "r_wrist": 10,
    "l_hip": 11, "r_hip": 12, "l_knee": 13, "r_knee": 14, "l_ankle": 15, "r_ankle": 16,
    "l_big_toe": 17, "l_small_toe": 18, "l_heel": 19, "r_big_toe": 20, "r_small_toe": 21, "r_heel": 22,
    "l_thumb_tip": 95, "l_index_tip": 99, "l_pinky_tip": 111, "r_thumb_tip": 116, "r_index_tip": 120, "r_pinky_tip": 132,
}
NAMES = list(KP)
IDX = [KP[n] for n in NAMES]
KEY_JOINTS = ["l_shoulder", "r_shoulder", "l_hip", "r_hip", "l_knee", "r_knee", "l_ankle", "r_ankle"]
SKELETON = [("l_shoulder", "r_shoulder"), ("l_shoulder", "l_elbow"), ("l_elbow", "l_wrist"), ("r_shoulder", "r_elbow"), ("r_elbow", "r_wrist"),
            ("l_shoulder", "l_hip"), ("r_shoulder", "r_hip"), ("l_hip", "r_hip"), ("l_hip", "l_knee"), ("l_knee", "l_ankle"),
            ("r_hip", "r_knee"), ("r_knee", "r_ankle"), ("l_ankle", "l_heel"), ("l_ankle", "l_big_toe"), ("r_ankle", "r_heel"), ("r_ankle", "r_big_toe"),
            ("nose", "l_eye"), ("nose", "r_eye")]
# RTMPose-wholebody scores are NOT 0-1 probabilities (a clearly visible joint scores about 2.5 to 6). On a real broadcast frame, joints hidden from the camera
# (faces of people seen from behind) scored 0.6 to 1.0 and visible ones 2.0 and up, so the cut is 1.5. Calibrated on ONE frame: re-check on the real clips (Phase 3).
CONF_MIN = 1.5          # a keypoint below this is dropped, never guessed
MAX_GAP = 2             # only gaps of this many frames or fewer are filled (and marked)

_model = None


def _wholebody():
    global _model
    if _model is None:
        from rtmlib import Wholebody  # slow import and first call downloads the weights from the official OpenMMLab host

        _model = Wholebody(mode="performance", backend="onnxruntime", device="cpu")
    return _model


def first_segment(path: str, min_seconds: float = 1.5, fps: float = 30.0) -> tuple[int, int | None, str | None]:
    """(start_frame, end_frame or None, problem). The first continuous camera shot. end None = the whole clip is one shot.
    A first shot shorter than min_seconds is reported as 'camera_cut' (the delivery cannot fit in it)."""
    try:
        from scenedetect import ContentDetector, detect

        scenes = detect(path, ContentDetector(threshold=27.0))
    except Exception as e:  # scenedetect raises several kinds of error on bad media
        log.error("[first_segment] scene detection failed: %s", e)
        return 0, None, "scene detection failed"
    if len(scenes) <= 1:
        return 0, None, None
    end = int(scenes[0][1].get_frames())
    if end / fps < min_seconds:
        return 0, end, "camera_cut"
    return 0, end, None


def _boxes(model, frame: np.ndarray) -> list[list[float]]:
    """People in the pitching area. The detector sees a ~100 px pitcher poorly at full-frame scale, so it is run on the central, lower part of the frame at 2x."""
    H, W = frame.shape[:2]
    x0, x1, y0 = int(.15 * W), int(.85 * W), int(.25 * H)
    s = 2.0
    out = model.det_model(cv2.resize(frame[y0:, x0:x1], None, fx=s, fy=s))
    boxes = [[b[0] / s + x0, b[1] / s + y0, b[2] / s + x0, b[3] / s + y0] for b in (out if out is not None else [])]
    return [b for b in boxes if (b[3] - b[1]) >= .06 * H]


def _iou(a, b) -> float:
    ix = max(0.0, min(a[2], b[2]) - max(a[0], b[0]))
    iy = max(0.0, min(a[3], b[3]) - max(a[1], b[1]))
    i = ix * iy
    return i / ((a[2] - a[0]) * (a[3] - a[1]) + (b[2] - b[0]) * (b[3] - b[1]) - i + 1e-9)


def _pick_pitcher(boxes, W, H):
    """First frames: the largest person standing near the middle of the picture and in its lower half (the mound), not the batter or catcher behind him."""
    c = [b for b in boxes if (b[1] + b[3]) / 2 > .5 * H and abs((b[0] + b[2]) / 2 - .5 * W) < .2 * W]
    return max(c, key=lambda b: (b[2] - b[0]) * (b[3] - b[1])) if c else None


def extract(path: str, end_frame: int | None = None, on_frame: Callable[[int, int], None] | None = None) -> dict | None:
    """Run detection + pose over the clip's first shot. Returns raw tracks, or None if the pitching camera / pitcher is not found.

    kp (T,29,2) pixels, conf (T,29), box (T,4) the person box used, found (T,) bool. A frame with no pitcher has NaN keypoints and conf 0."""
    cap = cv2.VideoCapture(path)
    if not cap.isOpened():
        log.error("[extract] cannot open %s", path)
        return None
    fps = cap.get(cv2.CAP_PROP_FPS) or 0.0
    W, H = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH)), int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
    total = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
    n = min(total, end_frame) if end_frame else total
    model = _wholebody()
    kp = np.full((n, len(NAMES), 2), np.nan)
    conf = np.zeros((n, len(NAMES)))
    boxes_out = np.full((n, 4), np.nan)
    prev = None
    t = 0
    while t < n:
        ok, frame = cap.read()
        if not ok:
            break
        cands = _boxes(model, frame)
        box = None
        if prev is None:
            box = _pick_pitcher(cands, W, H)
            if box is None and t >= 10:  # the pitching camera never showed a pitcher where he should be
                log.error("[extract] no pitcher in the first %d frames of %s: wrong shot", t, path)
                cap.release()
                return None
        else:
            grown = [prev[0] - .15 * (prev[2] - prev[0]), prev[1] - .1 * (prev[3] - prev[1]), prev[2] + .15 * (prev[2] - prev[0]), prev[3] + .1 * (prev[3] - prev[1])]
            best = max(cands, key=lambda b: _iou(grown, b), default=None)
            box = best if best is not None and _iou(grown, best) > .15 else prev  # no clear match: keep looking where he was
        if box is not None:
            try:
                k, s = model.pose_model(frame, bboxes=[box])
                kp[t], conf[t] = k[0][IDX], s[0][IDX]
                boxes_out[t] = box
                good = conf[t][[NAMES.index(j) for j in KEY_JOINTS]] >= CONF_MIN
                if good.sum() >= 4:  # re-centre the box on what the pose found, with room for the arms
                    pts = kp[t][conf[t] >= CONF_MIN]
                    w, h = pts[:, 0].max() - pts[:, 0].min(), pts[:, 1].max() - pts[:, 1].min()
                    prev = [pts[:, 0].min() - .2 * w, pts[:, 1].min() - .12 * h, pts[:, 0].max() + .2 * w, pts[:, 1].max() + .08 * h]
                else:
                    prev = box
            except Exception as e:  # a model failure on one frame must not stop the clip
                log.error("[extract] pose failed on frame %d: %s", t, e)
        if on_frame:
            on_frame(t, n)
        t += 1
    cap.release()
    n = t
    found = ~np.isnan(kp[:n, 0, 0])
    if n < 10 or found.sum() < 5:
        log.error("[extract] too few usable frames in %s (%d of %d)", path, int(found.sum()), n)
        return None
    return {"fps": fps, "width": W, "height": H, "n": n, "kp": kp[:n], "conf": conf[:n], "box": boxes_out[:n], "found": found}


def _runs(valid: np.ndarray):
    i, n = 0, len(valid)
    while i < n:
        if valid[i]:
            j = i
            while j + 1 < n and valid[j + 1]:
                j += 1
            yield i, j + 1
            i = j + 1
        else:
            i += 1


def clean(kp: np.ndarray, conf: np.ndarray, fps: float) -> tuple[np.ndarray, np.ndarray]:
    """Drop points under CONF_MIN, fill gaps of <= MAX_GAP frames (returned in a mask so measures can say so), smooth with Savitzky-Golay (order 2).
    Longer gaps stay NaN. Returns (kp_clean (T,K,2), interpolated (T,K) bool)."""
    T, K, _ = kp.shape
    x = kp.copy()
    x[conf < CONF_MIN] = np.nan
    interp = np.zeros((T, K), dtype=bool)
    win = 7 if fps < 45 else 9
    for k in range(K):
        for d in (0, 1):
            s = x[:, k, d]
            idx = np.where(~np.isnan(s))[0]
            for a, b in zip(idx[:-1], idx[1:]):
                gap = b - a - 1
                if 0 < gap <= MAX_GAP:
                    s[a + 1:b] = np.interp(np.arange(a + 1, b), [a, b], [s[a], s[b]])
                    interp[a + 1:b, k] = True
            for a, b in _runs(~np.isnan(s)):
                w = min(win, b - a if (b - a) % 2 else b - a - 1)
                if w >= 5:
                    s[a:b] = savgol_filter(s[a:b], w, 2)
            x[:, k, d] = s
    return x, interp


def tracks(kp: np.ndarray) -> dict[str, np.ndarray]:
    """(T,K,2) -> {name: (T,2)}"""
    return {n: kp[:, i, :] for i, n in enumerate(NAMES)}
