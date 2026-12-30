'use client'

// src/components/lab-profile/SimilarSpiderWheel.tsx
//
// 8-Axis DNA Spider Wheel comparing Target (orange) vs Selected MLB Comp (cobalt) across
// outcome and physical traits: K%, Whiff%, Chase%, Ground-ball%, Control (low BB%),
// Soft contact (low Hard-Hit%), Velocity, and Arm slot (MLB 0-99 percentiles).
// Smoothly morphs via rAF when switching comps. Also exports static `SpiderWheelSvg`
// (zero hooks) for the 1080x1350 PNG graphic.

import { useEffect, useRef, useState } from 'react'
import { C, SANS } from '@/components/team/ui'
import type { SpiderAxisKey, SpiderProfile } from '@/lib/similar-pitchers/profiles'

const ORANGE = '#FF5722'
const ORANGE_TEXT = '#C83B0E'
const COMP_BLUE = '#2F6DB5'

export type AxisSpec = {
  key: SpiderAxisKey
  label: string
  short: string
  fmt: (p: SpiderProfile | null | undefined) => string
  rawNum: (p: SpiderProfile | null | undefined) => number | null
  unit: string
  invertDelta?: boolean
}

export const SPIDER_AXES: AxisSpec[] = [
  { key: 'k', label: 'Strikeout %', short: 'K%', fmt: p => (p?.raw.k != null ? `${p.raw.k.toFixed(1)}%` : '–'), rawNum: p => p?.raw.k ?? null, unit: '%' },
  { key: 'whiff', label: 'Whiff %', short: 'Whiff', fmt: p => (p?.raw.whiff != null ? `${p.raw.whiff.toFixed(1)}%` : '–'), rawNum: p => p?.raw.whiff ?? null, unit: '%' },
  { key: 'chase', label: 'Chase %', short: 'Chase', fmt: p => (p?.raw.chase != null ? `${p.raw.chase.toFixed(1)}%` : '–'), rawNum: p => p?.raw.chase ?? null, unit: '%' },
  { key: 'gb', label: 'Ground-ball %', short: 'GB%', fmt: p => (p?.raw.gb != null ? `${p.raw.gb.toFixed(0)}%` : '–'), rawNum: p => p?.raw.gb ?? null, unit: '%' },
  { key: 'control', label: 'Walk % (Control)', short: 'Control', fmt: p => (p?.raw.bb != null ? `${p.raw.bb.toFixed(1)}% BB` : '–'), rawNum: p => p?.raw.bb ?? null, unit: '%', invertDelta: true },
  { key: 'soft', label: 'Hard-hit % (Soft)', short: 'Soft contact', fmt: p => (p?.raw.hh != null ? `${p.raw.hh.toFixed(0)}% HH` : '–'), rawNum: p => p?.raw.hh ?? null, unit: '%', invertDelta: true },
  { key: 'velo', label: 'Velocity', short: 'Velo', fmt: p => (p?.raw.velo != null ? `${p.raw.velo.toFixed(1)}` : '–'), rawNum: p => p?.raw.velo ?? null, unit: ' mph' },
  { key: 'slot', label: 'Arm slot', short: 'Slot', fmt: p => (p?.raw.slot != null ? `${Math.round(p.raw.slot)}°` : '–'), rawNum: p => p?.raw.slot ?? null, unit: '°' },
]

function valsOf(profile: SpiderProfile | null | undefined): (number | null)[] {
  return SPIDER_AXES.map(a => profile?.pct[a.key] ?? null)
}

function polyPoints(vals: (number | null)[], cx: number, cy: number, maxR: number): string {
  const n = SPIDER_AXES.length
  return vals
    .map((v, i) => {
      const ang = -Math.PI / 2 + (i / n) * Math.PI * 2
      const r = ((v ?? 50) / 100) * maxR
      return `${(cx + Math.cos(ang) * r).toFixed(1)},${(cy + Math.sin(ang) * r).toFixed(1)}`
    })
    .join(' ')
}

/** Static pure-SVG Spider Wheel (no hooks), shared by live interactive wrapper and PNG export. */
export function SpiderWheelSvg({
  targetVals,
  compVals,
  size = 340,
  targetLabel,
  compLabel,
  activeAxis,
  onSelectAxis,
}: {
  targetVals: (number | null)[]
  compVals: (number | null)[]
  size?: number
  targetLabel?: string
  compLabel?: string
  activeAxis?: SpiderAxisKey | null
  onSelectAxis?: (k: SpiderAxisKey | null) => void
}) {
  const W = 380
  const H = 340
  const cx = W / 2
  const cy = H / 2 + 2
  const maxR = 112
  const n = SPIDER_AXES.length

  const hasTargetPoly = targetVals.filter(v => v != null).length >= 3
  const hasCompPoly = compVals.filter(v => v != null).length >= 3

  const ringPoly = (pct: number) =>
    SPIDER_AXES.map((_, i) => {
      const ang = -Math.PI / 2 + (i / n) * Math.PI * 2
      const r = (pct / 100) * maxR
      return `${(cx + Math.cos(ang) * r).toFixed(1)},${(cy + Math.sin(ang) * r).toFixed(1)}`
    }).join(' ')

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      width="100%"
      style={{ maxWidth: size, display: 'block', margin: '0 auto', fontFamily: SANS }}
      role="img"
      aria-label={`Spider wheel comparing ${targetLabel ?? 'target'} and ${compLabel ?? 'comp'} across 8 traits`}
    >
      {/* Concentric web polygons (25, 50, 75, 100) */}
      {[25, 50, 75, 100].map(rPct => (
        <polygon
          key={rPct}
          points={ringPoly(rPct)}
          fill={rPct === 100 ? C.cream : 'none'}
          stroke={rPct === 50 ? C.stone : C.line}
          strokeWidth={rPct === 50 ? 1.4 : 1}
          strokeDasharray={rPct === 50 ? '4 3' : undefined}
        />
      ))}

      {/* Spokes & axis labels */}
      {SPIDER_AXES.map((axis, i) => {
        const ang = -Math.PI / 2 + (i / n) * Math.PI * 2
        const ex = cx + Math.cos(ang) * maxR
        const ey = cy + Math.sin(ang) * maxR
        const lx = cx + Math.cos(ang) * (maxR + 24)
        const ly = cy + Math.sin(ang) * (maxR + 20)
        const anchor = Math.abs(Math.cos(ang)) < 0.22 ? 'middle' : Math.cos(ang) > 0 ? 'start' : 'end'
        const isActive = activeAxis === axis.key
        const hasT = targetVals[i] != null
        return (
          <g
            key={axis.key}
            style={{ cursor: onSelectAxis ? 'pointer' : 'default' }}
            onClick={() => onSelectAxis?.(isActive ? null : axis.key)}
          >
            <line x1={cx} y1={cy} x2={ex} y2={ey} stroke={isActive ? ORANGE : C.lineStrong} strokeWidth={isActive ? 1.8 : 1} />
            <text
              x={lx}
              y={ly + 4}
              textAnchor={anchor}
              fontSize={11.5}
              fontWeight={isActive ? 800 : 700}
              fill={isActive ? ORANGE_TEXT : hasT ? C.ink : C.faint}
            >
              {axis.short}
            </text>
          </g>
        )
      })}

      {/* 50th percentile label */}
      <text x={cx + 4} y={cy - maxR * 0.5 + 3} fontSize={9} fontWeight={700} fill={C.faint}>
        50
      </text>

      {/* Comp polygon (cobalt) */}
      {hasCompPoly && (
        <polygon
          points={polyPoints(compVals, cx, cy, maxR)}
          fill={COMP_BLUE}
          fillOpacity={0.14}
          stroke={COMP_BLUE}
          strokeWidth={2.4}
          strokeLinejoin="round"
        />
      )}

      {/* Target polygon (orange) */}
      {hasTargetPoly && (
        <polygon
          points={polyPoints(targetVals, cx, cy, maxR)}
          fill={ORANGE}
          fillOpacity={0.2}
          stroke={ORANGE}
          strokeWidth={2.6}
          strokeLinejoin="round"
        />
      )}

      {/* Individual vertices */}
      {SPIDER_AXES.map((axis, i) => {
        const ang = -Math.PI / 2 + (i / n) * Math.PI * 2
        const tv = targetVals[i]
        const cv = compVals[i]
        const tr = tv != null ? (tv / 100) * maxR : null
        const cr = cv != null ? (cv / 100) * maxR : null
        return (
          <g key={`v-${axis.key}`}>
            {cr != null && (
              <circle
                cx={cx + Math.cos(ang) * cr}
                cy={cy + Math.sin(ang) * cr}
                r={4}
                fill={C.card}
                stroke={COMP_BLUE}
                strokeWidth={2.2}
              />
            )}
            {tr != null && (
              <circle
                cx={cx + Math.cos(ang) * tr}
                cy={cy + Math.sin(ang) * tr}
                r={4.5}
                fill={ORANGE}
                stroke={C.card}
                strokeWidth={1.6}
              />
            )}
          </g>
        )
      })}
    </svg>
  )
}

export default function SimilarSpiderWheel({
  target,
  comp,
  targetName,
  compName,
}: {
  target: SpiderProfile | null
  comp: SpiderProfile | null
  targetName: string
  compName: string
}) {
  const [activeAxis, setActiveAxis] = useState<SpiderAxisKey | null>(null)
  const targetVals = valsOf(target)
  const wantCompVals = valsOf(comp)

  // Smooth rAF morphing of the comp polygon when user taps a new pitcher
  const [animComp, setAnimComp] = useState<(number | null)[]>(wantCompVals)
  const curRef = useRef<(number | null)[]>(wantCompVals)

  useEffect(() => {
    const from = curRef.current
    const to = wantCompVals
    const reduced = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduced) {
      curRef.current = to
      setAnimComp(to)
      return
    }
    const dur = 360
    const t0 = performance.now()
    let raf = 0
    const tick = (now: number) => {
      const p = Math.min(1, (now - t0) / dur)
      const e = 1 - (1 - p) ** 3
      const next = to.map((tv, i) => {
        if (tv == null) return null
        const fv = from[i] ?? 50
        return fv + (tv - fv) * e
      })
      curRef.current = next
      setAnimComp(next)
      if (p < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [comp?.id])

  const lastT = targetName.split(' ').slice(-1)[0]
  const lastC = compName.split(' ').slice(-1)[0]

  return (
    <div style={{ fontFamily: SANS, fontVariantNumeric: 'tabular-nums' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 4, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', gap: 14, fontSize: 12, fontWeight: 700 }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: ORANGE_TEXT }}>
            <i style={{ width: 10, height: 10, borderRadius: 2, background: ORANGE, display: 'inline-block' }} />
            {lastT}
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: COMP_BLUE }}>
            <i style={{ width: 10, height: 10, borderRadius: 2, background: COMP_BLUE, display: 'inline-block' }} />
            {lastC}
          </span>
        </div>
        <span style={{ fontSize: 11, color: C.faint }}>MLB percentiles · dashed ring = 50th</span>
      </div>

      <SpiderWheelSvg
        targetVals={targetVals}
        compVals={animComp}
        size={360}
        targetLabel={lastT}
        compLabel={lastC}
        activeAxis={activeAxis}
        onSelectAxis={setActiveAxis}
      />

      {/* Compact delta strip (numbers only, zero prose) */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
          gap: 6,
          marginTop: 8,
        }}
      >
        {SPIDER_AXES.map(axis => {
          const a = axis.rawNum(target)
          const b = axis.rawNum(comp)
          const d = a != null && b != null ? a - b : null
          const on = activeAxis === axis.key
          return (
            <button
              key={axis.key}
              type="button"
              onClick={() => setActiveAxis(on ? null : axis.key)}
              style={{
                textAlign: 'left',
                font: 'inherit',
                cursor: 'pointer',
                background: on ? '#FFF5EF' : C.cream,
                border: `1px solid ${on ? ORANGE : C.line}`,
                borderRadius: 6,
                padding: '7px 8px',
                minWidth: 0,
              }}
            >
              <div style={{ fontSize: 10, fontWeight: 700, color: C.mute, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {axis.short}
              </div>
              <div style={{ fontSize: 13, fontWeight: 800, color: C.ink, marginTop: 2, whiteSpace: 'nowrap' }}>
                <span style={{ color: ORANGE_TEXT }}>{a != null ? (axis.key === 'slot' || axis.key === 'gb' || axis.key === 'soft' ? Math.round(a) : a.toFixed(1)) : '–'}</span>
                <span style={{ color: C.faint, fontWeight: 600 }}> / </span>
                <span style={{ color: COMP_BLUE }}>{b != null ? (axis.key === 'slot' || axis.key === 'gb' || axis.key === 'soft' ? Math.round(b) : b.toFixed(1)) : '–'}</span>
              </div>
              {d != null && (
                <div style={{ fontSize: 10.5, fontWeight: 700, color: Math.abs(d) < 0.4 ? C.faint : C.body, marginTop: 1 }}>
                  {d > 0 ? '+' : '−'}{Math.abs(d).toFixed(axis.key === 'slot' || axis.key === 'gb' ? 0 : 1)}{axis.unit}
                </div>
              )}
            </button>
          )
        })}
      </div>
    </div>
  )
}
