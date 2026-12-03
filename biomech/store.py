"""Biomech Lab storage.

Local (never uploaded): DuckDB at data/biomech/biomech.duckdb holds clips, keypoints and pitcher_track (docs/biomech/phase1-schema.md).
Supabase (derived numbers only): biomech_run and biomech_pitch, written ONLY from here, ONLY with --upsert, and only after the migration
supabase/migrations/20261203100000_biomech_lab.sql has been applied. Table ownership: this module is the single writer of both tables.
"""
from __future__ import annotations

import logging
import os
import time
from pathlib import Path

import duckdb
import numpy as np
import pandas as pd

from .pose import NAMES

ROOT = Path(__file__).resolve().parent.parent
DB_PATH = ROOT / "data" / "biomech" / "biomech.duckdb"
log = logging.getLogger("biomech.store")

DDL = """
create table if not exists clips (
  game_pk integer, at_bat_number integer, pitch_number integer, play_id text, path text, sha256 text,
  fps double, width integer, height integer, n_frames integer, seg_start_frame integer, seg_end_frame integer,
  quality_flag text, quality_detail text,
  primary key (game_pk, at_bat_number, pitch_number));
create table if not exists keypoints (
  run_id text, game_pk integer, at_bat_number integer, pitch_number integer, frame integer, t_ms double, keypoint text,
  x_raw double, y_raw double, confidence double, x double, y double, interpolated boolean,
  primary key (run_id, game_pk, at_bat_number, pitch_number, frame, keypoint));
create table if not exists pitcher_track (
  run_id text, game_pk integer, at_bat_number integer, pitch_number integer, frame integer,
  x0 double, y0 double, x1 double, y1 double,
  primary key (run_id, game_pk, at_bat_number, pitch_number, frame));
"""


def connect() -> duckdb.DuckDBPyConnection:
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    con = duckdb.connect(str(DB_PATH))
    con.execute(DDL)
    return con


def save_clip(con, key: tuple[int, int, int], play_id: str, path: str, sha256: str | None, meta: dict, seg_end: int | None, flag: str, detail: str | None) -> None:
    con.execute("delete from clips where game_pk=? and at_bat_number=? and pitch_number=?", list(key))
    con.execute("insert into clips values (?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                [*key, play_id, path, sha256, meta["fps"], meta["width"], meta["height"], meta["n"], 0, seg_end, flag, detail])


def save_keypoints(con, run_id: str, key: tuple[int, int, int], fps: float, raw: np.ndarray, conf: np.ndarray, clean: np.ndarray, interp: np.ndarray, boxes: np.ndarray) -> int:
    """One row per frame per keypoint (raw and smoothed), plus the pitcher box per frame. Returns rows written."""
    T, K, _ = raw.shape
    frame = np.repeat(np.arange(T), K)
    df = pd.DataFrame({
        "run_id": run_id, "game_pk": key[0], "at_bat_number": key[1], "pitch_number": key[2], "frame": frame,
        "t_ms": frame / fps * 1000.0, "keypoint": np.tile(NAMES, T),
        "x_raw": raw[:, :, 0].ravel(), "y_raw": raw[:, :, 1].ravel(), "confidence": conf.ravel(),
        "x": clean[:, :, 0].ravel(), "y": clean[:, :, 1].ravel(), "interpolated": interp.ravel(),
    })
    con.execute("delete from keypoints where game_pk=? and at_bat_number=? and pitch_number=?", list(key))
    con.execute("insert into keypoints select * from df")
    tr = pd.DataFrame({"run_id": run_id, "game_pk": key[0], "at_bat_number": key[1], "pitch_number": key[2], "frame": np.arange(T),
                       "x0": boxes[:, 0], "y0": boxes[:, 1], "x1": boxes[:, 2], "y1": boxes[:, 3]})
    con.execute("delete from pitcher_track where game_pk=? and at_bat_number=? and pitch_number=?", list(key))
    con.execute("insert into pitcher_track select * from tr")
    return len(df)


def _supabase():
    """Supabase client with the dual env fallback (.env.local names vs GitHub Actions names)."""
    from dotenv import load_dotenv
    from supabase import create_client

    load_dotenv(ROOT / ".env.local")
    url = os.getenv("SUPABASE_URL") or os.getenv("NEXT_PUBLIC_SUPABASE_URL")
    key = os.getenv("SUPABASE_SERVICE_KEY") or os.getenv("SUPABASE_SERVICE_ROLE_KEY")
    if not url or not key:
        log.error("[upsert] Supabase URL / service key not found in the environment or .env.local")
        return None
    return create_client(url, key)


def upsert(run_row: dict, pitch_rows: list[dict], abort_seconds: int = 5) -> bool:
    """Write the run and its per-pitch rows. Prints a 5-row sample and waits abort_seconds first (Ctrl-C to abort). Returns True on success."""
    sb = _supabase()
    if sb is None:
        return False
    print("Supabase upsert sample (first 5 pitches):")
    for r in pitch_rows[:5]:
        print("  ", {k: r.get(k) for k in ("game_pk", "at_bat_number", "pitch_number", "pitch_type", "release_speed", "quality_flag", "rel_arm_slot_deg", "fs_stride_len_pct")})
    print(f"  ... {len(pitch_rows)} pitch rows, 1 run row. Writing in {abort_seconds}s (Ctrl-C to abort)")
    time.sleep(abort_seconds)
    try:
        sb.table("biomech_run").insert(run_row).execute()
        if pitch_rows:
            sb.table("biomech_pitch").upsert(pitch_rows, on_conflict="pitcher_id,game_pk,at_bat_number,pitch_number").execute()
    except Exception as e:  # postgrest raises APIError; a missing table means the migration has not been applied yet
        log.error("[upsert] Supabase write failed (has supabase/migrations/20261203100000_biomech_lab.sql been applied?): %s", e)
        return False
    return True
