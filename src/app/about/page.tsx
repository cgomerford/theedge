// src/app/about/page.tsx
//
// About x9Lab: Front-office product positioning, George's Citizens Bank Park
// origin story, MLB Data Warehouse partnership, operating standards, and audience.

import Link from 'next/link'
import SiteHeader from '@/components/SiteHeader'
import { AboutFreeCta, AboutHeader } from '@/components/about/AboutSuiteChrome'
import { PUBLIC_CONTACT_EMAIL } from '@/lib/site'
import { pageMeta } from '@/lib/seo'
import { BreadcrumbSchema } from '@/components/StructuredData'
import { C, SANS, DISPLAY } from '@/components/team/ui'

export const metadata = pageMeta({
  title: 'About x9Lab',
  description:
    'Front-office baseball analytics built by a UK data scientist in partnership with MLB Data Warehouse — turning public Statcast, MLB, and MiLB data into clean, sample-anchored tools.',
  path: '/about',
})

const NAVY = '#0D3B66'

const PRINCIPLES: { num: string; name: string; body: string }[] = [
  {
    num: '01',
    name: 'Show the sample behind every rate',
    body: 'Every figure carries the plate appearances, batters faced, or pitches behind it. Thin samples are flagged clearly rather than presented as settled fact.',
  },
  {
    num: '02',
    name: 'Anchor every number to a baseline',
    body: 'A .320 average or 96 mph heater only means something against the league. Metrics pair with MLB percentiles, league averages, and park-adjusted baselines.',
  },
  {
    num: '03',
    name: 'Preserve baseball geometry & context',
    body: 'A ballpark reshapes fly-ball outcomes, a count changes pitch selection, and a 1B lead shapes a steal. Context sits directly beside the number.',
  },
  {
    num: '04',
    name: 'Describe performance, never fabricate',
    body: 'x9Lab reports what players, pitchers, and clubs have actually done. Pages never invent forecasts, synthetic salaries, or placeholder figures.',
  },
  {
    num: '05',
    name: 'State plainly when data is absent',
    body: 'When a tracking feed or contract row is not yet populated, the interface says so directly instead of filling gaps with estimates.',
  },
]

const AUDIENCES: { role: string; desc: string }[] = [
  {
    role: 'Scouts & Analysts',
    desc: 'Five-level pitch shape maps (MLB, AAA, FSL, AFL, Spring), arsenal movement profiles, and MiLB affiliate readiness boards.',
  },
  {
    role: 'Baseball Writers & Creators',
    desc: 'Instant league quadrants, verified contract & CBT ledgers, plain-English Ask the Stats lookups, and 2× retina broadcast graphics.',
  },
  {
    role: 'Fantasy Managers',
    desc: 'Expected vs actual regression dumbbells (wOBA vs xwOBA), rolling L14/L30 form deltas, bullpen leverage workload, and post-game watch rules.',
  },
  {
    role: 'Dedicated Fans',
    desc: 'Every club desk, 120 minor-league affiliates, pre-game scout reports, and postgame recaps laid out cleanly without spreadsheet clutter.',
  },
]

export default function AboutPage() {
  return (
    <main style={{ minHeight: '100vh', background: C.cream, color: C.ink, overflowX: 'clip', fontFamily: SANS }}>
      <BreadcrumbSchema items={[{ name: 'Home', path: '/' }, { name: 'About', path: '/about' }]} />
      <SiteHeader variant="page" />

      <div className="ab-shell">
        <style>{`
          .ab-shell {
            max-width: 1200px;
            width: 100%;
            box-sizing: border-box;
            margin: 0 auto;
            padding: 20px 16px 84px;
          }
          .ab-panel {
            background: ${C.surface};
            border: 1px solid ${C.line};
            border-radius: 14px;
            padding: 24px 26px;
            box-shadow: 0 6px 22px rgba(92, 68, 42, 0.04);
            min-width: 0;
            box-sizing: border-box;
          }
          .ab-founder {
            display: grid;
            grid-template-columns: 270px minmax(0, 1fr);
            gap: 28px;
            align-items: start;
          }
          .ab-grid-2 {
            display: grid;
            grid-template-columns: repeat(2, minmax(0, 1fr));
            gap: 18px;
          }
          .ab-grid-3 {
            display: grid;
            grid-template-columns: repeat(3, minmax(0, 1fr));
            gap: 14px;
          }
          @media (min-width: 1024px) {
            .ab-shell { padding: 24px 28px 88px; }
          }
          @media (max-width: 820px) {
            .ab-founder { grid-template-columns: minmax(0, 1fr); gap: 18px; }
            .ab-grid-2, .ab-grid-3 { grid-template-columns: minmax(0, 1fr); }
            .ab-panel { padding: 18px 16px; }
          }
        `}</style>

        <AboutHeader
          active="about"
          eyebrow="About x9Lab · Front-Office Baseball Analytics"
          title="Front-office baseball intelligence, built for the people who study the game."
          subtitle="x9Lab turns public MLB, Statcast, and Minor League tracking feeds into fast, sample-anchored analytical desks — designed for scouts, writers, fantasy managers, and fans who want real depth without spreadsheet clutter."
          metrics={[
            { label: 'MLB Club Desks', stat: '30', sub: 'Season, pitching, offense, CBT' },
            { label: 'MiLB Affiliates', stat: '120', sub: 'AAA · AA · High-A · Low-A' },
            { label: 'Tracked Levels', stat: '5', sub: 'MLB, AAA, FSL, AFL, Spring' },
            { label: 'Stat Archive', stat: '1990–2026', sub: 'Qualified & raw leaderboards' },
          ]}
        />

        <div style={{ display: 'grid', gap: 20 }}>
          {/* Founder Origin Story + Citizens Bank Park Photo */}
          <section className="ab-panel">
            <div className="ab-founder">
              <figure style={{ margin: 0 }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/images/about/george-citizens-bank-park.jpg"
                  alt="George at Citizens Bank Park, home of the Phillies"
                  width={800}
                  height={1000}
                  style={{
                    display: 'block',
                    width: '100%',
                    height: 'auto',
                    aspectRatio: '4 / 5',
                    objectFit: 'cover',
                    borderRadius: 12,
                    border: `1px solid ${C.line}`,
                  }}
                />
                <figcaption style={{ marginTop: 8, fontSize: 12, fontWeight: 600, color: C.mute, lineHeight: 1.4 }}>
                  Citizens Bank Park, Philadelphia — where the idea for x9Lab began.
                </figcaption>
              </figure>

              <div>
                <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.09em', textTransform: 'uppercase', color: C.orangeText }}>
                  Founder Note · George
                </div>
                <h2 style={{ margin: '4px 0 12px', fontFamily: DISPLAY, fontSize: 26, fontWeight: 900, letterSpacing: '-0.02em', color: C.ink }}>
                  Built by a data scientist who fell in love with baseball at Citizens Bank Park.
                </h2>
                <p style={{ margin: '0 0 14px', fontSize: 15.5, lineHeight: 1.65, color: C.body }}>
                  I&apos;m George, a baseball fan from the UK who works with data for a living. The idea for x9Lab came together at a Phillies game. The scoreboard at Citizens Bank Park was packed with pitch speeds, spin rates, and matchup splits I had never seen at a stadium before.
                </p>
                <p style={{ margin: '0 0 14px', fontSize: 15.5, lineHeight: 1.65, color: C.body }}>
                  When I went looking for the numbers behind those readouts, I found Baseball Savant and the MLB Stats API. All the raw data was public — but working out what each column meant, which table to open, and whether a sample was large enough to trust took more work than watching the game.
                </p>
                <p style={{ margin: 0, fontSize: 15.5, lineHeight: 1.65, color: C.body }}>
                  Major League clubs employ entire analytics departments to turn those feeds into clean decision tools. x9Lab brings that same engineering discipline — anchored baselines, explicit sample sizes, and baseball-first visuals — to anyone studying the sport.
                </p>
              </div>
            </div>
          </section>

          {/* MLB Data Warehouse Partnership Spotlight */}
          <section
            className="ab-panel"
            style={{
              background: `linear-gradient(108deg, ${C.surface} 0%, ${C.cream} 100%)`,
              borderColor: C.orangeBorder,
            }}
          >
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}>
              <div style={{ maxWidth: 760 }}>
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                  <span style={{ padding: '3px 9px', borderRadius: 5, background: NAVY, color: '#FFFFFF', fontSize: 10.5, fontWeight: 900, letterSpacing: '0.08em', textTransform: 'uppercase' }}>
                    Official Data Partnership
                  </span>
                  <span style={{ fontSize: 11.5, fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase', color: C.orangeText }}>
                    x9Lab × MLB Data Warehouse
                  </span>
                </div>
                <h2 style={{ margin: '2px 0 8px', fontFamily: DISPLAY, fontSize: 23, fontWeight: 900, letterSpacing: '-0.02em', color: C.ink }}>
                  Partnering with MLB Data Warehouse for deeper baseball analysis
                </h2>
                <p style={{ margin: 0, fontSize: 15, lineHeight: 1.6, color: C.body }}>
                  x9Lab partners with <b style={{ color: C.ink }}>MLB Data Warehouse</b> to combine front-office research methodology, deep historical baseball data, and clean interactive tooling. Together we focus on making process-driven metrics — pitch shape, batted-ball quality, situational leverage, and prospect translation — transparent, verifiable, and immediately usable for serious baseball readers.
                </p>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, minWidth: 210 }}>
                <Link
                  href="/how-it-works"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    minHeight: 40,
                    padding: '0 16px',
                    borderRadius: 7,
                    background: NAVY,
                    color: '#FFFFFF',
                    fontSize: 13,
                    fontWeight: 800,
                    textDecoration: 'none',
                  }}
                >
                  Inspect data pipeline →
                </Link>
                <Link
                  href="/why-edge"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    minHeight: 40,
                    padding: '0 16px',
                    borderRadius: 7,
                    background: C.surface,
                    border: `1px solid ${C.lineStrong}`,
                    color: C.ink,
                    fontSize: 13,
                    fontWeight: 800,
                    textDecoration: 'none',
                  }}
                >
                  Explore full platform
                </Link>
              </div>
            </div>
          </section>

          {/* 5 Operating Standards */}
          <section className="ab-panel">
            <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.09em', textTransform: 'uppercase', color: C.orangeText }}>
              Analytical Standards
            </div>
            <h2 style={{ margin: '3px 0 14px', fontFamily: DISPLAY, fontSize: 22, fontWeight: 900, letterSpacing: '-0.02em', color: C.ink }}>
              Five rules every page on x9Lab follows
            </h2>
            <div className="ab-grid-3">
              {PRINCIPLES.map(r => (
                <div key={r.num} style={{ background: C.cream, border: `1px solid ${C.line}`, borderRadius: 10, padding: '14px 16px' }}>
                  <div style={{ fontSize: 11, fontWeight: 900, letterSpacing: '0.08em', color: C.orangeText }}>{r.num}</div>
                  <div style={{ fontSize: 15, fontWeight: 800, color: C.ink, marginTop: 3 }}>{r.name}</div>
                  <p style={{ margin: '6px 0 0', fontSize: 13.5, lineHeight: 1.55, color: C.body }}>{r.body}</p>
                </div>
              ))}
            </div>
          </section>

          {/* Who It Is Built For */}
          <section className="ab-panel">
            <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.09em', textTransform: 'uppercase', color: C.orangeText }}>
              Audience
            </div>
            <h2 style={{ margin: '3px 0 14px', fontFamily: DISPLAY, fontSize: 22, fontWeight: 900, letterSpacing: '-0.02em', color: C.ink }}>
              Who uses x9Lab
            </h2>
            <div className="ab-grid-2">
              {AUDIENCES.map(a => (
                <div key={a.role} style={{ background: C.cream, border: `1px solid ${C.line}`, borderRadius: 10, padding: '14px 16px' }}>
                  <div style={{ fontSize: 15.5, fontWeight: 800, color: NAVY }}>{a.role}</div>
                  <p style={{ margin: '5px 0 0', fontSize: 13.5, lineHeight: 1.55, color: C.body }}>{a.desc}</p>
                </div>
              ))}
            </div>
            <div style={{ marginTop: 18, paddingTop: 16, borderTop: `1px solid ${C.line}`, display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10, fontSize: 13.5, color: C.mute }}>
              <span>x9Lab is independent and not affiliated with Major League Baseball or its clubs.</span>
              <span>
                Questions or corrections?{' '}
                <a href={`mailto:${PUBLIC_CONTACT_EMAIL}`} style={{ color: C.orangeText, fontWeight: 800, textDecoration: 'none' }}>
                  {PUBLIC_CONTACT_EMAIL}
                </a>
              </span>
            </div>
          </section>
        </div>

        <AboutFreeCta />
      </div>
    </main>
  )
}
