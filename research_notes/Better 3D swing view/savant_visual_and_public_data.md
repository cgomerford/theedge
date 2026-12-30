# How Baseball Savant builds its 3D swing visual, and what hitter swing / bat / body data is public

Checked 27 Dec 2026. "Observed" = seen directly in a page's HTML/JS, one CSV, one game feed, or four public videos (Caminero 2025 and 2026, Kurtz 2026, Walker 2026). Access limits: every mlb.com news, glossary, story and video page tried returned HTTP 406 to the fetch tool, and the MLB Technology Blog returned 403. Facts from those pages come from search-result extracts and are marked "(search extract)". The Terms of Use page did load.

## How is the Savant visual built, and what data drives it?

### Takeaway
It is a pre-rendered 30-second, 60 fps video per hitter, season and side, which Savant calls the hitter's "season average swing". The skeleton differs between hitters, so it looks driven by real tracked joints, but MLB publishes neither those joints nor (that I could find) the averaging method.

### Cited Findings
- Savant, 20 May 2025: "Dynamic visual at top of page shows any hitter's season average swing." This is the only official statement found on averaged vs single swing — [Savant changelog](https://baseballsavant.mlb.com/changelog/2025-05-20-swing-path-attack-angle)
- "Swing visuals on this leaderboard are generated monthly for qualifying hitters." — [Swing path leaderboard](https://baseballsavant.mlb.com/leaderboard/bat-tracking/swing-path-attack-angle)
- Observed: the player script loads one MP4 and one poster PNG from `builds.mlbstatic.com/baseballsavant.mlb.com/swing-path/normal-splinter/{cut|posterized}/{playerId}-{year}-{batSide}`. No joint, 3D-model or JSON file is requested. The callout buttons only jump the video: attack angle 10.0 s, attack direction 12.3 s, tilt 16.88 s. The opening swing segment ends at 2.8 s — [Savant page script](https://builds.mlbstatic.com/baseballsavant.mlb.com/v1/sections/leaderboard/builds/ecda6297ed4fc4c250f311819beb84921fcb60ed/scripts/build/dynamic-aggregate/bat-tracking-swing-path.js)
- Observed: 1280x720, H.264, 60 fps, 30 s — [Caminero 2026 video](https://builds.mlbstatic.com/baseballsavant.mlb.com/swing-path/normal-splinter/cut/691406-2026-R.mp4)
- Observed skeleton: about 20 white joint dots, 10 a side: shoulder, elbow, wrist, hand, hip, knee, ankle, heel, big toe, small toe. **No head, neck or spine is drawn**; the torso is a four-sided frame joining shoulders and hips. The dots carry no labels, so the names are my reading — [same video](https://builds.mlbstatic.com/baseballsavant.mlb.com/swing-path/normal-splinter/cut/691406-2026-R.mp4)
- Observed scene: dark navy; flat teal limbs; wood-textured bat; translucent grey bat ghosts; plate, box outlines and a floor grid that fades out; red arrow for the sweet spot's speed and direction; seamed ball with a trail — [same video](https://builds.mlbstatic.com/baseballsavant.mlb.com/swing-path/normal-splinter/cut/691406-2026-R.mp4)
- Observed sequence: slowed swing from an open-side view → freeze at impact with attack angle → camera moves overhead for attack direction → camera moves down the line for tilt, shown as a green disc → orbit → full ghost trail — [same video](https://builds.mlbstatic.com/baseballsavant.mlb.com/swing-path/normal-splinter/cut/691406-2026-R.mp4)
- Observed: the figures shown match the season table after rounding. Caminero 2026: 79.4 mph → 79; attack angle 8.37° → 8°; pull 6.57° → 7°; tilt 24.86° → 25° — [leaderboard](https://baseballsavant.mlb.com/leaderboard/bat-tracking/swing-path-attack-angle)
- Observed: stride, knee bend, hand height and bat start angle differ between Caminero, Walker and Kurtz (Kurtz starts with a much more upright bat) — [Kurtz 2026 video](https://builds.mlbstatic.com/baseballsavant.mlb.com/swing-path/normal-splinter/cut/701762-2026-L.mp4)
- Cameras: 12 Hawk-Eye cameras per park. Five high-frame-rate ones for pitch and bat went from 100 to 300 fps in 2023 (search extract) — [MLB glossary](https://www.mlb.com/glossary/statcast?mm-view=app); the 12 cameras and 300 fps upgrade are confirmed by [Sports Illustrated](https://www.si.com/mlb/2023/11/15/how-it-works-mlb-pitch-tracking-baseball-statcast)
- Why 300 fps: at 100 fps "the bat moves so much between frames that you can't get a good read on how fast the bat has moved" (Ben Jedlovec) — [Sports Illustrated](https://www.si.com/mlb/2023/11/15/how-it-works-mlb-pitch-tracking-baseball-statcast)
- Pose: every player "at 30 frames per second, with 18 unique points on each player's body" (describes the 2020-era system) — [Google Cloud](https://cloud.google.com/blog/products/data-analytics/mlb-pitches-new-data-uses-with-google-cloud-services)
- Hawk-Eye's current SkeleTRACK product tracks "29 key skeletal points" — [Hawk-Eye](https://hawkeyeinnovations.com/news/4216051/defining-the-sports-experiences-of-tomorrow-datadriven-virtual-recreations). In Japan's NPB, four 300 fps cameras cover pitcher and batter — [Hawk-Eye NPB](https://hawkeyeinnovations.com/npb)
- Savant's page links bat tracking to an MLB post titled "Introducing Statcast 2023: High Frame Rate Bat and Biomechanics Tracking" (could not be opened) — [link target](https://technology.mlblogs.com/introducing-statcast-2023-high-frame-rate-bat-and-biomechanics-tracking-3844890264a6)

### Inferences
- The skeleton probably comes from 300 fps biomechanics tracking, not the older 18-point/30 fps feed: it has separate heel and toe points and moves smoothly over about 0.12 s, which 30 fps would cover in roughly four frames.
- It is probably an average of many swings aligned at impact, given "season average swing" and the matching season averages. A representative swing adjusted to the averages cannot be ruled out.
- Our figure's head has no counterpart in Savant's visual. Head, shoulder, elbow, hand and knee positions in ours are illustration, not measurement.

### Gaps
- Not found: MLB's averaging method, minimum swings, rendering software, or official joint list for this visual. No Tango, Petriello or Adler explanation of how it is made turned up.
- Current MLB pose point count is unclear: 18 (MLB-era sources) vs 29 (Hawk-Eye product page). No source ties 29 to MLB.

## Is any joint, pose or frame-by-frame bat data public for hitters?

### Takeaway
I found no public download of MLB hitter joints or bat path. The only per-hitter body measurements found are **three foot points per foot at three moments, plus hip-midpoint position**. Everything above the ankle except the hip midpoint has to be modelled.

### Cited Findings
**What exists**
- Observed, batting-stance page: average x/y for big toe, small toe and heel of each foot at three moments (suffix 0, 1, 2), plus foot separation, foot angle, batter position and intercept point. Page labels for the moments are Stance, At Pitch Release and At Bat-Ball Intercept. No heights are given — [Batting stance page](https://baseballsavant.mlb.com/visuals/batting-stance)
- Batter position is "center of mass (defined as the midpoint of their hips)" — [Batting stance page](https://baseballsavant.mlb.com/visuals/batting-stance)
- The stance page has filters for contact type (in play / foul / whiff), month, strikes and more, and a CSV button — [Batting stance page](https://baseballsavant.mlb.com/visuals/batting-stance)

**What was checked and has no pose or bat path**
- Swing-path leaderboard data: season averages only (209 rows in the default 2026 view) — [leaderboard](https://baseballsavant.mlb.com/leaderboard/bat-tracking/swing-path-attack-angle)
- Statcast Search CSV: one value per swing per metric — [CSV docs](https://baseballsavant.mlb.com/csv-docs)
- MLB Stats API live feed, one 2026 game: no bat-speed, swing, joint or pose fields — [example feed](https://statsapi.mlb.com/api/v1.1/game/823626/feed/live)
- Savant game feed, same game: `batSpeed` and `isSword` per pitch, no path or pose — [example feed](https://baseballsavant.mlb.com/gf?game_pk=823626)
- Gameday 3D recreates games from Hawk-Eye/Statcast data in "a homegrown 3D environment" (search extract). No documented public pose download was found — [MLB guide](https://www.mlb.com/news/mlb-gameday-3d-guide)
- FieldVision uses pose data MLB stores in its own Bigtable database — [Google Cloud](https://cloud.google.com/blog/products/data-analytics/mlb-pitches-new-data-uses-with-google-cloud-services)
- Hawk-Eye pose data "is typically available to the home team that owns the stadium" — [University of Waterloo](https://uwaterloo.ca/news/media/pitchernet-helps-researchers-throw-strikes-ai-analysis)

**Alternatives**
- Driveline OpenBiomechanics: 677 lab swings, 98 athletes, 360 Hz motion capture. Not identified MLB hitters. Licence CC BY-NC-SA 4.0: "this data cannot be used for commercial purposes" without a paid written licence; people working for pro sports organisations are barred — [GitHub](https://github.com/drivelineresearch/openbiomechanics)
- A 2026 paper derives 3D pose from broadcast video for 119,561 pitches, but covers pitchers and does not state a data release — [arXiv 2603.04874](https://arxiv.org/html/2603.04874v1)

### Inferences
- Most accurate honest figure: real feet at three moments, real hip-midpoint position, real contact point and real bat direction at contact; joints in between solved by inverse kinematics and labelled as modelled.
- Hip height, body height proportions and stride timing between the three moments are not measured publicly.

### Gaps
- "Not found" is not proof of absence. I did not inspect Gameday 3D's network traffic, and did not search Kaggle exhaustively.

## Which other bat-tracking fields are public, and when is each measured?

### Takeaway
Fields not on the "already used" list: swing length, miss distance, squared-up, blast, competitive-swing flag/rate, and 2026's three-way swing timing. The bat-speed curve is shown only inside the video; I found no numbers for it.

### Cited Findings
| Field | Definition / moment | Per swing? | Source |
|---|---|---|---|
| Bat speed | At the sweet spot, "six inches from the head of the bat"; season figure averages the fastest 90% | Yes | [Bat tracking](https://baseballsavant.mlb.com/leaderboard/bat-tracking) |
| Swing length | Total feet travelled by the bat **head**, "from start of tracking data until impact point" | Yes | [Bat tracking](https://baseballsavant.mlb.com/leaderboard/bat-tracking) |
| Swing path tilt | Plane of the bat's path over the 40 ms before contact, "approximates a slice of a flat disc" | Yes | [CSV docs](https://baseballsavant.mlb.com/csv-docs) |
| Attack angle | Vertical direction of the sweet spot at impact | Yes | [CSV docs](https://baseballsavant.mlb.com/csv-docs) |
| Attack direction | Horizontal direction of the sweet spot at impact, vs home-to-center line | Yes | [CSV docs](https://baseballsavant.mlb.com/csv-docs) |
| Intercept x and y vs batter | Inches from hip midpoint to the bat/ball intercept, sideways and toward the mound | Yes | [CSV docs](https://baseballsavant.mlb.com/csv-docs) |
| Miss distance (June 2026) | Inches between ball and top half of bat at closest approach; blank on contact in the CSV sampled | Yes | [Timing page](https://baseballsavant.mlb.com/leaderboard/bat-tracking/swing-timing-miss-distance?type=batter) |
| Swing timing x / y / z (June 2026) | Closest point. Centered = within 4 in; on time = within 7 ms; lined up = within 2 in. Season shares and average offsets | Not in the CSV sampled | [Timing page](https://baseballsavant.mlb.com/leaderboard/bat-tracking/swing-timing-miss-distance?type=batter) |
| Perfect contact % / Flawed swing % | All three timing categories good / none good | No | [Changelog](https://baseballsavant.mlb.com/changelog) |
| Squared-up | Exit velocity vs the maximum possible for that swing and pitch speed | Not in the CSV sampled | [Bat tracking](https://baseballsavant.mlb.com/leaderboard/bat-tracking) |
| Blast | Squared-up plus a fast swing | Not in the CSV sampled | [Bat tracking](https://baseballsavant.mlb.com/leaderboard/bat-tracking) |
| Competitive swing | Fastest 90% of swings, plus 60+ mph swings with 90+ mph exit velocity | Share only | [Bat tracking](https://baseballsavant.mlb.com/leaderboard/bat-tracking) |
| Sword | Non-competitive, ugly-looking swing | Yes (`isSword`) | [Savant game feed](https://baseballsavant.mlb.com/gf?game_pk=823626) |

- On a whiff, attack angle and intercept are taken when the bat is closest to the ball — [FanGraphs article](https://blogs.fangraphs.com/test-driving-statcasts-newest-bat-tracking-metrics)
- `plate_x`/`plate_z` were front-of-plate "through 2025" — [CSV docs](https://baseballsavant.mlb.com/csv-docs)
- Observed bat-speed curve: evenly spaced dots from about 0 mph to impact, vertical axis 0–90, **no time labels**. Caminero 2026 has about 38 dots, with gridlines every 9 — [video](https://builds.mlbstatic.com/baseballsavant.mlb.com/swing-path/normal-splinter/cut/691406-2026-R.mp4)
- Approximate values I read off that curve: 10 mph at 27 frames before impact, 28 at 18, 63 at 9, 79–80 at impact. Shape and length vary by hitter — [same video](https://builds.mlbstatic.com/baseballsavant.mlb.com/swing-path/normal-splinter/cut/691406-2026-R.mp4)

### Inferences
- If each dot is one 300 fps frame, gridlines are 30 ms apart and Caminero's swing lasts about 123 ms. Check: that curve then covers about 6.2 ft of sweet-spot travel, plausible against his 7.9–9.3 ft bat-**head** lengths in one sampled game. The 300 fps reading is not stated by MLB.
- An S-shaped speed curve could be modelled per hitter by fixing its end at his bat speed and its area to his swing length. It must be labelled modelled.
- Contact height is not published as a field, but can be estimated per swing from the public pitch trajectory at the intercept depth. Depth relative to the plate also needs the batter's position, which I found only as an average.
- Vertical bat angle, bat barrel angle at contact, hand path, bat length and time to contact were not found as public fields. Tilt is a path-plane angle, not the bat's own angle.
- Timing y offsets look like milliseconds and x/z like inches, from the category cut-offs; the page data does not label units.

### Gaps
- No numeric source for the speed curve found. Reading it off MLB's video for reuse raises the terms questions below.

## What do MLB's terms say about commercial third-party use?

### Takeaway
The terms restrict use to personal, non-commercial purposes, require written permission to reproduce or make derivative works, and prohibit automated scripts. How they apply to raw statistics is not addressed in the text I read; that needs a lawyer or MLB.

### Cited Findings
Terms of Use, "LAST UPDATED: MARCH 11, 2025". Quotes were extracted by a fetch tool and should be re-checked in a browser before anyone relies on them.
- Section 1: "Except for downloading one copy of the MLB Digital Properties on any single device for your personal, non-commercial home use" ... "you must not reproduce, prepare derivative works based upon, distribute, perform or display the MLB Digital Properties without first obtaining the written permission of MLB" — [MLB Terms](https://www.mlb.com/official-information/terms-of-use)
- Section 1(xi), prohibited conduct: "use automated scripts to collect information from or otherwise interact with the MLB Digital Properties" — [MLB Terms](https://www.mlb.com/official-information/terms-of-use)
- Section 4: services are "provided for your private, non-commercial use and you may not distribute, modify, translate, rebroadcast, transmit, stream, perform or create derivative works of them" (joined from two extracts) — [MLB Terms](https://www.mlb.com/official-information/terms-of-use)
- The extract found no clause specifically on statistics, and Baseball Savant is not named in the "MLB Digital Properties" definition, which does include other MLB-controlled products — [MLB Terms](https://www.mlb.com/official-information/terms-of-use)
- Savant's footer "Terms of Use" link points to this same MLB.com page, beside "© MLB Advanced Media, LP. All rights reserved." — [Savant](https://baseballsavant.mlb.com/changelog)

### Inferences
- Copying, embedding, tracing frames from, or extracting the speed curve from the Savant video is the most exposed route, because the video is MLB's creative work and "derivative works" are named. An original figure drawn from numbers is a different case, but the automated-script clause still bears on how the numbers are collected.
- Savant offers CSV downloads itself, which sits awkwardly beside the script clause. No text found resolves it.

### Gaps
- No Savant-specific data licence or commercial API terms were found. Not legal advice.

## How do broadcasts and other products show swings, and what makes them look good?

### Takeaway
Evidence is thin: I found no source documenting a Fox, ESPN or Apple TV 3D swing graphic. The useful lessons come from Savant's own video and from Hawk-Eye's animated broadcasts.

### Cited Findings
- MLB publishes clips titled "Visualizing [player]'s swing using bat tracking technology" and "[player]'s swing path, attack angle" (titles only; pages would not load) — [Schwarber example](https://www.mlb.com/video/visualizing-kyle-schwarber-s-swing-using-bat-tracking-technology-x3165)
- FieldVision can "generate replays from any position on the field" — [Google Cloud](https://cloud.google.com/blog/products/data-analytics/mlb-pitches-new-data-uses-with-google-cloud-services)
- NPB: SkeleTRACK data drives animated broadcasts through the Beyond Sports engine, with Hello Kitty characters — [Hawk-Eye NPB](https://hawkeyeinnovations.com/npb)
- ESPN and Beyond Sports made a real-time animated NBA game in 2024; no MLB equivalent was found — [Sports Video Group](https://www.sportsvideo.org/2024/12/20/sonys-beyond-sports-teams-up-with-espn-for-first-real-time-animated-alternate-presentation-of-an-nba-game/)

### Inferences
What makes Savant's version read well, from watching it:
- Real motion does most of the work; the drawing is very simple (flat limbs, dots, no head).
- One idea at a time: freeze, move the camera to the angle where that number is visible, then show one callout. Attack direction uses overhead; tilt uses a side-on view of the disc.
- Ghosts are at even time steps, so widening gaps show the bat speeding up.
- Plate, boxes and grid give scale. Bat, ball and arrow are the only strongly contrasting objects.
- The figure is slowed down a lot: about 0.12 s of swing plays over roughly 1.5 s.

### Gaps
- Fox, ESPN, Apple TV: no usable sources in two searches. Hawk-Eye's marketing page gives no rendering detail.
