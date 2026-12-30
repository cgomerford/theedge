"""
pipeline/adapters/mlb_stats_api.py

BaseballDataAdapter over the free MLB Stats API (statsapi.mlb.com, no auth). Field names verified against live responses on 2026-12-10
(boxscore: teams.<side>.pitchers order, players.ID<id>.stats.pitching incl. inheritedRunners / inheritedRunnersScored / holds / blownSaves,
battingOrder; playByPlay: allPlays[].about.inning / halfInning, matchup.pitcher / pitchHand / batter / batSide, result.homeScore / awayScore,
count.outs; people: primaryPosition, pitchHand, batSide).

The API refuses bursts from one process (ECONNRESET, CLAUDE.md 4), so every request goes through one semaphore of MAX_CONCURRENT = 6
with retries. Python 3.9 compatible.
"""
from __future__ import annotations

import json
import threading
import time
import urllib.request
from datetime import date
from typing import Dict, Iterable, List, Optional

from .base import ClubPitchingLog, GamePitchingLog, PitchingAppearance, Person, PlateAppearance, ScheduledGame

BASE = "https://statsapi.mlb.com/api/v1"
MAX_CONCURRENT = 6
_gate = threading.BoundedSemaphore(MAX_CONCURRENT)


def _get(url: str, tries: int = 5) -> dict:
    err: Optional[Exception] = None
    for i in range(tries):
        try:
            with _gate:
                req = urllib.request.Request(url, headers={"User-Agent": "x9lab-pipeline"})
                with urllib.request.urlopen(req, timeout=40) as r:
                    return json.load(r)
        except Exception as e:  # network blips and 5xx: back off and retry
            err = e
            time.sleep(1 + 2 * i)
    raise RuntimeError(f"[mlb_stats_api] {url} failed after {tries} tries: {err}")


class MlbStatsApiAdapter:
    def regular_season_games(self, season: int, start: date, end: date) -> List[ScheduledGame]:
        j = _get(f"{BASE}/schedule?sportId=1&gameType=R&season={season}&startDate={start.isoformat()}&endDate={end.isoformat()}")
        seen: Dict[int, ScheduledGame] = {}
        for d in j.get("dates", []):
            for g in d.get("games", []):
                if g.get("gameType") != "R":
                    continue
                seen[g["gamePk"]] = ScheduledGame(g["gamePk"], date.fromisoformat(g["officialDate"]), g["status"]["abstractGameState"] == "Final")
        return sorted(seen.values(), key=lambda s: (s.game_date, s.game_pk))

    def game_pitching_log(self, game_pk: int, game_date: date) -> GamePitchingLog:
        box = _get(f"{BASE}/game/{game_pk}/boxscore")
        pbp = _get(f"{BASE}/game/{game_pk}/playByPlay")
        plays = pbp.get("allPlays", [])
        clubs = []
        for side in ("home", "away"):
            other = "away" if side == "home" else "home"
            half = "top" if side == "home" else "bottom"   # a club pitches in the other club's half-inning
            entry: Dict[int, dict] = {}
            faced: Dict[int, List[tuple]] = {}
            for i, p in enumerate(plays):
                if p["about"]["halfInning"] != half:
                    continue
                m = p["matchup"]
                pid = m["pitcher"]["id"]
                lst = faced.setdefault(pid, [])
                if len(lst) < 3:
                    lst.append((m["batter"]["id"], m.get("batSide", {}).get("code", "")))
                if pid in entry:
                    continue
                prev = plays[i - 1] if i else None
                hs = prev["result"].get("homeScore", 0) if prev else 0
                as_ = prev["result"].get("awayScore", 0) if prev else 0
                same_half = prev is not None and prev["about"]["inning"] == p["about"]["inning"] and prev["about"]["halfInning"] == half
                outs_in = prev["count"]["outs"] if same_half and prev["count"]["outs"] < 3 else 0
                entry[pid] = dict(inn=p["about"]["inning"], outs_in=outs_in,
                                  margin=(hs - as_) if side == "home" else (as_ - hs), hand=m.get("pitchHand", {}).get("code", ""))
            t, o = box["teams"][side], box["teams"][other]
            apps = []
            for seq, pid in enumerate(t.get("pitchers", [])):
                e = entry.get(pid)
                if not e:          # listed but never threw a pitch to a batter in our play log: skip rather than invent an entry
                    continue
                pl = t["players"][f"ID{pid}"]
                s = pl.get("stats", {}).get("pitching", {})
                f = faced.get(pid, [])
                apps.append(PitchingAppearance(
                    seq=len(apps), player_id=pid, name=pl["person"]["fullName"], is_start=bool(s.get("gamesStarted", 0)),
                    inn=e["inn"], outs_in=e["outs_in"], margin=e["margin"], hand=e["hand"],
                    faced=[b for b, _ in f], faced_sides="".join(sd for _, sd in f),
                    ir=s.get("inheritedRunners", 0), irs=s.get("inheritedRunnersScored", 0),
                    r=s.get("runs", 0), er=s.get("earnedRuns", 0), outs=s.get("outs", 0), h=s.get("hits", 0),
                    bb=s.get("baseOnBalls", 0), k=s.get("strikeOuts", 0), bf=s.get("battersFaced", 0),
                    w=s.get("wins", 0), l=s.get("losses", 0), sv=s.get("saves", 0), hld=s.get("holds", 0), bs=s.get("blownSaves", 0),
                    pitches=s.get("numberOfPitches")))
            clubs.append(ClubPitchingLog(
                team=t["team"]["abbreviation"], team_id=t["team"]["id"], opp=o["team"]["abbreviation"],
                runs=t["teamStats"]["batting"]["runs"], opp_runs=o["teamStats"]["batting"]["runs"],
                opp_lineup=list(o.get("battingOrder", []))[:9], appearances=apps))
        return GamePitchingLog(game_pk, game_date, clubs, self._plate_appearances(box, plays))

    @staticmethod
    def _plate_appearances(box: dict, plays: List[dict]) -> List[PlateAppearance]:
        """Every plate appearance with the state BEFORE it: outs and runners from the previous play in the same half-inning (matchup.postOnFirst /
        postOnSecond / postOnThird are present only when a runner is on), the score from the previous play, the batter's lineup spot from the box score."""
        spot: Dict[int, int] = {}
        club = {}
        for side in ("home", "away"):
            t = box["teams"][side]
            club[side] = (t["team"]["abbreviation"], t["team"]["id"])
            for key, pl in t.get("players", {}).items():
                bo = pl.get("battingOrder")
                if bo and str(bo).isdigit():
                    spot[pl["person"]["id"]] = int(bo) // 100
        out: List[PlateAppearance] = []
        for i, p in enumerate(plays):
            if p.get("result", {}).get("type") != "atBat":
                continue
            ab_, half, inn = p["about"]["atBatIndex"] + 1, p["about"]["halfInning"], p["about"]["inning"]
            prev = plays[i - 1] if i else None
            same = prev is not None and prev["about"]["inning"] == inn and prev["about"]["halfInning"] == half and prev["count"]["outs"] < 3
            bases = 0
            if same:
                pm = prev["matchup"]
                bases = (1 if pm.get("postOnFirst") else 0) + (2 if pm.get("postOnSecond") else 0) + (4 if pm.get("postOnThird") else 0)
            hs = prev["result"].get("homeScore", 0) if prev else 0
            as_ = prev["result"].get("awayScore", 0) if prev else 0
            pitching = "home" if half == "top" else "away"
            team, team_id = club[pitching]
            m = p["matchup"]
            after_h, after_a = p["result"].get("homeScore", hs), p["result"].get("awayScore", as_)
            out.append(PlateAppearance(
                ab=ab_, team=team, team_id=team_id, pitcher=m["pitcher"]["id"], batter=m["batter"]["id"], inning=inn,
                outs_before=prev["count"]["outs"] if same else 0, bases=bases,
                margin=(hs - as_) if pitching == "home" else (as_ - hs), spot=spot.get(m["batter"]["id"]),
                stand=m.get("batSide", {}).get("code", ""), p_throws=m.get("pitchHand", {}).get("code", ""),
                event=p["result"].get("eventType"), runs=max(0, (after_h - hs) + (after_a - as_))))
        return out

    def people(self, ids: Iterable[int]) -> Dict[int, Person]:
        ids = sorted(set(ids))
        out: Dict[int, Person] = {}
        for i in range(0, len(ids), 150):
            j = _get(f"{BASE}/people?personIds=" + ",".join(map(str, ids[i:i + 150])))
            for p in j.get("people", []):
                out[p["id"]] = Person(p["id"], p.get("fullName", str(p["id"])), p.get("primaryPosition", {}).get("abbreviation"),
                                      p.get("pitchHand", {}).get("code"), p.get("batSide", {}).get("code"))
        return out
