# Rendering a professional 3D swing figure on the web, and bending one recorded swing to fit each hitter

Checked 27 December 2026. "Local measurement" means it was run on this machine in a scratch folder against the installed three.js 0.186.1. Nothing in the project was changed. "Not verified" means exactly that.

## Recommended recipe and honest effort

### Takeaway
Use live three.js (`WebGLRenderer`, already in the stack) with a **jointed mannequin built from tapered capsules, driven by joint positions from ONE real recorded swing**, then bent with offset curves and two-bone inverse kinematics so the bat hits each hitter's measured numbers. The missing quality is mostly **real motion**, then solid shaded bodies. Savant's own figure is only a headless stick figure; it looks right because the motion is right.

### Cited Findings
- Savant's figure has teal rods, small white joint balls, no head, a tan bat, about 15 fading ghost bats, a perspective grid and one big callout at a time. The clip plays the swing, replays it, freezes at contact on "8° Attack Angle", then moves the camera overhead for "7° Pull Attack Direction" — seen in frames sampled from [the clip on Savant's swing path page](https://baseballsavant.mlb.com/leaderboard/bat-tracking/swing-path-attack-angle)
- Savant says the visual shows a hitter's season average swing — [Savant changelog, May 2025](https://baseballsavant.mlb.com/changelog/2025-05-20-swing-path-attack-angle)
- The current mockup is an SVG figure with flat strokes, hand-set poses and a drawn shadow blob; its own footnote says the other joints are "drawn to fit" — [local file](file:///Users/georgecomerford/Documents/theedge/mockups/swing-from-above.html)
- The repo already holds a parked pipeline that turns CMU motion capture into a web-ready skinned figure: CMU file → BVH → headless Blender retarget with foot locking → a 0.23 MB GLB, with automated checks — [local README](file:///Users/georgecomerford/Documents/theedge/archive/pitch-3d/pitcher-asset/README.md)
- The same CMU subject (124) has a recorded **baseball swing, trial 124_07, 120 Hz** — [KIT mirror of the CMU listing](https://motion-database.humanoids.kit.edu/details/motions/1143/?listpage=4)

### Inferences

**The recipe**
1. **Motion source.** Start with CMU 124_07. The existing `amc2bvh.py` already converts this subject's skeleton. Look at the swing first: if it is not a good swing, stop and choose another source (options below).
2. **Bake offline** to a small file: about 22 joint positions plus bat knob and barrel tip, about 90 frames, 16-bit integers. No character rig, no GLTF loader and no retargeting in the browser.
3. **Bat pose at contact comes from measured numbers, not from the recording.** The sweet spot sits at the measured contact point. Its travel direction is attack angle + attack direction. The swing plane contains that direction and is tilted by the measured swing tilt. The bat axis lies in that plane, at right angles to the travel direction. This solves to one answer per batting side whenever tilt is at least as large as attack angle. (Checked numerically: attack 10°, direction 4°, tilt 39° gives a bat 37° off horizontal; 8° / 7° / 25° gives 23.5°.) Assumption: the sweet spot moves at right angles to the bat at contact. That is a modelling choice, not a published fact.
4. **Warp.** Scale to height; shift feet to the measured stance; add smooth offsets that are zero at set-up and full at contact; solve hips → chest → hands on bat → elbows and knees.
5. **Draw** tapered capsule limbs, visible joint balls, a two-part torso, a plain head with a helmet dome, and a turned bat profile.
6. **Stage** on cream: soft key + sky light, blurred contact shadow, thin 1 ft grid fading into the page, batter's box and plate outline, swept bat ribbon.
7. **Direct it:** load → launch → slow to contact → **freeze and call out one angle** → follow through. Angle buttons change the camera and the callout together.
8. **Fallback:** a still image of the contact frame, always in the page first.

**Fidelity ladder.** Every rung uses the same joint file, so nothing is thrown away.
| Rung | What it adds | Judgement |
|---|---|---|
| A | Real mocap + shaded stick-and-joint, shadow, grid, ribbon | Matches Savant |
| B (recommended) | Same motion, capsule mannequin, camera moves, per-hitter warp | Better than Savant, on brand |
| C | One skinned mesh | Only if B still feels toy-like. Most work, most uncanny risk |

**Effort, in steps.** About 11 working steps; two of them carry most of the risk.
| # | Step | Size | Risk |
|---|---|---|---|
| 1 | Get and view the CMU swing; decide if it is good enough | S | **High: decides everything** |
| 2 | Convert, clean, lock feet, trim, tag set / launch / contact / finish | M | Medium |
| 3 | Build the bat track (no bat found in the CMU skeleton file used here) | M | Medium |
| 4 | Bake the compact joint file | S | Low |
| 5 | Mannequin renderer | M | Low (tested, see below) |
| 6 | Floor, shadow, ribbon, bat | M | Low |
| 7 | Warp to one hitter; check feet, bone lengths and bat angles by number | L | **High** |
| 8 | Warp to extremes (very tall, very short, flat, steep, both sides) | M | High |
| 9 | Timeline, camera moves, callouts | M | Medium: this is where polish lives |
| 10 | 390px layout, still fallback, reduced motion, clean-up | M | Low |
| 11 | Test on a real iPhone and a mid-range Android | S | Medium |

Steps 1–6 should show whether the look is right **before** any warping is built. That is the natural approval point.

**If step 1 fails:** (a) film a consenting hitter and capture it yourself; (b) license a swing (the OpenBiomechanics set needs a paid licence); (c) drop the body and show only bat, ball, plate and angle, which is the "easier dial" the user already offered as plan B. A weak body is worse than none.

**Say it on the page.** The body is one sample swing bent to fit. Only the bat angles, bat speed, contact point and stance are his. A real-looking mannequin makes a false impression easier than a stick figure does, so the label matters more, not less.

### Gaps
- CMU 124_07 has not been watched (downloads were out of scope). The skill level of the subject is unknown.
- Nothing was timed on a real phone.

## Which figure style, and what makes good examples credible

### Takeaway
A **capsule mannequin with visible joints** is the best fit: it has the skeletal, lab feel the user asked for, reads as a person at 390px and costs almost nothing to load. Keep shaded stick-and-joint as a switchable second style and for small multiples.

### Cited Findings
- In a controlled study, viewers noticed changes in motion better on a solid polygon figure than on a stick figure, for all three kinds of change tested — [Hodgins, O'Brien & Tumblin](https://arxiv.org/abs/2302.07489)
- The authors also describe the stick figure as an abstraction that lets attention rest on movement (secondary reading, from search summary) — [eScholarship copy](https://escholarship.org/uc/item/8zj4x1tj)
- FIFA moved to 3D-scanned player avatars for 2026 offside replays so "the players really look like the players" and it is obvious who is involved — [FIFA](https://inside.fifa.com/innovation/news/offside-decisions-referee-body-cams-innovation-world-cup-2026)
- GEARS golf shows a live avatar, overlays the golfer on a tour pro's swing, and lets the coach switch views; a 2019 review describes eight cameras at 360 fps — [GOLF.com](https://golf.com/gear/gears-system-you-never-see-your-swing-same-again/)
- The OpenCap visualizer is a Vue + three.js web app, Apache-2.0, with 1–4 camera panels and named preset views — [repo](https://github.com/Seeeeeyo/opencap-visualizer)
- MLB calls its own 2020 pose-tracking clips stick figures — [MLB.com](https://mlb.com/news/hawk-eye-statcast-pose-tracking-the-best-2020-postseason-moments)
- Theia sells a markerless bat + body tracking add-on for Theia3D, tested by Driveline and the PLNU lab — [press release](https://prnewswire.com/news-releases/theia-launches-worlds-first-ai-powered-markerless-bat-and-body-tracking-built-on-deep-learning-models-delivering-3d-baseball-swing-analysis-in-real-world-baseball-environments-302638217.html)
- Local measurement: a quick render of both styles from the same real mocap frame (a pitch; no swing file was on disk) on `#FAF8F3`. Both worked on cream. The mannequin was the more legible person; the shaded sticks already beat the SVG version — [render](file:///private/tmp/claude-501/s/237257151831/scratchpad/webmotion/p.png), [throwaway code](file:///private/tmp/claude-501/s/237257151831/scratchpad/webmotion/p.js)

### Inferences
**What creates credibility, in order**
1. Real motion: hips leading hands, weight shift, head staying still.
2. Feet that never slide.
3. Both hands staying on the bat.
4. Thickness, so near limbs clearly cover far limbs.
5. A shadow that touches the feet.
6. Correct scale: plate, box and grid in real feet.
7. Slow motion with a hold at contact.
8. One number at a time.

| Style | For | Against | Verdict |
|---|---|---|---|
| SVG sticks (now) | Light, crisp text | No real depth or shading; limbs cross confusingly | Replace |
| 3D stick-and-joint | Closest to Savant; honest about being schematic | A copy, not better; thin at 390px | Second style |
| **Capsule mannequin** | Solid, neutral, no licence, no rig, tiny | Needs care at shoulders and hips | **Choose** |
| Skinned character | Smoothest body | Licence, rig, elbow and wrist twisting, uncanny; the repo's earlier attempt had jagged clothing edges and was parked | Later, if ever |
| Low-poly character | Friendly | Looks like a game, not a lab | No |

**Colour on cream.** Warm neutral body in two tones (dark top, light legs) so limbs separate; orange only for the bat path and the active angle. Pure white limbs vanish on cream. In the test, joint balls wider than the limb looked like a toy: keep them flush or slightly recessed. Shade the rear arm and leg slightly lighter.

### Gaps
- No usable source was found showing how Visual3D, Qualisys, KinaTrax, Uplift Labs, Sportsbox AI, K-Motion or Second Spectrum draw their figures. Only Savant's was examined frame by frame. Do not claim a survey of them.
- MLB's Gameday 3D guide refused the fetch.

## three.js techniques, phone support, budgets and accessibility

### Takeaway
Stay on `WebGLRenderer` with `MeshStandardMaterial`, built-in anti-aliasing and the official contact-shadow method. Skip WebGPU, post-processing and ambient occlusion passes: they add size and risk with little visible gain for one figure.

### Cited Findings
- The three.js manual calls `WebGPURenderer` still experimental, says some scenes run better on `WebGLRenderer`, and calls `WebGLRenderer` maintained and "the recommended choice for pure WebGL 2 applications" — [three.js manual](https://threejs.org/manual/pages/webgpurenderer.html)
- `WebGPURenderer` does not support `ShaderMaterial`, `onBeforeCompile` or `EffectComposer`; it can fall back to WebGL 2 — [same page](https://threejs.org/manual/pages/webgpurenderer.html)
- WebGPU on phones needs iOS 26 Safari, or Chrome 121+ on Android 12+ with Qualcomm or ARM graphics; Firefox for Android is still in progress — [web.dev](https://web.dev/blog/webgpu-supported-major-browsers)
- Official soft contact shadow: look up from under the floor with a flat camera, draw depth as transparent black into a 512×512 texture, blur across and down, twice, and show it on a plane — [three.js example](https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/webgl_shadow_contact.html)
- `<model-viewer>` uses the same loading pattern: a poster image, and Intersection Observer to save battery and GPU when off-screen — [web.dev](https://web.dev/articles/model-viewer)
- Moving content that starts by itself, lasts over five seconds and sits beside other content must be possible to pause, stop or hide — [WCAG 2.2](https://www.w3.org/WAI/WCAG22/Understanding/pause-stop-hide.html)
- Local measurement, gzipped JavaScript: tree-shaken three.js for this scene **134 KB**; with `GLTFLoader` **156 KB**; `WebGPURenderer` build **215 KB**. The site already ships three.js on other pages.
- Local measurement: figure, grid, ribbon, bat and shadow plane took **30–35 draw calls and 23,000–28,000 triangles**, before any optimising
- The project's existing scenes already cap pixel ratio at 2, use anti-aliasing, and dispose on exit — [local file](file:///Users/georgecomerford/Documents/theedge/src/components/pitch-shape/pitchViewScene.ts)

### Inferences
**Settings to start from**
- *Material:* roughness about 0.75, no metal, no textures. Toon shading suits a cartoon more than a lab.
- *Light:* one hemisphere light + one soft directional light. No glow, no gradient background; fog in the page colour so the grid fades out.
- *Shadow:* contact shadow only. Tint it warm brown, not black. The test shadow was too faint at the feet; add a tighter, darker pass under each foot.
- *Anti-aliasing:* `antialias: true`, pixel ratio capped at 2.
- *Swept bat:* a strip of triangles joining handle and barrel at each time step, fading with age, `depthWrite: false`, both sides visible. Resample the bat track at even angles so fast frames do not look faceted. Add 4–6 ghost bats at even **time** gaps, so wide spacing shows speed.
- *Measured versus drawn:* solid colour only for the measured stretch before contact; dashed or paler elsewhere. The mockup already does this; keep it.
- *Labels:* real HTML text placed over the canvas from projected 3D points, not text inside WebGL. Sharp, uses the site font, readable by screen readers. At 390px, pin the callout to a fixed corner with a leader line.
- *Camera:* three or four preset views with eased moves of about half a second; lens 25–30° for a calm, technical look. Allow drag, but always offer a reset. Let vertical swipes scroll the page.
- *Render on demand:* draw only while playing, dragging or moving the camera.

**Proposed budgets (targets, not measurements):** under 60 draw calls; under 15,000 triangles; steady 60 fps on recent phones, 30 fps acceptable on older ones; under 20 KB per swing; WebGL loaded only when near the screen.

**Accessibility:** no autoplay under `prefers-reduced-motion`, show the contact still with a step slider; Play/Pause button; 44px targets; a text line stating the same numbers; the still image if WebGL fails.

### Gaps
- No authoritative draw-call or frame-time budget for phones was found; the budgets above are judgement.

## Playing motion capture in the browser, and model licences

### Takeaway
Bake the swing to plain joint positions and draw the body from them. That avoids retargeting, model licences and an extra loader. If a skinned body is ever wanted, use a CC0 model and retarget offline in Blender, not in the browser.

### Cited Findings
- three.js 0.186 ships `BVHLoader`, `GLTFLoader`, `SkeletonUtils` and `CCDIKSolver`; there is no C3D loader in its loaders folder — [local install](file:///Users/georgecomerford/Documents/theedge/node_modules/three/examples/jsm/loaders)
- Local measurement: a 90-frame, 24-point clip stored as 16-bit integers was **13 KB, about 9 KB gzipped** (12 KB gzipped as JSON). Stand-in channels from a pitch file, so read it as a size guide
- `retargetClip` takes a bone-name map, hip name, scale and per-bone `localOffsets` — [three.js docs](https://threejs.org/docs/pages/module-SkeletonUtils.html)
- The installed `retarget` code copies the source bone's world rotation onto the target and corrects rest-pose differences only through `localOffsets` you supply — [local source](file:///Users/georgecomerford/Documents/theedge/node_modules/three/examples/jsm/utils/SkeletonUtils.js)
- Users report twisted skin, inverted feet and backward hands, especially with Mixamo rigs, and an off-by-one frame — [three.js forum](https://discourse.threejs.org/t/fixing-skeletonutils-retarget-and-retargetclip-functions/65149)

**Licences**
| Source | Licence found | Use here? |
|---|---|---|
| CMU motion capture | "You may include this data in commercially-sold products, but you may not resell this data directly, even in converted form"; asks for credit — [quoted in the repo README, read from the CMU site in October 2026](file:///Users/georgecomerford/Documents/theedge/archive/pitch-3d/pitcher-asset/README.md) | Yes, with credit |
| Quaternius Universal Base Characters | CC0, about 13k triangles, humanoid rig, glTF — [Quaternius](https://quaternius.com/packs/universalbasecharacters.html) | Best skinned option |
| Mesh2Motion | Code MIT; its art is mixed (CC0, CC-BY, CC-SA) per one report — [CGWorld](https://cgworld.jp/flashnews/01-202608-Mesh2Motion.html) | Check each asset |
| Khronos CesiumMan | CC BY 4.0, plus a separate logo notice — [README](https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/CesiumMan/README.md) | Not a neutral mannequin |
| Mixamo X/Y Bot | FAQ: royalty-free for commercial work (seen in search summary only; direct fetch was refused) — [Adobe FAQ](https://helpx.adobe.com/ca/creative-cloud/faq/mixamo-faq.html). Forum posts say raw files may not be distributed — [Adobe community](https://community.adobe.com/t5/mixamo-discussions/mixamo-faq-licensing-royalties-ownership-eula-and-tos/td-p/13234775) | Avoid: a GLB on a web page is a downloadable file |
| Ready Player Me | Announced wind-down on 31 January 2026 after Netflix bought it — [TechCrunch](https://techcrunch.com/2025/12/19/netflix-acquires-gaming-avatar-maker-ready-player-me/) | No |
| OpenBiomechanics (Driveline) | Data barred from commercial use, including sole proprietors intending profit; paid licence possible. 98 hitters, 677 swings, 360 Hz — [README](https://raw.githubusercontent.com/drivelineresearch/openbiomechanics/main/README.md) | **Not without a paid licence** |
| Capsule body drawn in code | None needed; three.js is MIT | **Yes** |

### Inferences
- Serving joint numbers instead of CMU's files is a softer version of the "converted form" question the repo already flagged, not an answer to it. The clip should be used inside the graphic, never offered as a download, with CMU's credit line on the credits page.
- C3D files hold marker positions, not joints. Anyone using them must compute joint centres first, offline.

### Gaps
- The CMU site did not respond on 27 December 2026, so its terms could not be re-read directly.
- Kenney and Poly Haven licences were not opened.

## Bending one recorded swing to fit each hitter

### Takeaway
Realistic for a small site: **offset curves (motion warping) + analytic two-bone IK, computed offline or once on load.** Full space-time optimisation and learned motion models are more than this needs.

### Cited Findings
- Motion warping (Witkin & Popović, SIGGRAPH 1995): set a few keyframe-like constraints and derive a smooth deformation that keeps the fine detail; whole families of motion can come from one clip — [CMU Robotics Institute](https://www.ri.cmu.edu/publications/motion-warping)
- Retargeting with space-time constraints (Gleicher, SIGGRAPH 1998): name the features that must hold, then solve the whole motion together while keeping its frequency content; shown on motion capture — [paper page](https://graphics.cs.wisc.edu/Papers/1998/Gle98/)
- Game engines use the same idea: named targets plus a time window in which the clip is bent to meet them — [Unreal Engine docs](https://dev.epicgames.com/documentation/en-us/unreal-engine/motion-warping-in-unreal-engine)
- FABRIK finds joint positions by placing points on lines, avoiding rotation angles; its authors report it as much faster than CCD — [Aristidou](https://www.andreasaristidou.com/FABRIK)
- One tutorial prefers CCD for 2–3 bone chains and FABRIK for longer ones like spines — [Vulkan docs](https://docs.vulkan.org/tutorial/latest/Advanced_glTF/Procedural_Animation_IK/03_fabrik.html)
- three.js `CCDIKSolver` needs a `SkinnedMesh` and matches position only; it cannot set hand or foot direction — [source](https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/jsm/animation/CCDIKSolver.js)
- The repo's pitcher pipeline already did foot locking with two-bone leg IK and measured 0.00 in of front-foot slide — [local README](file:///Users/georgecomerford/Documents/theedge/archive/pitch-3d/pitcher-asset/README.md)

### Inferences
**The method, in order, for each hitter**
1. **Mirror** for the other batting side.
2. **Scale** the skeleton by height, all limbs together. Do not guess limb proportions.
3. **Feet:** move each planted foot to its measured spot, blending from stance to stride. Keep it fixed while planted.
4. **Bat at contact:** compute as in the recipe; take the difference from the recorded bat.
5. **Spread that difference over time** with a smooth 0 → 1 → fade curve. Blend rotations as quaternions, not angles.
6. **Pelvis and chest:** take up a share of the hand movement first (small shift, small tilt), or the arms will look stretched.
7. **Hands:** both wrists attach to fixed points on the bat handle, every frame.
8. **Elbows and knees:** exact two-bone solution. Keep the recorded bend direction so elbows never flip.
9. **Head:** keep it aimed at the ball.
10. **Timing:** stretch or squeeze time so the sweet spot reaches his measured bat speed at contact. Slow motion is a display choice; show the true speed as a number.
11. **Check by number:** foot slide, bone lengths, hands-to-bat distance, joint limits, and that the drawn bat reproduces his attack angle, direction and tilt within about half a degree.

**Limits**
- Clamp the warp. If a hitter is too far from the recording (extreme crouch, very wide stance), record a second base swing rather than bend harder. Two or three bases (compact, tall, wide) is a sensible later step.
- Moving the "late / early" slider should move contact and re-solve the pose, not play a new swing.

| Method | Verdict |
|---|---|
| Analytic two-bone IK | **Use** for arms and legs: exact, instant, stable |
| Offset curves / motion warping | **Use** for the whole body |
| Time warping | **Use**, mildly |
| FABRIK | Optional, for the spine only |
| `CCDIKSolver` | No: position only, needs a skinned mesh |
| Space-time optimisation | No: strong, but a research project; reconsider if smoothing cannot hide pops |
| Blending hand-made early/late poses | No: this is the current mockup's weakness |

### Gaps
- No public worked example of warping a baseball swing to Statcast bat metrics was found.
- The full Witkin and Gleicher papers were not read, only their abstracts.

## Recovering a swing from video

### Takeaway
Do not trace or extract swings from broadcast footage. It is too coarse at the moment that matters, it does not give the bat, the best tools carry licence limits, and MLB's terms bar derivative works. One-camera tools are only reasonable on **footage you film yourself, with consent**, at a high frame rate.

### Cited Findings

**Accuracy**
- State-of-the-art single-camera 3D error on fast athletic motion was **214 mm per joint, down to 65 mm after sport-specific training**; joint angles tracked well, velocities less so — [AthletePose3D](https://arxiv.org/abs/2503.07499)
- SAM 3D Body reports 54.8 (3DPW) and 61.7 (EMDB) joint error on everyday-motion benchmarks, and describes itself as single-image — [Meta repo](https://github.com/facebookresearch/sam-3d-body)
- Even multi-camera systems differed from marker capture by about 52 mm (Theia3D) and 57 mm (Hawk-Eye) for pitchers (figures seen in search summary; the page itself did not load) — [2025 study](https://pubmed.ncbi.nlm.nih.gov/41294254/)
- A Baseball Prospectus trial on Savant's roughly 60 fps single-angle video (YOLOv8 + RTMPose + MotionBERT) had no true 3D reference, was judged by eye, called the frame rate "not ideal", noted occlusion, and gave image-relative units — [Baseball Prospectus](https://www.baseballprospectus.com/news/article/93823/prospectus-feature-utilizing-single-angle-broadcast-feeds-and-computer-vision-to-extract-3d-mlb-biomechanical-data/)
- A 2026 preprint claims sub-degree agreement on 16 **pitching** metrics from broadcast video — [arXiv 2603.04874](https://arxiv.org/html/2603.04874). It measures at three set moments and gives no per-metric errors, so it does not show that a full swing can be recovered

**Licences**
| Tool | Finding |
|---|---|
| SMPL body model | Commercial use prohibited without a separate licence — [SMPL](https://smpl.is.tue.mpg.de/modellicense.html) |
| WHAM | Code is MIT — [licence](https://raw.githubusercontent.com/yohanshin/WHAM/main/LICENSE) — but you must register for SMPL models — [repo](https://github.com/yohanshin/WHAM). So not commercially clean |
| GVHMR | Commercial use not licensed, except features mainly for human health — [licence](https://raw.githubusercontent.com/zju3dv/GVHMR/main/LICENSE) |
| Sapiens (v1) | CC BY-NC 4.0 — [licence](https://raw.githubusercontent.com/facebookresearch/sapiens/main/LICENSE) |
| MotionBERT | Code Apache 2.0 — [licence](https://raw.githubusercontent.com/Walter0807/MotionBERT/main/LICENSE). Training-data terms not checked |
| **SAM 3D Body** | Broad royalty-free grant, no non-commercial limit found; bars military uses, reverse engineering — [SAM License](https://raw.githubusercontent.com/facebookresearch/sam-3d-body/main/LICENSE) |
| **MHR** (its body rig) | Apache 2.0, does not use SMPL — [licence](https://raw.githubusercontent.com/facebookresearch/MHR/main/LICENSE) |

**Rights**
- MLB's terms allow private, non-commercial use, and bar reproducing or preparing derivative works and using automated scripts to collect information — [MLB terms](https://www.mlb.com/official-information/terms-of-use)

### Inferences
- **Arithmetic:** a 75 mph sweet spot moves 110 ft/s, so **1.8 ft between frames at 60 fps and 3.7 ft at 30 fps**. A swing of about 0.15 s is 9 frames at 60 fps, or 4–5 at 30.
- Body-pose tools do not output a bat, so the most important object would still be missing.
- Joint error of 60 mm is wider than the forearm being drawn. It is fine for an "it looks like a swing" base clip after smoothing; it is not fine for a claim about a named hitter.
- Tracing Savant's own clip has the same rights problem, and would copy their average of a named player.
- **Cleanest self-made option:** film one consenting amateur or college hitter at 240 fps from two or more angles, run SAM 3D Body per frame, smooth, lock feet, and set the bat by hand from the footage. More work than CMU, but the rights are simple.

### Gaps
- No published accuracy test of single-camera 3D pose on **batting** was found.
- Not legal advice. The final part of MLB's terms was not read. Commercial terms of OpenCap's hosted capture service were not checked.

## Pre-rendered video versus live 3D

### Takeaway
**Live 3D wins for this page**, because the slider, camera angles and per-hitter numbers are the product. Pre-rendered stills are the right fallback and share image.

### Cited Findings
- Savant's page holds a plain HTML video element fed by one MP4 per hitter and season — [page source](https://baseballsavant.mlb.com/leaderboard/bat-tracking/swing-path-attack-angle)
- Savant says the visuals are generated monthly for qualifying hitters — [same page](https://baseballsavant.mlb.com/leaderboard/bat-tracking/swing-path-attack-angle)
- Local measurement: one 2026 clip was **19.7 MB**: 30 seconds, 1280×720, 60 fps, about 5.2 Mbps

### Inferences
| | Live 3D | Pre-rendered video | Image sequence |
|---|---|---|---|
| First view | ~134 KB code (shared with other pages) + ~10 KB swing | About 20 MB at Savant's settings; far less if short and compressed | Usually several MB |
| Any camera, any contact point | Yes | No | One axis only |
| New hitter | Just new numbers | Re-render and store | Re-render and store |
| Text | Sharp HTML, any width | Baked in, small at 390px | Can overlay |
| Look | Depends on phone | Identical everywhere, can be richer | Identical |
| Battery | Higher while playing | Lower | Middle |

- Savant's side panels are baked into a 1280-wide video, so they shrink on a phone. A light page with real HTML labels beats it there most easily.
- Best mix: a pre-made still for first paint and reduced motion; live 3D on approach or tap; short MP4 only for social posts, through the export tools already in the project.

### Gaps
- Battery use and frame rate were not measured on phones; those rows are judgement.
