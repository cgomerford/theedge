'use client'

// src/components/lab-profile/TimingFan.tsx
//
// Reusable polar Timing Fan diagram (shared by Swing Lab & Spray Lab):
//   - Radiates outward from home plate: radial distance = Contact Depth (contact_y_in, deep inner arc -> out-front outer arc),
//     angle = Attack Direction (Pull side -> Center -> Opposite field, oriented cleanly for LHB and RHB).
//   - Color toggle: By Pitch Family (Fastballs / Breaking / Offspeed) or By Contact Quality (Barrel / Hard-Hit / Other BIP).
//   - Paired with 3 Timing Zone cards (Out Front / Middle / Deep) showing Attack Angle, Barrel%, Hard-Hit%, Avg EV, and xwOBA.

import { useState } from 'react'
import { C, SANS } from '@/components/team/ui'
import type { SwingPoint, TimingBand } from '@/lib/lab-profile/hitter-swing'

type ColorMode = 'family' | 'quality'

const f1 = (v: number | null, s = '') => (v == null ? '–' : `${v.toFixed(1)}${s}`)
const f3 = (v: number | null) => (v == null ? '–' : v.toFixed(3).replace(/^0/, ''))
const pc0 = (v: number | null) => (v == null ? '–' : `${Math.round(v * 100)}%`)
const pc1 = (v: number | null) => (v == null ? '–' : `${(v * 100).toFixed(1)}%`)

const FAMILY_COL = {
  fb: '#D9534F',
  brk: '#2F6DB5',
  off: '#1D9E75',
  other: '#9C9488',
}

const FAMILY_NAME = {
  fb: 'Fastball',
  brk: 'Breaking',
  off: 'Offspeed',
  other: 'Other',
}

export default function TimingFan({
  points,
  bands,
  bats = 'R',
}: {
  points: SwingPoint[]
  bands: TimingBand[]
  bats?: 'L' | 'R'
}) {
  const [mode, setMode] = useState<ColorMode>('family')
  const [picked, setPicked] = useState<SwingPoint | null>(null)

  const W = 440, H = 310
  const ox = W / 2, oy = H - 38
  // Contact depth [10", 54"] mapped radially to [34px, 232px]
  const radOf = (cy: number) => 34 + ((Math.max(10, Math.min(54, cy)) - 10) / 44) * 198
  // Attack direction [-40°, +40°]: negative = pull. For RHB pull is LEFT (-x); for LHB pull is RIGHT (+x)!
  const sign = bats === 'L' ? -1 : 1
  const ptXY = (cy: number, ad: number) => {
    const r = radOf(cy)
    const clamped = Math.max(-42, Math.min(42, ad))
    // 0° straight up (-PI/2); positive angle shifts according to batter handedness
    const theta = -Math.PI / 2 + ((clamped * sign) * Math.PI) / 180
    return { x: ox + r * Math.cos(theta), y: oy + r * Math.sin(theta) }
  }

  const arcPath = (r: number) => {
    const a1 = -Math.PI / 2 - (44 * Math.PI) / 180
    const a2 = -Math.PI / 2 + (44 * Math.PI) / 180
    const x1 = ox + r * Math.cos(a1), y1 = oy + r * Math.sin(a1)
    const x2 = ox + r * Math.cos(a2), y2 = oy + r * Math.sin(a2)
    return `M ${x1.toFixed(1)} ${y1.toFixed(1)} A ${r} ${r} 0 0 1 ${x2.toFixed(1)} ${y2.toFixed(1)}`
  }

  const shown = mode === 'quality' ? points.filter(p => p.exitVelo != null) : points

  return (
    <div style={{ fontFamily: SANS, display: 'grid', gap: 14 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
        <div>
          <h3 className="ov-h" style={{ margin: 0 }}>The Timing Fan (Contact Depth × Attack Direction)</h3>
          <p style={{ margin: '3px 0 0', fontSize: 12, color: C.mute }}>
            Outer arc = catching the ball out front (early, pull lift). Inner arc = letting the ball travel deep (late, opposite field).
          </p>
        </div>
        <div className="ov-seg" role="group" aria-label="Color Timing Fan by">
          <button type="button" aria-pressed={mode === 'family'} onClick={() => { setMode('family'); setPicked(null) }}>
            By pitch family
          </button>
          <button type="button" aria-pressed={mode === 'quality'} onClick={() => { setMode('quality'); setPicked(null) }}>
            By contact quality
          </button>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 460px) minmax(0, 1fr)', gap: 18, alignItems: 'start' }} className="tf-grid">
        <div>
          <svg
            viewBox={`0 0 ${W} ${H}`}
            width="100%"
            style={{ display: 'block', maxWidth: 460, background: C.cream, border: `1px solid ${C.line}`, borderRadius: 6 }}
            role="img"
            aria-label="Polar timing fan of contact depth versus attack direction"
          >
            {/* Shaded concentric timing rings: Deep (<24"), Middle (24-36"), Out Front (36"+) */}
            {[
              { cy: 52, fill: '#FFF5F0', label: 'Out Front (36"+)' },
              { cy: 36, fill: '#FAF8F4', label: 'Middle (24–36")' },
              { cy: 24, fill: '#F1F5FA', label: 'Deep (<24")' },
            ].map(ring => {
              const r = radOf(ring.cy)
              const a1 = -Math.PI / 2 - (44 * Math.PI) / 180
              const a2 = -Math.PI / 2 + (44 * Math.PI) / 180
              const x1 = ox + r * Math.cos(a1), y1 = oy + r * Math.sin(a1)
              const x2 = ox + r * Math.cos(a2), y2 = oy + r * Math.sin(a2)
              return (
                <path
                  key={ring.cy}
                  d={`M ${ox} ${oy} L ${x1.toFixed(1)} ${y1.toFixed(1)} A ${r} ${r} 0 0 1 ${x2.toFixed(1)} ${y2.toFixed(1)} Z`}
                  fill={ring.fill}
                />
              )
            })}

            {/* Concentric depth arcs */}
            {[16, 24, 36, 48].map(cy => {
              const r = radOf(cy)
              return (
                <g key={cy}>
                  <path d={arcPath(r)} fill="none" stroke={cy === 24 || cy === 36 ? C.lineStrong : C.line} strokeDasharray={cy === 24 || cy === 36 ? '4 3' : undefined} />
                  <text x={(ox + r * Math.cos(-Math.PI / 2 + (45 * Math.PI) / 180) + 5).toFixed(2)} y={(oy + r * Math.sin(-Math.PI / 2 + (45 * Math.PI) / 180) + 3).toFixed(2)} fontSize={9.5} fill={C.mute}>
                    {cy}&quot;
                  </text>
                </g>
              )
            })}

            {/* Radial direction spokes (-30, -15, 0, +15, +30 deg) */}
            {[-30, -15, 0, 15, 30].map(deg => {
              const th = -Math.PI / 2 + (deg * Math.PI) / 180
              const rMax = radOf(52)
              return (
                <line
                  key={deg}
                  x1={ox}
                  y1={oy}
                  x2={(ox + rMax * Math.cos(th)).toFixed(2)}
                  y2={(oy + rMax * Math.sin(th)).toFixed(2)}
                  stroke={deg === 0 ? C.lineStrong : C.line}
                  strokeDasharray={deg === 0 ? undefined : '3 3'}
                />
              )
            })}

            {/* Pull / Center / Oppo labels oriented to batter handedness */}
            <text x={68} y={34} textAnchor="middle" fontSize={10.5} fontWeight={800} fill={bats === 'R' ? C.orangeText : C.mute}>
              {bats === 'R' ? 'PULL SIDE' : 'OPPO FIELD'}
            </text>
            <text x={ox} y={24} textAnchor="middle" fontSize={10.5} fontWeight={800} fill={C.body}>
              CENTER / STRAIGHT
            </text>
            <text x={W - 68} y={34} textAnchor="middle" fontSize={10.5} fontWeight={800} fill={bats === 'L' ? C.orangeText : C.mute}>
              {bats === 'L' ? 'PULL SIDE' : 'OPPO FIELD'}
            </text>

            {/* Swing points */}
            {shown.map((p, i) => {
              const { x, y } = ptXY(p.contactY!, p.attackDir!)
              const col =
                mode === 'family'
                  ? FAMILY_COL[p.family]
                  : p.barrel
                  ? C.orange
                  : p.hard
                  ? '#D97706'
                  : '#64748B'
              const isSel = picked === p
              return (
                <circle
                  key={i}
                  cx={x.toFixed(2)}
                  cy={y.toFixed(2)}
                  r={isSel ? 6 : mode === 'quality' && p.barrel ? 4.4 : 3.2}
                  fill={col}
                  fillOpacity={isSel ? 1 : mode === 'quality' && p.barrel ? 0.92 : 0.68}
                  stroke={isSel ? C.ink : 'none'}
                  strokeWidth={1.5}
                  style={{ cursor: 'pointer' }}
                  onClick={() => setPicked(p)}
                />
              )
            })}

            {/* Home plate anchor */}
            <polygon
              points={`${ox - 9},${oy - 4} ${ox + 9},${oy - 4} ${ox + 9},${oy + 2} ${ox},${oy + 9} ${ox - 9},${oy + 2}`}
              fill={C.card}
              stroke={C.ink}
              strokeWidth={1.4}
            />
            <text x={ox} y={H - 12} textAnchor="middle" fontSize={10} fontWeight={700} fill={C.mute}>
              Home plate ({bats === 'L' ? 'Bats Left' : 'Bats Right'}) · Tap any dot
            </text>
          </svg>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, fontSize: 11.5, fontWeight: 600, color: C.body, marginTop: 8 }}>
            {mode === 'family' ? (
              <>
                <span><i style={{ display: 'inline-block', width: 9, height: 9, borderRadius: 2, background: FAMILY_COL.fb, marginRight: 5 }} />Fastballs</span>
                <span><i style={{ display: 'inline-block', width: 9, height: 9, borderRadius: 2, background: FAMILY_COL.brk, marginRight: 5 }} />Breaking</span>
                <span><i style={{ display: 'inline-block', width: 9, height: 9, borderRadius: 2, background: FAMILY_COL.off, marginRight: 5 }} />Offspeed</span>
              </>
            ) : (
              <>
                <span><i style={{ display: 'inline-block', width: 9, height: 9, borderRadius: 2, background: C.orange, marginRight: 5 }} />Barrel</span>
                <span><i style={{ display: 'inline-block', width: 9, height: 9, borderRadius: 2, background: '#D97706', marginRight: 5 }} />95+ mph Hard-Hit</span>
                <span><i style={{ display: 'inline-block', width: 9, height: 9, borderRadius: 2, background: '#64748B', marginRight: 5 }} />Other BIP</span>
              </>
            )}
          </div>

          {picked && (
            <p style={{ margin: '6px 0 0', fontSize: 12, color: C.body }}>
              <strong>{FAMILY_NAME[picked.family]}</strong> ({picked.pitchType ?? 'Pitch'}): {picked.contactY?.toFixed(1)}&quot; out front, {picked.attackDir?.toFixed(1)}° direction, {picked.attackAngle?.toFixed(1)}° attack angle, {picked.batSpeed.toFixed(1)} mph bat speed
              {picked.exitVelo != null ? `, ${picked.exitVelo.toFixed(1)} mph EV` : ''}.
            </p>
          )}
        </div>

        {/* 3 Timing Zone Breakdown Cards */}
        <div style={{ display: 'grid', gap: 10 }}>
          {bands.map(b => (
            <div key={b.key} style={{ border: `1px solid ${C.line}`, borderRadius: 6, padding: '12px 14px', background: C.cream }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 8 }}>
                <div>
                  <strong style={{ fontSize: 14, color: C.ink }}>{b.label}</strong>
                  <span style={{ marginLeft: 8, fontSize: 11.5, color: C.mute }}>{b.range}</span>
                </div>
                <span style={{ fontSize: 12, fontWeight: 700, color: C.orangeText }}>
                  {pc0(b.share)} ({b.swings} sw)
                </span>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', gap: 8 }}>
                {[
                  ['Attack', f1(b.attackAngle, '°')],
                  ['Direction', f1(b.attackDir, '°')],
                  ['Avg EV', f1(b.avgEv)],
                  ['Hard-Hit%', pc1(b.hardPct)],
                  ['xwOBA', f3(b.xwoba)],
                ].map(([l, v]) => (
                  <div key={l}>
                    <div style={{ fontSize: 10, fontWeight: 700, color: C.mute, textTransform: 'uppercase' }}>{l}</div>
                    <div style={{ fontSize: 15, fontWeight: 800, color: C.ink, marginTop: 2 }}>{v}</div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
