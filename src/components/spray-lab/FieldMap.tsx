'use client'

// src/components/spray-lab/FieldMap.tsx
//
// The stadium surface, now a detail view behind "See the field map": every ball placed on the field in feet, grouped into 24-ft hexagons, coloured by what happened minus Statcast's xwOBA on contact for the balls in that spot.
// The numbers are large because a home run counts 2.0 in wOBA and an out counts 0; a hexagon is a PLACE, not a hitter, and a ball that cleared the wall is a home run by definition. The wall is an APPROXIMATE curve.
// Hexagon rows are precomputed (scripts/build_spray_hex.py). A Pro reader's chosen hitter can be drawn on top as white rings (server action). Props are plain data; `isPro` is REQUIRED.

import { useEffect, useMemo, useState } from 'react'
import { BODY, INK, ORANGE_TEXT, SOFT, NEG_STOPS, POS_STOPS, diffColour, fmtN, pts, ramp, w3 } from './format'
import { PARKS, angleOf, distOf, hexCorners, toFeet, wallAt, type HexFilter, type HexRow, type HexStand } from '@/lib/spray-lab/hex'
import { sprayBallsFor } from '@/app/mlb/lab/spray/actions'
import type { SprayBall } from '@/lib/spray-lab/data'

const MIN_N = 10
const FILTERS: [HexFilter, string, string][] = [
  ['wall', 'Close-wall flies', 'pulled-or-not fly balls and line drives hit 95 to 105 mph at 20 to 35 degrees'],
  ['air', 'All fly balls and line drives', 'launch angle 10 degrees or more'],
  ['hard', 'Hard fly balls and line drives', '95 mph or more'],
]
const STANDS: [HexStand, string][] = [['A', 'All hitters'], ['R', 'Right-handed (pull = left field)'], ['L', 'Left-handed (pull = right field)']]
const zoneName = (a: number): string => (a <= -35 ? 'LF line' : a <= -12 ? 'Left-centre' : a < 12 ? 'Centre' : a < 35 ? 'Right-centre' : 'RF line')
type Cell = HexRow & { w: number; x: number | null; d: number | null }

export default function FieldMap({ hex, selectedId, season, isPro }: { hex: HexRow[]; selectedId: number | null; season: number; isPro: boolean }) {
  const [filter, setFilter] = useState<HexFilter>('wall')
  const [stand, setStand] = useState<HexStand>('A')
  const [parkKey, setParkKey] = useState('avg')
  const [hv, setHv] = useState<Cell | null>(null)
  const park = PARKS.find(p => p.key === parkKey) ?? PARKS[0]
  const cells = useMemo<Cell[]>(() => hex.filter(h => h.f === filter && h.s === stand).map(h => ({ ...h, w: h.n > 0 ? h.sw / h.n : 0, x: h.nx > 0 ? h.sx / h.nx : null, d: h.nx > 0 && h.n > 0 ? h.sw / h.n - h.sx / h.nx : null })), [hex, filter, stand])

  const [balls, setBalls] = useState<SprayBall[] | null | undefined>(undefined)
  useEffect(() => {
    if (!isPro || selectedId == null) { setBalls(undefined); return }
    let live = true
    sprayBallsFor(selectedId, season).then(b => { if (live) setBalls(b) }).catch(e => { console.error('[FieldMap] sprayBallsFor failed:', e instanceof Error ? e.message : e); if (live) setBalls(null) })
    return () => { live = false }
  }, [isPro, selectedId, season])
  const mine = useMemo(() => (balls ?? []).filter(b => {
    const air = b.type === 'fly_ball' || b.type === 'line_drive'
    return air && (filter === 'air' || (filter === 'hard' && b.ev >= 95) || (filter === 'wall' && b.ev >= 95 && b.ev <= 105 && b.la >= 20 && b.la <= 35))
  }).map(b => toFeet(b.x, b.y)), [balls, filter])

  const arcPath = (r: number) => Array.from({ length: 37 }, (_, i) => { const a = ((-45 + (90 * i) / 36) * Math.PI) / 180; return `${i ? 'L' : 'M'}${(r * Math.sin(a)).toFixed(1)} ${(-r * Math.cos(a)).toFixed(1)}` }).join(' ')
  const wallPath = Array.from({ length: 37 }, (_, i) => { const a = -45 + (90 * i) / 36; const d = wallAt(park, a), r = (a * Math.PI) / 180; return `${i ? 'L' : 'M'}${(d * Math.sin(r)).toFixed(1)} ${(-d * Math.cos(r)).toFixed(1)}` }).join(' ')
  const hvA = hv ? angleOf(hv.cx, hv.cy) : 0, hvD = hv ? distOf(hv.cx, hv.cy) : 0
  const pill = (on: boolean): React.CSSProperties => ({ border: `1.5px solid ${on ? INK : '#E7E2D8'}`, background: on ? INK : '#fff', color: on ? '#fff' : INK, borderRadius: 4, padding: '7px 12px', fontWeight: 800, fontSize: 13, cursor: 'pointer', fontFamily: 'inherit' })
  const ctl: React.CSSProperties = { border: '1px solid #E7E2D8', borderRadius: 4, background: '#fff', fontFamily: 'inherit', fontSize: 13.5, color: INK, padding: '8px 10px', maxWidth: '100%' }

  return (
    <div>
      <p style={{ margin: '0 0 8px', fontSize: 13.5, lineHeight: 1.55, color: BODY, maxWidth: 820 }}>Each hexagon is a spot on the field, 24 ft across. Its colour is <b style={{ color: INK }}>what happened minus Statcast’s number</b> for the balls that landed there, in points of wOBA. The points look large because a home run counts 2.0 in wOBA and an out counts 0, and a ball that clears the wall is a home run by definition. Orange means the balls there produced more than Statcast’s number, slate means less. This shows where the wall is, not a hitter’s skill.</p>
      <div className="spx-bar" role="group" aria-label="Field map controls">
        <div role="group" aria-label="Batted-ball filter" style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>{FILTERS.map(([k, l, d]) => <button key={k} type="button" aria-pressed={filter === k} title={d} onClick={() => { setFilter(k); setHv(null) }} style={pill(filter === k)}>{l}</button>)}</div>
        <label style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 12.5, fontWeight: 800, color: BODY }}>Hitters<select value={stand} onChange={e => { setStand(e.target.value as HexStand); setHv(null) }} style={ctl}>{STANDS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
        <label style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 12.5, fontWeight: 800, color: BODY }}>Wall<select value={parkKey} onChange={e => setParkKey(e.target.value)} style={ctl}>{PARKS.map(p => <option key={p.key} value={p.key}>{p.label}</option>)}</select></label>
      </div>
      <p style={{ margin: '0 0 8px', fontSize: 12.5, color: BODY }}>{FILTERS.find(f => f[0] === filter)?.[2]}. Walls are approximate and wall height is not modelled.{park.note ? ` ${park.note}` : ''}</p>
      <svg viewBox="-335 -465 670 505" width="100%" role="img" aria-label="Field map: hexagons of balls in play by distance and direction, coloured by what happened minus Statcast's xwOBA" style={{ display: 'block', maxWidth: 760 }} onMouseLeave={() => setHv(null)}>
        <path d="M0 0 L-304 -304 M0 0 L304 -304" stroke="#C9C1B1" strokeWidth={1.5} fill="none" />
        {cells.map(c => {
          const beyond = distOf(c.cx, c.cy) >= wallAt(park, angleOf(c.cx, c.cy))
          const p2 = hexCorners(c.cx, c.cy).map(([x, y]) => `${x.toFixed(1)},${(-y).toFixed(1)}`).join(' ')
          return <polygon key={`${c.cx}-${c.cy}`} points={p2} fill={c.d == null ? '#E5E0D5' : diffColour(c.d)} fillOpacity={c.n >= MIN_N ? 1 : 0.28} stroke={beyond && c.n >= MIN_N ? INK : 'none'} strokeWidth={beyond ? 1.1 : 0} onMouseEnter={() => setHv(c)} />
        })}
        {[300, 350, 400].map(r => <g key={r} pointerEvents="none"><path d={arcPath(r)} fill="none" stroke={INK} strokeOpacity={0.55} strokeWidth={1.4} strokeDasharray="2 5" /><text x={r * Math.sin(Math.PI / 4) + 4} y={-r * Math.cos(Math.PI / 4)} fontSize={11} fontWeight={800} fill={INK} stroke="#fff" strokeWidth={3} paintOrder="stroke">{r} ft</text></g>)}
        <path d={wallPath} fill="none" stroke={INK} strokeWidth={2.5} pointerEvents="none" />
        {mine.map((p, i) => <circle key={i} cx={p.x} cy={-p.y} r={3.6} fill="#fff" stroke={INK} strokeWidth={1.6} pointerEvents="none" />)}
        {hv && <polygon points={hexCorners(hv.cx, hv.cy, 0).map(([x, y]) => `${x.toFixed(1)},${(-y).toFixed(1)}`).join(' ')} fill="none" stroke={ORANGE_TEXT} strokeWidth={2.2} pointerEvents="none" />}
        <rect x={-6} y={-6} width={12} height={12} fill="#fff" stroke={INK} strokeWidth={2} transform="rotate(45)" pointerEvents="none" />
      </svg>
      <div aria-live="polite" style={{ minHeight: 84, background: SOFT, borderRadius: 6, padding: '10px 12px', fontSize: 13.5, color: BODY, lineHeight: 1.5, maxWidth: 760 }}>
        {hv ? (
          <>
            <b style={{ color: INK }}>{zoneName(hvA)} · {Math.round(hvD)} ft · {hvA >= 0 ? '+' : '−'}{Math.abs(Math.round(hvA))}°</b>{hv.n < MIN_N ? <span style={{ color: ORANGE_TEXT, fontWeight: 800 }}> · small sample</span> : null}<br />
            n = {fmtN(hv.n)} balls in play{hv.hr ? `, ${fmtN(hv.hr)} home run${hv.hr === 1 ? '' : 's'}` : ''}<br />
            What happened (wOBA on contact) {w3(hv.w)} · Statcast’s xwOBA {w3(hv.x)} · <b style={{ color: INK }}>difference {pts(hv.d)}</b>{hvD >= wallAt(park, hvA) ? ' · beyond the wall (approximate)' : ''}
          </>
        ) : <>Move over a hexagon to see its direction, distance, sample and numbers. An outlined hexagon is beyond the wall drawn here (approximate).</>}
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '8px 0 0', fontSize: 12, color: BODY, flexWrap: 'wrap' }}>
        <span>Below Statcast</span><span style={{ width: 170, height: 10, borderRadius: 3, background: `linear-gradient(90deg, ${ramp(NEG_STOPS, 1)}, ${ramp(NEG_STOPS, 0.5)}, #E5E0D5, ${ramp(POS_STOPS, 0.5)}, ${ramp(POS_STOPS, 1)})` }} /><span>Above</span><span>(−450 to +550 pts)</span><span style={{ opacity: 0.6 }}>Faint: under {MIN_N} balls</span>
      </div>
      {selectedId != null && (isPro ? <p style={{ margin: '6px 0 0', fontSize: 12.5, color: BODY }}>{balls === undefined ? 'Reading the chosen hitter’s balls…' : balls === null ? 'His balls are not loaded.' : `White rings: the chosen hitter’s own balls under this filter (n = ${fmtN(mine.length)}).`}</p> : <p style={{ margin: '6px 0 0', fontSize: 12.5, color: BODY }}>Marking a hitter’s own balls on the field map is part of Pro.</p>)}
      <p style={{ margin: '10px 0 0', fontSize: 12.5, lineHeight: 1.5, color: BODY }}>Source: Statcast via Baseball Savant, balls in play 2023 to 2026 ({fmtN(cells.reduce((a, c) => a + c.n, 0))} in this view). Feet are worked out from Statcast’s hit coordinates (2.5 ft per unit from home plate; checked against Statcast’s own distance, within about 2 ft). A ball caught short is placed where it was fielded.</p>
    </div>
  )
}
