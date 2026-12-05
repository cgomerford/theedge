'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Headshot } from './Logo'
import { HEAT_GRADIENT_CSS, HEAT_HI, HEAT_LO } from '@/components/pitch-shape/heatGrid'
import { playerPath } from '@/lib/player-slug'
import type { HubShapeSpotlight } from '@/lib/mlb-hub/types'

const VB_W = 360
const VB_H = 340
const PX = 38
const PY = 8
const PS = 312
const INK = '#181715'
const MUTE = '#69645C'
const ACCENT = '#FF5722'
const ACCENT_TEXT = '#C83B0E'

const LEVELS = [
  { code: 'MLB', label: 'MLB', query: '' },
  { code: 'AAA', label: 'Triple-A', query: 'level=aaa' },
  { code: 'FSL', label: 'Florida State', query: 'level=fsl' },
  { code: 'AFL', label: 'Arizona Fall', query: 'level=afl' },
  { code: 'ST', label: 'Spring', query: 'level=spring' },
] as const

const PITCH_TYPES = [
  { code: 'FF', label: 'Four-seam' },
  { code: 'ST', label: 'Sweeper' },
  { code: 'SI', label: 'Sinker (Pro)' },
  { code: 'FC', label: 'Cutter (Pro)' },
  { code: 'SL', label: 'Slider (Pro)' },
  { code: 'CU', label: 'Curveball (Pro)' },
  { code: 'CH', label: 'Changeup (Pro)' },
  { code: 'FS', label: 'Splitter (Pro)' },
] as const

const halo: React.CSSProperties = {
  paintOrder: 'stroke',
  stroke: '#FFFFFF',
  strokeWidth: 3,
  strokeLinejoin: 'round',
  fill: INK,
  fontWeight: 800,
}

export default function HomeRedesignPitchMap({
  spotlight,
}: {
  spotlight: HubShapeSpotlight | null
}) {
  const [levelCode, setLevelCode] = useState<string>('MLB')
  const [pitchCode, setPitchCode] = useState<string>(spotlight?.pitchType ?? 'FF')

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

  const placed: { x0: number; x1: number; y0: number; y1: number }[] = []
  const placeLabel = (x: number, y: number, text: string, size: number, key: string) => {
    const w = text.length * size * 0.58
    const left = x > PX + PS - w - 18
    const x0 = left ? x - 10 - w : x + 10
    const box = { x0, x1: x0 + w, y0: y - size, y1: y + 3 }
    if (placed.some(p => box.x0 < p.x1 && box.x1 > p.x0 && box.y0 < p.y1 && box.y1 > p.y0)) return null
    placed.push(box)
    return (
      <text key={key} x={left ? x - 10 : x + 10} y={y + 4} textAnchor={left ? 'end' : 'start'} fontSize={size} style={halo}>
        {text}
      </text>
    )
  }

  const hisLabel = placeLabel(X(s.hb), Y(s.ivb) - 1, s.name.split(' ').slice(-1)[0], 17, 'me')
  const avgLabel = placeLabel(X(s.leagueAvg.hb + 1), Y(s.leagueAvg.ivb + 1) - 8, `Average ${pitchLower}`, 14, 'avg')
  const otherLabels = s.others.map(o => placeLabel(X(o.hb), Y(o.ivb), o.name, 13.5, o.name))
  const pitcherLabHref = `/mlb/lab/pitch-shape?pitcher=${s.pitcherId}`
  const comparison =
    s.veloPctile != null && s.veloPctile >= (s.ridePctile ?? -1)
      ? { text: 'Faster than', pct: s.veloPctile }
      : s.ridePctile != null
        ? { text: 'More ride than', pct: s.ridePctile }
        : null
  const missRate = s.swings > 0 ? Math.round((100 * s.whiffs) / s.swings) : null

  return (
    <div className="hr2-shape-grid">
      <div className="hr2-shape-plot">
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
          <rect
            x={X(s.leagueAvg.hb - 1)}
            y={Y(s.leagueAvg.ivb + 1)}
            width={2 * px}
            height={2 * px}
            fill="none"
            stroke={INK}
            strokeWidth={2.4}
          />
          {s.others.map(o => (
            <circle key={o.name} cx={X(o.hb)} cy={Y(o.ivb)} r={5} fill={ACCENT} stroke={INK} strokeWidth={1.6} />
          ))}
          <circle cx={X(s.hb)} cy={Y(s.ivb)} r={8} fill={ACCENT} stroke={INK} strokeWidth={2.2} />
          {hisLabel}
          {avgLabel}
          {otherLabels}
        </svg>
        <div aria-hidden="true" style={{ height: 6, marginTop: 6, borderRadius: 3, background: HEAT_GRADIENT_CSS }} />
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, fontWeight: 600, color: MUTE, marginTop: 4, fontVariantNumeric: 'tabular-nums' }}>
          <span>{Math.round(HEAT_LO * 100)}% or less</span>
          <span>Whiffs per swing</span>
          <span>{Math.round(HEAT_HI * 100)}% or more</span>
        </div>
      </div>

      <div className="hr2-shape-meta">
        <Link href={playerPath(s.pitcherId, s.name)} style={{ display: 'flex', alignItems: 'center', gap: 10, color: INK, textDecoration: 'none', minWidth: 0 }}>
          <Headshot id={s.pitcherId} name={s.name} size={44} />
          <span style={{ minWidth: 0 }}>
            <span style={{ display: 'block', fontWeight: 800, fontSize: 15, color: INK }}>{s.name}</span>
            <span style={{ display: 'block', fontSize: 13, color: MUTE }}>{s.team} · {s.season} Pitch Shape Lab</span>
          </span>
        </Link>

        <div className="hr2-stat-big" style={{ fontVariantNumeric: 'tabular-nums' }}>
          {s.velo.toFixed(1)} mph
        </div>

        <p className="hr2-body" style={{ fontWeight: 700, color: INK }}>
          {s.pitchName}: {s.ivb.toFixed(1)} in of ride, {Math.abs(s.hb).toFixed(1)} in of run.
        </p>

        {comparison && (
          <p className="hr2-sm" style={{ color: MUTE }}>
            {comparison.text} {comparison.pct}% of {s.nLeague} pitchers who threw it 100+ times.
          </p>
        )}

        <p className="hr2-sm" style={{ color: MUTE, fontVariantNumeric: 'tabular-nums' }}>
          {s.n.toLocaleString('en-US')} pitches
          {missRate != null ? `, hitters missed ${missRate}% of ${s.swings.toLocaleString('en-US')} swings.` : '.'}
        </p>

        <div className="hr2-shape-jump">
          <div className="hr2-shape-selects">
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
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px 18px', alignItems: 'center' }}>
            <Link href={customLabHref} style={{ fontSize: 15, fontWeight: 800, color: ACCENT_TEXT, textDecoration: 'none' }}>
              Open {level.code} {pitchCode} map →
            </Link>
            <Link href={pitcherLabHref} style={{ fontSize: 15, fontWeight: 700, color: INK, textDecoration: 'underline', textUnderlineOffset: 3 }}>
              Inspect {s.name.split(' ').slice(-1)[0]}
            </Link>
          </div>
        </div>
      </div>
    </div>
  )
}
