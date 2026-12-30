# Real hitting-motion sources and their licences (checked 27 Dec 2026)

How far to trust the quotes: the OpenBiomechanics licence files and README, the CMU pages (dated archive copies) and the Mixamo Additional Terms were read directly as raw text. Other pages were read through a fetch tool that summarises, so treat those quotes as short extracts and re-read the live clause before paying. Items marked **[search snippet]** were never opened on the primary page. This is a reading of licence text, not legal advice.

## Overview: which sources could legally drive the figure?

### Takeaway
The best data (Driveline OpenBiomechanics) is barred from commercial use unless a paid licence is negotiated. The sources that look usable now are CMU's single free baseball swing, a $12.50 mocap pack on RenderHub, Mixamo (if the raw files are not exposed), and a swing we capture ourselves, which gives the cleanest rights.

### Cited Findings

| Source | Real mocap of a hitter? | Bat tracked? | Load to follow-through? | Price | Verdict for a commercial website |
|---|---|---|---|---|---|
| Driveline OpenBiomechanics, free release | Yes: 98 hitters, 677 swings, 360 Hz | **Yes, 10 markers** | Probably (about 804 frames, roughly 2.2 s per trial); not visually checked | Free | **Only non-commercial** ([licence](https://github.com/drivelineresearch/openbiomechanics/blob/main/LICENSE-DATA.md)) |
| Driveline, paid licence | Yes, from a larger dataset | Presumably the same; confirm | Confirm | Not published; ask | **Usable once a written licence is signed** ([licence](https://github.com/drivelineresearch/openbiomechanics/blob/main/LICENSE-DATA.md)) |
| CMU trial 124_07 "Baseball Swing" | Yes, one swing, 120 Hz, skill level unstated | No bat object listed | Not verified | Free | **Usable commercially**; do not resell the data itself ([CMU home, archived 3 Jan 2026](https://web.archive.org/web/20260103161944/http://mocap.cs.cmu.edu/)) |
| RenderHub, Tomasi Studios pack | Sold as mocap; "Swing 1" left- and right-handed | Not stated | Not stated | $12.50 | **Usable commercially**; terms name web games and website designs ([licence](https://renderhub.com/info/3d-content-licensing)) |
| Mixamo baseball clips | Baseball hit/swing clips exist per users; exact names unverified | No: users ask how to add a bat | Not verified | Free | **Usable when embedded; raw files may not be shipped.** Plain FBX/GLB on a public URL is a grey area ([Adobe terms](https://www.adobe.com/legal/terms.html)) |
| Unity Asset Store packs | Some, per listing text | Mostly not stated | Not stated | about €54 to €184 | **Usable if embedded and not extractable** ([Unity support](https://support.unity.com/hc/en-us/articles/34387186019988-Can-I-use-assets-from-the-Asset-Store-with-other-engines)) |
| Fab "Baseball Batter Animated" | **No, hand-animated** | Bat model included | Hit, miss and prepare clips | £15.62 ex tax | Licence usable, but not real motion ([listing](https://www.fab.com/listings/788254ec-119f-4b94-9534-3feee9f8069e)) |
| TurboSquid | No mocap batter found | n/a | n/a | n/a | **Poor fit**: other WebGL uses need advance approval ([licence](https://blog.turbosquid.com/turbosquid-3d-model-license/)) |
| Reallusion / ActorCore | iClone baseball pack has swing motions [search snippet] | Not stated | Not stated | Not found | **Unclear**: interactive use allowed only if packaged/encrypted ([EULA](https://www.reallusion.com/Content/EULA/EULA.htm)) |
| AMASS | Aggregated research mocap | No | n/a | Free | **No** without a paid licence ([licence](https://amass.is.tue.mpg.de/license.html)) |
| Bandai Namco dataset | No baseball mentioned | No | n/a | Free | **No** (CC BY-NC 4.0) ([README](https://github.com/BandaiNamcoResearchInc/Bandai-Namco-Research-Motiondataset/blob/master/README.md)) |
| Our own capture | Yes, a hitter of our choice | Yes in an optical studio that agrees to track it | Yes, we decide | see last section | **Best rights position**, with a signed performer release |

### Inferences
- No source found gives all four of: real hitter, tracked bat, clear commercial web rights, and a published price.
- Suggested order: (1) prototype with CMU 124_07 and the $12.50 RenderHub pack; (2) ask Driveline for a commercial quote; (3) if that fails or is too dear, book one optical studio day with a real hitter and a marked bat.
- The site already plans to place feet, bat angles and contact point from each hitter's published averages. So the base clip mainly has to supply believable pelvis, torso, arm and head timing, and a clip without a bat can still work: attach the bat to the hands and drive it from the published angles.
- Driving every MLB hitter from one base clip means the body motion is **not** that player's. The page should say so plainly.

### Gaps
- No clip was downloaded or previewed (per the brief), so motion quality is unverified for every source.

## Driveline OpenBiomechanics Project: hitting data, files and licence

### Takeaway
It does include hitting, and it is the ideal dataset technically: 98 hitters, 677 swings, 360 Hz, with a tracked bat. The free release cannot be used on this website, because the licence bans commercial use and explicitly includes sole proprietorships that intend to profit later.

### Cited Findings
**What is in it**
- 677 swing trials from 98 athletes, plus 604 paired HitTrax ball-flight rows — [README](https://github.com/drivelineresearch/openbiomechanics/blob/main/README.md)
- Highest level per hitter: 74 college, 12 high school, 8 MiLB, 4 independent; 71 right-handed, 27 left-handed; 4 to 9 swings each. No MLB category (own count) — [metadata.csv](https://github.com/drivelineresearch/openbiomechanics/blob/main/baseball_hitting/data/metadata.csv)
- Mean peak bat speed 67.1 mph across all swings, 69.5 mph for the 47 MiLB swings; highest single swing 80.9 mph (own calculation) — [metadata.csv](https://github.com/drivelineresearch/openbiomechanics/blob/main/baseball_hitting/data/metadata.csv)
- All swings were against a pitching machine at about 65 mph from about 40 ft — [hitting README](https://github.com/drivelineresearch/openbiomechanics/blob/main/baseball_hitting/README.md)
- Marker data at 360 Hz; force plates (four) at 1,080 Hz — [hitting README](https://github.com/drivelineresearch/openbiomechanics/blob/main/baseball_hitting/README.md)
- Bat: "Ten markers are used to track the bat" — [hitting README](https://github.com/drivelineresearch/openbiomechanics/blob/main/baseball_hitting/README.md)
- Files: raw C3D plus four full-signal tables: `force_plate`, `joint_angles` (body and bat), `joint_velos`, and `landmarks` (joint centres for hands, wrists, elbows, shoulders, hips, knees, ankles). Events given: front foot contact, foot plant, ball contact — [hitting README](https://github.com/drivelineresearch/openbiomechanics/blob/main/baseball_hitting/README.md)
- Download sizes: hitting C3D 432 MB; landmarks 66 MB; joint angles 66 MB — [release dataset-v1](https://github.com/drivelineresearch/openbiomechanics/releases/tag/dataset-v1)
- An independent user reports 55 markers (45 body, 10 bat) and about 804 frames per trial — [baseball-cv](https://github.com/yasumorishima/baseball-cv)

**Licence**
- Code is MIT; data is CC BY-NC-SA 4.0 with an added exclusion — [license.txt](https://github.com/drivelineresearch/openbiomechanics/blob/main/license.txt)
- "You may not use the material for commercial purposes." Commercial "includes but is not limited to for-profit organizations, corporations, and sole proprietorships with the intent to profit now or in the future" — [LICENSE-DATA.md](https://github.com/drivelineresearch/openbiomechanics/blob/main/LICENSE-DATA.md)
- It covers "All data and any derived works", including C3D files, full-signal tables, POI and metadata CSVs, and the biomechanics documentation — [LICENSE-DATA.md](https://github.com/drivelineresearch/openbiomechanics/blob/main/LICENSE-DATA.md)
- Share-alike: if you remix, transform or build on it "you must distribute your contributions under the same license" — [LICENSE-DATA.md](https://github.com/drivelineresearch/openbiomechanics/blob/main/LICENSE-DATA.md)
- Any "employee or contractor employed by, associated with, or a significant shareholder of a professional sports organization or financial analysis firm is forbidden to use" the data "for any use whatsoever" without a written paid licence — [LICENSE-DATA.md](https://github.com/drivelineresearch/openbiomechanics/blob/main/LICENSE-DATA.md)
- Underlying Creative Commons definition: NonCommercial means "not primarily intended for or directed towards commercial advantage or monetary compensation" — [CC BY-NC-SA 4.0 legal code](https://creativecommons.org/licenses/by-nc-sa/4.0/legalcode.en)

**Route to a commercial licence**
- The public data is "a sample of a larger dataset" that is "available for paid licensing for commercial uses" — [LICENSE-DATA.md](https://github.com/drivelineresearch/openbiomechanics/blob/main/LICENSE-DATA.md)
- For commercial data licensing, email sportsscience@drivelinebaseball.com and CC gretchen@drivelinebaseball.com — [CONTRIBUTING.md](https://github.com/drivelineresearch/openbiomechanics/blob/main/CONTRIBUTING.md)

**The MIT-licensed browser viewer**
- The repo now has a browser swing viewer that animates a 3D skeleton and bat, overlays two swings, and offers pitcher, behind-plate, side and top-down cameras. Its code follows the MIT licence; the data does not — [swing_visualizer README](https://github.com/drivelineresearch/openbiomechanics/blob/main/swing_visualizer/README.md)
- It estimates contact as the frame of peak barrel speed, and does not fill marker gaps — [swing_visualizer README](https://github.com/drivelineresearch/openbiomechanics/blob/main/swing_visualizer/README.md)

### Inferences
- **Verdict, free data: no.** The site plans a paid tier, so it falls inside the licence's own definition of commercial, even while pages are free.
- Adjusting the motion to each MLB hitter would not help: that is a derived work, still non-commercial and share-alike.
- The pro-sports exclusion does not appear to bite an independent site, but non-commercial already rules it out.
- The MIT viewer code can legally be studied or reused (keep the copyright notice) to play a swing we do have rights to, such as our own capture.
- About 804 frames at 360 Hz is roughly 2.2 seconds, long enough for load through follow-through. That is arithmetic, not a visual check.

### Gaps
- No published price, minimum term, or statement that web display is something Driveline will license.
- Not verified whether every trial keeps clean bat markers after contact.

## Other free motion-capture libraries (CMU, Mixamo, research sets)

### Takeaway
CMU is the only free library found that has a real baseball swing and clearly allows commercial products. Mixamo allows commercial use, but not distributing its raw files, which is awkward for a browser. The academic sets checked are either non-commercial or have no batting.

### Cited Findings
**CMU Graphics Lab**
- Subject 124 lists 07 "Baseball Swing" and 08 "Baseball Bunt" (plus two pitches), at 120 fps, as C3D and AMC — [CMU subject 124, archived 2016](https://web.archive.org/web/20160130184139/http://mocap.cs.cmu.edu/search.php?subjectnumber=124)
- "You may include this data in commercially-sold products, but you may not resell this data directly, even in converted form." It asks for an acknowledgement — [CMU home, archived 3 Jan 2026](https://web.archive.org/web/20260103161944/http://mocap.cs.cmu.edu/)
- The FAQ says the data "may be copied, modified, or redistributed without permission", with no quality guarantee — [CMU FAQ, archived 18 Dec 2026](https://web.archive.org/web/20261218195620/http://mocap.cs.cmu.edu/faqs.php)
- Capture: 12 Vicon cameras, 41 body markers; toe and hand joints "tend to be noisy" and may need smoothing — [FAQ](https://web.archive.org/web/20261218195620/http://mocap.cs.cmu.edu/faqs.php), [home](https://web.archive.org/web/20260103161944/http://mocap.cs.cmu.edu/)
- KIT mirrors the same trial with an empty "Objects" field, so no bat is recorded there — [KIT motion #1143](https://motion-database.humanoids.kit.edu/details/motions/1143/?listpage=4)

**Mixamo (Adobe)**
- The Additional Terms (effective 23 June 2021) contain one clause: no use of the content to train or improve machine learning. Everything else falls to Adobe's General Terms — [Mixamo Additional Terms](https://wwwimages2.adobe.com/content/dam/cc/en/legal/servicetou/Mixamo-Addl-Terms-en_US-20210623.pdf)
- General Terms on Content Files: reproduce and distribute only with your End Use; "under no circumstances can you distribute the Content Files on a stand-alone basis" — [Adobe General Terms](https://www.adobe.com/legal/terms.html)
- The forum FAQ Adobe users are pointed to says free "unlimited commercial or non commercial use", but no free or paid distribution of raw character or animation files. The page does not label its author as Adobe staff — [community FAQ, 2022](https://community.adobe.com/questions-696/mixamo-faq-licensing-royalties-ownership-eula-and-tos-589400)
- In Nov 2026 someone asked specifically about animations embedded in a commercial web app. The only reply, from a community expert, pointed back to the FAQ and did not answer — [thread](https://community.adobe.com/questions-696/using-mixamo-animations-for-various-chatbot-avatars-in-a-commercial-web-app-embedded-not-distributed-as-files-1656361)
- Users mention a "baseball hit" preset and ask how to add a bat to the hand — [Adobe community thread](https://community.adobe.com/questions-696/adding-objects-to-existing-mixamo-animations-after-mixamo-download-589206) [search snippet]

**Research sets**
- AMASS: "any use for commercial purposes, is prohibited"; commercial licences via ps-license@tue.mpg.de — [AMASS licence](https://amass.is.tue.mpg.de/license.html)
- KIT states no licence or commercial policy for its motions — [KIT FAQ](https://motion-database.humanoids.kit.edu/faq/)
- Bandai Namco datasets are CC BY-NC 4.0 and mention no baseball — [README](https://github.com/BandaiNamcoResearchInc/Bandai-Namco-Research-Motiondataset/blob/master/README.md)
- The baseball sets surfaced on Zenodo and 4TU are pitching, not hitting — [Zenodo 7022794](https://zenodo.org/record/7022794), [4TU](https://data.4tu.nl/datasets/e1d11a8a-6a6a-4437-a47a-8c6c474c46b9) [search snippets]
- Roboflow has a "Baseball Swing Hitting" set under CC BY 4.0; it appears to be 2D image annotation, not 3D motion — [Roboflow](https://universe.roboflow.com/pose-szflg/baseball-swing-hitting) [search snippet; page refused the fetch]

### Inferences
- **CMU verdict: usable commercially.** Ship our own processed joint tracks inside the viewer, credit CMU, and offer no download. It is one swing by a performer of unknown skill, so expect clean-up and possibly amateur mechanics.
- Take CMU's trial from CMU rather than through AMASS, because AMASS adds its own non-commercial terms.
- **Mixamo verdict: usable commercially with care.** Converting the clip into numbers on our own skeleton, bundled in the app, is closer to "embedded in the End Use" than hosting a Mixamo FBX/GLB at a public URL. Adobe has not confirmed this for browsers.

### Gaps
- The live CMU site did not respond, so archive copies were used. The subject 124 list dates from 2016.
- Adobe's own Mixamo FAQ page returned 403. Exact Mixamo clip names could not be confirmed (the catalogue needs a login).
- Searches of Dryad, Figshare and Mendeley surfaced no open 3D batting or softball dataset. That is absence from search results, not proof none exists. The SMPL body-model licence was not checked separately.

## Paid marketplaces: baseball batting packs and web terms

### Takeaway
RenderHub's $12.50 pack is the cheapest item found that is sold as motion capture, has named swings for both hands, and has terms naming web games. Most other licences need the clip locked inside the product, and a plain browser file does not clearly meet that.

### Cited Findings
- **RenderHub, Tomasi Studios "15 Baseball Motion Capture Animations"**: $12.50, FBX, 42 MB, includes "Swing 1 left handed", "Swing 1 right handed" and "Small hit". Bat and frame rate not stated — [listing](https://www.renderhub.com/tomasi-studios/14-baseball-motion-capture-animations)
  - Extended Use License allows commercial use, naming "computer/web/mobile games" and "website designs and layouts". No resale, and no redistribution "except in the form of a Creation" — [licence](https://renderhub.com/info/3d-content-licensing)
- **Unity "Baseball Core Motions" (POLYGONCRAFT)**: €54.28 ex tax, v2.1, July 2023 — [listing](https://assetstore.unity.com/packages/3d/animations/baseball-core-motions-pitcher-catcher-hitter-etc-105087). Older index text says 35 mocap clips and $9 [search snippet], which conflicts with the live price
- **Unity "Baseball Extra Motions"**: €55.20 — [listing](https://assetstore.unity.com/packages/3d/animations/baseball-extra-motions-pitcher-catcher-hitter-etc-165400)
- **Unity "AA Basic Baseball"**: €64.39 — [listing](https://assetstore.unity.com/packages/3d/animations/aa-basic-baseball-movement-animations-package-280985). Index text says 218 mocap clips, 34 for the batter, animations only with no equipment [search snippet]
- **Unity "Home Run Swing Pack" (MotionCapify)**: €184.01, released June 2026; the page read gave no description of capture method or bat — [listing](https://assetstore.unity.com/packages/3d/animations/home-run-swing-pack-369018)
  - Unity assets may be used in other engines, but not "in a way that allows others to extract them from your final product" — [Unity support](https://support.unity.com/hc/en-us/articles/34387186019988-Can-I-use-assets-from-the-Asset-Store-with-other-engines). They must be embedded with "substantial, original content" — [Unity EULA](https://unity.com/legal/as-terms)
- **Superhive "Motion Cast #26 Vol. 2"**: over 150 FBX clips at 60 fps, about 50 for batter and runner — [listing](https://superhivemarket.com/products/baseball-animations---motion-cast26-vol) [search snippet; page refused the fetch; price and licence unknown]
- **Fab "Baseball Batter Animated" (Code This Lab)**: £15.62 ex tax, FBX and Unreal, bat model included, clips include Hit Ball, Missing Ball and Prepare To Batting; "no motion capture" — [listing](https://www.fab.com/listings/788254ec-119f-4b94-9534-3feee9f8069e)
- **Fab "Baseball Bat Animations" (HandMade)**: £23.43, bat used as a weapon, no motion capture — [listing](https://www.fab.com/listings/4b116d9d-ae14-462a-aba5-e20c96982366)
  - Fab allows use with "any compatible tools" and commercial distribution of projects; no standalone redistribution — [Fab licence summary](https://www.fab.com/eula)
- **CGTrader**: "Baseball Actions", 28 clips, $25, and "Dan Swinging a Bat", $29.95 FBX [search snippets; listing pages came back empty] — [first](https://www.cgtrader.com/3d-models/sports/game/baseball-actions-animations), [second](https://www.cgtrader.com/3d-models/character/man/male-scan-dan-animation)
  - Its terms require "all commercially reasonable measures to prevent the end user from gaining access", with encryption given as an example — [CGTrader terms](https://www.cgtrader.com/pages/terms-and-conditions)
- **TurboSquid**: WebGL exports from Unity, Unreal and Lumberyard are permitted; other WebGL uses need advance approval and conversion to a non-standard format — [TurboSquid licence](https://blog.turbosquid.com/turbosquid-3d-model-license/)
- **Reallusion / ActorCore**: motions count as content; Standard License interactive use must be packaged in "proprietary, compiled, or encrypted formats" — [Content EULA](https://www.reallusion.com/Content/EULA/EULA.htm). Its licence table allows "Games, XR, & Interactive Online Services" on Standard but reserves "Embed into any application or service" for Enterprise — [licence page](https://www.reallusion.com/license/content.html)
- **MoCap Online**: no baseball pack found. Its Standard License stops at 1 million end users or $1 million revenue and requires that extraction be prevented — [licence](https://mocaponline.com/pages/license)

### Inferences
- **RenderHub verdict: usable commercially**, and low-risk as a $12.50 trial. Ship baked joint data inside the viewer, not the FBX.
- **Unity and CGTrader verdict: usable only if hard to extract.** Browser files can always be inspected. Baking to our own compressed format is a reasonable measure, but whether it satisfies each seller is unclear.
- **Reallusion verdict: unclear.** Its two pages pull in different directions for a website; ask first.
- Buying a clip does not prove the seller captured a skilled hitter. Watch the preview before paying.

### Gaps
- For the packs above, bat animation, frame rate and full load-to-follow-through could not be confirmed from the pages.
- TurboSquid's current licensing page returned 403; the terms above come from its own blog copy.

## Recording our own hitter

### Takeaway
This gives the cleanest rights and control over the swing. An optical studio day with a marked bat is the quality choice; phone-based tools are far cheaper but were not shown to handle bat-speed motion, and none of the tool pages read describes bat tracking.

### Cited Findings
- **Optical studio**: one vendor guide puts 2026 rates at about $500 to $5,000 a day, most mid-tier studios $1,500 to $3,000, with clean-up at $75 to $150 an hour and 2 to 8 times the capture time — [MoCap Online guide](https://mocaponline.com/blogs/mocap-news/motion-capture-cost-guide)
- An Australian university studio lists a Vicon day at $3,295 (assumed AUD) with two operators and five FBX outputs — [WAAPA rate card](https://waapa.ecu.edu.au/__data/assets/pdf_file/0006/1084965/WAAPA-Performance-Capture-Rate-Card.pdf) [search snippet; page refused the fetch]
- **OpenCap**: two or more iOS devices, 60 Hz video in the validation, mean joint-angle error 4.5° (range 1.7° to 10.3°); source code is Apache 2.0 — [validation paper](https://pmc.ncbi.nlm.nih.gov/articles/PMC10586693)
- OpenCap's hosted service is "freely available for academic research use" — [opencap-core README](https://github.com/opencap-org/opencap-core). Model Health, Inc. supports the non-academic, commercial use — [paper disclosure](https://pmc.ncbi.nlm.nih.gov/articles/PMC10586693)
- **Theia3D and Hawk-Eye**, tested on 18 college pitchers: mean joint position error 52 mm and 57 mm, with shoulder rotation less reliable — [Univ. of Kentucky record](https://scholars.uky.edu/en/publications/assessing-the-accuracy-of-in-stadium-and-portable-multi-camera-ma/) [search snippet]
- **Move AI (Move One)**: single iPhone; free tier has 30 one-off credits, then $18, $48, $225 and $490 a month plus VAT — [Move One pricing](https://docs.move.ai/knowledge/move-one-pricing). Its docs mark a "Personal" plan as non-commercial, with commercial use from Standard up — [plans page](https://docs.move.ai/knowledge/move-ai-pricing-plans-credits) [search snippet; page now 404]
- A Move AI Creator-plan agreement says you own your Outputs — [EULA](https://docs.move.ai/knowledge/eula-creator-plan-1) [search snippet; page now 404; may be a legacy plan]
- **DeepMotion**: the free tier is for "personal, non-commercial use"; a paid plan is needed for licensed animation. Exports FBX and BVH — [FAQ](https://www.deepmotion.com/faq), [Animate 3D pricing](https://www.deepmotion.com/pricing-animate3d)
- **Rokoko Vision**: free plan includes 30 seconds of AI video a month; Basic is $10 to $12 a month for 600 seconds. A second price block on the same page conflicts — [Rokoko pricing](https://rokoko.com/pricing/)

### Inferences
- At 70 mph the barrel moves about 1.7 ft between frames at 60 Hz, against about 0.3 ft at 360 Hz. Phone capture will therefore miss much of the bat path near contact.
- For this project a missed bat is tolerable, since bat angles come from published averages. A phone capture could supply body timing for a prototype; a studio day should supply the final version.
- For a studio: ask for a bat tracked as a rigid body, 240 Hz or higher, C3D plus FBX, load through full follow-through, both a right- and a left-handed hitter, and written ownership of the data.
- **Verdict: usable commercially**, provided a paid or commercial tool plan is used, the performer signs a release, and the studio assigns the data. Do not film or convert footage of MLB players or broadcasts; that raises separate rights questions.

### Gaps
- No study validating markerless capture for baseball **batting** was found; the evidence above is for pitching or general movement.
- Not verified: OpenCap's terms page (loads only by script), Model Health and Theia prices, DeepMotion paid prices (third-party sites disagree), and current ownership clauses for Move AI, DeepMotion and Rokoko output.
