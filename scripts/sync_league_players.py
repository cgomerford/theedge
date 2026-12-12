"""
scripts/sync_league_players.py

Season stat lines for every player in a league, for the Leaders tab of the league dashboards.

OWNER / SINGLE WRITER of public.league_player_season and public.league_team_season
(scripts/sql/create_league_player_season_gcp.sql). Nothing else writes those tables. Read by src/lib/league-landscape/players.ts.

Sources (all verified live 2026-12-08, field names from the responses):
  - MLB Stats API  /stats?stats=season&group=hitting|pitching&playerPool=all|qualified&sportId=S[&leagueIds=L]
      every level. `qualified` marks MLB's own rate-stat qualifiers (3.1 PA / 1 IP per team game).
  - Baseball Savant /leaderboard/custom?type=batter|pitcher&min=1&selections=...&csv=true
      MLB only (xBA, xSLG, xwOBA, xERA, exit velocity, barrel %, hard-hit %, whiff %, chase %, sprint speed,
      fastball velocity). Savant's percentages are stored as fractions (26.1 -> 0.261).
Computed here, deterministic, from the league's own season totals (no outside constants; never FanGraphs):
  - K%, BB%, K-BB%, ISO
  - age: season age = age on June 30 of the season (Baseball-Reference's convention), from /people birthDate.
    The Stats API's own `age` field is not used: it is not documented as season age.
  - club rows: per-club player lines (/stats?...&teamId=), so a traded player counts only where he played.
    bat_age = PA-weighted hitter age, pit_age = IP-weighted pitcher age; W-L from /standings.
  - FIP = (13*HR + 3*(BB+HBP) - 2*K) / IP + c, with c = league ERA - league (13*HR + 3*(BB+HBP) - 2*K) / IP,
    taken over every pitcher in that league-season. c is stored on each row as fip_c (the "Show Math" input).

Runs after the nightly game sync (no dependency on its tables). A league-season is replaced whole in one
transaction. Prints a 5-row sample and waits 10 seconds before writing unless --yes.

Usage:
  venv-xsit/bin/python scripts/sync_league_players.py --league mlb --season 2026 [--dry-run] [--yes]
"""
from __future__ import annotations

import argparse
import csv
import io
import json
import sys
import time
from pathlib import Path
from typing import Optional

sys.path.insert(0, str(Path(__file__).resolve().parent))
from sync_league_landscape import API, LEAGUES, connect, get_json, insert, num, to_int, _session  # noqa: E402

SAVANT = "https://baseballsavant.mlb.com/leaderboard/custom"
SAVANT_FIELDS = ("pa,xba,xslg,xwoba,xera,exit_velocity_avg,barrel_batted_rate,hard_hit_percent,"
                 "whiff_percent,oz_swing_percent,sprint_speed,fastball_avg_speed")
# Savant column -> our key; True = a percentage to turn into a fraction
SAVANT_MAP = {
    "xba": ("xba", False), "xslg": ("xslg", False), "xwoba": ("xwoba", False), "xera": ("xera", False),
    "exit_velocity_avg": ("ev", False), "barrel_batted_rate": ("brl", True), "hard_hit_percent": ("hh", True),
    "whiff_percent": ("whiff", True), "oz_swing_percent": ("chase", True), "sprint_speed": ("sprint", False),
    "fastball_avg_speed": ("velo", False),
}

HIT_KEYS = {  # ours -> Stats API
    "g": "gamesPlayed", "pa": "plateAppearances", "ab": "atBats", "h": "hits", "d": "doubles", "t": "triples",
    "hr": "homeRuns", "r": "runs", "rbi": "rbi", "bb": "baseOnBalls", "ibb": "intentionalWalks", "so": "strikeOuts",
    "hbp": "hitByPitch", "sf": "sacFlies", "sb": "stolenBases", "cs": "caughtStealing", "tb": "totalBases",
    "avg": "avg", "obp": "obp", "slg": "slg", "ops": "ops", "babip": "babip",
}
PIT_KEYS = {
    "g": "gamesPitched", "gs": "gamesStarted", "w": "wins", "l": "losses", "sv": "saves", "hld": "holds",
    "outs": "outs", "bf": "battersFaced", "h": "hits", "r": "runs", "er": "earnedRuns", "hr": "homeRuns",
    "bb": "baseOnBalls", "hbp": "hitBatsmen", "so": "strikeOuts", "np": "numberOfPitches",
    "era": "era", "whip": "whip", "avg": "avg",
}


def stat_rows(league_key: str, season: int, group: str, pool: str) -> list[dict]:
    cfg = LEAGUES[league_key]
    params = {"stats": "season", "group": group, "season": season, "sportId": cfg["sport_id"],
              "playerPool": pool, "limit": 5000}
    if league_key != "mlb":
        params["leagueIds"] = ",".join(map(str, cfg["league_ids"]))
    data = get_json(f"{API}/stats", params) or {}
    splits = ((data.get("stats") or [{}])[0]).get("splits", [])
    # Keep only clubs of this league (AFL shares sportId 17 with every winter league).
    return [s for s in splits if (s.get("league") or {}).get("id") in cfg["league_ids"] or league_key == "mlb"]


def savant(season: int, kind: str) -> dict[int, dict]:
    time.sleep(0.6)
    try:
        r = _session.get(SAVANT, params={"year": season, "type": kind, "filter": "", "min": 1,
                                         "selections": SAVANT_FIELDS, "chart": "false", "csv": "true"}, timeout=60)
        r.raise_for_status()
    except Exception as e:  # noqa: BLE001
        print(f"  [savant] {kind} {season} failed: {e}")
        return {}
    text = r.content.decode("utf-8-sig")          # Savant CSVs carry a BOM (CLAUDE.md §4)
    out: dict[int, dict] = {}
    for row in csv.DictReader(io.StringIO(text)):
        pid = to_int(row.get("player_id"))
        if pid is None:
            continue
        vals = {}
        for col, (key, is_pct) in SAVANT_MAP.items():
            v = num(row.get(col))
            if v is not None:
                vals[key] = round(v / 100, 4) if is_pct else v
        out[pid] = vals
    return out


def birth_dates(ids: list[int]) -> dict[int, str]:
    out: dict[int, str] = {}
    for i in range(0, len(ids), 150):
        data = get_json(f"{API}/people", {"personIds": ",".join(map(str, ids[i:i + 150]))}) or {}
        for p in data.get("people", []):
            if p.get("birthDate"):
                out[p["id"]] = p["birthDate"]
    return out


def season_age(birth: Optional[str], season: int) -> Optional[float]:
    if not birth:
        return None
    y, m, d = (int(x) for x in birth[:10].split("-"))
    return float(season - y - (1 if (m, d) > (6, 30) else 0))


def league_teams(league_key: str, season: int) -> dict[int, str]:
    cfg = LEAGUES[league_key]
    data = get_json(f"{API}/teams", {"sportId": cfg["sport_id"], "season": season}) or {}
    return {t["id"]: t["name"] for t in data.get("teams", []) if (t.get("league") or {}).get("id") in cfg["league_ids"]}


def team_rows(league_key: str, season: int, ages: dict[int, Optional[float]]) -> list[dict]:
    cfg = LEAGUES[league_key]
    teams = league_teams(league_key, season)
    wl: dict[int, tuple[int, int]] = {}
    for lid in cfg["league_ids"]:
        d = get_json(f"{API}/standings", {"leagueId": lid, "season": season, "standingsTypes": "regularSeason"}) or {}
        for rec in d.get("records", []):
            for t in rec.get("teamRecords", []):
                wl[t["team"]["id"]] = (t.get("wins") or 0, t.get("losses") or 0)
    out = []
    for tid, name in sorted(teams.items()):
        agg = {"pa": 0.0, "pa_aged": 0.0, "bat_age_sum": 0.0, "outs": 0.0, "outs_aged": 0.0, "pit_age_sum": 0.0}
        for group in ("hitting", "pitching"):
            d = get_json(f"{API}/stats", {"stats": "season", "group": group, "season": season, "sportId": cfg["sport_id"],
                                           "teamId": tid, "playerPool": "all", "limit": 500}) or {}
            for sp in ((d.get("stats") or [{}])[0]).get("splits", []):
                if (sp.get("team") or {}).get("id") != tid:
                    continue
                age = ages.get(sp["player"]["id"])
                if group == "hitting":
                    w = num(sp["stat"].get("plateAppearances")) or 0
                    agg["pa"] += w
                    if age is not None:
                        agg["pa_aged"] += w; agg["bat_age_sum"] += w * age
                else:
                    w = num(sp["stat"].get("outs")) or 0
                    agg["outs"] += w
                    if age is not None:
                        agg["outs_aged"] += w; agg["pit_age_sum"] += w * age
        if agg["pa"] <= 0:
            continue
        w_, l_ = wl.get(tid, (0, 0))
        st = {"pa": agg["pa"], "outs": agg["outs"], "w": w_, "l": l_,
              "win_pct": round(w_ / (w_ + l_), 4) if w_ + l_ else None,
              "bat_age": round(agg["bat_age_sum"] / agg["pa_aged"], 2) if agg["pa_aged"] else None,
              "pit_age": round(agg["pit_age_sum"] / agg["outs_aged"], 2) if agg["outs_aged"] else None,
              "aged_share": round((agg["pa_aged"] + agg["outs_aged"]) / max(agg["pa"] + agg["outs"], 1), 4)}
        out.append({"league_key": league_key, "season": season, "team_id": tid, "name": name, "stats": st})
    print(f"  [team_rows] {league_key} {season}: {len(out)} clubs")
    return out


def ip_of(outs: Optional[float]) -> float:
    return (outs or 0) / 3.0


def build(league_key: str, season: int) -> list[dict]:
    rows: list[dict] = []
    for group, keys in (("hitting", HIT_KEYS), ("pitching", PIT_KEYS)):
        all_splits = stat_rows(league_key, season, group, "all")
        qualified = {s["player"]["id"] for s in stat_rows(league_key, season, group, "qualified")}
        sv = savant(season, "batter" if group == "hitting" else "pitcher") if league_key == "mlb" else {}

        # A traded player can come back as one combined line (no team) plus per-club lines: keep the line
        # with the most PA / batters faced, which is the season total.
        best: dict[int, dict] = {}
        size_key = "plateAppearances" if group == "hitting" else "battersFaced"
        for s in all_splits:
            pid = s["player"]["id"]
            if pid not in best or (to_int(s["stat"].get(size_key)) or 0) > (to_int(best[pid]["stat"].get(size_key)) or 0):
                best[pid] = s

        built = []
        for pid, s in best.items():
            st = s["stat"]
            vals = {k: num(st.get(api)) for k, api in keys.items()}
            vals = {k: v for k, v in vals.items() if v is not None}
            if group == "hitting":
                pa = vals.get("pa") or 0
                if pa <= 0:
                    continue
                vals["kPct"] = round((vals.get("so") or 0) / pa, 4)
                vals["bbPct"] = round((vals.get("bb") or 0) / pa, 4)
                if "slg" in vals and "avg" in vals:
                    vals["iso"] = round(vals["slg"] - vals["avg"], 3)
            else:
                bf = vals.get("bf") or 0
                if bf <= 0:
                    continue
                vals["kPct"] = round((vals.get("so") or 0) / bf, 4)
                vals["bbPct"] = round((vals.get("bb") or 0) / bf, 4)
                vals["kbb"] = round(vals["kPct"] - vals["bbPct"], 4)
            vals.update(sv.get(pid, {}))
            team = s.get("team") or {}
            built.append({
                "league_key": league_key, "season": season, "grp": group, "player_id": pid,
                "name": s["player"].get("fullName") or str(pid),
                "team_id": team.get("id"), "team_count": to_int(s.get("numTeams")) or 1,
                "position": (s.get("position") or {}).get("abbreviation"),
                "qualified": pid in qualified, "stats": vals,
            })

        if group == "pitching" and built:
            # League FIP constant from every pitcher in this league-season.
            tot = {k: sum(r["stats"].get(k) or 0 for r in built) for k in ("outs", "er", "hr", "bb", "hbp", "so")}
            lg_ip = ip_of(tot["outs"])
            if lg_ip > 0:
                lg_era = 9 * tot["er"] / lg_ip
                c = lg_era - (13 * tot["hr"] + 3 * (tot["bb"] + tot["hbp"]) - 2 * tot["so"]) / lg_ip
                for r in built:
                    st = r["stats"]
                    ip = ip_of(st.get("outs"))
                    st["ip"] = round(ip, 3)
                    st["fip_c"] = round(c, 3)
                    if ip > 0:
                        st["fip"] = round((13 * (st.get("hr") or 0) + 3 * ((st.get("bb") or 0) + (st.get("hbp") or 0))
                                           - 2 * (st.get("so") or 0)) / ip + c, 2)
                print(f"  [build] {league_key} {season} league ERA {lg_era:.2f}, FIP constant {c:.3f} over {lg_ip:.0f} IP")
        print(f"  [build] {league_key} {season} {group}: {len(built)} players, {sum(r['qualified'] for r in built)} qualified,"
              f" {sum(1 for r in built if 'xwoba' in r['stats'])} with Savant stats")
        rows.extend(built)

    births = birth_dates(sorted({r["player_id"] for r in rows}))
    ages: dict[int, Optional[float]] = {}
    for r in rows:
        a = season_age(births.get(r["player_id"]), season)
        ages[r["player_id"]] = a
        if a is not None:
            r["stats"]["age"] = a
    print(f"  [build] {league_key} {season}: season age for {sum(a is not None for a in ages.values())} of {len(ages)} players")
    TEAM_ROWS.extend(team_rows(league_key, season, ages))
    return rows


TEAM_ROWS: list[dict] = []


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--league", default="mlb", help="comma list: mlb,aaa,aa,higha,fsl,afl")
    ap.add_argument("--season", type=int, required=True)
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--yes", action="store_true", help="skip the 10-second abort window")
    a = ap.parse_args()

    leagues = [x.strip() for x in a.league.split(",") if x.strip()]
    for lk in leagues:
        if lk not in LEAGUES:
            sys.exit(f"[main] unknown league {lk}")

    rows: list[dict] = []
    for lk in leagues:
        if a.season < LEAGUES[lk].get("min_season", 0):
            print(f"  [main] {lk} {a.season}: before min_season, skipped")
            continue
        rows.extend(build(lk, a.season))

    print("[main] club sample:")
    for t in TEAM_ROWS[:5]:
        print("    ", t)
    print("[main] sample:")
    for r in rows[:5]:
        print("    ", {k: (v if k != "stats" else dict(list(v.items())[:8])) for k, v in r.items()})
    if a.dry_run or not rows:
        print("[main] dry run / nothing to write")
        return
    if not a.yes:
        print("[main] writing in 10 seconds (Ctrl-C to abort)")
        time.sleep(10)

    conn = connect()
    with conn, conn.cursor() as cur:
        for lk in {r["league_key"] for r in rows}:
            cur.execute("DELETE FROM public.league_player_season WHERE league_key = %s AND season = %s", (lk, a.season))
            cur.execute("DELETE FROM public.league_team_season WHERE league_key = %s AND season = %s", (lk, a.season))
        for r in rows:
            r["stats"] = json.dumps(r["stats"])
        insert(cur, "league_player_season", rows)
        for t in TEAM_ROWS:
            t["stats"] = json.dumps(t["stats"])
        insert(cur, "league_team_season", TEAM_ROWS)
    conn.close()
    print(f"[main] wrote {len(rows)} player rows, {len(TEAM_ROWS)} club rows")


if __name__ == "__main__":
    main()
