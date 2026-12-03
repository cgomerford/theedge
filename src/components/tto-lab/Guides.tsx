'use client'

// src/components/tto-lab/Guides.tsx
//
// The reading aids for the Three True Outcomes Lab's analysis tabs: a glossary strip, a numbered read-through whose numbers come from the page's own data, and a worked example for one hitter.
// Plain data and text in; no data fetching. Depth on demand: the plain-English line is always shown and the maths sits in a closed <details>. Descriptive only.

import { C } from '@/components/team/ui'

export function Glossary({ terms }: { terms: [string, string][] }) {
  return (
    <div style={{ background: C.soft, borderRadius: 6, padding: '10px 14px', margin: '0 0 14px' }}>
      <div style={{ fontSize: 10, letterSpacing: '.14em', fontWeight: 700, color: C.mute, textTransform: 'uppercase', marginBottom: 6 }}>Words used here</div>
      <dl style={{ margin: 0, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '8px 20px' }}>
        {terms.map(([t, d]) => (
          <div key={t}><dt style={{ fontWeight: 800, fontSize: 13 }}>{t}</dt><dd style={{ margin: '1px 0 0', fontSize: 12.5, lineHeight: 1.45, color: '#5b5347' }}>{d}</dd></div>
        ))}
      </dl>
    </div>
  )
}

export function Steps({ title = 'How to read this', items }: { title?: string; items: React.ReactNode[] }) {
  return (
    <div style={{ background: '#fff', border: `1px solid ${C.line}`, borderRadius: 6, padding: '12px 16px', margin: '0 0 14px' }}>
      <div style={{ fontSize: 10, letterSpacing: '.14em', fontWeight: 700, color: C.orange, textTransform: 'uppercase', marginBottom: 8 }}>{title}</div>
      <ol style={{ margin: 0, padding: 0, listStyle: 'none', display: 'grid', gap: 8 }}>
        {items.map((it, i) => (
          <li key={i} style={{ display: 'grid', gridTemplateColumns: '26px 1fr', gap: 10, alignItems: 'start', fontSize: 14, lineHeight: 1.5, color: '#3d382f' }}>
            <span style={{ width: 24, height: 24, borderRadius: 12, background: C.ink, color: '#fff', fontWeight: 800, fontSize: 12.5, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{i + 1}</span>
            <span>{it}</span>
          </li>
        ))}
      </ol>
    </div>
  )
}

/** a small label drawn over a chart to say what the part under it is */
export function Callout({ children, tone = 'ink' }: { children: React.ReactNode; tone?: 'ink' | 'orange' | 'good' }) {
  const bg = tone === 'orange' ? C.orange : tone === 'good' ? C.good : C.ink
  return <span style={{ display: 'inline-block', background: bg, color: '#fff', fontSize: 10.5, fontWeight: 800, letterSpacing: '.06em', textTransform: 'uppercase', padding: '3px 8px', borderRadius: 4, marginBottom: 6 }}>{children}</span>
}

/** the maths for readers who want it: closed by default */
export function TheMaths({ children }: { children: React.ReactNode }) {
  return (
    <details style={{ marginTop: 8 }}>
      <summary style={{ cursor: 'pointer', fontWeight: 800, fontSize: 12.5, color: C.orange }}>The maths, if you want it</summary>
      <div style={{ fontSize: 12.5, lineHeight: 1.55, color: '#5b5347', marginTop: 6, maxWidth: 820 }}>{children}</div>
    </details>
  )
}

export type ExampleRow = { label: string; his: string; league: string; note?: string }

export function Example({ name, sub, rows, children }: { name: string; sub: string; rows: ExampleRow[]; children: React.ReactNode }) {
  return (
    <div style={{ background: '#fff', border: `1px solid ${C.line}`, borderTop: `4px solid ${C.yellow}`, borderRadius: 6, padding: '12px 16px', margin: '14px 0' }}>
      <div style={{ fontSize: 10, letterSpacing: '.14em', fontWeight: 700, color: C.mute, textTransform: 'uppercase' }}>Worked example</div>
      <div style={{ fontWeight: 800, fontSize: 20, lineHeight: 1.2 }}>{name}</div>
      <div style={{ fontSize: 12, color: C.mute, marginBottom: 8 }}>{sub}</div>
      <table style={{ width: '100%', maxWidth: 560, borderCollapse: 'collapse', fontSize: 14 }}>
        <thead><tr>{['', 'Him', 'Average hitter'].map((h, i) => <th key={h + i} style={{ textAlign: i ? 'right' : 'left', fontSize: 10, letterSpacing: '.1em', textTransform: 'uppercase', color: C.mute, padding: '4px 8px', fontWeight: 700 }}>{h}</th>)}</tr></thead>
        <tbody>{rows.map(r => (
          <tr key={r.label}><td style={{ padding: '6px 8px', borderTop: `1px solid ${C.line}`, fontWeight: 700 }}>{r.label}{r.note ? <span style={{ display: 'block', fontWeight: 400, fontSize: 11.5, color: C.faint }}>{r.note}</span> : null}</td>
            <td style={{ padding: '6px 8px', borderTop: `1px solid ${C.line}`, textAlign: 'right', fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}>{r.his}</td>
            <td style={{ padding: '6px 8px', borderTop: `1px solid ${C.line}`, textAlign: 'right', color: C.mute, fontVariantNumeric: 'tabular-nums' }}>{r.league}</td></tr>))}</tbody>
      </table>
      <p style={{ margin: '10px 0 0', fontSize: 14, lineHeight: 1.55, color: '#3d382f', maxWidth: 820 }}>{children}</p>
    </div>
  )
}

/** What the colour on the triangle is saying: a sentence worked out from the hitters shown, then the baseball reason. Both name their sample. */
export function ColourNote({ measure, lead, why, sample }: { measure: string; lead: React.ReactNode; why: string; sample: string }) {
  return (
    <div style={{ background: C.soft, borderLeft: `4px solid ${C.orange}`, borderRadius: '0 6px 6px 0', padding: '10px 14px', margin: '12px 0 0' }}>
      <div style={{ fontSize: 10, letterSpacing: '.14em', fontWeight: 700, color: C.mute, textTransform: 'uppercase' }}>What the colour is saying · {measure}</div>
      <p style={{ margin: '4px 0', fontSize: 14, lineHeight: 1.5, color: '#3d382f' }}><b>Red</b> is above the average hitter on {measure.toLowerCase()}, <b>blue</b> is below. It does not mean better or worse. {lead}</p>
      <p style={{ margin: '4px 0 0', fontSize: 13.5, lineHeight: 1.5, color: '#5b5347' }}><b>Why:</b> {why}</p>
      <div style={{ fontSize: 11.5, color: C.faint, marginTop: 4 }}>{sample}</div>
    </div>
  )
}
