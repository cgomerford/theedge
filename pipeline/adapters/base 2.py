"""
pipeline/adapters/base.py

The normalized types every baseball data adapter returns, and the BaseballDataAdapter interface (CLAUDE.md 10.2).
Tables, schemas and pages depend only on these shapes, never on a provider's field names.
Python 3.9 compatible.
"""
from __future__ import annotations

from dataclasses import dataclass, field
from datetime import date
from typing import Dict, Iterable, List, Optional

try:
    from typing import Protocol
except ImportError:  # pragma: no cover
    Protocol = object  # type: ignore


@dataclass
class ScheduledGame:
    game_pk: int
    game_date: date
    final: bool


@dataclass
class PitchingAppearance:
    """One pitcher's outing for one club in one game, in pitching order."""
    seq: int                      # 0 = the club's first pitcher
    player_id: int
    name: str
    is_start: bool
    inn: int                      # inning of his first pitch
    outs_in: int                  # outs when he came in
    margin: int                   # club runs minus opponent runs when he came in
    hand: str                     # 'L' / 'R'
    faced: List[int] = field(default_factory=list)       # batter ids of the first (up to) 3 batters he faced
    faced_sides: str = ''                                 # their batting side in those plate appearances, e.g. 'LLR'
    ir: int = 0; irs: int = 0
    r: int = 0; er: int = 0; outs: int = 0; h: int = 0; bb: int = 0; k: int = 0; bf: int = 0
    w: int = 0; l: int = 0; sv: int = 0; hld: int = 0; bs: int = 0
    pitches: Optional[int] = None


@dataclass
class PlateAppearance:
    """One plate appearance, from the pitching club's side."""
    ab: int                       # Savant at_bat_number (MLB Stats API atBatIndex + 1)
    team: str                     # pitching club
    team_id: int
    pitcher: int
    batter: int
    inning: int
    outs_before: int
    bases: int                    # 1 = first, 2 = second, 4 = third (sum) before the plate appearance
    margin: int                   # pitching club runs minus batting club runs before it
    spot: Optional[int]           # batter's lineup spot 1-9
    stand: str
    p_throws: str
    event: Optional[str]
    runs: int                     # runs that scored on the play


@dataclass
class ClubPitchingLog:
    team: str                     # club abbreviation
    team_id: int
    opp: str
    runs: int
    opp_runs: int
    opp_lineup: List[int]         # opponent's 9 starters, batting order
    appearances: List[PitchingAppearance]


@dataclass
class GamePitchingLog:
    game_pk: int
    game_date: date
    clubs: List[ClubPitchingLog]
    pas: List[PlateAppearance] = field(default_factory=list)


@dataclass
class Person:
    player_id: int
    name: str
    primary_pos: Optional[str]
    throws: Optional[str]
    bats: Optional[str]           # 'L' / 'R' / 'S'


class BaseballDataAdapter(Protocol):
    def regular_season_games(self, season: int, start: date, end: date) -> List[ScheduledGame]: ...
    def game_pitching_log(self, game_pk: int, game_date: date) -> GamePitchingLog: ...
    def people(self, ids: Iterable[int]) -> Dict[int, Person]: ...
