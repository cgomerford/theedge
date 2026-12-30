# CLAUDE.md — The Edge (xlab9.com; was edgereportdaily.com)

@AGENTS.md
@DESIGN_SYSTEM.md

Read this file at the start of every session. It is the source of truth for how this project is built, what it is (and is not), and how to work with George.

---

## 1. What this project is

**The Edge** is a multi-sport analytics platform. George is the sole founder and developer, and is a novice developer — explain the *why* behind changes, not just the *what*.

- **MLB:** live.
- **NFL:** launch deadline was **Sept 9, 2026** (hard). Treat NFL as in-season and verify current state before assuming a feature exists.
- **Future:** NHL/NBA are on the roadmap, not started.
- Originally conceived as "Savant Intel" (AI Statcast pre-game briefings). It is now **The Edge**.

### Product identity: a translation layer
The Edge takes advanced stats and makes them legible to casual fans through **tables, charts and graphics**, while keeping enough depth for hardcore and fantasy users. Prose narrative is supporting material, **not** the core format (it has been deliberately deprioritized).

### Hard content rules (non-negotiable)
- **Not a betting/tips product, and no prediction language.** Use the scout vocabulary below. The banned-word list lives in `scripts/checks/copy-lint.ts` (source of truth).
- **Scout vocabulary:** The question · The story so far · Availability · Usage & role · How they win · Where they're vulnerable · What changed · Matchup notes · Situational · Venue · X-factor · What to watch · What we flagged, what happened.
- **The raw Edge Score is internal only.** It must never appear on any public surface, email, or social copy. No lean, tilt, factor-count or win-probability displays. <!-- copy-lint-ignore -->
- Run `bash scripts/checks/guard.sh <changed paths>` on every changed path.
- X links: a two-week A/B of root-post link vs reply link is running (Growth). Don't hard-code either rule.
- **Empty state over fabricated data. Always.**

---

## 2. Stack

| Layer | Choice |
|---|---|
| Frontend | Next.js 16 (App Router, Turbopack), TypeScript, Recharts, `html-to-image` (PNG export) |
| DB | **GCP Cloud SQL (Postgres)** is the system of record for **all MLB data and tables** (updated 2026-12-18), instance `x9lab-prod:us-central1:x9lab-db` (**53 public tables**, ~2.92 GB). Read/write through `getGcpSqlPool()` in `src/lib/gcp-sql.ts` (`pg`, parameterised SQL only, returns `null` when no URL is set). **All MLB tables are now populated in Cloud SQL:** `statcast_pitches` (complete 2015–2026, ~8.29M pitches), `savant_cache_gcp` (gzip-compressed cache for all 2024–2026 Savant leaderboards + 1,527 MLB 2026 player pitch logs), `league_*` across all 6 levels (MLB, AAA, AA, High-A, FSL, AFL), `bullpen_*`, `league_zone17` / `batter_zone17`, `league_pitch_seq`, all 8 `pitch_shape_*` tables, all 9 Secondary Lab tables (`batter_contact_profile`, `batter_tto`, `rotation_*`, `tto_lab_hitters`, `mlb_sxwoba_model`, `mlb_hitter_spray_season`, `mlb_spray_hex`, `batter_platoon_process`), all 6 core MLB stats tables (`pitcher_stats`, `pitcher_zone_arsenal`, `batter_pitch_type_splits`, `team_stats`, `mlb_standings`, `player_form_signals`), `articles`, and `player_contracts`. **Second database (`theedge-db` GCE VM, `https://db.xlab9.com`):** self-hosted Postgres 17 + PostgREST (`createAdminClient()` in `src/lib/supabase.ts`), still holds auth/user tables (`subscribers` [22 active: 9 Pro, 13 Free], `sessions`, `user_dashboards`, `watch_rules`) and unmigrated legacy readers. Never add new `createAdminClient()` reads or writes — always read/write GCP Cloud SQL (`getGcpSqlPool()`). **My x9Lab (`/me`) moved 2026-12-18:** `gm/cockpit.ts` (`player_form_signals`), `follows/trend-data.ts` (`pitch_shape_monthly`) and the baselines in `follows/last-game-shape.ts` (`pitch_shape_pitcher`, `pitch_shape_monthly`) now read Cloud SQL (row counts matched the VM). Still VM-only with **no Cloud SQL table yet**: `login_links`, `watch_alerts`, `watch_settings`, `team_transactions`, `viewer_recent`, `regression_watch`, `player_percentiles`, `pitch_events`, `batted_ball_events` (plus the auth tables above). The stateful ones need a data copy and cut-over, so agree the plan with George first. |
| Pipelines | Python via GitHub Actions: `pybaseball` / Baseball Savant CSVs, MLB Stats API (free, no auth), `nflreadpy` + Polars for NFL |
| Email | Resend |
| Auth | Custom session cookie `edge_session`; `getCurrentSubscriber()` in `src/lib/auth.ts` |
| Video/export | `ffmpeg.wasm` (single-threaded), Remotion (local CLI, admin-only), `captureStoryToMp4` pipeline |
| Hosting | Google Cloud Run (`cloudbuild.yaml`, GitHub deploy trigger; `Dockerfile`). The deploy step sets `--min-instances=1 --memory=1Gi` (a cold `/me` render took 36s on 2026-12-18; max scale 2). API-route redirects must use `publicUrl(req, path)` from `src/lib/public-url.ts`, never `new URL(path, req.url)`: behind Cloud Run `req.url` is `0.0.0.0:8080`. `vercel.json` and `.github/workflows/` still hold crons: check which host actually runs a cron before adding or moving one |
| Payments | Stripe — **blocked** pending business verification |
| Editor | Tiptap (articles) |

**Charts:** use **Recharts** (already in the stack). Do not introduce Chart.js/Plotly or a paid data provider (e.g. SportsDataIO) without George's explicit say-so.

### Environment
- Mac / zsh. Working dir: `/Users/georgecomerford/Documents/theedge`
- Python: `python3` (3.9 locally), venv `venv-nfl` for NFL scripts. Use `from __future__ import annotations` for union types.
- **The repo lives in iCloud Drive**, which can create duplicate `.next/types` files. Fix: `rm -rf .next`.
- Env var names differ by context — **support both with a fallback**:
  - Cloud SQL: `GCP_DATABASE_URL` → `GCP_CONTRACTS_DATABASE_URL` → `DATABASE_URL` (first one set wins; Cloud Run uses the `/cloudsql/...` Unix socket form)
  - Self-hosted VM Postgres via PostgREST, the "legacy Supabase" client (until every module has moved): `.env.local` `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`; GitHub Actions `SUPABASE_URL`, `SUPABASE_SERVICE_KEY` (workflows map these onto either naming set — check the workflow's `env:` block; Python scripts use a dual-dotenv fallback)
- `.env*` is gitignored. Never print or commit secrets.

---

## 3. Architecture rules

### Precompute is the architecture
Live fan-out to external APIs during page render was the root cause of every performance/reliability failure (game pages were pulling 18+ Baseball Savant CSVs at 2–2.5 MB each plus MLB Stats API bursts → `ECONNRESET`, timeouts).

**The pattern:** `cron → Python script → Cloud SQL table → page reads cached row(s)`.

- Never fetch Baseball Savant CSVs in the render path — they exceed the Next.js 2 MB fetch-cache ceiling. Precompute and store.
  - **Deliberate exception (2026-10-17, at George's request):** the Pro-only *stacked-filter* search on `/mlb/stats` pulls Savant day-by-day from the API route (`src/lib/savant-pa.ts` → `pa-query.ts`) with no database — plate appearances are built in memory and cached per game day (memory + OS temp dir). It never runs during page render, uses `cache: 'no-store'`, loads a bounded batch of days per request and returns progress until the range is complete. Don't copy this pattern into pages or crons.
- Schema locked → data layer confirmed → precompute cron → **then** page wiring. In that order.
- **Single writer per table.** Never let two scripts write the same column; document table ownership in a code comment at the top of the writer.
- Slow upstream cron dependencies matter: e.g. `compute_regression_watch.py` (10:00 UTC) must run *after* `fetch_ultimate_team_pool.py` and the pitcher-stats refresh. When adding a cron, state what it depends on and pick the time accordingly.
- **Nightly GCP workflows (2027-ready, dynamic `$(date -u +%Y)` across all 6 levels):**
  - `.github/workflows/load-statcast-pitches.yml` (`statcast_pitches` + 18 shared Savant leaderboards in `savant_cache_gcp`)
  - `.github/workflows/sync-league-landscape.yml` (`--league all`: MLB, AAA, AA, High-A, FSL, AFL)
  - `.github/workflows/sync-league-players.yml` (`mlb,aaa,aa,higha,fsl,afl` -> `league_player_season` & `league_team_season`)
  - `.github/workflows/build-bullpen.yml`, `build-league-sequences.yml`, `build-league-zone17.yml`
- After adding or editing any cron, check **both** `vercel.json` and `.github/workflows/` (the `key-players-snapshot` cron was once missing from `vercel.json` entirely; orphaned workflows have happened before).
- Slow server data goes behind `<Suspense>` in async Server Components (e.g. `ScoutSlotAsync` on the MLB game page halved stream time).

### Error handling
- Data functions return `null` / `[]` on failure with an explicit prefixed log:
  `console.error('[fnName] DB error:', error.message)`
- No silent failures. No fabricated fallbacks.
- Publishing flows are explicit steps (e.g. articles: `createArticle` makes a draft; `publishArticle` sets `status` + `published_at` together).

---

## 4. Known gotchas (learned the hard way)

**Postgres (Cloud SQL, and legacy Supabase)**
- `numeric` columns come back as **strings** from both `pg` and Supabase → always coerce with `Number()`.
- Cloud SQL (`pg`): always parameterised queries (`$1`), an explicit `LIMIT`, keyset pagination for big tables; the pool is small (`max: 5`), so no per-row queries in loops.
- Legacy Supabase client only: PostgREST caps at **1,000 rows** → paginate or use an RPC.

**MLB**
- MLB Stats API rejects concurrent bursts from one process (`ECONNRESET`). Throttle with `MAX_CONCURRENT = 6` (`throttledMlbFetch` utility; only partially applied so far, e.g. `streaks.ts`).
- Statcast CSVs can carry a UTF-8 **BOM** that silently corrupts the first header → velocity-matched pitch-type contributions returned null. Strip the BOM.
- Wrong MLB Stats API endpoint caused empty stat columns on the minor-league team page; per-player fetching fixed it. Verify the endpoint returns the fields you need.

**NFL**
- `load_participation()` → `load_pbp()` join: `left_on=['nflverse_game_id','play_id']`, `right_on=['game_id','play_id']`, with `pl.col('play_id').cast(pl.Float64)` on **both** frames.
- **ESPN team ID maps are corrupted** — verify every ID against a live curl. Team ID reconciliation (LAR, ARI) must be fixed before coverage-matchup data is trusted.
- Coverage type values use underscores (`COVER_3`, `2_MAN`) — use an explicit mapping, not string replace.

**React / components**
- Positional destructuring of `Promise.all` breaks when you add a fetch mid-array (everything after shifts). Put new fetches in a **separate** `Promise.all` block.
- **`isPro` must never default to `true`** (this leaked to logged-out users before). Every component takes `isPro` as a **required prop**; never infer or default it. Don't add `proOnly` redirects to nav components (`FantasySubNav.tsx` caused a hard-navigation bug).
- Tailwind v4/Turbopack responsive class generation is unreliable → for responsive layout use inline styles or `<style>` blocks with plain CSS `@media`.
- Clamp/normalize percentages (`normPct()`) and give bullpen/scouting cards defensive fallbacks; a duplicated `UmpireScoutingCard` render was a past bug.

**Python scripts**
- Print a **5-row sanity sample and give an abort window before any upsert**.
- Dual dotenv fallback (local vs GitHub Actions naming).
- Note workflows currently pin mixed Python versions (3.9 and 3.11); write code that works on 3.9.

---

## 5. Feature map (where things live)

| Area | Notes |
|---|---|
| MLB game page | `src/app/mlb/[slug]/page.tsx` — **primary active workstream** (perf + architecture). Scout Report: pitcher hot zones, zone arsenal, batter zones, spray charts, TTO pipeline v2, `BatterZoneArsenalGrid`, `BatterAttackPlanCard` (thread pitcher handedness correctly), umpire scouting module, batting tab (Statcast radar, OPS trend, handedness splits, H2H) |
| Post-game | `src/lib/postgame.ts`, `PostGameReportTab.tsx`, route `/mlb/[slug]/postgame`; pitch-count heatmaps, spray charts, performer leaderboards, win-probability line, umpire missed calls, manager decisions. Dev preview: `/dev/postgame-preview/[gamePk]` |
| Email | Resend. Pre-game daily digest cron + post-game recap cron (polls for finished games). Both use **bearer-token auth** and a dedup table (`postgame_email_log`) to prevent double-sends |
| Team pages | `TeamDugoutView.tsx` (lineup optimizer, bullpen usage, pitcher workload grid, inning-usage combo charts); GM Lab (`GmLabContent.tsx`, `src/lib/team-transactions.ts`) |
| Fantasy | `FantasyHub.tsx`, `FantasySubNav.tsx`, Weekly Wrap at `/fantasy/wrap`, minor-league team page (`TeamMiniDugout` pattern) |
| NFL | **Build with the MLB team/player page design system — `DESIGN_SYSTEM.md`.** QB Room, WR Room, OC/DC pages, `nfl_situational_tendencies`, `nfl_team_scheme_profile`, `sync_qb_coverage_pressure.py`, `sync_wr_coverage_pressure.py`, Madden-style SVG formation/coverage diagrams, game pages, homepage, Fantasy Hub wireframe |
| Admin | `GamePreviewTeaser` (animated video export, ffmpeg concat with cross-slide transitions), `TrendingPlayersSection` (MLB/AAA/AA), Scout Report Graphic, articles editor (`src/lib/articles.ts`) |
| Narrative | Claude prompt system split into **Free** and **Pro** voice profiles |

---

## 6. Brand & design system

- Brand colours: **cream `#FAF8F3` and orange `#FF5722`** throughout (white `#FFFFFF` cards, warm `#E7E2D8` borders, warm ink for readable text). Never use dark surfaces, bands, or buttons. Yellow is permitted strictly inside data charts — never in brand styling, UI chrome, or badges.
- **Type — ONE FONT, EVER (updated 2026-10-25): Red Hat Display.** Red Hat Display (replaced Outfit at George's request; Google Fonts, `var(--font-redhat)`) is the **only** font on the site, for body, headers, bold, labels, axis ticks, footnotes and numbers. **No monospace, no squared/blocky faces (JetBrains Mono, Space Mono, Courier), no condensed caps (Bebas Neue), no serif (Fraunces, Georgia), no handwriting (Caveat), no Inter.** Do not add a second font for any reason — differentiate with weight, size, colour, letter-spacing and `font-variant-numeric: tabular-nums`, not another family.
  - Enforced three ways: `layout.tsx` loads only Red Hat; `globals.css` aliases every legacy `--font-*` variable to Red Hat and forces `font-family: var(--font-redhat) !important` on all elements (this also catches hard-coded names like `'Space Mono'` and SVG text); and `MONO` in `src/components/team/ui.tsx` is now just an alias of `SANS` (kept so old imports compile). Never re-add another `next/font` import or reintroduce a literal family name.
  - Always use the `next/font` CSS variable (import `SANS` from `src/components/team/ui.tsx`), never a literal family name — `next/font` hashes family names, so a literal string silently falls back to the system font.
  - Image exports (Satori/OG cards in `src/lib/postgame/cards/`) can't read CSS variables and still bundle their own font files; when you next touch them, load **Red Hat only** (Red Hat Display static TTFs 400/700/800 are bundled).
- **NFL (and every new sport) must use this same design system** — fonts, colours, `Section`/`Card`/`Tile`/`RankBars`, the `ProPanel` Pro pattern and the team-coloured-hero page shape. Read `DESIGN_SYSTEM.md` (incl. its §7 NFL checklist) before building any NFL page; reuse the shared components instead of restyling. NFL ranks are among **32** clubs, not 30.
- **Rounded cards (14px) on team / player pages** (the old "zero border-radius" rule is retired for these; other legacy pages keep their existing style until they are redesigned)
- Section markers: the x9 logo mark (`XMark`) replaces `§` everywhere (George, 2026-10-25). The `⊕` glyph is retired: removed from every page, card and export (George, 2026-11-24); do not add it back
- Prefer visual, mobile-friendly deliverables. Mobile rendering pass is still outstanding.

---

## 7. Product direction (from the mid-2026 competitor review)

**Positioning:** the accessible-yet-deep pre-game intelligence layer. Savant, FanGraphs, databallr, Natural Stat Trick / Evolving Hockey and PFF serve experts with dense data; The Athletic serves readers with narrative. The Edge sits between: clear visuals + transparent factors, with depth on demand.

**Priorities (in order):**
1. **Game pages are the core product** — more factors, richer interactive visuals (heatmaps, spray charts, radar, trend lines, sortable/color-coded tables), clickable factors with explanations and sources.
2. Player pages / Pro Lab (`/mlb/players/[id]/lab`: pitcher mechanics/fatigue, approach/results, batter DNA; sweep-reveal animation; admin-only MP4 export via Remotion) and Batting Lab / Pitching Lab (Pro-gated).
3. NFL game-page wiring, then NFL Fantasy Hub (coverage matchup explainer, waiver recommendations, trade grades with **now-value and dynasty-value shown separately**).
4. Trust/transparency: glossary ("Learn the Language"), data-source notes, "how factors work" page.
5. SEO (homepage copy, team/player discovery terms), mobile pass, Stripe once verified.

**Where the review conflicts with house rules — house rules win:**
- Review suggested a "who has the edge" percentage meter → use **Matchup notes** (both numbers, the sample, the rank of 32) instead. <!-- copy-lint-ignore -->
- Review suggested publishing "our edges were X% accurate" → **do not build without George deciding the framing** (risks reading as betting-adjacent).
- Review suggested Chart.js/Plotly and SportsDataIO → stay on **Recharts** and free public APIs.
- Review favoured a long LLM narrative as the hero → narrative stays **supporting**.

---

## 8. How to work with George

**Sequencing**
1. **Diagnose before patching.** Reproduce, read the real code/logs, then change.
2. **Verify externals with curl** before writing any parser. Field names come from the live response, never from documentation or memory. Treat pasted terminal output as ground truth.
3. **Mockup-first:** get an HTML mockup approved before building a React component (George can waive this explicitly).
4. **Schema locked → data layer → precompute cron → UI wiring.**
5. **One file (or one concern) at a time**, and confirm before moving on. Don't sprawl across many files unasked.

**Delivering changes**
- Surgical edits: minimal, exact changes. Large structural changes: complete file replacement rather than a diff.
- Give step-by-step instructions **with the rationale** for each step.
- Run a TypeScript check / build after changes and report the result; don't claim something works without verifying it.
- When removing dead code (e.g. the ~190-line hot-streaks / `scoutInputs` block in `page.tsx`), confirm what's dead before deleting.

**Before you finish any task, check:**
- [ ] No betting language; no raw Edge Score exposed <!-- copy-lint-ignore -->
- [ ] `isPro` passed as a required prop, never defaulted
- [ ] New data access goes to Cloud SQL (`getGcpSqlPool()`), not Supabase; `Number()` on numerics; `LIMIT` / pagination on large reads
- [ ] No live Savant/MLB fan-out added to a render path
- [ ] Single writer per table respected
- [ ] Errors logged with `[fnName]` prefix; `null`/`[]` returned, nothing fabricated

---

## 9. Open items / active bugs


- Finish cleanup of dead variables in `src/app/mlb/[slug]/page.tsx` (pending removal of ~190-line hot-streaks/`scoutInputs` block after a fresh paste of lines ~600–790).
- Move remaining live-fetched game-page data (Savant CSVs, MLB Stats API calls) into nightly precompute crons — temporary stubs are currently in place.
- `ECONNRESET` bursts when Savant fetch stubs are removed; extend `throttledMlbFetch` beyond `streaks.ts`.
- NFL: wire game pages to `nfl_situational_tendencies` and other precomputed tables; create `nfl_player_coverage_splits` materialized table; fix team-ID reconciliation; curl-verify the Sleeper ownership endpoint before wiring.
- Vercel plan tier (Hobby vs Pro) vs cron schedule support; confirm production migration for `postgame_email_log`.
- Pro-tier gating: needs a `tier` column on `subscribers` before Stripe-based gating; Stripe activation blocked on business verification.
- Mobile rendering pass.

---

## 10. Engineering & design contract (George, 2026-12-08)

These guardrails apply to every UI and data change from Phase 1 onward. They add to §1–§9 above. Where one of them seems to clash with an older rule, stop and ask George.

### 10.1 Visual identity
- Keep the warm editorial canvas: cream page, white cards, **hairline warm borders** (`C.line` `#ECE8E0`), one orange accent, calm data-first hierarchy, `font-variant-numeric: tabular-nums` on every number.
- **Never** add neon or dark-mode clutter, gradients nobody asked for, or generic SaaS templates (identical icon-number-label card grids, glow shadows, glassmorphism).
- Tokens are in `DESIGN_SYSTEM.md` §0. Use the `C` constants in `src/components/team/ui.tsx`, never a new hex value.

### 10.2 Data & legal hygiene
- **Never scrape FanGraphs, and never call FanGraphs endpoints (public or private).** Compute wOBA, wRC+, FIP, xFIP and the pitch-quality models ourselves, from pitch-tracking physics and public play-by-play, with our own league constants each season.
- Put all MLB Stats API and Baseball Savant ingestion behind one **`BaseballDataAdapter`** interface (planned for `src/lib/baseball-data/` and `pipeline/adapters/`). Downstream tables, schemas and UI depend only on the adapter's normalized types. A commercial feed (e.g. Sportradar MLB v8) should drop in as a new adapter without any schema or UI change.
- Known violations as of 2026-12-08, to remove when that area is next touched (do not fix them unasked):
  - `scripts/fetch_mlb_contracts.py` scrapes `fangraphs.com/roster-resource`
  - `scripts/fetch_pitcher_tto_splits_v2.py` uses hard-coded 2024 FanGraphs wOBA weights; replace them with weights we derive
  - `models/src/compare_fangraphs.py` is a private, offline check against a leaderboard George pasted. It doesn't scrape, but under this rule it should not be extended.

### 10.3 2026 Statcast coordinate hygiene
- The 2026 Savant `plate_x` / `plate_z` reference point is reported to move from the **front of the plate (through 2025)** to the **middle of the plate (2026, for ABS)**. **This is unverified in our data.** Before writing any normalization, confirm it from a live Savant pull (compare 2025 vs 2026 `plate_z` distributions against `sz_top`/`sz_bot`, and compare `zone` assignments) and record the size of the offset.
- Every multi-year location comparison (heatmaps, zone grids, year-over-year shape) must normalize to one reference and show a visible flag that the season boundary was adjusted. Single-season views need no change.
- **Checked 2026-12-23** (3 games, against the flight path): Savant `plate_x`/`plate_z` are at the **front** of the plate in 2025 and at the **middle** in 2026; the MLB game feed's `pX`/`pZ` stay at the front in both years. The vertical offset is 0.07 to 0.085 ft (about 1 inch). Multi-year location views are still not normalised.

### 10.4 Statistical integrity
- **Never fire a standalone form alert on slow-stabilizing surface stats:** 15-game SLG, OPS, AVG, MiLB ERA (or similar small-window results).
- Every rate-based alert carries an **Empirical Bayes reliability weight `R(n) = n / (n + M)`** and a **regressed estimate `R·observed + (1−R)·prior`**. Here `M` is that stat's stabilization constant and the prior is the league (or player-career) mean. Show `n`, `M`, `R` and the regressed value next to the raw number.

### 10.5 Zero-hallucination rule: calculate before you generate
- Every plain-English takeaway (an alert, a card summary, an LLM narrative) must come from a deterministic **Structured Evidence JSON packet**: inputs, sample sizes, the formula, intermediate values, the comparison baseline and data sources.
- Every takeaway ships with an inspectable **"Show Math"** expander that renders that packet. If there is no packet, there is no sentence. The LLM may phrase the numbers, but it never produces them.

### 10.6 Responsive mobile standard
- Every dashboard panel must still work at **390px**: primary controls within thumb reach, dense filters in horizontal scroll-snap rows or a collapsible bottom sheet, tap targets ≥ 44px, and chart tooltips that work on tap (no hover-only information).
- Keep using plain CSS `@media` in `<style>` blocks for layout (see §4); verify with a 390px screenshot before calling a panel done.
