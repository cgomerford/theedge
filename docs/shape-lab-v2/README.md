# Shape Lab v2

A pitch grade built from run value, plus a standalone mockup page with real data (`mockups/shape-lab-v2.html`, which opens by double-clicking).

- **Train/test split:** trained on the 2025 regular season and scored on 2026, so every 2026 number is out-of-sample.
- **Scope:** nothing is wired into the Next.js app or Supabase yet. That waits for George's approval of the mockup.
- **Data sources:** see `data-sources.md`, with field names verified live on 2026-11-22.

## Rerun it

```bash
# one-time setup (Homebrew's libomp is needed by LightGBM on macOS: /opt/homebrew/bin/brew install libomp)
/opt/homebrew/bin/python3.15 -m venv venv-shape
venv-shape/bin/pip install -r scripts/shape_lab_v2/requirements.txt

venv-shape/bin/python scripts/shape_lab_v2/fetch.py --seasons 2025 2026   # ~30 min first time, then cached
venv-shape/bin/python scripts/shape_lab_v2/features.py                     # ~10 s
venv-shape/bin/python scripts/shape_lab_v2/classify.py                     # ~3 min
venv-shape/bin/python scripts/shape_lab_v2/train.py                        # ~10 min
venv-shape/bin/python scripts/shape_lab_v2/uncertainty.py                  # ~10 s
venv-shape/bin/python scripts/shape_lab_v2/explain.py                      # ~10 s
venv-shape/bin/python scripts/shape_lab_v2/sandbox.py                      # ~20 s
venv-shape/bin/python scripts/shape_lab_v2/export.py                       # inlines the JSON + fonts into the mockup
```

**Choosing pitchers:** `explain.py`, `sandbox.py` and `export.py` take `--pitchers <MLBAM ids>`. The default is Skenes 694973, Luzardo 666200 and Skubal 669373.

**Where outputs go:** everything lands in `scripts/shape_lab_v2/cache/`, which git ignores (about 450 MB, mostly the Savant download).

**Python version:** the venv is on Python 3.15 at George's request ("install the most recent"). The code still avoids anything newer than 3.9 syntax, so it runs on the 3.9/3.11 GitHub Actions runners.

## What each script does

| Script | In → out | What it does |
|---|---|---|
| `fetch.py` | Savant + MLB API → `cache/statcast/*.parquet`, `spin_dir_*`, `active_spin_*`, `games_*` | Downloads the pitch data in 3-day chunks (Savant cuts a request off at 25,000 rows without saying so; a full chunk is split and fetched again). Waits ≥ 2.5 s between Savant requests, caches everything, retries once on a timeout and stops on a refusal. The schedule call per month gives temperature, roof and elevation. |
| `features.py` | → `features_{season}.parquet` | Physics in one arm-side-positive frame (lefties mirrored), listed after this table. |
| `classify.py` | → `classes_{season}.parquet` | Our own pitch labels, explained after this table. |
| `train.py` | → `models/*.txt`, `scored_{season}.parquet`, `train_meta.json` | The run-value model, explained after this table. |
| `uncertainty.py` | → `grades_{season}.parquet`, `reliability.json`, `validation.json` | 90% bootstrap intervals (400 resamples), split-half reliability of the grade, whiff rate and run value, shrinkage n/(n+k), and the 2025 → 2026 validation against two baselines (2025 whiff rate, 2025 runs saved). |
| `explain.py` | → `explain_2026.json` | TreeSHAP (LightGBM `pred_contrib`) on the surrogate, averaged per pitch type: the top four drivers in grade points. |
| `sandbox.py` | → `sandbox_2026.json` | The movement sandbox, explained after this table. |
| `export.py` | → `cache/shape_lab_v2.json` + the mockup | One JSON, inlined with the Red Hat Display TTFs, so the page needs no server or CDN. |

**`features.py` computes:**
- induced vertical break and horizontal break from the 9-parameter fit, release to plate (within half an inch of Savant's own numbers)
- vertical and horizontal approach angles, plus location-neutral versions: the leftover after an OLS fit (linear regression) on 2025 only
- the axis gap (observed minus movement-inferred spin axis), a seam-shifted wake proxy
- spin efficiency, from the season leaderboards
- the arsenal gaps to the primary fastball
- park and weather

**`classify.py`:**
- For each pitcher with 200+ pitches, a Gaussian mixture on speed, induced vertical break, horizontal break and spin axis (as sin/cos). BIC picks the number of groups.
- Each group is named by its majority Savant label, then the slider/sweeper shape check is applied.
- Mixed groups (no label on 70%+ of the pitches) and sliver groups (under 2% of the pitcher's pitches) keep Savant's labels.
- Result: 2.3–2.4% of pitches relabelled.
- Two earlier versions were wrong (21%, then 3.6% with Skubal's four-seamer and sinker merged) and were replaced. The notes on why are in the file header.

**`train.py`:**
- Five LightGBM models: P(swing), P(whiff | swing), P(foul | contact), P(called strike | take), and xwOBA on balls in play.
- They're combined with the 2025 count run values, then averaged over all 12 counts by league frequency, so the grade doesn't depend on the counts a pitcher happened to be in.
- Grade = 100 − 10 × (xRV − mean) / sd, at the pitch level.
- Plus two surrogates (single tree models that reproduce the grade): "alone" (no arsenal inputs) and "in his arsenal", used for SHAP and the sandbox.

**`sandbox.py`:**
- Finds the 30 pitchers most like him on fastball speed, arm angle, release height and extension.
- A 2D kernel density over their pitches of that type marks the region holding 90% of them.
- Grades a 1-inch movement grid with the surrogate. The spin axis is re-derived from movement and the arsenal gaps are recomputed.
- Reports the highest-graded cell inside the region.

## Results of the first full run (2026-11-22)

**Data:**
- 712,528 raw pitches in 2025 (2,430 games); 716,792 in 2026 (2,429 games, the 2,430th was cancelled).
- After cleaning: 704,958 and 709,138 pitches.

**Model checks on 2026, out-of-sample:**
- **The four probability models** all beat the league-rate Brier score (a measure of how far off predicted chances are), and are calibrated to within 0.7–1.8 points.
  - swing: 0.2255 vs 0.2495
  - whiff: 0.1773 vs 0.1881
  - foul: 0.2453 vs 0.2498
  - called strike: 0.1837 vs 0.2144
- **Ball-in-play xwOBA** from stuff alone: R² 0.006. Expected, and stated on the page: contact quality depends on the swing and the location, not the shape.
- **Surrogate fit to the grade:** R² 0.79 (in his arsenal) and 0.71 (alone).

**Validation** (1,239 pitcher-pitch types with 100+ pitches in both seasons; 2025 number against 2026 runs saved per 100):

| 2025 number | Pearson r with 2026 runs saved per 100 |
|---|---|
| **Our grade** | **+0.247** |
| Whiff rate (the baseline) | +0.122 |
| Runs saved per 100 | +0.095 |

**The grade beats the whiff-rate baseline.**

**Stability:**
- The grade settles after about 2 pitches (it comes from shape, which barely varies).
- Whiff rate settles after about 122 pitches; runs saved after about 8,700.
- The page shows anything under 50 pitches pale and tagged "small sample".

## Known gaps

- **FanGraphs Stuff+ is not used** (George: it can't be exported), so validation is out-of-sample only.
- **Spin efficiency is season-level** (Savant leaderboards), joined to every pitch, and missing on 1.1% of pitches. Those stay empty.
- **The grade is location-neutral by design**, so results that come from command don't show in it.
- **The drivers and the sandbox use the surrogate**, which reproduces the grade at R² 0.79. The sandbox grid is the model's reading over movement, not a measured result, and is labelled that way.
- **Reliability:** split-half reliability within a season mostly measures shape consistency. The year-to-year grade correlation (+0.74) is the better guide to how much a grade carries over.
- **Headless Chrome on macOS won't open a window narrower than 500 px**, so the 390 px check renders the page inside a 390 px iframe.

## Moving to a nightly job and Supabase (after the mockup is approved)

1. **Nightly GitHub Action**, about 11:00 UTC, after Savant posts the previous day:
   - `fetch.py --seasons <current> --refresh-last`
   - then `features.py`, `classify.py`, `uncertainty.py`, `explain.py`, `sandbox.py`
   - Retrain (`train.py`) once a season, not nightly. The grade scale and models stay fixed within a season.
   - Add the job to both `.github/workflows/` and `vercel.json`, if a Vercel cron is used.
2. **Supabase:**
   - `statcast_pitches`: the schema in `data-sources.md` §6, if pitch-level reads are needed.
   - A small summary table that the page reads: `shape_lab_v2_grades`, one row per pitcher × pitch type × season, holding grade, interval, shrunk grade, parts, side split, environment effect, drivers and sandbox summary.
   - Single writer: the export step.
3. **Page:** `/mlb/lab/pitch-shape`, rebuilt in React following the approved mockup, in the Pitch Shape Lab v3 layout (DESIGN_SYSTEM.md §9).
