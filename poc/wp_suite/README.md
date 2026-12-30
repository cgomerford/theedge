# Edge WP Suite: proof of concept

How teams travelled through in-game win probability (WP) over a regular season: who controlled games, who held leads, who fought back, and how often a team's win probability matched what actually happened.

Everything here is a throwaway proof of concept. No site code was changed. Standard library only (no pandas), so it runs on any `python3`.

## Run it

```bash
cd poc/wp_suite
python3 fetch.py 2025          # ~25 min: schedule, teams, every game's winProbability (cached, 2 requests/sec)
python3 metrics.py 2025        # seconds: tables, metrics, out/2025/*.json, out/2025/validation.txt
python3 fetch.py 2026 && python3 metrics.py 2026
python3 -m http.server 8765    # then open http://localhost:8765/mockup.html?season=2025  (or 2026)
./gen_cards.sh 2025            # 31 share images (1600x900): out/2025/cards/league.png and one per club
```

Reruns never refetch: raw responses are cached in `cache/{season}/{gamePk}.json`. A game that fails is logged to `out/{season}/fetch_errors.log` and skipped; nothing is filled in.

## Files

| File | What it is |
|---|---|
| `fetch.py` | Verified endpoints only (see below). Throttled to 2 requests/sec. |
| `metrics.py` | Builds states, computes every metric, validates, exports JSON. |
| `mockup.html` | The single-page mockup (Plotly from jsDelivr, Red Hat Display). `?season=2025` or `2026`. |
| `cards.html`, `gen_cards.sh` | Share cards for X: `?card=league` and `?card=team&team=LAD`. |
| `out/{season}/` | `team_season.json`, `team_games.json`, `calibration.json`, `game_curves/`, `validation.txt`, `cards/` |

## Data (verified with curl, 2026-12-16)

- Schedule: `GET /api/v1/schedule?sportId=1&season=YYYY&gameType=R`. Games live at `dates[].games[]` with `gamePk`, `officialDate`, `status.detailedState`, `teams.{home,away}.team.id` and `.score`. The same game can be listed twice (suspended and resumed), so game ids are de-duplicated: 2025 has exactly 2,430 unique games and every club has 162.
- Win probability: `GET /api/v1/game/{gamePk}/winProbability`, a list of plays. `homeTeamWinProbability` is on a 0 to 100 scale and is the value **after** each play; the last play is exactly 0 or 100. The value before a play is `homeTeamWinProbability - homeTeamWinProbabilityAdded`, which is exactly 50.0 for the first play of every game. `count.outs` is the outs after the play. `leverageIndex` is present on every play except the first.
- Trimmed query: `fields=atBatIndex,about,halfInning,isTopInning,inning,count,outs,result,event,eventType,description,awayScore,homeScore,isOut,homeTeamWinProbability,awayTeamWinProbability,homeTeamWinProbabilityAdded,leverageIndex` cuts a game from about 993 KB to about 25 KB with identical values.
- Elements are plays, not strictly plate appearances (a caught stealing or wild pitch can be its own element), and the feed leaves out some events (a stolen base that is not an out). About 3% of consecutive plays do not chain exactly (the next play's "before" does not equal the last play's "after"). **States are therefore built from the "after" series only**; "added" is never used to rebuild a state.

## Metric definitions

**States and time.** State k is the win probability after play k (state 0 is the game start, 50%). Time is outs: a state's weight is the outs recorded by the next play. When the home team leads after the top of the 9th (or later), the bottom half is never played, and the 3 outs are credited to the home team at 100%. The terminal 0/100 state has no weight (a walk-off ends mid-inning).

**Per game, then averaged.** Every share is computed inside one game, then averaged over the team's games, so long games do not dominate.

| Metric | Formula |
|---|---|
| Edge Time ET50/60/75/90 | out-weighted share of the game with WP >= x |
| Pressure Time PT40/25/10 | out-weighted share with WP <= x |
| Bands | <10, 10-25, 25-40, 40-60, 60-75, 75-90, >=90 (lower bound inclusive, sums to 1) |
| Mean Control | out-weighted mean WP |
| Grip 75/90 | games that first reached >= x (terminal state excluded); wins; Expected = sum of WP at the first crossing / 100; Hold Edge = wins - Expected |
| Fightback 25/10 | the same, first falling to <= x |
| Slip 75/90 | games that reached >= x and lost |
| Flips | crossings of 50% per game (an exact 50 keeps the previous side) |
| Swing | sum of absolute WP change per game; Max Swing is the largest single play |
| Edge Luck (wins) | Hold Edge 75 + Fightback Edge 25 |
| Luck vs Control | wins minus the OLS line wins ~ Mean Control across the 30 clubs |
| Pythagorean | W = G x RS^1.83 / (RS^1.83 + RA^1.83); residual = wins - W |
| Checkpoint | the team's WP entering the top of inning N (the state before that half's first play), for N = 4, 6, 7, 8, 9 |
| Wins the position said | sum of the checkpoint WP / 100 over the games that reached that inning |

## Validation (2025, from `out/2025/validation.txt`)

- 2,430 of 2,430 games parsed, zero warnings; every game has exactly one winner; each club has 162 games.
- Calibration: states at 90-100% won 97.8% of the time, 80-90% won 89.0%, 0-10% won 2.9% (home view). Pooled by club, checkpoint bins track the diagonal closely.
- Mean Control against run differential: r = 0.986. ET50: r = 0.957. Mean Control against wins: r = 0.913.
- League-wide Hold Edge 75 and Fightback Edge 25 cancel exactly (+75.2 and -75.2): every game where one club first crossed 75% had the other first crossing 25%.
- Score-based comeback wins (won after trailing at any point): TOR 49, LAD 48. This matches the expected numbers.
- Edge Luck against the Pythagorean residual: r = 0.36, so the two measures overlap but are not the same thing.

## Results by season

| | 2025 | 2026 |
|---|---|---|
| Games parsed / warnings | 2,430 of 2,430 / 0 | 2,429 of 2,429 / 0 (one cancelled game: NYY and BAL have 161) |
| Every game has exactly one winner | yes | yes |
| States at 90-100% won (home view) | 97.8% | 97.5% |
| States at 80-90% won | 89.0% | 86.5% |
| Clubs first reaching 75% won (league) | 82.0% (said 79.4%) | 81.2% (said 79.5%) |
| Clubs first reaching 90% won (league) | 94.3% (said 92.1%) | 93.2% (said 92.1%) |
| Clubs first falling to 25% won (league) | 18.0% (said 20.6%) | 18.8% (said 20.5%) |
| Average gap, club wins vs 7th-inning position | 4.3 wins | 5.6 wins |
| Most above their 7th-inning position | SD +9.1, PHI +8.3, SEA +8.0 | MIL +10.6, SD +10.4, ATL +9.4 |
| Furthest below | CWS -13.5, MIN -9.9, COL -7.2 | LAA -16.4, SF -12.9, DET -10.6 |
| Mean Control vs run differential | r = 0.986 | r = 0.931 |
| Hold Edge 75 + Fightback Edge 25, league total | 0.0 (+75.2 / -75.2) | 0.0 (+50.6 / -50.6) |

The Toronto 49 and Dodgers 48 comeback-win check is a 2025 figure; 2026 gives TOR 34 and LAD 45 and has no target to compare to.

In both seasons the league as a whole did slightly better than win probability said once a club reached 75% or 90%, and slightly worse than it said after falling to 10% or 25%. That is the usual pattern for a model that does not know the two clubs, and the gaps are under 3 points.

## Known caveats

1. **The model is team-neutral.** MLB win probability knows the score, inning, outs and runners, not the two clubs, and it starts every game at 50%. Home teams win about 54% of the time, so home-view calibration near the middle sits a little above the diagonal; the share cards pool both sides to remove that.
2. **After, not before.** WP is recorded after each play; the first play's "before" is derived (exactly 50.0).
3. **Extra innings** are counted (every out), with per-game shares so they do not dominate. Rain-shortened and suspended games are kept when the schedule lists them as Final or Completed Early.
4. **Thin samples.** Conversion rates with fewer than 10 games show a dash or a "thin" tag. States inside one game are correlated, so the calibration error bars are narrower than the truth.
5. **Luck does not repeat.** A club's gap between wins and its game states is a description of one season, not a skill, and not a forecast.
6. **Checkpoint bins are clumpy.** Entering the 7th, win probability sits in clusters by run difference (about 2-3% in a 3-run hole, about 50% tied, about 98% up 3), so the 10-point bins for 20-30, 40-50 and 70-80 are empty. Pooling both clubs also forces the tied point to exactly 50%. The cards and charts say "Entering the 7th" and use the club-level totals, which are not affected.
7. **Exact-boundary rule.** Bands are lower-bound inclusive while Pressure Time uses <=; at exactly 25.0% the two differ. Rare.
8. 2026 is the most recent complete season in the feed; both seasons use the same code path.

## Productionising (proposal, for approval)

House rules apply: Cloud SQL is the system of record, a single writer per table, and the page reads cached rows.

**Tables (Cloud SQL, written only by `scripts/compute_wp_suite.py`):**

```sql
wp_games(season int, game_pk int primary key, game_date date, home_id int, away_id int, home_runs int, away_runs int, status text);
wp_states(game_pk int, seq int, inning int, half text, outs_before int, outs_after int, home_wp numeric(5,2), li numeric(5,2), outs_weight int, primary key (game_pk, seq));
wp_team_games(season int, team_id int, game_pk int, is_home bool, won bool, control numeric, et50 numeric, et75 numeric, et90 numeric, pt25 numeric,
              min_wp numeric, max_wp numeric, flips int, swing numeric, x75 numeric, x90 numeric, x25 numeric, x10 numeric, wp_cp4 numeric, wp_cp7 numeric, wp_cp9 numeric, primary key (team_id, game_pk));
wp_team_season(season int, team_id int, payload jsonb, primary key (season, team_id));   -- the team_season.json shape
wp_league_calibration(season int, kind text, bin_lo int, n int, wins int, primary key (season, kind, bin_lo));
```

**Cron (GitHub Actions, nightly, after the day's games are final):** `fetch` only games not already in `wp_games` (the cache becomes the table), then recompute the season rows. Depends on nothing else; run after the box scores settle (about 08:00 UTC). Python script rules apply: print a 5-row sample and give an abort window before the upsert. Check both `vercel.json` and `.github/workflows/` before adding it.

**Charts:**

| Chart | Port |
|---|---|
| Calibration, wins vs position, conversion ladder, time in band, control vs wins | Recharts (scatter with error bars, composed chart, grouped bars, stacked bars) |
| Grip and fightback table with sparklines | plain table plus tiny Recharts line (or inline SVG) |
| Game drill-down (band shading, flip dots, half-inning ticks) | Recharts with reference areas and lines; use a custom ticks array |
| Share cards | already plain SVG: port as a server-rendered image route (Satori) with the Red Hat static fonts, as the postgame cards do |

No Plotly or D3 is needed in the port. Copy rule for anything shipped: "win probability", "position", "reads" only.
