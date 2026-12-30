#!/usr/bin/env python3
"""
scripts/sync_league_landscape.py

Fills the league landscape tables (scripts/sql/create_league_landscape_gcp.sql) in GCP Cloud SQL for the
/mlb landing page and the AAA / AA / High-A / FSL / AFL landing pages.

TABLE OWNERSHIP: this script is the SINGLE writer of
    league_standings_daily, league_season_env, league_games,
    league_abs_challenges, league_pitch_bins, league_bip_hex.

Sources (free, public, every field name verified on live responses 2026-12-08):
    statsapi.mlb.com/api/v1/standings?leagueId=..&season=..&date=..    standings for any past day
    statsapi.mlb.com/api/v1/teams?sportId=..&season=..                   parentOrgId (MiLB club -> MLB org)
    statsapi.mlb.com/api/v1/teams/stats?...&group=hitting&stats=season  season run environment
    statsapi.mlb.com/api/v1/schedule?sportId=..&leagueId=..&date=..      final games of a day
    statsapi.mlb.com/api/v1.1/game/{pk}/feed/live                        pitches, batted balls, ABS challenges
No FanGraphs, no Savant CSVs (the game feed covers every tracked level with one parser).

Pipeline: cron -> this script -> Cloud SQL -> page reads rows. Never called from a render path.
Requests are sequential with a short sleep: the MLB Stats API resets bursts (ECONNRESET).

Idempotent: a day is rebuilt whole. Its games, challenges and bins are deleted and re-inserted in one
transaction, so a rerun never double counts.

Depends on: nothing upstream of ours (reads the public APIs directly). Run after games finish (about 10:00 UTC).

Usage:
    python3 scripts/sync_league_landscape.py --league mlb --dry-run                     # yesterday, print only
    python3 scripts/sync_league_landscape.py --league mlb --start-date 2026-03-26 --end-date 2026-09-28
    python3 scripts/sync_league_landscape.py --league all --season-env 2008-2026        # history, season rows only
    python3 scripts/sync_league_landscape.py --league all --yes                         # CI: no abort window

Needs: pip install requests python-dotenv psycopg2-binary
"""

from __future__ import annotations

import argparse
import math
import os
import sys
import time
from collections import defaultdict
from datetime import date, timedelta
from pathlib import Path
from typing import Optional

import requests
from dotenv import load_dotenv

# Local runs read .env.local; GitHub Actions passes the same names as secrets.
for env_file in (".env.local", ".env"):
    if Path(env_file).exists():
        load_dotenv(env_file)
        break

DB_URL = (
    os.environ.get("GCP_DATABASE_URL")
    or os.environ.get("GCP_CONTRACTS_DATABASE_URL")
    or os.environ.get("DATABASE_URL")
)

API = "https://statsapi.mlb.com/api/v1"
API_V11 = "https://statsapi.mlb.com/api/v1.1"
SLEEP_S = 0.35          # between requests: sequential, gentle
HEX_SIZE = 6.0          # hex radius in hitData.coordinates units (field is ~250 units across)

LEAGUES = {
    "mlb":   {"sport_id": 1,  "league_ids": [103, 104]},
    "aaa":   {"sport_id": 11, "league_ids": [117, 112]},
    "aa":    {"sport_id": 12, "league_ids": [113, 111, 109]},
    # min_season: these leagues changed level in the 2021 reorganization (Midwest / South Atlantic / Northwest
    # were lower levels; the FSL was High-A). Earlier seasons describe a different level, so they are not written.
    "higha": {"sport_id": 13, "league_ids": [116, 118, 126], "min_season": 2021},
    "fsl":   {"sport_id": 14, "league_ids": [123], "min_season": 2021},
    "afl":   {"sport_id": 17, "league_ids": [119]},
}

ABS_REVIEW_TYPES = ("MJ", "MZ")   # MZ seen in FSL games; MJ + MZ matched gameData.absChallenges exactly
HIT_EVENTS = {"single", "double", "triple", "home_run"}
WALK_EVENTS = {"walk", "intent_walk"}
SO_EVENTS = {"strikeout", "strikeout_double_play", "strikeout_triple_play"}
SF_EVENTS = {"sac_fly", "sac_fly_double_play"}
NON_AB_EVENTS = WALK_EVENTS | SF_EVENTS | {"hit_by_pitch", "sac_bunt", "sac_bunt_double_play", "catcher_interf"}
# Runner-only plays that end an inning mid-PA (e.g. 'caught_stealing_2b') come back as result.type 'atBat',
# but the batter's PA never finished: not a PA (verified game 823172, where this made PA 73 vs box score 72).
RUNNER_EVENT_PREFIXES = ("caught_stealing", "pickoff", "stolen_base", "wild_pitch", "passed_ball", "balk",
                         "other_advance", "runner_double_play", "defensive_indiff", "other_out")


# ---------------------------------------------------------------------------------------------- http
_session = requests.Session()
_session.headers["User-Agent"] = "league-landscape-sync/1.0"


def get_json(url: str, params: Optional[dict] = None, tries: int = 4) -> Optional[dict]:
    for attempt in range(tries):
        time.sleep(SLEEP_S)
        try:
            r = _session.get(url, params=params, timeout=30)
            r.raise_for_status()
            return r.json()
        except Exception as e:  # noqa: BLE001 - log and retry, then give up with a clear message
            wait = 2 ** attempt
            print(f"  [get_json] {url} failed ({e}); retry in {wait}s")
            time.sleep(wait)
    print(f"  [get_json] giving up on {url} {params or ''}")
    return None


def num(x) -> Optional[float]:
    try:
        v = float(x)
        return v if math.isfinite(v) else None
    except (TypeError, ValueError):
        return None


def to_int(x) -> Optional[int]:
    try:
        return int(x)
    except (TypeError, ValueError):
        return None


# ----------------------------------------------------------------------------------------- standings
def parent_orgs(league_key: str, season: int) -> dict[int, int]:
    cfg = LEAGUES[league_key]
    if league_key == "mlb":
        return {}
    data = get_json(f"{API}/teams", {"sportId": cfg["sport_id"], "season": season}) or {}
    return {t["id"]: t["parentOrgId"] for t in data.get("teams", []) if t.get("parentOrgId")}


def split(records: dict, kind: str) -> tuple[Optional[int], Optional[int]]:
    for s in records.get("splitRecords", []):
        if s.get("type") == kind:
            return s.get("wins"), s.get("losses")
    return None, None


def standings_rows(league_key: str, season: int, as_of: str, orgs: dict[int, int]) -> list[dict]:
    cfg = LEAGUES[league_key]
    stypes = "regularSeason" if league_key in ("mlb", "afl") else "regularSeason,firstHalf,secondHalf"
    rows: list[dict] = []
    for league_id in cfg["league_ids"]:
        data = get_json(f"{API}/standings", {
            "leagueId": league_id, "season": season, "date": as_of,
            "standingsTypes": stypes, "hydrate": "team,division",
        })
        for rec in (data or {}).get("records", []):
            div = rec.get("division") or {}
            for t in rec.get("teamRecords", []):
                team = t.get("team") or {}
                recs = t.get("records") or {}
                xw = xl = None
                for x in recs.get("expectedRecords", []):
                    if x.get("type") == "xWinLoss":
                        xw, xl = x.get("wins"), x.get("losses")
                hw, hl = split(recs, "home")
                aw, al = split(recs, "away")
                tw, tl = split(recs, "lastTen")
                rows.append({
                    "league_key": league_key, "season": season, "as_of": as_of,
                    "team_id": team.get("id"), "team_name": team.get("name"),
                    "abbrev": team.get("abbreviation"), "parent_org_id": orgs.get(team.get("id")),
                    "league_id": league_id, "division_id": div.get("id"),
                    "division_name": (team.get("division") or {}).get("name"),
                    "standings_type": rec.get("standingsType") or "regularSeason",
                    "wins": t.get("wins"), "losses": t.get("losses"), "games_back": t.get("gamesBack"),
                    "runs_scored": t.get("runsScored"), "runs_allowed": t.get("runsAllowed"),
                    "run_diff": t.get("runDifferential"), "x_wins": xw, "x_losses": xl,
                    "streak_code": (t.get("streak") or {}).get("streakCode"),
                    "home_w": hw, "home_l": hl, "away_w": aw, "away_l": al, "last10_w": tw, "last10_l": tl,
                    "division_rank": to_int(t.get("divisionRank")), "league_rank": to_int(t.get("leagueRank")),
                })
    return [r for r in rows if r["team_id"] is not None and r["wins"] is not None]


# ------------------------------------------------------------------------------------- season env
SEASON_FIELDS = {
    "runs": "runs", "pa": "plateAppearances", "ab": "atBats", "h": "hits", "doubles": "doubles",
    "triples": "triples", "hr": "homeRuns", "bb": "baseOnBalls", "hbp": "hitByPitch", "so": "strikeOuts",
    "sf": "sacFlies", "sb": "stolenBases", "cs": "caughtStealing",
}


def league_team_ids(league_key: str, season: int) -> set[int]:
    """The league's real member clubs for a season, from its standings: clubs that played at least half as many
    league games as the median club. The teams/stats leagueIds filter is not always applied, and visiting clubs
    can appear in a league for a handful of games (AFL 2019: five Mexican Pacific League clubs with 1-3 games
    each, whose season stats then covered their whole winter-league season). Falls back to /teams by league id
    when a season has no standings."""
    cfg = LEAGUES[league_key]
    games: dict[int, int] = {}
    for league_id in cfg["league_ids"]:
        data = get_json(f"{API}/standings", {"leagueId": league_id, "season": season, "standingsTypes": "regularSeason"}) or {}
        for rec in data.get("records", []):
            for t in rec.get("teamRecords", []):
                tid = (t.get("team") or {}).get("id")
                if tid is not None:
                    games[tid] = (t.get("wins") or 0) + (t.get("losses") or 0)
    if games:
        played = sorted(games.values())
        median = played[len(played) // 2]
        return {tid for tid, g in games.items() if g >= median / 2}
    data = get_json(f"{API}/teams", {"sportId": cfg["sport_id"], "season": season}) or {}
    return {t["id"] for t in data.get("teams", []) if (t.get("league") or {}).get("id") in cfg["league_ids"]}


def season_env_row(league_key: str, season: int) -> Optional[dict]:
    cfg = LEAGUES[league_key]
    if season < cfg.get("min_season", 0):
        return None
    ids = league_team_ids(league_key, season)
    data = get_json(f"{API}/teams/stats", {
        "season": season, "sportId": cfg["sport_id"], "leagueIds": ",".join(map(str, cfg["league_ids"])),
        "group": "hitting", "stats": "season",
    })
    splits = [s for s in ((data or {}).get("stats") or [{}])[0].get("splits", []) if (s.get("team") or {}).get("id") in ids]
    if not splits:
        return None
    row = {"league_key": league_key, "season": season, "clubs": len(splits),
           "team_games": sum(to_int(s["stat"].get("gamesPlayed")) or 0 for s in splits)}
    for col, api_name in SEASON_FIELDS.items():
        row[col] = sum(to_int(s["stat"].get(api_name)) or 0 for s in splits)
    return row


# ---------------------------------------------------------------------------------------- game feed
def final_games(league_key: str, day: str) -> list[int]:
    cfg = LEAGUES[league_key]
    pks: list[int] = []
    for league_id in cfg["league_ids"]:
        data = get_json(f"{API}/schedule", {"sportId": cfg["sport_id"], "leagueId": league_id, "date": day}) or {}
        for d in data.get("dates", []):
            for g in d.get("games", []):
                # Regular season only: the landscape describes the season, not exhibitions or the postseason.
                # Postponed / cancelled games also report abstractGameState 'Final': only a played game counts.
                st = g.get("status") or {}
                if g.get("gameType") == "R" and st.get("abstractGameState") == "Final" \
                        and st.get("detailedState") not in ("Postponed", "Cancelled"):
                    pks.append(g["gamePk"])
    return sorted(set(pks))


def hex_axial(x: float, y: float) -> tuple[int, int]:
    """Pointy-top axial hex coordinates (cube rounding) in hitData.coordinates space."""
    q = (math.sqrt(3) / 3 * x - y / 3) / HEX_SIZE
    r = (2 / 3 * y) / HEX_SIZE
    cx, cz = q, r
    cy = -cx - cz
    rx, ry, rz = round(cx), round(cy), round(cz)
    dx, dy, dz = abs(rx - cx), abs(ry - cy), abs(rz - cz)
    if dx > dy and dx > dz:
        rx = -ry - rz
    elif dy <= dz:
        rz = -rx - ry
    return int(rx), int(rz)


def position_of(box: dict, player_id: Optional[int]) -> Optional[str]:
    if player_id is None:
        return None
    for side in ("home", "away"):
        p = (box.get(side) or {}).get("players", {}).get(f"ID{player_id}")
        if p:
            return (p.get("position") or {}).get("abbreviation")
    return None


def parse_feed(league_key: str, season: int, feed: dict, pitch_bins: dict, hex_bins: dict) -> tuple[Optional[dict], list[dict]]:
    """Returns (league_games row, ABS rows). Adds this game's pitches and batted balls into the day's bins."""
    gd = feed.get("gameData") or {}
    live = feed.get("liveData") or {}
    game_pk = feed.get("gamePk")
    game_date = (gd.get("datetime") or {}).get("officialDate")
    home_id = ((gd.get("teams") or {}).get("home") or {}).get("id")
    away_id = ((gd.get("teams") or {}).get("away") or {}).get("id")
    if not (game_pk and game_date and home_id and away_id):
        return None, []

    line = (live.get("linescore") or {}).get("teams") or {}
    box = (live.get("boxscore") or {}).get("teams") or {}
    g = {
        "league_key": league_key, "season": season, "game_pk": game_pk, "game_date": game_date,
        "home_id": home_id, "away_id": away_id,
        "home_runs": (line.get("home") or {}).get("runs"), "away_runs": (line.get("away") or {}).get("runs"),
        "pa": 0, "ab": 0, "h": 0, "doubles": 0, "triples": 0, "hr": 0, "bb": 0, "hbp": 0, "so": 0, "sf": 0,
        "pitches": 0, "pitches_tracked": 0, "bip": 0, "bip_tracked": 0, "abs_challenges": 0,
    }
    abs_rows: list[dict] = []

    for play in (live.get("plays") or {}).get("allPlays", []):
        about = play.get("about") or {}
        result = play.get("result") or {}
        ev = result.get("eventType")
        is_top = about.get("isTopInning")
        if result.get("type") == "atBat" and ev and not ev.startswith(RUNNER_EVENT_PREFIXES):
            g["pa"] += 1
            if ev not in NON_AB_EVENTS:
                g["ab"] += 1
            if ev in HIT_EVENTS:
                g["h"] += 1
            g["doubles"] += ev == "double"
            g["triples"] += ev == "triple"
            g["hr"] += ev == "home_run"
            g["bb"] += ev in WALK_EVENTS
            g["hbp"] += ev == "hit_by_pitch"
            g["so"] += ev in SO_EVENTS
            g["sf"] += ev in SF_EVENTS

        matchup = play.get("matchup") or {}
        pitches = [e for e in play.get("playEvents", []) if e.get("isPitch")]
        challenged: list[tuple[int, dict]] = []   # (index into pitches, review)

        for i, e in enumerate(pitches):
            g["pitches"] += 1
            pd = e.get("pitchData") or {}
            br = pd.get("breaks") or {}
            velo = num(pd.get("startSpeed"))
            ptype = ((e.get("details") or {}).get("type") or {}).get("code")
            if velo is not None:
                g["pitches_tracked"] += 1
                if ptype:
                    b = pitch_bins[(ptype, math.floor(velo * 2) / 2)]
                    b["n"] += 1
                    spin = num(br.get("spinRate"))
                    if spin is not None:
                        b["n_spin"] += 1
                        b["sum_spin"] += spin
                    ivb, hb = num(br.get("breakVerticalInduced")), num(br.get("breakHorizontal"))
                    if ivb is not None and hb is not None:
                        b["n_move"] += 1
                        b["sum_ivb"] += ivb
                        b["sum_hb"] += hb
            rv = e.get("reviewDetails")
            if rv and rv.get("reviewType") in ABS_REVIEW_TYPES:
                challenged.append((i, rv))

            hit = e.get("hitData")
            if hit:
                g["bip"] += 1
                coords = hit.get("coordinates") or {}
                cx, cy = num(coords.get("coordX")), num(coords.get("coordY"))
                ls = num(hit.get("launchSpeed"))
                if ls is not None:
                    g["bip_tracked"] += 1
                if cx is not None and cy is not None:
                    q, r = hex_axial(cx, cy)
                    hb_ = hex_bins[(q, r, hit.get("trajectory") or "unknown")]
                    hb_["n"] += 1
                    is_last = i == len(pitches) - 1
                    hb_["hits"] += int(is_last and ev in HIT_EVENTS)
                    hb_["hr"] += int(is_last and ev == "home_run")
                    if ls is not None:
                        hb_["n_ev"] += 1
                        hb_["sum_ev"] += ls

        # A challenge on the pitch that ends the PA sits on the play, not the pitch (verified 2026-09-20).
        prv = play.get("reviewDetails")
        if prv and prv.get("reviewType") in ABS_REVIEW_TYPES and pitches:
            last = len(pitches) - 1
            if (pitches[last].get("reviewDetails") or {}).get("reviewType") not in ABS_REVIEW_TYPES:
                challenged.append((last, prv))

        batting_id = away_id if is_top else home_id
        for i, rv in challenged:
            e = pitches[i]
            play_id = e.get("playId")
            if not play_id:
                continue
            prev = (pitches[i - 1].get("count") or {}) if i > 0 else {"balls": 0, "strikes": 0}
            pd = e.get("pitchData") or {}
            co = pd.get("coordinates") or {}
            chal = rv.get("player") or {}
            chal_id = chal.get("id")
            pos = position_of(box, chal_id)
            if chal_id is not None and chal_id == (matchup.get("batter") or {}).get("id"):
                role = "batter"
            elif chal_id is not None and chal_id == (matchup.get("pitcher") or {}).get("id"):
                role = "pitcher"
            elif pos == "C":
                role = "catcher"
            else:
                role = "other_fielder" if rv.get("challengeTeamId") != batting_id else "batter"
            final = ((e.get("details") or {}).get("call") or {}).get("code")
            overturned = bool(rv.get("isOverturned"))
            original = final
            if overturned and final in ("B", "C"):
                original = "C" if final == "B" else "B"
            abs_rows.append({
                "play_id": play_id, "league_key": league_key, "season": season, "game_pk": game_pk,
                "game_date": game_date, "inning": about.get("inning"),
                "half_inning": "top" if is_top else "bottom",
                "balls_before": prev.get("balls"), "strikes_before": prev.get("strikes"),
                "outs": (e.get("count") or {}).get("outs"),
                "review_type": rv.get("reviewType"), "challenging_team_id": rv.get("challengeTeamId"),
                "challenge_side": "batting" if rv.get("challengeTeamId") == batting_id else "fielding",
                "challenger_id": chal_id, "challenger_position": pos, "challenger_role": role,
                "is_overturned": overturned, "original_call": original, "final_call": final,
                "pitch_type": ((e.get("details") or {}).get("type") or {}).get("code"),
                "batter_id": (matchup.get("batter") or {}).get("id"),
                "pitcher_id": (matchup.get("pitcher") or {}).get("id"),
                "plate_x": num(co.get("pX")), "plate_z": num(co.get("pZ")),
                "sz_top": num(pd.get("strikeZoneTop")), "sz_bot": num(pd.get("strikeZoneBottom")),
            })

    abs_rows = [r for r in abs_rows if r["challenging_team_id"] is not None and r["inning"] is not None]
    g["abs_challenges"] = len(abs_rows)
    return g, abs_rows


def owned_elsewhere(conn, pks: list[int], day: str) -> set[int]:
    """Games already written under another day. A suspended game finished the next day is 'Final' on both
    dates in the schedule; it belongs to the first day we wrote it, so it is never counted twice."""
    if conn is None or not pks:
        return set()
    with conn.cursor() as cur:
        cur.execute("SELECT game_pk FROM public.league_games WHERE game_pk = ANY(%s) AND game_date <> %s", (pks, day))
        return {r[0] for r in cur.fetchall()}


def build_day(league_key: str, day: str, conn=None) -> dict:
    season = int(day[:4])
    pitch_bins: dict = defaultdict(lambda: {"n": 0, "n_spin": 0, "sum_spin": 0.0, "n_move": 0, "sum_ivb": 0.0, "sum_hb": 0.0})
    hex_bins: dict = defaultdict(lambda: {"n": 0, "hits": 0, "hr": 0, "n_ev": 0, "sum_ev": 0.0})
    games, abs_rows = [], []
    pks = final_games(league_key, day)
    skip = owned_elsewhere(conn, pks, day)
    for pk in pks:
        if pk in skip:
            print(f"  [build_day] {league_key} {day} game {pk}: already written under another day, skipped")
            continue
        feed = get_json(f"{API_V11}/game/{pk}/feed/live")
        if not feed:
            print(f"  [build_day] {league_key} {day} game {pk}: feed missing, day skipped so it is not half-written")
            return {"ok": False}
        g, a = parse_feed(league_key, season, feed, pitch_bins, hex_bins)
        if g:
            # Everything for this game is filed under the day we read it (the feed's officialDate can be another day).
            g["game_date"] = day
            for r in a:
                r["game_date"] = day
            games.append(g)
            abs_rows.extend(a)
    pitch_rows = [{"league_key": league_key, "season": season, "game_date": day, "pitch_type": pt, "velo_bin": vb,
                   **{k: (v if v or k.startswith("n") else None) for k, v in b.items()}}
                  for (pt, vb), b in pitch_bins.items()]
    hex_rows = [{"league_key": league_key, "season": season, "game_date": day, "hex_q": q, "hex_r": r,
                 "trajectory": tr, **{k: (v if k != "sum_ev" or b["n_ev"] else None) for k, v in b.items()}}
                for (q, r, tr), b in hex_bins.items()]
    return {"ok": True, "games": games, "abs": abs_rows, "pitch": pitch_rows, "hex": hex_rows}


# --------------------------------------------------------------------------------------------- db
def connect():
    if not DB_URL:
        sys.exit("[connect] No Cloud SQL URL: set GCP_DATABASE_URL (or GCP_CONTRACTS_DATABASE_URL / DATABASE_URL)")
    import psycopg2  # imported here so --dry-run works without the driver
    return psycopg2.connect(DB_URL)


def is_conn_error(e: Exception) -> bool:
    import psycopg2
    return isinstance(e, (psycopg2.InterfaceError, psycopg2.OperationalError))


def reconnect(conn):
    try:
        conn.close()
    except Exception:  # noqa: BLE001 - already closed
        pass
    time.sleep(5)
    return connect()


def insert(cur, table: str, rows: list[dict], conflict: Optional[str] = None) -> None:
    if not rows:
        return
    from psycopg2.extras import execute_values
    cols = list(rows[0].keys())
    sql = f"INSERT INTO public.{table} ({', '.join(cols)}) VALUES %s"
    if conflict:
        updates = ", ".join(f"{c} = EXCLUDED.{c}" for c in cols if c not in conflict.split(","))
        sql += f" ON CONFLICT ({conflict}) DO UPDATE SET {updates}"
    execute_values(cur, sql, [tuple(r[c] for c in cols) for r in rows], page_size=500)


def write_day(conn, league_key: str, day: str, built: dict, standings: list[dict]) -> None:
    with conn:  # one transaction per league-day: all or nothing
        with conn.cursor() as cur:
            for table in ("league_pitch_bins", "league_bip_hex", "league_abs_challenges", "league_games"):
                cur.execute(f"DELETE FROM public.{table} WHERE league_key = %s AND game_date = %s", (league_key, day))
            insert(cur, "league_games", built["games"])
            insert(cur, "league_abs_challenges", built["abs"], conflict="play_id")
            insert(cur, "league_pitch_bins", built["pitch"])
            insert(cur, "league_bip_hex", built["hex"])
            insert(cur, "league_standings_daily", standings,
                   conflict="league_key,season,standings_type,as_of,team_id")


# ------------------------------------------------------------------------------------------- main
def sample(label: str, rows: list[dict]) -> None:
    print(f"  {label}: {len(rows)} rows")
    for r in rows[:5]:
        print("    ", {k: r[k] for k in list(r)[:12]})


def abort_window(yes: bool) -> None:
    if yes:
        return
    print("\nWriting to Cloud SQL in 10 seconds. Ctrl-C to abort.")
    time.sleep(10)


def main() -> None:
    p = argparse.ArgumentParser(description="Sync league landscape tables into Cloud SQL.")
    p.add_argument("--league", default="mlb", help="mlb|aaa|aa|higha|fsl|afl|all (comma list allowed)")
    p.add_argument("--start-date")
    p.add_argument("--end-date")
    p.add_argument("--season-env", help="e.g. 2008-2026: write season run-environment rows only")
    p.add_argument("--dry-run", action="store_true", help="fetch and print samples, write nothing")
    p.add_argument("--yes", action="store_true", help="skip the 10s abort window (CI)")
    a = p.parse_args()

    leagues = list(LEAGUES) if a.league == "all" else [x.strip() for x in a.league.split(",")]
    bad = [x for x in leagues if x not in LEAGUES]
    if bad:
        sys.exit(f"[main] unknown league(s): {bad}")

    conn = None if a.dry_run else connect()

    if a.season_env:
        lo, hi = (int(x) for x in a.season_env.split("-"))
        rows = [r for lg in leagues for s in range(lo, hi + 1) if (r := season_env_row(lg, s))]
        sample("league_season_env", rows)
        if conn:
            abort_window(a.yes)
            with conn, conn.cursor() as cur:
                # Rebuild the range whole: seasons that no longer qualify (min_season, empty) are removed too.
                for lg in leagues:
                    cur.execute("DELETE FROM public.league_season_env WHERE league_key = %s AND season BETWEEN %s AND %s", (lg, lo, hi))
                insert(cur, "league_season_env", rows, conflict="league_key,season")
            print(f"[main] wrote {len(rows)} season rows")
        return

    yesterday = (date.today() - timedelta(days=1)).isoformat()
    d0 = date.fromisoformat(a.start_date or yesterday)
    d1 = date.fromisoformat(a.end_date or a.start_date or yesterday)
    days = [(d0 + timedelta(n)).isoformat() for n in range((d1 - d0).days + 1)]

    warned = False
    org_cache: dict = {}
    totals = defaultdict(int)
    for lg in leagues:
        for i, day in enumerate(days, 1):
            season = int(day[:4])
            if (lg, season) not in org_cache:
                org_cache[(lg, season)] = parent_orgs(lg, season)
            try:
                built = build_day(lg, day, conn)
            except Exception as e:  # noqa: BLE001 - a dropped Cloud SQL connection: reconnect once and retry the day
                if conn is None or not is_conn_error(e):
                    raise
                print(f"  [main] {lg} {day}: connection lost ({e}); reconnecting")
                conn = reconnect(conn)
                built = build_day(lg, day, conn)
            if not built["ok"]:
                continue
            standings = standings_rows(lg, season, day, org_cache[(lg, season)]) if built["games"] else []
            if not built["games"]:
                continue  # no games that day: nothing to write, standings did not move
            if not warned:
                print(f"\n[{lg} {day}] first day with games, sanity sample:")
                sample("league_games", built["games"])
                sample("league_abs_challenges", built["abs"])
                sample("league_pitch_bins", built["pitch"])
                sample("league_bip_hex", built["hex"])
                sample("league_standings_daily", standings)
                if conn:
                    abort_window(a.yes)
                warned = True
            if conn:
                try:
                    write_day(conn, lg, day, built, standings)
                except Exception as e:  # noqa: BLE001 - write_day is one transaction, so a retry is safe
                    if not is_conn_error(e):
                        raise
                    print(f"  [main] {lg} {day}: connection lost while writing ({e}); reconnecting")
                    conn = reconnect(conn)
                    write_day(conn, lg, day, built, standings)
            for k in ("games", "abs", "pitch", "hex"):
                totals[k] += len(built[k])
            totals["standings"] += len(standings)
            if i % max(1, len(days) // 5) == 0 or i == len(days):
                print(f"[{lg}] {i}/{len(days)} days ({day}) running totals {dict(totals)}")

    print(f"[main] done {'(dry run, nothing written)' if a.dry_run else ''}: {dict(totals)}")
    if conn:
        conn.close()


if __name__ == "__main__":
    main()
