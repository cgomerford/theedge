import Link from 'next/link'
import LabsTry from './LabsTry'
import XMark from '@/components/XMark'
import { LABS_MENU } from '@/lib/nav/labsMenu'

// The labs band on the homepage: a heading, the "Try it now" panel (search + signed-in "Your labs" row, see LabsTry) and one tile per
// live lab. Tiles are drawn from LABS_MENU (status 'live' or 'new'), so a lab added there appears here; the question, line and button
// text live in COPY below, keyed by href. A lab with no COPY entry is skipped rather than shown with made-up text.
// Server component, no data. The index layout (the homepage) is a list of questions. It does not draw a chart:
// the real pictures sit above it. The card layout keeps a plain drawing, labeled as art, not a number.

const ORANGE = '#FF5722', INK = '#1A1A1A', LINE = '#e7e2d8'

type Copy = { question: string; line: string; cta: string; art: React.ReactNode }

const COPY: Record<string, Copy> = {
  '/mlb/lab/pitching-lab': {
    question: 'Where does he get hit, and what does he throw?',
    line: 'Arsenal, location, hot zones and sequencing for any pitcher.',
    cta: 'Open a pitcher',
    art: (
      <svg width="150" height="90" viewBox="0 0 150 90" aria-hidden="true">
        <rect x="45" y="12" width="60" height="66" fill="none" stroke={INK} strokeWidth="2" />
        <rect x="45" y="12" width="20" height="22" fill={ORANGE} opacity=".25" />
        <rect x="65" y="12" width="20" height="22" fill={ORANGE} opacity=".55" />
        <rect x="85" y="34" width="20" height="22" fill={ORANGE} opacity=".9" />
        <rect x="65" y="56" width="20" height="22" fill={ORANGE} opacity=".4" />
      </svg>
    ),
  },
  '/mlb/lab/batting-lab': {
    question: 'What pitches does he crush, and where?',
    line: 'Hot zones, spray direction and results by pitch type for any hitter.',
    cta: 'Open a hitter',
    art: (
      <svg width="150" height="90" viewBox="0 0 150 90" aria-hidden="true">
        <path d="M75 80 L15 20 A85 85 0 0 1 135 20 Z" fill="none" stroke={INK} strokeWidth="2" />
        {[[50, 40], [82, 30], [104, 44], [70, 52]].map(([x, y]) => <circle key={`${x}${y}`} cx={x} cy={y} r="5" fill={ORANGE} />)}
      </svg>
    ),
  },
  '/mlb/lab/pitch-shape': {
    question: 'Which pitches are shaped like his, and what happened to them?',
    line: 'Dial in velocity, ride, run and arm angle on a league movement map.',
    cta: 'Shape a pitch',
    art: (
      <svg width="150" height="90" viewBox="0 0 150 90" aria-hidden="true">
        <line x1="15" y1="45" x2="135" y2="45" stroke={LINE} />
        <line x1="75" y1="8" x2="75" y2="82" stroke={LINE} />
        <circle cx="62" cy="30" r="9" fill={ORANGE} opacity=".7" />
        <circle cx="96" cy="52" r="9" fill={INK} opacity=".7" />
        <circle cx="84" cy="62" r="9" fill="#FDE047" stroke={INK} />
      </svg>
    ),
  },
  '/mlb/lab/stuff': {
    question: 'How would a front office grade this pitch?',
    line: 'Stuff, Command and Overall on a 100 scale, before the results come in.',
    cta: 'Grade a pitcher',
    art: (
      <svg width="150" height="90" viewBox="0 0 150 90" aria-hidden="true">
        {[[20, 50, 30, 0.4], [44, 34, 46, 0.6], [68, 20, 60, 1], [92, 40, 40, 0.5], [116, 56, 24, 0.3]].map(([x, y, h, o]) => <rect key={x} x={x} y={y} width="16" height={h} fill={ORANGE} opacity={o} />)}
      </svg>
    ),
  },
  '/mlb/lab/rotation': {
    question: 'Is this rotation holding up?',
    line: 'Fastball speed, pitch counts, rest and arm slot for every starter on a club.',
    cta: 'Open a rotation',
    art: (
      <svg width="150" height="90" viewBox="0 0 150 90" aria-hidden="true">
        {[[24, 1], [62, 0.6], [100, 0.3]].map(([x, o]) => <circle key={x} cx={x} cy="45" r="10" fill={ORANGE} opacity={o} stroke={INK} strokeWidth="2" />)}
      </svg>
    ),
  },
  '/mlb/lab/sequencing': {
    question: 'What does he throw after a fastball? With two strikes?',
    line: 'Compare how every pitcher sequences, count by count, against the league.',
    cta: 'Compare pitchers',
    art: (
      <svg width="150" height="90" viewBox="0 0 150 90" aria-hidden="true">
        <path d="M20 65 L60 30 L100 55 L135 22" fill="none" stroke={INK} strokeWidth="2" />
        {[[20, 65], [60, 30], [100, 55], [135, 22]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="5" fill={ORANGE} />)}
      </svg>
    ),
  },
}

export default function LabsBand({ layout = 'cards' }: { layout?: 'cards' | 'index' }) {
  const tiles = LABS_MENU.filter(l => l.status !== 'soon' && COPY[l.href])
  const index = layout === 'index'

  return (
    <section aria-labelledby="labs-h" style={{ margin: 0, paddingTop: 8 }}>
      <style>{`
        .hm-labs{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}
        .hm-lab{background:#fff;border:1px solid ${LINE};border-radius:6px;display:flex;flex-direction:column;color:${INK};text-decoration:none;overflow:hidden;transition:border-color .15s,transform .15s}
        .hm-lab:hover{border-color:${INK};transform:translateY(-2px)}
        .hm-lab-go{margin-top:auto;padding-top:8px;font-weight:800;font-size:14px;text-decoration:underline;text-underline-offset:3px}
        .hm-lab-index a{display:block;padding:12px 14px;color:${INK};text-decoration:none}
        .hm-lab-index a + a{border-top:1px solid ${LINE}}
        .hm-lab-index a:hover{background:#FAF8F3}
        .hm-lab-index svg{width:78px;height:auto;display:block}
        @media (max-width:640px){.hm-labs{grid-template-columns:minmax(0,1fr)}}
      `}</style>
      <p style={{ margin: '0 0 6px', fontSize: 11, fontWeight: 800, letterSpacing: '.14em', textTransform: 'uppercase', color: ORANGE }}>The labs</p>
      <h2 id="labs-h" style={{ margin: '0 0 4px', fontSize: index ? 22 : 30, fontWeight: 800, letterSpacing: '-0.01em', display: 'flex', alignItems: 'center', gap: 8 }}>
        <span style={{ color: ORANGE, display: 'inline-flex' }}><XMark /></span>
        Look up any player. See what the front office sees.
      </h2>
      <p style={{ margin: index ? '0 0 12px' : '0 0 16px', fontSize: 15, color: '#5b5347', maxWidth: 1000 }}>
        Pick a pitcher or hitter and open his lab: where he gets hit, what he throws next, how his pitches move. Every number shows the sample behind it.
      </p>

      <LabsTry />

      {index ? (
        <div className="hm-lab-index" style={{ background: '#fff', border: `1px solid ${LINE}`, borderRadius: 6, overflow: 'hidden' }}>
          <div aria-hidden="true" style={{ height: 5, background: ORANGE }} />
          {tiles.map(l => {
            const c = COPY[l.href]
            if (!c) return null
            return (
              <Link key={l.href} href={l.href}>
                <span style={{ minWidth: 0 }}>
                  {l.status === 'new' && <span style={{ display: 'inline-block', background: '#FDE047', fontSize: 10, fontWeight: 800, letterSpacing: '.12em', padding: '2px 7px', borderRadius: 6, marginBottom: 4 }}>NEW</span>}
                  <span style={{ display: 'block', fontSize: 16, fontWeight: 800 }}>{l.label}</span>
                  <span style={{ display: 'block', marginTop: 2, fontSize: 13, fontWeight: 700, lineHeight: 1.3 }}>{c.question}</span>
                  <span style={{ display: 'block', marginTop: 2, fontSize: 12, color: '#5b5347', lineHeight: 1.35 }}>{c.line}</span>
                  <span style={{ display: 'block', marginTop: 4, fontWeight: 800, fontSize: 13 }}>{c.cta} <span style={{ color: ORANGE }}>→</span></span>
                </span>
              </Link>
            )
          })}
        </div>
      ) : (
      <div className="hm-labs">
        {tiles.map(l => {
          const c = COPY[l.href]
          if (!c) return null
          return (
            <Link key={l.href} href={l.href} className="hm-lab">
              <div aria-hidden="true" style={{ height: 5, background: ORANGE }} />
              <div aria-hidden="true" style={{ height: 120, background: '#FAF8F3', borderBottom: `1px solid ${LINE}`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{c.art}</div>
              <div style={{ padding: '14px 16px 16px', display: 'flex', flexDirection: 'column', gap: 6, flex: 1 }}>
                {l.status === 'new' && <span style={{ alignSelf: 'flex-start', background: '#FDE047', fontSize: 10, fontWeight: 800, letterSpacing: '.12em', padding: '2px 7px', borderRadius: 6 }}>NEW</span>}
                <h3 style={{ margin: 0, fontSize: 20, fontWeight: 800 }}>{l.label}</h3>
                <p style={{ margin: 0, fontSize: 15, fontWeight: 700, lineHeight: 1.3 }}>{c.question}</p>
                <p style={{ margin: 0, fontSize: 13, color: '#5b5347', lineHeight: 1.45 }}>{c.line}</p>
                <span className="hm-lab-go">{c.cta} <span style={{ color: ORANGE }}>→</span></span>
              </div>
            </Link>
          )
        })}
      </div>
      )}
      <p style={{ margin: '10px 0 0', fontSize: 11, color: '#a89e8c' }}>Source: Baseball Savant / Statcast pitch data and the MLB Stats API. A free account opens the labs.</p>
    </section>
  )
}
