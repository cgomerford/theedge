# Shape Lab v2: data sources (Phase 1)

Verified 2026-11-22 with live requests (curl, then pandas on the saved responses). Every field name below was seen in a live response. Nothing is taken from docs or memory.

## 1. Sources

| Need | Source | Exact URL (as tested) | Verified field names | Seasons verified | Refresh | Notes |
|---|---|---|---|---|---|---|
| Pitch-level tracking, outcome, count, run value, xwOBA, arm angle | Baseball Savant Statcast Search CSV | `https://baseballsavant.mlb.com/statcast_search/csv?all=true&type=details&game_date_gt=YYYY-MM-DD&game_date_lt=YYYY-MM-DD&hfGT=R%7C&player_type=pitcher` | `pitch_type` `pitch_name` `game_date` `game_pk` `at_bat_number` `pitch_number` `pitcher` `batter` `stand` `p_throws` `balls` `strikes` `outs_when_up` `on_1b` `on_2b` `on_3b` `description` `events` `type` `zone` `release_speed` `effective_speed` `release_pos_x` `release_pos_y` `release_pos_z` `release_extension` `release_spin_rate` `spin_axis` `pfx_x` `pfx_z` `plate_x` `plate_z` `sz_top` `sz_bot` `vx0` `vy0` `vz0` `ax` `ay` `az` `arm_angle` `delta_run_exp` `delta_pitcher_run_exp` `estimated_woba_using_speedangle` `woba_value` `woba_denom` `launch_speed` `launch_angle` `bb_type` `home_team` `api_break_z_with_gravity` `api_break_x_arm` `api_break_x_batter_in` (119 columns in all) | 2025 (2026 same endpoint) | Daily, the morning after games | **`arm_angle` IS a pitch-level column** (3.6% null on the test day). The file starts with a UTF-8 BOM: read with `encoding='utf-8-sig'`. One day = 4,215 rows, 2.9 MB, 10 s. |
| Spin efficiency (active spin) | Savant Spin Direction leaderboard (it carries active spin too) | `https://baseballsavant.mlb.com/leaderboard/spin-direction-pitches?year=2025&min=100&sort=8&sortDir=desc&pitch_type=ALL&throws=&playerName=&team=&pov=Bat&csv=true` | `player_id` `api_pitch_type` `n_pitches` `active_spin` (0–1) `alan_active_spin_pct` `spin_rate` `release_speed` | 2020, 2025, 2026 | Daily during the season | **Season-level, per pitcher × pitch type, 100+ pitches only.** 1,918 rows for 2025. |
| Spin efficiency (second source) | Savant Active Spin leaderboard | `https://baseballsavant.mlb.com/leaderboard/active-spin?year=2025_spin-based&min=50&hand=&csv=true` | `entity_id` `pitch_hand` `active_spin_fourseam` `active_spin_sinker` `active_spin_cutter` `active_spin_changeup` `active_spin_splitter` `active_spin_curve` `active_spin_slider` `active_spin_sweeper` `active_spin_slurve` (percent, wide format) | 2025 | Daily | 717 pitchers, 50+ pitches. Wide format: one column per pitch. Use only to fill pitch types under 100 pitches. |
| Observed vs movement-inferred spin axis (seam-shifted wake proxy) | Same Spin Direction leaderboard | as above | `hawkeye_measured` (deg) `movement_inferred` (deg) `diff_measured_inferred` (deg) | 2020, 2025, 2026 | Daily | Season-level. **We also compute it per pitch ourselves** (formula in §3), so pitch-level models aren't limited to the 100-pitch leaderboard. |
| Arm angle (cross-check) | Savant Arm Angle leaderboard | `https://baseballsavant.mlb.com/leaderboard/pitcher-arm-angles?season=2025&team=&pitchHand=&min=q&sort=ascending&csv=true` | `pitcher` `pitcher_name` `pitch_hand` `n_pitches` `ball_angle` `release_ball_z` `relative_release_ball_x` `shoulder_z` `relative_shoulder_x` | 2025 | Daily | Not needed for modelling, since the pitch CSV has `arm_angle`. Kept as a sanity check only. |
| Park elevation, roof type | MLB Stats API venue | `https://statsapi.mlb.com/api/v1/venues/{id}?hydrate=location,fieldInfo` | `location.elevation` (feet; Coors 5190, Chase 1086) `location.azimuthAngle` `fieldInfo.roofType` (`Open` / `Retractable`) | current | Static | `roofType` is a property of the park, not the game. |
| Game temperature, roof status on the day | MLB Stats API **schedule** (one call per date range) | `https://statsapi.mlb.com/api/v1/schedule?sportId=1&startDate=...&endDate=...&gameType=R&hydrate=weather,venue(location,fieldInfo)` | `dates[].games[].gamePk` `.weather.temp` (**string**, °F) `.weather.condition` (`"Roof Closed"` seen at Globe Life, Rogers Centre, loanDepot, Daikin, Chase) `.weather.wind` `.venue.location.elevation` `.venue.fieldInfo.roofType` | 2025 | After game start | The live feed (`/api/v1.1/game/{gamePk}/feed/live` → `gameData.weather`, `gameData.venue.location.elevation`) has the same fields, but one schedule call replaces about 2,400 live-feed calls a season. Roof closed = `condition == "Roof Closed"`. |
| Player IDs, handedness | MLB Stats API people | `/api/v1/people/search?names=tarik%20skubal`, `/api/v1/people/{id}`, batch `/api/v1/people?personIds=669373,694973` | `id` `fullName` `pitchHand.code` `batSide.code` `primaryPosition.abbreviation` `active` | current | Static | Savant `pitcher` / `batter` ids are the same MLBAM ids. Handedness per pitch also comes from Savant `p_throws` and `stand`, which handles switch hitters correctly. |
| Count run values | Derived from Statcast `delta_run_exp` | — | `balls` `strikes` `description` `delta_run_exp` | — | Re-derive each season | Table in §4. |
| Benchmark: Stuff+ / Location+ / Pitching+ | FanGraphs leaders JSON API | `https://www.fangraphs.com/api/leaders/major-league/data?age=&pos=all&stats=pit&lg=all&qual=y&season=2025&season1=2025&ind=0&type=36&pageitems=5&pagenum=1` | `xMLBAMID` `Throws` `Season` `sp_stuff` `sp_location` `sp_pitching` `pb_stuff`, per pitch `sp_s_FF` `sp_s_SI` `sp_s_FC` `sp_s_SL` `sp_s_CU` `sp_s_KC` `sp_s_CH` `sp_s_FS` `sp_s_FO` (plus `sp_l_*` location and `sp_p_*` pitching) | 2025 | Daily | **Accessible: HTTP 200 JSON, no Cloudflare or captcha.** `xMLBAMID` joins straight to Savant. No sweeper column (`ST` is folded into SL). `qual=y` gives qualified pitchers only (52 rows); set `qual=` to a pitch minimum for more. See the note in §2. |

## 2. Gaps and what we do instead

1. **Spin efficiency is season-level only**: no per-pitch active spin exists publicly.
   - **What we do:** join `active_spin` onto every pitch by pitcher × pitch type × season.
   - The test season uses its own season value, the same as the other features, which are descriptive of the pitch.
   - Pitch types under 100 pitches fall back to the Active Spin leaderboard (50+). Under 50 → empty, and the feature is missing for that pitch (LightGBM handles missing values natively; the page shows "Spin efficiency loads with the next data refresh" or "—").
2. **Observed vs inferred axis on the leaderboard is season-level.**
   - **What we do:** compute it per pitch from movement (§3). We use the leaderboard's `diff_measured_inferred` only to check that our computation agrees.
3. **Roof status is a text label**, not a boolean: `weather.condition == "Roof Closed"`. The sample only showed "Roof Closed" or a sky condition. Other strings (for example "Dome") get checked across the whole season before parsing, and any unrecognised value is logged, not guessed.
4. **Temperature is a string** → `int()`. A game with no weather → null, never an imputed value.
5. **FanGraphs terms.** Their data is accessible, but FanGraphs' terms restrict automated collection and reuse of their data. I'd use it **only as an offline benchmark number in the mockup**, never stored in Supabase or shown as a FanGraphs figure on the site. **Your call:** if you'd rather not touch it, we validate out-of-sample only.
6. **No sweeper split in FanGraphs Stuff+**, so in that comparison Savant `ST` and `SL` are compared against FanGraphs `sp_s_SL`.
7. **Python 3.9 is not installed on this Mac** (only 3.14 and 3.15, with no Homebrew, uv or pyenv), and **LightGBM fails to load**: it needs `libomp.dylib`, which normally comes from Homebrew. A decision is needed before Phase 2 (see the questions at the end).

## 3. Coordinate frames and derived fields (checked on 25,000 pitches, Jun 4–10 2025)

- **Catcher's view** for `release_pos_x`, `plate_x`, `pfx_x`, `vx0`, `ax`: +x points toward first base.
  - Four-seam means: RHP `release_pos_x` −1.81, `pfx_x` −0.62 ft; LHP +2.04, +0.73 ft. Arm-side run is negative for righties, as expected.
- `pfx_x` / `pfx_z` are in **feet** with gravity removed. ×12 gives inches of horizontal break (HB) and induced vertical break (IVB). We recompute them from `ax`, `az` and the flight time (`pfx_z·12` against `az + 32.174` correlates at 0.98).
- `api_break_x_arm` is already pitcher-relative (positive arm side for both hands). We don't use it, so there's one convention, our own.
- **Our convention (handedness-flipped):** `hb_arm = −pfx_x·12` for RHP, `+pfx_x·12` for LHP. Positive = arm side, for every pitcher. `release_side_arm`, `plate_x` and `vx0`/`ax` get the same flip.
- `spin_axis` is in degrees: 180 = pure backspin, 0 = topspin. RHP four-seam ≈ 214, LHP ≈ 143.
- **Movement-inferred axis:** `inferred = (180 + atan2(−pfx_x, pfx_z) in degrees) mod 360`.
  - This is the movement direction seen from the pitcher's side, turned into the axis that would produce it if all movement came from Magnus force (spin-induced lift).
  - **Deviation** = `spin_axis − inferred`, wrapped to ±180.
  - Median |deviation| by type: CU 7.8°, FF 8.5°, CH 13.8°, SI 19.1°, SL 26.7°, FC 27.1°, ST 29.7°. That is the expected pattern: fastballs and curves follow Magnus, while sinkers, changeups and gyro sliders show seam-shifted wake (extra movement from the seams disturbing the air).
- **Approach angles at the plate** come from the 9-parameter fit (`v0`, `a`, at y = 50 ft):
  - Solve for the time `t` when y = 17/12 ft (the front of the plate).
  - `vy = vy0 + ay·t`, `vz = vz0 + az·t`, `vx = vx0 + ax·t`
  - `VAA = atan(vz/|vy|)`, `HAA = atan(vx/|vy|)` (HAA is flipped to arm side).

## 4. Count run values (derived)

Mean `delta_run_exp` by count and pitch result, on the 25,000-pitch week sample, in runs from the **batter's view** (negative = good for the pitcher). The full table gets re-derived on all of 2025 in Phase 2.

| Count | Ball | Called strike | Foul | Whiff | n pitches |
|---|---|---|---|---|---|
| 0-0 | +0.033 | −0.039 | −0.040 | −0.041 | 6,497 |
| 0-1 | +0.026 | −0.065 | −0.067 | −0.067 | 3,331 |
| 0-2 | +0.027 | −0.155 | 0.000 | −0.156 | 1,746 |
| 1-0 | +0.066 | −0.047 | −0.046 | −0.046 | 2,382 |
| 1-1 | +0.046 | −0.066 | −0.066 | −0.067 | 2,524 |
| 1-2 | +0.040 | −0.185 | 0.000 | −0.185 | 2,521 |
| 2-0 | +0.094 | −0.066 | −0.065 | −0.063 | 773 |
| 2-1 | +0.098 | −0.073 | −0.073 | −0.073 | 1,233 |
| 2-2 | +0.090 | −0.225 | 0.000 | −0.228 | 2,035 |
| 3-0 | +0.127 | −0.063 | −0.049 | −0.060 | 245 |
| 3-1 | +0.190 | −0.085 | −0.077 | −0.077 | 501 |
| 3-2 | +0.280 | −0.312 | 0.000 | −0.312 | 1,212 |

**Outcome mapping** (from the 14 `description` values seen):
- **ball:** `ball`, `blocked_ball`, `automatic_ball`, `pitchout`
- **called strike:** `called_strike`, `automatic_strike`
- **whiff:** `swinging_strike`, `swinging_strike_blocked`, `foul_tip`, `missed_bunt`
- **foul:** `foul`, `foul_bunt`
- **in play:** `hit_into_play`
- **excluded:** `hit_by_pitch`

**Sanity checks:**
- A foul with two strikes is exactly 0.
- A 3-2 ball and a 3-2 strike are the walk and the strikeout.

**Ball in play:** the value is `estimated_woba_using_speedangle` (non-null only on contact and strikeout events) converted to runs: `(xwOBA − lg_wOBA) / wOBA_scale`. Both constants are derived from the 2025 data itself, not quoted.

## 5. Download size and time, and the chunking plan

- **Row cap verified.** A 10-day request (Jun 1–10) returned **exactly 25,000 rows covering only Jun 4–10**. Savant fills from the newest day and silently drops the rest. The cap is real and it truncates without an error.
- **Measured:**
  - 1 day = 4,215 rows / 2.9 MB / 10 s.
  - 25,000 rows = 17.2 MB CSV (51 s) → 4.7 MB parquet with all 119 columns.
- **One regular season** ≈ 2,430 games × ~290 pitches ≈ **710,000 rows**:
  - ≈ 490 MB of CSV over the wire.
  - ≈ 135 MB parquet with all columns, ≈ 40 MB with the ~45 columns we keep.
- **Chunking:**
  - 3-day windows: about 13,000 rows, safely under 25,000 even on doubleheader days.
  - About 62 requests per season, at 25–30 s each, plus a 2 s sleep.
  - ≈ **30–35 min per season**, so 2025 + 2026 ≈ 1 hour, run once.
  - Any chunk that returns ≥ 24,900 rows is treated as truncated, split in half and retried.
  - Each chunk is cached as `cache/statcast/{start}_{end}.parquet` and never fetched twice. The current season's last chunk is re-fetched only by the nightly job.
- **Leaderboards:** 3 small CSVs per season (< 0.5 MB each). Schedule/weather: one call per month (≈ 7 per season).

## 6. Proposed `statcast_pitches` table (not created)

One row per pitch. Primary key `(game_pk, at_bat_number, pitch_number)`. Single writer: `scripts/shape_lab_v2/export.py` (later, its nightly successor).

| Column | Type | Source field |
|---|---|---|
| game_pk | integer | `game_pk` |
| at_bat_number | smallint | `at_bat_number` |
| pitch_number | smallint | `pitch_number` |
| game_date | date | `game_date` |
| season | smallint | `game_year` |
| pitcher_id | integer | `pitcher` |
| batter_id | integer | `batter` |
| p_throws | char(1) | `p_throws` |
| stand | char(1) | `stand` |
| balls / strikes / outs | smallint | `balls` / `strikes` / `outs_when_up` |
| savant_pitch_type | text | `pitch_type` |
| our_pitch_class | text | derived (classify.py) |
| description | text | `description` |
| outcome | text | derived (mapping in §4) |
| release_speed | real | `release_speed` |
| release_side_arm | real | `release_pos_x`, flipped to arm side |
| release_height | real | `release_pos_z` |
| extension | real | `release_extension` |
| arm_angle | real | `arm_angle` |
| spin_rate | real | `release_spin_rate` |
| spin_axis | real | `spin_axis` |
| axis_deviation | real | derived (§3) |
| spin_efficiency | real | `active_spin` (leaderboard, season join) |
| ivb_in / hb_arm_in | real | derived from `az` / `ax` (arm side +) |
| vaa / haa | real | derived from `vy0 vz0 vx0 ay az ax` |
| vaa_loc_adj | real | derived (OLS residual) |
| plate_x_arm / plate_z | real | `plate_x` (flipped) / `plate_z` |
| sz_top / sz_bot | real | `sz_top` / `sz_bot` |
| delta_run_exp | real | `delta_run_exp` |
| xwoba_contact | real | `estimated_woba_using_speedangle` |
| venue_id | integer | MLB schedule `venue.id` |
| elevation_ft | smallint | `venue.location.elevation` |
| temp_f | smallint | `weather.temp` |
| roof_closed | boolean | `weather.condition = 'Roof Closed'` |
| model_rv | real | derived (train.py, expected run value) |

Index on `(pitcher_id, season, our_pitch_class)`. About 710,000 rows per season, so the page would read precomputed pitcher × pitch grades from a smaller summary table, never this one.
