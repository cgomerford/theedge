'use client'

// src/components/tto-lab/Triangle.tsx
//
// The strikeout / walk / home run triangle drawn as a hexagon heat map. Shared by the Three True Outcomes Lab (any measure) and the Contact Lab's TTO section (TTO share).
// A hitter sits where his strikeouts, walks and home runs split; each hexagon is coloured by the distance-weighted average of the measure for the hitters nearby:
// red above `baseline`, blue below, `spread` away from it being full colour. Hexagons with no hitters nearby are left blank (nothing is painted with a guess), and there is no triangle outline:
// three axes (strikeout, walk and home-run share of the three outcomes) with tick labels and faint guide lines say what a position means.
// Props are plain data (no functions from a server component except `format`, which this client component receives from client parents only).

import { useMemo, useState } from 'react'
import { C } from '@/components/team/ui'
import { A, B, C as CORNER, H, R, W, heat, hexCells, hexPoints, toXY, type Pt } from '@/lib/tto-lab/hex'

const lerp = (p: Pt, q: Pt, t: number): Pt => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]
// Each guide line holds one outcome's share steady (it runs parallel to the side opposite that outcome's corner); its label sits where the line meets the edge named here.
// `t` is the position along the zoomed triangle (0 at the outcome's lowest share, 1 at its highest).
export const TRI_COLOR: [string, string, string] = ['#7A4FB0', '#1D9E75', '#E8480F']   // strikeouts, walks, home runs: each axis, its guide lines, its labels and its corner share one colour
const AXES = [
  { name: 'Strikeout share', i: 0 as const, ends: (t: number): [Pt, Pt] => [lerp(B, A, t), lerp(CORNER, A, t)], at: 1 as const, dx: 9, dy: 4, anchor: 'start' as const, title: '← Strikeout share', tx: 372, ty: 160, rot: 60.4 },   // labels on the right edge; the title reads down the edge and its arrow points to the corner where the share is highest
  { name: 'Walk share', i: 1 as const, ends: (t: number): [Pt, Pt] => [lerp(A, B, t), lerp(B, CORNER, 1 - t)], at: 0 as const, dx: -9, dy: 4, anchor: 'end' as const, title: '← Walk share', tx: 68, ty: 160, rot: -60.4 },   // left edge
  { name: 'Home-run share', i: 2 as const, ends: (t: number): [Pt, Pt] => [lerp(B, CORNER, t), lerp(CORNER, A, 1 - t)], at: 0 as const, dx: 0, dy: 18, anchor: 'middle' as const, title: 'Home-run share →', tx: 220, ty: 396, rot: 0 },   // bottom edge
]
type Sh = [number, number, number]
/** No hitter is near 100% of any one outcome, so the triangle is zoomed: each outcome's axis starts at the lowest share any hitter has (rounded down to 5%), and the three starting points shrink the triangle to the part the hitters occupy. */
export function floorsOf(dots: { shares: Sh }[]): Sh {
  if (dots.length < 10) return [0, 0, 0]
  const f = [0, 1, 2].map(i => Math.floor(Math.min(...dots.map(d => d.shares[i])) * 20) / 20) as Sh
  return f[0] + f[1] + f[2] > 0.9 ? [0, 0, 0] : f
}
const zoom = (s: Sh, f: Sh): Sh => { const k = 1 - f[0] - f[1] - f[2]; return [(s[0] - f[0]) / k, (s[1] - f[1]) / k, (s[2] - f[2]) / k] }
/** tick values (shares) along one outcome's axis: every 10% inside the range, or every 5% when the range is narrow */
function ticksFor(lo: number, hi: number): number[] {
  const step = hi - lo < 0.35 ? 0.05 : 0.1, out: number[] = []
  for (let v = Math.ceil((lo + 1e-9) / step) * step; v < hi - 1e-9; v += step) out.push(Math.round(v * 100) / 100)
  return out
}

/** `name` and `note` (his sample, e.g. "612 PA") are optional: when dots carry names, hovering a hexagon lists the hitters around it */
export type TriDot = { shares: [number, number, number]; v: number; name?: string; note?: string; id?: number }
/** a clicked area: the hexagon's centre and the ids of the hitters within NEAR of it, nearest first */
export type TriArea = { cx: number; cy: number; ids: number[] }
export const NEAR = 11        // triangle units around a hovered hexagon that count as "this area" (about two hexagons out)

/** hitters to mark with a dot whatever the colouring (e.g. the highest TTO share), so a group can be seen as a whole */
export type TriMark = { shares: [number, number, number]; name: string }
export type TriMe = { shares: [number, number, number]; name: string; tip: string }

export default function Triangle({ dots, baseline, spread, format, label, me, marks, areas, pinned, onCellClick, mini = false, maxWidth = 520 }: {
  marks?: TriMark[]
  /** areas already pinned (drawn as rings) and the pinned hitters (drawn as ringed dots) */
  areas?: { cx: number; cy: number }[]; pinned?: TriMark[]
  /** click a hexagon to pin the hitters around it; `add` is true with Shift held (or the Add-area toggle) */
  onCellClick?: (a: TriArea, add: boolean) => void
 dots: TriDot[]; baseline: number; spread: number; format: (v: number) => string; label: string; me?: TriMe | null; mini?: boolean; maxWidth?: number
}) {
  const floors = useMemo(() => floorsOf(dots), [dots])
  const span = 1 - floors[0] - floors[1] - floors[2]
  const { cells } = useMemo(() => hexCells(dots.map(d => ({ xy: toXY(zoom(d.shares, floors)), v: d.v }))), [dots, floors])
  const named = !mini && !!onCellClick
  const xyDots = useMemo(() => (named ? dots.map(d => ({ ...d, xy: toXY(zoom(d.shares, floors)) })) : []), [named, dots, floors])
  const [hov, setHov] = useState<{ cx: number; cy: number } | null>(null)
  const nearOf = (cx: number, cy: number): number[] => xyDots.map(d => ({ id: d.id, dist: Math.hypot(d.xy[0] - cx, d.xy[1] - cy) })).filter((o): o is { id: number; dist: number } => o.id != null && o.dist < NEAR).sort((x, y) => x.dist - y.dist).map(o => o.id)
  const fs = mini ? 16 : 12
  const mine = me ? toXY(zoom(me.shares, floors)) : null
  return (
    <div>
    <svg viewBox={mini ? `0 0 ${W} ${H}` : `-80 0 ${W + 160} ${H + 134}`} width="100%" style={{ maxWidth, display: 'block' }} role="img" aria-label={`Hexagon heat map of strikeout, walk and home run mix, coloured by ${label}`} onMouseLeave={named ? () => setHov(null) : undefined}>
      {!mini && AXES.map(ax => ticksFor(floors[ax.i], floors[ax.i] + span).map(v => { const t = (v - floors[ax.i]) / span, [p, q] = ax.ends(t); return <line key={`${ax.name}${v}`} x1={p[0]} y1={p[1]} x2={q[0]} y2={q[1]} stroke={TRI_COLOR[ax.i]} strokeOpacity={0.45} strokeWidth={1} strokeDasharray="2 4" /> }))}
      {cells.map((c, i) => (
        <polygon key={i} points={hexPoints(c.cx, c.cy, R - 0.35)} fill={heat((c.v - baseline) / spread)} fillOpacity={Math.min(1, 0.35 + c.w / 4)} onMouseEnter={named ? () => setHov({ cx: c.cx, cy: c.cy }) : undefined} onClick={named ? e => onCellClick!({ cx: c.cx, cy: c.cy, ids: nearOf(c.cx, c.cy) }, e.shiftKey) : undefined} style={named ? { cursor: 'pointer' } : undefined}>
          <title>{`${label}: ${format(c.v)} here (${c.n} hitter${c.n === 1 ? '' : 's'} in this hexagon)`}</title>
        </polygon>
      ))}
      {!mini && AXES.map(ax => ticksFor(floors[ax.i], floors[ax.i] + span).map(v => {
        const t = (v - floors[ax.i]) / span, [p, q] = ax.ends(t), lab = ax.at === 1 ? q : p
        return <text key={`l${ax.name}${v}`} x={lab[0] + ax.dx} y={lab[1] + ax.dy} textAnchor={ax.anchor} fontSize={10.5} fontWeight={800} fill={TRI_COLOR[ax.i]} stroke={C.cream} strokeWidth={3} paintOrder="stroke">{Math.round(v * 100)}%</text>
      }))}
      {!mini && AXES.map(ax => <text key={`t${ax.name}`} transform={`translate(${ax.tx} ${ax.ty}) rotate(${ax.rot})`} textAnchor="middle" fontSize={12.5} fontWeight={800} fill={TRI_COLOR[ax.i]} stroke={C.cream} strokeWidth={3} paintOrder="stroke">{ax.title}</text>)}
      {!mini && marks && marks.map((m, i) => { const [x, y] = toXY(zoom(m.shares, floors)); return <circle key={`mk${i}`} cx={x} cy={y} r={3} fill={C.ink} stroke="#fff" strokeWidth={1}><title>{m.name}</title></circle> })}
      {areas && areas.map((a2, i) => <circle key={`ar${i}`} cx={a2.cx} cy={a2.cy} r={NEAR} fill="none" stroke={C.orange} strokeWidth={1.6} pointerEvents="none" />)}
      {pinned && pinned.map((m, i) => { const [x, y] = toXY(zoom(m.shares, floors)); return <circle key={`pn${i}`} cx={x} cy={y} r={3.6} fill={C.ink} stroke={C.orange} strokeWidth={1.8} pointerEvents="none"><title>{m.name}</title></circle> })}
      {hov && <circle cx={hov.cx} cy={hov.cy} r={NEAR} fill="none" stroke={C.ink} strokeOpacity={0.5} strokeWidth={1} strokeDasharray="3 3" pointerEvents="none" />}
      {mine && me && (
        <g>
          <circle cx={mine[0]} cy={mine[1]} r={mini ? 8 : 6} fill={C.yellow} stroke={C.ink} strokeWidth={2}><title>{me.tip}</title></circle>
          {!mini && <text x={mine[0] + 11} y={mine[1] + 4} fontSize={11} fontWeight={700} fill={C.ink}>{me.name}</text>}
        </g>
      )}
      {!mini && (
        <g fontSize={11.5} fontWeight={700} textAnchor="middle">
          <text x={W / 2} y={H + 44} fill={TRI_COLOR[0]}>Strikeout share: the right-hand labels, highest toward the top corner</text>
          <text x={W / 2} y={H + 60} fill={TRI_COLOR[1]}>Walk share: the left-hand labels, highest toward the bottom-left corner</text>
          <text x={W / 2} y={H + 76} fill={TRI_COLOR[2]}>Home-run share: the bottom labels, highest toward the bottom-right corner</text>
          <text x={W / 2} y={H + 96} fill={C.mute} fontWeight={600}>Shares are of a hitter’s strikeouts, walks and home runs added together.</text>
          <text x={W / 2} y={H + 111} fill={C.mute} fontWeight={600}>Zoomed to where hitters are: each axis starts at the lowest share anyone has</text>
          <text x={W / 2} y={H + 126} fill={C.mute} fontWeight={600}>(strikeouts {Math.round(floors[0] * 100)}%, walks {Math.round(floors[1] * 100)}%, home runs {Math.round(floors[2] * 100)}%).</text>
        </g>
      )}
      <text x={A[0]} y={A[1] - 12} textAnchor="middle" fontSize={fs} fontWeight={800} fill={mini ? C.ink : TRI_COLOR[0]}>Strikeouts{!mini && <tspan fontSize={10.5} fontWeight={600} fill={C.mute}> (most)</tspan>}</text>
      <text x={B[0]} y={B[1] + (mini ? 22 : 40)} textAnchor="start" fontSize={fs} fontWeight={800} fill={mini ? C.ink : TRI_COLOR[1]}>Walks{!mini && <tspan fontSize={10.5} fontWeight={600} fill={C.mute}> (most)</tspan>}</text>
      <text x={CORNER[0]} y={CORNER[1] + (mini ? 22 : 40)} textAnchor="end" fontSize={fs} fontWeight={800} fill={mini ? C.ink : TRI_COLOR[2]}>Home runs{!mini && <tspan fontSize={10.5} fontWeight={600} fill={C.mute}> (most)</tspan>}</text>
    </svg>
    </div>
  )
}


export function HeatLegend({ low, high }: { low: string; high: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 11.5, color: C.mute, marginTop: 6 }}>
      <span>{low}</span>
      <div style={{ flex: 1, maxWidth: 240, height: 10, borderRadius: 3, background: `linear-gradient(90deg, ${heat(-1)}, ${heat(0)}, ${heat(1)})` }} />
      <span>{high}</span>
    </div>
  )
}
