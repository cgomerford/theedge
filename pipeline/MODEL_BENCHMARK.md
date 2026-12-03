# Situational Craft (xSit+): model benchmark

Strict temporal validation: a model scored on season t has only seen seasons t-3 to t-1 (Experiments 1-3, 5). Experiment 4 compares one season with the next. Statcast regular seasons 2021-2026; runners-on balls in play unless stated.

## Experiment 1: physics monotonicity constraints

Out-of-sample RMSE of pa_re24 on balls in play with runners on (lower is better). Probe: 94 mph, 9 degree, +26 degrees toward right field, right-handed batter, league-average arms, Standard alignments, averaged over all ballparks; runner speed 24.0 / 27.0 / 30.0 ft/s.

| Season | Naive state lookup | Unconstrained | Constrained |
|---|---|---|---|
| 2024 | 0.7390 | 0.4951 | 0.4903 |
| 2025 | 0.7392 | 0.4909 | 0.4883 |
| 2026 | 0.7368 | 0.4900 | 0.4851 |

Probe on the last fold (run value at 24 / 27 / 30 ft/s; strictly increasing = pass):

| State | Unconstrained | Constrained |
|---|---|---|
| R at 100_0 | [0.3441, 0.4208, 0.4541] PASS | [0.336, 0.3899, 0.4309] PASS |
| R at 010_0 | [0.5526, 0.6191, 0.6212] PASS | [0.5581, 0.588, 0.6023] PASS |
| R at 110_0 | [0.4849, 0.6495, 0.7234] PASS | [0.4897, 0.6221, 0.6843] PASS |

## Experiment 2: direct regression vs full state-transition classifier

The classifier predicts the state after the play (25 classes; the runs follow from the states), then derives xRE24 and P(runs >= 1 from this point to the end of the inning). Brier score is for P(runs >= 1); the baseline is the league rate for the pre-play state. The regressor cannot produce a probability.

| Season | Regressor RMSE | Classifier RMSE | Regressor decile gap | Classifier decile gap | Brier: state baseline | Brier: classifier |
|---|---|---|---|---|---|---|
| 2024 | 0.4903 | 0.5008 | 0.0208 | 0.0295 | 0.2019 | 0.1430 |
| 2025 | 0.4883 | 0.4997 | 0.0283 | 0.0276 | 0.2020 | 0.1434 |
| 2026 | 0.4851 | 0.4962 | 0.0254 | 0.0302 | 0.2022 | 0.1431 |

Classifier probe (same ball, run value at 24 / 27 / 30 ft/s, last fold): R at 100_0: [0.4615, 0.5086, 0.5294] PASS; R at 010_0: [0.4974, 0.4936, 0.5152] FAIL; R at 110_0: [0.7287, 0.8141, 0.8607] PASS


## Experiment 3: feature ablation

RMSE gain over the naive pre-state lookup, and split-half stability (odd vs even plate appearances) of each batter's average edge over the same-state average (batters with 40+ balls in play with runners on).

| Season | Naive RMSE | (a) physics | (b) + runner speed | (c) + arms, alignment, park | stability a / b / c |
|---|---|---|---|---|---|
| 2024 | 0.7390 | 0.4901 (gain 0.2489) | 0.4910 (gain 0.2480) | 0.4903 (gain 0.2487) | 0.23 / 0.24 / 0.25 |
| 2025 | 0.7392 | 0.4876 (gain 0.2516) | 0.4885 (gain 0.2506) | 0.4883 (gain 0.2509) | 0.28 / 0.28 / 0.29 |
| 2026 | 0.7368 | 0.4850 (gain 0.2519) | 0.4862 (gain 0.2507) | 0.4851 (gain 0.2517) | 0.30 / 0.30 / 0.29 |

## Experiment 4: opposite-field shift, ridge strength and spline knots

Mean year-over-year correlation of the per-batter shift (batters with 25+ advancing-state balls in play in both seasons), seasons 2021-2026.

| Knots | Alpha | Mean r (YoY) | Spread of the shifts (degrees, SD) |
|---|---|---|---|
| 4 | 10 | 0.078 | 4.82 |
| 4 | 30 | 0.083 | 2.69 |
| 4 | 50 | 0.088 | 1.94 |
| 4 | 100 | 0.101 | 1.17 |
| 4 | 200 | 0.128 | 0.67 |
| 6 | 10 | 0.078 | 4.82 |
| 6 | 30 | 0.083 | 2.69 |
| 6 | 50 | 0.087 | 1.93 |
| 6 | 100 | 0.100 | 1.17 |
| 6 | 200 | 0.127 | 0.67 |
| 8 | 10 | 0.078 | 4.82 |
| 8 | 30 | 0.082 | 2.69 |
| 8 | 50 | 0.087 | 1.93 |
| 8 | 100 | 0.099 | 1.17 |
| 8 | 200 | 0.127 | 0.67 |

Winner: 4 knots, alpha 200 (r = 0.128).

## Experiment 5: does it predict next season?

Target: each batter's OBSERVED runners-on run value per plate appearance (pa_re24) in season t+1. Predictors use only season t. Pairs 2022-23 to 2025-26, batters with 60+ runners-on PAs in both seasons; each score is out-of-sample (the pair being scored is held out of the fit); weighted by the smaller of the two PA counts.

| Predictor of next-season observed value | OOS R-squared | OOS RMSE | OOS r |
|---|---|---|---|
| Raw season-t pa_re24 | 0.0741 | 0.0619 | 0.247 |
| Season-t xwOBA (all PAs) | 0.1545 | 0.0595 | 0.359 |
| Shrunk xRE24_neutral | 0.0786 | 0.0617 | 0.259 |
| Shrunk xRE24_neutral + xSit components (ridge) | 0.0921 | 0.0614 | 0.275 |
| Season-t xwOBA + xRE24_neutral + xSit components (does it add anything?) | 0.1451 | 0.0599 | 0.348 |

Final standardised ridge weights (fit on all pairs; these set the xSit+ blend):

| Component | Weight |
|---|---|
| xre_shr | +0.02121 |
| sva_per_pa_shr | -0.01150 |
| delta_spray_sit_shr | +0.00013 |
| two_k_sva_shr | +0.00324 |
| bunt_exec_shr | +0.00087 |
| delta_sl_2k_shr | +0.00053 |

Stabilisation constants M (plate appearances at which a measure is half signal) by season:

| Season | sva | two_k_sva | bunt_exec | delta_spray_sit | delta_sl_2k |
|---|---|---|---|---|---|
| 2022 | 703 (r 0.10) | 2506 (r 0.02) | 72 (r 0.05) | 150 (r 0.12) | n/a |
| 2023 | 325 (r 0.20) | 311 (r 0.12) | n/a | 98 (r 0.18) | 20 (r 0.77) |
| 2024 | 421 (r 0.16) | 227 (r 0.15) | 8 (r 0.32) | 235 (r 0.08) | 30 (r 0.80) |
| 2025 | 533 (r 0.13) | 4567 (r 0.01) | 18 (r 0.18) | 159 (r 0.12) | 30 (r 0.81) |

## Conclusions (written 2026-11-19 from the numbers above; re-read them if any experiment is re-run)

**Winning configuration for the speed-neutral run value:** the constrained XGBoost regressor (monotone: faster runners never lower the value, stronger outfield arms never raise it), with all features. It beat the unconstrained model on RMSE in all three seasons and passes the 24 / 27 / 30 ft/s probe in every state. The classifier is kept for ONE job, P(runs >= 1): it cuts the Brier score from 0.202 (league rate for the starting state) to about 0.143. It is slightly worse than the regressor on RMSE (about 0.50 against 0.49) and fails the speed probe by a hair at runner on second (0.497, 0.494, 0.515).

**What the experiments say about the thesis:**
1. Runner speed matters on the right ball. The same single with a runner on first is worth +0.11 runs more with a 30 ft/s runner than a 24 ft/s one (0.34 to 0.45 unconstrained). But across ALL balls in play with runners on, adding speed, arms, alignments and park does not reduce out-of-sample RMSE (0.4901 physics only, 0.4910 with speed, 0.4903 with everything in 2024): the effect is real but small next to the noise of one play.
2. The opposite-field shift in advancing states is mostly noise year to year: the best setting (4 knots, alpha 200, the strongest shrinkage tested and the edge of the grid) gives a year-over-year r of only 0.13. Spline knots made no difference.
3. xSit+ as specified does NOT predict next season's observed runners-on run value better than plain xwOBA: out-of-sample R-squared 0.155 for xwOBA, 0.079 for shrunk xRE24_neutral, 0.092 with all components, and 0.145 when the components are added to xwOBA (no gain). Split-half correlations are low (SVA 0.10-0.20, two-strike SVA 0.01-0.15, opposite-field shift 0.08-0.18), so M is large (SVA 325-703 plate appearances, more than a hitter has with runners on in a season). Swing shortening with two strikes is the exception (split-half r about 0.8, M about 20-30 two-strike swings).
4. The weights from the ridge meta-regression put almost all the weight on xRE24_neutral and little on the situational pieces; the SVA weight is slightly negative. Treat them as the empirical answer, not as something to override.

**What this means for the page:** the defensible products are (a) the speed distortion removed from a play (the simulator), (b) team and player speed-bias ledgers, (c) P(runs >= 1), and (d) two-strike swing shortening. A single "xSit+" score that claims to find hitters with a repeatable situational skill is not supported by this data and should not be published as such without George deciding the framing.

