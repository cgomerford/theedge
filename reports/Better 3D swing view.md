# Fix the swing's motion before its looks

**Yes, a much better 3D swing is within reach, and the first step needs no motion file, no licence fee and no new artwork.** Our figure looks wrong mainly because it moves wrong: the hips finish turning before the bat gets going, the front leg stays locked straight, and the bat never whips. A published study of 33 professional hitters gives the average joint angles through the whole swing, so those faults can be corrected with real numbers now. A recorded swing is a separate, second improvement. The best recorded set (Driveline's) is off limits to a commercial site without a paid licence, but one free recorded swing from Carnegie Mellon University allows commercial use. My recommendation: correct the motion, view it beside the Carnegie Mellon swing in a simple solid 3D figure, and give those two attempts one fair look. If neither looks like a real swing, drop the body and build "Three windows, one ball": three plain pictures and a speed line, driven by your slider. Nobody has seen the corrected figure move yet, so its look is a well-supported expectation, not a result.

*Researched 27 December 2026. "Our estimate" and "my judgement" mark anything that is not a sourced fact.*

## 1. The verdict: two separate improvements, and the free one goes first

| | A. Correct the current figure with the study's curves | B. Replace the motion with one recorded swing |
|---|---|---|
| What it is | Average joint angles from 33 Double-A hitters facing live batting-practice pitching ([Fortenbaugh 2011](https://scholarlyrepository.miami.edu/cgi/viewcontent.cgi?article=1550&context=oa_dissertations)) | Every joint of one real person, frame by frame |
| What it gives you | Correct order, timing and body angles, from professional hitters | Natural small movements that all belong to one body |
| What it does not give you | One person's character. It stops 0.2 seconds after contact, so the end of the finish must be drawn | A known skill level (for the free swing), or a bat |
| Needs a motion file? | **No** | Yes |

**Where the research disagrees.** The body-movement research says to put the study's curves into our figure. The 3D-drawing research says the missing quality is mostly real recorded motion, and wants to start with the Carnegie Mellon swing. Neither was tested by eye, so which looks better is **open**.

**Why I would start with A.** It is free, it uses professional hitters, and it fixes faults we have already measured. It also becomes the yardstick for B: if a recorded swing's hips, knees and bat are far from the study's numbers, we will know it is a poor swing. And it tells us what the slider should change, which one recording cannot.

**Neither option shows a named player's real body motion.** The body is a typical swing, fitted to his numbers. The page has to say so.

## 2. What is wrong now: timing and stiff limbs, not proportions

Our limb lengths already match the standard body-proportion tables closely ([Winter](https://courses.grainger.illinois.edu/me481/sp2021/Anthro-Winter.pdf)), so redrawing the body will not fix it. The movement will.

"Ours" below comes from running the current mockup's own code for its four hitters, at the default slider position, assuming 400 ms of ball flight. "Real" is the [33-hitter study](https://scholarlyrepository.miami.edu/cgi/viewcontent.cgi?article=1550&context=oa_dissertations). Times are thousandths of a second (ms) before contact. The order is our judgement from the size of each error, not a viewer test.

| # | What you see | Ours | Real |
|---:|---|---|---|
| 1 | **Hips turn early, then stop** | 64° open at 93 ms before; finished by 50 ms before | 20° at 93 ms, 48° at 50 ms, about 77° and still turning at contact |
| 2 | **Front leg locked straight** | Knee bent about 20° from 170 ms before to the finish (two of the four hitters bend more during the stride) | 48° until 130 ms before, 40° at 93, 28° at 40, 18° at contact |
| 3 | **Bat comes early, with no whip** | 108° left to travel at 93 ms; turning about 1,360° a second at contact | 166° left at 93 ms; about 2,230° a second at contact |
| 4 | **Bat not cocked at the start** | 56–57° behind the arms | 124°, growing to 133° at 80 ms before |
| 5 | **Too much twist between hips and shoulders** | 36–49°, and still 18° at contact | Peaks at 18°, about 2° at contact |
| 6 | **Shoulders and hips too level at contact** | Back side lower by 17° (shoulders) and 7° (hips) | About 31° and 27° |
| 7 | **Elbows wrong** | Front arm folds mid-swing; back arm is nearly straight too soon (20–62° bend at contact) | Front arm opens smoothly; back elbow is still bent about 81° at contact |
| 8 | **Front foot lands late** | Still moving 50 ms before | Down between 340 and 175 ms before, depending on the definition |
| 9 | **Body sinks into the ball** | Hips drop up to 7 in, head up to 8 in, in three of four hitters | Hips *rise* about 2 in over the last 93 ms |
| 10 | **Finish stops short** | Shoulders stop at 98°; front elbow folds to about 146–150° | Shoulders reach 135°; front elbow about 73° |
| 11 | **Bat drops into its path by a made-up blend** | Custom blend | About 20° above its path early, 10° at 93 ms, on it by 50 ms |
| 12 | **Back heel lifts too soon** | Half up by about 220 ms before | Should follow the hips, from about 170 ms (our estimate) |

**The slider also moves the wrong parts.** Ours turns the hips by up to 8° and the shoulders by up to 20° as contact moves. In the study, hitters who were early on a slower pitch had almost the same hip turn (76° against 77°). What changed was the bat, and the back elbow, which went from 81° to 67° ([Fortenbaugh 2011](https://scholarlyrepository.miami.edu/cgi/viewcontent.cgi?article=1550&context=oa_dissertations)). So the slider should move **the bat and arms first, and leave the hips alone**. That comparison is the nearest evidence found; no study isolates early against late contact on the same pitch.

**One caution.** These hitters faced 56 mph pitches, not 95. Trust the order and shape of the movement more than the exact peak speeds.

## 3. Savant plays a finished video, and does not publish the body behind it

**What it is.** Savant's visual is not live 3D. The page loads one ready-made video per hitter, season and batting side ([Savant's page code](https://builds.mlbstatic.com/baseballsavant.mlb.com/v1/sections/leaderboard/builds/ecda6297ed4fc4c250f311819beb84921fcb60ed/scripts/build/dynamic-aggregate/bat-tracking-swing-path.js)). The buttons just jump to a moment in it. Savant calls it the hitter's "season average swing" ([changelog](https://baseballsavant.mlb.com/changelog/2025-05-20-swing-path-attack-angle)) and makes new ones monthly ([leaderboard](https://baseballsavant.mlb.com/leaderboard/bat-tracking/swing-path-attack-angle)).

**Why it looks good.** The drawing is simple: about 20 joint dots, flat limbs, a bat, and **no head, neck or spine** ([Caminero's 2026 video](https://builds.mlbstatic.com/baseballsavant.mlb.com/swing-path/normal-splinter/cut/691406-2026-R.mp4)). The movement does the work. It then stops at contact, moves the camera to where one angle is easy to see, and shows that one number. That method is worth learning from; the artwork is not ours to copy.

**What is public for each hitter:**

- Bat speed, swing length, the three bat angles, and where he meets the ball relative to his body ([field guide](https://baseballsavant.mlb.com/csv-docs)).
- Three points on each foot at three moments, and the midpoint of his hips ([batting stance page](https://baseballsavant.mlb.com/visuals/batting-stance)).

**What we could not find anywhere public:** hitter joint positions, a frame-by-frame bat path, or how Savant averages the swings. The bat-speed curve appears only inside the video. So everything between his feet and his bat, apart from the hip midpoint, has to be modelled, by us or by anyone else outside MLB.

**Where we can beat it.** Savant's video has no slider for where he meets the ball. It shows the league average but not the normal range, so nobody can tell whether 2° is a lot. Its labels are baked into a wide video and shrink on a phone. Those three gaps matter more to a casual fan than a fancier body (my judgement).

## 4. Motion sources: one free swing is usable, and the best set needs a paid licence

*This is a plain reading of the published terms, not legal advice.*

| Source | What you get | Verdict for this site | Terms that decide it |
|---|---|---|---|
| **The 33-hitter study** | Average angles, no motion file | **Use the numbers, with credit.** Reuse terms for the document itself were not checked | n/a |
| **Carnegie Mellon, trial 124_07** | One real swing, 120 frames a second, free. No bat listed; hitter's skill unknown | **Usable, with credit** | "You may include this data in commercially-sold products, but you may not resell this data directly, even in converted form" ([archived page](https://web.archive.org/web/20260103161944/http://mocap.cs.cmu.edu/)) |
| **RenderHub baseball pack** | $12.50, right- and left-handed swings, sold as motion capture ([listing](https://www.renderhub.com/tomasi-studios/14-baseball-motion-capture-animations)) | **Usable** | Allows commercial use, naming web games and "website designs and layouts"; no resale ([licence](https://renderhub.com/info/3d-content-licensing)) |
| **Driveline OpenBiomechanics, free release** | The best set: 98 hitters, 677 swings, bat tracked ([description](https://github.com/drivelineresearch/openbiomechanics/blob/main/baseball_hitting/README.md)) | **No** | "You may not use the material for commercial purposes", including "sole proprietorships with the intent to profit now or in the future". Covers "any derived works" ([licence](https://github.com/drivelineresearch/openbiomechanics/blob/main/LICENSE-DATA.md)) |
| **Driveline, paid licence** | From a larger set | **Usable once signed.** Price not published | The larger set is "available for paid licensing for commercial uses" ([licence](https://github.com/drivelineresearch/openbiomechanics/blob/main/LICENSE-DATA.md)) |
| **Mixamo (Adobe)** | Free baseball clips, per users; no bat | **Grey area on the web** | "[U]nder no circumstances can you distribute the Content Files on a stand-alone basis" ([Adobe terms](https://www.adobe.com/legal/terms.html)). A file on a web page can be saved |
| **Our own recording** | A hitter we choose, bat tracked | **Cleanest rights**, with a signed release and written ownership | One guide puts most mid-tier studios at $1,500–$3,000 a day, plus clean-up ([guide](https://mocaponline.com/blogs/mocap-news/motion-capture-cost-guide)) |

**Two warnings.** Reshaping Driveline's free data, or averaging it, does not make it ours. The licence covers derived works. And buying a clip does not prove a skilled hitter was recorded, so watch the preview before paying.

### Do not trace Savant's video or broadcast footage

You asked early on about tracing a swing. I would not, for two reasons.

- **Rights.** MLB's terms allow "personal, non-commercial home use" and say you must not "reproduce, prepare derivative works based upon, distribute, perform or display" its digital properties without written permission ([MLB terms](https://www.mlb.com/official-information/terms-of-use)). Savant's footer links to those same terms.
- **Quality.** At 75 mph the bat's sweet spot travels about 1.8 ft between frames of 60-frames-a-second video (our arithmetic). The key moment is mostly missing.

### The same terms raise a question about our Savant numbers

This is bigger than the swing view. The terms also bar using "automated scripts to collect information from or otherwise interact with the MLB Digital Properties" ([MLB terms](https://www.mlb.com/official-information/terms-of-use)). The site's Savant data arrives through scripts, and the site plans to charge.

What is unclear: Savant offers its own data downloads, the terms do not name Savant in the part we read, and we found no clause specifically about statistics. An original drawing made from numbers is a different case from a copied video, but **the question of how the numbers are collected remains**. That needs a sports-data lawyer or MLB's written answer.

## 5. The build: prove the movement first, polish second

The plan stays in a mockup until you approve it. Nothing on the site changes before Gate 3.

**Step 1. Correct the motion.** Replace the mockup's 0-to-1 clock with real milliseconds, from 650 before contact to 200 after. Read each joint from the study's curves (key values are in the appendix). Set hip height from the front knee, so the leg can bend. Plant the front foot from about 250 ms before.

**Step 2. Draw it as a solid figure in live 3D.** Use three.js, the 3D library the site already ships, in its standard WebGL mode; its makers still describe the newer WebGPU mode as experimental ([three.js manual](https://threejs.org/manual/pages/webgpurenderer.html)). Draw rounded limbs with visible joints, a real shadow under the feet, and a floor grid and plate for scale. In a controlled study, viewers noticed changes in movement better on a solid figure than on a stick figure ([Hodgins and others](https://arxiv.org/abs/2302.07489)). Our quick test render of a *pitching* pose worked on cream in both styles, and the solid figure read more clearly as a person.

**Step 3. Put the Carnegie Mellon swing in the same figure, side by side.** The project already has a parked converter that handled this same performer's pitching files (`/Users/georgecomerford/Documents/theedge/archive/pitch-3d/pitcher-asset/README.md`). The bat has to be added.

> **Gate 1: does it look like a real swing?**
> **Go** if the planted foot does not slide, both hands stay on the bat, the movement matches the appendix numbers, and you and a few casual fans say "that's a swing" without being told.
> **No-go** if neither version passes. Then either ask Driveline for a quote, or go to the fallback. Do not start fitting players to a bad swing.

**Step 4. Fit it to each hitter.** Scale to his height. Move his feet to their measured spots. Set the bat at contact from his three measured angles and contact point, and spread the change smoothly through the swing. Then solve the elbows and knees so the hands and feet stay where they belong. (This is called inverse kinematics: you fix the ends, and the computer finds the bend.) The method is well established ([motion warping](https://www.ri.cmu.edu/publications/motion-warping)), but we found **no public example of it done with Statcast swing numbers**. This is the riskiest step.

> **Gate 2: does it hold for very different hitters?**
> Test a very tall one, a short one, a flat swing, a steep swing, and both sides.
> **Go** if the drawn bat matches his three angles within about half a degree, with no sliding feet or stretched arms.
> **No-go** if it breaks. Keep the bat, ball and plate in 3D and remove the body.

**Step 5. Direct it.** Play the swing in slow motion without stopping. On the replay, freeze at contact and show one number, moving the camera to where that number makes sense. The research split here: one note says never pause at contact, because ours jumps in speed across the pause; Savant does freeze. Playing through first, then freezing with the speed matched on both sides, settles it (my judgement).

**Step 6. Make it work on a phone.** At 390px wide: a still picture of contact first, then 3D when the reader reaches it. The slider sits under the picture, with 44px Late / On it / Early buttons. Labels are real page text in the site font. Offer pause, and no autoplay for people who turn motion off.

> **Gate 3: your approval of the full mockup**, at desktop and 390px, tested on a real iPhone and a mid-range Android. Only then does it go near the site.

**The label, always visible:** *"The body is a typical swing, drawn to fit. His feet, bat angles, bat speed and contact point are measured."* A more lifelike figure makes this label more important, because people will more easily believe it is really him.

**Size on a phone.** In a local test, the 3D code came to about 134 KB compressed, and a swing about 9 KB. One Savant video was 19.7 MB. Speed on a real phone has not been measured.

## 6. The fallback: "Three windows, one ball"

This is a good design in its own right. If the body cannot be made convincing, a weak body is worse than none.

| Rank | Design | In one line | Use it for |
|---:|---|---|---|
| **1** | **Three windows, one ball** | From behind, from above, from the side, plus a straight bat-speed line, all on your slider | **The recommended replacement** |
| 2 | Late, On it, Early | Three still pictures with what happened each time | Always, under design 1 or the 3D figure |
| 3 | Still hitter, moving bat | One pale silhouette; only the bat and ball move | An optional swap if you want a person in it |
| 4 | Swing lines | Five straight rows: his dot, the league, the normal range | The small Overview card |
| 5 | Where the bat points | The ballpark from above with his arrow | The "from above" window in design 1 |
| 6 | Speedometer and round dials | Familiar gauges | **Not recommended** |

**Why not dials.** People read position on a line more accurately than angle or area ([Heer and Bostock](https://homes.cs.washington.edu/~jheer/files/2010-MTurk-CHI.pdf)), and bat speed is not an angle at all. The gauge is also the part most like Savant. To be fair, we found no good experiment testing round gauges directly against straight ones.

**What the reader sees.** In every window, his line is solid orange, the league is a dashed dark line, and a sand band shows the middle half of hitters. The order matters, because one number is often dull and another is the story. Junior Caminero in 2026, against 443 hitters with 200 or more competitive swings (our calculation from [Savant's leaderboard data](https://baseballsavant.mlb.com/leaderboard/bat-tracking/swing-path-attack-angle)):

| Window | Caminero | League middle | What you notice |
|---|---:|---:|---|
| From behind: how steep the swing is | 25° | 32° | **Flatter than 97% of hitters** |
| Bat speed | 79 mph | 72 mph | **Fastest of the group** |
| Where he meets it | 38 in out front | 31 in | **Farther out than 96%** |
| From above: bat direction | 7° pull | 2° pull | More to the pull side than 82% |
| From the side: bat path | 8° up | 10° up | Ordinary |

So put steepness and speed first and the side view last. Four equal dials would hide that. On the page, say "how flat or steep": it is plainer, and the site's own word check rejects the bare word `tilt`, allowing only Savant's full name for it, `swing path tilt`.

**How it works.** It opens on his usual contact spot with everything filled in, so nobody has to touch it to get the answer. In the two New York Times graphics where this was counted, about 85% of readers never clicked a prominent button ([Gregor Aisch](http://www.vis4.net/blog/in-defense-of-interactive-graphics/)). As the slider moves, the league line moves too, so he is always compared at the same depth. Each window shows its swing count. No green or red: a flatter swing is different, not better or worse.

**On a phone:** one column, in the order steepness, speed, above, side, with the slider fixed below while the windows are on screen.

**Nothing here is wasted.** Designs 2 and 4 belong next to the 3D figure as well. I would build design 2 now, since much of it already exists in the mockup. One check first: steepness and bat speed are only whole-season figures in the current mockup, so those two windows should stay still and say "season" unless the by-depth samples hold up.

## 7. Decisions only you can make

| Decision | My recommendation |
|---|---|
| 1. Start with the corrected motion, and allow the free Carnegie Mellon swing to be downloaded for the side-by-side? | **Yes to both** |
| 2. Accept one typical body for every hitter, clearly labelled? | **Yes.** If not, go straight to the fallback |
| 3. Dots and sticks like Savant, or the solid jointed figure? You asked for skeletal and lab | **Solid, with the joints showing.** Look at both at Gate 1 |
| 4. How many attempts before switching to the fallback? | **Two:** the corrected motion and the recorded swing |
| 5. Ask Driveline what a commercial licence costs? Their published contact is sportsscience@drivelinebaseball.com, copying gretchen@drivelinebaseball.com ([source](https://github.com/drivelineresearch/openbiomechanics/blob/main/CONTRIBUTING.md)) | **Yes, if Gate 1 is close but not there.** Ask about showing it on a website, the bat data and the term |
| 6. Get advice on MLB's terms? | **Yes, before the site charges anyone,** whichever design wins |

## 8. What was not verified

**Not seen or tested**

- No motion clip was downloaded or watched. The quality of the Carnegie Mellon swing and the RenderHub pack is unknown.
- The corrected figure has not been built. No design was tested with fans or on a real phone.
- The research notes do not record anyone watching the YouTube Short you linked. The Savant findings come from Savant's own page and videos.

**Limits of the evidence**

- The study's curves were read off its printed graphs. Checked against its printed numbers, they agree to about 2° for joints and 4° for the bat.
- No public study of MLB in-game hitter joints was found. The professionals here are Double-A.
- "Not found" is not proof that something does not exist. MLB's Gameday 3D traffic was not inspected.

**Terms to re-check before relying on them**

- The live Carnegie Mellon site did not respond, so its terms come from archived copies. Whether browser-readable joint numbers count as "converted form" is unanswered.
- The RenderHub, Adobe and MLB quotes came through a page-reading tool. Re-read the live wording first.
- Driveline's price, and whether it licenses website display, are unknown.
- Reuse terms for the 33-hitter study and its graphs were not checked.

## Conclusion

The useful surprise is that "30% there" is mostly a movement problem, and movement can be measured. That turns "make it look better" into a list with right answers, and gives every later version, bought or recorded, something to be marked against.

It also changes what we are competing on. MLB has the real bodies, and we will not match that from public data. A slider for where he meets the ball, a normal range beside every number, and what happened each time are things its video does not offer, and they work with or without a figure.

## Appendix: target joint angles for the build

Source: [Fortenbaugh 2011](https://scholarlyrepository.miami.edu/cgi/viewcontent.cgi?article=1550&context=oa_dissertations), group average of 33 hitters on middle fastballs, right-handed. Mirror for left-handed hitters. Values were read from graphs. "Bat angle in its path" and "bat above its path" are our calculations from them. The full tables, with every time step, are in `/Users/georgecomerford/Documents/theedge/research_notes/Better 3D swing view/swing_biomechanics.md`.

**How to read the angles.** Hip and shoulder turn: 0 = side-on to the pitcher, 90 = facing him, negative = turned toward the catcher. Knees and elbows: 0 = straight. Bat lag: 0 = bat in line with the arms. Bat angle in its path: 0 = contact, negative = still to come.

**Body (degrees)**

| ms | Hip turn | Shoulder turn | Front-to-back hip angle (− = front lower) | Back hip lower by | Upper-body bend forward from hips | Front knee | Back knee |
|---:|---:|---:|---:|---:|---:|---:|---:|
| −621 | −10 | −8 | −15 | −2 | 12 | 48 | 56 |
| −340 | −18 | −16 | −20 | −2 | 11 | 49 | 49 |
| −250 | −20 | −19 | −22 | −3 | 10 | 48 | 45 |
| −170 | −13 | −21 | −26 | 1 | 8 | 48 | 47 |
| −130 | 0 | −15 | −25 | 6 | 10 | 46 | 51 |
| −93 | 20 | 3 | −19 | 14 | 12 | 40 | 54 |
| −50 | 48 | 36 | −8 | 23 | 14 | 31 | 58 |
| −20 | 67 | 61 | 2 | 26 | 15 | 23 | 60 |
| **0** | **76** | **74** | **7** | **27** | **15** | **19** | **59** |
| +40 | 85 | 89 | 14 | 28 | 16 | 13 | 56 |
| +100 | 82 | 107 | 14 | 30 | 12 | 12 | 54 |
| +200 | 95 | 135 | 14 | 24 | 7 | 18 | 49 |

The study's printed contact values are 77 for the hips, 75 for the shoulders and 18 for the front knee. The graph readings sit about a degree away.

**Arms and bat (degrees)**

| ms | Front elbow | Back elbow | Bat lag | Bat angle in its path | Bat above its path |
|---:|---:|---:|---:|---:|---:|
| −621 | 89 | 127 | 123 | −187 | 6 |
| −340 | 78 | 128 | 124 | −205 | 20 |
| −250 | 76 | 129 | 122 | −210 | 21 |
| −170 | 72 | 127 | 121 | −206 | 17 |
| −130 | 71 | 127 | 124 | −193 | 15 |
| −93 | 69 | 126 | 131 | −166 | 10 |
| −50 | 62 | 111 | 125 | −107 | 1 |
| −20 | 60 | 95 | 93 | −43 | 1 |
| **0** | **56** | **81** | **66** | **0** | **0** |
| +40 | 43 | 48 | 34 | 64 | 2 |
| +100 | 58 | 37 | 35 | 146 | 3 |
| +200 | 73 | 50 | 68 | 237 | 6 |

**Slider rule (our estimate).** For contact farther out front, each extra 10° of bat turn goes with about 8° less back-elbow bend and 8° less bat lag, with no change in the hips. Reverse it for deeper contact. It comes from the study's comparison of on-time fastballs with early swings at changeups.
