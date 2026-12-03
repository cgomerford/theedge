// src/components/similar-pitchers/MovementMap.tsx
//
// A pitcher's pitches on a ride-and-run map (ride up, run toward the arm side, both axes in inches at the same scale) with the same pitch types of his nearest comps drawn as rings. Filled dots are HIS pitches,
// sized by how often he throws them and coloured by pitch type; each comp's matching pitch is a ring in that comp's colour, and the emphasised comp is joined to his dot by a dashed line so the gap can be read.
// Plain data in, SVG out; no hooks, so the page and the PNG card both use it. Describes pitches already thrown.

import { pitchColor, pitchLabel } from '@/lib/lab/pitch-meta'

export type MapPitch = { type: string; hb: number; ivb: number; usage?: number }
export type MapComp = { color: string; label: string; pitches: MapPitch[]; emphasis?: boolean }

const W = 480

export default function MovementMap({ target, comps, px, label, minRange = 22 }: { target: MapPitch[]; comps: MapComp[]; px?: number; label: string; /** the narrowest span shown, in inches: a small value zooms in on one pitch and its comps */ minRange?: number }) {
  const all = [...target, ...comps.flatMap(c => c.pitches)]
  if (!target.length) return null
  const xs = all.map(p => p.hb), ys = all.map(p => p.ivb)
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2
  const range = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys), minRange) + (minRange < 22 ? 3 : 10)
  const x0 = cx - range / 2, y0 = cy - range / 2
  const L = 40, B = 32, T = 10, R = 10, PW = W - L - R, PH = PW
  const H = PH + T + B
  const X = (v: number) => L + ((v - x0) / range) * PW, Y = (v: number) => T + PH - ((v - y0) / range) * PH
  const step = range > 50 ? 10 : range < 16 ? 1 : range < 30 ? 5 : 5
  const tick = (a: number, b: number) => { const out: number[] = []; for (let v = Math.ceil(a / step) * step; v <= b + 1e-9; v += step) out.push(v); return out }
  const rad = (u?: number) => 6 + 13 * Math.sqrt(Math.max(0, Math.min(1, u ?? 0.15)))
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width={px ?? '100%'} role="img" aria-label={label} style={{ display: 'block', height: px ? undefined : 'auto' }}>
      <rect x={L} y={T} width={PW} height={PH} rx={6} fill="#EDE8DC" stroke="#E7E2D8" />
      {tick(x0, x0 + range).map(v => <g key={`x${v}`}><line x1={X(v)} x2={X(v)} y1={T} y2={T + PH} stroke="#fff" strokeOpacity={v === 0 ? 1 : 0.6} strokeWidth={v === 0 ? 1.5 : 1} /><text x={X(v)} y={T + PH + 18} textAnchor="middle" fontSize={12} fontWeight={800} fill="#1A1A1A">{v > 0 ? `+${v}` : v < 0 ? `−${Math.abs(v)}` : '0'}</text></g>)}
      {tick(y0, y0 + range).map(v => <g key={`y${v}`}><line x1={L} x2={L + PW} y1={Y(v)} y2={Y(v)} stroke="#fff" strokeOpacity={v === 0 ? 1 : 0.6} strokeWidth={v === 0 ? 1.5 : 1} /><text x={L - 6} y={Y(v) + 4} textAnchor="end" fontSize={12} fontWeight={800} fill="#1A1A1A">{v < 0 ? `−${Math.abs(v)}` : v}</text></g>)}
      <text x={L + 8} y={T + 16} fontSize={10.5} fontWeight={800} letterSpacing=".08em" fill="#5C5A55">↑ RIDE (IN)</text>
      <text x={L + PW - 8} y={T + PH - 8} textAnchor="end" fontSize={10.5} fontWeight={800} letterSpacing=".08em" fill="#5C5A55">RUN, ARM SIDE (IN) →</text>
      {comps.filter(c => c.emphasis).flatMap(c => c.pitches.map(p => { const m = target.find(t => t.type === p.type); return m ? <line key={`l${c.label}${p.type}`} x1={X(m.hb)} y1={Y(m.ivb)} x2={X(p.hb)} y2={Y(p.ivb)} stroke={c.color} strokeWidth={2} strokeDasharray="4 3" /> : null }))}
      {comps.map(c => c.pitches.map(p => <circle key={`${c.label}${p.type}`} cx={X(p.hb)} cy={Y(p.ivb)} r={c.emphasis ? 11 : 8} fill="none" stroke={c.color} strokeWidth={c.emphasis ? 3.5 : 2.5}><title>{`${c.label}: ${pitchLabel(p.type)}, ride ${p.ivb.toFixed(1)} in, run ${p.hb.toFixed(1)} in`}</title></circle>))}
      {target.map(p => <g key={p.type}><circle cx={X(p.hb)} cy={Y(p.ivb)} r={rad(p.usage)} fill={pitchColor(p.type)} stroke="#1A1A1A" strokeWidth={1.8}><title>{`${pitchLabel(p.type)}: ride ${p.ivb.toFixed(1)} in, run ${p.hb.toFixed(1)} in`}</title></circle>
        <text x={X(p.hb)} y={Y(p.ivb) - rad(p.usage) - 5} textAnchor="middle" fontSize={11.5} fontWeight={800} fill="#1A1A1A" stroke="#EDE8DC" strokeWidth={3} paintOrder="stroke">{p.type}</text></g>)}
    </svg>
  )
}
