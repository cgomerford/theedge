'use client'

// src/components/lab-profile/SimilarConstellation.tsx
//
// Signature visual components for the Pitching Lab Similar Pitchers board:
//   1. SimilarConstellation  radial orbit map placing the target pitcher at center bullseye and
//      orbiting MLB comps by similarity distance and dominant physical pillar (Shape, Delivery,
//      Mix, Location), with tap/keyboard selection.
//   2. DnaMirrorBars         center-spine mirrored physics comparison (Target orange vs MLB Comp
//      cobalt) with exact physical deltas and separated MLB Whiff% results context.
//
// Plain data in; works on both desktop and 360px mobile touch viewports.

import { C, SANS } from '@/components/team/ui'
import { pitchColor, pitchLabel } from '@/lib/lab/pitch-meta'
import type { Comp, CompsData } from '@/lib/similar-pitchers/types'

const COMP_BLUE = '#2F6DB5'
const MATCH_GREEN = '#0F6E56'
const lastOf = (name: string | null | undefined) => (name ?? '').split(' ').slice(-1)[0] || 'Pitcher'
const f1 = (v: number | null | undefined) => (v == null ? '–' : v.toFixed(1))
const pct = (v: number | null | undefined) => (v == null ? '–' : `${Math.round(v * 100)}%`)
const deltaFmt = (a: number | null | undefined, b: number | null | undefined, unit: string, dec = 1) => {
  if (a == null || b == null) return '–'
  const d = a - b
  if (Math.abs(d) < 0.05) return `0.0 ${unit}`
  return `${d > 0 ? '+' : '−'}${Math.abs(d).toFixed(dec)} ${unit}`
}

type OrbitNode = {
  comp: Comp
  x: number
  y: number
  lx: number
  ly: number
  pillar: 'Shape' | 'Delivery' | 'Mix' | 'Location'
}

function dominantPillar(g: Comp['groups']): 'Shape' | 'Delivery' | 'Mix' | 'Location' {
  const entries: ['Shape' | 'Delivery' | 'Mix' | 'Location', number][] = [
    ['Shape', g.shape],
    ['Delivery', g.delivery],
    ['Mix', g.mix],
    ['Location', g.location],
  ]
  entries.sort((a, b) => a[1] - b[1])
  return entries[0][0]
}

function computeOrbit(
  comps: Comp[],
  cx: number,
  cy: number,
  minR: number,
  maxR: number,
  hiScore: number,
  loScore: number,
): OrbitNode[] {
  if (comps.length === 0) return []
  const span = Math.max(8, hiScore - loScore)
  // Place each comp along a directional vector pulled toward its closest physical pillars:
  // Shape = North (-pi/2), Delivery = East (0), Mix = South (+pi/2), Location = West (pi).
  const raw = comps.map((c, idx) => {
    const sClose = 1 / (c.groups.shape + 0.35)
    const dClose = 1 / (c.groups.delivery + 0.35)
    const mClose = 1 / (c.groups.mix + 0.35)
    const lClose = 1 / (c.groups.location + 0.35)
    const spread = ((idx % 2 === 0 ? 1 : -1) * (0.24 + idx * 0.17))
    const vx = dClose - lClose + Math.cos(idx * 2.399) * 0.28
    const vy = mClose - sClose + Math.sin(idx * 2.399) * 0.28
    const ang = Math.atan2(vy, vx) + spread * 0.32
    const norm = Math.max(0, Math.min(1, (hiScore - c.score) / span))
    const r = minR + norm * (maxR - minR)
    return {
      comp: c,
      x: cx + Math.cos(ang) * r,
      y: cy + Math.sin(ang) * r,
      lx: cx + Math.cos(ang) * r,
      ly: cy + Math.sin(ang) * r,
      pillar: dominantPillar(c.groups),
    }
  })

  // Gentle node-to-node separation so no two circles collide while preserving approximate radius
  for (let iter = 0; iter < 40; iter++) {
    for (let i = 0; i < raw.length; i++) {
      for (let j = i + 1; j < raw.length; j++) {
        const a = raw[i], b = raw[j]
        const dx = b.x - a.x, dy = b.y - a.y
        const dist = Math.hypot(dx, dy) || 0.01
        const minGap = 54
        if (dist < minGap) {
          const push = (minGap - dist) / 2
          const ux = dx / dist, uy = dy / dist
          a.x -= ux * push
          a.y -= uy * push
          b.x += ux * push
          b.y += uy * push
        }
      }
      // Keep outside target center and inside SVG bounds
      const a = raw[i]
      const d0 = Math.hypot(a.x - cx, a.y - cy) || 0.01
      if (d0 < minR) {
        a.x = cx + ((a.x - cx) / d0) * minR
        a.y = cy + ((a.y - cy) / d0) * minR
      }
      a.x = Math.max(54, Math.min(446, a.x))
      a.y = Math.max(42, Math.min(358, a.y))
    }
  }
  return raw
}

export function SimilarConstellation({
  data,
  selectedRank,
  onSelect,
}: {
  data: CompsData
  selectedRank: number
  onSelect: (rank: number) => void
}) {
  const W = 500, H = 400, cx = 250, cy = 200
  const scores = data.comps.map(c => c.score)
  const topS = scores.length ? Math.max(...scores) : 50
  const botS = scores.length ? Math.min(...scores) : 25
  const hiRing = Math.ceil((topS + 2) / 5) * 5
  const loRing = Math.max(10, Math.floor((botS - 2) / 5) * 5)
  const midRing = Math.round((hiRing + loRing) / 2)
  const nodes = computeOrbit(data.comps, cx, cy, 74, 154, hiRing, loRing)
  const targetLast = lastOf(data.target.name)

  return (
    <div style={{ fontFamily: SANS }}>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        width="100%"
        role="img"
        aria-label={`Similarity constellation placing ${data.target.name ?? 'pitcher'} at center with ${data.comps.length} MLB comps orbiting by physical closeness`}
        style={{ display: 'block', background: C.cream, border: `1px solid ${C.line}`, borderRadius: 6 }}
      >
        {/* Subtle quadrant axes */}
        <line x1={30} x2={W - 30} y1={cy} y2={cy} stroke={C.lineStrong} strokeWidth={1} strokeDasharray="3 4" />
        <line x1={cx} x2={cx} y1={28} y2={H - 28} stroke={C.lineStrong} strokeWidth={1} strokeDasharray="3 4" />

        {/* Concentric similarity rings calibrated to this pitcher's real score spread */}
        {[
          { r: 80, lbl: `${hiRing}` },
          { r: 120, lbl: `${midRing}` },
          { r: 160, lbl: `${loRing}` },
        ].map(ring => (
          <g key={ring.r}>
            <circle cx={cx} cy={cy} r={ring.r} fill="none" stroke={C.lineStrong} strokeWidth={1.1} />
            <text
              x={cx + ring.r - 4}
              y={cy - 6}
              textAnchor="end"
              fontSize={9.5}
              fontWeight={800}
              fill={C.faint}
            >
              {ring.lbl}
            </text>
          </g>
        ))}

        {/* Quadrant pillar anchors */}
        <text x={cx} y={18} textAnchor="middle" fontSize={10} fontWeight={800} letterSpacing="0.12em" fill={C.mute}>
          PITCH SHAPE
        </text>
        <text x={W - 14} y={cy - 8} textAnchor="end" fontSize={10} fontWeight={800} letterSpacing="0.12em" fill={C.mute}>
          DELIVERY
        </text>
        <text x={cx} y={H - 10} textAnchor="middle" fontSize={10} fontWeight={800} letterSpacing="0.12em" fill={C.mute}>
          ARSENAL MIX
        </text>
        <text x={14} y={cy - 8} textAnchor="start" fontSize={10} fontWeight={800} letterSpacing="0.12em" fill={C.mute}>
          LOCATION
        </text>

        {/* Tether lines from center to comps */}
        {nodes.map(n => {
          const active = n.comp.rank === selectedRank
          return (
            <line
              key={`tether-${n.comp.id}`}
              x1={cx}
              y1={cy}
              x2={n.x}
              y2={n.y}
              stroke={active ? COMP_BLUE : C.lineStrong}
              strokeWidth={active ? 2.4 : 1}
              strokeDasharray={active ? '5 3' : '2 3'}
              opacity={active ? 0.9 : 0.7}
            />
          )
        })}

        {/* Target center bullseye */}
        <circle cx={cx} cy={cy} r={34} fill="#FFF2EC" stroke={C.orange} strokeWidth={2.5} />
        <circle cx={cx} cy={cy} r={27} fill={C.card} stroke={C.orange} strokeWidth={1.2} />
        <text x={cx} y={cy - 3} textAnchor="middle" fontSize={11.5} fontWeight={800} fill={C.ink}>
          {targetLast.slice(0, 11)}
        </text>
        <text x={cx} y={cy + 11} textAnchor="middle" fontSize={9.5} fontWeight={800} fill={C.orangeText}>
          {data.partial ? data.level.toUpperCase() : 'TARGET'}
        </text>

        {/* Orbiting MLB comp nodes */}
        {nodes.map(n => {
          const active = n.comp.rank === selectedRank
          const last = lastOf(n.comp.name)
          const r = active ? 21 : n.comp.rank === 1 ? 18 : 15
          return (
            <g
              key={n.comp.id}
              role="button"
              tabIndex={0}
              aria-label={`Select comp #${n.comp.rank} ${n.comp.name ?? ''}, similarity ${Math.round(n.comp.score)}`}
              aria-pressed={active}
              onClick={() => onSelect(n.comp.rank)}
              onKeyDown={e => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  onSelect(n.comp.rank)
                }
              }}
              style={{ cursor: 'pointer', outline: 'none' }}
            >
              {/* Invisible 44px touch target */}
              <circle cx={n.x} cy={n.y} r={24} fill="transparent" />
              <circle
                cx={n.x}
                cy={n.y}
                r={r}
                fill={active ? COMP_BLUE : C.card}
                stroke={active ? C.ink : n.comp.rank === 1 ? C.orange : COMP_BLUE}
                strokeWidth={active ? 2.5 : 2}
              />
              <text
                x={n.x}
                y={n.y + 4}
                textAnchor="middle"
                fontSize={active ? 12.5 : 11}
                fontWeight={800}
                fill={active ? C.card : C.ink}
              >
                {Math.round(n.comp.score)}
              </text>
              <text
                x={n.x}
                y={n.y + r + 13}
                textAnchor="middle"
                fontSize={active ? 11.5 : 10.5}
                fontWeight={active ? 800 : 700}
                fill={active ? COMP_BLUE : C.ink}
                stroke={C.cream}
                strokeWidth={3.5}
                paintOrder="stroke"
              >
                #{n.comp.rank} {last}
              </text>
            </g>
          )
        })}
      </svg>
      <p style={{ margin: '8px 0 0', fontSize: 12, color: C.mute, lineHeight: 1.45 }}>
        Closer to the center means closer overall pitch physics. Quadrant position reflects each MLB comp&apos;s strongest matching pillar. Tap any node to inspect the head-to-head DNA below.
      </p>
    </div>
  )
}

export function DnaMirrorBars({
  targetName,
  comp,
  activePitch,
  onSelectPitch,
}: {
  targetName: string | null
  comp: Comp
  activePitch: string | null
  onSelectPitch: (pt: string | null) => void
}) {
  const targetLast = lastOf(targetName)
  const compLast = lastOf(comp.name)

  return (
    <div style={{ display: 'grid', gap: 10, fontFamily: SANS }}>
      {/* Legend strip */}
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8, fontSize: 12 }}>
        <div style={{ display: 'flex', gap: 14, alignItems: 'center', fontWeight: 700 }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: C.orangeText }}>
            <i style={{ width: 10, height: 10, borderRadius: 2, background: C.orange, display: 'inline-block' }} />
            {targetLast} (target)
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: COMP_BLUE }}>
            <i style={{ width: 10, height: 10, borderRadius: 2, background: COMP_BLUE, display: 'inline-block' }} />
            {compLast} (MLB comp)
          </span>
        </div>
        <span style={{ fontSize: 11, color: C.faint }}>Tap a pitch row to highlight its vector on the movement map</span>
      </div>

      {/* Pitch-by-pitch butterfly mirror rows */}
      <div style={{ display: 'grid', gap: 8 }}>
        {comp.lines.map(l => {
          const isSelected = activePitch === l.type
          const c = l.theirs
          const m = l.mine
          const uTarget = Math.min(1, l.usage)
          const uComp = Math.min(1, l.theirUsage ?? 0)
          const closeVelo = m.velo != null && c?.velo != null && Math.abs(m.velo - c.velo) <= 1.2
          const closeMove =
            m.ivb != null &&
            c?.ivb != null &&
            m.hb != null &&
            c?.hb != null &&
            Math.abs(m.ivb - c.ivb) <= 2.2 &&
            Math.abs(m.hb - c.hb) <= 2.2

          return (
            <button
              key={l.type}
              type="button"
              aria-pressed={isSelected}
              onClick={() => onSelectPitch(isSelected ? null : l.type)}
              style={{
                width: '100%',
                textAlign: 'left',
                font: 'inherit',
                cursor: 'pointer',
                background: isSelected ? '#FFF5EF' : C.card,
                border: `1px solid ${isSelected ? C.orange : C.line}`,
                borderTop: `3px solid ${pitchColor(l.type)}`,
                borderRadius: 6,
                padding: '10px 12px',
                display: 'grid',
                gap: 8,
              }}
            >
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <b style={{ fontSize: 14, color: C.ink }}>{pitchLabel(l.type)}</b>
                  <span style={{ fontSize: 12, color: C.mute }}>
                    Mix {pct(l.usage)} vs {c ? pct(l.theirUsage) : 'not thrown'}
                  </span>
                </div>
                {c ? (
                  <div style={{ display: 'flex', gap: 10, fontSize: 11.5, fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
                    <span style={{ color: closeVelo ? MATCH_GREEN : C.body }}>
                      Velo Δ {deltaFmt(m.velo, c.velo, 'mph')}
                    </span>
                    <span style={{ color: closeMove ? MATCH_GREEN : C.body }}>
                      IVB Δ {deltaFmt(m.ivb, c.ivb, '"')}
                    </span>
                    <span style={{ color: closeMove ? MATCH_GREEN : C.body }}>
                      HB Δ {deltaFmt(m.hb, c.hb, '"')}
                    </span>
                  </div>
                ) : (
                  <span style={{ fontSize: 11.5, color: C.faint }}>{compLast} does not throw this pitch</span>
                )}
              </div>

              {/* Center-spine mirrored usage bar */}
              <div style={{ display: 'grid', gridTemplateColumns: '42px 1fr 2px 1fr 42px', alignItems: 'center', gap: 6 }}>
                <span style={{ fontSize: 11.5, fontWeight: 800, color: C.orangeText, textAlign: 'right' }}>{pct(l.usage)}</span>
                <div style={{ height: 8, background: C.sand, borderRadius: 2, display: 'flex', justifyContent: 'flex-end', overflow: 'hidden' }}>
                  <div style={{ width: `${Math.max(4, uTarget * 100)}%`, background: C.orange }} />
                </div>
                <div style={{ height: 14, background: C.ink }} />
                <div style={{ height: 8, background: C.sand, borderRadius: 2, display: 'flex', justifyContent: 'flex-start', overflow: 'hidden' }}>
                  {c && <div style={{ width: `${Math.max(4, uComp * 100)}%`, background: COMP_BLUE }} />}
                </div>
                <span style={{ fontSize: 11.5, fontWeight: 800, color: COMP_BLUE, textAlign: 'left' }}>{c ? pct(l.theirUsage) : '–'}</span>
              </div>

              {/* Physics + separated Results Context */}
              {c && (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(112px, 1fr))', gap: 6, paddingTop: 6, borderTop: `1px solid ${C.soft}`, fontSize: 12 }}>
                  <div>
                    <span style={{ display: 'block', fontSize: 10, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: C.faint }}>Velocity</span>
                    <b style={{ color: C.orangeText }}>{f1(m.velo)}</b> <span style={{ color: C.faint }}>vs</span> <b style={{ color: COMP_BLUE }}>{f1(c.velo)}</b> <span style={{ color: C.mute }}>mph</span>
                  </div>
                  <div>
                    <span style={{ display: 'block', fontSize: 10, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: C.faint }}>Ride (IVB)</span>
                    <b style={{ color: C.orangeText }}>{f1(m.ivb)}</b> <span style={{ color: C.faint }}>vs</span> <b style={{ color: COMP_BLUE }}>{f1(c.ivb)}</b> <span style={{ color: C.mute }}>in</span>
                  </div>
                  <div>
                    <span style={{ display: 'block', fontSize: 10, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: C.faint }}>Run (HB)</span>
                    <b style={{ color: C.orangeText }}>{f1(m.hb)}</b> <span style={{ color: C.faint }}>vs</span> <b style={{ color: COMP_BLUE }}>{f1(c.hb)}</b> <span style={{ color: C.mute }}>in</span>
                  </div>
                  <div>
                    <span style={{ display: 'block', fontSize: 10, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: C.faint }}>In Zone</span>
                    <b style={{ color: C.orangeText }}>{pct(m.zone)}</b> <span style={{ color: C.faint }}>vs</span> <b style={{ color: COMP_BLUE }}>{pct(c.zone)}</b>
                  </div>
                  <div style={{ background: C.soft, borderRadius: 4, padding: '2px 6px' }}>
                    <span style={{ display: 'block', fontSize: 9.5, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: C.faint }}>Whiff (context)</span>
                    <span style={{ fontWeight: 700, color: C.body }}>{pct(m.whiff)}</span> <span style={{ color: C.faint }}>vs</span> <span style={{ fontWeight: 700, color: C.ink }}>{pct(c.whiff)}</span>
                  </div>
                </div>
              )}
            </button>
          )
        })}
      </div>
    </div>
  )
}
