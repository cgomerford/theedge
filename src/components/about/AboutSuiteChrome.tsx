// src/components/about/AboutSuiteChrome.tsx
//
// Shared front-office editorial shell and live visual-proof widgets for the
// 4 About & Guide pages: /about, /why-edge, /how-it-works, /mlb/glossary.
// Server-safe (zero client hooks, zero fetches).

import Link from 'next/link'
import { C, SANS, DISPLAY } from '@/components/team/ui'

const NAVY = '#0D3B66'
const COOL_BLUE = '#3F7CC4'

export const ABOUT_NAV = [
  { href: '/about', id: 'about', label: 'About x9Lab' },
  { href: '/why-edge', id: 'why-edge', label: 'Why x9Lab' },
  { href: '/how-it-works', id: 'how-it-works', label: 'How it works' },
  { href: '/mlb/glossary', id: 'glossary', label: 'Glossary' },
] as const

export type AboutPageId = (typeof ABOUT_NAV)[number]['id']

export function AboutHeader({
  active,
  eyebrow,
  title,
  subtitle,
  metrics,
}: {
  active: AboutPageId
  eyebrow: string
  title: string
  subtitle: string
  metrics?: { label: string; stat: string; sub: string }[]
}) {
  return (
    <header
      style={{
        background: C.surface,
        border: `1px solid ${C.line}`,
        borderRadius: 14,
        boxShadow: '0 8px 28px rgba(92, 68, 42, 0.06)',
        overflow: 'hidden',
        marginBottom: 22,
        fontFamily: SANS,
      }}
    >
      <style>{`
        .ab-hdr-top {
          padding: 26px 28px 22px;
          background: linear-gradient(108deg, rgba(250, 248, 243, 0.96) 0%, rgba(255, 255, 255, 0.99) 55%, rgba(255, 242, 236, 0.55) 100%);
        }
        .ab-hdr-metrics {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 10px;
          margin-top: 18px;
          padding-top: 16px;
          border-top: 1px solid ${C.line};
        }
        .ab-nav-rail {
          display: flex;
          flex-wrap: wrap;
          gap: 6px;
          padding: 10px 24px;
          border-top: 1px solid ${C.line};
          background: ${C.surface};
        }
        .ab-nav-link {
          display: inline-flex;
          align-items: center;
          min-height: 36px;
          padding: 0 13px;
          border-radius: 7px;
          font-size: 13px;
          font-weight: 800;
          text-decoration: none;
          color: ${C.body};
          border: 1px solid transparent;
          transition: background-color 140ms ease, color 140ms ease, border-color 140ms ease;
        }
        .ab-nav-link[data-active="true"] {
          background: ${C.orangeTint};
          border-color: ${C.orangeBorder};
          color: ${C.orangeText};
        }
        @media (hover: hover) {
          .ab-nav-link:hover {
            color: ${C.ink};
            background: ${C.cream};
          }
          .ab-nav-link[data-active="true"]:hover {
            background: ${C.orangeTint};
            color: ${C.orangeText};
          }
        }
        @media (max-width: 760px) {
          .ab-hdr-top { padding: 18px 16px; }
          .ab-hdr-metrics { grid-template-columns: repeat(2, minmax(0, 1fr)); }
          .ab-nav-rail { padding: 10px 14px; }
        }
      `}</style>

      <div className="ab-hdr-top">
        <div style={{ fontSize: 11.5, fontWeight: 800, letterSpacing: '0.1em', textTransform: 'uppercase', color: C.orangeText }}>
          {eyebrow}
        </div>
        <h1
          style={{
            margin: '5px 0 0',
            fontFamily: DISPLAY,
            fontSize: 'clamp(28px, 3.6vw, 44px)',
            fontWeight: 900,
            letterSpacing: '-0.028em',
            lineHeight: 1.06,
            color: C.ink,
            maxWidth: 820,
          }}
        >
          {title}
        </h1>
        <p style={{ margin: '10px 0 0', fontSize: 16, lineHeight: 1.55, color: C.body, maxWidth: 780 }}>
          {subtitle}
        </p>

        {metrics && metrics.length > 0 && (
          <div className="ab-hdr-metrics" style={{ fontVariantNumeric: 'tabular-nums' }}>
            {metrics.map(m => (
              <div key={m.label} style={{ background: C.surface, border: `1px solid ${C.line}`, borderRadius: 8, padding: '10px 12px' }}>
                <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase', color: C.mute }}>{m.label}</div>
                <div style={{ fontFamily: DISPLAY, fontSize: 22, fontWeight: 900, color: C.ink, marginTop: 2 }}>{m.stat}</div>
                <div style={{ fontSize: 11.5, color: C.mute }}>{m.sub}</div>
              </div>
            ))}
          </div>
        )}
      </div>

      <nav className="ab-nav-rail" aria-label="About and methodology pages">
        {ABOUT_NAV.map(item => (
          <Link key={item.id} href={item.href} data-active={active === item.id} className="ab-nav-link">
            {item.label}
          </Link>
        ))}
      </nav>
    </header>
  )
}

/** Visual proof widget: how x9Lab anchors every raw stat with MLB percentiles + sample-size guardrails. */
export function PercentileProofWidget() {
  const sampleRows = [
    { label: 'Expected wOBA (xwOBA)', display: '.389', pct: 96, sample: '418 BBE', tone: C.orange, flagged: false },
    { label: 'Barrel Rate', display: '15.8%', pct: 93, sample: '418 BBE', tone: C.orange, flagged: false },
    { label: 'Chase Rate (O-Swing%)', display: '24.1%', pct: 74, sample: '1,104 pitches', tone: NAVY, flagged: false },
    { label: 'Vs Splitter (Small Sample)', display: '.412*', pct: 18, sample: '11 pitches · Low n', tone: COOL_BLUE, flagged: true },
  ]

  return (
    <div
      style={{
        background: C.surface,
        border: `1px solid ${C.line}`,
        borderRadius: 12,
        padding: '18px 20px',
        boxShadow: '0 6px 22px rgba(92, 68, 42, 0.04)',
        fontFamily: SANS,
        fontVariantNumeric: 'tabular-nums',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 10, marginBottom: 12, flexWrap: 'wrap' }}>
        <div>
          <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: C.orangeText }}>
            Live Design Standard · Anchored Metrics
          </div>
          <div style={{ fontSize: 16, fontWeight: 800, color: C.ink, marginTop: 2 }}>
            Every number carries its MLB percentile &amp; sample count
          </div>
        </div>
        <span style={{ fontSize: 11.5, fontWeight: 700, color: C.mute }}>Example hitter card</span>
      </div>

      <div style={{ display: 'grid', gap: 10 }}>
        {sampleRows.map(r => (
          <div
            key={r.label}
            style={{
              background: r.flagged ? '#FAF8F3' : C.cream,
              border: `1px dashed ${r.flagged ? C.lineStrong : 'transparent'}`,
              borderColor: r.flagged ? C.lineStrong : C.line,
              borderStyle: r.flagged ? 'dashed' : 'solid',
              borderRadius: 8,
              padding: '9px 12px',
              opacity: r.flagged ? 0.8 : 1,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8, marginBottom: 5 }}>
              <span style={{ fontSize: 12.5, fontWeight: 800, color: C.ink }}>
                {r.label}{' '}
                <span style={{ fontSize: 11, fontWeight: 600, color: r.flagged ? C.badText : C.mute }}>({r.sample})</span>
              </span>
              <span style={{ fontSize: 13.5, fontWeight: 900, color: r.flagged ? C.mute : r.pct >= 90 ? C.orangeText : C.ink }}>
                {r.display}
              </span>
            </div>
            <div style={{ position: 'relative', height: 8, borderRadius: 999, background: C.sand }}>
              <div style={{ width: `${r.pct}%`, height: '100%', borderRadius: 999, background: r.flagged ? C.stone : r.tone }} />
              <span
                style={{
                  position: 'absolute',
                  left: `${r.pct}%`,
                  top: '50%',
                  transform: 'translate(-50%, -50%)',
                  width: 22,
                  height: 22,
                  borderRadius: '50%',
                  background: r.flagged ? C.stone : r.tone,
                  color: '#FFFFFF',
                  fontSize: 9.5,
                  fontWeight: 900,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  border: '2px solid #FFFFFF',
                }}
              >
                {r.flagged ? '!' : r.pct}
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

/** Visual proof widget: 4-stage x9Lab data architecture pipeline diagram. */
export function DataPipelineDiagram() {
  const stages = [
    {
      num: '01',
      title: 'Public & Partner Feeds',
      accent: NAVY,
      items: ['MLB Stats API (live schedules, 40-man, MiLB)', 'Baseball Savant (Statcast pitch tracking)', 'MLB Data Warehouse (research partnership)', 'FanGraphs RosterResource (verified payrolls)'],
    },
    {
      num: '02',
      title: 'Nightly Precompute & SQL',
      accent: C.orange,
      items: ['Pitch shape 5-level whiff maps', 'OAA, 1B leads & pitch-level steal logs', 'Rolling 30-day & 14-day form deltas', 'GCP Cloud SQL verified contract ledger'],
    },
    {
      num: '03',
      title: 'Sample-Size Guardrails',
      accent: COOL_BLUE,
      items: ['Explicit n behind every rate (PA / BF / BBE)', 'Minimum thresholds enforced from code', 'Missing fields stay empty — zero guesses', 'Descriptive baseball context, no hype'],
    },
    {
      num: '04',
      title: 'Front-Office Desks',
      accent: NAVY,
      items: ['30 MLB Club Desks + 120 MiLB Affiliates', 'Pitching & Batting Labs for every player', 'Sortable Leaderboards & Ask the Stats', 'Watch Rules & 2× Retina X Broadcast Cards'],
    },
  ]

  return (
    <div
      style={{
        background: C.surface,
        border: `1px solid ${C.line}`,
        borderRadius: 12,
        padding: '18px 20px',
        boxShadow: '0 6px 22px rgba(92, 68, 42, 0.04)',
        fontFamily: SANS,
      }}
    >
      <style>{`
        .ab-pipe-grid {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 12px;
        }
        @media (max-width: 980px) {
          .ab-pipe-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
        }
        @media (max-width: 600px) {
          .ab-pipe-grid { grid-template-columns: minmax(0, 1fr); }
        }
      `}</style>
      <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: C.orangeText, marginBottom: 4 }}>
        Architecture · How Raw Pitches Become Clean Desks
      </div>
      <div style={{ fontSize: 17, fontWeight: 800, color: C.ink, marginBottom: 14 }}>
        Four-stage data pipeline — precomputed so every page opens fast
      </div>

      <div className="ab-pipe-grid">
        {stages.map(s => (
          <div key={s.num} style={{ background: C.cream, border: `1px solid ${C.line}`, borderTop: `3px solid ${s.accent}`, borderRadius: 10, padding: '12px 14px' }}>
            <div style={{ fontSize: 10.5, fontWeight: 900, letterSpacing: '0.08em', color: s.accent }}>STAGE {s.num}</div>
            <div style={{ fontSize: 14.5, fontWeight: 800, color: C.ink, marginTop: 2, marginBottom: 8 }}>{s.title}</div>
            <ul style={{ margin: 0, paddingLeft: 15, display: 'grid', gap: 5, fontSize: 12, color: C.body, lineHeight: 1.4 }}>
              {s.items.map(it => (
                <li key={it}>{it}</li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </div>
  )
}

/** Clean bottom free-account conversion card (zero pricing numbers). */
export function AboutFreeCta({
  headline = 'Put front-office baseball tools on your desk',
  body = 'Create a free x9Lab account to follow clubs and players, unlock full Statcast & Advanced leaderboards, run plain-English Ask the Stats queries, and set post-game watch rules.',
}: {
  headline?: string
  body?: string
}) {
  return (
    <section
      style={{
        marginTop: 26,
        background: `linear-gradient(108deg, ${NAVY} 0%, #144A7C 100%)`,
        color: '#FFFFFF',
        borderRadius: 14,
        padding: '24px 26px',
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 16,
        fontFamily: SANS,
      }}
    >
      <div style={{ maxWidth: 640 }}>
        <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.1em', textTransform: 'uppercase', color: '#FFD4C2' }}>
          Free Account · No Credit Card
        </div>
        <h2 style={{ margin: '4px 0 6px', fontFamily: DISPLAY, fontSize: 22, fontWeight: 900, letterSpacing: '-0.02em', color: '#FFFFFF' }}>
          {headline}
        </h2>
        <p style={{ margin: 0, fontSize: 14, lineHeight: 1.5, color: 'rgba(255,255,255,0.86)' }}>
          {body}
        </p>
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
        <Link
          href="/signup"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            minHeight: 42,
            padding: '0 18px',
            borderRadius: 7,
            background: C.orange,
            color: '#FFFFFF',
            fontSize: 14,
            fontWeight: 800,
            textDecoration: 'none',
            whiteSpace: 'nowrap',
          }}
        >
          Create free account →
        </Link>
        <Link
          href="/mlb"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            minHeight: 42,
            padding: '0 16px',
            borderRadius: 7,
            background: 'rgba(255,255,255,0.12)',
            border: '1px solid rgba(255,255,255,0.28)',
            color: '#FFFFFF',
            fontSize: 14,
            fontWeight: 800,
            textDecoration: 'none',
            whiteSpace: 'nowrap',
          }}
        >
          Explore MLB Desk
        </Link>
      </div>
    </section>
  )
}
