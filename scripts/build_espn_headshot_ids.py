#!/usr/bin/env python3
"""Match MLB player ids to ESPN player ids, for headshots while MLB's photo host serves none (George, 2026-12-22).

Reads ESPN's 30 public roster feeds and the MLB Stats API player list, matches on name + date of birth, and writes
src/lib/espn-headshot-ids.json ({mlb_id: espn_id}). No database is touched. Single writer of that file.
ESPN's photos are not licensed to us; see src/lib/espn-headshot.ts.

    python3 scripts/build_espn_headshot_ids.py [season]
"""
from __future__ import annotations

import json
import sys
import unicodedata
import urllib.request
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / "src" / "lib" / "espn-headshot-ids.json"
ESPN = "https://site.api.espn.com/apis/site/v2/sports/baseball/mlb/teams"


def get(url: str) -> dict:
    with urllib.request.urlopen(url, timeout=30) as r:
        return json.load(r)


def key(name: str, born: str) -> tuple[str, str]:
    plain = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode().lower()
    words = [w for w in "".join(c if c.isalnum() else " " for c in plain).split() if w not in ("jr", "sr", "ii", "iii", "iv")]
    return "".join(words), born[:10]


def main() -> None:
    season = sys.argv[1] if len(sys.argv) > 1 else "2026"
    mlb = get(f"https://statsapi.mlb.com/api/v1/sports/1/players?season={season}")["people"]
    by_key = {key(p["fullName"], p.get("birthDate", "")): p for p in mlb if p.get("birthDate")}

    found: dict[str, int] = {}
    sample: list[str] = []
    for t in get(f"{ESPN}?limit=40")["sports"][0]["leagues"][0]["teams"]:
        for group in get(f"{ESPN}/{t['team']['abbreviation'].lower()}/roster")["athletes"]:
            for a in group["items"]:
                p = by_key.get(key(a["fullName"], a.get("dateOfBirth", "")))
                if p and a.get("headshot"):
                    found[str(p["id"])] = int(a["id"])
                    if len(sample) < 5:
                        sample.append(f"  {p['fullName']}: MLB {p['id']} -> ESPN {a['id']}")

    print("\n".join(sample))
    print(f"matched {len(found)} of {len(mlb)} MLB players from {season}")
    if len(found) < 500:
        sys.exit("Too few matches: a feed has probably changed. Nothing written.")
    OUT.write_text(json.dumps(dict(sorted(found.items(), key=lambda kv: int(kv[0]))), separators=(",", ":")) + "\n")
    print(f"wrote {OUT}")


if __name__ == "__main__":
    main()
