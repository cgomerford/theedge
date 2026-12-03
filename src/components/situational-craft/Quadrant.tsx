'use client'

// src/components/situational-craft/Quadrant.tsx
//
// "Contact quality vs situational craft, beyond RISP": xwOBA over all plate appearances (x) against xSit+ v2 (y) for the clubs or hitters in view. Quadrant lines at the league xwOBA and 100.
// The GIDP toggle rings hitters with 19+ double plays in red and 5 or fewer in green, which is where the runner-on-first pillar shows up. Click a dot to open its profile. Describes past seasons only.

import { useMemo, useState } from 'react'
import { CartesianGrid, ReferenceArea, ReferenceLine, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis } from 'recharts'
import { BODY, GREY, INK, LINE, ORANGE, SOFT } from '../spray-lab/format'
import { f3, type Row } from './model'

type Q = 'all' | 'complete' | 'floor' | 'power' | 'below'
const Q_LABEL: Record<Exclude<Q, 'all'>, string> = { complete: 'Complete contributors', floor: 'Floor-raisers', power: 'Power, quieter with runners on', below: 'Below average on both' }
const quad = (x: number, y: number, mx: number): Exclude<Q, 'all'> => (y >= 100 ? (x >= mx ? 'complete' : 'floor') : (x >= mx ? 'power' : 'below'))
const chip = (on: boolean): React.CSSProperties => ({ padding: '5px 10px', borderRadius: 6, fontSize: 12.5, fontWeight: 700, border: `1px solid ${on ? INK : LINE}`, background: on ? INK : '#fff', color: on ? '#fff' : INK, cursor: 'pointer', fontFamily: 'inherit' })
const RED = '#C0392B', GREEN = '#1D9E75'

export default function Quadrant({ rows, xsit, leagueXwoba, selected, onSelect, isTeam }: {
  rows: Row[]; xsit: Map<string, number>; leagueXwoba: number | null; selected: string | null; onSelect: (k: string) => void; isTeam: boolean
}) {
  const [q, setQ] = useState<Q>('all')
  const [gidp, setGidp] = useState(false)
  const mx = leagueXwoba ?? 0.315
  const pts = useMemo(() => rows.filter(r => r.xwoba != null && xsit.has(r.key)).map(r => {
    const y = xsit.get(r.key)!, x = r.xwoba!
    return { x, y, key: r.key, name: r.name, team: r.team, gidp: r.gidp, q: quad(x, y, mx), thin: r.thin }
  }), [rows, xsit, mx])
  const shown = q === 'all' ? pts : pts.filter(p => p.q === q)
  const counts = useMemo(() => { const c: Record<string, number> = {}; for (const p of pts) c[p.q] = (c[p.q] ?? 0) + 1; return c }, [pts])
  const ys = pts.map(p => p.y), xs = pts.map(p => p.x)
  const yLo = Math.floor(Math.min(80, ...ys) / 5) * 5, yHi = Math.ceil(Math.max(120, ...ys) / 5) * 5
  const xLo = Math.min(mx - 0.06, ...xs) - 0.005, xHi = Math.max(mx + 0.06, ...xs) + 0.005

  return (
    <div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
        <button type="button" style={chip(q === 'all')} onClick={() => setQ('all')}>All ({pts.length})</button>
        {(Object.keys(Q_LABEL) as Exclude<Q, 'all'>[]).map(k => <button key={k} type="button" style={chip(q === k)} onClick={() => setQ(k)} aria-pressed={q === k}>{Q_LABEL[k]} ({counts[k] ?? 0})</button>)}
        {!isTeam && <button type="button" style={{ ...chip(gidp), borderColor: gidp ? RED : LINE }} onClick={() => setGidp(v => !v)} aria-pressed={gidp}>Highlight double-play outliers</button>}
      </div>
      <div style={{ width: '100%', height: 440 }}>
        <ResponsiveContainer>
          <ScatterChart margin={{ top: 10, right: 18, bottom: 28, left: 4 }}>
            <CartesianGrid stroke={SOFT} />
            <ReferenceArea x1={mx} x2={xHi} y1={100} y2={yHi} fill="#1D9E75" fillOpacity={0.05} label={{ value: Q_LABEL.complete, position: 'insideTopRight', fontSize: 11.5, fill: BODY }} />
            <ReferenceArea x1={xLo} x2={mx} y1={100} y2={yHi} fill={ORANGE} fillOpacity={0.04} label={{ value: Q_LABEL.floor, position: 'insideTopLeft', fontSize: 11.5, fill: BODY }} />
            <ReferenceArea x1={mx} x2={xHi} y1={yLo} y2={100} fill="#5C6B73" fillOpacity={0.05} label={{ value: Q_LABEL.power, position: 'insideBottomRight', fontSize: 11.5, fill: BODY }} />
            <ReferenceArea x1={xLo} x2={mx} y1={yLo} y2={100} fill={GREY} fillOpacity={0.06} label={{ value: Q_LABEL.below, position: 'insideBottomLeft', fontSize: 11.5, fill: BODY }} />
            <ReferenceLine x={mx} stroke={GREY} /><ReferenceLine y={100} stroke={GREY} />
            <XAxis type="number" dataKey="x" domain={[xLo, xHi]} tickFormatter={(v: number) => f3(v)} tick={{ fontSize: 11, fill: BODY }} label={{ value: 'xwOBA, all plate appearances (contact quality, context-neutral)', position: 'bottom', offset: 8, fontSize: 11, fill: BODY }} />
            <YAxis type="number" dataKey="y" domain={[yLo, yHi]} tick={{ fontSize: 11, fill: BODY }} width={40} label={{ value: 'xSit+ v2', angle: -90, position: 'insideLeft', fontSize: 11, fill: BODY }} />
            <Tooltip cursor={{ strokeDasharray: '3 3' }} content={({ payload }) => {
              const d = payload?.[0]?.payload as (typeof pts)[number] | undefined
              return d ? <div style={{ background: '#fff', border: `1px solid ${LINE}`, borderRadius: 4, padding: '6px 9px', fontSize: 12.5 }}><b>{d.name}</b>{d.team && !isTeam ? ` (${d.team})` : ''}<br />xwOBA {f3(d.x)}, xSit+ {d.y.toFixed(0)}{d.gidp != null ? `, ${d.gidp} GIDP` : ''}</div> : null
            }} />
            <Scatter data={shown} isAnimationActive={false} onClick={(pt: unknown) => { const k = (pt as { key?: string; payload?: { key?: string } })?.payload?.key ?? (pt as { key?: string })?.key; if (k) onSelect(k) }}
              shape={(props: { cx?: number; cy?: number; payload?: (typeof pts)[number] }) => {
                const d = props.payload; if (!d || props.cx == null || props.cy == null) return <g />
                const ring = gidp && d.gidp != null ? (d.gidp >= 19 ? RED : d.gidp <= 5 ? GREEN : null) : null
                const on = d.key === selected
                return (
                  <g style={{ cursor: 'pointer' }}>
                    {ring && <circle cx={props.cx} cy={props.cy} r={isTeam ? 10 : 7.5} fill="none" stroke={ring} strokeWidth={2.2} />}
                    <circle cx={props.cx} cy={props.cy} r={isTeam ? 6.5 : 4.2} fill={on ? INK : ORANGE} fillOpacity={d.thin ? 0.35 : 0.8} stroke={on ? INK : '#fff'} strokeWidth={1} />
                    {(isTeam || on) && <text x={props.cx + 8} y={props.cy + 4} fontSize={11} fill={INK} fontWeight={700}>{d.name}</text>}
                  </g>
                )
              }} />
          </ScatterChart>
        </ResponsiveContainer>
      </div>
      {gidp && !isTeam && (
        <div style={{ display: 'flex', gap: 16, fontSize: 12.5, color: BODY, marginTop: 4 }}>
          <span><span style={{ display: 'inline-block', width: 12, height: 12, borderRadius: 6, border: `2px solid ${RED}`, verticalAlign: -2, marginRight: 5 }} />19 or more double plays grounded into</span>
          <span><span style={{ display: 'inline-block', width: 12, height: 12, borderRadius: 6, border: `2px solid ${GREEN}`, verticalAlign: -2, marginRight: 5 }} />5 or fewer</span>
        </div>
      )}
    </div>
  )
}
