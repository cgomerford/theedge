"""
compute_watch_alerts.py: the nightly check behind My x9Lab watchlist rules (migrations 20261124110000_watch_rules_v2.sql and 20261124120000_watch_alerts_detail.sql).

Table ownership: this script is the ONLY writer of watch_alerts. watch_rules / watch_settings are written only by the app (src/lib/watch-rules.ts). team_transactions and player_follows are read-only here.
Depends on: fetch_team_transactions.py (.github/workflows/team-transactions.yml, 11:00 UTC) having loaded the day's MLB transactions. It runs from .github/workflows/watch-alerts.yml at 12:00 UTC.

Signals done so far: roster_move (every rule with that signal). Every other signal (shape_drift, location, new_pitch, speed_drop, shape_grade, first_tracked, start_summary) is counted and
reported as "not evaluated yet", never faked. Roster moves work all year, which is why they come first (the offseason has no pitches to compare).

How a roster-move rule matches a transaction (a row of team_transactions in the look-back window):
  scope 'player'      -> the transaction is about that player (he does not have to be followed)
  scope 'any_follow'  -> the transaction is about a player the rule's owner follows (player_follows)
  scope 'everyone'    -> same as any_follow for now (followed players); followed clubs are not matched yet
  scope 'prospects'   -> a followed player, and the transaction is a minor-league move (team_transactions.is_milb_move)
Only the categories the GM Lab uses count: IL, ACTIVATION, CALLUP, OPTION, DFA, RELEASE, OUTRIGHTED, TRADE, SIGNING, SUSPENSION (STATUS / OTHER are noise).
One alert per (rule, player, transaction): re-running never doubles one (the table has a unique index; this script also checks first, because an expression index cannot be used as an upsert target).
Nothing is predicted; the alert says what was recorded and carries MLB's own description.

Usage:
    python3 scripts/compute_watch_alerts.py                    # look back 3 days from today (UTC), prints a 5-row sample, waits 8s (Ctrl-C to abort), then inserts
    python3 scripts/compute_watch_alerts.py --days 14 --dry-run
    python3 scripts/compute_watch_alerts.py --abort-seconds 0  # used by the workflow
"""
from __future__ import annotations

import argparse
import os
import sys
import time
from collections import Counter, defaultdict
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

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
PAGE = 1000  # PostgREST caps a response at 1,000 rows: always page

MOVE_CATEGORIES = ["IL", "ACTIVATION", "CALLUP", "OPTION", "DFA", "RELEASE", "OUTRIGHTED", "TRADE", "SIGNING", "SUSPENSION"]


def fetch_all(table: str, columns: str, apply=None) -> list[dict[str, Any]]:
    """Every row of a query, paged 1,000 at a time. `apply` adds filters to the query."""
    out: list[dict[str, Any]] = []
    start = 0
    while True:
        q = sb.table(table).select(columns)
        if apply:
            q = apply(q)
        rows = q.range(start, start + PAGE - 1).execute().data or []
        out.extend(rows)
        if len(rows) < PAGE:
            return out
        start += PAGE


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--days", type=int, default=3, help="look back this many days from today (UTC); transactions are sometimes recorded a day late")
    ap.add_argument("--dry-run", action="store_true", help="print the sample and stop; write nothing")
    ap.add_argument("--abort-seconds", type=int, default=8, help="seconds to abort (Ctrl-C) before the insert; 0 in the workflow")
    args = ap.parse_args()

    today = datetime.now(timezone.utc).date()
    since = (today - timedelta(days=args.days)).isoformat()

    rules = fetch_all("watch_rules", "id,subscriber_id,scope,player_id,signal,active", lambda q: q.eq("active", True))
    print(f"Active rules: {len(rules)}")
    pending = Counter(r["signal"] for r in rules if r["signal"] != "roster_move")
    for sig, n in sorted(pending.items()):
        print(f"  not evaluated yet: {sig} ({n} rules)")
    move_rules = [r for r in rules if r["signal"] == "roster_move"]
    if not move_rules:
        print("No roster-move rules. Nothing to do.")
        return

    subs = sorted({r["subscriber_id"] for r in move_rules})
    follows: dict[str, set[int]] = defaultdict(set)
    for i in range(0, len(subs), 100):
        chunk = subs[i:i + 100]
        for f in fetch_all("player_follows", "subscriber_id,player_id", lambda q, c=chunk: q.in_("subscriber_id", c)):
            follows[f["subscriber_id"]].add(int(f["player_id"]))

    txs = fetch_all(
        "team_transactions",
        "transaction_id,player_id,player_name,category,description,transaction_date,is_milb_move",
        lambda q: q.gte("transaction_date", since).in_("category", MOVE_CATEGORIES),
    )
    print(f"Transactions since {since}: {len(txs)}")

    by_player: dict[int, list[dict[str, Any]]] = defaultdict(list)
    for t in txs:
        if t.get("player_id") is not None:
            by_player[int(t["player_id"])].append(t)

    wanted: dict[tuple[str, int, int], dict[str, Any]] = {}  # (rule_id, player_id, transaction_id) -> row
    for r in move_rules:
        if r["scope"] == "player":
            players = {int(r["player_id"])} if r.get("player_id") is not None else set()
        else:
            players = follows.get(r["subscriber_id"], set())
        for pid in players:
            for t in by_player.get(pid, []):
                if r["scope"] == "prospects" and not t.get("is_milb_move"):
                    continue
                tid = int(t["transaction_id"])
                wanted[(r["id"], pid, tid)] = {
                    "rule_id": r["id"], "subscriber_id": r["subscriber_id"], "player_id": pid, "computed_date": t["transaction_date"],
                    "pitch_type": "", "signal": "roster_move", "state": "fired", "n_recent": 0, "n_baseline": 0,
                    "detail": (t.get("description") or t.get("category") or "").strip()[:400], "transaction_id": tid,
                    "_name": t.get("player_name"), "_cat": t.get("category"),
                }

    # Skip what is already stored (the unique index would reject it anyway; checking first keeps the run quiet).
    rule_ids = sorted({k[0] for k in wanted})
    have: set[tuple[str, int, int]] = set()
    for i in range(0, len(rule_ids), 100):
        chunk = rule_ids[i:i + 100]
        for a in fetch_all("watch_alerts", "rule_id,player_id,transaction_id", lambda q, c=chunk: q.in_("rule_id", c).not_.is_("transaction_id", "null")):
            have.add((a["rule_id"], int(a["player_id"]), int(a["transaction_id"])))
    new_rows = [v for k, v in wanted.items() if k not in have]
    print(f"Matches: {len(wanted)}; already stored: {len(wanted) - len(new_rows)}; new: {len(new_rows)}")

    print("Sample (first 5):")
    for v in new_rows[:5]:
        print(f"  {v['computed_date']}  {v['_name']}  [{v['_cat']}]  {v['detail'][:90]}")
    if args.dry_run or not new_rows:
        print("Nothing written." if args.dry_run else "No new alerts to write.")
        return
    if args.abort_seconds > 0:
        print(f"Writing {len(new_rows)} rows to watch_alerts in {args.abort_seconds}s. Ctrl-C to abort.")
        time.sleep(args.abort_seconds)

    rows = [{k: v for k, v in row.items() if not k.startswith("_")} for row in new_rows]
    for i in range(0, len(rows), 100):
        sb.table("watch_alerts").insert(rows[i:i + 100]).execute()
    print(f"Inserted {len(rows)} alerts.")


if __name__ == "__main__":
    main()
