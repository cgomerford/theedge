import type { ReactNode } from 'react'
import Link from 'next/link'
import PlayerSearch from '@/components/PlayerSearch'
import PitchShapeSnippet from '@/components/mlb-hub/PitchShapeSnippet'
import HomeV2HeroActions from './HomeV2HeroActions'
import { SignedOutFunnelBand, V2AudienceShell } from './V2UserDesk'
import V3InteractiveStage from './V3InteractiveStage'
import { Headshot } from './Logo'
import { signupHref } from '@/lib/site'
import type { SeasonDoor } from './SeasonDoors'
import type { PreviewPlayer } from './LabPreviews'
import type { HubShapeSpotlight } from '@/lib/mlb-hub/types'

export const PITCH_LEVELS = [
  { code: 'MLB', label: 'Majors', href: '/mlb/lab/pitch-shape' },
  { code: 'AAA', label: 'Triple-A', href: '/mlb/lab/pitch-shape?level=aaa' },
  { code: 'FSL', label: 'Florida State', href: '/mlb/lab/pitch-shape?level=fsl' },
  { code: 'AFL', label: 'Arizona Fall', href: '/mlb/lab/pitch-shape?level=afl' },
  { code: 'ST', label: 'Spring', href: '/mlb/lab/pitch-shape?level=spring' },
]

export const MORE_TOOLS: { label: string; note: string; href: string }[] = [
  { label: 'Pitch Shape Lab', note: '5 levels on one movement scale', href: '/mlb/lab/pitch-shape' },
  { label: 'Pitching Lab', note: 'Arsenal, zones & similar arms', href: '/mlb/lab/pitching-lab' },
  { label: 'Batting Lab', note: 'Pitch splits, spray & hot zones', href: '/mlb/lab/batting-lab' },
  { label: 'The MLB Test', note: 'Minor leaguers vs future MLB arms', href: '/mlb/lab/mlb-test' },
  { label: 'Situational Craft', note: 'Runners-on xSit+ v2 simulator', href: '/mlb/lab/situational-craft' },
  { label: 'Scout Reports', note: 'Pre-game matchups & bullpens', href: '/mlb/scout-reports' },
  { label: 'Ask the Stats', note: 'Plain-English Statcast lookups', href: '/mlb/ask' },
]

export const MINDFUL_NOTES = [
  'Sample sizes and date windows appear beside every figure — thin samples stay greyed and tagged, never hidden.',
  'Pitch Shape maps include MLB, AAA, Florida State League, Arizona Fall League, and Spring Training on one scale.',
  'Watch Rules alert you after games when velocity dips, pitch shape drifts past his avg line, or a prospect grades 75+.',
]

export default function HomeV2({
  year,
  reportHref,
  reportLabel,
  doors,
  shapeSpotlight,
  gamesBand,
  finalsBand,
  leadSlot,
  railFeedSlot,
}: {
  year: number
  reportHref: string
  reportLabel: string
  kLeader?: PreviewPlayer | null
  doors: SeasonDoor[]
  shapeSpotlight: HubShapeSpotlight | null
  gamesBand: ReactNode
  finalsBand: ReactNode
  leadSlot: ReactNode
  accountSlot?: ReactNode
  railFeedSlot: ReactNode
}) {
  const shapeSlot = shapeSpotlight ? (
    <PitchShapeSnippet spotlight={shapeSpotlight} />
  ) : (
    <div className="hv2-panel">
      <p className="hv2-kicker">Pitch Shape Lab · 5 Levels</p>
      <h3 style={{ margin: '4px 0 6px', fontSize: 18, fontWeight: 800, color: '#1A1A1A' }}>Every tracked pitch on one movement scale</h3>
      <p style={{ margin: 0, fontSize: 13.5, color: '#4A4339', lineHeight: 1.48 }}>
        Inspect MLB, Triple-A, Florida State League, Arizona Fall League, and Spring Training movement clouds and whiff rates.
      </p>
    </div>
  )

  const leadersCard = doors.length > 0 ? (
    <section className="hv2-panel" aria-label={`${year} leaders`}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 6 }}>
        <span className="hv2-kicker">{year} Leaders</span>
        <Link href="/mlb/stats" style={{ fontSize: 12.5, fontWeight: 800, color: '#FF5722', textDecoration: 'none' }}>Full boards →</Link>
      </div>
      {doors.map(d => (
        <Link key={d.label} href={d.personHref} className="hv2-rail-row">
          <span style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0 }}>
            <Headshot id={d.personId} name={d.name} size={32} />
            <span style={{ minWidth: 0 }}>
              <span style={{ display: 'block', fontSize: 10.5, fontWeight: 800, letterSpacing: '.1em', color: '#78716C' }}>{d.label}</span>
              <b style={{ display: 'block', fontSize: 13.5, lineHeight: 1.2 }}>{d.name}</b>
              <span style={{ display: 'block', fontSize: 11.5, color: '#78716C' }}>{d.team}</span>
            </span>
          </span>
          <span style={{ fontSize: 21, fontWeight: 800, letterSpacing: '-0.02em', fontVariantNumeric: 'tabular-nums', color: '#1A1A1A', flexShrink: 0 }}>
            {d.value}
          </span>
        </Link>
      ))}
    </section>
  ) : null

  const mindfulCard = (
    <section className="hv2-panel" aria-label="Things to be mindful of">
      <span className="hv2-kicker">Things to be mindful of</span>
      <ul style={{ margin: '10px 0 0', paddingLeft: 16, display: 'grid', gap: 8, fontSize: 13, color: '#4A4339', lineHeight: 1.45 }}>
        {MINDFUL_NOTES.map(note => <li key={note}>{note}</li>)}
      </ul>
      <Link href="/how-it-works" style={{ display: 'inline-block', marginTop: 10, fontSize: 12.5, fontWeight: 800, color: '#FF5722', textDecoration: 'none' }}>
        Read methodology &amp; sample gates →
      </Link>
    </section>
  )

  const articlesNewsCard = (
    <div className="hv2-panel hv2-rail-clean">
      {railFeedSlot}
    </div>
  )

  const moreToolsCard = (
    <section className="hv2-panel" aria-label="More labs">
      <span className="hv2-kicker">Labs directory</span>
      <div style={{ marginTop: 6 }}>
        {MORE_TOOLS.map(item => (
          <Link key={item.href} href={item.href} className="hv2-rail-row" style={{ padding: '7px 0' }}>
            <span style={{ minWidth: 0 }}>
              <b style={{ display: 'block', fontSize: 13.5 }}>{item.label}</b>
              <span style={{ display: 'block', fontSize: 11.5, color: '#78716C' }}>{item.note}</span>
            </span>
            <span style={{ color: '#FF5722', fontWeight: 800, fontSize: 13 }}>→</span>
          </Link>
        ))}
      </div>
    </section>
  )

  const signedOutAccountCard = (
    <section className="hv2-panel" aria-label="Create free account">
      <span className="hv2-kicker">Free account</span>
      <h2 style={{ margin: '4px 0 6px', fontSize: 19, fontWeight: 800, color: '#1A1A1A', lineHeight: 1.18 }}>
        Follow your players &amp; set watch rules
      </h2>
      <p style={{ margin: '0 0 12px', fontSize: 13.5, color: '#4A4339', lineHeight: 1.48 }}>
        Track up to 10 players and 3 clubs, get velocity-dip &amp; roster alerts, and ask 10 Statcast questions a day. No card.
      </p>
      <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
        <Link href={signupHref('home_v2_rail')} className="hv2-btn hv2-btn-primary">
          Create free account →
        </Link>
        <Link href="/pricing" style={{ fontSize: 13, fontWeight: 800, color: '#1A1A1A', textDecoration: 'underline', textUnderlineOffset: 3 }}>
          Compare plans
        </Link>
      </div>
    </section>
  )

  /* Signed-out main flow: tight, purposeful, zero double-headings, zero box-in-box */
  const signedOutMain = (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24, minWidth: 0 }}>
      {/* Hero spread directly on cream canvas: copy panel left, live PitchShapeSnippet right (no box-in-box!) */}
      <section className="hv2-hero-grid" aria-label="x9Lab lead">
        <div className="hv2-panel hv2-hero-copy">
          <p className="hv2-kicker">x9Lab · Front-office baseball analytics</p>
          <h1 className="hv2-h1">See the story behind every pitch.</h1>
          <p className="hv2-lead">
            Look up any pitcher or hitter across MLB and four minor-league levels, set post-game watch rules on velocity and pitch-shape shifts, and read pre-game scout reports built on honest samples.
          </p>

          <div className="hv2-search">
            <PlayerSearch header sport="MLB" labLinks placeholder="Search any MLB or MiLB player…" />
          </div>

          <HomeV2HeroActions reportHref={reportHref} reportLabel={reportLabel} source="home_v2_hero" />
        </div>

        <div className="hv2-flat-child">
          {shapeSlot}
        </div>
      </section>

      {/* Interactive preview: Watch Rule Sandbox + 5-Level Pitch Shape Console */}
      <V3InteractiveStage shapeSpotlightSlot={shapeSlot} tone="editorial" />

      {/* Real pitcher lab proof + lead article (uses HomeLead's own heading — zero duplicate heading!) */}
      <div className="hv2-lead-flat">
        {leadSlot}
      </div>

      {/* Recent postgame reports when postgame window is open */}
      {finalsBand && <div className="hv2-panel">{finalsBand}</div>}

      {/* Concise Free vs Pro signup closer */}
      <SignedOutFunnelBand />
    </div>
  )

  const signedOutRail = (
    <>
      {signedOutAccountCard}
      {leadersCard}
      {mindfulCard}
      {articlesNewsCard}
      {moreToolsCard}
    </>
  )

  const freeRailBase = (
    <>
      {leadersCard}
      {articlesNewsCard}
      {moreToolsCard}
    </>
  )

  const proRailBase = (
    <>
      {articlesNewsCard}
      {leadersCard}
    </>
  )

  const compactFinals = finalsBand ? <div className="hv2-panel">{finalsBand}</div> : null

  return (
    <div className="hv2-root">
      <style>{`
        .hv2-root {
          max-width: 1760px;
          margin: 0 auto;
          padding: 20px 16px 72px;
          box-sizing: border-box;
        }
        .hv2-kicker {
          margin: 0;
          font-size: 11px;
          font-weight: 800;
          letter-spacing: .13em;
          text-transform: uppercase;
          color: #8A8275;
        }
        .hv2-panel {
          background: #FFFFFF;
          border: 1px solid #E7E2D8;
          border-radius: 6px;
          padding: 18px 20px;
          min-width: 0;
        }
        .hv2-hero-grid {
          display: grid;
          grid-template-columns: minmax(0, 1.05fr) minmax(300px, 0.95fr);
          gap: 18px;
          align-items: stretch;
        }
        .hv2-hero-copy {
          display: flex;
          flex-direction: column;
          justify-content: center;
          gap: 14px;
          padding: 22px 24px;
        }
        .hv2-h1 {
          margin: 0;
          font-size: clamp(30px, 3.4vw, 44px);
          font-weight: 800;
          letter-spacing: -0.025em;
          line-height: 1.04;
          color: #1A1A1A;
        }
        .hv2-lead {
          margin: 0;
          font-size: 15px;
          line-height: 1.52;
          color: #4A4339;
        }
        .hv2-search > div { max-width: none !important; margin: 0 !important; }
        .hv2-search input {
          height: 44px !important;
          border: 1px solid #D6CFC2 !important;
          border-radius: 6px !important;
          font-size: 14.5px !important;
          padding-left: 38px !important;
          background: #FAF8F3 !important;
        }
        .hv2-actions {
          display: flex;
          flex-wrap: wrap;
          gap: 9px;
          align-items: center;
        }
        .hv2-btn {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          padding: 9px 15px;
          border-radius: 6px;
          font-size: 13.5px;
          font-weight: 800;
          text-decoration: none;
          cursor: pointer;
          white-space: nowrap;
        }
        .hv2-btn-primary { background: #FF5722; color: #FFFFFF; border: 1px solid #FF5722; }
        .hv2-btn-secondary { background: #FFFFFF; color: #1A1A1A; border: 1px solid #D6CFC2; }
        .hv2-btn-secondary:hover { border-color: #1A1A1A; }
        .hv2-btn-ghost { background: #F4F1EA; color: #1A1A1A; border: 1px solid #E7E2D8; }
        .hv2-btn-ghost:hover { border-color: #B8B0A2; }

        /* Match My x9Lab flat style: hide 5px orange top accent bars on embedded PitchShapeSnippet & HomeLead cards inside V2 */
        .hv2-flat-child { min-width: 0; display: flex; flex-direction: column; }
        .hv2-flat-child > section { height: 100%; box-sizing: border-box; }
        .hv2-flat-child > section > div[aria-hidden="true"],
        .hv2-lead-flat article > div[aria-hidden="true"] {
          display: none !important;
        }
        .hv2-lead-flat .hm-story { margin-top: 18px; }

        .hv2-rail-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          padding: 8px 0;
          border-top: 1px solid #E7E2D8;
          text-decoration: none;
          color: #1A1A1A;
        }
        .hv2-rail-row:hover b { color: #FF5722; }
        .hv2-foot {
          margin-top: 36px;
          padding-top: 16px;
          border-top: 1px solid #E7E2D8;
          display: flex;
          flex-wrap: wrap;
          justify-content: space-between;
          gap: 10px 20px;
          font-size: 13px;
          color: #5B5347;
        }
        .hv2-foot a {
          color: #1A1A1A;
          font-weight: 700;
          text-decoration: underline;
          text-underline-offset: 3px;
        }

        @media (min-width: 1024px) {
          .hv2-root { padding: 22px 32px 76px; }
        }
        @media (max-width: 1180px) {
          .hv2-hero-grid { grid-template-columns: minmax(0, 1fr); }
        }
        @media (max-width: 720px) {
          .hv2-panel, .hv2-hero-copy { padding: 16px; }
        }
      `}</style>

      {gamesBand && <div style={{ marginBottom: 20 }}>{gamesBand}</div>}

      <V2AudienceShell
        signedOutMain={signedOutMain}
        signedOutRail={signedOutRail}
        freeMainExtra={compactFinals}
        freeRailBase={freeRailBase}
        proMainExtra={compactFinals}
        proRailBase={proRailBase}
      />

      <div className="hv2-foot">
        <span>Built on Baseball Savant / Statcast pitch data and the MLB Stats API. Sample sizes appear beside every figure.</span>
        <span>
          <Link href="/how-it-works">How the numbers work</Link>
          {' · '}
          <Link href="/mlb/glossary">Glossary</Link>
          {' · '}
          <Link href="/how-it-works#sample-size">Sample-size minimums</Link>
          {' · '}
          <Link href="/mlb/lab/pitch-shape/guide">Pitch Shape Guide</Link>
        </span>
      </div>
    </div>
  )
}
