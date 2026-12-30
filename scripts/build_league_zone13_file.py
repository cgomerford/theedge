"""League pitch counts in Savant's 13 zones, by pitcher hand and pitch type, for the pitcher Overview's league comparison.

Reads statcast_pitches (read only) and writes ONE FILE, src/lib/lab-profile/league-zone13.json. It writes no database table.
Run by hand: the 2026 season is complete. A live season needs a re-run (or a nightly job) with the new year.

    python3 scripts/build_league_zone13_file.py --season 2026
"""
from __future__ import annotations

import argparse
import json
import os
import sys
from pathlib import Path

import psycopg2
from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parent.parent
for env_file in (ROOT / ".env.local", ROOT / ".env"):
    if env_file.exists():
        load_dotenv(env_file)
DB_URL = os.environ.get("GCP_DATABASE_URL") or os.environ.get("GCP_CONTRACTS_DATABASE_URL") or os.environ.get("DATABASE_URL")
OUT = ROOT / "src" / "lib" / "lab-profile" / "league-zone13.json"


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--season", type=int, required=True)
    season = ap.parse_args().season
    if not DB_URL:
        sys.exit("[build_league_zone13_file] No Cloud SQL URL.")
    conn = psycopg2.connect(DB_URL)
    conn.set_session(readonly=True)
    with conn.cursor() as cur:
        cur.execute(
            "SELECT p_throws, pitch_type, zone::int, count(*)::int FROM statcast_pitches "
            "WHERE game_year = %s AND game_type = 'R' AND p_throws IN ('L','R') AND pitch_type IS NOT NULL AND zone IS NOT NULL "
            "GROUP BY 1,2,3 LIMIT 2000",
            (season,),
        )
        rows = cur.fetchall()
    conn.close()
    if not rows:
        sys.exit(f"[build_league_zone13_file] No pitches for {season}; file left as it was.")
    data = json.loads(OUT.read_text()) if OUT.exists() else {}
    hands: dict = {}
    for hand, pitch, zone, n in rows:
        hands.setdefault(hand, {}).setdefault(pitch, {})[str(zone)] = n
    data[str(season)] = hands
    print("sample:", rows[:5])
    OUT.write_text(json.dumps(data, separators=(",", ":"), sort_keys=True) + "\n")
    print(f"[build_league_zone13_file] wrote {OUT.relative_to(ROOT)}: {sum(r[3] for r in rows):,} pitches")


if __name__ == "__main__":
    main()
