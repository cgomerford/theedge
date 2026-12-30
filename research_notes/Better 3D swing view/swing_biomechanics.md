# Baseball swing biomechanics for a 3D figure

**How to read this.** Times are milliseconds (ms) relative to bat-ball contact (0 = contact, negative = before). Angles are degrees. "Back" = trail/rear side. Everything is written for a right-handed hitter; mirror it for a lefty.

**Main source.** [Fortenbaugh 2011, U. Miami dissertation](https://scholarlyrepository.miami.edu/cgi/viewcontent.cgi?article=1550&context=oa_dissertations): 33 Double-A professional hitters (184 ± 6 cm, 92 ± 9 kg), wood bats, live batting-practice pitching from about 13 m at 25.0 ± 0.6 m/s (56 mph), 3D markers at 300 Hz smoothed at 12 Hz, plus force plates. The curves below are his group average for successful swings at middle fastballs. It is the best open source found: professional hitters, thrown pitches, every joint, and full curves from −1000 to +200 ms. Full text read (from [this copy of the PDF](https://hittingperformancelab.com/wp-content/uploads/2015/01/hitting-baseball-miami-study.pdf)).

**Digitised values.** The three time tables were read off his Appendix E graphs by pixel, by me. Checked against numbers he prints in the text, they agree to about 2 degrees for joints and 4 degrees for bat azimuth. Peak bat rate reads 2405 against his printed 2435 degrees/s.

**Provenance tags.** [text] = printed in the source and read. [graph] = digitised. [second-hand] = one study quoted inside another. [abstract] = abstract only. [derived] = my calculation.

## 1. Timing and order of movement

### Takeaway
The real swing is a slow load followed by a very late, very fast burst. The lead foot is down by about −340 to −175 ms, the hips start at about −250, the shoulders at about −185, and the bat covers half its arc in the last 50 ms.

### Cited Findings
Event clock, [Fortenbaugh 2011](https://scholarlyrepository.miami.edu/cgi/viewcontent.cgi?article=1550&context=oa_dissertations) [text]:

| Event | ms before contact | Definition |
|---|---:|---|
| Lead foot off | −621 | lead foot under 10% body weight |
| Lead foot down (light touch) | −340 | lead foot back over 10% body weight |
| Hips at furthest turn back | −250 | pelvis −21 degrees |
| Bat at furthest wrap | −243 | bat azimuth −232 |
| Shoulders at furthest turn back | −186 | trunk −22 degrees |
| Weight committed to lead foot | −170 | lead foot over 50% body weight |
| Most hip-shoulder stretch | −103 | trunk 18 degrees behind pelvis |
| Peak push from lead foot | −93 | 130% body weight |
| Largest bat lag | −80 | 133 degrees |
| Contact | 0 | |
| Lead arm straightest | +43 | lead elbow 42 degrees |
| Smallest bat lag | +67 | 26 degrees |
| Lead leg straightest | +73 | lead knee 11 degrees |
| Back arm straightest | +83 | back elbow 37 degrees |

- Stride lasts about 280 ms (−621 to −340). Light touch to contact is about 340 ms — [Fortenbaugh 2011](https://scholarlyrepository.miami.edu/cgi/viewcontent.cgi?article=1550&context=oa_dissertations) [text]
- "Foot down" depends on the definition: Welch 1995 (7 minor-league hitters, tee) used full foot contact and got −175 ms, with foot off at −570. Tee studies overall ranged from −240 to −175 — both [second-hand] in [Fortenbaugh 2011](https://scholarlyrepository.miami.edu/cgi/viewcontent.cgi?article=1550&context=oa_dissertations)
- Foot-on to impact was 153 ± 23 ms for 8 university club players on a tee — [Efficacy of Inertial Measurement Units… Baseball Hitting, Sensors 2020](https://pmc.ncbi.nlm.nih.gov/articles/PMC7766213/)
- Forward swing start to impact is roughly 130 to 280 ms across studies — cited in the introduction of [Nakashima 2025](https://www.frontiersin.org/journals/sports-and-active-living/articles/10.3389/fspor.2025.1557145/pdf) [second-hand]
- Swing duration was 275 ± 50 ms (20 players, tee), counted from bat speed passing 1 m/s, so it includes the slow start — [Inkster 2010 thesis](https://opus.lib.uts.edu.au/bitstream/10453/33227/8/02Whole.pdf)

Order and speed of the peaks, middle fastballs, [Fortenbaugh 2011](https://scholarlyrepository.miami.edu/cgi/viewcontent.cgi?article=1550&context=oa_dissertations) [text, Tables 2 and 3, mean ± SD]:

| Segment | Peak time (ms) | Peak rate (degrees/s) |
|---|---:|---:|
| Pelvis turn | −72 ± 15 | 601 ± 38 |
| Upper trunk turn | −59 ± 15 | 813 ± 71 |
| Lead upper arm across chest | −44 ± 13 | 373 ± 92 |
| Lead knee straightening | −30 ± 25 | 313 ± 41 |
| Bat (seen from above) | −10 ± 4 | 2486 ± 152 |
| Back elbow straightening | +16 ± 18 | 979 ± 169 |

- Welch 1995: pelvis 714 degrees/s at −75, trunk 937 at −65, arms 1160 at −65, bat speed peak 31 m/s at −15 ms — [second-hand] in [Fortenbaugh 2011](https://scholarlyrepository.miami.edu/cgi/viewcontent.cgi?article=1550&context=oa_dissertations). Same order, higher speeds, tee.
- [Efficacy of Inertial Measurement Units… Baseball Hitting, Sensors 2020](https://pmc.ncbi.nlm.nih.gov/articles/PMC7766213/): pelvis peak 643 ± 50 and thorax 974 ± 248 degrees/s; pelvis leads thorax by 12 ms and thorax leads hands by 8 ms. Hand speed peaks at 7.9 m/s and has fallen to 4.7 m/s at impact.
- [Nakata 2014](https://www.jstage.jst.go.jp/article/jpfsm/3/4/3_457/_pdf): 8 former college players, soft toss: trunk 984 and pelvis 608 degrees/s.
- [Milanovich & Nesbit 2014](https://www.jssm.org/volume13/iss1/cap/jssm-13-180.pdf) (14 college softball women): grip speed peaks when the bat is about 90 degrees from impact, then falls to a local minimum at impact while the barrel keeps speeding up.
- A 41.7 m/s (93 mph) pitch reaches the plate in about 420 ms — [Nakashima 2025](https://www.frontiersin.org/journals/sports-and-active-living/articles/10.3389/fspor.2025.1557145/pdf)

Speeds and foot loads over time, [Fortenbaugh 2011](https://scholarlyrepository.miami.edu/cgi/viewcontent.cgi?article=1550&context=oa_dissertations) [graph]. Degrees/s; loads in % of body weight:

| ms | Pelvis vel | Trunk vel | Lead sh vel | Back elbow vel | Lead knee vel | Bat vel | Lead foot load | Back foot load |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| -1000 | -4 | 4 | -2 | 3 | -3 | 1 | 37 | 57 |
| -621 | -19 | -11 | -17 | 4 | -46 | -34 | 18 | 86 |
| -500 | -24 | -26 | -23 | 2 | -5 | -89 | 10 | 92 |
| -400 | -31 | -30 | -28 | -5 | 18 | -109 | 10 | 88 |
| -340 | -33 | -37 | -32 | -9 | 32 | -94 | 12 | 83 |
| -250 | -1 | -46 | -30 | 1 | 0 | 0 | 15 | 66 |
| -220 | 52 | -44 | -25 | 20 | -12 | 57 | 20 | 58 |
| -170 | 238 | 30 | 2 | 35 | 30 | 243 | 52 | 47 |
| -130 | 408 | 275 | 91 | -12 | 108 | 622 | 109 | 46 |
| -110 | 490 | 450 | 132 | 23 | 146 | 954 | 126 | 41 |
| -93 | 546 | 595 | 174 | 136 | 178 | 1231 | 129 | 34 |
| -80 | 574 | 690 | 217 | 274 | 202 | 1404 | 128 | 28 |
| -70 | 580 | 734 | 262 | 364 | 226 | 1479 | 126 | 23 |
| -60 | 573 | 759 | 307 | 432 | 246 | 1531 | 122 | 19 |
| -50 | 555 | 761 | 333 | 471 | 256 | 1600 | 115 | 16 |
| -40 | 526 | 733 | 336 | 474 | 260 | 1729 | 105 | 14 |
| -30 | 482 | 677 | 290 | 475 | 260 | 1970 | 96 | 13 |
| -20 | 440 | 619 | 210 | 510 | 252 | 2207 | 84 | 13 |
| -10 | 371 | 531 | 92 | 610 | 237 | 2405 | 73 | 15 |
| 0 | 291 | 434 | -5 | 740 | 216 | 2224 | 65 | 17 |
| 10 | 215 | 347 | -59 | 829 | 186 | 1910 | 58 | 19 |
| 20 | 132 | 264 | -6 | 858 | 148 | 1644 | 54 | 21 |
| 40 | -4 | 168 | 243 | 657 | 78 | 1421 | 51 | 26 |
| 60 | -67 | 178 | 381 | 315 | 30 | 1320 | 54 | 29 |
| 80 | -48 | 234 | 315 | 76 | -10 | 1245 | 61 | 32 |
| 100 | 17 | 267 | 183 | -21 | -41 | 1194 | 68 | 34 |
| 150 | 171 | 236 | 165 | -71 | -72 | 1054 | 58 | 37 |
| 200 | 136 | 163 | 199 | -184 | -5 | 848 | 47 | 41 |

### Inferences
- With about 400 ms of ball flight, an MLB hitter's lead foot is normally already in the air at release. A clock that starts everything at release squeezes the load into the wrong place. Start the figure at about −650 ms.
- The hands must slow down just before contact as the barrel whips past. Constant or rising hand speed into the ball looks like pushing.
- Peak rates here are smoothed and come from 56 mph pitches. Trust the shape and order more than the exact peak.

### Gaps
- No published MLB in-game joint timing found. Statcast gives bat data only.
- Nothing measured after +200 ms. The last part of the finish has to be drawn by eye.

## 2. Joint angles at each event

### Takeaway
At contact the hips and shoulders are both open about 75 degrees (almost no separation), the lead leg is nearly straight, the back elbow is still bent about 80 degrees, and the back hip and shoulder sit about 27 to 31 degrees lower than the front ones.

### Angle conventions ([Fortenbaugh 2011](https://scholarlyrepository.miami.edu/cgi/viewcontent.cgi?article=1550&context=oa_dissertations), text and Appendix B diagrams)
- **Pelvis and trunk turn:** 0 = facing home plate (side-on to the pitcher). 90 = facing the pitcher. Negative = turned toward the catcher. This is the same zero the mockup uses for `yp` and `ys`.
- **Trunk minus pelvis:** negative = shoulders lag the hips.
- **Knee and elbow:** 0 = straight; larger = more bent.
- **Pelvis tilt:** his diagram shows negative = **front of the pelvis lower** (hinged forward). His text calls this "posterior", which is opposite to the diagram and to normal usage. Follow the diagram.
- **Pelvis side drop:** positive = back hip lower than front hip.
- **Trunk bend forward / to back side:** measured relative to the pelvis, not the floor.
- **Upper arm elevation:** 0 = arm hanging along the trunk; 90 = square to it.
- **Upper arm azimuth:** 0 = straight ahead of the chest. Lead arm negative = across the chest toward the catcher. Back arm −90 = straight out along the shoulder line.
- **Bat azimuth (from above):** 0 = square across the plate; −90 = barrel at the catcher; −180 = barrel pointing away from the plate behind him; +90 = barrel at the pitcher.
- **Bat elevation:** 0 = level; negative = barrel below hands.
- **Bat lag:** angle between the bat and a line from mid-shoulders to mid-wrists. 0 = bat in line with the arms.
- **Head turn:** 0 = facing the pitcher; 90 = facing the plate.

### Cited Findings
Body, [Fortenbaugh 2011](https://scholarlyrepository.miami.edu/cgi/viewcontent.cgi?article=1550&context=oa_dissertations) [graph]. "Pelvis fwd" = cm toward the pitcher from its rearmost point:

| ms | Pelvis turn | Trunk turn | Trunk minus pelvis | Pelvis tilt | Pelvis side drop | Trunk bend fwd | Trunk bend to back side | Pelvis fwd (cm) | Lead knee | Back knee |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| -1000 | -5 | -5 | 0 | -11 | -2 | 12 | 2 | 6 | 36 | 51 |
| -621 | -10 | -8 | 1 | -15 | -2 | 12 | 2 | 0 | 48 | 56 |
| -500 | -13 | -10 | 2 | -17 | -2 | 12 | 2 | 1 | 52 | 55 |
| -400 | -16 | -14 | 2 | -19 | -2 | 11 | 2 | 4 | 51 | 52 |
| -340 | -18 | -16 | 2 | -20 | -2 | 11 | 2 | 6 | 49 | 49 |
| -250 | -20 | -19 | 1 | -22 | -3 | 10 | 2 | 12 | 48 | 45 |
| -220 | -19 | -20 | -1 | -24 | -2 | 9 | 3 | 14 | 48 | 44 |
| -170 | -13 | -21 | -8 | -26 | 1 | 8 | 6 | 18 | 48 | 47 |
| -130 | 0 | -15 | -16 | -25 | 6 | 10 | 8 | 21 | 46 | 51 |
| -110 | 10 | -8 | -18 | -22 | 10 | 12 | 9 | 22 | 43 | 52 |
| -93 | 20 | 3 | -17 | -19 | 14 | 12 | 9 | 23 | 40 | 54 |
| -80 | 28 | 12 | -16 | -16 | 17 | 13 | 9 | 23 | 38 | 56 |
| -70 | 34 | 19 | -15 | -13 | 19 | 13 | 8 | 23 | 36 | 56 |
| -60 | 40 | 27 | -14 | -11 | 21 | 14 | 8 | 24 | 34 | 58 |
| -50 | 48 | 36 | -12 | -8 | 23 | 14 | 7 | 24 | 31 | 58 |
| -40 | 54 | 45 | -10 | -4 | 24 | 15 | 6 | 24 | 28 | 59 |
| -30 | 61 | 53 | -8 | -1 | 26 | 15 | 6 | 24 | 26 | 59 |
| -20 | 67 | 61 | -6 | 2 | 26 | 15 | 5 | 24 | 23 | 60 |
| -10 | 72 | 69 | -4 | 4 | 27 | 15 | 4 | 24 | 21 | 59 |
| 0 | 76 | 74 | -2 | 7 | 27 | 15 | 4 | 24 | 19 | 59 |
| 10 | 80 | 79 | -1 | 10 | 27 | 15 | 4 | 24 | 17 | 59 |
| 20 | 83 | 83 | 0 | 12 | 27 | 16 | 3 | 24 | 15 | 58 |
| 40 | 85 | 89 | 4 | 14 | 28 | 16 | 2 | 24 | 13 | 56 |
| 60 | 84 | 94 | 10 | 15 | 29 | 15 | 1 | 24 | 12 | 55 |
| 80 | 83 | 100 | 18 | 15 | 30 | 13 | 0 | 25 | 12 | 54 |
| 100 | 82 | 107 | 25 | 14 | 30 | 12 | -0 | 25 | 12 | 54 |
| 150 | 87 | 123 | 36 | 14 | 28 | 9 | -1 | 26 | 16 | 51 |
| 200 | 95 | 135 | 40 | 14 | 24 | 7 | -4 | 26 | 18 | 49 |

Arms, bat and head, [Fortenbaugh 2011](https://scholarlyrepository.miami.edu/cgi/viewcontent.cgi?article=1550&context=oa_dissertations) [graph]. "In-plane bat angle" and "Off plane" are [derived], see section 3:

| ms | Lead sh. elev | Lead sh. azim | Back sh. elev | Back sh. azim | Lead elbow | Back elbow | Bat lag | Bat azimuth | Bat elevation | In-plane bat angle | Off plane | Head turn |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| -1000 | 78 | – | 82 | -58 | 96 | 129 | 124 | -194 | 30 | -185 | 1 | 29 |
| -621 | 81 | -16 | 82 | -64 | 89 | 127 | 123 | -197 | 34 | -187 | 6 | 28 |
| -500 | 82 | -19 | 81 | -70 | 84 | 127 | 123 | -205 | 39 | -193 | 11 | 27 |
| -400 | 81 | -23 | 80 | -76 | 80 | 128 | 124 | -217 | 42 | -201 | 17 | 27 |
| -340 | 81 | -24 | 80 | -80 | 78 | 128 | 124 | -224 | 44 | -205 | 20 | 28 |
| -250 | 83 | -28 | 78 | -82 | 76 | 129 | 122 | -230 | 43 | -210 | 21 | 30 |
| -220 | 84 | -29 | 76 | -82 | 75 | 129 | 122 | -230 | 42 | -210 | 20 | 31 |
| -170 | 88 | -30 | 71 | -75 | 72 | 127 | 121 | -223 | 41 | -206 | 17 | 33 |
| -130 | 88 | -28 | 63 | -60 | 71 | 127 | 124 | -207 | 42 | -193 | 15 | 35 |
| -110 | 85 | -26 | 56 | -50 | 70 | 127 | 127 | -192 | 42 | -182 | 12 | 38 |
| -93 | 81 | -23 | 49 | -41 | 69 | 126 | 131 | -172 | 39 | -166 | 10 | 41 |
| -80 | 78 | -21 | 44 | -36 | 67 | 123 | 133 | -156 | 34 | -153 | 7 | 43 |
| -70 | 76 | -18 | 42 | -30 | 65 | 120 | 132 | -140 | 29 | -139 | 5 | 45 |
| -60 | 75 | -15 | 39 | -25 | 63 | 116 | 130 | -124 | 22 | -123 | 4 | 47 |
| -50 | 74 | -12 | 37 | -22 | 62 | 111 | 125 | -112 | 12 | -107 | 1 | 48 |
| -40 | 74 | -9 | 36 | -18 | 60 | 106 | 117 | -94 | 1 | -87 | 0 | 48 |
| -30 | 73 | -6 | 35 | -15 | 60 | 100 | 107 | -75 | -10 | -65 | 0 | 48 |
| -20 | 73 | -3 | 36 | -12 | 60 | 95 | 93 | -55 | -20 | -43 | 1 | 48 |
| -10 | 71 | -1 | 36 | -10 | 59 | 88 | 78 | -30 | -26 | -19 | 0 | 48 |
| 0 | 70 | -1 | 37 | -8 | 56 | 81 | 66 | -8 | -29 | -0 | 0 | 47 |
| 10 | 68 | -2 | 39 | -8 | 52 | 72 | 55 | 11 | -28 | 17 | 1 | 46 |
| 20 | 66 | -2 | 42 | -8 | 48 | 64 | 48 | 29 | -25 | 34 | 1 | 45 |
| 40 | 60 | -0 | 48 | -8 | 43 | 48 | 34 | 59 | -13 | 64 | 2 | 41 |
| 60 | 56 | 6 | 54 | -4 | 45 | 39 | 27 | 84 | 0 | 93 | 2 | 36 |
| 80 | 51 | 14 | 59 | 0 | 51 | 37 | 28 | 112 | 12 | 122 | 1 | 32 |
| 100 | 46 | 19 | 63 | 4 | 58 | 37 | 35 | 136 | 20 | 146 | 3 | 29 |
| 150 | 43 | 27 | 71 | 18 | 70 | 43 | 53 | 191 | 28 | 197 | 1 | 19 |
| 200 | 49 | 34 | 77 | 27 | 73 | 50 | 68 | 236 | 23 | 237 | 6 | 12 |

Other values from the same study:
- Stride length 42% of height; lead foot lands 11 cm closed — [text]
- Lead foot direction (0 = toes at the pitcher): 69 before the stride, 63 at touch-down, 56 at −170, 49 at contact, 36 by +60. It keeps opening after contact — [text]
- Pelvis drifts back about 6 cm, then moves toward the pitcher 7 cm in the stride, 11 cm in the coil and 5 cm in swing initiation, then stops. It then **rises 5 cm** between −93 ms and contact — [text]
- Head pitch goes −12 to −18 degrees (chin down) by −93 ms. Head side-tilt toward the back shoulder goes −9, −15 (at −93), −31 (contact), −32 (+30), −11 (+200) — [text]
- Back foot carries 34% of body weight at −93 ms, about 13% at −30 ms, 17% at contact and 41% by +200 ms — [text/graph]

How other studies compare at contact (same zero unless noted):

| Study | Hitters | Pelvis | Upper trunk | Note |
|---|---|---:|---:|---|
| [Fortenbaugh 2011](https://scholarlyrepository.miami.edu/cgi/viewcontent.cgi?article=1550&context=oa_dissertations) [text] | 33 AA pros, thrown pitch | 77 | 75 | main source |
| Escamilla, Tago, Welch [second-hand, same source] | 7 to 14 per group, tee or machine | 60 to 83 | 48 to 70 | lower trunk values |
| [Efficacy of Inertial Measurement Units… Baseball Hitting, Sensors 2020](https://pmc.ncbi.nlm.nih.gov/articles/PMC7766213/) | 8 club players, tee | 79 ± 13 | 89 ± 12 | trunk sensor; side tilt 41 ± 9 |
| [Nakata 2014](https://www.jstage.jst.go.jp/article/jpfsm/3/4/3_457/_pdf) | 8 ex-college, soft toss | 92 | 113 | zero = own stance average, shoulder-tip markers |

- Lead knee at contact was 11 to 20 degrees across Escamilla, Tago and Welch — [second-hand] in [Fortenbaugh 2011](https://scholarlyrepository.miami.edu/cgi/viewcontent.cgi?article=1550&context=oa_dissertations)
- [Inkster 2010 thesis](https://opus.lib.uts.edu.au/bitstream/10453/33227/8/02Whole.pdf) (20 players, tee): 44 degrees lead knee, 77 back knee, 37 lead elbow and 48 back elbow at contact, converted from his 180 = straight convention [derived]. These differ clearly from the pros above. Vertical head movement during the swing was 9 ± 7 cm.
- Peak hip-shoulder stretch: 18 degrees at −103 ms ([Fortenbaugh 2011](https://scholarlyrepository.miami.edu/cgi/viewcontent.cgi?article=1550&context=oa_dissertations)); 35 degrees ([Nakata 2014](https://www.jstage.jst.go.jp/article/jpfsm/3/4/3_457/_pdf)); 33 for Welch and 22 for Escamilla, both [second-hand] in [Lim 2015](https://ojs.ub.uni-konstanz.de/cpa/article/view/6368/5737). The spread comes from how the trunk is marked: shoulder tips move further than the rib cage.
- Welch's furthest turn back is quoted two ways inside the same dissertation: pelvis 18 and trunk 30 degrees (p. 12), or 28 and 52 (p. 133). Unresolved; the original was not accessible.
- Two college hitters on a tee: pelvis −25, rib cage −21 and shoulder line −35 degrees at foot off — [Morishita & Yanai](https://ojs.ub.uni-konstanz.de/cpa/article/view/4508/4196)

### Inferences
- **Whole-trunk lean in space [derived]** by stacking the pelvis and trunk angles above, and assuming a neutral standing pelvis reads about −10 (my assumption). Error is probably ±5 degrees.

| ms | Lean toward plate | Lean toward pitcher (+) or catcher (−) | Shoulder line: front higher than back |
|---:|---:|---:|---:|
| −340 | 20 | −6 | 0 |
| −170 | 20 | −13 | 4 |
| −93 | 27 | −20 | 18 |
| −60 | 31 | −17 | 27 |
| −20 | 31 | −9 | 32 |
| 0 | 30 | −8 | 31 |
| +60 | 25 | −12 | 21 |
| +200 | 20 | −20 | about 0 |

- He stays hinged over the plate and turns around that hinge. The forward hinge of the stance *becomes* the side bend at contact. That is one motion, not two.
- **Reach from shoulder to wrist [derived]** from the elbow angles and standard arm lengths, as a share of height H (full arm = 0.332):

| ms | Lead arm | Back arm |
|---:|---:|---:|
| −340 | 0.259 | 0.149 |
| −170 | 0.269 | 0.152 |
| −93 | 0.275 | 0.155 |
| −40 | 0.288 | 0.203 |
| 0 | 0.293 | 0.254 |
| +40 | 0.309 | 0.303 |
| +80 | 0.300 | 0.315 |
| +200 | 0.268 | 0.301 |

- Neither arm is straight at contact. Both are straightest after it.
- For the back foot, his diagram of a frame near contact shows the back foot up on its toe with the heel almost straight above. Together with a 13% load, that supports a toe pivot with a light drag.

### Gaps
- No measured back-heel height or toe-drag distance found.
- Bat-to-lead-forearm angle and wrist (radial/ulnar) angles were not found in open sources. Bat lag is the usable stand-in.
- Horizontal head travel was not found for pros.
- Escamilla 2009 (both), Welch 1995 and Dowling & Fleisig 2016 full texts were blocked. Dowling & Fleisig (170 hitters, 46 pro, 480 Hz, tee) would be the best check on these numbers.

## 3. Bat motion

### Takeaway
A single plane is realistic only from about −60 ms to well after contact. Before that the bat sits 10 to 21 degrees above that plane and has to tip down into it. The bat also moves much later than ours does.

### Cited Findings
- Bat elevation goes from +44 (wrapped) to +39 at −93 ms, then falls almost 70 degrees to −30 at contact, and is back to +28 at +150 ms — [Fortenbaugh 2011](https://scholarlyrepository.miami.edu/cgi/viewcontent.cgi?article=1550&context=oa_dissertations) [text]
- The bat has two speed-ups: to about 1250 degrees/s by −93 ms, then to 2435 at −10 ms. It is still 2233 at contact and 827 at +200 ms — [Fortenbaugh 2011](https://scholarlyrepository.miami.edu/cgi/viewcontent.cgi?article=1550&context=oa_dissertations) [text]
- Bat turn after contact: −7 to 239 degrees in 200 ms — [Fortenbaugh 2011](https://scholarlyrepository.miami.edu/cgi/viewcontent.cgi?article=1550&context=oa_dissertations) [text]
- Statcast tilt is the angle of the bat path to the ground over the **last 40 ms** before contact; the MLB average is 32 degrees, with season averages from about 20 to about 50 — [MLB.com, May 2025](https://www.mlb.com/news/new-statcast-swing-metrics-2025), [MLB glossary, swing path tilt](https://www.mlb.com/glossary/statcast/swing-path-tilt)
- Attack angle is the direction at contact only. It changes by about 4 degrees per tracked frame through the swing (attributed to Tom Tango) — [MLB.com, May 2025](https://www.mlb.com/news/new-statcast-swing-metrics-2025)
- In softball, the hands move in a stable plane 16 to 24 degrees below horizontal while the bat's own plane is 5 to 18 degrees. The bat plane settles only when the bat is 70 to 95 degrees from impact. Hand and barrel paths do not have a constant radius, and the authors question fixed-pivot 2D models — [Milanovich & Nesbit 2014](https://www.jssm.org/volume13/iss1/cap/jssm-13-180.pdf)
- Hand-path radius grows over the first third of the swing, shrinks through the second and shrinks a little or holds in the last third — [Milanovich & Nesbit 2014](https://www.jssm.org/volume13/iss1/cap/jssm-13-180.pdf)
- College hitters' maximum-effort swings: bat 26 to 28 degrees below level when square to the plate, with wide spread (7 to 46) — [Nakashima 2025](https://www.frontiersin.org/journals/sports-and-active-living/articles/10.3389/fspor.2025.1557145/pdf)
- Bat torque and turning power from the hands fall just before impact as the bat gets too fast for the wrists — [Horiuchi 2016](https://www.jstage.jst.go.jp/article/ijshs/14/0/14_201617/_article) [abstract, 99 amateurs]. Cross 2009 reports a small positive then large negative wrist couple — [second-hand] in [Fortenbaugh 2011](https://scholarlyrepository.miami.edu/cgi/viewcontent.cgi?article=1550&context=oa_dissertations)

### Inferences
- **Plane test [derived].** I took his average bat direction at −40 ms and at 0, fitted the plane through them, and measured how far the bat sits from it. The plane tilts 29 degrees, close to Statcast's 32, so his data and Statcast describe the same thing. Distance from that plane: 0 to 1 degree from −50 to +20 ms, up to 3 until +150, 4 to 5 at −70 to −60, 10 at −93, 17 at −170 and 21 at −250. Before about −70 ms the bat is moving in a steeper plane, about 42 degrees.
- **Coding recipe.** Keep the current tilt plane, but drive it with the "In-plane bat angle" column, and lift the bat out of the plane by the "Off plane" column. Scale his curve to each hitter's own Statcast tilt.
- Lag, not bat angle, is what sells the whip: 121 to 133 degrees until −70, then 66 at contact and 26 at +67.

### Gaps
- No open source gave the hand path in inches for baseball pros. Solve it from the two shoulder-to-wrist distances plus the lag angle.
- The fitted plane uses a group average, so an individual's plane may drift more.

## 4. Pitch height, side and contact depth

### Takeaway
Height changes the trunk and arms, not the knees. Inside against outside changes how far the hips open. Early against late contact changes mostly the arms and bat.

### Cited Findings
Angles at contact, 33 AA pros, [Fortenbaugh 2011](https://scholarlyrepository.miami.edu/cgi/viewcontent.cgi?article=1550&context=oa_dissertations) [text, Table 1]. The trunk row is trunk *relative to pelvis*:

| At contact | High in | High out | Low in | Low out | Middle |
|---|---:|---:|---:|---:|---:|
| Lead knee | 17 | 17 | 15 | 18 | 18 |
| Pelvis turn | 79 | 69 | 76 | 61 | 77 |
| Trunk minus pelvis | 1 | 0 | −5 | −8 | −2 |
| Lead upper arm elevation | 70 | 78 | 63 | 72 | 70 |
| Lead upper arm azimuth | 14 | −6 | 0 | −15 | −1 |
| Back elbow | 89 | 77 | 77 | 66 | 81 |
| Bat lag | 79 | 63 | 58 | 51 | 65 |
| Bat elevation | −24 | −21 | −39 | −33 | −30 |
| Bat azimuth | −7 | −16 | 2 | −12 | −8 |
| Head turn | 38 | 48 | 48 | 55 | 47 |

Same pitch height, thrown slower (changeup, so he is early), [Fortenbaugh 2011](https://scholarlyrepository.miami.edu/cgi/viewcontent.cgi?article=1550&context=oa_dissertations) [text, Tables 40 and 41]:

| At contact | On time (fastball) | Early, hit | Early, missed |
|---|---:|---:|---:|
| Pelvis turn | 77 | 76 | 76 |
| Trunk minus pelvis | −2 | −4 | −4 |
| Back elbow | 81 | 67 | 51 |
| Bat lag | 65 | 51 | 34 |
| Bat azimuth | −8 | 9 | 46 |
| Bat elevation | −30 | −27 | −18 |
| Lead knee | 18 | 20 | 19 |
| Pelvis peak time (ms) | −71 | −88 | −109 |
| Bat peak time (ms) | −10 | −16 | −24 |

- Ten skilled hitters, tee: pelvis and shoulder turn at impact were larger on inside balls and smaller on outside balls — [Tago 2006 abstract](https://www.jstage.jst.go.jp/article/jjbse/10/4/10_2006_007/_article/-char/en)
- On high balls, hitters had less back-hip and lead-hip bend than on low balls — Tago, tee [second-hand] in [Fortenbaugh 2011](https://scholarlyrepository.miami.edu/cgi/viewcontent.cgi?article=1550&context=oa_dissertations)
- Swings are flatter on high pitches and steeper on low ones — [MLB glossary, swing path tilt](https://www.mlb.com/glossary/statcast/swing-path-tilt)

### Inferences
- **Depth rule [derived].** For contact further out front, turn the bat first. Each extra 10 degrees of bat azimuth goes with about 8 degrees less back-elbow bend and 8 degrees less lag, and no change in the hips.
- For deep contact, run the same rule backward: more elbow bend, more lag. Letting the hips stay at 61 to 69 degrees is right only for balls hit deep on the *outside*.
- For a low ball, hinge more at the hips and drop the barrel (elevation −33 to −39). Do not squat: the lead knee is 15 to 18 degrees at every location.
- Head turns further toward the plate on outside balls (48 to 55) than inside (38 to 48).

### Gaps
- No study isolates deep against out-front contact for the same pitch location in pros. The changeup comparison is the nearest.
- No published link found between an individual's tilt and his trunk side bend. Expect steeper swings to have more; the size is unknown.

## 5. Body proportions and build

### Takeaway
Our segment lengths are already right. Proportions are not why it looks wrong.

### Cited Findings
| Segment, share of height | Standard ([Winter, Fig. 4.1 (Drillis & Contini)](https://courses.grainger.illinois.edu/me481/sp2021/Anthro-Winter.pdf)) | Current code |
|---|---:|---:|
| Thigh | 0.245 (0.530 − 0.285) | 0.245 |
| Shin | 0.246 (0.285 − 0.039) | 0.246 |
| Ankle height | 0.039 | 0.036 |
| Foot length | 0.152 | 0.15 |
| Hip width (full) | 0.191 | 0.180 |
| Shoulder width (full) | 0.259 | 0.236 |
| Hip to shoulder height | 0.288 (0.818 − 0.530) | 0.292 |
| Upper arm | 0.186 | 0.186 |
| Forearm | 0.146 | 0.146 (+2.6 in to grip) |
| Hand | 0.108 | n/a |
| Head and neck (chin to crown) | 0.130 | drawn as a circle, radius 0.063 |

- The source calls these "a good approximation in the absence of better data" — [Winter, Fig. 4.1 (Drillis & Contini)](https://courses.grainger.illinois.edu/me481/sp2021/Anthro-Winter.pdf)
- Double-A hitters averaged 184 cm (6 ft 0.4 in) and 92 kg (203 lb) — [Fortenbaugh 2011](https://scholarlyrepository.miami.edu/cgi/viewcontent.cgi?article=1550&context=oa_dissertations)

### Inferences
- Widening the shoulders to 0.25 to 0.26 would suit pro builds and read more athletic. That is a style choice, not a measured MLB value.
- Vary limb thickness and shoulder width with weight; keep bone lengths tied to height.

### Gaps
- No measured limb proportions or arm spans for MLB hitters found. Do not claim player-specific limb lengths.

## 6. What is wrong with our current figure, worst first

### Takeaway
The biggest faults are timing and straight limbs, not proportions. The hips finish turning before the bat starts, the lead leg is locked almost straight throughout, and the bat runs far ahead of a real one.

### Cited Findings
"Ours" comes from running `pose()` in `mockups/swing-from-above.html` for the four hitters in the mockup, with ball flight taken as 400 ms. Hip and shoulder turn and bat timing come straight from its formulas at the default depth; his depth setting shifts them (pelvis ±8, trunk ±20). "Real" is [Fortenbaugh 2011](https://scholarlyrepository.miami.edu/cgi/viewcontent.cgi?article=1550&context=oa_dissertations).

| # | Error | Ours | Real |
|---:|---|---|---|
| 1 | **Hips turn too early and then stop.** Tied to the foot-move easing | 14 at −250, 42 at −170, 64 at −93, done by −50 | −20, −13, 20, then 48 at −50 and still turning at 290 degrees/s at contact |
| 2 | **Lead leg locked straight** all swing (side effect of setting hip height to 98.5% leg length) | 20 from −170 to the finish (two of the four bend to 33 to 49 during the stride) | 48 until −130, 40 at −93, 28 at −40, 18 at contact, 11 at +73 |
| 3 | **Bat comes too early, with no whip** | 108 to go at −93, 51 at −40, 26 at −20; about 1360 degrees/s at contact | 166, 87, 43; about 2230 at contact |
| 4 | **Bat not cocked at the start** | lag 56 to 57 at −340 | lag 124, rising to 133 at −80 |
| 5 | **Far too much hip-shoulder twist, and it never closes** | 36 to 49 from −250 to −93, still 18 at contact | peak 18 at −103, 2 at contact |
| 6 | **Shoulders and hips nearly level at contact** | shoulder line 17, hip line 7 | about 31 and 27, back side low |
| 7 | **Elbows wrong.** Lead arm kinks mid-swing; back arm snaps straight too soon | lead 83, then 116 to 128 at −93, then 56 to 85; back 150, then 20 to 62 at contact | lead a smooth 78, 69, 56; back 128 until −93, then 81 |
| 8 | **Lead foot lands too late** | still moving until about −50 | down between −340 and −175 |
| 9 | **Body sinks into contact** | hips drop up to 7 in and head up to 8 in from −340 to 0 (three of four hitters) | pelvis rises 2 in from −93 to 0 |
| 10 | **Shoulders stop short in the finish; lead arm folds up** | trunk 98; lead elbow 146 to 150 | trunk 135; lead elbow 73 at +200 |
| 11 | **Bat stays upright, then blends into the plane** | custom "lift" blend | 20 above plane early, 10 at −93, 0 by −50 |
| 12 | **Back heel up too soon and only linked to the feet clock** | half up by about −220 | should follow the hips, −170 to −50 (inferred) |

### Inferences
Fix order that gives the most for the least work:
1. Replace `u` with real milliseconds from −650 to +200 and read every joint from the tables by smooth interpolation (cubic, not separate easings).
2. Set pelvis and trunk turn, tilt and side drop from the first table. Contact values: pelvis 77 and trunk 75, not 68 and 50.
3. Set hip height from the lead knee angle, then solve the back leg. Do not set it from maximum leg length.
4. Build the arms from the shoulders out: shoulder-to-wrist distances plus lag give the hands. At contact, blend to the Statcast contact point over the last 60 ms or so, by moving the trunk a little and then the elbows.
5. Drive the bat from the in-plane and off-plane columns, using the hitter's own tilt.
6. Hold the lead foot planted from about −250 ms (a middle value between the two foot-down definitions). Let it keep turning open to +60 ms.
7. Start the back heel lift at about −170 ms, up on the toe by about −50.
8. Do not pause at contact. The code now holds the frame for half a second there, and its bat speed jumps from about 1360 to 1720 degrees/s across the hold.

### Gaps
- "Ours" at the elbows is measured to the grip, not the wrist, so it is a few degrees off a strict comparison.
- Order of visual harm is my judgement from the size of each error, not a viewer test.

## 7. A real motion-capture dataset exists, but the licence blocks us

### Takeaway
[OpenBiomechanics](https://github.com/drivelineresearch/openbiomechanics) publishes full 3D joint positions for 677 hitting swings. That is exactly what this figure needs, but it is non-commercial only.

### Cited Findings
- 677 swings from 98 hitters, mostly college level, 360 Hz markers, joint-centre positions, pitching machine at about 65 mph from about 40 ft. A browser swing viewer is included (code under MIT) — [OpenBiomechanics](https://github.com/drivelineresearch/openbiomechanics), [hitting README](https://github.com/drivelineresearch/openbiomechanics/tree/main/baseball_hitting)
- Data are CC BY-NC-SA 4.0. The licence says commercial use includes sole proprietorships "with the intent to profit now or in the future", covers derived works, and bars anyone tied to a professional sports organization or financial analysis firm. Paid commercial licensing is offered — [LICENSE-DATA](https://github.com/drivelineresearch/openbiomechanics/blob/main/LICENSE-DATA.md)

### Inferences
- A site that plans to charge should not use this data, or averages taken from it, without a paid licence. I computed nothing from it. I had fetched its small summary tables before reading the licence and deleted them unused.
- Asking for a commercial licence is the owner's decision. It would be the biggest single jump in realism.
- The viewer's MIT code could be studied for how it draws a skeleton and bat.

### Gaps
- Licence price and terms unknown.

## Source access log
- **Full text read:** Fortenbaugh 2011; Nakata 2014; Inkster 2010 (results and definitions); Milanovich & Nesbit 2014 (kinematics sections); Nakashima 2025 (methods, results); Morishita & Yanai; Lim 2015 (3 recreational players, weak); Winter Fig. 4.1; MLB pages.
- **Read through an automated page summary:** Sensors 2020 study. Its table repeats one value for two axes, so treat its secondary axes with care.
- **Abstract only:** Dowling & Fleisig 2016; Horiuchi 2016; Tago 2006.
- **Not accessible, quoted second-hand:** Welch 1995; Escamilla 2009a and 2009b; Cross 2009; Katsumata 2007. The search tool suggested hip-shoulder separations of 40 to 55 degrees for "elite MLB hitters" from a training website; that is unsupported and should not be used.
