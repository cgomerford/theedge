// src/app/how-it-works/page.tsx
//
// "How it works": 4-stage visual data pipeline diagram, visual reading guide,
// Ask the Stats & Leaderboards rules, and live enforced MIN_SAMPLE table
// imported straight from src/lib/min-sample.ts.

import Link from 'next/link'
import SiteHeader from '@/components/SiteHeader'
import { AboutFreeCta, AboutHeader, DataPipelineDiagram, PercentileProofWidget } from '@/components/about/AboutSuiteChrome'
import { pageMeta } from '@/lib/seo'
import { BreadcrumbSchema } from '@/components/StructuredData'
import { MIN_SAMPLE, type MinSampleKey } from '@/lib/min-sample'
import { C, SANS, DISPLAY } from '@/components/team/ui'

export const metadata = pageMeta({
  title: 'How the numbers work',
  description:
    'Data sources, nightly precompute architecture, how to read x9Lab charts and heatmaps, Ask the Stats lookup rules, and enforced sample-size minimums.',
  path: '/how-it-works',
})

const NAVY = '#0D3B66'

type GuideItem = { name: string; body: string }

const READING: GuideItem[] = [
  {
    name: 'Strike-Zone & 13-Zone Maps',
    body: 'The strike zone is divided into 9 inner squares plus 4 shadow/chase regions. Cells shade on a diverging scale from cool blue (below MLB baseline) through neutral to warm orange/red (elite damage or whiff).',
  },
  {
    name: 'MLB Percentile Bars (0–99)',
    body: 'Percentile dots anchor every rate against qualified MLB peers, with 99th at the far right. Lower-is-better pitching stats (ERA, WHIP, BB%) are inverted so right/orange always signals stronger performance.',
  },
  {
    name: 'Pitch Movement & Mix',
    body: 'Each pitch type carries one consistent color and an explicit text label across the site. Horizontal vs induced vertical break (IVB) plots show true movement geometry alongside usage by count.',
  },
  {
    name: 'Park Index (100 = Neutral)',
    body: 'Computed over the last three seasons as runs per game at a ballpark divided by runs per game those same home clubs see on the road, scaled to 100. 110 indicates 10% more runs than neutral.',
  },
  {
    name: 'Bullpen Workload & Leverage',
    body: 'Reliever pitch counts are tracked game-by-game from official box scores to surface recent availability, alongside late-and-close OPS allowed and 1st–9th inning stress profiles.',
  },
  {
    name: '1B Leads & Steal Geometry',
    body: 'Primary (pre-pitch) and secondary (on-delivery) lead distances are measured in feet off first base via Statcast, paired with pitch-level steal attempt counts across the 12-count matrix (0-0 to 3-2).',
  },
]

const ASK_RULES: GuideItem[] = [
  {
    name: 'Natural-language parsing',
    body: 'Type questions like "2 out home runs in the 5th inning", "ERA with runners in scoring position", or "Juan Soto vs Yankees". x9Lab extracts the player, club, situation, season, and game type automatically.',
  },
  {
    name: 'Unlimited manual dropdowns',
    body: 'Every situation, season, and split is also accessible via structured dropdown filters — unlimited and open to all visitors.',
  },
  {
    name: 'Daily AI lookup allowance',
    body: 'Each new natural-language query uses one lookup (5/day signed out, 10/day with a free account, unlimited on Pro). Tweaking filters on the same query within 15 minutes or zero-result lookups never count.',
  },
]

const STATS_RULES: GuideItem[] = [
  {
    name: 'Multi-level archive (1990–present)',
    body: 'Filter Batting and Pitching boards across MLB, AAA, AA, High-A, Low-A, and Rookie levels, plus Regular Season, Postseason, Spring Training, and All-Star games.',
  },
  {
    name: 'Official MLB qualification',
    body: 'Batters qualify at 3.1 plate appearances per team game and pitchers at 1.0 inning pitched per team game — matching MLB’s official leaderboard rule. Untick "Qualified only" to view every player.',
  },
  {
    name: 'Charts, multi-year overlays & X cards',
    body: 'Free accounts unlock full Statcast/Advanced boards and interactive Chart Mode (bars, line, scatter, multi-year overlays). Pro accounts unlock 2400×1350 retina Broadcast X Cards and PNG downloads.',
  },
]

const SAMPLE_LABELS: Record<MinSampleKey, string> = {
  h2hPA: 'Career head-to-head (plate appearances)',
  batterPercentilePA: 'Batter percentile ranks (plate appearances)',
  hardHitBBE: 'Hard-hit rate (batted balls)',
  pitcherPercentileBF: 'Pitcher percentile ranks (batters faced)',
  arsenalPitchesPerType: 'Pitch in an arsenal (pitches of that type)',
  whiffSwings: 'Whiff rate (swings)',
  zonePitchesSeen: 'Zone maps (pitches seen)',
  zoneCellPitches: 'Single square of a zone map (pitches)',
  whatChangedPA: 'What changed — batters (plate appearances)',
  whatChangedBF: 'What changed — pitchers (batters faced)',
  splitPA: 'Situational splits (plate appearances)',
  teamGames: 'Club summary narrative (games played)',
  sprayBBE: 'Spray charts (batted balls)',
  vsPitchTypeSeen: 'Batter vs pitch type (pitches seen)',
  shapePitchesPerType: 'Pitch shape profile (pitches of that type)',
  secondLookGroup: 'Second Look group (second at-bats)',
  secondLookLine: 'Second Look line on Game Plan Card (pairs)',
  kStructurePAs: 'Pitcher K% by time through order (PA)',
  kStructureKs: 'Strikeout mix by time through order (Ks)',
  gamePlanFirstPitch: 'Game Plan first-pitch swing rate (0-0 pitches)',
  gamePlanOpenerAbs: 'Game Plan opener line (league at-bats)',
  gamePlanTwoStrikeSwings: 'Game Plan two-strike whiff rate (swings)',
  gamePlanDamageBip: 'Game Plan damage zones (balls in play)',
}

export default function HowItWorksPage() {
  const sampleEntries = Object.entries(MIN_SAMPLE) as [MinSampleKey, number][]

  return (
    <main style={{ minHeight: '100vh', background: C.cream, color: C.ink, overflowX: 'clip', fontFamily: SANS }}>
      <BreadcrumbSchema items={[{ name: 'Home', path: '/' }, { name: 'How it works', path: '/how-it-works' }]} />
      <SiteHeader variant="page" />

      <div className="hw-shell">
        <style>{`
          .hw-shell {
            max-width: 1200px;
            width: 100%;
            box-sizing: border-box;
            margin: 0 auto;
            padding: 20px 16px 84px;
          }
          .hw-panel {
            background: ${C.surface};
            border: 1px solid ${C.line};
            border-radius: 14px;
            padding: 22px 24px;
            box-shadow: 0 6px 22px rgba(92, 68, 42, 0.04);
            min-width: 0;
            box-sizing: border-box;
          }
          .hw-grid-2 {
            display: grid;
            grid-template-columns: repeat(2, minmax(0, 1fr));
            gap: 18px;
          }
          .hw-grid-3 {
            display: grid;
            grid-template-columns: repeat(3, minmax(0, 1fr));
            gap: 14px;
          }
          .hw-sample-grid {
            display: grid;
            grid-template-columns: repeat(2, minmax(0, 1fr));
            gap: 8px 24px;
          }
          @media (min-width: 1024px) {
            .hw-shell { padding: 24px 28px 88px; }
          }
          @media (max-width: 900px) {
            .hw-grid-3 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
          }
          @media (max-width: 720px) {
            .hw-grid-2, .hw-grid-3, .hw-sample-grid { grid-template-columns: minmax(0, 1fr); }
            .hw-panel { padding: 18px 16px; }
          }
        `}</style>

        <AboutHeader
          active="how-it-works"
          eyebrow="Methodology · Data Pipeline & Guardrails"
          title="How the numbers work."
          subtitle="Where every dataset originates, how nightly precomputes keep club and player labs fast, how to interpret our visuals, and the exact sample-size minimums enforced in code."
        />

        <div style={{ display: 'grid', gap: 20 }}>
          {/* Stage 1: Visual 4-stage Data Pipeline Diagram */}
          <DataPipelineDiagram />

          {/* Stage 2: How to Read the Visuals */}
          <section className="hw-panel">
            <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.09em', textTransform: 'uppercase', color: C.orangeText }}>
              Visual Reading Guide
            </div>
            <h2 style={{ margin: '3px 0 14px', fontFamily: DISPLAY, fontSize: 22, fontWeight: 900, letterSpacing: '-0.02em', color: C.ink }}>
              How to read x9Lab charts &amp; diagnostics
            </h2>
            <div className="hw-grid-3">
              {READING.map(r => (
                <div key={r.name} style={{ background: C.cream, border: `1px solid ${C.line}`, borderRadius: 10, padding: '14px 16px' }}>
                  <div style={{ fontSize: 15, fontWeight: 800, color: NAVY }}>{r.name}</div>
                  <p style={{ margin: '6px 0 0', fontSize: 13.5, lineHeight: 1.55, color: C.body }}>{r.body}</p>
                </div>
              ))}
            </div>
          </section>

          {/* Stage 3: Ask the Stats + Stats & Leaderboards */}
          <div className="hw-grid-2">
            <section className="hw-panel">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 10 }}>
                <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.09em', textTransform: 'uppercase', color: C.orangeText }}>
                  Query Engine
                </div>
                <Link href="/mlb/ask" style={{ fontSize: 12.5, fontWeight: 800, color: C.orangeText, textDecoration: 'none' }}>
                  Open Ask the Stats →
                </Link>
              </div>
              <h2 style={{ margin: '0 0 12px', fontFamily: DISPLAY, fontSize: 21, fontWeight: 900, color: C.ink }}>
                Ask the Stats
              </h2>
              <div style={{ display: 'grid', gap: 12 }}>
                {ASK_RULES.map(r => (
                  <div key={r.name} style={{ paddingTop: 10, borderTop: `1px solid ${C.line}` }}>
                    <div style={{ fontSize: 14.5, fontWeight: 800, color: C.ink }}>{r.name}</div>
                    <p style={{ margin: '4px 0 0', fontSize: 13.5, lineHeight: 1.55, color: C.body }}>{r.body}</p>
                  </div>
                ))}
              </div>
            </section>

            <section className="hw-panel">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 10 }}>
                <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.09em', textTransform: 'uppercase', color: NAVY }}>
                  Leaderboards
                </div>
                <Link href="/mlb/stats" style={{ fontSize: 12.5, fontWeight: 800, color: C.orangeText, textDecoration: 'none' }}>
                  Open Stats →
                </Link>
              </div>
              <h2 style={{ margin: '0 0 12px', fontFamily: DISPLAY, fontSize: 21, fontWeight: 900, color: C.ink }}>
                Stats, Charts &amp; Exports
              </h2>
              <div style={{ display: 'grid', gap: 12 }}>
                {STATS_RULES.map(r => (
                  <div key={r.name} style={{ paddingTop: 10, borderTop: `1px solid ${C.line}` }}>
                    <div style={{ fontSize: 14.5, fontWeight: 800, color: C.ink }}>{r.name}</div>
                    <p style={{ margin: '4px 0 0', fontSize: 13.5, lineHeight: 1.55, color: C.body }}>{r.body}</p>
                  </div>
                ))}
              </div>
            </section>
          </div>

          {/* Stage 4: Live Sample-Size Proof + Exact Enforced Threshold Table */}
          <section id="sample-size" className="hw-panel" style={{ scrollMarginTop: 96 }}>
            <div style={{ display: 'grid', gap: 18 }}>
              <div className="hw-grid-2" style={{ alignItems: 'center' }}>
                <div>
                  <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.09em', textTransform: 'uppercase', color: C.orangeText }}>
                    Enforced in Production Code
                  </div>
                  <h2 style={{ margin: '3px 0 8px', fontFamily: DISPLAY, fontSize: 24, fontWeight: 900, letterSpacing: '-0.02em', color: C.ink }}>
                    Sample-size minimums
                  </h2>
                  <p style={{ margin: 0, fontSize: 14.5, lineHeight: 1.6, color: C.body }}>
                    A batting rate or whiff rate built on a handful of pitches swings wildly. Every table below reads directly from our shared <code style={{ fontSize: 12.5, background: C.cream, padding: '2px 5px', borderRadius: 4 }}>MIN_SAMPLE</code> config so documentation never disagrees with the live interface. Below these thresholds, x9Lab flags a red asterisk or &ldquo;Small sample&rdquo;.
                  </p>
                </div>
                <PercentileProofWidget />
              </div>

              <div className="hw-sample-grid" style={{ paddingTop: 14, borderTop: `1px solid ${C.line}`, fontVariantNumeric: 'tabular-nums' }}>
                {sampleEntries.map(([key, n]) => (
                  <div
                    key={key}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 12,
                      padding: '8px 10px',
                      borderRadius: 7,
                      background: C.cream,
                      border: `1px solid ${C.line}`,
                      fontSize: 13,
                    }}
                  >
                    <span style={{ color: C.body, fontWeight: 600 }}>{SAMPLE_LABELS[key]}</span>
                    <span style={{ fontWeight: 900, color: NAVY, padding: '2px 8px', borderRadius: 5, background: C.surface, border: `1px solid ${C.line}`, flexShrink: 0 }}>
                      {n}
                    </span>
                  </div>
                ))}
              </div>
              <div style={{ fontSize: 12.5, color: C.mute }}>
                Batters with fewer than 30 plate appearances in a window always display &ldquo;Small sample&rdquo;. Need a plain-English definition of any metric? Visit the{' '}
                <Link href="/mlb/glossary" style={{ color: C.orangeText, fontWeight: 800, textDecoration: 'none' }}>
                  MLB Stats Glossary →
                </Link>
              </div>
            </div>
          </section>
        </div>

        <AboutFreeCta
          headline="Put verified baseball data to work"
          body="Create a free x9Lab account to follow clubs and players, inspect full Statcast & Advanced leaderboards, and save custom post-game watch rules."
        />
      </div>
    </main>
  )
}
