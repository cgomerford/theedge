# Biomechanics Lab, Phase 1: proposed schema

Status: **PROPOSAL, NOT APPLIED.** No migration file has been written and nothing has been run. Waiting for George's review (Checkpoint 1).
Conventions follow the repo's recent migrations (`20261125100000_mlb_hub.sql`): timestamped file, one writer per table stated in a comment, RLS on with no policies (only the service role touches the table), no browser access.

## What goes where

| Data | Where | Why |
|---|---|---|
| Clips (.mp4) and overlay videos | `data/biomech/clips/`, `data/biomech/overlays/` only | Copyrighted footage. Never in Supabase, Vercel or any public route. `data/` is git-ignored. |
| Keypoints, one row per frame per keypoint | Local DuckDB: `data/biomech/biomech.duckdb` | Millions of rows. Never leaves this machine. |
| Per-pitch measures, events, joined Statcast fields | Supabase `biomech_pitch` | Derived numbers only. |
| One row per analysis run | Supabase `biomech_run` | So every number says which model and settings made it. |
| Analysis output (tipping, velocity, splits) | `data/biomech/analysis/{pitcher_id}.json` | Read by the admin dashboard. Regenerated each run. |

Single writer: **`python -m biomech.run`** writes both Supabase tables. Nothing else inserts or updates them. The dashboard and API only read.

All measures are **2D and camera-relative** (broadcast centre-field view). Column comments say so; the dashboard must say so too. Percent units are a percent of `body_height_px` (head-to-ankle height in that frame's pixels), so a measure does not change just because the camera zoomed.

Measures are `double precision`, not `numeric`, because Supabase returns `numeric` as a string (known gotcha), so no `Number()` coercion is needed. Counts are integers. Any measure that could not be measured with confidence is **null**, never estimated (empty state over fabricated data).

## Supabase DDL (proposed)

```sql
-- Biomechanics Lab: derived per-pitch numbers and the run that made them. NOT APPLIED. Written for George's review.
-- Footage is copyrighted and stays on George's machine (data/biomech/). Nothing here can hold a video, a frame or a path to one:
-- only numbers measured from it. All "_pct" measures are percent of body_height_px; all angles and offsets are 2D, camera-relative.
-- One writer for both tables: python -m biomech.run. RLS on with no policies: only the service role can read or write.

create table if not exists biomech_run (
  run_id          uuid primary key default gen_random_uuid(),
  created_at      timestamptz not null default now(),
  pitcher_id      integer not null,
  date_start      date not null,
  date_end        date not null,
  pose_model      text not null,                 -- e.g. 'rtmpose-wholebody-x'
  detector_model  text not null,                 -- e.g. 'yolo11m'
  code_version    text not null,                 -- git sha of the biomech package at run time
  parameters      jsonb not null default '{}'::jsonb,  -- smoothing, confidence thresholds, event-detection settings
  n_clips         integer not null default 0,
  n_clean         integer not null default 0,
  validation      jsonb not null default 'null'::jsonb, -- arm-slot r and mean error, release-height r, event-frame check
  notes           text
);

create table if not exists biomech_pitch (
  -- identity: the Statcast row this clip belongs to
  pitcher_id        integer not null,
  game_pk           integer not null,
  at_bat_number     integer not null,
  pitch_number      integer not null,
  run_id            uuid not null references biomech_run(run_id),   -- the run that wrote this row (re-runs overwrite it)
  play_id           text,                                           -- Savant's id for the pitch (from the game feed); an id, not footage
  primary key (pitcher_id, game_pk, at_bat_number, pitch_number),

  -- joined Statcast fields (CSV unless noted)
  game_date         date not null,
  pitch_type        text,
  pitch_name        text,
  release_speed     double precision,
  release_pos_x     double precision,
  release_pos_z     double precision,
  release_extension double precision,
  release_spin_rate double precision,
  spin_axis         double precision,
  arm_angle         double precision,                               -- Statcast's arm angle, degrees
  balls             smallint,
  strikes           smallint,
  inning            smallint,
  inning_topbot     text,
  on_1b             boolean,
  on_2b             boolean,
  on_3b             boolean,
  delivery          text check (delivery in ('windup','stretch')), -- derived: runners on = stretch. An approximation; some pitchers use the stretch with the bases empty
  stand             text,
  p_throws          text,
  description       text,
  game_pitch_count  integer,                                        -- his pitch number in the game (game feed: game_total_pitches)
  days_since_prev_game integer,

  -- clip facts (no path, no file)
  clip_sha256       text,                                           -- so a changed clip is noticed
  clip_fps          double precision,
  clip_width        integer,
  clip_height       integer,
  clip_frames       integer,                                        -- frames in the kept pitching-camera segment
  body_height_px    double precision,                               -- unit for every _pct measure
  quality_flag      text not null check (quality_flag in ('ok','wrong_shot','camera_cut','pitcher_lost','low_confidence','low_fps')),
  quality_detail    text,

  -- delivery events: { "set": {"frame":12,"t_ms":400,"method":"hands still","ok":true}, "first_move":…, "leg_lift":…, "hand_break":…,
  --                    "foot_strike":…, "max_layback":…, "release":…, "finish":… }  (null event = not detected; layback only valid at >=120 fps)
  events            jsonb not null default '{}'::jsonb,
  timing_ms         jsonb not null default '{}'::jsonb,             -- every pair of events, e.g. {"set_to_first_move":850,"foot_strike_to_release":150,…}
  t_set_to_first_move_ms   double precision,                        -- tempo, kept as columns because the analysis groups on them
  t_lift_to_foot_strike_ms double precision,
  t_foot_strike_to_release_ms double precision,
  peak_speed_pelvis_ms double precision,                            -- time of peak speed of each segment, for the pelvis -> trunk -> arm order
  peak_speed_trunk_ms  double precision,
  peak_speed_arm_ms    double precision,
  kinetic_order_ok     boolean,

  -- set
  set_hand_height_pct   double precision,
  set_glove_x_pct       double precision,                           -- glove position relative to the chest
  set_glove_y_pct       double precision,
  set_head_x_pct        double precision,
  set_head_y_pct        double precision,
  -- leg lift
  lift_knee_height_pct  double precision,
  lift_time_to_peak_ms  double precision,
  -- foot strike
  fs_stride_len_pct     double precision,
  fs_stride_dir_deg     double precision,                           -- open (+) / closed (-) relative to the line to the plate
  fs_hip_shoulder_sep_deg double precision,                         -- approximate in 2D
  fs_elbow_height_pct   double precision,                           -- relative to the shoulder
  fs_glove_x_pct        double precision,
  fs_glove_y_pct        double precision,
  fs_trunk_lean_deg     double precision,
  -- max layback (null below 120 fps)
  layback_deg           double precision,
  -- release
  rel_arm_slot_deg      double precision,                           -- compare with arm_angle
  rel_height_pct        double precision,
  rel_height_ft_est     double precision,                           -- body_height_px scaled by his listed height; compare with release_pos_z
  rel_side_pct          double precision,
  rel_trunk_fwd_deg     double precision,
  rel_trunk_lat_deg     double precision,
  rel_lead_knee_deg     double precision,
  rel_head_x_pct        double precision,
  rel_head_y_pct        double precision,
  -- finish
  fin_trunk_flexion_deg double precision,
  fin_balance_pct       double precision,                           -- centre of mass over the lead foot
  fin_arm_past_lead_leg_pct double precision,

  measure_flags     jsonb not null default '{}'::jsonb,             -- per-measure notes: {"layback_deg":"fps too low","rel_head_x_pct":"interpolated 2 frames"}
  created_at        timestamptz not null default now()
);

create index if not exists biomech_pitch_pitcher_date_idx on biomech_pitch (pitcher_id, game_date);
create index if not exists biomech_pitch_pitcher_type_idx on biomech_pitch (pitcher_id, pitch_type) where quality_flag = 'ok';
create index if not exists biomech_pitch_run_idx on biomech_pitch (run_id);

alter table biomech_run   enable row level security;
alter table biomech_pitch enable row level security;
```

## Local store (DuckDB, `data/biomech/biomech.duckdb`, never uploaded)

```sql
create table clips (                 -- one row per clip on disk
  game_pk integer, at_bat_number integer, pitch_number integer,
  play_id text, path text, sha256 text,
  fps double, width integer, height integer, n_frames integer,
  seg_start_frame integer, seg_end_frame integer,      -- the first continuous pitching-camera segment
  quality_flag text, quality_detail text,
  primary key (game_pk, at_bat_number, pitch_number)
);

create table keypoints (             -- one row per frame per keypoint
  run_id uuid, game_pk integer, at_bat_number integer, pitch_number integer,
  frame integer, t_ms double, keypoint text,
  x_raw double, y_raw double, confidence double,       -- straight from the model, full-frame pixels
  x double, y double,                                  -- after smoothing
  interpolated boolean,                                -- true only for a gap of 2 frames or fewer
  primary key (run_id, game_pk, at_bat_number, pitch_number, frame, keypoint)
);

create table pitcher_track (         -- where the pitcher was in each frame (the crop that fed the pose model)
  run_id uuid, game_pk integer, at_bat_number integer, pitch_number integer,
  frame integer, x0 double, y0 double, x1 double, y1 double, det_confidence double,
  primary key (run_id, game_pk, at_bat_number, pitch_number, frame)
);
```

Keypoints stored (29): nose, left and right eye, ear, shoulder, elbow, wrist, hip, knee, ankle, big toe, heel (23 body and foot points), plus index, thumb and pinky fingertip on each hand (6) for the glove-hand. The full 133-point wholebody output is not stored.

## Decisions for you

1. **One row per pitch, overwritten on re-run** (the `run_id` records which run last wrote it) versus keeping every run's row (history, but the dashboard needs "latest run" logic). I propose overwrite, with run history in `biomech_run`.
2. **`double precision`** for measures so Supabase returns numbers, not strings. OK?
3. **Percent of body height** as the unit for all `_pct` measures. Alternative is percent of torso length, which is steadier when the legs are hidden. I propose body height with `body_height_px` stored so either can be derived.
4. **Events as `jsonb` plus tempo and peak-speed columns** (the ones the analysis filters on), rather than 16 event columns. OK?
5. **Play id stored** (`play_id`). It is an identifier from Savant's feed, not footage. Say if you would rather not keep it.
6. **Tipping features** (set to foot strike, per pitch) will be built from the local keypoints at analysis time and held in the local analysis JSON, not stored in Supabase.
7. **Stretch from runners** is an approximation (flagged in the column comment). We could instead read stretch vs windup from the video later; I would not do that in version 1.

Stopping here. Nothing is applied until you approve.
