"""
backfill_play_ids.py: fill pitch_events.play_id (the per-pitch video id) from Baseball Savant's game feed, so a pitch can link to https://baseballsavant.mlb.com/sporty-videos?playId=<play_id>.

Table ownership: this script is the ONLY writer of pitch_events.play_id (scripts/fetch_statcast_events.py must never write it). It writes through the set_pitch_play_ids() function from migration
20261124100000_watch_rules_alerts.sql, which only UPDATEs rows that already exist. LINK-OUT ONLY: MLB's terms rule out embedding, re-hosting or overlaying their video.
Mapping (verified 2026-11-23, game 849841): Savant gf https://baseballsavant.mlb.com/gf?game_pk=<pk> -> home_pitchers / away_pitchers -> <pitcher id> -> [pitch] with ab_number, pitch_number, play_id;
(game_pk, ab_number, pitch_number) equals pitch_events (game_pk, at_bat_number, pitch_number).
Game list: MLB Stats API schedule (free, no auth). Sequential with a pause: one 2.5 MB feed per game, never in a render path.
Depends on: nightly-statcast-events.yml having loaded the pitches first (this runs as a step after it).

Usage:
    python3 scripts/backfill_play_ids.py --start-date 2026-09-25 --end-date 2026-10-05   # prints a 5-row sample for the first game, waits 8s (Ctrl-C to abort), then writes
    python3 scripts/backfill_play_ids.py --days 3 --abort-seconds 0                       # the nightly step
    python3 scripts/backfill_play_ids.py --game-pk 849841 --dry-run
"""
from __future__ import annotations

import argparse
import os
import sys
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

import requests
from dotenv import load_dotenv

for env_file in (".env.local", ".env"):
    if Path(env_file).exists():
        load_dotenv(env_file)
        break

# Dual env-var fallback: GitHub Actions secrets use SUPABASE_URL / SUPABASE_SERVICE_KEY; .env.local uses the NEXT_PUBLIC_ pair.
SUPABASE_URL = os.environ.get("SUPABASE_URL") or os.environ.get("NEXT_PUBLIC_SUPABASE_URL")
SUPABASE_KEY = os.environ.get("SUPABASE_SERVICE_KEY") or os.environ.get("SUPABASE_SERVICE_ROLE_KEY")
if not SUPABASE_URL or not SUPABASE_KEY:
    print("ERROR: Missing Supabase credentials (SUPABASE_URL/SUPABASE_SERVICE_KEY or NEXT_PUBLIC_SUPABASE_URL/SUPABASE_SERVICE_ROLE_KEY).")
    sys.exit(1)

from supabase import create_client  # noqa: E402

sb = create_client(SUPABASE_URL, SUPABASE_KEY)
UA = {"User-Agent": "xlab9-play-id-backfill/1.0"}
PAUSE = 0.6  # seconds between games: gentle, sequential


def game_pks(start: str, end: str) -> list[int]:
    r = requests.get("https://statsapi.mlb.com/api/v1/schedule", params={"sportId": 1, "startDate": start, "endDate": end, "gameType": "R,F,D,L,W"}, headers=UA, timeout=30)
    r.raise_for_status()
    out: list[int] = []
    for d in r.json().get("dates", []):
        for g in d.get("games", []):
            if (g.get("status") or {}).get("abstractGameState") == "Final":
                out.append(int(g["gamePk"]))
    return sorted(set(out))


def feed_rows(pk: int) -> list[dict[str, Any]]:
    r = requests.get("https://baseballsavant.mlb.com/gf", params={"game_pk": pk}, headers=UA, timeout=60)
    if r.status_code != 200:
        print(f"  game {pk}: Savant feed HTTP {r.status_code}, skipped")
        return []
    j = r.json()
    rows: list[dict[str, Any]] = []
    for side in ("home_pitchers", "away_pitchers"):
        for _pid, pitches in (j.get(side) or {}).items():
            for p in pitches:
                if p.get("play_id") and p.get("ab_number") is not None and p.get("pitch_number") is not None:
                    rows.append({"game_pk": pk, "at_bat_number": int(p["ab_number"]), "pitch_number": int(p["pitch_number"]), "play_id": p["play_id"], "_t": p.get("pitch_type"), "_v": p.get("start_speed")})
    return rows


def main() -> None:
    ap = argparse.ArgumentParser(description="Fill pitch_events.play_id from Savant's game feed.")
    ap.add_argument("--start-date"); ap.add_argument("--end-date")
    ap.add_argument("--days", type=int, default=None, help="last N days (UTC), for the nightly step")
    ap.add_argument("--game-pk", type=int, action="append", help="one game (repeatable); skips the schedule")
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--abort-seconds", type=int, default=8)
    a = ap.parse_args()
    if a.game_pk:
        pks = a.game_pk
    else:
        today = datetime.now(timezone.utc).date()
        end = a.end_date or (today - timedelta(days=1)).isoformat()
        start = a.start_date or (today - timedelta(days=a.days or 3)).isoformat()
        pks = game_pks(start, end)
    print(f"{len(pks)} games")
    first = True
    written = 0
    for pk in pks:
        rows = feed_rows(pk)
        if not rows:
            continue
        if first:  # 5-row sanity sample, then the abort window, before the first write
            print("Sample (game %d):" % pk)
            for r in rows[:5]:
                print(f"  ab {r['at_bat_number']} pitch {r['pitch_number']} {r['_t']} {r['_v']} mph -> {r['play_id']}")
            if a.dry_run:
                print("Dry run: nothing written."); return
            if a.abort_seconds > 0:
                print(f"Writing play_ids for {len(pks)} games in {a.abort_seconds}s. Ctrl-C to abort."); time.sleep(a.abort_seconds)
            first = False
        payload = [{k: v for k, v in r.items() if not k.startswith("_")} for r in rows]
        n = sb.rpc("set_pitch_play_ids", {"payload": payload}).execute().data
        written += int(n or 0)
        print(f"  game {pk}: {len(payload)} feed pitches, {n} rows updated")
        time.sleep(PAUSE)
    print(f"Done: {written} pitch rows now carry a play_id.")


if __name__ == "__main__":
    main()
