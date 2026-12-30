# Ballparks: where we are and how to carry on (written 2026-12-22)

To restart, say: **"Read ballpark-3d-kit-v2/HANDOFF.md and carry on."**

## The goal
1. Put the 3D viewer on the site at `/mlb/lab/ballparks`.
2. Give as many of the 30 parks as we can their own detailed model.

The viewer already draws all 30 parks with a general shape and the listed fences. "Wired in" below means a
detailed hand-built model on top of that.

## Done
| Park | File | Fit to its scan (typical error / within 5 ft) |
|---|---|---|
| Citizens Bank Park (PHI) | `web/parks/phi.js` (came with the v2 zip) | 0.5 ft / 91% (the kit's own figure, different method) |
| Fenway Park (BOS) | `web/parks/bos.js` | 3.2 ft / 60% |
| Yankee Stadium (NYY) | `web/parks/nyy.js` | 1.8 ft / 68% |

Also new: `web/parks/kit.js` (shared building pieces), `scan.py`, `score.py`, `footprints.json`, and one line in
`web/index.html` that loads the new files. **Nothing is committed.** George has not yet reviewed Fenway or Yankee Stadium.

## Open the viewer
```
cd /Users/georgecomerford/Documents/theedge
/usr/bin/python3 -m http.server 8000 --bind 127.0.0.1 --directory ballpark-3d-kit-v2/web
```
Then open http://localhost:8000/#phi , `#bos` or `#nyy`.

## Rules (from George's requests)
- Do not change the measurements in `web/parks/phi.js`, the data in `parks.json`, or the physics in `flight.js`.
- Do not use, change or delete the old `ballpark-3d-kit/` folder.
- Never invent a measurement. Mark anything the scan cannot show as estimated.
- No Google Earth or Google 3D Tiles, no MLB or Savant 3D models, no team logos, sponsor signs or copied artwork.
- Scan downloads go in `~/ballpark-scans`, never in the repo (Documents syncs to iCloud).
- Check a real response before writing a parser. Python is 3.9, with its own venv: `~/ballpark-scans/venv`.
- Each park stays under 200,000 triangles and runs smoothly on a phone.
- Complete files, each step explained simply (George is a novice developer).
- **Do not commit, push or deploy.** When it works, say how to open it locally and wait for OK.

## Part 1: the site page (not started)
Plan: a separate copy of the repo from `main` at `~/theedge-ballparks` (the main folder has uncommitted app work, so
don't switch branches there), `npm install`, copy `.env.local` into it. `main` was 2 commits behind
`pitch-shape-x-portrait-v3` on 2026-12-22; check that again first.

Files:
- `src/lib/ballpark/`: `types.ts`, `flight.ts` (exact port, don't simplify), `scene.ts`, `parks/*.ts`, `fromStatcast.ts`
- `src/data/ballparks/`: `parks.json`, `homers.json` (bundled with this page only)
- `src/components/ballpark/`: `BallparkStage.tsx` (3D view only, takes a park and a hit, reusable on game pages),
  `BallparkLab.tsx` (park picker, homers list, camera buttons, numbers, 30-park grid), a loader that uses `dynamic()` with `ssr: false`
- `src/app/mlb/lab/ballparks/page.tsx`, one entry in `src/lib/nav/labsMenu.ts` (the only change to an existing file),
  and `scripts/checks/ballpark-check.ts`

Must do:
- Keep the "What is measured and what is drawn" section, the credits and "Not affiliated with MLB".
- `fromStatcast()`: use `Number()`; return null if `launch_speed`, `launch_angle`, `hit_distance_sc`, `hc_x` or `hc_y` is missing.
- Style: the 3D view matches the reference (dark sky, Bebas Neue scoreboard); the page round it uses cream and Red Hat.

Traps:
- The viewer was written for three.js r147 from a CDN. The site has 0.186: multiply light intensities by `Math.PI`,
  use `outputColorSpace` / `colorSpace`, remove `ColorManagement.legacyMode`. `PCFSoftShadowMap` is gone, so tune shadows.
- `dispose()` must stop the loop and free everything; leaving and returning 10 times must not leak WebGL contexts.
- Pause drawing when off screen or the tab is hidden. The page must still scroll on a phone from the 3D view.
- `next/font` renames fonts, so read the real family name from the page for the canvas scoreboard.

Before calling it done: `npm run build` with no new TypeScript errors; `bash scripts/checks/guard.sh <changed paths>`;
home-run checks (longest 120/120 clear their own fence, shortest 40/60, Trea Turner's homer moved to Fenway hits the
wall and is gone in 18 of 30); side-by-side screenshots against `~/ballpark-scans/reference-v2` (all six PHI views and
Fenway) at 1280px and 375px; no console errors.

## Part 2: the other 27 parks
Steps for one park (XXX is its code):
1. `~/ballpark-scans/venv/bin/python -B scan.py XXX` (run from this folder). Look at the pictures in `~/ballpark-scans/checks/`.
2. Line it up: draw the field with `tools/field.py`, read the foul lines and mound, and write
   `~/ballpark-scans/points/XXX_nudge.json` as `{"x":0,"y":0,"turn":0}`. Run `scan.py` again.
3. Add the park's outer edge to `footprints.json`, and its cross-section lines to `tools/cuts.py` and `tools/rail.py`.
4. Write `web/parks/xxx.js` using `kit.js` (`bos.js` and `nyy.js` are the examples) and add its script tag to `index.html`.
5. Score: `node ~/ballpark-scans/tools/mesh.mjs` (edit its park list; server must be running), then
   `~/ballpark-scans/venv/bin/python -B score.py XXX ~/ballpark-scans/tools/tmp/mesh_XXX.json`.
6. Screenshot and look at it (`tools/fresh.mjs`).

`tools` means `~/ballpark-scans/tools`. These are rough working scripts with park names written into them.
Run the Python ones from this folder.

Suggested order (scan names are from `parks.json`; none of these 27 scans has been looked at yet):
- **First (open roof, scan 2019 or newer):** NYM (same New York scan set), SF, LAD, CIN, PIT, CLE, KC, COL, MIN, ATL
- **Then (open roof, older scan, check for later changes to the park):** STL, DET, CHC, CWS, LAA, WSH, BAL, SD, ATH (outline is estimated)
- **Then (retractable roof or dome: the roof may hide the seats):** SEA, AZ, HOU, MIL, TB
- **Cannot be measured from these scans:** TEX (scan is 2018, the park opened in 2020), TOR and MIA (no scan listed)

Show George each batch of screenshots before starting the next.

## Still open
- Left-field alignment at BOS and NYY: the scan's wall does not fully match the listed distances (up to about 14 ft at
  Fenway, 30 ft at Yankee Stadium). Cause not yet found. Fence data left unchanged.
- Fenway's outer buildings are plain flat-topped blocks.
- Scan licences for Boston, New York and Philadelphia need checking before any of this goes live.
