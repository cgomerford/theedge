'use client'

// src/components/pitching-lab/TunnelReplayPanel.tsx
//
// Animated Hitter's-Eye 3D Tunnel Replay + Real At-Bat Sequence Tape Browser.
// Uses real Statcast kinematic trajectories (traj: [vx0, vy0, vz0, ax, ay, az, release_pos_y])
// when present on RawPitch, falling back to physics-consistent quadratic paths from release
// to plate using pfx break. Computes exact separation at release, hitter decision point (23.8 ft),
// and home plate (1.417 ft).

import { useEffect, useMemo, useRef, useState } from 'react'
import { C } from '@/components/team/ui'
import { pitchLabel } from '@/lib/lab/pitch-meta'
import type { RawPitch } from '@/lib/pitcher-pitch-log'

const SWING = new Set(['swinging_strike', 'swinging_strike_blocked', 'foul', 'foul_tip', 'hit_into_play', 'foul_bunt', 'missed_bunt'])
const WHIFF = new Set(['swinging_strike', 'swinging_strike_blocked', 'foul_tip', 'missed_bunt'])

const isZone = (z: string | null | undefined) => {
  if (!z) return false
  const n = Number(z)
  return n >= 1 && n <= 9
}

function prettyDesc(d: string | null | undefined): string {
  if (!d) return 'Pitch'
  return d.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase())
}

type Vec3 = { x: number; y: number; z: number }
type FlightSample = { t: number; x: number; y: number; z: number }

type SolvedFlight = {
  totalTime: number
  decisionTime: number
  atRelease: Vec3
  atDecision: Vec3
  atPlate: Vec3
  samples: FlightSample[]
}

const PLATE_Y = 1.417 // front of home plate (ft)
const DECISION_Y = 23.8 // ~150ms before plate where hitter commits (ft)

function solveTimeAtY(y0: number, vy0: number, ay: number, targetY: number): number | null {
  // y(t) = y0 + vy0*t + 0.5*ay*t^2 = targetY
  const a = 0.5 * ay
  const b = vy0
  const c = y0 - targetY
  if (Math.abs(a) < 1e-6) {
    if (Math.abs(b) < 1e-6) return null
    const t = -c / b
    return t > 0 ? t : null
  }
  const disc = b * b - 4 * a * c
  if (disc < 0) return null
  const sq = Math.sqrt(disc)
  const t1 = (-b - sq) / (2 * a)
  const t2 = (-b + sq) / (2 * a)
  const pos = [t1, t2].filter(t => t > 0.01 && t < 1.2).sort((u, v) => u - v)
  return pos[0] ?? null
}

function solveFlight(p: RawPitch): SolvedFlight {
  const rx = p.releasePosX ?? 0
  const rz = p.releasePosZ ?? 5.6
  const px = Number.isFinite(p.plateX) ? p.plateX : 0
  const pz = Number.isFinite(p.plateZ) ? p.plateZ : 2.5

  // Real Statcast 3D kinematic trajectory if present
  if (p.traj && p.traj.length >= 7 && p.traj.every(v => Number.isFinite(v))) {
    const [vx0, vy0, vz0, ax, ay, az, y0] = p.traj
    // Statcast vx0,vy0,vz0 are defined at y = 50 ft; shift to y0 = release_pos_y
    const dt50 = solveTimeAtY(50, vy0, ay, y0)
    const tShift = dt50 ?? ((y0 - 50) / (vy0 || -125))
    const vxR = vx0 + ax * tShift
    const vyR = vy0 + ay * tShift
    const vzR = vz0 + az * tShift
    const tPlate = solveTimeAtY(y0, vyR, ay, PLATE_Y)
    if (tPlate && tPlate > 0.25 && tPlate < 0.85) {
      // Anchor x0, z0 so the curve crosses exact Statcast plateX, plateZ at tPlate
      const x0 = px - vxR * tPlate - 0.5 * ax * tPlate * tPlate
      const z0 = pz - vzR * tPlate - 0.5 * az * tPlate * tPlate
      const posAt = (t: number): Vec3 => ({
        x: x0 + vxR * t + 0.5 * ax * t * t,
        y: y0 + vyR * t + 0.5 * ay * t * t,
        z: z0 + vzR * t + 0.5 * az * t * t,
      })
      const tDec = solveTimeAtY(y0, vyR, ay, DECISION_Y) ?? tPlate * 0.58
      const steps = 36
      const samples: FlightSample[] = []
      for (let i = 0; i <= steps; i++) {
        const t = (i / steps) * tPlate
        const pt = posAt(t)
        samples.push({ t, ...pt })
      }
      return {
        totalTime: tPlate,
        decisionTime: tDec,
        atRelease: posAt(0),
        atDecision: posAt(tDec),
        atPlate: posAt(tPlate),
        samples,
      }
    }
  }

  // Fallback: quadratic flight path using release point, plate coords, and pfx break
  const y0 = 60.5 - (p.extension ?? 6.2)
  const mph = p.velo ?? 90
  const fps = mph * 1.46667
  const totalTime = Math.max(0.34, Math.min(0.68, (y0 - PLATE_Y) / (fps * 0.92)))
  const bx = (p.pfx?.[0] ?? 0) * 0.55
  const bz = ((p.pfx?.[1] ?? 0) - 1.2) * 0.45
  const posAt = (t: number): Vec3 => {
    const u = Math.max(0, Math.min(1, t / totalTime))
    return {
      x: rx + (px - rx) * u - bx * u * (1 - u),
      y: y0 + (PLATE_Y - y0) * u,
      z: rz + (pz - rz) * u + bz * u * (1 - u),
    }
  }
  const decisionTime = totalTime * ((y0 - DECISION_Y) / (y0 - PLATE_Y))
  const steps = 36
  const samples: FlightSample[] = []
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * totalTime
    samples.push({ t, ...posAt(t) })
  }
  return {
    totalTime,
    decisionTime,
    atRelease: posAt(0),
    atDecision: posAt(decisionTime),
    atPlate: posAt(totalTime),
    samples,
  }
}

function sampleAtTime(flight: SolvedFlight, t: number): Vec3 {
  const clamped = Math.max(0, Math.min(flight.totalTime, t))
  const arr = flight.samples
  for (let i = 1; i < arr.length; i++) {
    if (arr[i].t >= clamped) {
      const a = arr[i - 1]
      const b = arr[i]
      const f = b.t > a.t ? (clamped - a.t) / (b.t - a.t) : 0
      return {
        x: a.x + (b.x - a.x) * f,
        y: a.y + (b.y - a.y) * f,
        z: a.z + (b.z - a.z) * f,
      }
    }
  }
  return flight.atPlate
}

// Perspective projection from hitter/catcher eye (camY = -7 ft, camZ = 2.6 ft)
const SVG_W = 420
const SVG_H = 310
const CAM_Y = -7.0
const CAM_Z = 2.65
const FOCAL = 460

function project3D(pt: Vec3): { sx: number; sy: number; scale: number } {
  const depth = Math.max(2, pt.y - CAM_Y)
  const scale = FOCAL / depth
  return {
    sx: SVG_W / 2 + pt.x * scale,
    sy: SVG_H * 0.56 - (pt.z - CAM_Z) * scale,
    scale,
  }
}

export type PairedSequence = {
  p: RawPitch
  prev: RawPitch | null
}

type AbTapeEntry = {
  key: string
  pair: PairedSequence
  abPitches: RawPitch[]
  pairIndex: number
  isWhiff: boolean
  isBall: boolean
}

export default function TunnelReplayPanel({
  filtered,
  allPitches,
  activeName,
  pitchNames,
  batterNames,
}: {
  filtered: PairedSequence[]
  allPitches: RawPitch[]
  activeName: string
  pitchNames: Record<string, string>
  batterNames: Record<number, string>
}) {
  const [tapeFilter, setTapeFilter] = useState<'all' | 'whiff' | 'take'>('all')
  const [selectedKey, setSelectedKey] = useState<string | null>(null)
  const [speed, setSpeed] = useState<number>(0.25)
  const [progress, setProgress] = useState<number>(1) // 0..1 of max flight time
  const [playing, setPlaying] = useState<boolean>(false)
  const rafRef = useRef<number | null>(null)

  // Group allPitches by at-bat so we can display the full at-bat ribbon for each matching sequence
  const abLookup = useMemo(() => {
    const m = new Map<string, RawPitch[]>()
    for (const p of allPitches) {
      if (p.gamePk == null || p.atBatNumber == null) continue
      const k = `${p.gamePk}:${p.atBatNumber}`
      const arr = m.get(k)
      if (arr) arr.push(p)
      else m.set(k, [p])
    }
    for (const arr of m.values()) {
      arr.sort((a, b) => (a.pitchNumber ?? 0) - (b.pitchNumber ?? 0))
    }
    return m
  }, [allPitches])

  const tapeEntries = useMemo<AbTapeEntry[]>(() => {
    const out: AbTapeEntry[] = []
    for (const pair of filtered) {
      if (!pair.prev) continue
      if (pair.p.gamePk == null || pair.p.atBatNumber == null) continue
      const abKey = `${pair.p.gamePk}:${pair.p.atBatNumber}`
      const abPitches = abLookup.get(abKey) ?? [pair.prev, pair.p]
      const pairIndex = abPitches.findIndex(x => x.pitchNumber === pair.p.pitchNumber)
      const d = pair.p.description ?? ''
      const isWhiff = WHIFF.has(d)
      const isBall = !SWING.has(d) && d !== 'called_strike'
      out.push({
        key: `${abKey}:${pair.p.pitchNumber ?? out.length}`,
        pair,
        abPitches,
        pairIndex: pairIndex >= 0 ? pairIndex : abPitches.length - 1,
        isWhiff,
        isBall,
      })
    }
    // Most recent first
    out.sort((a, b) => b.pair.p.date.localeCompare(a.pair.p.date))
    return out
  }, [filtered, abLookup])

  const visibleTape = useMemo(() => {
    const list =
      tapeFilter === 'whiff'
        ? tapeEntries.filter(e => e.isWhiff)
        : tapeFilter === 'take'
          ? tapeEntries.filter(e => e.isBall)
          : tapeEntries
    return list.slice(0, 30)
  }, [tapeEntries, tapeFilter])

  const activeEntry = useMemo(() => {
    if (selectedKey) {
      const found = visibleTape.find(e => e.key === selectedKey)
      if (found) return found
    }
    return visibleTape[0] ?? null
  }, [visibleTape, selectedKey])

  const flights = useMemo(() => {
    if (!activeEntry || !activeEntry.pair.prev) return null
    const f1 = solveFlight(activeEntry.pair.prev)
    const f2 = solveFlight(activeEntry.pair.p)
    const maxT = Math.max(f1.totalTime, f2.totalTime)
    const relGap = Math.hypot(f1.atRelease.x - f2.atRelease.x, f1.atRelease.z - f2.atRelease.z) * 12
    const decGap = Math.hypot(f1.atDecision.x - f2.atDecision.x, f1.atDecision.z - f2.atDecision.z) * 12
    const plateGap = Math.hypot(f1.atPlate.x - f2.atPlate.x, f1.atPlate.z - f2.atPlate.z) * 12
    return { f1, f2, maxT, relGap, decGap, plateGap }
  }, [activeEntry])

  // Animation loop
  useEffect(() => {
    if (!playing || !flights) return
    let last = performance.now()
    const tick = (now: number) => {
      const dt = ((now - last) / 1000) * speed
      last = now
      setProgress(prev => {
        const next = prev + dt / flights.maxT
        if (next >= 1) {
          setPlaying(false)
          return 1
        }
        return next
      })
      rafRef.current = requestAnimationFrame(tick)
    }
    rafRef.current = requestAnimationFrame(tick)
    return () => {
      if (rafRef.current != null) cancelAnimationFrame(rafRef.current)
    }
  }, [playing, speed, flights])

  const triggerReplay = () => {
    setProgress(0)
    setPlaying(true)
  }

  if (!activeEntry || !flights || !activeEntry.pair.prev) return null

  const prevP = activeEntry.pair.prev
  const curP = activeEntry.pair.p
  const prevName = pitchNames[prevP.pitchType] ?? pitchLabel(prevP.pitchType)
  const batterName = curP.batterId != null ? (batterNames[curP.batterId] ?? `Batter #${curP.batterId}`) : 'Hitter'
  const curT = progress * flights.maxT

  const p1Now = sampleAtTime(flights.f1, curT)
  const p2Now = sampleAtTime(flights.f2, curT)
  const p1Proj = project3D(p1Now)
  const p2Proj = project3D(p2Now)

  const trailPath = (f: SolvedFlight) => {
    const pts = f.samples.filter(s => s.t <= curT + 0.004)
    if (pts.length < 2) return ''
    return pts
      .map((s, i) => {
        const pr = project3D(s)
        return `${i === 0 ? 'M' : 'L'} ${pr.sx.toFixed(1)} ${pr.sy.toFixed(1)}`
      })
      .join(' ')
  }

  // Projected strike zone at plate (y = PLATE_Y) & decision plane (y = DECISION_Y)
  const szTL = project3D({ x: -0.83, y: PLATE_Y, z: 3.5 })
  const szBR = project3D({ x: 0.83, y: PLATE_Y, z: 1.5 })
  const decTL = project3D({ x: -0.83, y: DECISION_Y, z: 3.5 })
  const decBR = project3D({ x: 0.83, y: DECISION_Y, z: 1.5 })
  const mndL = project3D({ x: -1.0, y: 60.5, z: 0.8 })
  const mndR = project3D({ x: 1.0, y: 60.5, z: 0.8 })

  const p1DecProj = project3D(flights.f1.atDecision)
  const p2DecProj = project3D(flights.f2.atDecision)

  const decFrac = Math.min(1, flights.f2.decisionTime / flights.maxT)
  const tightTunnel = flights.decGap <= 5.5

  return (
    <section style={{ background: C.card, border: `1px solid ${C.line}`, borderRadius: 6, padding: 16, display: 'grid', gap: 14 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' }}>
        <div>
          <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.14em', textTransform: 'uppercase', color: C.orange }}>
            Hitter&apos;s-eye 3D tunnel replay &amp; at-bat tape
          </div>
          <p style={{ margin: '2px 0 0', fontSize: 13, color: C.mute }}>
            Watch the setup pitch and {activeName} fly side-by-side from release through the hitter&apos;s decision point (23.8 ft) to home plate.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={triggerReplay}
            style={{
              minHeight: 44,
              padding: '6px 14px',
              borderRadius: 6,
              border: `1px solid ${C.orange}`,
              background: C.orange,
              color: '#FFFFFF',
              fontSize: 12,
              fontWeight: 800,
              cursor: 'pointer',
            }}
          >
            {playing ? 'Replaying…' : 'Replay tunnel'}
          </button>
          {([
            [0.25, '0.25×'],
            [0.5, '0.5×'],
            [1, '1×'],
          ] as const).map(([sp, lbl]) => (
            <button
              key={sp}
              type="button"
              onClick={() => setSpeed(sp)}
              style={{
                minHeight: 44,
                padding: '6px 10px',
                borderRadius: 6,
                border: `1px solid ${speed === sp ? C.ink : C.lineStrong}`,
                background: speed === sp ? C.ink : C.card,
                color: speed === sp ? C.card : C.body,
                fontSize: 12,
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              {lbl}
            </button>
          ))}
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 16, alignItems: 'start' }}>
        {/* Left: 3D Hitter's-Eye Tunnel Canvas */}
        <div style={{ display: 'grid', gap: 10 }}>
          <div style={{ background: C.cream, border: `1px solid ${C.line}`, borderRadius: 6, padding: 8 }}>
            <svg viewBox={`0 0 ${SVG_W} ${SVG_H}`} style={{ width: '100%', height: 'auto', display: 'block', fontVariantNumeric: 'tabular-nums' }} role="img" aria-label="Hitter eye 3D tunnel replay">
              {/* Perspective lane rails from rubber to strike zone */}
              <line x1={mndL.sx} y1={mndL.sy} x2={szTL.sx} y2={szBR.sy} stroke={C.line} strokeWidth={1} strokeDasharray="3 4" />
              <line x1={mndR.sx} y1={mndR.sy} x2={szBR.sx} y2={szBR.sy} stroke={C.line} strokeWidth={1} strokeDasharray="3 4" />

              {/* Pitcher's rubber */}
              <rect x={mndL.sx} y={mndL.sy - 2} width={Math.max(18, mndR.sx - mndL.sx)} height={4} rx={1} fill={C.lineStrong} />
              <text x={(mndL.sx + mndR.sx) / 2} y={mndL.sy - 6} textAnchor="middle" fontSize={8.5} fontWeight={700} fill={C.faint}>
                MOUND (60.5 FT)
              </text>

              {/* Decision Plane (23.8 ft from home) */}
              <rect
                x={decTL.sx}
                y={decTL.sy}
                width={decBR.sx - decTL.sx}
                height={decBR.sy - decTL.sy}
                fill="rgba(255, 87, 34, 0.04)"
                stroke={C.orangeBorder}
                strokeWidth={1}
                strokeDasharray="4 3"
              />
              <text x={decBR.sx + 4} y={decTL.sy + 9} fontSize={8.5} fontWeight={800} fill={C.orangeText}>
                DECISION (23.8 FT)
              </text>

              {/* Strike Zone at Plate (1.4 ft) */}
              <rect
                x={szTL.sx}
                y={szTL.sy}
                width={szBR.sx - szTL.sx}
                height={szBR.sy - szTL.sy}
                fill="rgba(255,255,255,0.65)"
                stroke={C.ink}
                strokeWidth={1.6}
              />
              {[1, 2].map(i => (
                <g key={i}>
                  <line
                    x1={szTL.sx + ((szBR.sx - szTL.sx) * i) / 3}
                    y1={szTL.sy}
                    x2={szTL.sx + ((szBR.sx - szTL.sx) * i) / 3}
                    y2={szBR.sy}
                    stroke={C.line}
                    strokeWidth={1}
                    strokeDasharray="3 3"
                  />
                  <line
                    x1={szTL.sx}
                    y1={szTL.sy + ((szBR.sy - szTL.sy) * i) / 3}
                    x2={szBR.sx}
                    y2={szTL.sy + ((szBR.sy - szTL.sy) * i) / 3}
                    stroke={C.line}
                    strokeWidth={1}
                    strokeDasharray="3 3"
                  />
                </g>
              ))}

              {/* Decision-point ghost markers once flight passes decision */}
              {curT >= flights.f2.decisionTime && (
                <g>
                  <line x1={p1DecProj.sx} y1={p1DecProj.sy} x2={p2DecProj.sx} y2={p2DecProj.sy} stroke={C.orangeText} strokeWidth={1.2} strokeDasharray="2 2" />
                  <circle cx={p1DecProj.sx} cy={p1DecProj.sy} r={3} fill="none" stroke="#2563EB" strokeWidth={1.5} />
                  <circle cx={p2DecProj.sx} cy={p2DecProj.sy} r={3} fill="none" stroke={C.orange} strokeWidth={1.5} />
                </g>
              )}

              {/* Pitch 1 (Setup) flight trail + ball */}
              <path d={trailPath(flights.f1)} fill="none" stroke="rgba(37, 99, 235, 0.55)" strokeWidth={2.2} strokeLinecap="round" />
              <circle
                cx={p1Proj.sx}
                cy={p1Proj.sy}
                r={Math.max(3, Math.min(11, 0.12 * p1Proj.scale))}
                fill="#2563EB"
                stroke="#FFFFFF"
                strokeWidth={1.5}
              />

              {/* Pitch 2 (Payoff) flight trail + ball */}
              <path d={trailPath(flights.f2)} fill="none" stroke="rgba(255, 87, 34, 0.8)" strokeWidth={2.6} strokeLinecap="round" />
              <circle
                cx={p2Proj.sx}
                cy={p2Proj.sy}
                r={Math.max(3, Math.min(11.5, 0.125 * p2Proj.scale))}
                fill={C.orange}
                stroke="#FFFFFF"
                strokeWidth={1.6}
              />
            </svg>

            {/* Scrub Slider with Decision Point Marker */}
            <div style={{ padding: '4px 8px 2px', display: 'grid', gap: 4 }}>
              <div style={{ position: 'relative' }}>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(progress * 100)}
                  onChange={e => {
                    setPlaying(false)
                    setProgress(Number(e.target.value) / 100)
                  }}
                  aria-label="Scrub pitch flight timeline"
                  style={{ width: '100%', accentColor: C.orange, cursor: 'pointer' }}
                />
                <button
                  type="button"
                  onClick={() => {
                    setPlaying(false)
                    setProgress(decFrac)
                  }}
                  style={{
                    position: 'absolute',
                    left: `${Math.round(decFrac * 100)}%`,
                    top: -16,
                    transform: 'translateX(-50%)',
                    background: 'none',
                    border: 'none',
                    padding: 0,
                    fontSize: 9,
                    fontWeight: 800,
                    color: C.orangeText,
                    cursor: 'pointer',
                    whiteSpace: 'nowrap',
                  }}
                >
                  ▼ Decision
                </button>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10.5, color: C.faint, fontVariantNumeric: 'tabular-nums' }}>
                <span>Release (0 ms)</span>
                <span>{Math.round(curT * 1000)} ms</span>
                <span>Plate ({Math.round(flights.maxT * 1000)} ms)</span>
              </div>
            </div>
          </div>

          {/* 3 Physics Gap Tiles */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8, fontVariantNumeric: 'tabular-nums' }}>
            <div style={{ background: C.sand, border: `1px solid ${C.line}`, borderRadius: 6, padding: '8px 10px' }}>
              <div style={{ fontSize: 9.5, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.1em', color: C.mute }}>Release gap</div>
              <div style={{ fontSize: 17, fontWeight: 800, color: C.ink, marginTop: 2 }}>{flights.relGap.toFixed(1)} in</div>
            </div>
            <div style={{ background: tightTunnel ? C.orangeTint : '#EFF6FF', border: `1px solid ${tightTunnel ? C.orangeBorder : '#BFDBFE'}`, borderRadius: 6, padding: '8px 10px' }}>
              <div style={{ fontSize: 9.5, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.1em', color: tightTunnel ? C.orangeText : C.blueText }}>At decision</div>
              <div style={{ fontSize: 17, fontWeight: 800, color: C.ink, marginTop: 2 }}>{flights.decGap.toFixed(1)} in</div>
            </div>
            <div style={{ background: C.sand, border: `1px solid ${C.line}`, borderRadius: 6, padding: '8px 10px' }}>
              <div style={{ fontSize: 9.5, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.1em', color: C.mute }}>At plate</div>
              <div style={{ fontSize: 17, fontWeight: 800, color: C.ink, marginTop: 2 }}>{flights.plateGap.toFixed(1)} in</div>
            </div>
          </div>

          {/* Active Pair Caption */}
          <div style={{ fontSize: 12, color: C.body, display: 'grid', gap: 3, fontVariantNumeric: 'tabular-nums' }}>
            <div>
              <span style={{ color: '#2563EB', fontWeight: 800 }}>● Pitch 1:</span> {prevName}
              {prevP.velo != null ? ` (${prevP.velo.toFixed(1)} mph)` : ''} · {isZone(prevP.zone) ? 'In zone' : 'Out of zone'} · {prettyDesc(prevP.description)}
            </div>
            <div>
              <span style={{ color: C.orange, fontWeight: 800 }}>● Pitch 2:</span> {activeName}
              {curP.velo != null ? ` (${curP.velo.toFixed(1)} mph)` : ''} · {curP.balls ?? 0}-{curP.strikes ?? 0} count · <b style={{ color: C.ink }}>{prettyDesc(curP.description)}</b>
            </div>
            <div style={{ fontSize: 11, color: C.faint }}>
              vs {batterName} ({curP.stand ?? '?'}HH) · {curP.date}{curP.inning != null ? ` · ${curP.topBot === 'B' ? 'Bot' : 'Top'} ${curP.inning}` : ''}
            </div>
          </div>
        </div>

        {/* Right: Real At-Bat Sequence Tape Browser */}
        <div style={{ display: 'grid', gap: 10 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.12em', textTransform: 'uppercase', color: C.mute }}>
              Real at-bat tape ({tapeEntries.length} matching pairs)
            </div>
            <div style={{ display: 'flex', gap: 4 }}>
              {([
                ['all', 'All'],
                ['whiff', 'Whiffs'],
                ['take', 'Takes'],
              ] as const).map(([k, lbl]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setTapeFilter(k)}
                  style={{
                    minHeight: 36,
                    padding: '4px 9px',
                    borderRadius: 6,
                    border: `1px solid ${tapeFilter === k ? C.ink : C.lineStrong}`,
                    background: tapeFilter === k ? C.ink : C.card,
                    color: tapeFilter === k ? C.card : C.body,
                    fontSize: 11,
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>

          <div style={{ display: 'grid', gap: 6, maxHeight: 390, overflowY: 'auto', paddingRight: 2 }}>
            {visibleTape.map(entry => {
              const isSel = entry.key === activeEntry.key
              const bName = entry.pair.p.batterId != null ? (batterNames[entry.pair.p.batterId] ?? `Batter #${entry.pair.p.batterId}`) : 'Hitter'
              return (
                <button
                  key={entry.key}
                  type="button"
                  onClick={() => {
                    setSelectedKey(entry.key)
                    setProgress(0)
                    setPlaying(true)
                  }}
                  style={{
                    display: 'grid',
                    gap: 6,
                    padding: '10px 11px',
                    borderRadius: 6,
                    border: `1px solid ${isSel ? C.orange : C.line}`,
                    background: isSel ? C.orangeTint : C.card,
                    textAlign: 'left',
                    cursor: 'pointer',
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
                    <span style={{ fontSize: 12.5, fontWeight: 800, color: C.ink }}>
                      vs {bName} <span style={{ fontWeight: 600, color: C.mute }}>({entry.pair.p.stand ?? '?'}HH)</span>
                    </span>
                    <span style={{ fontSize: 10.5, color: C.faint }}>
                      {entry.pair.p.date} · {entry.pair.p.balls ?? 0}-{entry.pair.p.strikes ?? 0}
                    </span>
                  </div>

                  {/* Full At-Bat Pitch Ribbon */}
                  <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', alignItems: 'center' }}>
                    {entry.abPitches.map((ap, idx) => {
                      const isTarget = idx === entry.pairIndex
                      const isSetup = idx === entry.pairIndex - 1
                      const bg = isTarget ? C.orange : isSetup ? '#2563EB' : C.sand
                      const fg = isTarget || isSetup ? '#FFFFFF' : C.body
                      return (
                        <span
                          key={idx}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                            padding: '2px 6px',
                            borderRadius: 4,
                            background: bg,
                            color: fg,
                            fontSize: 10.5,
                            fontWeight: isTarget || isSetup ? 800 : 600,
                          }}
                        >
                          <span>{ap.pitchNumber ?? idx + 1}.</span>
                          <span>{ap.pitchType}</span>
                          {ap.velo != null && <span>{ap.velo.toFixed(0)}</span>}
                          <span style={{ opacity: 0.85 }}>
                            {WHIFF.has(ap.description ?? '') ? 'Whiff' : ap.description === 'called_strike' ? 'CS' : SWING.has(ap.description ?? '') ? 'Sw' : 'Ball'}
                          </span>
                        </span>
                      )
                    })}
                  </div>
                </button>
              )
            })}
          </div>
        </div>
      </div>
    </section>
  )
}
