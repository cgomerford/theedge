'use client'

// src/components/pitch-shape/dash/CompareMap.tsx
//
// The Compare tab's movement chart. Ride up, run toward the arm side, both axes at the same inches per pixel. Grey dots are every other pitcher on the board (the league cloud, so a
// shape reads against the field); each chosen pitcher is a coloured dot at his average ride and run with a cross showing one standard deviation of his own pitches either way, so
// two arms with the same average but a different spread look different. Dashed lines mark the league average. Tap or hover a dot for the numbers. Names sit in the key below the
// chart, not on it, so nothing overlaps. Descriptive: where pitches moved.
import { CartesianGrid, ErrorBar, ReferenceLine, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis, ZAxis } from 'recharts'
import type { Board, BoardRow } from '@/lib/pitch-shape/results'
import { C } from '@/components/team/ui'

type P = { x: number; y: number; name: string; sx: number; sy: number; velo: number | null; n: number; color: string }
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null)

export default function CompareMap({ board, rows, colors, lc }: { board: Board; rows: BoardRow[]; colors: string[]; lc: string }) {
  const chosenIds = new Set(rows.map(r => r.pitcherId))
  const chosen: P[] = rows.map((r, i) => ({ x: r.hb, y: r.ivb, name: r.name, sx: r.sdHb ?? 0, sy: r.sdIvb ?? 0, velo: r.velo, n: r.pitches, color: colors[i % colors.length] }))
  const league: P[] = board.rows.filter(r => !chosenIds.has(r.pitcherId)).map(r => ({ x: r.hb, y: r.ivb, name: r.name, sx: 0, sy: 0, velo: r.velo, n: r.pitches, color: '#B5AC9D' }))
  const mx = mean(board.rows.map(r => r.hb)), my = mean(board.rows.map(r => r.ivb))
  // one window for both axes, centred on the chosen pitchers, wide enough for their spread and a margin; the same span on each axis keeps the inches true
  const xsAll = chosen.flatMap(p => [p.x - p.sx, p.x + p.sx]), ysAll = chosen.flatMap(p => [p.y - p.sy, p.y + p.sy])
  const cx = (Math.min(...xsAll) + Math.max(...xsAll)) / 2, cy = (Math.min(...ysAll) + Math.max(...ysAll)) / 2
  const half = Math.max(5, (Math.max(Math.max(...xsAll) - Math.min(...xsAll), Math.max(...ysAll) - Math.min(...ysAll)) / 2) + 2.5)
  const dx: [number, number] = [Math.floor(cx - half), Math.ceil(cx + half)], dy: [number, number] = [Math.floor(cy - half), Math.ceil(cy + half)]
  const tip = ({ active, payload }: { active?: boolean; payload?: readonly { payload?: unknown }[] }) => {
    const p = active ? (payload?.[0]?.payload as P | undefined) : undefined
    if (!p) return null
    return (
      <div style={{ background: '#fff', border: `1px solid ${C.line}`, borderRadius: 6, padding: '8px 10px', fontSize: 12, lineHeight: 1.5, color: C.ink }}>
        <b>{p.name}</b><br />Ride {p.y.toFixed(1)} in, run {p.x.toFixed(1)} in{p.velo != null ? `, ${p.velo.toFixed(1)} mph` : ''}<br />
        {p.sx || p.sy ? <>Variation ±{p.sx.toFixed(1)} run, ±{p.sy.toFixed(1)} ride<br /></> : null}{p.n.toLocaleString('en-US')} pitches
      </div>
    )
  }
  return (
    <div>
      <div style={{ width: '100%', aspectRatio: '1 / 1', maxHeight: 420 }} role="img" aria-label={`Average ${lc} ride and run of ${rows.map(r => r.name).join(', ')} against the other ${league.length} pitchers on the board`}>
        <ResponsiveContainer width="100%" height="100%">
          <ScatterChart margin={{ top: 8, right: 12, bottom: 22, left: 0 }}>
            <CartesianGrid stroke={C.line} />
            <XAxis type="number" dataKey="x" domain={dx} allowDataOverflow tickCount={7} tick={{ fontSize: 11, fill: C.mute }} stroke={C.lineStrong} label={{ value: 'Run (in), arm side →', position: 'insideBottom', offset: -12, fontSize: 11, fill: C.mute }} />
            <YAxis type="number" dataKey="y" domain={dy} allowDataOverflow tickCount={7} width={34} tick={{ fontSize: 11, fill: C.mute }} stroke={C.lineStrong} label={{ value: 'Ride (in) ↑', angle: -90, position: 'insideLeft', offset: 14, fontSize: 11, fill: C.mute }} />
            <ZAxis range={[28, 28]} />
            {mx != null && <ReferenceLine x={mx} stroke={C.stone} strokeDasharray="4 4" />}
            {my != null && <ReferenceLine y={my} stroke={C.stone} strokeDasharray="4 4" />}
            <Tooltip content={tip} cursor={false} />
            <Scatter data={league} fill="#B5AC9D" fillOpacity={0.35} isAnimationActive={false} />
            {chosen.map(p => (
              <Scatter key={p.name} data={[p]} fill={p.color} isAnimationActive={false} shape="circle">
                <ErrorBar dataKey="sx" direction="x" stroke={p.color} strokeWidth={2} width={6} />
                <ErrorBar dataKey="sy" direction="y" stroke={p.color} strokeWidth={2} width={6} />
              </Scatter>
            ))}
          </ScatterChart>
        </ResponsiveContainer>
      </div>
      <ul style={{ listStyle: 'none', margin: '6px 0 0', padding: 0, display: 'grid', gap: 4 }}>
        {chosen.map(p => (
          <li key={p.name} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: C.ink, minHeight: 28 }}>
            <span aria-hidden style={{ width: 12, height: 12, borderRadius: 6, background: p.color, flex: 'none' }} />
            <b>{p.name}</b><span style={{ color: C.mute }}>ride {p.y.toFixed(1)}, run {p.x.toFixed(1)}{p.velo != null ? `, ${p.velo.toFixed(1)} mph` : ''}</span>
          </li>
        ))}
        <li style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: C.mute }}><span aria-hidden style={{ width: 12, height: 12, borderRadius: 6, background: '#B5AC9D', opacity: 0.5, flex: 'none' }} />Other {lc} pitchers ({league.length}); dashed lines are the board’s average</li>
      </ul>
      <div style={{ fontSize: 12, color: C.mute, lineHeight: 1.5, marginTop: 6 }}>The cross on each dot is one standard deviation of his own pitches, ride and run. Both axes use the same inches per pixel.</div>
    </div>
  )
}
