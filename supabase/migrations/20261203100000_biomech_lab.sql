-- Biomechanics Lab: derived per-pitch numbers and the run that made them.
-- NOT APPLIED. Written for George's review (CLAUDE.md: schema locked -> data layer -> precompute -> UI). Approved as proposed in docs/biomech/phase1-schema.md.
--
-- Footage is copyrighted and stays on George's machine (data/biomech/). Nothing here can hold a video, a frame or a path to one: only numbers
-- measured from it. All "_pct" measures are percent of body_height_px; all angles and offsets are 2D and camera-relative (broadcast centre-field view).
--
-- Two tables, ONE writer: python -m biomech.run (the biomech package). The admin dashboard and its API only read.
-- Measures are double precision (not numeric) so Supabase returns numbers, not strings. A measure that could not be taken with confidence is null, never estimated.
-- Neither table is read by the browser: RLS is on with no policies, so only the service role can touch them.

create table if not exists biomech_run (
  run_id          uuid primary key default gen_random_uuid(),
  created_at      timestamptz not null default now(),
  pitcher_id      integer not null,
  date_start      date not null,
  date_end        date not null,
  pose_model      text not null,                                  -- e.g. 'rtmpose-wholebody-x'
  detector_model  text not null,                                  -- e.g. 'yolo11m'
  code_version    text not null,                                  -- git sha of the biomech package at run time
  parameters      jsonb not null default '{}'::jsonb,             -- smoothing, confidence thresholds, event-detection settings
  n_clips         integer not null default 0,
  n_clean         integer not null default 0,
  validation      jsonb not null default 'null'::jsonb,           -- arm-slot r and mean error, release-height r, event-frame check
  notes           text
);

create table if not exists biomech_pitch (
  -- identity: the Statcast row this clip belongs to
  pitcher_id        integer not null,
  game_pk           integer not null,
  at_bat_number     integer not null,
  pitch_number      integer not null,
  run_id            uuid not null references biomech_run(run_id),  -- the run that wrote this row (a re-run overwrites it; history lives in biomech_run)
  play_id           text,                                          -- Savant's id for the pitch (from the game feed); an id, not footage
  primary key (pitcher_id, game_pk, at_bat_number, pitch_number),

  -- joined Statcast fields (Savant CSV unless noted)
  game_date         date not null,
  pitch_type        text,
  pitch_name        text,
  release_speed     double precision,
  release_pos_x     double precision,
  release_pos_z     double precision,
  release_extension double precision,
  release_spin_rate double precision,
  spin_axis         double precision,
  arm_angle         double precision,                              -- Statcast's arm angle, degrees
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
  game_pitch_count  integer,                                       -- his pitch number in the game (game feed: game_total_pitches)
  days_since_prev_game integer,

  -- clip facts (no path, no file)
  clip_sha256       text,                                          -- so a changed clip is noticed
  clip_fps          double precision,
  clip_width        integer,
  clip_height       integer,
  clip_frames       integer,                                       -- frames in the kept pitching-camera segment
  body_height_px    double precision,                              -- the unit for every _pct measure
  quality_flag      text not null check (quality_flag in ('ok','wrong_shot','camera_cut','pitcher_lost','low_confidence','low_fps')),
  quality_detail    text,

  -- delivery events: {"set":{"frame":12,"t_ms":400,"method":"hands still","ok":true}, "first_move":..., "leg_lift":..., "hand_break":...,
  --                   "foot_strike":..., "max_layback":..., "release":..., "finish":...}. A missing event = not detected. Layback is only valid at >=120 fps.
  events            jsonb not null default '{}'::jsonb,
  timing_ms         jsonb not null default '{}'::jsonb,            -- every pair of events, e.g. {"set_to_first_move":850,"foot_strike_to_release":150}
  t_set_to_first_move_ms      double precision,                    -- tempo, kept as columns because the analysis groups on them
  t_lift_to_foot_strike_ms    double precision,
  t_foot_strike_to_release_ms double precision,
  peak_speed_pelvis_ms double precision,                           -- time of each segment's peak speed, for the pelvis -> trunk -> arm order
  peak_speed_trunk_ms  double precision,
  peak_speed_arm_ms    double precision,
  kinetic_order_ok     boolean,

  -- set
  set_hand_height_pct   double precision,
  set_glove_x_pct       double precision,                          -- glove position relative to the chest
  set_glove_y_pct       double precision,
  set_head_x_pct        double precision,
  set_head_y_pct        double precision,
  -- leg lift
  lift_knee_height_pct  double precision,
  lift_time_to_peak_ms  double precision,
  -- foot strike
  fs_stride_len_pct     double precision,
  fs_stride_dir_deg     double precision,                          -- open (+) / closed (-) relative to the line to the plate
  fs_hip_shoulder_sep_deg double precision,                        -- approximate in 2D
  fs_elbow_height_pct   double precision,                          -- relative to the shoulder
  fs_glove_x_pct        double precision,
  fs_glove_y_pct        double precision,
  fs_trunk_lean_deg     double precision,
  -- max layback (null below 120 fps)
  layback_deg           double precision,
  -- release
  rel_arm_slot_deg      double precision,                          -- compare with arm_angle
  rel_height_pct        double precision,
  rel_height_ft_est     double precision,                          -- body_height_px scaled by his listed height; compare with release_pos_z
  rel_side_pct          double precision,
  rel_trunk_fwd_deg     double precision,
  rel_trunk_lat_deg     double precision,
  rel_lead_knee_deg     double precision,
  rel_head_x_pct        double precision,
  rel_head_y_pct        double precision,
  -- finish
  fin_trunk_flexion_deg double precision,
  fin_balance_pct       double precision,                          -- centre of mass over the lead foot
  fin_arm_past_lead_leg_pct double precision,

  measure_flags     jsonb not null default '{}'::jsonb,            -- per-measure notes: {"layback_deg":"fps too low","rel_head_x_pct":"interpolated 2 frames"}
  created_at        timestamptz not null default now()
);

create index if not exists biomech_pitch_pitcher_date_idx on biomech_pitch (pitcher_id, game_date);
create index if not exists biomech_pitch_pitcher_type_idx on biomech_pitch (pitcher_id, pitch_type) where quality_flag = 'ok';
create index if not exists biomech_pitch_run_idx on biomech_pitch (run_id);

alter table biomech_run   enable row level security;
alter table biomech_pitch enable row level security;
