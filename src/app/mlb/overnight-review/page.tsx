// src/app/mlb/overnight-review/page.tsx
//
// Morning Review Command Center on localhost showing every overnight build,
// color-coded status (Emerald = Built & Verified, Amber = Calibration Gate, Blue = Research),
// direct test links for Harper / Schwarber / Judge / Turner, and full subagent research synthesis.

import Link from 'next/link'
import SiteHeader from '@/components/SiteHeader'
import { C, SANS } from '@/components/team/ui'
import { SEND_HOLD_ASSUMPTIONS } from '@/lib/field-running/send-or-hold'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Overnight Review Hub · x9Lab Localhost' }

const DEMO_PLAYERS = [
  { id: 547180, name: 'Bryce Harper', team: 'PHI' },
  { id: 656941, name: 'Kyle Schwarber', team: 'PHI' },
  { id: 592450, name: 'Aaron Judge', team: 'NYY' },
  { id: 607208, name: 'Trea Turner', team: 'PHI' },
]

const BUILT_CARDS = [
  {
    tone: 'new' as const,
    tag: 'BUILT OVERNIGHT · NEW',
    title: 'The Race (V11): Runner & Ball on One Clock',
    desc: 'Interactive single-play clip clock pre-loaded with Trea Turner Aug 6, 2026 (fielded 1.83, thrown 2.47, foot down 4.14, ball there 4.23 -> verified +0.09s ahead with "read by eye, about 0.03 seconds either way"), animated diamond, dual synchronized bars, and Season-Average Steal mode.',
    links: [{ label: 'Open The Race →', href: '/mlb/lab/the-race' }],
  },
  {
    tone: 'calibration' as const,
    tag: 'CALIBRATION REQUIRED · DO NOT SHIP',
    title: 'Send or Hold (V10): Outfield Map + 11 Assumptions + 10-Clip Gate',
    desc: 'Runner on 2B on a single. Colors the outfield by who wins with a 0.00s tie-line, seconds of margin (never %), "a model" label on the picture, credit "Send-or-hold idea: Windmill by Jacob Gearity", live sliders for all 11 timing assumptions, and a 10-clip gate checker (needs >= 8/10 within 0.30s).',
    links: [{ label: 'Open Send or Hold Workbench →', href: '/mlb/lab/send-or-hold' }],
  },
  {
    tone: 'new' as const,
    tag: 'BUILT OVERNIGHT · BATTING PARITY',
    title: 'Batting Lab Sequencing Studio + Apple-Style PDF Scouting Dossiers',
    desc: 'Full parity with Pitching Lab: all 12 counts vs MLB baselines, 8 base-runner states + RISP, outs (0/1/2), score margin leverage, bat-speed & attack-angle mechanics bridge, Game-by-Game Log, 2-Pitch Sequence Finder, and 1-click Season PDF, Executive Summary PDF & Single-Game PDF exports.',
    links: DEMO_PLAYERS.map(p => ({ label: `${p.name} Sequencing & PDF →`, href: `/mlb/lab/batting-lab/${p.id}/sequencing` })),
  },
  {
    tone: 'new' as const,
    tag: 'BUILT OVERNIGHT · CLOUD SQL MIGRATION',
    title: 'Defense Hit Into, Gap Hitting, Infield Setup & 30-Park 3D Ballparks',
    desc: 'Migrated Spray tab off legacy Supabase onto Cloud SQL mlb_batted_ball_field. Adds data-backed Infield & Outfield Alignment Recommendation, interactive InfieldMap, 5-lane gap breakdown (LCF/RCF XBH), Who Fielded It, and live Three.js 30-Park HR Simulator.',
    links: DEMO_PLAYERS.map(p => ({ label: `${p.name} Defense & 30 Parks →`, href: `/mlb/lab/batting-lab/${p.id}/spray` })),
  },
  {
    tone: 'new' as const,
    tag: 'BUILT OVERNIGHT · NEW',
    title: 'Umpires, Walks He Should Have Got & ABS Zone Audit',
    desc: 'Graded every taken pitch against the rulebook strike zone: 3-ball called strikes outside the zone ("walks he should have got" + whether the PA ended in an out), robbed 2-strike ring-ups, gifted balls inside, net umpire favor, normalized zone scatter, and Cloud SQL ABS challenges.',
    links: DEMO_PLAYERS.map(p => ({ label: `${p.name} Umpire Audit →`, href: `/mlb/lab/batting-lab/${p.id}/location` })),
  },
  {
    tone: 'new' as const,
    tag: 'BUILT OVERNIGHT · NEW',
    title: 'Cross-Level Progression (MiLB -> MLB) + wRC+ & WAR',
    desc: 'Visual development ladder from Rookie / Single-A / High-A / Double-A / Triple-A to MLB tracking OPS, ISO, K%, BB%, and PA alongside current-season wRC+, WAR, and wRAA.',
    links: DEMO_PLAYERS.map(p => ({ label: `${p.name} Career Progression →`, href: `/mlb/lab/batting-lab/${p.id}/career` })),
  },
]

const TWELVE_VISUALS = [
  ['1. Timing Fan', 'Contact depth slider -> spray direction turn', 'Batting Lab -> Spray', 'Strong (D2 contact table)'],
  ['2. Impact Print', 'Estimated contact mark on baseball vs comp', 'Batting Lab -> Contact', 'Fair (estimate; label seams decorative)'],
  ['3. Harp', 'Zone-to-landing strings by inside/mid/out third', 'Batting Lab -> Spray', 'Strong (Credit Savant & Bill Petti)'],
  ['4. Swing Blades', '9-zone bat tilt hinge + hitter comparison', 'Batting Lab -> Swing', 'Strong (Credit Baseball Prospectus)'],
  ['5. Glass Panes', 'Pitcher contact depth panes vs hitter damage band', 'Batting & Pitching -> H2H', 'Pitcher strong (Credit Ben Clemens)'],
  ['6. Zipper', 'Estimated bat path vs measured pitch plane teeth', 'Swing detail popover', 'Modeled (Credit MLB.com; label estimated)'],
  ['7. Cone of Doubt', 'Release tunnel to 23.8 ft decision point split', 'Pitching Lab -> Shape', 'Strong (Credit BP & FanGraphs Lab)'],
  ['8. Catch Cones', 'Outfielder 50% catch cone (height = air time)', 'Team Defense + Field/Running Lab', 'Strong (Credit Savant & Joe Germino)'],
  ['9. Leak Map', '30-team hits taken away or let through grid', 'Team Defense (hero) + Field Lab', 'Fair (Credit Savant)'],
  ['10. Send or Hold', 'Outfield tie-line & seconds of margin (2B single)', 'Localhost Workbench -> /mlb/lab/send-or-hold', 'UNVERIFIED (needs >=8/10 clips <=0.30s)'],
  ['11. The Race', 'Runner & ball on one clock + Steal averages', 'BUILT LIVE -> /mlb/lab/the-race', 'Verified +0.09s Turner Aug 6, 2026'],
  ['12. Season Range', '162-game win-chance ridges + comebacks/slips', 'Team -> Season tab', 'Strong (19 comebacks / 14 slips PHI)'],
]

const NEXT_SIX_TOOLS = [
  ['Miss & Intercept Atlas', 'pitch_swing + statcast_pitches', 'Top-down contact_x vs contact_y map + 2-strike bat-speed/length slopegraph (Swing tab)'],
  ['Edge Tax & ABS Radar', 'abs_challenges + statcast_pitches', 'Normalized catcher-view ABS challenge map + 1D edge_in strip + net delta_run_exp (Location/Umpire)'],
  ['Carry & Park Translator', 'mlb_batted_balls + game_conditions', 'Roof open vs closed, temp >=75F vs <=60F, wind out vs in wOBA-xwOBA carry bars (Ballparks tab)'],
  ['Pressure & Order Matrix', 'statcast_pitches + pitch_swing', 'Process-vs-luck dumbbell (xwOBA vs wOBA) across RISP, 12 counts, and 1st/2nd/3rd TTO vs relievers'],
  ['Rhythm & Volatility Tracker', 'batter_tto + pitch_swing', 'Synced 50-PA xwOBA vs wOBA + 50-swing bat speed + rolling_tto_sd volatility band (Trends tab)'],
  ['Alignment & Seam Exploit Map', 'mlb_batted_ball_field + mlb_batted_balls', '5-sector field wedge map shading actual BA - xBA by IF/OF strategic alignment (Spray tab)'],
]

export default function OvernightReviewPage() {
  return (
    <main style={{ minHeight: '100vh', background: '#FFFFFF', fontFamily: SANS, color: C.ink }}>
      <SiteHeader variant="page" />
      <div style={{ width: '100%', boxSizing: 'border-box', padding: '24px 24px 96px', display: 'grid', gap: 22 }}>
        {/* Header */}
        <section style={{ border: `1px solid #10B981`, borderTop: '3px solid #059669', borderRadius: 8, padding: 22, background: 'linear-gradient(98deg, color-mix(in srgb, #10B981 7%, #FFFFFF) 0%, #FFFFFF 52%, color-mix(in srgb, #2B6CB0 6%, #FFFFFF) 100%)' }}>
          <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '.14em', textTransform: 'uppercase', color: '#047857' }}>
            Localhost Only · Nothing Pushed or Shipped · Overnight Build &amp; Research Hub
          </div>
          <h1 style={{ margin: '6px 0 6px', fontSize: 'clamp(28px, 3.4vw, 42px)', fontWeight: 800, letterSpacing: '-.025em', lineHeight: 1.05 }}>
            Morning Review: Batting Lab Parity, The Race &amp; Send or Hold
          </h1>
          <p style={{ margin: 0, fontSize: 14, color: C.body, maxWidth: 860 }}>
            Every overnight feature on localhost is highlighted with a colored frame so you can spot new work immediately: <b style={{ color: '#047857' }}>Emerald = Built &amp; Verified</b>, <b style={{ color: '#B45309' }}>Amber = Calibration Required (Do Not Ship)</b>, and <b style={{ color: '#1E4E8C' }}>Blue = Research &amp; Architecture</b>. All live queries read from GCP Cloud SQL (zero new Supabase stat reads).
          </p>
        </section>

        {/* Built Overnight Cards */}
        <section style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: 16 }}>
          {BUILT_CARDS.map(card => {
            const isCal = card.tone === 'calibration'
            return (
              <article
                key={card.title}
                style={{
                  border: `1px solid ${isCal ? '#F59E0B' : '#10B981'}`,
                  borderTop: `3px solid ${isCal ? '#D97706' : '#059669'}`,
                  borderRadius: 8,
                  padding: 18,
                  background: isCal ? 'color-mix(in srgb, #F59E0B 6%, #FFFFFF)' : 'color-mix(in srgb, #10B981 5%, #FFFFFF)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 10,
                }}
              >
                <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '.14em', textTransform: 'uppercase', color: isCal ? '#B45309' : '#047857' }}>
                  {card.tag}
                </div>
                <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800 }}>{card.title}</h2>
                <p style={{ margin: 0, fontSize: 13, color: C.body, lineHeight: 1.5 }}>{card.desc}</p>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 'auto', paddingTop: 6 }}>
                  {card.links.map(l => (
                    <Link
                      key={l.href}
                      href={l.href}
                      style={{
                        minHeight: 38,
                        padding: '0 12px',
                        borderRadius: 6,
                        border: `1px solid ${isCal ? '#D97706' : '#059669'}`,
                        background: '#FFFFFF',
                        color: isCal ? '#B45309' : '#047857',
                        fontWeight: 800,
                        fontSize: 12.5,
                        textDecoration: 'none',
                        display: 'inline-flex',
                        alignItems: 'center',
                      }}
                    >
                      {l.label}
                    </Link>
                  ))}
                </div>
              </article>
            )
          })}
        </section>

        {/* Send or Hold Assumptions Reference */}
        <section style={{ border: '1px solid #F59E0B', borderTop: '3px solid #D97706', borderRadius: 8, padding: 18, background: '#FFFFFF' }}>
          <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '.14em', textTransform: 'uppercase', color: '#B45309' }}>
            Send or Hold (V10) · Assumptions Ready for 10-Clip Calibration
          </div>
          <h2 style={{ margin: '4px 0 8px', fontSize: 20, fontWeight: 800 }}>Every timing assumption, value, and whether Statcast can check it</h2>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5 }}>
              <thead>
                <tr style={{ borderBottom: `1px solid ${C.lineStrong}`, color: C.mute, fontSize: 11 }}>
                  <th style={{ textAlign: 'left', padding: '7px 6px' }}>Assumption</th>
                  <th style={{ textAlign: 'right', padding: '7px 6px' }}>Baseline Value</th>
                  <th style={{ textAlign: 'left', padding: '7px 6px' }}>Plausible Range</th>
                  <th style={{ textAlign: 'left', padding: '7px 6px' }}>Checkable?</th>
                  <th style={{ textAlign: 'left', padding: '7px 6px' }}>Notes</th>
                </tr>
              </thead>
              <tbody>
                {SEND_HOLD_ASSUMPTIONS.map(a => (
                  <tr key={a.key} style={{ borderTop: `1px solid ${C.line}` }}>
                    <td style={{ padding: '7px 6px', fontWeight: 800 }}>{a.name}</td>
                    <td style={{ padding: '7px 6px', textAlign: 'right', fontWeight: 800, color: C.orangeText }}>{a.value} {a.unit}</td>
                    <td style={{ padding: '7px 6px', color: C.body }}>{a.plausibleRange}</td>
                    <td style={{ padding: '7px 6px', fontWeight: 700, color: a.checkable === 'Clips Only' ? '#B45309' : C.blueText }}>{a.checkable}</td>
                    <td style={{ padding: '7px 6px', color: C.body }}>{a.note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Research Synthesis: 12 PDF Visuals Home Map + 6 New Cloud SQL Tools */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(420px, 1fr))', gap: 16 }}>
          <section style={{ border: '1px solid #2B6CB0', borderTop: '3px solid #1E4E8C', borderRadius: 8, padding: 18, background: '#FFFFFF' }}>
            <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '.14em', textTransform: 'uppercase', color: '#1E4E8C' }}>
              Subagent UX Strategy · All 12 Visuals from Your PDF
            </div>
            <h2 style={{ margin: '4px 0 10px', fontSize: 19, fontWeight: 800 }}>Proposed Home &amp; Status Map</h2>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                <thead>
                  <tr style={{ borderBottom: `1px solid ${C.lineStrong}`, color: C.mute, fontSize: 10.5 }}>
                    <th style={{ textAlign: 'left', padding: '6px 4px' }}>Visual</th>
                    <th style={{ textAlign: 'left', padding: '6px 4px' }}>Proposed Home</th>
                    <th style={{ textAlign: 'left', padding: '6px 4px' }}>Evidence / State</th>
                  </tr>
                </thead>
                <tbody>
                  {TWELVE_VISUALS.map(([v, , home, ev]) => (
                    <tr key={v} style={{ borderTop: `1px solid ${C.line}` }}>
                      <td style={{ padding: '6px 4px', fontWeight: 800 }}>{v}</td>
                      <td style={{ padding: '6px 4px', color: C.body }}>{home}</td>
                      <td style={{ padding: '6px 4px', color: C.mute }}>{ev}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section style={{ border: '1px solid #2B6CB0', borderTop: '3px solid #1E4E8C', borderRadius: 8, padding: 18, background: '#FFFFFF' }}>
            <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '.14em', textTransform: 'uppercase', color: '#1E4E8C' }}>
              Subagent Tool Discovery · Ready on Our 64 Cloud SQL Tables
            </div>
            <h2 style={{ margin: '4px 0 10px', fontSize: 19, fontWeight: 800 }}>6 High-Impact Tools &amp; Recommended 4-Group Batting IA</h2>
            <p style={{ margin: '0 0 10px', fontSize: 12.5, color: C.body }}>
              <b>Recommended Batting Rail Grouping (16-17 tabs, 4 groups):</b> (1) <i>Identity &amp; Output</i> (Overview, Statcast, Outcomes, Career), (2) <i>Swing &amp; Contact</i> (Swing, Contact, Spray/Defense, vs Pitch Type), (3) <i>Plate &amp; Matchups</i> (Approach, Zones &amp; Umpires/ABS, Sequencing &amp; Setup, Platoon/H2H), (4) <i>Context &amp; All-Around</i> (Situations, Ballparks &amp; Weather, Field &amp; Running, Trends &amp; Similar). Move <i>PDF Dossier</i> to header utility button.
            </p>
            <div style={{ display: 'grid', gap: 8 }}>
              {NEXT_SIX_TOOLS.map(([name, tables, desc]) => (
                <div key={name} style={{ padding: '9px 11px', borderRadius: 6, border: `1px solid ${C.line}`, background: C.soft }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: 13 }}>
                    <b>{name}</b>
                    <span style={{ fontSize: 11, color: C.blueText, fontWeight: 700 }}>{tables}</span>
                  </div>
                  <div style={{ fontSize: 12, color: C.body, marginTop: 2 }}>{desc}</div>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </main>
  )
}
