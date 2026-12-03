'use client'

// Charts for the balls behind one season of an answer, drawn from the points the server sent with the list (src/lib/ask/instances.ts). Three views, all SVG so they stay sharp
// and can be saved as a picture later:
//   Spray   where each ball landed (Savant hit coordinates, home plate at the bottom), coloured by result.
//   Zone    where each pitch crossed the plate, as the catcher sees it, with the strike zone box.
//   EV/LA   exit velocity against launch angle, the shape of the contact.
// The ball selected in the list is ringed in every view, so one at-bat can be followed from the row to the field to the zone. Nothing is computed here beyond scaling.

import type { Point } from '@/lib/ask/instances'

const INK = '#1A1A1A', MUTE = '#8a8275', LINE = '#e7e2d8'
const FONT = 'var(--font-redhat), system-ui, sans-serif'
export type ChartKind = 'spray' | 'zone' | 'evla'

function group(e: string): 'hr' | 'xbh' | 'single' | 'out' { return e === 'home_run' ? 'hr' : e === 'double' || e === 'triple' ? 'xbh' : e === 'single' ? 'single' : 'out' }
const COLOR = { hr: '#FF5722', xbh: '#F59E0B', single: '#16A34A', out: 'rgba(26,26,26,.28)' }
const R = { hr: 4.2, xbh: 3.6, single: 3.2, out: 2.8 }

export function Legend() {
  return (
    <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', fontSize: 12, color: MUTE, margin: '6px 0 0' }}>
      {([['hr', 'Home run'], ['xbh', 'Double / triple'], ['single', 'Single'], ['out', 'Out']] as const).map(([k, l]) => (
        <span key={k} style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><span style={{ width: 10, height: 10, borderRadius: 10, background: COLOR[k] }} />{l}</span>
      ))}
    </div>
  )
}

function Dot({ cx, cy, p, sel, onPick, i }: { cx: number; cy: number; p: Point; sel: boolean; onPick: (i: number) => void; i: number }) {
  const g = group(p.events)
  return (
    <g onClick={() => onPick(i)} style={{ cursor: 'pointer' }}>
      <circle cx={cx} cy={cy} r={sel ? R[g] + 5 : 0} fill="none" stroke={INK} strokeWidth={1.6} />
      <circle cx={cx} cy={cy} r={R[g]} fill={COLOR[g]} stroke="#fff" strokeWidth={0.6}><title>{`${p.events.replace(/_/g, ' ')}${p.ev != null ? `, ${p.ev.toFixed(1)} mph` : ''}`}</title></circle>
    </g>
  )
}

export default function AskInstanceCharts({ points, kind, selected, onPick }: { points: Point[]; kind: ChartKind; selected: number | null; onPick: (i: number) => void }) {
  const wrap = { width: '100%', maxWidth: 520, height: 'auto', display: 'block', background: '#fff', border: `1px solid ${LINE}`, borderRadius: 6 } as const
  if (kind === 'spray') {
    // Savant hc_x / hc_y run 0-250 with home plate near (125, 205); the field below is the site's SprayChart geometry (220 x 200)
    const pts = points.map((p, i) => ({ p, i })).filter(({ p }) => p.x != null && p.y != null)
    return (
      <div>
        <svg viewBox="0 0 220 210" role="img" aria-label="Spray chart" style={wrap}>
          <path d="M110 195 L10 90 Q110 5 210 90 Z" fill="#EDE8E0" stroke="#D4C9C0" strokeWidth="1" />
          <path d="M110 195 L68 153 L110 111 L152 153 Z" fill="#E2D5CB" stroke="#D4C9C0" strokeWidth=".5" />
          <line x1="110" y1="195" x2="10" y2="90" stroke="#C4BDB7" strokeWidth=".5" strokeDasharray="4,3" />
          <line x1="110" y1="195" x2="210" y2="90" stroke="#C4BDB7" strokeWidth=".5" strokeDasharray="4,3" />
          <polygon points="110,200 106,195 108,189 112,189 114,195" fill={INK} />
          <text x="110" y="14" textAnchor="middle" fontSize="9" fill="#B0A89F" fontFamily={FONT}>Center</text>
          <text x="22" y="96" textAnchor="middle" fontSize="9" fill="#B0A89F" fontFamily={FONT}>Left</text>
          <text x="198" y="96" textAnchor="middle" fontSize="9" fill="#B0A89F" fontFamily={FONT}>Right</text>
          {pts.map(({ p, i }) => <Dot key={i} i={i} p={p} cx={((p.x as number) / 250) * 220} cy={((p.y as number) / 250) * 200} sel={selected === i} onPick={onPick} />)}
        </svg>
        <p style={{ margin: '6px 0 0', fontSize: 12, color: MUTE }}>{pts.length} of {points.length} balls have a hit location.</p>
        <Legend />
      </div>
    )
  }
  if (kind === 'zone') {
    const pts = points.map((p, i) => ({ p, i })).filter(({ p }) => p.px != null && p.pz != null)
    const med = (a: number[]) => (a.length ? [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)] : null)
    const top = med(points.map(p => p.top).filter((v): v is number => v != null)) ?? 3.4, bot = med(points.map(p => p.bot).filter((v): v is number => v != null)) ?? 1.6
    // feet to pixels: x from -2 to 2 across 240, z from 0.5 to 4.5 up 280 (catcher's view)
    const X = (ft: number) => ((ft + 2) / 4) * 240, Y = (ft: number) => 280 - ((ft - 0.5) / 4) * 280
    const zl = X(-0.708), zr = X(0.708)
    return (
      <div>
        <svg viewBox="0 0 240 290" role="img" aria-label="Pitch locations" style={wrap}>
          <rect x={zl} y={Y(top)} width={zr - zl} height={Y(bot) - Y(top)} fill="none" stroke={INK} strokeWidth="1.4" />
          {[1, 2].map(k => <line key={'v' + k} x1={zl + ((zr - zl) * k) / 3} x2={zl + ((zr - zl) * k) / 3} y1={Y(top)} y2={Y(bot)} stroke={LINE} />)}
          {[1, 2].map(k => <line key={'h' + k} y1={Y(top) + ((Y(bot) - Y(top)) * k) / 3} y2={Y(top) + ((Y(bot) - Y(top)) * k) / 3} x1={zl} x2={zr} stroke={LINE} />)}
          <polygon points={`${X(-0.708)},${Y(0.6)} ${X(0.708)},${Y(0.6)} ${X(0.708)},${Y(0.45)} ${X(0)},${Y(0.3)} ${X(-0.708)},${Y(0.45)}`} fill="#fff" stroke={INK} strokeWidth="1" />
          {pts.map(({ p, i }) => <Dot key={i} i={i} p={p} cx={X(p.px as number)} cy={Y(p.pz as number)} sel={selected === i} onPick={onPick} />)}
        </svg>
        <p style={{ margin: '6px 0 0', fontSize: 12, color: MUTE }}>As the catcher sees it. The box is the median strike zone for these at-bats.</p>
        <Legend />
      </div>
    )
  }
  // exit velocity (y, 40-120 mph) against launch angle (x, -60 to 80 degrees)
  const pts = points.map((p, i) => ({ p, i })).filter(({ p }) => p.ev != null && p.la != null)
  const X = (la: number) => 40 + ((la + 60) / 140) * 450, Y = (ev: number) => 250 - ((ev - 40) / 80) * 220
  return (
    <div>
      <svg viewBox="0 0 520 290" role="img" aria-label="Exit velocity against launch angle" style={wrap}>
        {[40, 60, 80, 100, 120].map(v => <g key={v}><line x1="40" x2="490" y1={Y(v)} y2={Y(v)} stroke={LINE} /><text x="34" y={Y(v) + 4} textAnchor="end" fontSize="11" fill={MUTE} fontFamily={FONT}>{v}</text></g>)}
        {[-60, -40, -20, 0, 20, 40, 60, 80].map(v => <g key={v}><line x1={X(v)} x2={X(v)} y1="30" y2="250" stroke={v === 0 ? '#C4BDB7' : LINE} /><text x={X(v)} y="268" textAnchor="middle" fontSize="11" fill={MUTE} fontFamily={FONT}>{v}°</text></g>)}
        <text x="14" y="22" fontSize="11" fill={MUTE} fontFamily={FONT}>Exit velocity (mph)</text>
        <text x="490" y="286" textAnchor="end" fontSize="11" fill={MUTE} fontFamily={FONT}>Launch angle</text>
        {pts.map(({ p, i }) => <Dot key={i} i={i} p={p} cx={X(p.la as number)} cy={Y(Math.min(120, Math.max(40, p.ev as number)))} sel={selected === i} onPick={onPick} />)}
      </svg>
      <Legend />
    </div>
  )
}
