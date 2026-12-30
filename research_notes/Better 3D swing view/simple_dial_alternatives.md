# Simple dial-style alternatives to the 3D swing figure

Researched 27 December 2026. Labels used below:
- **[opened]**: I read the page, paper or image itself.
- **[search summary]**: I only saw a search engine's summary; open it before quoting.
- **[measured]**: I worked it out from a Baseball Savant swing-path CSV already saved in this session's scratch folder. Pool: 443 hitters with 200+ competitive swings; Caminero's row matches his 2026 Savant visual.
- **[judgement]**: my own design opinion.

Example hitter throughout: Junior Caminero (79 mph, 8° up, 7° pull, 25° tilt, 1,064 swings).

## Objective: the ranked shortlist

### Takeaway
Build **"Three windows, one ball"**: three plain pictures (from the side, from above, from behind) plus one straight bat-speed line, all driven by the slider the owner likes. Under it, always show **Late / On it / Early** with results. Drop the speedometer. Do not lead with attack angle: for most hitters the difference from the league is too small to see.

### Cited Findings

**What the real numbers say about the drawing [measured]**

| Measure | League middle | Middle half | 5th to 95th percentile | Caminero | His place |
|---|---|---|---|---|---|
| Bat speed | 71.9 mph | 70.0 to 73.7 | 67.9 to 76.2 | 79.4 | fastest of 443 |
| Attack angle | 9.9° up | 7.7 to 12.6 | 4.5 to 15.7 | 8.4 | inside the middle half |
| Attack direction | 2.2° pull | 5.6 pull to 0.4 opposite | 8.7 pull to 5.8 opposite | 6.6 pull | more to pull than 82% |
| Swing tilt | 32.3° | 29.4 to 34.7 | 25.9 to 38.7 | 24.9 | flatter than 97% |
| Contact in front of body | 31.2 in | 28.9 to 33.5 | 25.6 to 37.4 | 37.6 | farther out than 96% |

Source of the underlying fields: [Baseball Savant swing path leaderboard](https://baseballsavant.mlb.com/leaderboard/bat-tracking/swing-path-attack-angle).

- On a line 100 px long, the 2° between Caminero and the league is about 3.5 px at the tip. On a line 280 px long (a full phone card) it is about 10 px. The 7° tilt gap is about 28 px on a 230 px bat. [measured]
- I drew the four panels at 390 px wide to test this (scratch sketch, not a mockup): tilt and bat speed read immediately; attack angle barely separates even at full width; attack direction leaves a wide empty panel unless a field fills it. [judgement, from the sketch]
- Caminero's real story is therefore **fastest bat, very flat swing, meets it far out in front**. His attack angle is ordinary. A layout giving four equal dials hides that. [judgement]

**Design 1 (recommended): "Three windows, one ball"** - the dial cluster of real pictures

- *Drawn:* four panels. In every panel his mark is solid orange, the league middle is a dashed ink line, and the middle half of hitters is a sand band.
  1. **From behind (first and largest):** a real bat shape pivoting at the hands, against a thin "level" line. 25° tilt, league 32°.
  2. **From above:** bat, ball and home plate, with a short arrow the way the bat is moving, laid over a small ballpark outline. 7° pull, league 2° pull. The field fills the empty space and gives "pull side" a meaning.
  3. **From the side:** the ball at the left edge and a long shallow wedge across the full card width, not a round dial. 8° up, league 10° up.
  4. **Bat speed:** a straight 60 to 80 mph line with an orange dot, a league tick and the band.
- *Moves:* one slider, "where he meets the ball" (deep to out in front). The ball slides in the side and above panels; the bat and arrow turn; numbers, league-at-that-depth and sample update together. Tilt and speed move only where a by-depth figure exists; otherwise they stay still and say "season".
- *Three seconds:* "his bat is flatter than the dashed one, and faster than nearly everyone's."
- *Expert gets:* exact values, league at the same depth, middle half, swing count, pitch-type filter.
- *Phone:* one column in the order tilt, speed, above, side. Slider sticks to the bottom while the panels are in view, thumb area 44 px or more, plus Late / On it / Early buttons that jump to three stops.
- *Tags:* a fixed rule may add a neutral label such as "flatter than 97%" or "usual range". No sentences written about the player and no colour for good or bad.
- *Risk:* close to Savant's own right-hand panels, which already use a bat, plate and mini-figure. What makes it ours is the slider, league at that depth, the middle-half band, larger pictures and the results row.

**Design 2: "Late, On it, Early"** - three still pictures, nothing to operate

- *Drawn:* three identical side views in a row, ball at his late, usual and early spots, bat angle drawn at each, a league ghost in each, and under each: exit speed, misses, ground balls, with league and sample.
- *Moves:* nothing. Tapping a picture sets the slider in Design 1.
- *Three seconds:* "when he is early the bat is climbing; when he is late it is level", and what happened each time.
- *Expert gets:* three-way comparison without remembering earlier slider positions; pitch-type switch.
- *Phone:* stack as three short rows (picture left, three numbers right), not three tiny columns.
- *Use:* always shown under Design 1 or 3. It already half exists in `mockups/swing-from-above.html`.

**Design 3 (the hybrid): "Still hitter, moving bat"**

- *Drawn:* one flat, pale sand silhouette in a contact pose, from behind. No joints, no face, no 3D. On top, in full colour: his bat, a dashed league bat, the ball.
- *Moves:* only the bat and ball. A two-way switch (From behind / From above) changes the picture rather than orbiting a camera.
- *Three seconds:* a person is swinging flat; the ghost bat is steeper.
- *Expert gets:* the same numbers and slider as Design 1, one picture at a time.
- *Phone:* one 326 px wide picture, number chips below it, slider, then Design 2.
- *Label:* "Body is a drawing. Bat angles are measured."
- *Risk:* the body carries no data, so it must stay pale. Two hand-drawn silhouettes are needed, mirrored for left-handed hitters.

**Design 4: "Swing lines"** - the most accurate, for the Overview card and for depth

- *Drawn:* five straight rows (speed, tilt, up or level, pull or opposite, where he meets it). Each has a tiny drawing at both ends (flat bat and steep bat, for example), the middle-half band, league tick, orange dot, number and league number.
- *Moves:* nothing; dots shift if the slider is present.
- *Three seconds:* which one or two of the five sit outside the band.
- *Expert gets:* the fastest exact reading of all five, easily repeated by pitch type or season.
- *Weak spot:* explains nothing about what a tilt is. Best as the small version beside a picture, not alone.

**Design 5: "Where the bat points"** - one picture for one question

- *Drawn:* the ballpark from above, his arrow and the dashed league arrow from home plate, plus his real balls in play from the chosen depth.
- *Moves:* the slider swings the arrow from the opposite field to the pull side.
- *Three seconds:* "out in front, he points at left field."
- *Expert gets:* arrow against actual spray, by depth and pitch type.
- *Why it helps:* 7° against 2° is hard to feel, but at 300 feet it is about 26 feet sideways (my arithmetic).
- *Risk:* people read the arrow as ball flight. Keep the existing line "the way the bat is travelling, not where the ball must go". Good as the "from above" panel of Design 1.

**Design 6 (not recommended): cream restyle of the speedometer and round dials**

- Familiar, quick to build, but it spends most space on the least readable form, needs coloured zones to look like a gauge, and resembles Savant most.

### Inferences
- Order to build: Design 2 (mostly exists), then Design 1's tilt and speed panels, then above and side, then Design 4 for the Overview. Design 3 is an optional swap for the "from behind" panel. [judgement]
- If the 3D figure does ship, Designs 2 and 4 still belong beside it, so none of that work is wasted. [judgement]
- Cheap test before building: show the first screen to five casual fans for three seconds and ask "what is different about his swing?" Pass if most mention flat or fast. [judgement]

### Gaps
- No design here has been tested with users. The sketch was judged by me only.
- Confirm the by-depth and by-pitch-type samples hold for tilt and bat speed; the current mockup shows those two as season figures.

## How do the leading swing products show these measures, and what is clear or confusing?

### Takeaway
They converge on the same pattern: one flat picture per angle, each from the camera position that makes the angle visible, with a big number. The common confusions are mixing up bat angle and ball angle, too many linked numbers at once, and treating a noisy angle as exact.

### Cited Findings

**Baseball Savant**
- I viewed the 2026 Caminero swing video frame by frame [opened]. Left panel: bat speed 79 mph on a speedometer with a dashed league needle at 72, and a speed-through-the-swing curve. Right panels: attack angle as a ball with a red wedge and white dashed league line; attack direction as a bat over home plate and batter's boxes from above; tilt as a lime line across a mini-figure with a dashed league line and a flat/steep arrow. Each says "MLB AVG". The video stops at contact and calls out one angle at a time. — [Savant swing path page](https://baseballsavant.mlb.com/leaderboard/bat-tracking/swing-path-attack-angle)
- On that speedometer 0 and 50 mph sit almost together while 60, 70 and 80 are spread out, and everything above the league needle is red. [opened, same video]
- In the small attack-angle panel, his 8° arrow and the league 10° line nearly overlap. [opened, same video]
- Savant defines tilt neutrally: "A higher tilt indicates a 'steeper' swing, while a lower tilt indicates a 'flatter' swing." It does set an "Ideal Attack Angle" of 5 to 20°. It also says an early swing tends to more pull and a higher attack angle. [opened] — [Savant](https://baseballsavant.mlb.com/leaderboard/bat-tracking/swing-path-attack-angle)
- MLB's glossary gives league averages of about 10° (attack angle), 2° pull and 32° tilt, and stresses that the first two largely reflect timing. [search summary; mlb.com refused my fetch] — [Attack Angle](https://www.mlb.com/glossary/statcast/attack-angle), [Attack Direction](https://www.mlb.com/glossary/statcast/attack-direction), [Swing Path](https://www.mlb.com/glossary/statcast/swing-path-tilt)
- MLB publishes short "Visualizing [player]'s swing" clips tied to 2026 games. [search summary; not watched] — [MLB.com example](https://www.mlb.com/video/visualizing-kyle-tucker-s-swing-using-bat-tracking-technology-x0758)

**Blast Motion**
- Shows green ("Leave it alone"), yellow (drifting) and red (off target), with scores on a 20 to 80 scale above raw measurements. Its own guide warns that people confuse scores with measurements, and advises: "Treat Attack Angle as directional, not exact, and trust the trend." Also "One swing lies." [opened] — [Blast guide](https://blastmotion.com/?p=123708)
- Separates attack angle (the bat) from launch angle (the ball), and shows a 3D trace of the barrel over video. [opened] — [Blast attack angle](https://blastmotion.com/blog/what-is-attack-angle-in-baseball/)
- Blast's target is 6 to 14° and it quotes an MLB average of about 8°, against Statcast's 5 to 20° and about 10°. Different systems, so never mix them. [opened for Blast] — [Blast](https://blastmotion.com/blog/what-is-attack-angle-in-baseball/)
- One coach writes that the measures affect each other and players can find them very confusing, so simplifying is essential. [search summary; one opinion; page refused my fetch] — [Coach's post](https://medium.com/@jgelnar7/becoming-a-data-driven-program-part-2-blast-bat-sensors-8f3d25574e6)

**Diamond Kinetics SwingTracker**
- A 3D swing viewable from the open side, front, back or over the top, with two swings side by side; the reviewer calls it more user friendly than before and praises its simple line graph. [opened] — [Pro Baseball Insider](https://probaseballinsider.com/review-diamond-kinetics-swing-tracker/)

**HitTrax and Rapsodo**
- They mainly show what happens after contact. A coaching group merges Blast, HitTrax and K-Vest using tables, spray charts, a point-of-impact chart and trend lines, not dials. [opened] — [Rockland Peak Performance](https://rocklandpeakperformance.com/?p=31235)

**Trackman**
- Same three ideas as ours: attack angle (vertical), club path (left or right of target) and swing plane, "The vertical angle of the plane relative to the horizon", typically 45 to 50° for a driver. [opened] — [Swing plane](https://www.trackman.com/blog/golf/what-is-swing-plane), [Club path](https://www.trackman.com/blog/golf/club-path)
- Path is described as in-to-out or out-to-in, with the best value depending on the shot wanted. That is a good model for "different, not better". [opened] — [Club path](https://www.trackman.com/blog/golf/club-path)

**Foresight GCQuad**
- A reviewer praises "excellent club graphics that intuitively show you what the club was doing at impact and the associated numbers", while calling the app "somewhat archaic". [opened] — [Golf Monthly](https://golfmonthly.com/reviews/golf-tech-and-training-aids/foresight-sports-gcquad-launch-monitor-review)

**Sportsbox AI**
- A reviewer liked the side-by-side 3D avatar ("just cool") but found the experience "somewhat confusing" and parts "clunky". [opened] — [GolfLink](https://golflink.com/equipment/sportsbox-ai-review)

**K-Motion (K-Vest)**
- Ships with PGA and LPGA Tour ranges to compare a student's positions against. [search summary] — [K-Motion FAQ](https://www.k-motion.com/faq/)

### Inferences
- Picture-per-camera-angle is proven convention, so copying the *method* is safe; the look must be ours. [judgement]
- Avoid Blast-style traffic lights: they need a target, and house rules forbid good/bad from angle alone. The same goes for shading Savant's "ideal" 5 to 20°. [judgement]
- Use words first and the technical name second: "Bat path: 8° up (attack angle)". This attacks the bat-angle/ball-angle mix-up. [judgement]

### Gaps
- FlightScope: nothing useful found on its display.
- I could not see Trackman's, HitTrax's, Rapsodo's or K-Motion's screens, so there is no first-hand claim about their dials. Trackman's support site refused the fetch, and K-Motion's evaluation page redirected to an unrelated website, which I did not follow.
- User evidence is a handful of reviews and one coach. I found no usability study of any swing product.

## What does visualization research say about dials, bars, angle diagrams, pictures and animation?

### Takeaway
Position along a straight line is read most accurately, so exact comparison belongs on a line. Angle is acceptable when the measured thing *is* an angle, and pictures help only when they carry the data. I found no good experiment that directly tests round gauges against bullet graphs.

### Cited Findings
- **Position beats angle.** Heer and Bostock (2010) found area worse than angle, "and both to be significantly worse than position". Theory says angle should be worse than length, "but the results do not support this". The angle test used pie charts, not needles. [opened] — [Heer and Bostock](https://homes.cs.washington.edu/~jheer/files/2010-MTurk-CHI.pdf)
- **Few on gauges.** The bullet graph "was developed to replace the meters and gauges"; its line "supports more efficient reading than radial meters". He offers this as design rationale and cites no experiment. He also says that if the scale does not start at zero, use a dot or X, not a bar. [opened] — [Bullet Graph Specification](https://www.perceptualedge.com/articles/misc/Bullet_Graph_Design_Spec.pdf)
- **The case for dials** is familiarity and glancing at one current value; the case against is wasted space, loud colours and trouble reading several at once. The same author says bullet charts often need explaining. No studies cited. [opened] — [thoughtbot](https://thoughtbot.com/blog/lets-talk-about-dials)
- **Round against straight.** With 92 non-expert users reading daily patterns, the straight 24-hour bar chart was most accurate, most efficient and preferred. [opened, abstract] — [Waldner et al. 2019](https://arxiv.org/pdf/1907.13534)
- **Round is not always slow.** On a smartwatch, comparisons took under 300 ms with bars, under 220 ms with donuts, but up to 1,780 ms with radial bars. This tested comparing two items in one chart, not reading a gauge. [opened, abstract] — [Blascheck et al. 2018](https://www.microsoft.com/en-us/research/uploads/prod/2018/08/GlanceableVis-InfoVis2018.pdf)
- **Small angles are misjudged.** People tend to overestimate acute angles; the cause is debated. [search summary] — [PMC25873](https://pmc.ncbi.nlm.nih.gov/articles/PMC25873)
- **Pictures as data help; decoration hurts.** Haroz et al. (2015): pictographs "do not impair the viewer as long as they are used to represent data" and drew people in, but an unnecessary background image appeared distracting, and swapping clear text labels for pictures made reading less efficient. [opened] — [Haroz et al.](https://tableau.com/sites/default/files/2023-01/Haroz_CHI_2015.pdf)
- **Animation is fun but slower for study.** Robertson et al. (2008): for analysis, animation averaged 83.1 s against 45.7 s for small multiples, and small multiples were more accurate. When a presenter narrated, animation was fastest (15.8 s against 25.3 s). People found it more enjoyable and exciting. [opened] — [Robertson et al.](https://faculty.cc.gatech.edu/~stasko/papers/infovis08-anim.pdf)
- **Similar on phones.** With 96 people on phones, small multiples were consistently quicker, with slightly less confidence; accuracy depended on the task. [opened, abstract] — [Brehmer et al. 2019](https://arxiv.org/pdf/1907.03919)
- **Why animation fails.** Tversky et al. (2002): animations can be too fast or complex to take in, and still diagrams with arrows may do as well. Control over speed, stopping and replay may fix this, though "the proper experiments have yet to be done". [opened] — [Tversky et al.](https://hci.stanford.edu/courses/cs448b/papers/Tversky_AnimationFacilitate_IJHCS02.pdf)

### Inferences
- Bat speed is not an angle, so a needle adds a decoding step for nothing: use a straight line. Tilt, attack angle and direction are real angles, so drawing them at their true angle matches the thing itself. [judgement, applying Tversky's congruence idea]
- Always print the number. The picture says "flatter"; the number says how much. [judgement]
- "Play the swing" is good for delight; the three still pictures should do the explaining. [judgement, consistent with Robertson and Brehmer]

### Gaps
- No controlled study found of gauge against bullet graph. Claims that "research shows" bullet graphs win appeared in vendor pages without a citation.
- Cleveland and McGill's 1984 paper was not opened; I rely on Heer and Bostock's replication. The animation studies used moving scatterplots, not body movement, so they transfer only loosely.

## What are good patterns for showing his number against the league on an angle dial?

### Takeaway
Put the league in the same picture, not beside it: a dashed ghost for the middle and a pale band for the middle half. Make the picture long enough to see the gap, and say "usual range" when there is no visible gap.

### Cited Findings
- Comparing overlaid items outperformed ordinary side-by-side layouts in crowdsourced tests; animated transitions and mirrored layouts also helped. These were bar-chart style tasks. [opened, abstract] — [Ondov et al. 2018](https://cs.au.dk/~elm/pdf/face2face.pdf)
- Few's pattern: one dominant mark, a quieter comparison tick, and two to five background bands in shades of one colour, ideally three. [opened] — [Bullet Graph Specification](https://www.perceptualedge.com/articles/misc/Bullet_Graph_Design_Spec.pdf)
- Savant overlays a dashed league line and prints "MLB AVG", but shows no spread, so a viewer cannot tell whether 2° is a lot. [opened, video] — [Savant](https://baseballsavant.mlb.com/leaderboard/bat-tracking/swing-path-attack-angle)
- The middle half spans only about 5° for attack angle and tilt, 6° for direction and 4 mph for speed. [measured]

### Inferences [judgement]
- **Grammar for every panel:** his = solid orange; league middle = dashed ink; middle half = sand band; zero or level = thin stone line. One key at the top, not one per panel.
- **Do not stretch angles.** A 25° swing must look like 25°. Use a longer line and tighter crop instead.
- **Use the full card width for angles under 20°.** A round 100 px dial cannot show them.
- **Text next to each number:** "25° · league 32° · 1,064 swings". Add "flatter than 97% of 443 hitters" as an extra, never "97th percentile" alone, because that sounds like a grade.
- **Colour:** never use the site's blue-to-orange percentile ramp on angles; on this site it means worse to better. Bat speed can use it if wanted.
- **When the slider moves, the ghost must move too.** Compare him with the league at the same depth and label it "league at this depth". Otherwise the picture mostly shows timing.
- **Thin samples:** grey the bat, keep the count, blank the results below the minimum.
- **Accessibility:** solid against dashed carries the meaning without colour.

### Gaps
- No study found that tests ghosts or bands on angle pictures specifically.
- The band figures come from season averages. By-depth and by-pitch bands need their own calculation.

## How do slider-linked pictures affect understanding, and what works on phones?

### Takeaway
Control can help, but evidence is mixed and many people never touch the control. The first view must give the full answer; the slider is a bonus that rewards curiosity.

### Cited Findings
- Tversky et al. say interactivity "may be the key to overcoming the drawbacks of animation". This is an argument, not a test. [opened] — [Tversky et al.](https://hci.stanford.edu/courses/cs448b/papers/Tversky_AnimationFacilitate_IJHCS02.pdf)
- Two experiments comparing scrollbar-controlled with computer-controlled animation found no significant difference in test scores or effort. [search summary; confirm which paper before citing] — [Instructional Science paper returned by the search](https://link.springer.com/article/10.1007/s11251-009-9119-4)
- About 85% of readers did not click one prominent button in a couple of 2015 New York Times graphics. The person who measured it says this does not mean they ignored the graphic, and advises never hiding important content behind an interaction. [opened] — [Gregor Aisch](http://www.vis4.net/blog/in-defense-of-interactive-graphics/)
- Archie Tse of the Times: "Readers just want to scroll." [search summary] — [Fast Company](https://www.fastcompany.com/3069008/the-problem-with-interactive-graphics)
- Distill's review says readers, including on mobile, will use interactivity when it is core to the message, but cites no figure, and says mobile layouts need more study. [opened] — [Distill 2020](https://distill.pub/2020/communicating-with-interactive-articles/)
- Asking people to predict before seeing the data improved recall and comprehension. [search summary] — [Kim, Reinecke and Hullman 2017](https://idl.uw.edu/papers/explaining-the-gap)
- Accessibility rules require a non-drag way to operate a slider; tapping the track or a number field counts. [search summary of W3C text] — [W3C dragging movements](https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements)

### Inferences [judgement]
- **Start on his usual spot**, with everything filled in. No "drag to begin".
- **Three named stops** (Late, On it, Early) as 44 px buttons, with free sliding between them. This gives the tap alternative and covers people who will not drag.
- **Keep the slider and the picture on screen together** on a phone, slider below so the thumb does not cover the bat.
- **Change one thing visibly:** the ball moves, the bat follows, the numbers follow. Hold the scale, body and camera still.
- **Steps, not false smoothness:** move in the 1-inch or 2-inch groups the data supports, showing the count.
- **Label it honestly:** "average of the swings where he met it here", because it is many swings, not one swing in motion.
- **Optional later idea:** "Where do you think he is flattest?", guess, then show. Backed by the prediction research, but not needed for version one.
- **From the site's own work:** `DialStudio.tsx` already has the right habits to reuse: a tick on the slider for the player's own setting, a "Back to his setting" button, a faint second figure for comparison, the sample beside each result, blanks under a minimum, and shareable web addresses. Its weakness as a model is density: six cards, four sliders and several long notes. The swing version should have one slider.

### Gaps
- No study found of a slider-linked sports picture, or of phone sliders for casual fans.
- I did not find strong, documented phone examples to recommend by name.
