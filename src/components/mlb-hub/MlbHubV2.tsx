import Link from 'next/link'
import PlayerSearch from '@/components/PlayerSearch'
import HomeV2HeroActions from '@/components/home/HomeV2HeroActions'
import { SignedOutFunnelBand, V2AudienceShell } from '@/components/home/V2UserDesk'
import V3InteractiveStage from '@/components/home/V3InteractiveStage'
import { MINDFUL_NOTES, MORE_TOOLS } from '@/components/home/HomeV2'
import { signupHref } from '@/lib/site'
import PitchShapeSnippet from './PitchShapeSnippet'
import ScoreStrip from './ScoreStrip'
import ViewerGames from './ViewerGames'
import GamesHeading from './GamesHeading'
import KeyDates from './KeyDates'
import XLabArticles from './XLabArticles'
import ViewerFarm from './ViewerFarm'
import LeagueNews from './LeagueNews'
import LeadersBox from './LeadersBox'
import LeaguePulseLab from './LeaguePulseLab'
import type { HubSnapshot } from '@/lib/mlb-hub/types'
import type { LeaguePulseData } from '@/lib/mlb-hub/league-pulse'

export default function MlbHubV2({
  snap,
  leaguePulse = null,
}: {
  snap: HubSnapshot
  leaguePulse?: LeaguePulseData | null
}) {
  const inSeason = snap.season_phase === 'regular' || snap.season_phase === 'postseason'
  const hasStrip = snap.games.some(g => !g.final)

  const shapeSlot = snap.featured?.shapeSpotlight ? (
    <PitchShapeSnippet spotlight={snap.featured.shapeSpotlight} />
  ) : (
    <div className="mv2-panel">
      <p className="mv2-kicker">Pitch Shape Lab · 5 Levels</p>
      <h3 style={{ margin: '4px 0 6px', fontSize: 18, fontWeight: 800, color: '#1A1A1A' }}>
        Every pitch mapped across MLB, AAA, FSL, AFL &amp; Spring
      </h3>
      <p style={{ margin: 0, fontSize: 13.5, color: '#4A4339', lineHeight: 1.48 }}>
        Dial in velocity, ride, run, and arm angle to see where whiffs happen — and which overlooked arms land in high-whiff zones.
      </p>
    </div>
  )

  const gamesCard = (
    <section className="mv2-panel" aria-label="MLB schedule and scout reports">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12, marginBottom: 12, flexWrap: 'wrap' }}>
        <div>
          <p className="mv2-kicker">{inSeason ? 'Today’s slate' : 'Look back'}</p>
          <GamesHeading lookBack={!inSeason} />
        </div>
        <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap' }}>
          <Link href="/mlb/scout-reports" style={{ fontSize: 13, fontWeight: 800, color: '#FF5722', textDecoration: 'none' }}>Scout reports →</Link>
          <Link href="/mlb/scores" style={{ fontSize: 13, fontWeight: 800, color: '#1A1A1A', textDecoration: 'none' }}>All scores →</Link>
        </div>
      </div>
      {snap.games.length > 0 ? (
        <ViewerGames games={snap.games} />
      ) : (
        <p style={{ margin: 0, fontSize: 14, color: '#5B5347' }}>
          No games scheduled today. <Link href="/mlb/scores" style={{ color: '#FF5722', fontWeight: 800 }}>See recent scores →</Link>
        </p>
      )}
    </section>
  )

  const farmCard = (
    <section className="mv2-panel" aria-label="Farm and prospect pipeline">
      <ViewerFarm farm={{ aaa: snap.farm.aaa, aa: snap.farm.aa }} />
      <div style={{ marginTop: 14, paddingTop: 12, borderTop: '1px solid #E7E2D8', display: 'flex', gap: 16, flexWrap: 'wrap' }}>
        <Link href="/mlb/lab/mlb-test" style={{ fontSize: 13, fontWeight: 800, color: '#FF5722', textDecoration: 'none' }}>The MLB Test →</Link>
        <Link href="/mlb/lab/pitch-shape?level=aaa" style={{ fontSize: 13, fontWeight: 700, color: '#1A1A1A', textDecoration: 'none' }}>AAA Pitch Shape →</Link>
        <Link href="/mlb/lab/pitch-shape?level=fsl" style={{ fontSize: 13, fontWeight: 700, color: '#1A1A1A', textDecoration: 'none' }}>FSL Pitch Shape →</Link>
        <Link href="/mlb/lab/pitch-shape?level=afl" style={{ fontSize: 13, fontWeight: 700, color: '#1A1A1A', textDecoration: 'none' }}>AFL Pitch Shape →</Link>
      </div>
    </section>
  )

  /* Signed-out MLB flow: concise, flat, zero box-in-box */
  const signedOutMain = (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 22, minWidth: 0 }}>
      <section className="mv2-hero-grid" aria-label="MLB analytics lead">
        <div className="mv2-panel mv2-hero-copy">
          <p className="mv2-kicker">MLB · Front-office baseball analytics</p>
          <h1 className="mv2-h1">Read the game like a front office.</h1>
          <p className="mv2-lead">
            Every pitcher and hitter in plain numbers, with the sample behind every figure. Explore five tracked levels, pre-game scout reports, and post-game watch rules.
          </p>

          <div className="mv2-search">
            <PlayerSearch header sport="MLB" labLinks placeholder="Search any MLB or MiLB player…" />
          </div>

          <HomeV2HeroActions
            reportHref="/mlb/scout-reports"
            reportLabel="Browse scout reports"
            source="mlb_hub_v2_hero"
          />
        </div>

        <div className="mv2-flat-child">{shapeSlot}</div>
      </section>

      <V3InteractiveStage shapeSpotlightSlot={shapeSlot} tone="editorial" />

      {leaguePulse && <LeaguePulseLab data={leaguePulse} />}

      {gamesCard}

      <SignedOutFunnelBand />
    </div>
  )

  const articlesCard = (
    <div className="mv2-panel mv2-rail-compact">
      <XLabArticles articles={snap.articles} count={4} />
    </div>
  )

  const newsCard = (
    <div className="mv2-panel mv2-rail-compact">
      <LeagueNews news={snap.news} count={5} />
    </div>
  )

  const mindfulCard = (
    <section className="mv2-panel" aria-label="Things to be mindful of">
      <span className="mv2-kicker">Things to be mindful of</span>
      <ul style={{ margin: '10px 0 0', paddingLeft: 16, display: 'grid', gap: 8, fontSize: 13, lineHeight: 1.45, color: '#4A4339' }}>
        {MINDFUL_NOTES.map(note => <li key={note}>{note}</li>)}
      </ul>
      <Link href="/why-edge" style={{ display: 'inline-block', marginTop: 10, fontSize: 12.5, fontWeight: 800, color: '#FF5722', textDecoration: 'none' }}>
        How x9Lab works →
      </Link>
    </section>
  )

  const toolsCard = (
    <section className="mv2-panel" aria-label="More MLB tools">
      <span className="mv2-kicker">Labs directory</span>
      <div style={{ marginTop: 6 }}>
        {MORE_TOOLS.map(item => (
          <Link key={item.href} href={item.href} className="mv2-rail-row">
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

  const signedOutRail = (
    <>
      <section className="mv2-panel" aria-label="Create free account">
        <span className="mv2-kicker">Free account</span>
        <h2 style={{ margin: '4px 0 6px', fontSize: 19, fontWeight: 800, color: '#1A1A1A', lineHeight: 1.18 }}>
          Follow your players &amp; clubs
        </h2>
        <p style={{ margin: '0 0 12px', fontSize: 13.5, color: '#4A4339', lineHeight: 1.48 }}>
          Track 10 players and 3 clubs, set velocity-dip watch rules, and get 10 Ask the Stats questions a day. No card.
        </p>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <Link href={signupHref('mlb_hub_v2_rail')} className="hv2-btn hv2-btn-primary">Create free account →</Link>
          <Link href="/pricing" style={{ fontSize: 13, fontWeight: 800, color: '#1A1A1A', textDecoration: 'underline', textUnderlineOffset: 3 }}>Compare plans</Link>
        </div>
      </section>
      {mindfulCard}
      {articlesCard}
      {newsCard}
      <LeadersBox leaders={snap.leaders} />
      <KeyDates items={snap.key_dates} today={snap.snapshot_date} placement="rail" />
      {toolsCard}
    </>
  )

  const freeRailBase = (
    <>
      {articlesCard}
      {newsCard}
      <LeadersBox leaders={snap.leaders} />
    </>
  )

  const proRailBase = (
    <>
      {articlesCard}
      {newsCard}
      <KeyDates items={snap.key_dates} today={snap.snapshot_date} placement="rail" />
    </>
  )

  return (
    <div className="mv2-root">
      <style>{`
        .mv2-root {
          max-width: 1760px;
          margin: 0 auto;
          padding: 18px 16px 72px;
          box-sizing: border-box;
        }
        .mv2-kicker {
          margin: 0;
          font-size: 11px;
          font-weight: 800;
          letter-spacing: .13em;
          text-transform: uppercase;
          color: #8A8275;
        }
        .mv2-panel {
          background: #FFFFFF;
          border: 1px solid #E7E2D8;
          border-radius: 6px;
          padding: 18px 20px;
          min-width: 0;
        }
        .mv2-hero-grid {
          display: grid;
          grid-template-columns: minmax(0, 1.05fr) minmax(300px, 0.95fr);
          gap: 18px;
          align-items: stretch;
        }
        .mv2-hero-copy {
          display: flex;
          flex-direction: column;
          justify-content: center;
          gap: 14px;
          padding: 22px 24px;
        }
        .mv2-h1 {
          margin: 0;
          font-size: clamp(30px, 3.4vw, 44px);
          font-weight: 800;
          letter-spacing: -0.025em;
          line-height: 1.04;
          color: #1A1A1A;
        }
        .mv2-lead { margin: 0; font-size: 15px; line-height: 1.5; color: #4A4339; }
        .mv2-search > div { max-width: none !important; margin: 0 !important; }
        .mv2-search input {
          height: 44px !important;
          border: 1px solid #D6CFC2 !important;
          border-radius: 6px !important;
          font-size: 14.5px !important;
          padding-left: 38px !important;
          background: #FAF8F3 !important;
        }
        .hv2-actions { display: flex; flex-wrap: wrap; gap: 9px; align-items: center; }
        .hv2-btn { display: inline-flex; align-items: center; justify-content: center; padding: 9px 15px; border-radius: 6px; font-size: 13.5px; font-weight: 800; text-decoration: none; cursor: pointer; white-space: nowrap; }
        .hv2-btn-primary { background: #FF5722; color: #FFFFFF; border: 1px solid #FF5722; }
        .hv2-btn-secondary { background: #FFFFFF; color: #1A1A1A; border: 1px solid #D6CFC2; }
        .hv2-btn-secondary:hover { border-color: #1A1A1A; }
        .hv2-btn-ghost { background: #F4F1EA; color: #1A1A1A; border: 1px solid #E7E2D8; }
        .hv2-btn-ghost:hover { border-color: #B8B0A2; }
        .mv2-flat-child { min-width: 0; display: flex; flex-direction: column; }
        .mv2-flat-child > section { height: 100%; box-sizing: border-box; }
        .mv2-flat-child > section > div[aria-hidden="true"] { display: none !important; }
        .mv2-rail-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          padding: 7px 0;
          border-top: 1px solid #E7E2D8;
          text-decoration: none;
          color: #1A1A1A;
        }
        .mv2-rail-row:hover b { color: #FF5722; }
        .mv2-rail-compact h2 { font-size: 18px !important; }
        .mv2-rail-compact p { color: #8A8275 !important; }
        .mv2-foot {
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
        .mv2-foot a {
          color: #1A1A1A;
          font-weight: 700;
          text-decoration: underline;
          text-underline-offset: 3px;
        }

        @media (min-width: 1024px) {
          .mv2-root { padding: 20px 32px 76px; }
        }
        @media (max-width: 1180px) {
          .mv2-hero-grid { grid-template-columns: minmax(0, 1fr); }
        }
        @media (max-width: 720px) {
          .mv2-panel, .mv2-hero-copy { padding: 16px; }
        }
      `}</style>

      {hasStrip && <div style={{ marginBottom: 18 }}><ScoreStrip games={snap.games} /></div>}

      <V2AudienceShell
        signedOutMain={signedOutMain}
        signedOutRail={signedOutRail}
        freeMainExtra={
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            {leaguePulse && <LeaguePulseLab data={leaguePulse} />}
            {gamesCard}
          </div>
        }
        freeRailBase={freeRailBase}
        proMainExtra={
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            {leaguePulse && <LeaguePulseLab data={leaguePulse} />}
            {gamesCard}
            {farmCard}
          </div>
        }
        proRailBase={proRailBase}
      />

      <div className="mv2-foot">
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
