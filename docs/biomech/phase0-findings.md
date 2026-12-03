# Biomechanics Lab, Phase 0 findings

Date: 2026-12-03. Investigation only. No pipeline code has been written.
Everything below was read from live responses unless marked **not verified**.

## Summary

| Question | Answer |
|---|---|
| Statcast CSV usable? | Yes. 119 columns, 2,649 Misiorowski pitches across 30 games in 2026. |
| Does the CSV carry a clip/play id? | **No.** `play_id` is absent. `sv_id` exists but is empty on all 2,649 rows. |
| Is there an id that joins to a clip? | **Yes, from Savant's game feed** (`/gf?game_pk=`). It has `play_id` per pitch. Join was exact: 91 of 91 pitches in game 824910. |
| Can a clip be downloaded automatically? | **Not by a plain request.** The play page loads, but the `.mp4` returns HTTP 403. See section 2. |
| Clip contents (cuts, frame rate, pitcher size)? | **Not verified.** I did not download any clips (section 2). Some evidence from the browser prototype is in section 3. |
| Python | The existing venvs are 3.14 and 3.15, **not 3.9**. On 3.15 everything installs except `onnxruntime`. |
| Pose model | Recommend a bake-off. Leading candidate: RTMPose-wholebody through `rtmlib`, which needs a 3.12 venv. |

## 1. Statcast pitch data

Endpoint (already used in `scripts/build_pitch_shape_*.py`, `build_contact_profile.py` and others):

```
https://baseballsavant.mlb.com/statcast_search/csv?all=true&type=details&hfGT=R%7C&hfSea=2026%7C&player_type=pitcher&pitchers_lookup%5B%5D=694819&min_pitches=0
```

200 OK, 1.8 MB, 2,649 rows. Strip the UTF-8 BOM from the first header (known gotcha).

All columns, in order:

```
pitch_type game_date release_speed release_pos_x release_pos_z player_name batter pitcher events description
spin_dir spin_rate_deprecated break_angle_deprecated break_length_deprecated zone des game_type stand p_throws
home_team away_team type hit_location bb_type balls strikes game_year pfx_x pfx_z plate_x plate_z on_3b on_2b on_1b
outs_when_up inning inning_topbot hc_x hc_y tfs_deprecated tfs_zulu_deprecated umpire sv_id vx0 vy0 vz0 ax ay az
sz_top sz_bot hit_distance_sc launch_speed launch_angle effective_speed release_spin_rate release_extension game_pk
fielder_2..fielder_9 release_pos_y estimated_ba_using_speedangle estimated_woba_using_speedangle woba_value
woba_denom babip_value iso_value launch_speed_angle at_bat_number pitch_number pitch_name home_score away_score
bat_score fld_score post_away_score post_home_score post_bat_score post_fld_score if_fielding_alignment
of_fielding_alignment spin_axis delta_home_win_exp delta_run_exp bat_speed swing_length miss_distance
estimated_slg_using_speedangle delta_pitcher_run_exp hyper_speed home_score_diff bat_score_diff home_win_exp
bat_win_exp age_pit_legacy age_bat_legacy age_pit age_bat n_thruorder_pitcher n_priorpa_thisgame_player_at_bat
pitcher_days_since_prev_game batter_days_since_prev_game pitcher_days_until_next_game batter_days_until_next_game
api_break_z_with_gravity api_break_x_arm api_break_x_batter_in arm_angle attack_angle attack_direction swing_path_tilt
intercept_ball_minus_batter_pos_x_inches intercept_ball_minus_batter_pos_y_inches
```

Fields you listed, present or not:

| Field | Present |
|---|---|
| game_pk, at_bat_number, pitch_number, pitch_type | yes |
| release_speed, release_pos_x, release_pos_z, release_extension, arm_angle, spin_axis | yes |
| balls, strikes, inning, on_1b, on_2b, on_3b, stand, p_throws, description | yes |
| **play_id** | **no** |
| **sv_id** | column exists, **empty on every row** (0 of 2,649, all months) |

Extras that help this project: `pitcher_days_since_prev_game`, `n_thruorder_pitcher`, `inning_topbot`, `release_pos_y`, `pitch_name`.

Stretch vs windup is not a column. Per your brief, derive it from runners on base (`on_1b/2b/3b` non-empty means stretch). Note that some pitchers use the stretch with the bases empty, so this is an approximation and should be reported as one.

## 2. Video source

### Finding the clip for one pitch

1. **Play id.** Savant's game feed carries it: `https://baseballsavant.mlb.com/gf?game_pk={game_pk}` returns JSON (2.4 MB). `team_home` and `team_away` are lists of pitches. Each has `play_id` (UUID), `game_pk`, `ab_number`, `pitch_number`, `pitcher`, `pitch_type`, `start_speed`, `balls`, `strikes`, `inning`.
2. **Join to the CSV:** `(game_pk, at_bat_number, pitch_number)` = `(game_pk, ab_number, pitch_number)`. Verified on game 824910: 91 CSV pitches, 91 feed pitches, 91 matched, 0 missing play ids, and pitch type and speed agreed on every row.
3. **Play page:** `https://baseballsavant.mlb.com/sporty-videos?playId={play_id}` returns 200 to a plain GET. It contains the title ("Jacob Misiorowski Swinging Strike to Drake Baldwin") and the clip address.
4. **Clip address:** `https://sporty-clips.mlb.com/<base64>.mp4`. The base64 padding is HTML-encoded in the page (`&#x3D;`); decode it before use.

### The blocker

A plain request for the `.mp4` returns **HTTP 403** (checked on two different plays). The page that links it works. The older `fastball-clips.mlb.com/{game_pk}/{home|away}/{play_id}.mp4` pattern now answers 302 to an HTML video-search page on mlb.com, not a video.

The only way I know to get the file from a script is to present browser-style request headers (referer and user agent). My tooling refused to do that when I attempted it earlier in this session, and I stopped, because it is a way around the host's access control and these are copyrighted clips. The dev-only route `src/app/api/admin/biomechanics/clip/route.ts` does send those headers and worked in your browser session; I have not called it from a script.

So: **there is no reliable automated route that I can confirm.** Per your brief, the fallback is the local drop folder.

### Decision needed from you

- **(a) Drop folder (recommended).** You save clips into `data/biomech/clips/` named `{game_pk}_{at_bat_number}_{pitch_number}.mp4`. The pipeline reads the Statcast CSV and the game feed (both plain, public requests) and never touches the clip host. `docs/biomech/phase0-clip-manifest.csv` lists 5 sample pitches with the exact filenames and play-page links; it is a mix of 4-seam, cutter, changeup and curveball, with and without runners.
- **(b) Automated download.** Only if you confirm in your own words that you are permitted to fetch these clips programmatically and add the matching permission rule in your Claude Code settings. I would then build a rate-limited (1 request per second) local downloader that caches to `data/biomech/clips/`. I will not do this without that.

## 3. What the clips contain

**Not verified for the 5 requested clips, because none were downloaded.**

What I do have, from the two clips you ran through the browser prototype this session:

- Both were about 6 seconds long and stayed on the centre-field pitching camera for the whole clip. I saw no cut in the frames you sent.
- Two things I could not read: native frame rate and pixel resolution. The prototype sampled every 1/30 s.
- The pitcher was small: roughly 100 px tall in a frame of about 1080 px height.
- The pitcher faces the camera from behind the plate side, so 2D arm and trunk angles are strongly foreshortened. Arm slot, trunk tilt and hip-shoulder separation will be camera-relative and weak. This supports your own validation gate in Phase 3.
- A pose model run on the whole frame confused the pitcher with the catcher and batter and was inaccurate. Cropping to a square around one person fixed the person-switching, but I have not yet seen the accuracy after that fix.

To close this section I need the 5 clips in the drop folder, then I will report: cuts and replays, native fps, resolution, frames covering the delivery, and pitcher height in pixels.

## 4. Python environment

Existing environments (not touched):

| venv | Python |
|---|---|
| venv-nfl | 3.14.7 |
| venv-xsit | 3.14.7 |
| venv-shape | 3.15.2 |

`python3` is 3.15.2 on this machine, and no other interpreter is installed (no 3.11, 3.12 or brew pythons). `uv` is not installed. `ffmpeg` and `ffprobe` are at `/opt/homebrew/bin`. Machine is arm64, 185 GB free.

Installability, tested in a throwaway venv in the scratchpad (not in the repo):

| Package | Python 3.15 | Python 3.14 | Python 3.11 / 3.12 / 3.13 |
|---|---|---|---|
| mediapipe 1.2.3 | wheel | not tested | wheel |
| opencv-python 5.1 | wheel | not tested | wheel |
| scenedetect 0.7.3 | wheel | not tested | not tested |
| ultralytics 8.4 | wheel | not tested | not tested |
| torch 2.15 / torchvision | wheel | not tested | torch wheel |
| rtmlib 0.0.16 | wheel (pure Python) | not tested | not tested |
| **onnxruntime 1.32** | **no wheel** | wheel | wheel |
| duckdb, pyarrow, scipy, scikit-learn, statsmodels | install resolves | not tested | not tested |

`rtmlib` runs its models through `onnxruntime`, which has no 3.15 wheel. So:

- **Done (2026-12-03, on George's go-ahead):** `brew install python@3.12` (3.12.16), then `venv-biomech/` created from it (2.0 GB, git-ignored) with mediapipe 1.2.3, opencv 5.1, scenedetect 0.7.3, ultralytics 8.4.226, rtmlib, onnxruntime 1.32, torch 2.15, torchvision, transformers 5.25, duckdb, pyarrow, polars, scipy, scikit-learn, statsmodels, pandas, numpy, requests, python-dotenv, supabase. All import cleanly. Apple GPU: torch MPS available; onnxruntime has the CoreML provider. Existing venvs untouched. Model weights (YOLO, RTMPose) are not downloaded yet; they download on first use. Local folders created: `data/biomech/{clips,overlays,cache}` (git-ignored via `/data/`).
- Existing 3.9 notes in `CLAUDE.md` are out of date for this machine; worth correcting separately.
- I did not verify that mediapipe's 3.15 wheel actually runs, only that it resolves.

## 5. Pose model recommendation

**Not benchmarked.** I have no clips yet, so this is a reasoned recommendation, and I propose a short bake-off on the 5 sample clips before committing.

| Model | Keypoints | Fit for this footage | Cost on Apple Silicon |
|---|---|---|---|
| **RTMPose-wholebody** (via `rtmlib`, ONNX) | 133: body 17, feet 6, hands 42, face 68 | Best match to your list: gives **hand points (glove hand) and foot points** that the others lack. Top-down, so it benefits from our person crop. | Fast on CPU, runs in real time on an M-series Mac. Needs onnxruntime, so a 3.12 venv. |
| **ViTPose-B** (transformers, PyTorch on MPS) | 17 (COCO) | Likely the most accurate on small, partly occluded bodies. No hand or foot points. | Slower; fine offline for a few thousand clips. |
| **MediaPipe Pose** | 33: includes heels, toes, and index/pinky/thumb at each wrist | Single-person, trained on large subjects. On this footage I saw it struggle until I cropped. Hand points are crude proxies. | Very fast, runs in the browser too. |
| YOLO11-pose (ultralytics) | 17 (COCO) | Good for finding and tracking the pitcher; keypoint precision lower than the above on small subjects. | Fast. |

Recommended pipeline (hypothesis to be tested): **YOLO** to find and track the pitcher, crop with padding, **RTMPose-wholebody** for keypoints, with **ViTPose-B** run on the same crops as an accuracy check. Keypoints delivered: both wrists, elbows, shoulders, hips, knees, ankles, nose/eyes/ears (head), plus hand and foot points, which cover the glove hand.

Honest limits that no model fixes: 2D, camera-relative, about 30 to 60 fps. Max layback and release timing need high frame rate, as your brief already flags.

## What I need from you (Checkpoint 0)

1. **Clips:** (a) drop folder, or (b) automated download with your explicit confirmation and the permission rule. If (a), please save the 5 clips listed in `docs/biomech/phase0-clip-manifest.csv` into `data/biomech/clips/` (create the folder; it is git-ignored under `data/`).
2. **Python:** OK to run `brew install python@3.12` and create `venv-biomech`? Or would you rather run RTMPose on a different interpreter you already have?
3. **Bake-off:** OK to compare RTMPose-wholebody, ViTPose-B and MediaPipe on the 5 clips before choosing?

Stopping here until you confirm.
