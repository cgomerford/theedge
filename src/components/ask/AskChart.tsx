'use client'

import { useMemo, useState } from 'react'
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { PlayerAnswer } from '@/lib/ask/execute'

// The chart view of an answer: one stat across the seasons, as bars or a line. It only redraws numbers the server already computed (the formatted strings are
// read back as numbers; a dash stays a gap), so the chart can never disagree with the table. The sample for each season is shown in the tooltip.
// Needs two or more seasons; a single-season answer says so instead of drawing one lonely bar. Recharts is the site's chart library.

const INK = '#1A1A1A', ORANGE = '#FF5722', LINE = '#e7e2d8', MUTE = '#8a8275'
const FONT = 'var(--font-redhat), system-ui, sans-serif'
const toNum = (v: string | null): number | null => { if (v == null) return null; const n = parseFloat(v.replace(/,/g, '')); return Number.isFinite(n) ? n : null }
export const toNumber = toNum
const field: React.CSSProperties = { height: 36, padding: '0 8px', border: `1px solid ${LINE}`, borderRadius: 6, background: '#fff', font: 'inherit', fontSize: 14, fontWeight: 700, color: INK }

export function ChartBody({ res, col, kind, height = 300 }: { res: PlayerAnswer; col: number; kind: 'bar' | 'line'; height?: number }) {
  const c = Math.min(col, res.columns.length - 1)
  const data = useMemo(() => res.rows.map(r => ({ season: r.label, value: toNum(r.values[c]), shown: r.values[c], sample: r.sample })), [res, c])
  const column = res.columns[c]
  const common = { data, margin: { top: 8, right: 12, bottom: 4, left: 0 } }
  const axis = { tick: { fontSize: 12, fill: MUTE, fontFamily: FONT }, tickLine: false, axisLine: { stroke: LINE } }
  const tip = <Tooltip cursor={{ fill: '#FAF8F3' }} formatter={(_v, _n, p) => [(p.payload as { shown: string | null }).shown ?? '—', column.full]} labelFormatter={(l, items) => { const s = (items?.[0]?.payload as { sample: number | null } | undefined)?.sample; return `${l}${s != null ? ` · ${s.toLocaleString('en-US')} ${res.sampleLabel}` : ''}` }} contentStyle={{ borderRadius: 6, border: `1px solid ${LINE}`, fontFamily: FONT, fontSize: 13 }} />
  // animation is off so a picture taken for export never catches a half-drawn bar
  const label = { position: 'top' as const, fontSize: 12, fontWeight: 700, fill: INK, fontFamily: FONT, formatter: (v: unknown) => data.find(d => d.value === v)?.shown ?? '' }
  return (
    <div style={{ width: '100%', height }}>
      <ResponsiveContainer>
        {kind === 'bar' ? (
          <BarChart {...common}><CartesianGrid stroke={LINE} vertical={false} /><XAxis dataKey="season" {...axis} /><YAxis {...axis} width={48} />{tip}<Bar dataKey="value" fill={ORANGE} radius={[4, 4, 0, 0]} isAnimationActive={false} label={label} /></BarChart>
        ) : (
          <LineChart {...common}><CartesianGrid stroke={LINE} vertical={false} /><XAxis dataKey="season" {...axis} /><YAxis {...axis} width={48} />{tip}<Line dataKey="value" stroke={ORANGE} strokeWidth={3} dot={{ r: 4, fill: ORANGE }} connectNulls={false} isAnimationActive={false} label={label} /></LineChart>
        )}
      </ResponsiveContainer>
    </div>
  )
}

export default function AskChart({ res, height = 300 }: { res: PlayerAnswer; height?: number }) {
  const [col, setCol] = useState(0)
  const [kind, setKind] = useState<'bar' | 'line'>('bar')
  const c = Math.min(col, res.columns.length - 1)
  const column = res.columns[c]
  return (
    <div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', marginBottom: 12 }}>
        <select aria-label="Stat to chart" style={field} value={c} onChange={e => setCol(Number(e.target.value))}>{res.columns.map((k, i) => <option key={k.key} value={i}>{k.full}</option>)}</select>
        <select aria-label="Chart type" style={field} value={kind} onChange={e => setKind(e.target.value as 'bar' | 'line')}><option value="bar">Bars</option><option value="line">Line</option></select>
      </div>
      {res.rows.length < 2 ? (
        <p style={{ margin: 0, fontSize: 14, color: MUTE }}>A chart needs two or more seasons. Widen the seasons in Filters, or choose Career.</p>
      ) : <ChartBody res={res} col={c} kind={kind} height={height} />}
      <p style={{ margin: '8px 0 0', fontSize: 11, color: MUTE }}>{column.full}, one {kind === 'bar' ? 'bar' : 'point'} per season. Hover for the sample behind each one.</p>
    </div>
  )
}
