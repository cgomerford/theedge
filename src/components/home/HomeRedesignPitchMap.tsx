'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Headshot } from './Logo'
import { HEAT_GRADIENT_CSS, HEAT_HI, HEAT_LO } from '@/components/pitch-shape/heatGrid'
import { percentileTone } from '@/components/team/ui'
import { playerPath } from '@/lib/player-slug'
import type { HubShapeSpotlight } from '@/lib/mlb-hub/types'

const VB_W = 360
const VB_H = 340
const PX = 38
const PY = 8
const PS = 312
const INK = '#181715'
const BODY = '#4E473E'
const MUTE = '#69645C'
const LINE = '#ECE8E0'
const CREAM = '#FAF8F3'
const NAVY = '#0D3B66'
const ACCENT = '#FF5722'
const ACCENT_TEXT = '#C83B0E'
const ACCENT_TINT = '#FFF4EF'

const LEVELS = [
  { code: 'MLB', label: 'MLB', query: '' },
  { code: 'AAA', label: 'Triple-A', query: 'level=aaa' },
  { code: 'FSL', label: 'Florida State', query: 'level=fsl' },
  { code: 'AFL', label: 'Arizona Fall', query: 'level=afl' },
  { code: 'ST', label: 'Spring', query: 'level=spring' },
] as const

const PITCH_TYPES = [
  { code: 'FF', label: 'Four-seam', free: true },
  { code: 'ST', label: 'Sweeper', free: true },
  { code: 'SI', label: 'Sinker', free: false },
  { code: 'FC', label: 'Cutter', free: false },
  { code: 'SL', label: 'Slider', free: false },
  { code: 'CU', label: 'Curveball', free: false },
  { code: 'CH', label: 'Changeup', free: false },
  { code: 'FS', label: 'Splitter', free: false },
] as const

const halo: React.CSSProperties = {
  paintOrder: 'stroke',
  stroke: '#FFFFFF',
  strokeWidth: 3,
  strokeLinejoin: 'round',
  fill: INK,
  fontWeight: 800,
}

type FocusPoint = {
  key: string
  label: string
  hb: number
  ivb: number
  isMain: boolean
  isAvg: boolean
}

export default function HomeRedesignPitchMap({
  spotlight,
}: {
  spotlight: HubShapeSpotlight | null
}) {
  const [levelCode, setLevelCode] = useState<string>('MLB')
  const [pitchCode, setPitchCode] = useState<string>(spotlight?.pitchType ?? 'FF')
  const [selectedKey, setSelectedKey] = useState<string>('main')

  const level = LEVELS.find(l => l.code === levelCode) ?? LEVELS[0]
  const labQuery = [level.query, `type=${pitchCode}`].filter(Boolean).join('&')
  const customLabHref = `/mlb/lab/pitch-shape${labQuery ? `?${labQuery}` : ''}`

  if (!spotlight) {
    return (
      <div className="hr2-shape-empty">
        <h3 className="hr2-h3">Explore pitch movement across five levels</h3>
        <p className="hr2-body">
          Inspect Major League, Triple-A, Florida State League, Arizona Fall League, and Spring Training movement clouds on one unified arm-side scale.
        </p>
        <div className="hr2-shape-controls">
          <label className="hr2-field">
            <span>Level</span>
            <select value={levelCode} onChange={e => setLevelCode(e.target.value)}>
              {LEVELS.map(l => (
                <option key={l.code} value={l.code}>{l.label}</option>
              ))}
            </select>
          </label>
          <label className="hr2-field">
            <span>Pitch</span>
            <select value={pitchCode} onChange={e => setPitchCode(e.target.value)}>
              {PITCH_TYPES.map(p => (
                <option key={p.code} value={p.code}>{p.label}</option>
              ))}
            </select>
          </label>
          <Link href={customLabHref} className="hr2-link-inline">
            Open Pitch Shape Lab →
          </Link>
        </div>
      </div>
    )
  }

  const s = spotlight
  const m = s.map
  const pitchLower = s.pitchName.toLowerCase()
  const px = PS / m.span
  const X = (hb: number) => PX + (hb - m.hb0) * px
  const Y = (ivb: number) => PY + PS - (ivb - m.ivb0) * px
  const ticks = (lo: number) => {
    const out: number[] = []
    for (let v = Math.ceil(lo / 5) * 5; v <= lo + m.span; v += 5) out.push(v)
    return out
  }

  const points: FocusPoint[] = [
    { key: 'main', label: s.name.split(' ').slice(-1)[0], hb: s.hb, ivb: s.ivb, isMain: true, isAvg: false },
    { key: 'avg', label: 'MLB Avg', hb: s.leagueAvg.hb, ivb: s.leagueAvg.ivb, isMain: false, isAvg: true },
    ...s.others.slice(0, 4).map(o => ({
      key: `other-${o.name}`,
      label: o.name,
      hb: o.hb,
      ivb: o.ivb,
      isMain: false,
      isAvg: false,
    })),
  ]

  const activePoint = points.find(p => p.key === selectedKey) ?? points[0]
  const ivbDelta = activePoint.ivb - s.leagueAvg.ivb
  const hbDelta = activePoint.hb - s.leagueAvg.hb

  const placed: { x0: number; x1: number; y0: number; y1: number }[] = []
  const placeLabel = (x: number, y: number, text: string, size: number, key: string) => {
    const w = text.length * size * 0.58
    const left = x > PX + PS - w - 18
    const x0 = left ? x - 10 - w : x + 10
    const box = { x0, x1: x0 + w, y0: y - size, y1: y + 3 }
    if (placed.some(p => box.x0 < p.x1 && box.x1 > p.x0 && box.y0 < p.y1 && box.y1 > p.y0)) return null
    placed.push(box)
    return (
      <text key={key} x={left ? x - 10 : x + 10} y={y + 4} textAnchor={left ? 'end' : 'start'} fontSize={size} style={{ ...halo, pointerEvents: 'none' }}>
        {text}
      </text>
    )
  }

  const hisLabel = placeLabel(X(s.hb), Y(s.ivb) - 1, s.name.split(' ').slice(-1)[0], 16, 'me')
  const avgLabel = placeLabel(X(s.leagueAvg.hb + 1), Y(s.leagueAvg.ivb + 1) - 8, `MLB Avg`, 13.5, 'avg')
  const otherLabels = s.others.map(o => placeLabel(X(o.hb), Y(o.ivb), o.name, 13, o.name))
  const pitcherLabHref = `/mlb/lab/pitch-shape?pitcher=${s.pitcherId}`
  const missRate = s.swings > 0 ? Math.round((100 * s.whiffs) / s.swings) : null

  const veloTone = percentileTone(s.veloPctile ?? 50)
  const rideTone = percentileTone(s.ridePctile ?? 50)

  return (
    <div className="hr2-shape-grid">
      {/* Left: Interactive Clickable Pitch-Shape Heatmap */}
      <div className="hr2-shape-plot">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6, fontSize: 11.5, color: MUTE }}>
          <span style={{ fontWeight: 800, color: INK }}>Tap any pitcher dot to compare shape</span>
          <span>{m.leagueSwings.toLocaleString('en-US')} MLB swings</span>
        </div>
        <svg
          viewBox={`0 0 ${VB_W} ${VB_H}`}
          width="100%"
          role="img"
          aria-label={`League whiffs per swing for the ${pitchLower} by movement, with ${s.name}'s average marked`}
          style={{ display: 'block' }}
        >
          <rect x={PX} y={PY} width={PS} height={PS} fill="#F2F0EC" rx={4} />
          <image href={m.src} x={PX} y={PY} width={PS} height={PS} preserveAspectRatio="none" />
          {m.hb0 < 0 && m.hb0 + m.span > 0 && (
            <line x1={X(0)} x2={X(0)} y1={PY} y2={PY + PS} stroke={INK} strokeOpacity={0.45} strokeDasharray="4 3" />
          )}

          {/* Active selection crosshair guides to X and Y axes */}
          <line
            x1={PX}
            x2={X(activePoint.hb)}
            y1={Y(activePoint.ivb)}
            y2={Y(activePoint.ivb)}
            stroke={NAVY}
            strokeWidth={1.3}
            strokeDasharray="3 3"
          />
          <line
            x1={X(activePoint.hb)}
            x2={X(activePoint.hb)}
            y1={Y(activePoint.ivb)}
            y2={PY + PS}
            stroke={NAVY}
            strokeWidth={1.3}
            strokeDasharray="3 3"
          />

          {ticks(m.ivb0).map(v => (
            <text key={`y${v}`} x={PX - 6} y={Y(v) + 4} textAnchor="end" fontSize="13" fill={INK}>
              {v}
            </text>
          ))}
          {ticks(m.hb0).map(v => (
            <text key={`x${v}`} x={X(v)} y={PY + PS + 18} textAnchor="middle" fontSize="13" fill={INK}>
              {v > 0 ? `+${v}` : v}
            </text>
          ))}

          {/* Clickable MLB Avg target */}
          <rect
            x={X(s.leagueAvg.hb - 1)}
            y={Y(s.leagueAvg.ivb + 1)}
            width={2 * px}
            height={2 * px}
            fill="transparent"
            stroke={selectedKey === 'avg' ? ACCENT : INK}
            strokeWidth={selectedKey === 'avg' ? 3 : 2.2}
            style={{ cursor: 'pointer' }}
            onClick={() => setSelectedKey('avg')}
          />

          {/* Clickable peer dots */}
          {s.others.slice(0, 4).map(o => {
            const k = `other-${o.name}`
            const isSel = selectedKey === k
            return (
              <g key={o.name} style={{ cursor: 'pointer' }} onClick={() => setSelectedKey(k)}>
                {isSel && <circle cx={X(o.hb)} cy={Y(o.ivb)} r={11} fill="none" stroke={NAVY} strokeWidth={2} />}
                <circle cx={X(o.hb)} cy={Y(o.ivb)} r={isSel ? 7 : 5.5} fill={isSel ? NAVY : ACCENT} stroke={INK} strokeWidth={1.6} />
              </g>
            )
          })}

          {/* Clickable spotlight pitcher dot */}
          <g style={{ cursor: 'pointer' }} onClick={() => setSelectedKey('main')}>
            {selectedKey === 'main' && <circle cx={X(s.hb)} cy={Y(s.ivb)} r={13} fill="none" stroke={ACCENT} strokeWidth={2} />}
            <circle cx={X(s.hb)} cy={Y(s.ivb)} r={8} fill={ACCENT} stroke="#FFFFFF" strokeWidth={2.2} />
          </g>

          {hisLabel}
          {avgLabel}
          {otherLabels}
        </svg>
        <div aria-hidden="true" style={{ height: 6, marginTop: 6, borderRadius: 2, background: HEAT_GRADIENT_CSS }} />
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, fontWeight: 600, color: MUTE, marginTop: 4, fontVariantNumeric: 'tabular-nums' }}>
          <span>{Math.round(HEAT_LO * 100)}% or less</span>
          <span>Whiffs per swing</span>
          <span>{Math.round(HEAT_HI * 100)}% or more</span>
        </div>
      </div>

      {/* Right: Expanded Interactive Comparison & 5-Level Launcher */}
      <div className="hr2-shape-meta" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {/* Interactive Arm Selector Pills */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {points.map(pt => {
            const active = pt.key === activePoint.key
            return (
              <button
                key={pt.key}
                type="button"
                onClick={() => setSelectedKey(pt.key)}
                style={{
                  minHeight: 30,
                  padding: '3px 10px',
                  borderRadius: 4,
                  border: `1px solid ${active ? ACCENT : LINE}`,
                  background: active ? ACCENT_TINT : '#FFFFFF',
                  color: active ? ACCENT_TEXT : BODY,
                  fontSize: 12,
                  fontWeight: 800,
                  cursor: 'pointer',
                }}
              >
                {pt.label}
              </button>
            )
          })}
        </div>

        {/* Dynamic Focused Arm Readout */}
        {activePoint.isMain ? (
          <>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
              <Link href={playerPath(s.pitcherId, s.name)} style={{ display: 'flex', alignItems: 'center', gap: 10, color: INK, textDecoration: 'none', minWidth: 0 }}>
                <Headshot id={s.pitcherId} name={s.name} size={42} />
                <span style={{ minWidth: 0 }}>
                  <span style={{ display: 'block', fontWeight: 900, fontSize: 16, color: INK }}>{s.name}</span>
                  <span style={{ display: 'block', fontSize: 12.5, color: MUTE }}>{s.team} · {s.pitchName} · {s.n.toLocaleString('en-US')} pitches</span>
                </span>
              </Link>
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: 28, fontWeight: 900, letterSpacing: '-0.03em', lineHeight: 1, color: INK }}>
                  {s.velo.toFixed(1)} <span style={{ fontSize: 13, fontWeight: 700, color: MUTE }}>mph</span>
                </div>
                {missRate != null && (
                  <div style={{ fontSize: 12, fontWeight: 800, color: ACCENT_TEXT, marginTop: 2 }}>
                    {missRate}% whiff ({s.whiffs}/{s.swings})
                  </div>
                )}
              </div>
            </div>

            {/* Visual Percentile Bars */}
            <div style={{ display: 'grid', gap: 10, background: CREAM, border: `1px solid ${LINE}`, borderRadius: 4, padding: '12px 14px' }}>
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 4 }}>
                  <span style={{ fontWeight: 700, color: INK }}>Velocity vs. {s.nLeague} MLB {s.hand}HP</span>
                  <b style={{ color: veloTone.fg }}>{s.velo.toFixed(1)} mph · {s.veloPctile ?? 99}th pct</b>
                </div>
                <div style={{ height: 6, background: '#FFFFFF', border: `1px solid ${LINE}`, borderRadius: 2, overflow: 'hidden' }}>
                  <div style={{ width: `${s.veloPctile ?? 99}%`, height: '100%', background: veloTone.bar }} />
                </div>
              </div>
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 4 }}>
                  <span style={{ fontWeight: 700, color: INK }}>Induced Vertical Break (IVB)</span>
                  <b style={{ color: rideTone.fg }}>{s.ivb.toFixed(1)} in ({ivbDelta >= 0 ? '+' : ''}{ivbDelta.toFixed(1)} vs avg)</b>
                </div>
                <div style={{ height: 6, background: '#FFFFFF', border: `1px solid ${LINE}`, borderRadius: 2, overflow: 'hidden' }}>
                  <div style={{ width: `${s.ridePctile ?? 50}%`, height: '100%', background: rideTone.bar }} />
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: BODY, paddingTop: 4, borderTop: `1px solid ${LINE}` }}>
                <span>Arm-side run (HB): <b style={{ color: INK }}>{s.hb >= 0 ? '+' : ''}{s.hb.toFixed(1)} in</b></span>
                <span>vs MLB avg: <b style={{ color: NAVY }}>{hbDelta >= 0 ? '+' : ''}{hbDelta.toFixed(1)} in</b></span>
              </div>
            </div>
          </>
        ) : (
          <div style={{ background: CREAM, border: `1px solid ${LINE}`, borderRadius: 4, padding: '14px 16px' }}>
            <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase', color: activePoint.isAvg ? NAVY : ACCENT_TEXT, marginBottom: 4 }}>
              {activePoint.isAvg ? `MLB ${s.hand}HP ${s.pitchName} Baseline` : `Peer Comparison · ${s.pitchName}`}
            </div>
            <div style={{ fontSize: 20, fontWeight: 900, color: INK, marginBottom: 10 }}>
              {activePoint.label}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 10 }}>
              <div style={{ background: '#FFFFFF', border: `1px solid ${LINE}`, borderRadius: 4, padding: '10px 12px' }}>
                <div style={{ fontSize: 10.5, fontWeight: 800, textTransform: 'uppercase', color: MUTE }}>Ride (IVB)</div>
                <div style={{ fontSize: 18, fontWeight: 900, color: INK, marginTop: 2 }}>{activePoint.ivb.toFixed(1)} in</div>
                <div style={{ fontSize: 11.5, color: MUTE }}>
                  {activePoint.isAvg ? 'League baseline' : `${ivbDelta >= 0 ? '+' : ''}${ivbDelta.toFixed(1)} in vs MLB avg`}
                </div>
              </div>
              <div style={{ background: '#FFFFFF', border: `1px solid ${LINE}`, borderRadius: 4, padding: '10px 12px' }}>
                <div style={{ fontSize: 10.5, fontWeight: 800, textTransform: 'uppercase', color: MUTE }}>Arm-Side Run (HB)</div>
                <div style={{ fontSize: 18, fontWeight: 900, color: INK, marginTop: 2 }}>{activePoint.hb >= 0 ? '+' : ''}{activePoint.hb.toFixed(1)} in</div>
                <div style={{ fontSize: 11.5, color: MUTE }}>
                  {activePoint.isAvg ? 'League baseline' : `${hbDelta >= 0 ? '+' : ''}${hbDelta.toFixed(1)} in vs MLB avg`}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Interactive 5-Level & Pitch-Type Quick Launcher */}
        <div style={{ paddingTop: 10, borderTop: `1px solid ${LINE}`, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div>
            <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase', color: MUTE, marginBottom: 6 }}>
              1. Choose Level (5 Tracked Pro Leagues)
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
              {LEVELS.map(l => (
                <button
                  key={l.code}
                  type="button"
                  onClick={() => setLevelCode(l.code)}
                  style={{
                    minHeight: 30,
                    padding: '3px 9px',
                    borderRadius: 4,
                    border: `1px solid ${levelCode === l.code ? NAVY : LINE}`,
                    background: levelCode === l.code ? '#EAF2FB' : '#FFFFFF',
                    color: levelCode === l.code ? NAVY : BODY,
                    fontSize: 11.5,
                    fontWeight: 800,
                    cursor: 'pointer',
                  }}
                >
                  {l.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase', color: MUTE, marginBottom: 6 }}>
              2. Choose Pitch Type (4-Seam &amp; Sweeper Free)
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
              {PITCH_TYPES.map(p => (
                <button
                  key={p.code}
                  type="button"
                  onClick={() => setPitchCode(p.code)}
                  style={{
                    minHeight: 30,
                    padding: '3px 9px',
                    borderRadius: 4,
                    border: `1px solid ${pitchCode === p.code ? ACCENT : LINE}`,
                    background: pitchCode === p.code ? ACCENT_TINT : '#FFFFFF',
                    color: pitchCode === p.code ? ACCENT_TEXT : BODY,
                    fontSize: 11.5,
                    fontWeight: 800,
                    cursor: 'pointer',
                  }}
                >
                  {p.label}{p.free ? '' : ' · Pro'}
                </button>
              ))}
            </div>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px 18px', alignItems: 'center', marginTop: 2 }}>
            <Link
              href={customLabHref}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                minHeight: 38,
                padding: '0 14px',
                borderRadius: 4,
                background: ACCENT,
                color: '#FFFFFF',
                fontSize: 13.5,
                fontWeight: 800,
                textDecoration: 'none',
              }}
            >
              Open {level.label} {PITCH_TYPES.find(p => p.code === pitchCode)?.label ?? pitchCode} Map →
            </Link>
            <Link href={pitcherLabHref} style={{ fontSize: 13.5, fontWeight: 800, color: INK, textDecoration: 'underline', textUnderlineOffset: 3 }}>
              Inspect {s.name.split(' ').slice(-1)[0]}&apos;s full shape
            </Link>
          </div>
        </div>
      </div>
    </div>
  )
}
