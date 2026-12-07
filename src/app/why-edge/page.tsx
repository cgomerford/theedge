// src/app/why-edge/page.tsx
//
// "Why x9Lab": Front-office product positioning, live PercentileProofWidget,
// core analytical beliefs, and complete directory of every live module on x9Lab.
// Zero prices on this page (pricing lives exclusively on /pricing).

import Link from 'next/link'
import SiteHeader from '@/components/SiteHeader'
import { AboutFreeCta, AboutHeader, PercentileProofWidget } from '@/components/about/AboutSuiteChrome'
import { BreadcrumbSchema } from '@/components/StructuredData'
import { pageMeta } from '@/lib/seo'
import { FREE_FOLLOW_LIMITS } from '@/lib/pricing'
import { C, SANS, DISPLAY } from '@/components/team/ui'

export const metadata = pageMeta({
  title: 'Why x9Lab',
  description:
    'Front-office baseball analytics without spreadsheet clutter: anchored MLB percentiles, explicit sample sizes, 30 club desks, 120 MiLB affiliates, and 5-level pitch shape labs.',
  path: '/why-edge',
})

const NAVY = '#0D3B66'

const BELIEFS: { title: string; body: string }[] = [
  {
    title: 'Process-driven stats, readable in seconds',
    body: 'Most baseball sites force a choice between surface box scores and unreadable walls of columns. x9Lab structures pitch-level Statcast data into crisp visual labs with full depth one click away.',
  },
  {
    title: 'Every rate carries its sample size',
    body: 'Small samples mislead. Every figure displays its plate appearances, batters faced, or pitch count. Below our enforced minimums, rates are flagged clearly rather than disguised as signal.',
  },
  {
    title: 'Descriptive baseball, never guesswork',
    body: 'x9Lab reports what players, staffs, and clubs have actually produced. No fabricated salaries, no synthetic estimates, and no hype.',
  },
  {
    title: 'Built on official MLB & Statcast public feeds',
    body: 'Powered by Baseball Savant, the MLB Stats API, and verified FanGraphs RosterResource payrolls, with every sample size shown alongside the number.',
  },
]

const MODULES: { tag: string; name: string; body: string; href: string }[] = [
  {
    tag: 'League',
    name: 'MLB League Command Desk',
    body: 'All 30 clubs side by side: run creation vs prevention quadrant, 6-division standings, SP vs bullpen dumbbells, OAA diverging bars, and verified $244M CBT payroll comparisons.',
    href: '/mlb',
  },
  {
    tag: 'Clubs',
    name: '30 Club Desks & Verified Contracts',
    body: 'Dedicated multi-tab club workspaces: Season calendar & curves, Identity 12-axis radar, Pitching leverage splits, Offense Visual Lab (wOBA vs xwOBA), 1B leads & steal diamonds, 40-man control, and multi-year CBT ledgers.',
    href: '/mlb/teams',
  },
  {
    tag: 'Prospects',
    name: '120 Minor League Affiliates',
    body: 'AAA, AA, High-A, and Low-A club desks featuring season curves, hitter approach quadrants, SP vs bullpen command scatters, parent 40-man tags, and draft/debut control timelines.',
    href: '/mlb/lab/mlb-test',
  },
  {
    tag: 'Pitching',
    name: 'Pitching Lab & 5-Level Pitch Shape',
    body: 'Arsenal movement plots, velocity-spin profiles, strike-zone location heatmaps, sequencing, and whiff maps across MLB, AAA, Florida State League, Arizona Fall League, and Spring Training.',
    href: '/mlb/lab/pitch-shape',
  },
  {
    tag: 'Hitting',
    name: 'Batting Lab & Contact Profiles',
    body: 'Batted-ball quality, xwOBA vs wOBA gaps, swing decisions, platoon splits, interactive spray geometry, and pitch-type matchup breakdowns for every hitter.',
    href: '/mlb/lab/batting-lab',
  },
  {
    tag: 'Leaderboards',
    name: 'Stats, Charts & Pro X Broadcast Cards',
    body: 'Sortable Batting, Pitching, Statcast, and Advanced boards back to 1990 across MLB and MiLB, with percentile heat pills, interactive Chart Mode, multi-year overlays, and 2400×1350 retina X cards.',
    href: '/mlb/stats',
  },
  {
    tag: 'Daily Slate',
    name: 'Pre-Game Scout Reports & Postgame Recaps',
    body: 'Matchup breakdowns, bullpen availability, catcher pop-time & steal tendencies, park effects, and postgame recaps highlighting the plate appearances that moved the game.',
    href: '/mlb/scout-reports',
  },
  {
    tag: 'Query',
    name: 'Ask the Stats',
    body: 'Type natural-language lookups like "2 out home runs in the 5th inning" or "Juan Soto vs Yankees" — x9Lab parses the situation, sets the filters, and returns exact career or seasonal splits.',
    href: '/mlb/ask',
  },
  {
    tag: 'Personal Desk',
    name: 'My x9Lab & Post-Game Watch Rules',
    body: `Follow up to ${FREE_FOLLOW_LIMITS.players} players and ${FREE_FOLLOW_LIMITS.teams} clubs on a free account, pin league charts, and trigger alerts when velocity dips or pitch shape drifts.`,
    href: '/me',
  },
]

export default function WhyPage() {
  return (
    <main style={{ minHeight: '100vh', background: C.cream, color: C.ink, overflowX: 'clip', fontFamily: SANS }}>
      <BreadcrumbSchema items={[{ name: 'Home', path: '/' }, { name: 'Why x9Lab', path: '/why-edge' }]} />
      <SiteHeader variant="page" />

      <div className="wy-shell">
        <style>{`
          .wy-shell {
            max-width: 1200px;
            width: 100%;
            box-sizing: border-box;
            margin: 0 auto;
            padding: 20px 16px 84px;
          }
          .wy-split {
            display: grid;
            grid-template-columns: minmax(0, 1.05fr) minmax(0, 0.95fr);
            gap: 20px;
            align-items: start;
          }
          .wy-panel {
            background: ${C.surface};
            border: 1px solid ${C.line};
            border-radius: 14px;
            padding: 22px 24px;
            box-shadow: 0 6px 22px rgba(92, 68, 42, 0.04);
            min-width: 0;
            box-sizing: border-box;
          }
          .wy-mod-grid {
            display: grid;
            grid-template-columns: repeat(3, minmax(0, 1fr));
            gap: 14px;
          }
          .wy-mod-card {
            display: flex;
            flex-direction: column;
            justify-content: space-between;
            background: ${C.cream};
            border: 1px solid ${C.line};
            border-radius: 11px;
            padding: 16px 17px;
            text-decoration: none;
            color: ${C.ink};
            transition: transform 150ms cubic-bezier(0.23, 1, 0.32, 1), border-color 150ms ease, background-color 150ms ease;
          }
          @media (hover: hover) {
            .wy-mod-card:hover {
              background: ${C.surface};
              border-color: ${C.orangeBorder};
              transform: translateY(-2px);
            }
          }
          @media (min-width: 1024px) {
            .wy-shell { padding: 24px 28px 88px; }
          }
          @media (max-width: 960px) {
            .wy-split { grid-template-columns: minmax(0, 1fr); }
            .wy-mod-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
          }
          @media (max-width: 640px) {
            .wy-mod-grid { grid-template-columns: minmax(0, 1fr); }
            .wy-panel { padding: 18px 16px; }
          }
        `}</style>

        <AboutHeader
          active="why-edge"
          eyebrow="Why x9Lab · Product Philosophy"
          title="Between dense stat dumps and surface box scores."
          subtitle="Baseball already has mountains of tracking data. What it lacked was a fast, front-office workspace that anchors every metric to league baselines, enforces sample-size guardrails, and respects the geometry of the game."
        />

        <div style={{ display: 'grid', gap: 20 }}>
          {/* Core Philosophy + Live Visual Proof Widget */}
          <div className="wy-split">
            <section className="wy-panel">
              <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.09em', textTransform: 'uppercase', color: C.orangeText }}>
                Design Discipline
              </div>
              <h2 style={{ margin: '3px 0 14px', fontFamily: DISPLAY, fontSize: 22, fontWeight: 900, letterSpacing: '-0.02em', color: C.ink }}>
                Why analytical readers switch to x9Lab
              </h2>
              <div style={{ display: 'grid', gap: 12 }}>
                {BELIEFS.map(b => (
                  <div key={b.title} style={{ paddingTop: 12, borderTop: `1px solid ${C.line}` }}>
                    <div style={{ fontSize: 15, fontWeight: 800, color: NAVY }}>{b.title}</div>
                    <p style={{ margin: '4px 0 0', fontSize: 13.5, lineHeight: 1.55, color: C.body }}>{b.body}</p>
                  </div>
                ))}
              </div>
            </section>

            <div style={{ display: 'grid', gap: 16 }}>
              <PercentileProofWidget />
              <div className="wy-panel" style={{ padding: '16px 20px', background: C.cream }}>
                <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: NAVY }}>
                  No Scroll Walls · Mobile Ready
                </div>
                <p style={{ margin: '6px 0 0', fontSize: 13.5, lineHeight: 1.55, color: C.body }}>
                  Every club desk and league view consolidates deep diagnostics into compact tabbed switchers — keeping primary insights above the fold on both desktop monitors and 360px mobile screens.
                </p>
              </div>
            </div>
          </div>

          {/* Full Live Platform Modules Grid */}
          <section className="wy-panel">
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'baseline', gap: 10, marginBottom: 14 }}>
              <div>
                <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.09em', textTransform: 'uppercase', color: C.orangeText }}>
                  Platform Modules
                </div>
                <h2 style={{ margin: '3px 0 0', fontFamily: DISPLAY, fontSize: 23, fontWeight: 900, letterSpacing: '-0.02em', color: C.ink }}>
                  Everything live on x9Lab today
                </h2>
              </div>
              <Link href="/how-it-works" style={{ fontSize: 13, fontWeight: 800, color: C.orangeText, textDecoration: 'none' }}>
                See how the pipeline works →
              </Link>
            </div>

            <div className="wy-mod-grid">
              {MODULES.map(m => (
                <Link key={m.name} href={m.href} className="wy-mod-card">
                  <div>
                    <span style={{ display: 'inline-block', fontSize: 10, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', padding: '2px 7px', borderRadius: 4, background: C.orangeTint, color: C.orangeText, border: `1px solid ${C.orangeBorder}` }}>
                      {m.tag}
                    </span>
                    <div style={{ fontSize: 16, fontWeight: 800, color: C.ink, marginTop: 8 }}>{m.name}</div>
                    <p style={{ margin: '6px 0 12px', fontSize: 13, lineHeight: 1.55, color: C.body }}>{m.body}</p>
                  </div>
                  <span style={{ fontSize: 12.5, fontWeight: 800, color: C.orangeText }}>Open module →</span>
                </Link>
              ))}
            </div>
          </section>
        </div>

        <AboutFreeCta
          headline="Explore every MLB & MiLB desk with a free account"
          body="Unlock full Statcast & Advanced leaderboards, interactive chart mode, Ask the Stats lookups, and club/player follow alerts — no credit card required."
        />
      </div>
    </main>
  )
}
