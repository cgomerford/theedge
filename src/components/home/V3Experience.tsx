import type { ReactNode } from 'react'
import Link from 'next/link'
import PlayerSearch from '@/components/PlayerSearch'
import PitchShapeSnippet from '@/components/mlb-hub/PitchShapeSnippet'
import HomeV2HeroActions from './HomeV2HeroActions'
import V2UserDesk from './V2UserDesk'
import V3InteractiveStage from './V3InteractiveStage'
import { Headshot } from './Logo'
import type { SeasonDoor } from './SeasonDoors'
import type { HubShapeSpotlight } from '@/lib/mlb-hub/types'

const DIRECTORY_TOOLS: { num: string; label: string; group: string; desc: string; href: string }[] = [
  { num: '01', label: 'Watch Rules', group: 'Alerts', desc: 'Velocity dips, pitch-shape drift & prospect alerts', href: '/me/rules' },
  { num: '02', label: 'Pitch Shape Lab', group: 'Pitching', desc: 'Movement & whiff maps across 5 pro levels', href: '/mlb/lab/pitch-shape' },
  { num: '03', label: 'Scout Reports', group: 'Pre-game', desc: 'Starters, ABS, bullpen, leverage & lineups', href: '/mlb/scout-reports' },
  { num: '04', label: 'Sequencing Lab', group: 'Pitching', desc: '0-0 mixes, transitions & Game Plan Cards', href: '/mlb/lab/sequencing' },
  { num: '05', label: 'Situational Craft', group: 'Team', desc: 'xSit+ v2 4-factor model & tag-up zone', href: '/mlb/lab/situational-craft' },
  { num: '06', label: 'Three True Outcomes', group: 'Batting', desc: 'Interactive K / BB / HR hex triangle', href: '/mlb/lab/true-outcomes' },
  { num: '07', label: 'Pitching Lab', group: 'Pitching', desc: 'Arsenal, location, overlay, stuff & H2H', href: '/mlb/lab/pitching-lab' },
  { num: '08', label: 'Batting Lab', group: 'Batting', desc: 'Pitch splits, hot zones, swing & platoon', href: '/mlb/lab/batting-lab' },
  { num: '09', label: 'Spray Lab', group: 'Batting', desc: 'Pulled air & wall effects vs xwOBA', href: '/mlb/lab/spray' },
  { num: '10', label: 'The MLB Test', group: 'Farm', desc: 'Minor leaguers vs future MLB opponents', href: '/mlb/lab/mlb-test' },
  { num: '11', label: 'Rotation Lab', group: 'Team', desc: 'Club workload, rest & arm slot signals', href: '/mlb/lab/rotation' },
  { num: '12', label: 'x9Stuff Lab', group: 'Pitching', desc: 'Stuff, command & overall on a 100 scale', href: '/mlb/lab/stuff' },
  { num: '13', label: 'Ask the Stats', group: 'Search', desc: 'Plain-English Statcast question engine', href: '/mlb/ask' },
]

const QUICK_PLAYERS = [
  { name: 'Tarik Skubal', href: '/mlb/lab/pitching-lab/669373' },
  { name: 'Paul Skenes', href: '/mlb/lab/pitching-lab/694973' },
  { name: 'Aaron Judge', href: '/mlb/lab/batting-lab/592450' },
  { name: 'Shohei Ohtani', href: '/mlb/lab/batting-lab/660271' },
]

export default function V3Experience({
  variant,
  year,
  reportHref,
  reportLabel,
  shapeSpotlight,
  doors,
  topStrip,
  gamesSection,
  liveProofMain,
  railSlot,
  extraBottomMain,
}: {
  variant: 'home' | 'mlb'
  year: number
  reportHref: string
  reportLabel: string
  shapeSpotlight: HubShapeSpotlight | null
  doors: SeasonDoor[]
  topStrip?: ReactNode
  gamesSection?: ReactNode
  liveProofMain?: ReactNode
  railSlot?: ReactNode
  extraBottomMain?: ReactNode
}) {
  const shapeSlot = shapeSpotlight ? (
    <PitchShapeSnippet spotlight={shapeSpotlight} />
  ) : (
    <div style={{ background: '#FAF8F3', border: '1px solid #E7E2D8', borderRadius: 6, padding: 20 }}>
      <p style={{ margin: 0, fontSize: 11, fontWeight: 800, letterSpacing: '.14em', textTransform: 'uppercase', color: '#FF5722' }}>Pitch Shape Lab</p>
      <h3 style={{ margin: '6px 0 8px', fontSize: 20, fontWeight: 800, color: '#1A1A1A' }}>Every pitch mapped across 5 levels</h3>
      <p style={{ margin: 0, fontSize: 14, color: '#4A4339', lineHeight: 1.5 }}>
        Inspect MLB, AAA, Florida State League, Arizona Fall League, and Spring Training movement clouds on one unified arm-side scale.
      </p>
    </div>
  )

  const signedOutMasthead = (
    <section className="v3-mast" aria-label="x9Lab Swiss editorial masthead">
      <div className="v3-mast-left">
        <div className="v3-eyebrow-row">
          <span className="v3-pill-live">{variant === 'mlb' ? 'MLB STUDIO' : 'X9 LAB · BASEBALL ANALYTICS'}</span>
          <span className="v3-eyebrow-meta">5 LEVELS · STATCAST + MLB API · HONEST SAMPLES</span>
        </div>

        <h1 className="v3-mega-h1">
          Read baseball<br />
          <span className="v3-accent-word">before</span> the box score.
        </h1>

        <p className="v3-mast-copy">
          Every pitch mapped from Majors to Spring Training. Automated post-game watch rules on velocity and pitch-shape drift. Pre-game scout sheets, sequencing maps, and situational hitting built for people who read deeper.
        </p>

        <div className="v3-search-shell">
          <PlayerSearch header sport="MLB" labLinks placeholder="Search any MLB or MiLB pitcher or hitter…" />
        </div>

        <div className="v3-quick-row">
          <span style={{ fontSize: 11.5, fontWeight: 800, letterSpacing: '.1em', textTransform: 'uppercase', color: '#78716C' }}>Jump in:</span>
          {QUICK_PLAYERS.map(p => (
            <Link key={p.href} href={p.href} className="v3-quick-pill">{p.name} →</Link>
          ))}
        </div>

        <HomeV2HeroActions
          reportHref={reportHref}
          reportLabel={reportLabel}
          source={variant === 'mlb' ? 'mlb_v3_hero' : 'home_v3_hero'}
        />
      </div>

      {/* Right Masthead: Kinetic SVG Seam Telemetry Frame + Live Pitch Shape Card */}
      <div className="v3-mast-right">
        <div className="v3-telemetry-bar">
          <span style={{ fontWeight: 800, color: '#FF5722', letterSpacing: '.14em', fontSize: 10.5 }}>LIVE LAB PROOF</span>
          <span style={{ fontWeight: 700, color: '#78716C', fontSize: 11.5, fontVariantNumeric: 'tabular-nums' }}>0.1&quot; MOVEMENT CELLS · {year}</span>
        </div>
        {shapeSlot}
      </div>
    </section>
  )

  return (
    <div className="v3-canvas">
      <style>{`
        .v3-canvas {
          background-color: #FAF8F3;
          background-image: radial-gradient(#DDD5C6 1px, transparent 1px);
          background-size: 28px 28px;
          min-height: 100vh;
        }
        .v3-wrap {
          max-width: 1800px;
          margin: 0 auto;
          padding: 26px 16px 88px;
          box-sizing: border-box;
        }
        .v3-mast {
          display: grid;
          grid-template-columns: minmax(0, 1.15fr) minmax(350px, 0.85fr);
          gap: 28px 36px;
          align-items: center;
          background: #FFFFFF;
          border: 1.5px solid #1A1A1A;
          border-radius: 6px;
          padding: 32px 34px;
          margin-bottom: 28px;
          box-shadow: 8px 8px 0 #E7E2D8;
        }
        .v3-mast-left {
          display: flex;
          flex-direction: column;
          gap: 16px;
          min-width: 0;
        }
        .v3-mast-right {
          display: grid;
          gap: 8px;
          min-width: 0;
        }
        .v3-telemetry-bar {
          display: flex;
          justify-content: space-between;
          align-items: center;
          padding: 6px 12px;
          background: #FAF8F3;
          border: 1px solid #E7E2D8;
          border-radius: 6px;
        }
        .v3-eyebrow-row {
          display: flex;
          align-items: center;
          gap: 10px;
          flex-wrap: wrap;
        }
        .v3-pill-live {
          display: inline-block;
          background: #FF5722;
          color: #FFFFFF;
          font-size: 10.5px;
          font-weight: 800;
          letter-spacing: .14em;
          padding: 4px 10px;
          border-radius: 4px;
        }
        .v3-eyebrow-meta {
          font-size: 11px;
          font-weight: 800;
          letter-spacing: .1em;
          color: #78716C;
        }
        .v3-mega-h1 {
          margin: 0;
          font-size: clamp(40px, 5.4vw, 72px);
          font-weight: 800;
          letter-spacing: -0.038em;
          line-height: 0.96;
          color: #1A1A1A;
        }
        .v3-accent-word {
          color: #FF5722;
          text-decoration: underline;
          text-decoration-thickness: 4px;
          text-underline-offset: 6px;
        }
        .v3-mast-copy {
          margin: 0;
          max-width: 600px;
          font-size: 16px;
          line-height: 1.5;
          color: #4A4339;
        }
        .v3-search-shell { max-width: 560px; }
        .v3-search-shell > div { max-width: none !important; margin: 0 !important; }
        .v3-search-shell input {
          height: 50px !important;
          border: 2px solid #1A1A1A !important;
          border-radius: 6px !important;
          font-size: 15.5px !important;
          padding-left: 40px !important;
          background: #FAF8F3 !important;
        }
        .v3-quick-row {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          gap: 7px 10px;
        }
        .v3-quick-pill {
          font-size: 12.5px;
          font-weight: 800;
          color: #1A1A1A;
          background: #FAF8F3;
          border: 1px solid #E7E2D8;
          padding: 4px 10px;
          border-radius: 4px;
          text-decoration: none;
        }
        .v3-quick-pill:hover { border-color: #FF5722; color: #FF5722; background: #FFF5F1; }

        /* Reuse clean button styles for HomeV2HeroActions */
        .hv2-actions { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; }
        .hv2-btn { display: inline-flex; align-items: center; justify-content: center; padding: 11px 19px; border-radius: 6px; font-size: 14px; font-weight: 800; text-decoration: none; cursor: pointer; white-space: nowrap; }
        .hv2-btn-primary { background: #FF5722; color: #FFFFFF; border: 1.5px solid #FF5722; }
        .hv2-btn-secondary { background: #FFFFFF; color: #1A1A1A; border: 1.5px solid #1A1A1A; }
        .hv2-btn-secondary:hover { border-color: #FF5722; color: #FF5722; }
        .hv2-btn-ghost { background: #FFF5F1; color: #FF5722; border: 1px solid #FFD2C2; }

        /* Oversized Scoreboard Leaders Strip */
        .v3-scoreboard {
          background: #FFFFFF;
          border: 1.5px solid #1A1A1A;
          border-radius: 6px;
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          margin-bottom: 36px;
          overflow: hidden;
        }
        .v3-sb-cell {
          padding: 20px 22px;
          display: flex;
          flex-direction: column;
          gap: 10px;
          min-width: 0;
          border-right: 1px solid #E7E2D8;
        }
        .v3-sb-cell:last-child { border-right: 0; }
        .v3-sb-num {
          font-size: clamp(40px, 4vw, 56px);
          font-weight: 800;
          line-height: 0.92;
          letter-spacing: -0.04em;
          color: #1A1A1A;
          text-decoration: none;
          font-variant-numeric: tabular-nums;
        }
        .v3-sb-num:hover { color: #FF5722; }

        /* Asymmetric Swiss Bento Mosaic */
        .v3-mosaic {
          display: grid;
          grid-template-columns: repeat(12, minmax(0, 1fr));
          gap: 18px;
          margin-bottom: 36px;
        }
        .v3-tile {
          background: #FFFFFF;
          border: 1.5px solid #1A1A1A;
          border-radius: 6px;
          padding: 22px 24px;
          color: #1A1A1A;
          text-decoration: none;
          display: flex;
          flex-direction: column;
          gap: 8px;
          position: relative;
          overflow: hidden;
          transition: transform .15s, box-shadow .15s, border-color .15s;
        }
        .v3-tile:hover {
          transform: translate(-2px, -2px);
          box-shadow: 5px 5px 0 #FF5722;
          border-color: #FF5722;
        }
        .v3-tile-span7 { grid-column: span 7; }
        .v3-tile-span5 { grid-column: span 5; }
        .v3-tile-span4 { grid-column: span 4; }
        .v3-tile-span6 { grid-column: span 6; }
        .v3-wm {
          position: absolute;
          right: 16px;
          top: 8px;
          font-size: 56px;
          font-weight: 800;
          line-height: 1;
          color: #F2EDE4;
          letter-spacing: -0.04em;
          pointer-events: none;
          font-variant-numeric: tabular-nums;
        }
        .v3-tile-kicker {
          font-size: 11px;
          font-weight: 800;
          letter-spacing: .14em;
          text-transform: uppercase;
          color: #FF5722;
          position: relative;
        }
        .v3-tile-h {
          margin: 0;
          font-size: 24px;
          font-weight: 800;
          letter-spacing: -0.02em;
          position: relative;
        }
        .v3-tile-p {
          margin: 0;
          font-size: 14px;
          color: #4A4339;
          line-height: 1.48;
          max-width: 520px;
          position: relative;
        }
        .v3-tile-go {
          margin-top: auto;
          padding-top: 8px;
          font-size: 13.5px;
          font-weight: 800;
          color: #FF5722;
          position: relative;
        }

        /* Complete 13-Tool Swiss Index */
        .v3-dir {
          background: #FFFFFF;
          border: 1.5px solid #1A1A1A;
          border-radius: 6px;
          padding: 20px 24px;
          margin-bottom: 36px;
        }
        .v3-dir-grid {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 6px 20px;
          margin-top: 12px;
        }
        .v3-dir-row {
          display: flex;
          align-items: baseline;
          gap: 10px;
          padding: 9px 0;
          border-top: 1px solid #E7E2D8;
          text-decoration: none;
          color: #1A1A1A;
        }
        .v3-dir-row:hover .v3-dir-name { color: #FF5722; }
        .v3-dir-num { font-size: 11px; font-weight: 800; color: #FF5722; font-variant-numeric: tabular-nums; flex-shrink: 0; }
        .v3-dir-name { font-size: 14px; font-weight: 800; }
        .v3-dir-desc { font-size: 12.5px; color: #78716C; }

        /* Editorial Lower Grid */
        .v3-lower {
          display: grid;
          grid-template-columns: minmax(0, 1.55fr) 360px;
          gap: 28px 34px;
          align-items: start;
        }
        .v3-col {
          display: flex;
          flex-direction: column;
          gap: 24px;
          min-width: 0;
        }
        .v3-card {
          background: #FFFFFF;
          border: 1px solid #E7E2D8;
          border-radius: 6px;
          padding: 20px 22px;
          min-width: 0;
        }

        @media (min-width: 1024px) {
          .v3-wrap { padding: 30px 32px 96px; }
        }
        @media (max-width: 1180px) {
          .v3-mast { grid-template-columns: minmax(0, 1fr); padding: 24px; }
          .v3-lower { grid-template-columns: minmax(0, 1fr); }
          .v3-dir-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
        }
        @media (max-width: 900px) {
          .v3-scoreboard { grid-template-columns: repeat(2, minmax(0, 1fr)); }
          .v3-sb-cell { border-bottom: 1px solid #E7E2D8; }
          .v3-tile-span7, .v3-tile-span5, .v3-tile-span4, .v3-tile-span6 { grid-column: span 12; }
        }
        @media (max-width: 640px) {
          .v3-mast { padding: 18px; box-shadow: 4px 4px 0 #E7E2D8; }
          .v3-scoreboard { grid-template-columns: minmax(0, 1fr); }
          .v3-sb-cell { border-right: 0; }
          .v3-dir-grid { grid-template-columns: minmax(0, 1fr); }
        }
      `}</style>

      <div className="v3-wrap">
        {topStrip && <div style={{ marginBottom: 22 }}>{topStrip}</div>}

        {/* 1. Role-aware top desk (Signed Out Swiss Masthead | Free Desk | Pro GM Desk) */}
        <V2UserDesk signedOutHero={signedOutMasthead} includeShowcase />

        {/* 2. Interactive Studio Console (Watch Rule Sandbox + 5-Level Shape Console + Count Blueprint) */}
        <V3InteractiveStage shapeSpotlightSlot={shapeSlot} />

        {/* 3. Oversized Ballpark Scoreboard Leaders Strip */}
        {doors.length > 0 && (
          <section aria-label={`${year} league leaders`} className="v3-scoreboard">
            {doors.map(d => (
              <article key={d.label} className="v3-sb-cell">
                <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: '.14em', color: '#FF5722' }}>{d.label}</span>
                <Link href={d.boardHref} className="v3-sb-num">{d.value}</Link>
                <Link href={d.personHref} style={{ display: 'flex', alignItems: 'center', gap: 10, color: '#1A1A1A', textDecoration: 'none', marginTop: 'auto' }}>
                  <Headshot id={d.personId} name={d.name} size={38} />
                  <span style={{ minWidth: 0 }}>
                    <span style={{ display: 'block', fontWeight: 800, fontSize: 14.5 }}>{d.name}</span>
                    <span style={{ display: 'block', fontSize: 12, color: '#78716C' }}>{d.team} · Open lab →</span>
                  </span>
                </Link>
              </article>
            ))}
          </section>
        )}

        {/* 4. Asymmetric Swiss Bento Mosaic for the 6 Flagship Tools */}
        <section aria-label="Core x9Lab tools" className="v3-mosaic">
          <Link href="/mlb/lab/pitch-shape" className="v3-tile v3-tile-span7" style={{ background: '#FFF5F1', borderColor: '#FF5722' }}>
            <span className="v3-wm" aria-hidden="true" style={{ color: '#FDE4DA' }}>01</span>
            <span className="v3-tile-kicker">Flagship · 5 Pro Levels</span>
            <h2 className="v3-tile-h" style={{ fontSize: 30 }}>Pitch Shape Lab</h2>
            <p className="v3-tile-p">
              Every tracked pitch mapped across <b>MLB, Triple-A, Florida State League, Arizona Fall League, and Spring Training</b>. Compare speed, ride, run, and arm angle on one league whiff map and spot overlooked arms early.
            </p>
            <span className="v3-tile-go">Open 5-level Pitch Shape Lab →</span>
          </Link>

          <Link href="/me/rules" className="v3-tile v3-tile-span5">
            <span className="v3-wm" aria-hidden="true">02</span>
            <span className="v3-tile-kicker">Automated Alerts</span>
            <h2 className="v3-tile-h">Watch Rules</h2>
            <p className="v3-tile-p">
              Get notified right after an outing when fastball velocity dips, a pitch drifts off its shape past his avg line, or a prospect grades 75+ against MLB.
            </p>
            <span className="v3-tile-go">Build a watch rule →</span>
          </Link>

          <Link href="/mlb/scout-reports" className="v3-tile v3-tile-span4">
            <span className="v3-wm" aria-hidden="true">03</span>
            <span className="v3-tile-kicker">Ahead of First Pitch</span>
            <h2 className="v3-tile-h">Scout Reports</h2>
            <p className="v3-tile-p">
              Opener profiles, ABS challenge overturn rates, bullpen availability, leverage arms, and lineup matchups in one structured sheet.
            </p>
            <span className="v3-tile-go">Browse scout reports →</span>
          </Link>

          <Link href="/mlb/lab/sequencing" className="v3-tile v3-tile-span4">
            <span className="v3-wm" aria-hidden="true">04</span>
            <span className="v3-tile-kicker">Pitch Calling &amp; Wristbands</span>
            <h2 className="v3-tile-h">Sequencing Lab</h2>
            <p className="v3-tile-p">
              0-0 mixes, count-by-count transitions, at-bat walkthroughs, Second Look adjustments, and downloadable catcher Game Plan Cards.
            </p>
            <span className="v3-tile-go">Open Sequencing Lab →</span>
          </Link>

          <Link href="/mlb/lab/situational-craft" className="v3-tile v3-tile-span4">
            <span className="v3-wm" aria-hidden="true">05</span>
            <span className="v3-tile-kicker">Runners On · xSit+ v2</span>
            <h2 className="v3-tile-h">Situational Craft</h2>
            <p className="v3-tile-p">
              Isolate the hitter from runner speed, outfield arms, range, and ballpark — with an interactive simulator and tag-up danger zone.
            </p>
            <span className="v3-tile-go">Open Situational Craft →</span>
          </Link>

          <Link href="/mlb/lab/true-outcomes" className="v3-tile v3-tile-span6">
            <span className="v3-wm" aria-hidden="true">06</span>
            <span className="v3-tile-kicker">Hitter Geometry</span>
            <h2 className="v3-tile-h">Three True Outcomes Lab</h2>
            <p className="v3-tile-p">
              Every hitter placed between strikeouts, walks, and home runs on a barycentric hex triangle you can repaint with wOBA, barrel rate, exit velocity, and air pull across MLB and four minor-league levels.
            </p>
            <span className="v3-tile-go">Open TTO Triangle →</span>
          </Link>

          <Link href="/mlb/lab/mlb-test" className="v3-tile v3-tile-span6">
            <span className="v3-wm" aria-hidden="true">07</span>
            <span className="v3-tile-kicker">Minor-League Scouting</span>
            <h2 className="v3-tile-h">The MLB Test &amp; Spray Lab</h2>
            <p className="v3-tile-p">
              Measure how prospects from Single-A to Triple-A performed against opponents who reached the majors — and pair it with Spray Lab to see what Statcast xwOBA misses.
            </p>
            <span className="v3-tile-go">Open The MLB Test →</span>
          </Link>
        </section>

        {/* 5. Games / Postgame Section */}
        {gamesSection && <div style={{ marginBottom: 32 }}>{gamesSection}</div>}

        {/* 6. Lower Editorial & Live Lab Board */}
        {(liveProofMain || railSlot) && (
          <div className="v3-lower" style={{ marginBottom: 36 }}>
            <div className="v3-col">
              {liveProofMain}
              {extraBottomMain}
            </div>
            {railSlot && <aside className="v3-col" aria-label="Sidebar">{railSlot}</aside>}
          </div>
        )}

        {/* 7. Complete 13-Tool Numbered Swiss Directory */}
        <section className="v3-dir" aria-label="Complete x9Lab tool index">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', flexWrap: 'wrap', gap: 10 }}>
            <div>
              <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: '.14em', textTransform: 'uppercase', color: '#FF5722' }}>Complete Index</span>
              <h2 style={{ margin: '2px 0 0', fontSize: 22, fontWeight: 800, color: '#1A1A1A' }}>Every tool on x9Lab</h2>
            </div>
            <Link href="/how-it-works" style={{ fontSize: 13.5, fontWeight: 800, color: '#FF5722', textDecoration: 'none' }}>How the numbers work →</Link>
          </div>
          <div className="v3-dir-grid">
            {DIRECTORY_TOOLS.map(item => (
              <Link key={item.href} href={item.href} className="v3-dir-row">
                <span className="v3-dir-num">{item.num}</span>
                <span style={{ minWidth: 0 }}>
                  <span className="v3-dir-name" style={{ display: 'block' }}>{item.label}</span>
                  <span className="v3-dir-desc" style={{ display: 'block' }}>{item.desc}</span>
                </span>
              </Link>
            ))}
          </div>
        </section>
      </div>
    </div>
  )
}
