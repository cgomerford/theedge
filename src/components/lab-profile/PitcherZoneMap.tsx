'use client'

// src/components/lab-profile/PitcherZoneMap.tsx
//
// Editorial catcher's-view plate visualization for the Pitching Lab Sequencing Studio:
//   1. 17-Zone Grid ("9 inside + full 8-region outer ring") via zones17.ts
//   2. Pitch Clusters (1-sigma covariance ellipses + centroid markers per pitch type)
//   3. Pitch Plot + Heat (smoothed 2D density heatmap + clickable pitch dots)

import { useMemo, useState } from 'react'
import { C } from '@/components/team/ui'
import { pitchColor, pitchLabel } from '@/lib/lab/pitch-meta'
import {
  INNER,
  LAYOUT,
  ZONES17,
  inStrikeZone,
  zoneName,
  zoneOf,
  type Zone17,
} from '@/lib/pitching-lab/zones17'
import type { SeqPitchRow } from '@/lib/lab-profile/pitcher-sequencing'

export type ZoneMetric = 'xwoba' | 'usage' | 'swing' | 'whiff' | 'hard'
type MapMode = 'grid17' | 'clusters' | 'scatter'

const SWING_DESC = new Set([
  'swinging_strike',
  'swinging_strike_blocked',
  'foul',
  'foul_tip',
  'hit_into_play',
  'foul_bunt',
  'missed_bunt',
])
const WHIFF_DESC = new Set(['swinging_strike', 'swinging_strike_blocked', 'foul_tip'])

const isSwing = (d: string) => SWING_DESC.has(d)
const isWhiff = (d: string) => WHIFF_DESC.has(d)
const isBip = (d: string) => d === 'hit_into_play'

const f3 = (v: number | null) => (v == null ? '-' : v.toFixed(3).replace(/^0/, ''))
const f1 = (v: number | null) => (v == null ? '-' : v.toFixed(1))
const pc = (v: number | null, d = 0) => (v == null ? '-' : `${(v * 100).toFixed(d)}%`)

type CellStats = {
  z: Zone17
  n: number
  usage: number
  swings: number
  whiffs: number
  bip: number
  evSum: number
  evN: number
  hard: number
  wobaSum: number
  xwobaSum: number
  den: number
  byType: [string, number][]
  swingPct: number | null
  whiffPct: number | null
  xwoba: number | null
  woba: number | null
  avgEv: number | null
  hardPct: number | null
}

export type PitchCluster = {
  code: string
  n: number
  mx: number
  mz: number
  rx: number
  rz: number
  angleDeg: number
  spreadIn: number
  xwoba: number | null
  whiffPct: number | null
  zoneLabel: string
}

/** Compute 1-sigma 2D covariance ellipse (in feet) + centroid for a set of pitches. */
export function computePitchCluster(
  code: string,
  ps: SeqPitchRow[],
  throws: 'L' | 'R',
  stand: 'L' | 'R' | null,
): PitchCluster | null {
  const valid = ps.filter(p => Number.isFinite(p.x) && Number.isFinite(p.pz))
  if (valid.length < 3) return null
  let sx = 0
  let sz = 0
  let swings = 0
  let whiffs = 0
  let xwSum = 0
  let den = 0
  for (const p of valid) {
    sx += p.x
    sz += p.pz
    if (isSwing(p.desc)) swings++
    if (isWhiff(p.desc)) whiffs++
    if (p.den > 0) {
      den += p.den
      const xw = p.xwoba ?? p.woba
      if (xw != null) xwSum += xw * p.den
    }
  }
  const n = valid.length
  const mx = sx / n
  const mz = sz / n
  let vxx = 0
  let vzz = 0
  let vxz = 0
  for (const p of valid) {
    const dx = p.x - mx
    const dz = p.pz - mz
    vxx += dx * dx
    vzz += dz * dz
    vxz += dx * dz
  }
  vxx /= n
  vzz /= n
  vxz /= n
  // Eigenvalues of 2x2 symmetric covariance matrix (note SVG y is inverted so negate vxz for angle)
  const tr = vxx + vzz
  const det = Math.sqrt(Math.max(0, (vxx - vzz) * (vxx - vzz) + 4 * vxz * vxz))
  const l1 = Math.max(0.02, (tr + det) / 2)
  const l2 = Math.max(0.02, (tr - det) / 2)
  const rx = Math.min(1.35, Math.sqrt(l1))
  const rz = Math.min(1.35, Math.sqrt(l2))
  // Angle in SVG coordinates (+x right, +y down -> dz inverted)
  const angleRad = 0.5 * Math.atan2(-2 * vxz, vxx - vzz)
  const angleDeg = (angleRad * 180) / Math.PI
  const spreadIn = Math.sqrt((vxx + vzz) / 2) * 12
  const cz = zoneOf(mx, mz)
  return {
    code,
    n,
    mx,
    mz,
    rx,
    rz,
    angleDeg,
    spreadIn,
    xwoba: den >= 1 ? xwSum / den : null,
    whiffPct: swings ? whiffs / swings : null,
    zoneLabel: cz ? zoneName(cz, throws, stand) : 'Outside zone',
  }
}

function emptyCell(z: Zone17) {
  return {
    z,
    n: 0,
    swings: 0,
    whiffs: 0,
    bip: 0,
    evSum: 0,
    evN: 0,
    hard: 0,
    wobaSum: 0,
    xwobaSum: 0,
    den: 0,
    types: new Map<string, number>(),
  }
}

function cellTone(metric: ZoneMetric, val: number | null, lowSample: boolean, inside: boolean): { bg: string; fg: string } {
  if (val == null || lowSample) {
    return { bg: inside ? C.card : '#F6F3EC', fg: C.faint }
  }
  if (metric === 'usage') {
    if (val >= 0.12) return { bg: '#FCDCD1', fg: '#9A2E0B' }
    if (val >= 0.08) return { bg: '#FDECE6', fg: C.ink }
    if (val >= 0.04) return { bg: '#FFF6F2', fg: C.ink }
    return { bg: inside ? C.card : '#F6F3EC', fg: C.body }
  }
  let t = 0
  if (metric === 'xwoba') t = (val - 0.315) / 0.14
  else if (metric === 'swing') t = (val - (inside ? 0.65 : 0.3)) / 0.22
  else if (metric === 'whiff') t = (0.24 - val) / 0.16
  else if (metric === 'hard') t = (val - 0.38) / 0.22

  if (t >= 0.65) return { bg: '#FBD5C8', fg: '#9A2E0B' }
  if (t >= 0.22) return { bg: '#FDEBE4', fg: '#B8390F' }
  if (t <= -0.65) return { bg: '#D6E6FA', fg: '#154488' }
  if (t <= -0.22) return { bg: '#EAF2FC', fg: '#1E54A3' }
  return { bg: inside ? C.card : '#F6F3EC', fg: C.ink }
}

const RING_SHORT: Record<Zone17, string> = {
  ut: 'Up-L',
  u: 'Above',
  uf: 'Up-R',
  t: 'Off L',
  f: 'Off R',
  dt: 'Low-L',
  d: 'Below',
  df: 'Low-R',
  z1: '1',
  z2: '2',
  z3: '3',
  z4: '4',
  z5: '5',
  z6: '6',
  z7: '7',
  z8: '8',
  z9: '9',
}

function prettyDesc(d: string): string {
  if (d === 'called_strike') return 'Called Str'
  if (d === 'swinging_strike' || d === 'swinging_strike_blocked') return 'Swinging'
  if (d === 'foul_tip') return 'Foul Tip'
  if (d === 'hit_into_play') return 'In Play'
  return d.replace(/_/g, ' ').replace(/\b\w/g, m => m.toUpperCase())
}

function prettyRes(r: string): string {
  return r ? r.replace(/_/g, ' ').replace(/\b\w/g, m => m.toUpperCase()) : ''
}

export default function PitcherZoneMap({
  pitches,
  throws,
  stand,
  focusCount,
  arsenal,
  pitchNames,
  zonePitch,
  onZonePitchChange,
  prevPitchMap,
}: {
  pitches: SeqPitchRow[]
  throws: 'L' | 'R'
  stand: 'all' | 'R' | 'L'
  focusCount: string
  arsenal: { t: string; name: string }[]
  pitchNames: Record<string, string>
  zonePitch: string
  onZonePitchChange: (code: string) => void
  prevPitchMap: Map<string, string>
}) {
  const [mode, setMode] = useState<MapMode>('grid17')
  const [metric, setMetric] = useState<ZoneMetric>('xwoba')
  const [activeZone, setActiveZone] = useState<Zone17>('z5')
  const [selectedPitchKey, setSelectedPitchKey] = useState<string | null>(null)
  const [activeCluster, setActiveCluster] = useState<string | null>(null)

  const pNameOf = (code: string) => pitchNames[code] ?? pitchLabel(code)
  const standParam = stand === 'all' ? null : stand

  const cells = useMemo(() => {
    const raw = new Map<Zone17, ReturnType<typeof emptyCell>>()
    for (const z of ZONES17) raw.set(z, emptyCell(z))
    for (const p of pitches) {
      const z = zoneOf(p.x, p.pz)
      if (!z) continue
      const c = raw.get(z)!
      c.n++
      c.types.set(p.t, (c.types.get(p.t) ?? 0) + 1)
      if (isSwing(p.desc)) c.swings++
      if (isWhiff(p.desc)) c.whiffs++
      if (isBip(p.desc)) {
        c.bip++
        if (p.ev != null) {
          c.evSum += p.ev
          c.evN++
          if (p.ev >= 95) c.hard++
        }
      }
      if (p.den > 0) {
        c.den += p.den
        if (p.woba != null) c.wobaSum += p.woba * p.den
        const xw = p.xwoba ?? p.woba
        if (xw != null) c.xwobaSum += xw * p.den
      }
    }
    const total = pitches.length
    const out = new Map<Zone17, CellStats>()
    for (const [z, c] of raw) {
      const byType = [...c.types.entries()].sort((a, b) => b[1] - a[1])
      out.set(z, {
        z,
        n: c.n,
        usage: total ? c.n / total : 0,
        swings: c.swings,
        whiffs: c.whiffs,
        bip: c.bip,
        evSum: c.evSum,
        evN: c.evN,
        hard: c.hard,
        wobaSum: c.wobaSum,
        xwobaSum: c.xwobaSum,
        den: c.den,
        byType,
        swingPct: c.n ? c.swings / c.n : null,
        whiffPct: c.swings ? c.whiffs / c.swings : null,
        xwoba: c.den >= 1 ? c.xwobaSum / c.den : null,
        woba: c.den >= 1 ? c.wobaSum / c.den : null,
        avgEv: c.evN ? c.evSum / c.evN : null,
        hardPct: c.evN ? c.hard / c.evN : null,
      })
    }
    return out
  }, [pitches])

  // Pitch location clusters (1-sigma ellipses per pitch type)
  const clusters = useMemo(() => {
    const byType = new Map<string, SeqPitchRow[]>()
    for (const p of pitches) {
      let arr = byType.get(p.t)
      if (!arr) {
        arr = []
        byType.set(p.t, arr)
      }
      arr.push(p)
    }
    const list: PitchCluster[] = []
    for (const [code, arr] of byType) {
      const cl = computePitchCluster(code, arr, throws, standParam)
      if (cl) list.push(cl)
    }
    return list.sort((a, b) => b.n - a.n)
  }, [pitches, throws, standParam])

  const heatRects = useMemo(() => {
    if (mode !== 'scatter' || pitches.length < 3) return []
    const xMin = -1.9, xMax = 1.9, zMin = 0.5, zMax = 4.5
    const cols = 30, rows = 30
    const dx = (xMax - xMin) / cols
    const dz = (zMax - zMin) / rows
    const sig = 0.24
    const grid = new Float32Array(cols * rows)
    for (const p of pitches) {
      const cx = Math.floor((p.x - xMin) / dx)
      const rz = Math.floor((zMax - p.pz) / dz)
      for (let r = Math.max(0, rz - 4); r <= Math.min(rows - 1, rz + 4); r++) {
        for (let c = Math.max(0, cx - 4); c <= Math.min(cols - 1, cx + 4); c++) {
          const px = xMin + (c + 0.5) * dx - p.x
          const pz = zMax - (r + 0.5) * dz - p.pz
          grid[r * cols + c] += Math.exp(-(px * px + pz * pz) / (2 * sig * sig))
        }
      }
    }
    let peak = 0
    for (let i = 0; i < grid.length; i++) if (grid[i] > peak) peak = grid[i]
    if (!peak) return []
    const rects: { x: number; y: number; w: number; h: number; op: number }[] = []
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const v = grid[r * cols + c] / peak
        if (v < 0.14) continue
        rects.push({
          x: xMin + c * dx,
          y: zMax - (r + 1) * dz,
          w: dx + 0.01,
          h: dz + 0.01,
          op: Math.min(0.42, Math.pow(v, 1.15) * 0.44),
        })
      }
    }
    return rects
  }, [mode, pitches])

  const leftEdgeLabel =
    stand === 'R' ? 'RHH · IN' : stand === 'L' ? 'AWAY' : throws === 'R' ? '3B · ARM' : '3B · GLOVE'
  const rightEdgeLabel =
    stand === 'R' ? 'AWAY' : stand === 'L' ? 'LHH · IN' : throws === 'R' ? '1B · GLOVE' : '1B · ARM'

  const activeStats = cells.get(activeZone) ?? cells.get('z5')!
  const activeTitle = zoneName(activeZone, throws, standParam)
  const selectedClusterObj = clusters.find(c => c.code === activeCluster) ?? clusters[0] ?? null

  const pickedPitch = useMemo(() => {
    if (!selectedPitchKey) return null
    return pitches.find(p => `${p.g}:${p.a}:${p.n}` === selectedPitchKey) ?? null
  }, [pitches, selectedPitchKey])

  const sx = (x: number) => ((x + 2.0) / 4.0) * 280
  const sy = (z: number) => ((4.6 - z) / 4.2) * 290
  const pxScaleX = 280 / 4.0
  const pxScaleZ = 290 / 4.2

  const renderMetricVal = (c: CellStats) => {
    if (metric === 'xwoba') return { v: c.xwoba, txt: f3(c.xwoba), low: c.den < 3 }
    if (metric === 'usage') return { v: c.usage, txt: pc(c.usage), low: c.n < 1 }
    if (metric === 'swing') return { v: c.swingPct, txt: pc(c.swingPct), low: c.n < 5 }
    if (metric === 'whiff') return { v: c.whiffPct, txt: pc(c.whiffPct), low: c.swings < 4 }
    return { v: c.hardPct, txt: pc(c.hardPct), low: c.evN < 3 }
  }

  return (
    <div className="pzm">
      <style>{CSS}</style>

      <div className="pzm-top">
        <div>
          <div className="pzm-kick">
            {focusCount === 'all' ? 'All counts' : `Count ${focusCount}`} · {pitches.length.toLocaleString('en-US')} pitches
          </div>
          <div className="pzm-title">
            {mode === 'clusters' ? 'Pitch Location Clusters' : mode === 'scatter' ? 'Pitch Plot & Density' : '17-Zone Plate Map'}
          </div>
        </div>
        <select
          aria-label="Filter zone map by pitch type"
          className="pzm-sel"
          value={zonePitch}
          onChange={e => onZonePitchChange(e.target.value)}
        >
          <option value="all">All pitches</option>
          {arsenal.map(a => (
            <option key={a.t} value={a.t}>
              {a.name}
            </option>
          ))}
        </select>
      </div>

      {/* Mode & Metric controls */}
      <div className="pzm-controls">
        <div className="pzm-tray" role="group" aria-label="Zone map display">
          <button type="button" aria-pressed={mode === 'grid17'} onClick={() => setMode('grid17')}>
            17-Zone
          </button>
          <button type="button" aria-pressed={mode === 'clusters'} onClick={() => setMode('clusters')}>
            Pitch Clusters
          </button>
          <button type="button" aria-pressed={mode === 'scatter'} onClick={() => setMode('scatter')}>
            Plot + Heat
          </button>
        </div>

        {mode === 'grid17' && (
          <div className="pzm-tray sm" role="group" aria-label="Zone metric">
            {(
              [
                ['xwoba', 'xwOBA'],
                ['usage', 'Usage'],
                ['swing', 'Swing%'],
                ['whiff', 'Whiff%'],
                ['hard', 'Hard%'],
              ] as const
            ).map(([k, lbl]) => (
              <button key={k} type="button" aria-pressed={metric === k} onClick={() => setMetric(k)}>
                {lbl}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Side orientation rail */}
      <div className="pzm-sides">
        <span>← {leftEdgeLabel}</span>
        <span>CATCHER&apos;S VIEW</span>
        <span>{rightEdgeLabel} →</span>
      </div>

      {mode === 'grid17' ? (
        <div className="pzm-grid-wrap">
          <div className="pzm-grid17">
            {ZONES17.map(z => {
              const l = LAYOUT[z]
              const c = cells.get(z)!
              const inside = inStrikeZone(z)
              const { v, txt, low } = renderMetricVal(c)
              const tone = cellTone(metric, v, low, inside)
              const isInnerTop = z === 'z1' || z === 'z2' || z === 'z3'
              const isInnerBot = z === 'z7' || z === 'z8' || z === 'z9'
              const isInnerLeft = z === 'z1' || z === 'z4' || z === 'z7'
              const isInnerRight = z === 'z3' || z === 'z6' || z === 'z9'
              const borderStyle = inside
                ? {
                    borderTop: isInnerTop ? `2px solid ${C.ink}` : `1px solid ${C.lineStrong}`,
                    borderBottom: isInnerBot ? `2px solid ${C.ink}` : `1px solid ${C.lineStrong}`,
                    borderLeft: isInnerLeft ? `2px solid ${C.ink}` : `1px solid ${C.lineStrong}`,
                    borderRight: isInnerRight ? `2px solid ${C.ink}` : `1px solid ${C.lineStrong}`,
                  }
                : undefined

              return (
                <button
                  key={z}
                  type="button"
                  className={`pzm-cell ${inside ? 'in' : 'out'}${activeZone === z ? ' on' : ''}`}
                  style={{
                    gridColumn: `${l.c + 1} / span ${l.w}`,
                    gridRow: `${l.r + 1} / span ${l.h}`,
                    background: tone.bg,
                    ...borderStyle,
                  }}
                  onClick={() => setActiveZone(z)}
                  title={zoneName(z, throws, standParam)}
                >
                  {!inside && <small>{RING_SHORT[z]}</small>}
                  <b style={{ color: tone.fg }}>{txt}</b>
                  <span>{c.n}p</span>
                </button>
              )
            })}
          </div>
          <svg viewBox="0 0 120 20" className="pzm-plate" aria-hidden="true">
            <polygon points="30,2 90,2 90,9 60,18 30,9" fill={C.card} stroke={C.lineStrong} strokeWidth="1.4" />
          </svg>
          <div className="pzm-legend">
            <span className="pzm-leg-item">
              <i style={{ background: '#D6E6FA' }} /> Pitcher edge
            </span>
            <span className="pzm-leg-item">
              <i style={{ background: '#FBD5C8' }} /> Hitter damage
            </span>
          </div>
        </div>
      ) : mode === 'clusters' ? (
        <div className="pzm-scatter-wrap">
          <svg viewBox="0 0 280 306" className="pzm-svg" role="img" aria-label="Pitch location cluster ellipses by pitch type">
            <rect x="0" y="0" width="280" height="290" fill={C.card} stroke={C.line} strokeWidth="1" rx="4" />
            {/* Strike zone thirds & border */}
            {[-0.277, 0.277].map(xv => (
              <line key={xv} x1={sx(xv)} y1={sy(3.5)} x2={sx(xv)} y2={sy(1.5)} stroke={C.ink} strokeOpacity="0.16" strokeWidth="0.7" />
            ))}
            {[2.167, 2.833].map(zv => (
              <line key={zv} x1={sx(-0.83)} y1={sy(zv)} x2={sx(0.83)} y2={sy(zv)} stroke={C.ink} strokeOpacity="0.16" strokeWidth="0.7" />
            ))}
            <rect
              x={sx(-0.83)}
              y={sy(3.5)}
              width={sx(0.83) - sx(-0.83)}
              height={sy(1.5) - sy(3.5)}
              fill="none"
              stroke={C.ink}
              strokeWidth="1.6"
            />
            {/* Faint dots for active cluster (or all pitches when none focused) */}
            {pitches
              .filter(p => !activeCluster || p.t === activeCluster)
              .slice(-500)
              .map(p => (
                <circle
                  key={`${p.g}:${p.a}:${p.n}`}
                  cx={Math.max(5, Math.min(275, sx(p.x)))}
                  cy={Math.max(5, Math.min(285, sy(p.pz)))}
                  r="2.2"
                  fill={pitchColor(p.t)}
                  fillOpacity={activeCluster === p.t ? 0.42 : 0.16}
                />
              ))}
            {/* 1-sigma covariance cluster ellipses & centroids */}
            {clusters.map(cl => {
              const cx = sx(cl.mx)
              const cy = sy(cl.mz)
              const col = pitchColor(cl.code)
              const dim = activeCluster != null && activeCluster !== cl.code
              return (
                <g
                  key={cl.code}
                  style={{ cursor: 'pointer' }}
                  opacity={dim ? 0.28 : 1}
                  onClick={() => setActiveCluster(activeCluster === cl.code ? null : cl.code)}
                >
                  <ellipse
                    cx={cx}
                    cy={cy}
                    rx={cl.rx * pxScaleX}
                    ry={cl.rz * pxScaleZ}
                    transform={`rotate(${cl.angleDeg.toFixed(1)} ${cx.toFixed(1)} ${cy.toFixed(1)})`}
                    fill={col}
                    fillOpacity={activeCluster === cl.code ? 0.24 : 0.14}
                    stroke={col}
                    strokeWidth={activeCluster === cl.code ? 2.2 : 1.5}
                  />
                  <circle cx={cx} cy={cy} r="5.5" fill={col} stroke="#fff" strokeWidth="1.5" />
                  <text
                    x={cx}
                    y={cy - 9}
                    textAnchor="middle"
                    fontSize="10"
                    fontWeight="800"
                    fill={C.ink}
                    stroke="#fff"
                    strokeWidth="2.4"
                    paintOrder="stroke"
                  >
                    {cl.code}
                  </text>
                </g>
              )
            })}
            <polygon
              points={`${sx(-0.71)},292 ${sx(0.71)},292 ${sx(0.71)},298 140,304 ${sx(-0.71)},298`}
              fill={C.card}
              stroke={C.lineStrong}
              strokeWidth="1.2"
            />
          </svg>
          <div className="pzm-legend">
            <span>Ellipses show 1-sigma pitch location clusters</span>
            <span>Tap a cluster to isolate</span>
          </div>
        </div>
      ) : (
        <div className="pzm-scatter-wrap">
          <svg viewBox="0 0 280 306" className="pzm-svg" role="img" aria-label="Pitch location scatter and density">
            <rect x="0" y="0" width="280" height="290" fill={C.card} stroke={C.line} strokeWidth="1" rx="4" />
            {heatRects.map((hr, i) => (
              <rect
                key={i}
                x={sx(hr.x)}
                y={sy(hr.y + hr.h)}
                width={(hr.w / 4.0) * 280}
                height={(hr.h / 4.2) * 290}
                fill={C.orange}
                fillOpacity={hr.op}
              />
            ))}
            <rect
              x={sx(-1.1)}
              y={sy(3.75)}
              width={sx(1.1) - sx(-1.1)}
              height={sy(1.25) - sy(3.75)}
              fill="none"
              stroke={C.lineStrong}
              strokeDasharray="3 3"
              strokeWidth="0.9"
            />
            {[-0.277, 0.277].map(xv => (
              <line key={xv} x1={sx(xv)} y1={sy(3.5)} x2={sx(xv)} y2={sy(1.5)} stroke={C.ink} strokeOpacity="0.18" strokeWidth="0.7" />
            ))}
            {[2.167, 2.833].map(zv => (
              <line key={zv} x1={sx(-0.83)} y1={sy(zv)} x2={sx(0.83)} y2={sy(zv)} stroke={C.ink} strokeOpacity="0.18" strokeWidth="0.7" />
            ))}
            <rect
              x={sx(-0.83)}
              y={sy(3.5)}
              width={sx(0.83) - sx(-0.83)}
              height={sy(1.5) - sy(3.5)}
              fill="none"
              stroke={C.ink}
              strokeWidth="1.6"
            />
            {pitches.slice(-900).map(p => {
              const key = `${p.g}:${p.a}:${p.n}`
              const cx = Math.max(6, Math.min(274, sx(p.x)))
              const cy = Math.max(6, Math.min(284, sy(p.pz)))
              const loud = p.ev != null && p.ev >= 95
              const isSel = selectedPitchKey === key
              return (
                <circle
                  key={key}
                  cx={cx}
                  cy={cy}
                  r={isSel ? 6.2 : loud ? 4.6 : 3.3}
                  fill={pitchColor(p.t)}
                  fillOpacity={isSel ? 1 : 0.84}
                  stroke={isSel ? C.ink : loud ? C.ink : '#fff'}
                  strokeWidth={isSel ? 1.8 : loud ? 1.15 : 0.5}
                  style={{ cursor: 'pointer' }}
                  onClick={() => setSelectedPitchKey(key)}
                />
              )
            })}
            <polygon
              points={`${sx(-0.71)},292 ${sx(0.71)},292 ${sx(0.71)},298 140,304 ${sx(-0.71)},298`}
              fill={C.card}
              stroke={C.lineStrong}
              strokeWidth="1.2"
            />
          </svg>
          <div className="pzm-legend">
            <span>Tap any pitch dot to inspect</span>
            <span>Dark ring = 95+ mph hard-hit</span>
          </div>
        </div>
      )}

      {/* Inspector */}
      {mode === 'clusters' && selectedClusterObj ? (
        <div className="pzm-inspect">
          <div className="pzm-inspect-h">
            <strong>
              <i className="pzm-sw" style={{ background: pitchColor(selectedClusterObj.code) }} />
              {pNameOf(selectedClusterObj.code)} cluster
            </strong>
            <span>{selectedClusterObj.n} pitches</span>
          </div>
          <div className="pzm-stats">
            <div>
              <small>Center</small>
              <b>{selectedClusterObj.zoneLabel.split(' ')[0]}</b>
            </div>
            <div>
              <small>Spread</small>
              <b>{selectedClusterObj.spreadIn.toFixed(1)} in</b>
            </div>
            <div>
              <small>Whiff%</small>
              <b>{pc(selectedClusterObj.whiffPct)}</b>
            </div>
            <div>
              <small>xwOBA</small>
              <b>{f3(selectedClusterObj.xwoba)}</b>
            </div>
          </div>
          <div className="pzm-mix">
            {clusters.map(cl => (
              <button
                key={cl.code}
                type="button"
                className={`pzm-cl-btn${activeCluster === cl.code ? ' on' : ''}`}
                onClick={() => setActiveCluster(activeCluster === cl.code ? null : cl.code)}
              >
                <i className="pzm-sw" style={{ background: pitchColor(cl.code) }} />
                {cl.code} ({cl.n})
              </button>
            ))}
          </div>
        </div>
      ) : mode === 'scatter' && pickedPitch ? (
        <div className="pzm-inspect">
          <div className="pzm-inspect-h">
            <strong>
              <i className="pzm-sw" style={{ background: pitchColor(pickedPitch.t) }} />
              {pNameOf(pickedPitch.t)} {pickedPitch.v != null ? `${pickedPitch.v} mph` : ''} ({pickedPitch.b}-{pickedPitch.k})
            </strong>
            <span>{pickedPitch.d}</span>
          </div>
          <div className="pzm-pitch-detail">
            <span>
              vs <b>{pickedPitch.bName}</b> ({pickedPitch.s}HH)
            </span>
            <span>
              Where: <b>{zoneOf(pickedPitch.x, pickedPitch.pz) ? zoneName(zoneOf(pickedPitch.x, pickedPitch.pz)!, throws, pickedPitch.s) : '-'}</b>
            </span>
            <span>
              Thrown off:{' '}
              <b>
                {prevPitchMap.get(`${pickedPitch.g}:${pickedPitch.a}:${pickedPitch.n}`)
                  ? pNameOf(prevPitchMap.get(`${pickedPitch.g}:${pickedPitch.a}:${pickedPitch.n}`)!)
                  : 'First pitch of AB'}
              </b>
            </span>
            <span>
              Result: <b>{pickedPitch.res ? prettyRes(pickedPitch.res) : prettyDesc(pickedPitch.desc)}</b>
              {pickedPitch.ev != null ? ` (${f1(pickedPitch.ev)} mph)` : ''}
            </span>
          </div>
        </div>
      ) : (
        <div className="pzm-inspect">
          <div className="pzm-inspect-h">
            <strong>{activeTitle}</strong>
            <span>
              {activeStats.n}p ({pc(activeStats.usage)}) ·{' '}
              {INNER.includes(activeZone as (typeof INNER)[number]) ? 'In zone' : 'Outside'}
            </span>
          </div>
          <div className="pzm-stats">
            <div>
              <small>xwOBA</small>
              <b>{f3(activeStats.xwoba)}</b>
            </div>
            <div>
              <small>Swing%</small>
              <b>{pc(activeStats.swingPct)}</b>
            </div>
            <div>
              <small>Whiff%</small>
              <b>{pc(activeStats.whiffPct)}</b>
            </div>
            <div>
              <small>Avg EV</small>
              <b>{f1(activeStats.avgEv)}</b>
            </div>
          </div>
          {activeStats.byType.length > 0 && (
            <div className="pzm-mix">
              {activeStats.byType.slice(0, 4).map(([code, cnt]) => (
                <span key={code}>
                  <i className="pzm-sw" style={{ background: pitchColor(code) }} />
                  {pNameOf(code)} {Math.round((100 * cnt) / activeStats.n)}%
                </span>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

const CSS = `
.pzm{border:0;border-radius:14px;padding:18px;background:#F6F5F2;display:grid;gap:13px}
.pzm-top{display:flex;justify-content:space-between;align-items:flex-end;gap:10px}
.pzm-kick{font-size:10px;font-weight:800;letter-spacing:.11em;text-transform:uppercase;color:${C.orangeText}}
.pzm-title{font-size:16px;font-weight:800;letter-spacing:-.018em;color:#1D1D1F;margin-top:2px}
.pzm-sel{min-height:40px;padding:0 11px;border:1px solid rgba(29,29,31,.12);border-radius:10px;background:${C.card};font:inherit;font-size:12px;font-weight:600;color:#1D1D1F;max-width:158px}
.pzm-controls{display:grid;gap:8px}
.pzm-tray{display:flex;gap:3px;padding:3px;background:#EAE8E3;border-radius:10px}
.pzm-tray button{flex:1;min-height:38px;padding:0 6px;border:0;border-radius:8px;background:transparent;font:inherit;font-size:11.5px;font-weight:600;color:#424245;cursor:pointer;white-space:nowrap;transition:background .15s,box-shadow .15s}
.pzm-tray button[aria-pressed=true]{background:${C.card};color:#1D1D1F;font-weight:700;box-shadow:0 1px 3px rgba(29,29,31,.1),0 0 0 .5px rgba(29,29,31,.06)}
.pzm-tray.sm button{min-height:34px;font-size:11px;padding:0 4px}
.pzm-sides{display:flex;justify-content:space-between;font-size:10px;font-weight:700;letter-spacing:.07em;color:#86868B;text-transform:uppercase;padding:0 4px}
.pzm-grid-wrap,.pzm-scatter-wrap{display:grid;gap:6px;max-width:360px;width:100%;margin:0 auto}
.pzm-grid17{display:grid;grid-template-columns:52px repeat(3,minmax(0,1fr)) 52px;grid-template-rows:48px repeat(3,60px) 48px;gap:3px}
.pzm-cell{border:0;border-radius:7px;padding:2px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;cursor:pointer;font:inherit;color:#1D1D1F;text-align:center;min-width:0;min-height:44px;transition:transform .1s,box-shadow .12s}
.pzm-cell.on{box-shadow:inset 0 0 0 2px ${C.orange};z-index:2}
.pzm-cell small{font-size:9px;font-weight:700;color:#86868B;line-height:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%}
.pzm-cell b{font-size:13px;font-weight:800;line-height:1.1}
.pzm-cell span{font-size:10px;color:#86868B;line-height:1}
.pzm-plate{width:108px;height:18px;margin:2px auto 0;display:block}
.pzm-svg{width:100%;height:auto;display:block;border-radius:10px}
.pzm-legend{display:flex;justify-content:space-between;align-items:center;font-size:11px;color:#6E6E73;padding:0 2px}
.pzm-leg-item{display:inline-flex;align-items:center;gap:5px}
.pzm-leg-item i{display:inline-block;width:10px;height:10px;border-radius:50%}
.pzm-inspect{border-top:1px solid rgba(29,29,31,.08);padding-top:12px;display:grid;gap:10px}
.pzm-inspect-h{display:flex;justify-content:space-between;align-items:baseline;gap:8px;font-size:13px;color:#1D1D1F}
.pzm-inspect-h span{font-size:11.5px;color:#6E6E73}
.pzm-stats{display:grid;grid-template-columns:repeat(4,1fr);border-radius:10px;background:${C.card};overflow:hidden}
.pzm-stats div{padding:9px 4px;text-align:center;border-right:1px solid rgba(29,29,31,.07)}
.pzm-stats div:last-child{border-right:0}
.pzm-stats small{display:block;font-size:10px;color:#86868B;text-transform:uppercase;letter-spacing:.05em}
.pzm-stats b{display:block;font-size:14px;font-weight:800;margin-top:2px;color:#1D1D1F}
.pzm-mix{display:flex;flex-wrap:wrap;gap:6px 10px;font-size:11.5px;color:#424245}
.pzm-cl-btn{min-height:32px;padding:0 10px;border:0;border-radius:8px;background:${C.card};font:inherit;font-size:11.5px;font-weight:700;color:#1D1D1F;cursor:pointer;display:inline-flex;align-items:center}
.pzm-cl-btn.on{box-shadow:inset 0 0 0 1.5px ${C.orange};background:${C.orangeTint};color:${C.orangeText}}
.pzm-pitch-detail{display:grid;gap:4px;font-size:12px;color:#424245}
.pzm-pitch-detail b{color:#1D1D1F}
.pzm-sw{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:6px;vertical-align:middle}
`
