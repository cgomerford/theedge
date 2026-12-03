'use client'

// src/components/tto-lab/parts.tsx — small chart pieces for the Three True Outcomes Lab: a 100-square grid, a year-to-year scatter and a labelled bar list. Plain data in, SVG / divs out.

import { C } from '@/components/team/ui'

/** 100 squares; `share` of them filled (0 to 1). Fills from the bottom left, one square = one point. */
export function Waffle({ share, color, label }: { share: number; color: string; label: string }) {
  const filled = Math.round(Math.max(0, Math.min(1, share)) * 100)
  return (
    <svg viewBox="0 0 110 110" width="100%" style={{ maxWidth: 150, display: 'block' }} role="img" aria-label={`${label}: ${filled} of 100 squares filled`}>
      {Array.from({ length: 100 }, (_, i) => <rect key={i} x={(i % 10) * 11} y={(9 - Math.floor(i / 10)) * 11} width={9.5} height={9.5} rx={1.5} fill={i < filled ? color : C.soft} />)}
    </svg>
  )
}

/** Same hitters in two seasons: x = earlier, y = later, dotted line = identical both years. Axes share a range so the tightness of the cloud is honest. */
export function PairScatter({ pts, axis, format, label, mark }: { pts: [number, number][]; axis: string; format: (v: number) => string; label: string; /** one hitter to ring in yellow, with his name */ mark?: { at: [number, number]; name: string } | null }) {
  const Wd = 320, Hd = 280, L = 44, Bt = 34, T = 8, Rt = 10
  if (!pts.length) return null
  const all = pts.flat(), lo = Math.min(...all), hi = Math.max(...all), pad = (hi - lo) * 0.05
  const a = lo - pad, b = hi + pad
  const X = (v: number) => L + ((v - a) / (b - a)) * (Wd - L - Rt), Y = (v: number) => T + ((b - v) / (b - a)) * (Hd - T - Bt)
  const ticks = [0, 1, 2, 3].map(i => a + ((b - a) * (i + 0.5)) / 4)
  return (
    <svg viewBox={`0 0 ${Wd} ${Hd}`} width="100%" role="img" aria-label={`${label} for the same hitters in two seasons`}>
      {ticks.map((t, i) => <g key={i}><line x1={L} x2={Wd - Rt} y1={Y(t)} y2={Y(t)} stroke={C.line} strokeDasharray="2 4" /><text x={L - 6} y={Y(t) + 4} textAnchor="end" fontSize={10} fill={C.faint}>{format(t)}</text></g>)}
      <line x1={X(a)} y1={Y(a)} x2={X(b)} y2={Y(b)} stroke={C.mute} strokeDasharray="4 4" />
      {pts.map((p, i) => <circle key={i} cx={X(p[0])} cy={Y(p[1])} r={3} fill={C.orange} fillOpacity={0.45} />)}
      <text x={L + 8} y={T + 14} fontSize={10.5} fontWeight={800} fill={C.mute}>↑ higher the later season</text>
      <text x={Wd - Rt - 6} y={Hd - Bt - 8} fontSize={10.5} fontWeight={800} fill={C.mute} textAnchor="end">lower the later season ↓</text>
      <text x={X(b) - 4} y={Y(b) + 14} fontSize={10} fontWeight={800} fill={C.mute} textAnchor="end">dotted line: identical both seasons</text>
      {mark && <g><circle cx={X(mark.at[0])} cy={Y(mark.at[1])} r={7} fill={C.yellow} stroke={C.ink} strokeWidth={2} /><text x={X(mark.at[0]) + 10} y={Y(mark.at[1]) + 4} fontSize={11} fontWeight={800} fill={C.ink} stroke="#fff" strokeWidth={3} paintOrder="stroke">{mark.name}</text></g>}
      <text x={(L + Wd) / 2} y={Hd - 6} textAnchor="middle" fontSize={11} fill={C.mute}>{axis} · earlier season</text>
      <text transform={`translate(11 ${(T + Hd - Bt) / 2}) rotate(-90)`} textAnchor="middle" fontSize={11} fill={C.mute}>later season</text>
    </svg>
  )
}

export function BarList({ items, max, format, highlight = [] }: { items: { label: string; v: number; note?: string }[]; max: number; format: (v: number) => string; highlight?: string[] }) {
  return (
    <div>
      {items.map(i => (
        <div key={i.label} style={{ display: 'grid', gridTemplateColumns: 'minmax(110px, 220px) 1fr 64px', gap: 10, alignItems: 'center', margin: '7px 0', fontSize: 13 }}>
          <div style={{ fontWeight: 700, lineHeight: 1.2 }}>{i.label}{i.note ? <span style={{ display: 'block', fontWeight: 400, fontSize: 11, color: C.faint }}>{i.note}</span> : null}</div>
          <div style={{ height: 16, background: C.soft, borderRadius: 3, position: 'relative', overflow: 'hidden' }}>
            <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${Math.max(1, (Math.abs(i.v) / max) * 100)}%`, background: i.v < 0 ? C.bad : highlight.includes(i.label) ? C.orange : C.ink, borderRadius: 3 }} />
          </div>
          <div style={{ fontWeight: 800, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{format(i.v)}</div>
        </div>
      ))}
    </div>
  )
}
