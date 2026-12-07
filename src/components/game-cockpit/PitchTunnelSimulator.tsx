'use client'

// src/components/game-cockpit/PitchTunnelSimulator.tsx
//
// Interactive Catcher's-View Animated Pitch Tunnel & Movement Simulator.
// Drives real-physics flight trajectories from Statcast (velo, ivb, hb, rpm, hand):
//   - Both pitches leave the same release point and share the 23.8 ft decision tunnel
//   - Real Magnus break (IVB/HB) + gravity drop separate them over the final 22.4 ft
//   - Differential velocity arrival: faster pitch crosses home plate while slower pitch is still in flight
//   - Respects prefers-reduced-motion (renders completed static trajectory immediately)
//   - Pauses automatically when scrolled off-screen via IntersectionObserver
//   - Zero pills, zero thick colored left-border stripes, Red Hat Display only, 44px+ tap targets

import { useEffect, useMemo, useRef, useState } from 'react'
import { pitchColor, pitchLabel } from '@/lib/lab/pitch-meta'
import SpinBall, { SpinBallStyles } from '@/components/home/SpinBall'
import { C, DISPLAY, SANS } from '@/components/team/ui'

const BORDER = '#ECE8E0'
const BORDER_STRONG = '#DDD7CC'
const NAVY = '#0D3B66'
const INK_RULE = '#1A1A1A'

const FASTBALL_SET = new Set(['FF', 'SI', 'FC', 'FT', 'FA'])

// Catcher's-view perspective constants (feet -> SVG px)
const W = 400
const H = 300
const CX = 200
const CY = 156
const CAM_Y = -3.8
const CAM_Z = 2.45
const F = 320

const PLATE_Y = 17 / 12 // 1.4167 ft
const TUNNEL_Y = 23.8   // ~150ms decision point from front of plate
const EXT = 6.4         // average MLB release extension (ft)
const Y0 = 60.5 - EXT   // 54.1 ft
const DIST = Y0 - PLATE_Y
const FPS = 1.46667     // ft/s per mph
const AVG_OF_REL = 0.93 // ~7% aerodynamic drag loss
const G = 32.174        // ft/s^2

export type TunnelPitch = {
  code: string
  name: string
  usagePct: number | null
  velo: number | null
  ivb: number | null
  hb: number | null
  rpm: number | null
  whiffPct: number | null
  pitches: number
}

export type TunnelPitcher = {
  id: number | null
  name: string
  abbr: string
  hand: 'L' | 'R' | null
  pitches: TunnelPitch[]
}

function proj(x: number, y: number, z: number) {
  const d = y - CAM_Y
  return {
    sx: CX + (F * x) / d,
    sy: CY - (F * (z - CAM_Z)) / d,
    r: Math.max(2.2, ((F * 0.12) / d) * 1.45),
  }
}

type FlightSolution = {
  T1: number
  T2: number
  maxT: number
  uT: number
  tunnelPt: { sx: number; sy: number }
  releasePt: { sx: number; sy: number }
  sample1: (u: number) => { sx: number; sy: number; r: number }
  sample2: (u: number) => { sx: number; sy: number; r: number }
  plateSepIn: number
  arrivalGapMs: number
  plate1: { sx: number; sy: number; r: number }
  plate2: { sx: number; sy: number; r: number }
}

function solveTunnel(p1: TunnelPitch, p2: TunnelPitch, hand: 'L' | 'R' | null): FlightSolution | null {
  if (
    p1.velo == null || p1.ivb == null || p1.hb == null ||
    p2.velo == null || p2.ivb == null || p2.hb == null
  ) {
    return null
  }
  const hSign = hand === 'L' ? 1 : -1
  const relX = hand === 'L' ? 1.8 : -1.8
  const relZ = 5.9

  const pfxX1 = (hSign * p1.hb) / 12
  const pfxZ1 = p1.ivb / 12
  const pfxX2 = (hSign * p2.hb) / 12
  const pfxZ2 = p2.ivb / 12

  const T1 = DIST / (p1.velo * FPS * AVG_OF_REL)
  const T2 = DIST / (p2.velo * FPS * AVG_OF_REL)
  const gDrop1 = 0.5 * G * T1 * T1
  const gDrop2 = 0.5 * G * T2 * T2

  // Anchor Pitch 1 to upper-middle zone target so breaking/offspeed pitches separate cleanly
  const plateX1 = 0
  const plateZ1 = 2.78

  const x1 = (u: number) => relX + (plateX1 - relX - pfxX1) * u + pfxX1 * u * u
  const z1 = (u: number) => relZ + (plateZ1 - relZ - pfxZ1 + gDrop1) * u + (pfxZ1 - gDrop1) * u * u
  const yOf = (u: number) => Y0 + (PLATE_Y - Y0) * u

  const uT = (Y0 - TUNNEL_Y) / (Y0 - PLATE_Y)
  const tx = x1(uT)
  const tz = z1(uT)

  // Solve Pitch 2 to share release AND tunnel point (tx, TUNNEL_Y, tz)
  const vx2T = (tx - relX - pfxX2 * uT * uT) / uT
  const vz2T = (tz - relZ - (pfxZ2 - gDrop2) * uT * uT) / uT
  const x2 = (u: number) => relX + vx2T * u + pfxX2 * u * u
  const z2 = (u: number) => relZ + vz2T * u + (pfxZ2 - gDrop2) * u * u

  const dxPlate = (pfxX2 - pfxX1) * (1 - uT)
  const dzPlate = (pfxZ2 - gDrop2 - (pfxZ1 - gDrop1)) * (1 - uT)
  const plateSepIn = Math.hypot(dxPlate, dzPlate) * 12
  const arrivalGapMs = Math.round((T2 - T1) * 1000)

  const sample1 = (u: number) => proj(x1(u), yOf(u), z1(u))
  const sample2 = (u: number) => proj(x2(u), yOf(u), z2(u))

  return {
    T1,
    T2,
    maxT: Math.max(T1, T2),
    uT,
    tunnelPt: proj(tx, TUNNEL_Y, tz),
    releasePt: proj(relX, Y0, relZ),
    sample1,
    sample2,
    plateSepIn,
    arrivalGapMs,
    plate1: sample1(1),
    plate2: sample2(1),
  }
}

function defaultPair(pitches: TunnelPitch[]): [string, string] {
  const valid = pitches.filter(p => p.velo != null && p.ivb != null && p.hb != null)
  if (valid.length < 2) return [valid[0]?.code ?? '', valid[1]?.code ?? '']
  const primary = valid.find(p => FASTBALL_SET.has(p.code)) ?? valid[0]
  const secondary =
    valid.find(p => p.code !== primary.code && !FASTBALL_SET.has(p.code)) ??
    valid.find(p => p.code !== primary.code) ??
    valid[1]
  return [primary.code, secondary.code]
}

function buildPolyline(sample: (u: number) => { sx: number; sy: number }, uEnd: number, steps = 28): string {
  if (uEnd <= 0.001) return ''
  const pts: string[] = []
  for (let i = 0; i <= steps; i++) {
    const u = (i / steps) * uEnd
    const p = sample(u)
    pts.push(`${p.sx.toFixed(1)},${p.sy.toFixed(1)}`)
  }
  return pts.join(' ')
}

export default function PitchTunnelSimulator({
  awayPitcher,
  homePitcher,
}: {
  awayPitcher: TunnelPitcher
  homePitcher: TunnelPitcher
}) {
  const [activeSide, setActiveSide] = useState<'away' | 'home'>(() => {
    const awayValid = awayPitcher.pitches.filter(p => p.velo != null && p.ivb != null && p.hb != null).length
    const homeValid = homePitcher.pitches.filter(p => p.velo != null && p.ivb != null && p.hb != null).length
    return awayValid >= 2 ? 'away' : homeValid >= 2 ? 'home' : 'away'
  })

  const pitcher = activeSide === 'away' ? awayPitcher : homePitcher
  const validPitches = useMemo(
    () => pitcher.pitches.filter(p => p.velo != null && p.ivb != null && p.hb != null),
    [pitcher]
  )

  const [pairBySide, setPairBySide] = useState<{ away: [string, string]; home: [string, string] }>(() => ({
    away: defaultPair(awayPitcher.pitches),
    home: defaultPair(homePitcher.pitches),
  }))

  const [speed, setSpeed] = useState<0.25 | 1>(0.25)
  const [elapsedSec, setElapsedSec] = useState<number>(0)
  const [isPlaying, setIsPlaying] = useState<boolean>(true)
  const [reducedMotion, setReducedMotion] = useState<boolean>(false)
  const [inView, setInView] = useState<boolean>(true)
  const rootRef = useRef<HTMLDivElement | null>(null)

  const [codeA, codeB] = pairBySide[activeSide]
  const pitchA = validPitches.find(p => p.code === codeA) ?? validPitches[0] ?? null
  const pitchB = validPitches.find(p => p.code === codeB && p.code !== pitchA?.code) ?? validPitches[1] ?? null

  const sol = useMemo(
    () => (pitchA && pitchB ? solveTunnel(pitchA, pitchB, pitcher.hand) : null),
    [pitchA, pitchB, pitcher.hand]
  )

  useEffect(() => {
    if (typeof window === 'undefined') return
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    const sync = () => {
      setReducedMotion(mq.matches)
      if (mq.matches) setIsPlaying(false)
    }
    sync()
    mq.addEventListener('change', sync)
    return () => mq.removeEventListener('change', sync)
  }, [])

  useEffect(() => {
    const el = rootRef.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(
      entries => {
        setInView(Boolean(entries[0]?.isIntersecting))
      },
      { threshold: 0.15 }
    )
    io.observe(el)
    return () => io.disconnect()
  }, [])

  useEffect(() => {
    if (!sol || reducedMotion || !isPlaying || !inView) return

    let rafId = 0
    let lastTs = performance.now()
    let holdMs = 0
    let curSec = elapsedSec >= sol.maxT ? 0 : elapsedSec

    const step = (now: number) => {
      const dtMs = Math.min(48, now - lastTs)
      lastTs = now

      if (curSec >= sol.maxT) {
        holdMs += dtMs
        if (holdMs >= 1350) {
          curSec = 0
          holdMs = 0
          setElapsedSec(0)
        }
      } else {
        curSec = Math.min(sol.maxT, curSec + (dtMs / 1000) * speed)
        setElapsedSec(curSec)
      }
      rafId = requestAnimationFrame(step)
    }

    rafId = requestAnimationFrame(step)
    return () => cancelAnimationFrame(rafId)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sol, isPlaying, speed, reducedMotion, inView])

  const triggerReplay = () => {
    if (!sol) return
    setElapsedSec(0)
    setIsPlaying(true)
  }

  const updatePair = (slot: 0 | 1, nextCode: string) => {
    setPairBySide(prev => {
      const cur = [...prev[activeSide]] as [string, string]
      cur[slot] = nextCode
      return { ...prev, [activeSide]: cur }
    })
    setElapsedSec(0)
    if (!reducedMotion) setIsPlaying(true)
  }

  // Strike zone corners (catcher's view at front of home plate)
  const szTL = proj(-0.83, PLATE_Y, 3.5)
  const szBR = proj(0.83, PLATE_Y, 1.5)
  const szW = szBR.sx - szTL.sx
  const szH = szBR.sy - szTL.sy

  // Home plate pentagon
  const hpFL = proj(-0.71, PLATE_Y, 0.05)
  const hpFR = proj(0.71, PLATE_Y, 0.05)
  const hpMR = proj(0.71, PLATE_Y - 0.71, 0.05)
  const hpTip = proj(0, PLATE_Y - 1.42, 0.05)
  const hpML = proj(-0.71, PLATE_Y - 0.71, 0.05)

  const displaySec = sol ? (reducedMotion ? sol.maxT : elapsedSec) : 0
  const u1 = sol ? Math.min(1, displaySec / sol.T1) : 0
  const u2 = sol ? Math.min(1, displaySec / sol.T2) : 0
  const ball1 = sol ? sol.sample1(u1) : null
  const ball2 = sol ? sol.sample2(u2) : null
  const colA = pitchA ? pitchColor(pitchA.code) : C.orange
  const colB = pitchB ? pitchColor(pitchB.code) : NAVY

  return (
    <section
      ref={rootRef}
      id="pitch-tunnel"
      aria-label="Animated pitch tunnel and break simulator"
      style={{ scrollMarginTop: 72, fontFamily: SANS, fontVariantNumeric: 'tabular-nums' }}
    >
      <SpinBallStyles />
      <style>{`
        .pts-grid { display: grid; grid-template-columns: minmax(0, 1.15fr) minmax(0, 0.85fr); gap: 20px; align-items: stretch; }
        .pts-telemetry { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
        @media (max-width: 960px) {
          .pts-grid { grid-template-columns: minmax(0, 1fr); }
        }
        @media (max-width: 560px) {
          .pts-telemetry { grid-template-columns: minmax(0, 1fr); }
        }
      `}</style>

      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 6, flexWrap: 'wrap', gap: 8 }}>
        <h2 style={{ margin: 0, fontFamily: DISPLAY, fontSize: 20, fontWeight: 900, letterSpacing: '-0.02em', color: C.ink }}>
          Pitch tunnel &amp; late break simulator
        </h2>
        <span style={{ fontSize: 12, color: C.mute }}>
          Catcher&apos;s view · real Statcast velocity, IVB &amp; horizontal break · 23.8 ft decision point
        </span>
      </div>
      <p style={{ margin: '0 0 12px', fontSize: 14.5, lineHeight: 1.55, color: '#4A433A', maxWidth: 960 }}>
        Both pitches leave the same release point and travel through an identical 23.8-foot decision tunnel before Magnus movement and gravity split them at the plate. Watch the velocity gap as the faster pitch crosses home plate while the secondary is still breaking.
      </p>

      <div
        style={{
          background: '#FFFFFF',
          border: `1px solid ${BORDER}`,
          borderRadius: 10,
          padding: '16px 20px',
          display: 'flex',
          flexDirection: 'column',
          gap: 14,
        }}
      >
        {/* Top Bar: Away vs Home Pitcher Underline Tabs + Playback Controls */}
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            borderBottom: `1px solid ${BORDER}`,
            paddingBottom: 4,
          }}
        >
          <div style={{ display: 'flex', gap: 20 }}>
            {(
              [
                { id: 'away', p: awayPitcher },
                { id: 'home', p: homePitcher },
              ] as const
            ).map(tab => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setActiveSide(tab.id)
                  setElapsedSec(0)
                  if (!reducedMotion) setIsPlaying(true)
                }}
                style={{
                  minHeight: 44,
                  padding: '0 2px',
                  marginBottom: -5,
                  border: 'none',
                  borderBottom: activeSide === tab.id ? `2px solid ${C.orange}` : '2px solid transparent',
                  background: 'transparent',
                  color: activeSide === tab.id ? C.ink : C.mute,
                  fontSize: 14,
                  fontWeight: 900,
                  cursor: 'pointer',
                  fontFamily: SANS,
                }}
              >
                {tab.p.abbr}: {tab.p.name}{tab.p.hand ? ` (${tab.p.hand}HP)` : ''}
              </button>
            ))}
          </div>

          {sol && (
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
              <button
                type="button"
                onClick={triggerReplay}
                style={{
                  minHeight: 40,
                  padding: '0 14px',
                  borderRadius: 4,
                  border: `1px solid ${INK_RULE}`,
                  background: INK_RULE,
                  color: '#FFFFFF',
                  fontSize: 12.5,
                  fontWeight: 800,
                  cursor: 'pointer',
                  fontFamily: SANS,
                }}
              >
                Replay tunnel
              </button>
              <button
                type="button"
                onClick={() => setIsPlaying(p => !p)}
                style={{
                  minHeight: 40,
                  padding: '0 12px',
                  borderRadius: 4,
                  border: `1px solid ${BORDER_STRONG}`,
                  background: '#FFFFFF',
                  color: C.ink,
                  fontSize: 12.5,
                  fontWeight: 800,
                  cursor: 'pointer',
                  fontFamily: SANS,
                }}
              >
                {isPlaying ? 'Pause' : 'Play'}
              </button>
              <div style={{ display: 'inline-flex', border: `1px solid ${BORDER_STRONG}`, borderRadius: 4, overflow: 'hidden' }}>
                {(
                  [
                    { val: 0.25 as const, label: '0.25x Slow-mo' },
                    { val: 1 as const, label: '1x Real-time' },
                  ]
                ).map(s => (
                  <button
                    key={s.val}
                    type="button"
                    onClick={() => {
                      setSpeed(s.val)
                      setElapsedSec(0)
                      setIsPlaying(true)
                    }}
                    style={{
                      minHeight: 38,
                      padding: '0 10px',
                      border: 'none',
                      background: speed === s.val ? C.cream : '#FFFFFF',
                      color: speed === s.val ? C.orangeText : C.mute,
                      fontSize: 12,
                      fontWeight: 800,
                      cursor: 'pointer',
                      fontFamily: SANS,
                    }}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {!sol || !pitchA || !pitchB ? (
          <div style={{ padding: '18px 4px', fontSize: 13.5, color: C.mute }}>
            Statcast pitch movement data (velocity, IVB, horizontal break) is pending for {pitcher.name}. Switch to the opposing probable pitcher above or check back once sample thresholds are met.
          </div>
        ) : (
          <div className="pts-grid">
            {/* Left: Catcher's-View Physics Stage */}
            <div
              style={{
                background: C.cream,
                border: `1px solid ${BORDER}`,
                borderRadius: 8,
                padding: '12px 14px',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                gap: 8,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11.5, color: C.mute, fontWeight: 700 }}>
                <span>Catcher&apos;s View · Release to Home Plate</span>
                <span style={{ color: C.ink, fontWeight: 800 }}>
                  {Math.round(displaySec * 1000)} ms / {Math.round(sol.maxT * 1000)} ms
                </span>
              </div>

              <svg
                viewBox={`0 0 ${W} ${H}`}
                role="img"
                aria-label={`Animated catcher view comparing ${pitchA.name} and ${pitchB.name} for ${pitcher.name}`}
                style={{ width: '100%', height: 'auto', maxHeight: 340, display: 'block' }}
              >
                {/* Ground horizon reference */}
                <line x1={18} y1={hpFL.sy + 4} x2={W - 18} y2={hpFL.sy + 4} stroke="#E4DDD0" strokeWidth={1} />

                {/* Home plate pentagon */}
                <polygon
                  points={`${hpFL.sx},${hpFL.sy} ${hpFR.sx},${hpFR.sy} ${hpMR.sx},${hpMR.sy} ${hpTip.sx},${hpTip.sy} ${hpML.sx},${hpML.sy}`}
                  fill="#FFFFFF"
                  stroke="#CFC7B8"
                  strokeWidth={1.2}
                />

                {/* Strike zone outer + 3x3 inner grid */}
                <rect
                  x={szTL.sx}
                  y={szTL.sy}
                  width={szW}
                  height={szH}
                  fill="rgba(255,255,255,0.55)"
                  stroke="#A8A095"
                  strokeWidth={1.4}
                />
                <line x1={szTL.sx + szW / 3} y1={szTL.sy} x2={szTL.sx + szW / 3} y2={szBR.sy} stroke="#DFD9CE" strokeWidth={1} />
                <line x1={szTL.sx + (szW * 2) / 3} y1={szTL.sy} x2={szTL.sx + (szW * 2) / 3} y2={szBR.sy} stroke="#DFD9CE" strokeWidth={1} />
                <line x1={szTL.sx} y1={szTL.sy + szH / 3} x2={szBR.sx} y2={szTL.sy + szH / 3} stroke="#DFD9CE" strokeWidth={1} />
                <line x1={szTL.sx} y1={szTL.sy + (szH * 2) / 3} x2={szBR.sx} y2={szTL.sy + (szH * 2) / 3} stroke="#DFD9CE" strokeWidth={1} />

                {/* Release marker */}
                <circle cx={sol.releasePt.sx} cy={sol.releasePt.sy} r={3.5} fill="#8A8275" />
                <text x={sol.releasePt.sx + (pitcher.hand === 'L' ? 8 : -8)} y={sol.releasePt.sy + 3} textAnchor={pitcher.hand === 'L' ? 'start' : 'end'} fontSize={10} fontWeight={700} fill="#7A7266">
                  Release
                </text>

                {/* 23.8 ft Tunnel decision ring */}
                <circle
                  cx={sol.tunnelPt.sx}
                  cy={sol.tunnelPt.sy}
                  r={10}
                  fill="none"
                  stroke="#6E665C"
                  strokeWidth={1.2}
                  strokeDasharray="3 2.5"
                />
                <text x={sol.tunnelPt.sx + 14} y={sol.tunnelPt.sy + 3} fontSize={10} fontWeight={800} fill="#5C5449">
                  23.8 ft tunnel
                </text>

                {/* Faint full preview trajectories */}
                <polyline points={buildPolyline(sol.sample1, 1, 24)} fill="none" stroke={colA} strokeOpacity={0.22} strokeWidth={1.5} strokeDasharray="3 3" />
                <polyline points={buildPolyline(sol.sample2, 1, 24)} fill="none" stroke={colB} strokeOpacity={0.22} strokeWidth={1.5} strokeDasharray="3 3" />

                {/* Animated flight trails */}
                <polyline points={buildPolyline(sol.sample1, u1, 28)} fill="none" stroke={colA} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
                <polyline points={buildPolyline(sol.sample2, u2, 28)} fill="none" stroke={colB} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />

                {/* Separation line once both pitches arrive */}
                {u1 >= 0.99 && u2 >= 0.99 && (
                  <line
                    x1={sol.plate1.sx}
                    y1={sol.plate1.sy}
                    x2={sol.plate2.sx}
                    y2={sol.plate2.sy}
                    stroke={INK_RULE}
                    strokeWidth={1.2}
                    strokeDasharray="2 2"
                  />
                )}

                {/* Animated Pitch Balls */}
                {ball1 && (
                  <g>
                    <circle cx={ball1.sx} cy={ball1.sy} r={ball1.r} fill={colA} stroke="#FFFFFF" strokeWidth={1.5} />
                    {u1 >= 0.99 && (
                      <text x={ball1.sx + ball1.r + 5} y={ball1.sy + 4} fontSize={11} fontWeight={900} fill={colA}>
                        {pitchA.code}
                      </text>
                    )}
                  </g>
                )}
                {ball2 && (
                  <g>
                    <circle cx={ball2.sx} cy={ball2.sy} r={ball2.r} fill={colB} stroke="#FFFFFF" strokeWidth={1.5} />
                    {u2 >= 0.99 && (
                      <text x={ball2.sx + ball2.r + 5} y={ball2.sy + 4} fontSize={11} fontWeight={900} fill={colB}>
                        {pitchB.code}
                      </text>
                    )}
                  </g>
                )}
              </svg>

              {/* Separation & Timing Readout Strip */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
                  gap: 8,
                  borderTop: `1px solid ${BORDER}`,
                  paddingTop: 10,
                  fontSize: 12,
                }}
              >
                <div>
                  <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase', color: C.mute }}>
                    Post-tunnel break
                  </div>
                  <div style={{ fontSize: 16, fontWeight: 900, color: C.ink }}>
                    {sol.plateSepIn.toFixed(1)} in
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase', color: C.mute }}>
                    Arrival timing gap
                  </div>
                  <div style={{ fontSize: 16, fontWeight: 900, color: Math.abs(sol.arrivalGapMs) >= 35 ? C.orangeText : C.ink }}>
                    {sol.arrivalGapMs >= 0 ? `+${sol.arrivalGapMs}` : sol.arrivalGapMs} ms
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase', color: C.mute }}>
                    Velo separation
                  </div>
                  <div style={{ fontSize: 16, fontWeight: 900, color: C.ink }}>
                    {Math.abs((pitchA.velo ?? 0) - (pitchB.velo ?? 0)).toFixed(1)} mph
                  </div>
                </div>
              </div>
            </div>

            {/* Right: Pitch Pair Selectors + Real Spin & Movement Telemetry */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12, justifyContent: 'space-between' }}>
              <div className="pts-telemetry">
                {[
                  { slot: 0 as const, label: 'Pitch A (Tunnel Anchor)', p: pitchA, color: colA },
                  { slot: 1 as const, label: 'Pitch B (Break Counter)', p: pitchB, color: colB },
                ].map(item => (
                  <div
                    key={item.slot}
                    style={{
                      background: C.cream,
                      border: `1px solid ${BORDER}`,
                      borderRadius: 8,
                      padding: '12px 14px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 10,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                      <span style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: C.mute }}>
                        {item.label}
                      </span>
                      <span aria-hidden style={{ width: 9, height: 9, borderRadius: 2, background: item.color }} />
                    </div>

                    <select
                      aria-label={item.label}
                      value={item.p.code}
                      onChange={e => updatePair(item.slot, e.target.value)}
                      style={{
                        minHeight: 44,
                        width: '100%',
                        padding: '0 10px',
                        borderRadius: 4,
                        border: `1px solid ${BORDER_STRONG}`,
                        background: '#FFFFFF',
                        color: C.ink,
                        fontSize: 13.5,
                        fontWeight: 800,
                        fontFamily: SANS,
                        cursor: 'pointer',
                      }}
                    >
                      {validPitches.map(vp => (
                        <option key={vp.code} value={vp.code}>
                          {pitchLabel(vp.code)} ({vp.velo?.toFixed(1)} mph)
                        </option>
                      ))}
                    </select>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <SpinBall
                        code={item.p.code}
                        spin={{ rpm: item.p.rpm, ivb: item.p.ivb, hb: item.p.hb }}
                        size={30}
                        paused={reducedMotion}
                      />
                      <div style={{ fontSize: 12, color: C.body, lineHeight: 1.4 }}>
                        <div>
                          <b style={{ color: C.ink }}>{item.p.velo?.toFixed(1)} mph</b>
                          {item.p.rpm != null ? ` · ${Math.round(item.p.rpm).toLocaleString()} rpm` : ''}
                        </div>
                        <div>
                          IVB <b style={{ color: C.ink }}>{item.p.ivb != null ? `${item.p.ivb >= 0 ? '+' : ''}${item.p.ivb.toFixed(1)}"` : '-'}</b> · HB{' '}
                          <b style={{ color: C.ink }}>{item.p.hb != null ? `${item.p.hb >= 0 ? '+' : ''}${item.p.hb.toFixed(1)}"` : '-'}</b>
                        </div>
                      </div>
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: `1px solid ${BORDER}`, paddingTop: 8, fontSize: 12 }}>
                      <span style={{ color: C.mute }}>Usage: <b style={{ color: C.ink }}>{item.p.usagePct != null ? `${item.p.usagePct.toFixed(0)}%` : '-'}</b></span>
                      <span style={{ color: C.mute }}>Whiff: <b style={{ color: item.p.whiffPct != null && item.p.whiffPct >= 30 ? C.orangeText : C.ink }}>{item.p.whiffPct != null ? `${item.p.whiffPct.toFixed(0)}%` : '-'}</b></span>
                    </div>
                  </div>
                ))}
              </div>

              {/* Analytical Explanation Box */}
              <div
                style={{
                  background: '#FFFFFF',
                  border: `1px solid ${BORDER}`,
                  borderRadius: 8,
                  padding: '12px 14px',
                  fontSize: 13,
                  color: C.body,
                  lineHeight: 1.5,
                }}
              >
                <div style={{ fontSize: 10.5, fontWeight: 900, letterSpacing: '0.08em', textTransform: 'uppercase', color: NAVY, marginBottom: 4 }}>
                  Why this pair works
                </div>
                Hitters have roughly 150 milliseconds to commit at the 23.8-foot tunnel point. Pairing {pitcher.name}&apos;s{' '}
                <b style={{ color: C.ink }}>{pitchLabel(pitchA.code).toLowerCase()}</b> ({pitchA.velo?.toFixed(1)} mph) with the{' '}
                <b style={{ color: C.ink }}>{pitchLabel(pitchB.code).toLowerCase()}</b> ({pitchB.velo?.toFixed(1)} mph) creates{' '}
                <b style={{ color: C.ink }}>{sol.plateSepIn.toFixed(1)} inches</b> of late plate separation
                {Math.abs(sol.arrivalGapMs) >= 10
                  ? ` and a ${Math.abs(sol.arrivalGapMs)}-millisecond timing disruption`
                  : ''}{' '}
                (n = {pitchA.pitches + pitchB.pitches} tracked pitches).
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  )
}
