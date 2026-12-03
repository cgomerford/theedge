# Biomechanics Lab

Statcast-linked pitching video analysis. Paste Savant play links; the lab finds the pitcher, follows his body frame by frame, marks the delivery events and measures the delivery at each one.

Local, admin-only. **Footage never leaves this machine.**

## Use it (the page)

1. `npm run dev`, sign in to `/admin`, open **http://localhost:3000/admin/biomech**.
2. Paste Savant play links, one per line (up to 25): the page address of a video on `baseballsavant.mlb.com/sporty-videos?playId=…`.
3. Press **Analyse**. Progress shows on the page (about 1 to 2 minutes per clip). Results appear when it finishes; the page also shows the most recent run when you open it.

The page runs the Python pipeline as a background process on this computer (`venv-biomech`). In production the route answers 404 and nothing runs.

## Use it (the command line)

```
venv-biomech/bin/python -m biomech.run --links-file data/biomech/links.txt --out data/biomech/analysis/latest
venv-biomech/bin/python -m biomech.run --pitcher 694819 --start 2026-09-01 --end 2026-09-30 [--limit 40]
add --upsert   to also write the derived numbers to Supabase (after the migration is applied)
```

Download only, no analysis: `venv-biomech/bin/python -m biomech.clips [--dry-run]`.

## What it does, per clip

| Step | Module | Notes |
|---|---|---|
| Link to pitch | `biomech/clips.py` | Play page gives `gamePk` and the clip address; Savant's game feed (`/gf?game_pk=`) gives the at-bat and pitch number. Joins the Statcast CSV on `(game_pk, at_bat_number, pitch_number)`. |
| Download | `biomech/clips.py` | To `data/biomech/clips/{game_pk}_{at_bat}_{pitch}.mp4`. At most 1 request per second. Stops the whole run on a 403. |
| First camera shot | `biomech/pose.py` | PySceneDetect. A first shot shorter than 1.5 s is excluded (`camera_cut`). |
| Find and follow the pitcher | `biomech/pose.py` | YOLOX finds people; the pitcher is the large person near the middle and lower half in the first frames, then tracked by box overlap. |
| Pose | `biomech/pose.py` | RTMPose-wholebody (RTMW-x, 384x288, rtmlib / onnxruntime). 29 keypoints kept: body, feet, and fingertips for the glove hand. |
| Clean | `biomech/pose.py` | Drop low-confidence points, fill gaps of 2 frames or fewer (marked), Savitzky-Golay smoothing. |
| Events | `biomech/events.py` | Set, first move, leg lift, hand break, foot strike, release, finish (layback only at 120 fps or more). Each has the rule that found it. |
| Measures | `biomech/measures.py` | Every measure from the plan. 2D and camera-relative. A measure that could not be taken is null, never estimated. |
| Analysis | `biomech/analysis.py` | Delivery profile by pitch type, Statcast cross-check, and minimum-sample gates. |
| Output | `biomech/run.py` | `result.json`, an overlay video per pitch, and freeze frames at foot strike, release and finish, all under `data/biomech/`. |

Quality flags on a clip: `ok`, `wrong_shot`, `camera_cut`, `pitcher_lost`, `low_confidence`, `low_fps`. Anything other than `ok` is excluded from the analysis and the reason is shown on the page.

## Where things are stored

| What | Where |
|---|---|
| Clips, overlays, freeze frames, keypoints, run results | `data/biomech/` (git-ignored; local only) |
| Per-frame keypoints | DuckDB `data/biomech/biomech.duckdb` |
| Derived per-pitch numbers | Supabase `biomech_pitch` / `biomech_run`, **only with `--upsert`**, after `supabase/migrations/20261203100000_biomech_lab.sql` is applied |

## Setup (already done on this machine)

`brew install python@3.12`, then `python3.12 -m venv venv-biomech` and `pip install` mediapipe, opencv-python, scenedetect, ultralytics, rtmlib, onnxruntime, torch, torchvision, transformers, duckdb, pyarrow, polars, scipy, scikit-learn, statsmodels, pandas, numpy, requests, python-dotenv, supabase. The pose weights download once to `~/.cache/rtmlib`. Python 3.15 cannot run RTMPose (no onnxruntime wheel), hence 3.12.

Check the logic without video: `venv-biomech/bin/python -m biomech.test_synthetic`.

## Limits (the page repeats these)

- **2D and camera-relative.** The centre-field camera sees the pitcher from behind, so depth is squashed into the vertical axis. Stride length, trunk forward angle and hip-shoulder separation are approximations from apparent widths and lengths, and are marked "approx".
- **Frame rate.** Clips are broadcast video. Max layback needs 120 fps or more and a side view, so it is left empty.
- **Estimates, not MLB's tracking.** A pose model reads the video; accuracy depends on the clip. Compare clips shot from the same camera.
- **Release timing** is the peak 2D throwing-wrist speed after foot strike. Check against Statcast: the page shows arm slot and release height against Statcast `arm_angle` and `release_pos_z`. If the arm-slot correlation is weak across many clips, restrict comparisons to one ballpark or one camera.
- **Confidence cut** (1.5 on the model's own scale) was calibrated on one frame and must be re-checked on real clips.
- **One clip is enough for the individual analysis.** Every measure, the phase tables, the overlay and the Statcast pair work from a single pitch; with exactly 2 pitches the phase tables add a second-minus-first column. A clip missing one event is marked "partial" and still shows every measure that could be taken (only a wrong shot, a camera cut or too low a frame rate removes a clip). Standard deviations need 3 pitches.
- **Minimum samples (comparisons across pitches only).** Tipping needs 150 clean clips per side, velocity 100 clean fastballs, each count or situation group 30. Below that the panel says "too few pitches". The tipping, velocity and split analyses themselves are not built yet; only their gates are.
- **Stretch vs windup** is derived from runners on base, which is an approximation.

## Video rights (non-negotiable)

MLB and Savant video is copyrighted. Clips and overlay videos stay on this computer: never uploaded to Supabase Storage, Vercel or any public route (the admin file route answers 404 in production and serves nothing else). Only derived numbers can be stored in Supabase. Downloads are rate-limited to 1 request per second and are never redistributed. Mechanics changes are flags, never injury diagnoses.
