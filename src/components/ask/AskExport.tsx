'use client'

import { useRef, useState } from 'react'
import { toPng } from 'html-to-image'
import type { PlayerAnswer } from '@/lib/ask/execute'
import { ChartBody } from '@/components/ask/AskChart'

// Pro only (the caller builds this only when isPro is true, and it is loaded on demand): turns the answer into a picture to save or share. A branded card with the
// question as chips, then a chart (one stat across the seasons) or the table, the sample, and the source. What is drawn is the same strings the page already
// shows, so the picture can never disagree with the table. Captured with html-to-image at 2x; fonts are the page's own (Red Hat via the CSS variable).

const INK = '#1A1A1A', ORANGE = '#FF5722', LINE = '#e7e2d8', MUTE = '#8a8275'
const FONT = 'var(--font-redhat), system-ui, sans-serif'
const field: React.CSSProperties = { height: 36, padding: '0 8px', border: `1px solid ${LINE}`, borderRadius: 6, background: '#fff', font: 'inherit', fontSize: 14, fontWeight: 700, color: INK }

export default function AskExport({ res }: { res: PlayerAnswer }) {
  const card = useRef<HTMLDivElement>(null)
  const [layout, setLayout] = useState<'chart' | 'table'>(res.rows.length > 1 ? 'chart' : 'table')
  const [col, setCol] = useState(0)
  const [kind, setKind] = useState<'bar' | 'line'>('bar')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const c = Math.min(col, res.columns.length - 1)

  async function save() {
    if (!card.current) return
    setBusy(true); setErr('')
    try {
      const url = await toPng(card.current, { pixelRatio: 2, backgroundColor: '#FAF8F3', cacheBust: true })
      const a = document.createElement('a')
      a.href = url
      a.download = `${res.subject.name.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}-${layout}.png`
      a.click()
    } catch { setErr('Could not make the picture. Try again.') } finally { setBusy(false) }
  }

  const rows = [...res.rows, ...(res.rows.length > 1 ? [res.total] : [])]
  return (
    <div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', marginBottom: 12 }}>
        <select aria-label="Graphic layout" style={field} value={layout} onChange={e => setLayout(e.target.value as 'chart' | 'table')}>
          <option value="chart" disabled={res.rows.length < 2}>Chart</option><option value="table">Table</option>
        </select>
        {layout === 'chart' && <>
          <select aria-label="Stat to chart" style={field} value={c} onChange={e => setCol(Number(e.target.value))}>{res.columns.map((k, i) => <option key={k.key} value={i}>{k.full}</option>)}</select>
          <select aria-label="Chart type" style={field} value={kind} onChange={e => setKind(e.target.value as 'bar' | 'line')}><option value="bar">Bars</option><option value="line">Line</option></select>
        </>}
        <button type="button" onClick={save} disabled={busy} style={{ height: 36, padding: '0 16px', border: 0, borderRadius: 6, background: INK, color: '#FAF8F3', fontWeight: 800, fontSize: 14, cursor: busy ? 'wait' : 'pointer' }}>{busy ? 'Making…' : 'Save as picture'}</button>
        {err && <span role="alert" style={{ color: '#D4533B', fontSize: 13 }}>{err}</span>}
      </div>

      <div style={{ overflowX: 'auto' }}>
        <div ref={card} style={{ width: 1000, background: '#FAF8F3', border: `1px solid ${LINE}`, borderRadius: 6, padding: 28, fontFamily: FONT, color: INK, boxSizing: 'border-box' }}>
          <div style={{ height: 6, background: ORANGE, borderRadius: 3, marginBottom: 18 }} />
          <div style={{ fontSize: 34, fontWeight: 800, letterSpacing: '-0.02em', lineHeight: 1.05 }}>{res.subject.name}</div>
          <div style={{ fontSize: 15, color: MUTE, margin: '6px 0 18px', fontWeight: 600 }}>{res.chips.slice(1).map(x => x.label).join(' · ')}</div>
          {layout === 'chart' && res.rows.length > 1 ? (
            <>
              <div style={{ fontSize: 13, fontWeight: 800, letterSpacing: '.12em', textTransform: 'uppercase', color: ORANGE, marginBottom: 6 }}>{res.columns[c].full} by season</div>
              <ChartBody res={res} col={c} kind={kind} height={340} />
            </>
          ) : (
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 16, fontVariantNumeric: 'tabular-nums' }}>
              <thead><tr style={{ borderBottom: `2px solid ${INK}`, color: MUTE, fontSize: 13 }}>
                <th style={{ textAlign: 'left', padding: '6px 8px 6px 0' }}>Season</th>{res.columns.map(k => <th key={k.key} style={{ textAlign: 'right', padding: 6 }}>{k.label}</th>)}<th style={{ textAlign: 'right', padding: '6px 0 6px 6px' }}>{res.sampleLabel}</th>
              </tr></thead>
              <tbody>{rows.map((r, i) => (
                <tr key={r.label} style={{ borderTop: `1px solid ${LINE}`, fontWeight: i === rows.length - 1 && res.rows.length > 1 ? 800 : 500 }}>
                  <td style={{ padding: '7px 8px 7px 0', fontWeight: 700 }}>{r.label}</td>{r.values.map((v, j) => <td key={j} style={{ textAlign: 'right', padding: 7 }}>{v ?? '—'}</td>)}<td style={{ textAlign: 'right', padding: '7px 0 7px 7px', color: MUTE }}>{r.sample?.toLocaleString('en-US')}</td>
                </tr>
              ))}</tbody>
            </table>
          )}
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, marginTop: 16, fontSize: 12, color: MUTE, fontWeight: 600 }}>
            <span>Sample: {res.total.sample?.toLocaleString('en-US')} {res.sampleLabel}. Source: {res.spec.ev_min != null || res.spec.ev_max != null || res.spec.la_min != null || res.spec.la_max != null || res.spec.bb_type || res.spec.pitch_type || res.spec.opponent ? 'Statcast pitch data' : 'MLB Stats API'}.</span>
            <span style={{ fontWeight: 800, color: INK }}>x9Lab · Ask the stats</span>
          </div>
        </div>
      </div>
    </div>
  )
}
