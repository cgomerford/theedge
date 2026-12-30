'use client'

// src/components/field-running/SendOrHoldClient.tsx
//
// 30-Ballpark Satellite Send-or-Hold Decision Map:
//   - Exit Velocity (70-112 mph) + Hit Type (Grounder past IF, Line Drive, Pop-Up / Bloop) govern how fast the ball
//     reaches the outfield, directly shifting where a runner ALWAYS scores no matter what vs where he must hold.
//   - Clear 3-zone satellite overlay:
//       Green = ALWAYS SCORES / SAFE SEND (margin >= +0.35s)
//       Amber = PLAY AT PLATE / BANG-BANG (-0.35s to +0.35s)
//       Red   = HOLD / THROWN OUT (margin <= -0.35s)
//   - Live % of fair outfield coverage bar, Runner headshot & Savant sprint speed, tap-anywhere stopwatch breakdown.

import { useEffect, useMemo, useRef, useState } from 'react'
import { C, SANS } from '@/components/team/ui'
import PARKS from '@/lib/lab-profile/parks.json'
import { playerHeadshotUrl } from '@/lib/mlb'
import {
  applyAnchorNudge,
  buildSatelliteTiles,
  getParkAnchor,
  isIndoorPark,
  subscribeParkAnchors,
} from '@/lib/lab-profile/park-satellite'
import SatelliteAlignerBar, { ZERO_NUDGE, type AnchorNudge } from '@/components/defense-lab/SatelliteAlignerBar'
import { useTabShareCard, type TabShareCardSpec } from '@/components/lab-profile/TabShareContext'
import {
  ALIGNMENT_PRESETS,
  DEFAULT_EV_BY_BALL_TYPE,
  DEFAULT_SEND_HOLD_PARAMS,
  SCENARIO_META,
  SEND_HOLD_ASSUMPTIONS,
  evaluateSendOrHold,
  polarToFieldFt,
  resolveOutfielders,
  type AlignmentPresetKey,
  type BaseScenario,
  type OutfieldAlignment,
  type OutfieldArms,
  type OutfieldBallType,
  type OutfieldPos,
  type SendHoldParams,
} from '@/lib/field-running/send-or-hold'
import type { OutfieldPreset, RunnerOption } from '@/lib/field-running/data'

type Tab = 'map' | 'assumptions'
type MapSurface = 'satellite' | 'tactical'
type TapMode = 'ball' | OutfieldPos
type Park = (typeof PARKS)[number]

const BLUE_PRIMARY = C.orange
const BLUE_TINT = C.orangeTint
const BLUE_INK = C.orangeText
const GREEN_SAFE = '#15803D'
const GREEN_TINT = '#F0FDF4'
const AMBER_CLOSE = '#B45309'
const AMBER_TINT = '#FFFBEB'
const RED_HOLD = '#DC2626'
const RED_TINT = '#FEF2F2'

const SAFE_THRESHOLD = 0.35 // >= +0.35 s = runner always beats throw cleanly
const HOLD_THRESHOLD = -0.35 // <= -0.35 s = outfielder cuts runner down cleanly

const SVG_W = 600
const SVG_H = 470
const HOME_SVG_X = 300
const HOME_SVG_Y = 440
const SVG_PX_PER_FT = 0.96

function toSvg(xFt: number, yFt: number): [number, number] {
  return [HOME_SVG_X + xFt * SVG_PX_PER_FT, HOME_SVG_Y - yFt * SVG_PX_PER_FT]
}

function fromSvg(sx: number, sy: number): [number, number] {
  return [Math.round((sx - HOME_SVG_X) / SVG_PX_PER_FT), Math.round((HOME_SVG_Y - sy) / SVG_PX_PER_FT)]
}

function fenceDistAt(park: Park, deg: number): number {
  const pts = park.fence.map(([x, y]) => [(Math.atan2(x, y) * 180) / Math.PI, Math.hypot(x, y)])
  const d = Math.max(pts[0][0], Math.min(pts[pts.length - 1][0], deg))
  const i = Math.max(1, pts.findIndex(p => p[0] >= d))
  const [a, b] = [pts[i - 1], pts[i]]
  return a[1] + ((b[1] - a[1]) * (d - a[0])) / (b[0] - a[0] || 1)
}

function extractZeroContour(
  angles: number[],
  radii: number[],
  grid: number[][],
  park: Park,
): { x1: number; y1: number; x2: number; y2: number }[] {
  const segs: { x1: number; y1: number; x2: number; y2: number }[] = []
  const ptAt = (ia: number, ir: number): [number, number] => {
    const rad = (angles[ia] * Math.PI) / 180
    return toSvg(Math.sin(rad) * radii[ir], Math.cos(rad) * radii[ir])
  }
  const interp = (p1: [number, number], v1: number, p2: [number, number], v2: number): [number, number] => {
    const t = Math.abs(v2 - v1) < 1e-6 ? 0.5 : -v1 / (v2 - v1)
    return [p1[0] + (p2[0] - p1[0]) * t, p1[1] + (p2[1] - p1[1]) * t]
  }

  for (let ia = 0; ia < angles.length - 1; ia++) {
    const midDeg = (angles[ia] + angles[ia + 1]) / 2
    const fenceMax = fenceDistAt(park, midDeg)
    for (let ir = 0; ir < radii.length - 1; ir++) {
      if (radii[ir] > fenceMax) continue
      const v00 = grid[ia][ir]
      const v10 = grid[ia + 1][ir]
      const v11 = grid[ia + 1][ir + 1]
      const v01 = grid[ia][ir + 1]
      const p00 = ptAt(ia, ir)
      const p10 = ptAt(ia + 1, ir)
      const p11 = ptAt(ia + 1, ir + 1)
      const p01 = ptAt(ia, ir + 1)

      const crossings: [number, number][] = []
      if ((v00 < 0) !== (v10 < 0)) crossings.push(interp(p00, v00, p10, v10))
      if ((v10 < 0) !== (v11 < 0)) crossings.push(interp(p10, v10, p11, v11))
      if ((v11 < 0) !== (v01 < 0)) crossings.push(interp(p11, v11, p01, v01))
      if ((v01 < 0) !== (v00 < 0)) crossings.push(interp(p01, v01, p00, v00))

      if (crossings.length === 2) {
        segs.push({ x1: crossings[0][0], y1: crossings[0][1], x2: crossings[1][0], y2: crossings[1][1] })
      } else if (crossings.length === 4) {
        segs.push({ x1: crossings[0][0], y1: crossings[0][1], x2: crossings[1][0], y2: crossings[1][1] })
        segs.push({ x1: crossings[2][0], y1: crossings[2][1], x2: crossings[3][0], y2: crossings[3][1] })
      }
    }
  }
  return segs
}

export default function SendOrHoldClient({
  runners,
  outfields,
  initialParkTeamId,
  initialOutfieldAbbrev,
}: {
  runners: RunnerOption[]
  outfields: OutfieldPreset[]
  initialParkTeamId?: number
  initialOutfieldAbbrev?: string
}) {
  const [tab, setTab] = useState<Tab>('map')
  const [surface, setSurface] = useState<MapSurface>('satellite')
  const [tapMode, setTapMode] = useState<TapMode>('ball')
  const [scenario, setScenario] = useState<BaseScenario>('2b_to_home')
  const [parkTeamId, setParkTeamId] = useState<number>(
    initialParkTeamId ?? PARKS.find(p => p.teamId === 143)?.teamId ?? PARKS[0].teamId,
  )
  const [runnerId, setRunnerId] = useState<number>(runners[0]?.id ?? 607208)
  const [outfieldAbbrev, setOutfieldAbbrev] = useState<string>(initialOutfieldAbbrev ?? outfields[0]?.teamAbbrev ?? 'MLB')
  const [alignmentKey, setAlignmentKey] = useState<AlignmentPresetKey>('standard')
  const [customAlignment, setCustomAlignment] = useState<OutfieldAlignment | null>(null)
  const [customArms, setCustomArms] = useState<Omit<OutfieldArms, 'alignment'> | null>(null)
  const [outs, setOuts] = useState<0 | 1 | 2>(1)
  const [ballType, setBallType] = useState<OutfieldBallType>('liner')
  const [exitVeloMph, setExitVeloMph] = useState<number>(DEFAULT_EV_BY_BALL_TYPE.liner)
  const [params, setParams] = useState<SendHoldParams>(DEFAULT_SEND_HOLD_PARAMS)
  const [probe, setProbe] = useState<{ x: number; y: number }>({ x: -84, y: 245 })
  const [showAlignNudge, setShowAlignNudge] = useState(false)
  const [dimOverlay, setDimOverlay] = useState(true)
  const [anchorTick, setAnchorTick] = useState(0)
  const [nudge, setNudge] = useState<{ parkId: number; v: AnchorNudge }>({ parkId: 143, v: ZERO_NUDGE })
  const dragRef = useRef<{ x: number; y: number; start: AnchorNudge } | null>(null)

  useEffect(() => subscribeParkAnchors(() => setAnchorTick(t => t + 1)), [])

  const activePark = useMemo(() => PARKS.find(p => p.teamId === parkTeamId) ?? PARKS[0], [parkTeamId])
  const runner = runners.find(r => r.id === runnerId) ?? runners[0]
  const ofPreset = outfields.find(o => o.teamAbbrev === outfieldAbbrev) ?? outfields[0]

  const alignment: OutfieldAlignment = useMemo(
    () => customAlignment ?? ALIGNMENT_PRESETS[alignmentKey].positions,
    [customAlignment, alignmentKey],
  )

  const arms: OutfieldArms = useMemo(
    () => ({
      ...(customArms ?? {
        lfMph: ofPreset.lfMph,
        cfMph: ofPreset.cfMph,
        rfMph: ofPreset.rfMph,
        lfName: ofPreset.lfName,
        cfName: ofPreset.cfName,
        rfName: ofPreset.rfName,
        lfSprintFps: ofPreset.lfSprintFps,
        cfSprintFps: ofPreset.cfSprintFps,
        rfSprintFps: ofPreset.rfSprintFps,
      }),
      alignment,
    }),
    [customArms, ofPreset, alignment],
  )

  const outfielders = useMemo(() => resolveOutfielders(arms), [arms])
  const meta = SCENARIO_META[scenario]

  const probeEval = useMemo(
    () => evaluateSendOrHold(probe.x, probe.y, runner.sprintSpeed, arms, outs, ballType, params, scenario, exitVeloMph),
    [probe, runner.sprintSpeed, arms, outs, ballType, params, scenario, exitVeloMph],
  )

  const indoorPark = isIndoorPark(activePark.teamId)
  const curNudge = nudge.parkId === activePark.teamId ? nudge.v : ZERO_NUDGE
  const baseAnchor = useMemo(() => {
    void anchorTick
    return indoorPark ? null : getParkAnchor(activePark.teamId)
  }, [activePark.teamId, anchorTick, indoorPark])
  const activeAnchor = useMemo(
    () => (baseAnchor ? applyAnchorNudge(baseAnchor, curNudge) : null),
    [baseAnchor, curNudge],
  )

  const satData = useMemo(
    () => (activeAnchor ? buildSatelliteTiles(activeAnchor, SVG_PX_PER_FT) : null),
    [activeAnchor],
  )

  const updateNudge = (updater: (prev: AnchorNudge) => AnchorNudge) => {
    setNudge(prev => {
      const base = prev.parkId === activePark.teamId ? prev.v : ZERO_NUDGE
      return { parkId: activePark.teamId, v: updater(base) }
    })
  }

  const handleSvgPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!showAlignNudge) return
    e.currentTarget.setPointerCapture(e.pointerId)
    dragRef.current = { x: e.clientX, y: e.clientY, start: curNudge }
  }

  const handleSvgPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!showAlignNudge || !dragRef.current) return
    const rect = e.currentTarget.getBoundingClientRect()
    const pxPerSvg = rect.width / SVG_W || 1
    const dxFt = Math.round((e.clientX - dragRef.current.x) / (pxPerSvg * SVG_PX_PER_FT))
    const dyFt = Math.round((dragRef.current.y - e.clientY) / (pxPerSvg * SVG_PX_PER_FT))
    const start = dragRef.current.start
    setNudge({ parkId: activePark.teamId, v: { ...start, dxFt: start.dxFt + dxFt, dyFt: start.dyFt + dyFt } })
  }

  const handleSvgPointerUp = () => {
    dragRef.current = null
  }

  const fencePath = useMemo(() => {
    const pts = activePark.fence.map(([x, y]) => toSvg(x, y))
    const [hx0, hy0] = toSvg(0, 0)
    return `M${hx0} ${hy0} ${pts.map(([x, y]) => `L${x.toFixed(1)} ${y.toFixed(1)}`).join(' ')} Z`
  }, [activePark])

  // Polar heat-map grid + exact 0.00s tie contour + area share for Green (Always Safe) / Amber / Red
  const { cells, contourSegs, zonePct } = useMemo(() => {
    const angles: number[] = []
    for (let deg = -45; deg <= 45; deg += 3) angles.push(deg)
    const radii: number[] = []
    for (let r = 145; r <= 425; r += 10) radii.push(r)

    const grid: number[][] = angles.map(deg => {
      const rad = (deg * Math.PI) / 180
      return radii.map(
        r =>
          evaluateSendOrHold(
            Math.sin(rad) * r,
            Math.cos(rad) * r,
            runner.sprintSpeed,
            arms,
            outs,
            ballType,
            params,
            scenario,
            exitVeloMph,
          ).marginSec,
      )
    })

    const out: { key: string; d: string; margin: number }[] = []
    let safeArea = 0
    let closeArea = 0
    let holdArea = 0

    for (let ia = 0; ia < angles.length - 1; ia++) {
      const a0 = (angles[ia] * Math.PI) / 180
      const a1 = (angles[ia + 1] * Math.PI) / 180
      const midDeg = (angles[ia] + angles[ia + 1]) / 2
      const fenceMax = fenceDistAt(activePark, midDeg)
      for (let ir = 0; ir < radii.length - 1; ir++) {
        const r0 = radii[ir]
        if (r0 >= fenceMax) continue
        const r1 = Math.min(fenceMax, radii[ir + 1])
        const avgMargin = (grid[ia][ir] + grid[ia + 1][ir] + grid[ia + 1][ir + 1] + grid[ia][ir + 1]) / 4
        const cellArea = (r1 * r1 - r0 * r0) * 0.5
        if (avgMargin >= SAFE_THRESHOLD) safeArea += cellArea
        else if (avgMargin <= HOLD_THRESHOLD) holdArea += cellArea
        else closeArea += cellArea

        const p1 = toSvg(Math.sin(a0) * r0, Math.cos(a0) * r0)
        const p2 = toSvg(Math.sin(a1) * r0, Math.cos(a1) * r0)
        const p3 = toSvg(Math.sin(a1) * r1, Math.cos(a1) * r1)
        const p4 = toSvg(Math.sin(a0) * r1, Math.cos(a0) * r1)
        out.push({
          key: `${ia}:${ir}`,
          d: `M${p1[0].toFixed(1)} ${p1[1].toFixed(1)}L${p2[0].toFixed(1)} ${p2[1].toFixed(1)}L${p3[0].toFixed(1)} ${p3[1].toFixed(1)}L${p4[0].toFixed(1)} ${p4[1].toFixed(1)}Z`,
          margin: avgMargin,
        })
      }
    }

    const totalArea = safeArea + closeArea + holdArea || 1
    const segs = extractZeroContour(angles, radii, grid, activePark)
    return {
      cells: out,
      contourSegs: segs,
      zonePct: {
        safe: Math.round((safeArea / totalArea) * 100),
        close: Math.round((closeArea / totalArea) * 100),
        hold: Math.round((holdArea / totalArea) * 100),
      },
    }
  }, [activePark, runner.sprintSpeed, arms, outs, ballType, params, scenario, exitVeloMph])

  const shareSpec = useMemo<TabShareCardSpec>(() => ({
    tabKey: 'defense-send-or-hold',
    tabLabel: 'Send or Hold',
    season: 2026,
    headline: `${runner.name} (${runner.sprintSpeed.toFixed(1)} ft/s) at ${activePark.name}: ${zonePct.safe}% of outfield is an automatic send at ${exitVeloMph} mph`,
    sampleNote: `${meta.label} · ${exitVeloMph} mph ${ballType === 'drop_ball' ? 'bloop' : ballType} · ${outs} out`,
    subject: {
      name: runner.name,
      playerId: runner.id,
      teamId: activePark.teamId,
      teamName: activePark.name,
      facts: `${runner.sprintSpeed.toFixed(1)} ft/s sprint · ${exitVeloMph} mph EV`,
    },
    kpis: [
      { label: 'Always Scores', value: `${zonePct.safe}%`, sub: 'of fair outfield', accent: 'good' },
      { label: 'Bang-Bang Band', value: `${zonePct.close}%`, sub: '±0.35s play', accent: 'orange' },
      { label: 'Hold / Out', value: `${zonePct.hold}%`, sub: 'throw beats runner', accent: 'bad' },
      { label: 'Spot Margin', value: `${probeEval.marginSec >= 0 ? '+' : ''}${probeEval.marginSec.toFixed(2)}s`, sub: `Ball ${probeEval.ballTravelSec.toFixed(2)}s`, accent: probeEval.marginSec >= 0 ? 'good' : 'bad' },
    ],
    visual: {
      kind: 'bars',
      title: `Outfield Decision Split (${exitVeloMph} mph ${ballType === 'drop_ball' ? 'Bloop' : ballType})`,
      subtitle: `${meta.label} vs ${ofPreset.teamName}`,
      rows: [
        { label: 'Always Scores (Safe Send)', valueText: `${zonePct.safe}%`, detail: 'margin ≥ +0.35s', fill: zonePct.safe / 100, color: '#16A34A' },
        { label: 'Play at Base (Bang-Bang)', valueText: `${zonePct.close}%`, detail: '-0.35s to +0.35s', fill: zonePct.close / 100, color: '#F59E0B' },
        { label: 'Hold / Thrown Out', valueText: `${zonePct.hold}%`, detail: 'margin ≤ -0.35s', fill: zonePct.hold / 100, color: '#DC2626' },
      ],
    },
  }), [runner, activePark, zonePct, exitVeloMph, ballType, outs, meta.label, probeEval.marginSec, probeEval.ballTravelSec, ofPreset.teamName])
  useTabShareCard(shareSpec)

  const cellColor = (m: number) => {
    const onSat = surface === 'satellite' && satData != null
    const dimScale = showAlignNudge && dimOverlay ? 0.28 : 1
    if (m >= SAFE_THRESHOLD) {
      const intensity = Math.min(1, (m - SAFE_THRESHOLD) / 1.2)
      const alpha = ((onSat ? 0.30 + intensity * 0.24 : 0.30 + intensity * 0.38) * dimScale).toFixed(2)
      return `rgba(22, 163, 74, ${alpha})`
    }
    if (m <= HOLD_THRESHOLD) {
      const intensity = Math.min(1, (Math.abs(m) - Math.abs(HOLD_THRESHOLD)) / 1.2)
      const alpha = ((onSat ? 0.30 + intensity * 0.26 : 0.28 + intensity * 0.40) * dimScale).toFixed(2)
      return `rgba(220, 38, 38, ${alpha})`
    }
    const alpha = ((onSat ? 0.34 : 0.40) * dimScale).toFixed(2)
    return `rgba(245, 158, 11, ${alpha})`
  }

  const probeZone =
    probeEval.marginSec >= SAFE_THRESHOLD
      ? { label: 'ALWAYS SCORES · SAFE SEND', short: 'SAFE', color: GREEN_SAFE, tint: GREEN_TINT, border: '#86EFAC' }
      : probeEval.marginSec <= HOLD_THRESHOLD
        ? { label: 'HOLD RUNNER · THROWN OUT', short: 'HOLD', color: RED_HOLD, tint: RED_TINT, border: '#FCA5A5' }
        : { label: 'BANG-BANG · PLAY AT BASE', short: 'CLOSE', color: AMBER_CLOSE, tint: AMBER_TINT, border: '#FCD34D' }

  const [pxSvg, pySvg] = toSvg(probe.x, probe.y)
  const [hx, hy] = toSvg(0, 0)
  const [b1x, b1y] = toSvg(63.64, 63.64)
  const [b2x, b2y] = toSvg(0, 127.28)
  const [b3x, b3y] = toSvg(-63.64, 63.64)
  const [txSvg, tySvg] = toSvg(meta.targetFt.x, meta.targetFt.y)
  const [defStartX, defStartY] = toSvg(probeEval.defenderStartFt.x, probeEval.defenderStartFt.y)

  const infielders: { pos: string; x: number; y: number }[] = [
    { pos: '3B', x: -64, y: 94 },
    { pos: 'SS', x: -34, y: 136 },
    { pos: '2B', x: 34, y: 136 },
    { pos: '1B', x: 64, y: 94 },
  ]

  const updateOutfielderField = (pos: OutfieldPos, field: 'armMph' | 'sprintFps' | 'depthFt', val: number) => {
    if (field === 'depthFt') {
      const clamped = Math.max(185, Math.min(395, val))
      setCustomAlignment({
        ...alignment,
        [pos]: { ...alignment[pos], depthFt: clamped },
      })
      return
    }
    const base = {
      lfMph: arms.lfMph,
      cfMph: arms.cfMph,
      rfMph: arms.rfMph,
      lfName: arms.lfName,
      cfName: arms.cfName,
      rfName: arms.rfName,
      lfSprintFps: arms.lfSprintFps,
      cfSprintFps: arms.cfSprintFps,
      rfSprintFps: arms.rfSprintFps,
    }
    if (field === 'armMph') {
      const k = pos === 'LF' ? 'lfMph' : pos === 'CF' ? 'cfMph' : 'rfMph'
      setCustomArms({ ...base, [k]: Math.max(65, Math.min(105, val)) })
    } else {
      const k = pos === 'LF' ? 'lfSprintFps' : pos === 'CF' ? 'cfSprintFps' : 'rfSprintFps'
      setCustomArms({ ...base, [k]: Math.max(22, Math.min(31.5, val)) })
    }
  }

  const handleFieldTap = (e: React.MouseEvent<SVGSVGElement>) => {
    if (showAlignNudge) return
    const svgEl = e.currentTarget
    const pt = svgEl.createSVGPoint()
    pt.x = e.clientX
    pt.y = e.clientY
    const ctm = svgEl.getScreenCTM()
    const local = ctm ? pt.matrixTransform(ctm.inverse()) : { x: HOME_SVG_X, y: HOME_SVG_Y - 240 }
    const [nx, ny] = fromSvg(local.x, local.y)
    const dist = Math.hypot(nx, ny)
    const deg = (Math.atan2(nx, Math.max(1, ny)) * 180) / Math.PI
    const fenceMax = fenceDistAt(activePark, deg)
    if (dist < 145 || dist > fenceMax || Math.abs(deg) > 45) return

    if (tapMode === 'ball') {
      setProbe({ x: nx, y: ny })
    } else {
      setCustomAlignment({
        ...alignment,
        [tapMode]: { depthFt: Math.round(dist), angleDeg: Math.round(deg) },
      })
      setTapMode('ball')
    }
  }

  const fieldStyle = {
    minHeight: 40,
    padding: '0 10px',
    borderRadius: 6,
    border: `1px solid ${C.lineStrong}`,
    background: '#FFFFFF',
    fontFamily: 'inherit',
    fontSize: 13,
    fontWeight: 700,
    color: C.ink,
    width: '100%',
  } as const

  const runnerPathPts =
    scenario === '1b_to_3b'
      ? `${b1x},${b1y} ${b2x},${b2y} ${b3x},${b3y}`
      : scenario === '3b_tag_home'
        ? `${b3x},${b3y} ${hx},${hy}`
        : `${b2x},${b2y} ${b3x},${b3y} ${hx},${hy}`

  const runnerStartSvg = scenario === '1b_to_3b' ? [b1x, b1y] : scenario === '3b_tag_home' ? [b3x, b3y] : [b2x, b2y]
  const onSatellite = !indoorPark && surface === 'satellite' && satData != null

  return (
    <div style={{ display: 'grid', gap: 18, fontFamily: SANS, fontVariantNumeric: 'tabular-nums', color: C.ink }}>
      {/* Clean Header & Scenario Bar */}
      <section style={{ border: `1px solid ${C.line}`, borderTop: `3px solid ${BLUE_PRIMARY}`, borderRadius: 10, padding: 18, background: '#FFFFFF' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
          <div>
            <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '.12em', textTransform: 'uppercase', color: BLUE_INK }}>
              Satellite Send or Hold · Exit Velocity &amp; Outfield Kinematics
            </div>
            <h2 style={{ margin: '4px 0 6px', fontSize: 'clamp(22px, 2.6vw, 30px)', fontWeight: 800, letterSpacing: '-.02em', lineHeight: 1.1 }}>
              {meta.coach} Map: {meta.label}
            </h2>
            <p style={{ margin: 0, fontSize: 13.5, color: C.body, maxWidth: 820 }}>
              Where a ball lands is only half the story: how fast it gets there sets when the outfielder fields it. Dial in hit type, exit velocity, and runner speed to map the exact green zone where the runner always reaches {meta.targetLabel.toLowerCase()}.
            </p>
          </div>

          <div style={{ display: 'inline-flex', gap: 4, padding: 3, background: C.sand, border: `1px solid ${C.line}`, borderRadius: 8 }}>
            {([
              ['map', 'Satellite Map'],
              ['assumptions', `Model Assumptions (${SEND_HOLD_ASSUMPTIONS.length})`],
            ] as const).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                aria-pressed={tab === k}
                onClick={() => setTab(k)}
                style={{
                  minHeight: 40,
                  padding: '0 13px',
                  border: 0,
                  borderRadius: 6,
                  background: tab === k ? '#FFFFFF' : 'transparent',
                  outline: tab === k ? `1px solid ${C.lineStrong}` : 'none',
                  color: tab === k ? BLUE_INK : C.ink,
                  fontFamily: 'inherit',
                  fontSize: 12.5,
                  fontWeight: tab === k ? 800 : 600,
                  cursor: 'pointer',
                }}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>

        {/* Base Scenario Switcher */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 14, paddingTop: 12, borderTop: `1px solid ${C.line}` }}>
          {(['2b_to_home', '1b_to_3b', '3b_tag_home'] as BaseScenario[]).map(sc => (
            <button
              key={sc}
              type="button"
              aria-pressed={scenario === sc}
              onClick={() => {
                setScenario(sc)
                setProbe(sc === '1b_to_3b' ? { x: 92, y: 245 } : { x: -84, y: 245 })
              }}
              style={{
                minHeight: 42,
                padding: '0 14px',
                borderRadius: 8,
                border: `1px solid ${scenario === sc ? BLUE_PRIMARY : C.lineStrong}`,
                background: scenario === sc ? BLUE_TINT : '#FFFFFF',
                color: scenario === sc ? BLUE_INK : C.ink,
                fontFamily: 'inherit',
                fontSize: 13,
                fontWeight: 800,
                cursor: 'pointer',
              }}
            >
              {SCENARIO_META[sc].label}
            </button>
          ))}
        </div>
      </section>

      {/* TAB 1: SATELLITE DECISION MAP */}
      {tab === 'map' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(330px, 1fr))', gap: 18, alignItems: 'start' }}>
          {/* Left Control Stack */}
          <section style={{ border: `1px solid ${C.line}`, borderRadius: 10, padding: 16, background: '#FFFFFF', display: 'grid', gap: 13 }}>
            {/* Ballpark + Runner */}
            <div style={{ display: 'grid', gap: 10 }}>
              <div>
                <label style={{ display: 'block', fontSize: 10.5, fontWeight: 800, textTransform: 'uppercase', color: C.mute, marginBottom: 4 }}>
                  MLB Ballpark (Real Fence + Satellite)
                </label>
                <select value={parkTeamId} onChange={e => setParkTeamId(Number(e.target.value))} style={fieldStyle}>
                  {PARKS.map(pk => (
                    <option key={pk.teamId} value={pk.teamId}>{pk.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: 10.5, fontWeight: 800, textTransform: 'uppercase', color: BLUE_INK, marginBottom: 4 }}>
                  Base Runner (Savant Sprint Speed)
                </label>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={playerHeadshotUrl(runner.id, 120)}
                    alt={runner.name}
                    width={42}
                    height={42}
                    style={{ borderRadius: '50%', objectFit: 'cover', objectPosition: 'top', border: `1.5px solid ${C.line}`, background: '#F1F5F9', flexShrink: 0 }}
                  />
                  <select value={runnerId} onChange={e => setRunnerId(Number(e.target.value))} style={fieldStyle}>
                    {runners.map(r => (
                      <option key={r.id} value={r.id}>{r.name} ({r.team}) · {r.sprintSpeed.toFixed(1)} ft/s</option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {/* Hit Type + Exit Velocity Slider (the core physics driver) */}
            {scenario !== '3b_tag_home' && (
              <div style={{ padding: 12, borderRadius: 8, background: '#F8FAFC', border: `1px solid ${C.line}`, display: 'grid', gap: 11 }}>
                <div>
                  <div style={{ fontSize: 10.5, fontWeight: 800, textTransform: 'uppercase', color: C.mute, marginBottom: 5 }}>Hit Type</div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
                    {([
                      ['grounder', 'Grounder past IF'],
                      ['liner', 'Line drive'],
                      ['drop_ball', 'Pop-up / bloop'],
                    ] as const).map(([k, l]) => (
                      <button
                        key={k}
                        type="button"
                        aria-pressed={ballType === k}
                        onClick={() => {
                          setBallType(k)
                          setExitVeloMph(DEFAULT_EV_BY_BALL_TYPE[k])
                        }}
                        style={{
                          minHeight: 40,
                          borderRadius: 6,
                          border: `1px solid ${ballType === k ? BLUE_PRIMARY : C.lineStrong}`,
                          background: ballType === k ? BLUE_TINT : '#FFFFFF',
                          color: ballType === k ? BLUE_INK : C.ink,
                          fontWeight: 700,
                          cursor: 'pointer',
                          fontFamily: 'inherit',
                          fontSize: 11.5,
                        }}
                      >
                        {l}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Exit Velocity Slider */}
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 4 }}>
                    <label htmlFor="soh-ev-slider" style={{ fontSize: 10.5, fontWeight: 800, textTransform: 'uppercase', color: BLUE_INK }}>
                      Exit Velocity (Ball Speed to OF)
                    </label>
                    <span style={{ fontSize: 14, fontWeight: 800, color: C.ink }}>
                      {exitVeloMph} mph{' '}
                      <span style={{ fontSize: 11.5, fontWeight: 600, color: C.mute }}>
                        ({probeEval.ballTravelSec.toFixed(2)}s to spot)
                      </span>
                    </span>
                  </div>
                  <input
                    id="soh-ev-slider"
                    type="range"
                    min={70}
                    max={112}
                    step={1}
                    value={exitVeloMph}
                    onChange={e => setExitVeloMph(Number(e.target.value))}
                    style={{ width: '100%', accentColor: BLUE_PRIMARY, cursor: 'pointer' }}
                  />
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6, marginTop: 4 }}>
                    {([
                      [76, '76 mph Soft'],
                      [92, '92 mph Avg'],
                      [106, '106 mph Hard'],
                    ] as const).map(([v, lbl]) => (
                      <button
                        key={v}
                        type="button"
                        onClick={() => setExitVeloMph(v)}
                        style={{
                          flex: 1,
                          minHeight: 30,
                          borderRadius: 5,
                          border: `1px solid ${exitVeloMph === v ? BLUE_PRIMARY : C.line}`,
                          background: exitVeloMph === v ? BLUE_TINT : '#FFFFFF',
                          color: exitVeloMph === v ? BLUE_INK : C.mute,
                          fontSize: 11,
                          fontWeight: 700,
                          cursor: 'pointer',
                          fontFamily: 'inherit',
                        }}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Outs */}
                <div>
                  <div style={{ fontSize: 10.5, fontWeight: 800, textTransform: 'uppercase', color: C.mute, marginBottom: 5 }}>Outs (Sets Runner Jump)</div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
                    {([0, 1, 2] as const).map(o => (
                      <button
                        key={o}
                        type="button"
                        aria-pressed={outs === o}
                        onClick={() => setOuts(o)}
                        style={{
                          minHeight: 38,
                          borderRadius: 6,
                          border: `1px solid ${outs === o ? BLUE_PRIMARY : C.lineStrong}`,
                          background: outs === o ? BLUE_TINT : '#FFFFFF',
                          color: outs === o ? BLUE_INK : C.ink,
                          fontWeight: 800,
                          cursor: 'pointer',
                          fontFamily: 'inherit',
                        }}
                      >
                        {o} {o === 1 ? 'out' : 'outs'}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Outfield & Alignment Selectors */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <div>
                <label style={{ display: 'block', fontSize: 10.5, fontWeight: 800, textTransform: 'uppercase', color: C.mute, marginBottom: 4 }}>
                  Opposing Outfield
                </label>
                <select
                  value={outfieldAbbrev}
                  onChange={e => { setOutfieldAbbrev(e.target.value); setCustomArms(null) }}
                  style={fieldStyle}
                >
                  {outfields.map(o => (
                    <option key={o.teamAbbrev} value={o.teamAbbrev}>
                      {o.teamAbbrev === 'MLB' ? 'MLB Avg OF' : o.teamName}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 10.5, fontWeight: 800, textTransform: 'uppercase', color: C.mute, marginBottom: 4 }}>
                  Outfield Alignment
                </label>
                <select
                  value={alignmentKey}
                  onChange={e => { setAlignmentKey(e.target.value as AlignmentPresetKey); setCustomAlignment(null) }}
                  style={fieldStyle}
                >
                  {(Object.keys(ALIGNMENT_PRESETS) as AlignmentPresetKey[]).map(k => (
                    <option key={k} value={k}>{ALIGNMENT_PRESETS[k].label}</option>
                  ))}
                </select>
              </div>
            </div>

            {/* Outfielder Arm + Defender Speed + Depth Table */}
            <div style={{ borderTop: `1px solid ${C.line}`, paddingTop: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                <span style={{ fontSize: 10.5, fontWeight: 800, textTransform: 'uppercase', color: C.mute }}>
                  Outfielders: Arm, Speed &amp; Depth
                </span>
                {customAlignment && (
                  <button
                    type="button"
                    onClick={() => setCustomAlignment(null)}
                    style={{ border: 0, background: 'none', color: BLUE_INK, fontSize: 11, fontWeight: 700, cursor: 'pointer', padding: 0 }}
                  >
                    Reset spots
                  </button>
                )}
              </div>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                <thead>
                  <tr style={{ color: C.mute, fontSize: 10.5, borderBottom: `1px solid ${C.line}` }}>
                    <th style={{ textAlign: 'left', padding: '4px 2px' }}>Pos</th>
                    <th style={{ textAlign: 'right', padding: '4px 3px' }}>Arm mph</th>
                    <th style={{ textAlign: 'right', padding: '4px 3px' }}>Speed</th>
                    <th style={{ textAlign: 'right', padding: '4px 3px' }}>Depth ft</th>
                    <th style={{ textAlign: 'right', padding: '4px 2px' }}>Spot</th>
                  </tr>
                </thead>
                <tbody>
                  {outfielders.map(of => (
                    <tr key={of.pos} style={{ borderTop: `1px solid ${C.line}`, background: probeEval.sector === of.pos ? BLUE_TINT : 'transparent' }}>
                      <td style={{ padding: '5px 2px', fontWeight: 800 }}>{of.pos}</td>
                      <td style={{ padding: '4px 3px' }}>
                        <input
                          type="number"
                          step="0.5"
                          value={of.armMph}
                          onChange={e => updateOutfielderField(of.pos, 'armMph', Number(e.target.value) || 86)}
                          style={{ ...fieldStyle, minHeight: 32, padding: '0 6px', textAlign: 'right', fontSize: 12 }}
                        />
                      </td>
                      <td style={{ padding: '4px 3px' }}>
                        <input
                          type="number"
                          step="0.2"
                          value={of.sprintFps}
                          onChange={e => updateOutfielderField(of.pos, 'sprintFps', Number(e.target.value) || 28)}
                          style={{ ...fieldStyle, minHeight: 32, padding: '0 6px', textAlign: 'right', fontSize: 12 }}
                        />
                      </td>
                      <td style={{ padding: '4px 3px' }}>
                        <input
                          type="number"
                          step="5"
                          value={of.depthFt}
                          onChange={e => updateOutfielderField(of.pos, 'depthFt', Number(e.target.value) || 295)}
                          style={{ ...fieldStyle, minHeight: 32, padding: '0 6px', textAlign: 'right', fontSize: 12 }}
                        />
                      </td>
                      <td style={{ padding: '4px 2px', textAlign: 'right' }}>
                        <button
                          type="button"
                          aria-pressed={tapMode === of.pos}
                          onClick={() => setTapMode(prev => (prev === of.pos ? 'ball' : of.pos))}
                          style={{
                            minHeight: 32,
                            padding: '0 8px',
                            borderRadius: 6,
                            border: `1px solid ${tapMode === of.pos ? BLUE_PRIMARY : C.lineStrong}`,
                            background: tapMode === of.pos ? BLUE_TINT : '#FFFFFF',
                            color: tapMode === of.pos ? BLUE_INK : C.ink,
                            fontSize: 11,
                            fontWeight: 800,
                            cursor: 'pointer',
                            fontFamily: 'inherit',
                          }}
                        >
                          {tapMode === of.pos ? 'Tap map' : 'Move'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Stopwatch Decision Breakdown Card */}
            <div style={{ padding: 12, borderRadius: 8, background: probeZone.tint, border: `1.5px solid ${probeZone.border}`, display: 'grid', gap: 6 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <span style={{ fontSize: 10.5, fontWeight: 800, textTransform: 'uppercase', color: probeZone.color }}>
                  {probeZone.label}
                </span>
                <span style={{ fontSize: 18, fontWeight: 800, color: probeZone.color }}>
                  {probeEval.marginSec >= 0 ? `+${probeEval.marginSec.toFixed(2)}` : probeEval.marginSec.toFixed(2)} s
                </span>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, fontSize: 12 }}>
                <div style={{ background: 'rgba(255,255,255,0.85)', borderRadius: 6, padding: '7px 9px' }}>
                  <div style={{ fontSize: 10, fontWeight: 800, textTransform: 'uppercase', color: C.mute }}>Runner Clock</div>
                  <div style={{ fontSize: 16, fontWeight: 800 }}>{probeEval.runnerSec.toFixed(2)} s</div>
                  <div style={{ fontSize: 11, color: C.body }}>{runner.name} ({runner.sprintSpeed.toFixed(1)} ft/s)</div>
                </div>
                <div style={{ background: 'rgba(255,255,255,0.85)', borderRadius: 6, padding: '7px 9px' }}>
                  <div style={{ fontSize: 10, fontWeight: 800, textTransform: 'uppercase', color: C.mute }}>Defense Clock</div>
                  <div style={{ fontSize: 16, fontWeight: 800 }}>{probeEval.defenseSec.toFixed(2)} s</div>
                  <div style={{ fontSize: 11, color: C.body }}>{probeEval.sector} ({probeEval.armMph} mph arm)</div>
                </div>
              </div>

              <div style={{ fontSize: 11.5, color: C.body, lineHeight: 1.45 }}>
                {scenario === '3b_tag_home' ? (
                  <>
                    <b>Tag clock:</b> {probeEval.sector} runs {probeEval.defenderRunFt} ft before catch (momentum{' '}
                    {probeEval.momentumAdjustSec >= 0 ? `+${probeEval.momentumAdjustSec.toFixed(2)}` : probeEval.momentumAdjustSec.toFixed(2)}s) + exch {params.exchangeSec.toFixed(2)}s + {probeEval.throwDistFt} ft throw ({probeEval.throwFlightSec.toFixed(2)}s) + tag {params.tagSec.toFixed(2)}s.
                  </>
                ) : (
                  <>
                    <b>Play breakdown ({exitVeloMph} mph {ballType === 'drop_ball' ? 'bloop' : ballType}):</b> Ball reaches spot in <b>{probeEval.ballTravelSec.toFixed(2)}s</b> vs {probeEval.sector} chase ({probeEval.defenderRunFt} ft in <b>{probeEval.defenderRunSec.toFixed(2)}s</b>).{' '}
                    {probeEval.defenderGoverns ? 'Defender chase sets pickup time.' : 'Ball travel sets pickup time.'} Then gather + exchange ({(params.fieldGatherSec + Math.max(0.45, params.exchangeSec + probeEval.momentumAdjustSec)).toFixed(2)}s) + {probeEval.throwDistFt} ft throw ({probeEval.throwFlightSec.toFixed(2)}s) + tag ({params.tagSec.toFixed(2)}s).
                  </>
                )}
              </div>
            </div>
          </section>

          {/* Right Satellite Ballpark Heat Map */}
          <section style={{ border: `1px solid ${C.line}`, borderRadius: 10, padding: 18, background: '#FFFFFF', display: 'grid', gap: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
              <div>
                <b style={{ fontSize: 15 }}>
                  {activePark.name} ·{' '}
                  {tapMode === 'ball'
                    ? 'Tap anywhere in the outfield to clock the play'
                    : `Tap the outfield to move ${tapMode}'s starting spot`}
                </b>
                <div style={{ fontSize: 12, color: C.mute, marginTop: 2 }}>
                  <b style={{ color: GREEN_SAFE }}>Green = Always Scores (+0.35s)</b> ·{' '}
                  <b style={{ color: AMBER_CLOSE }}>Amber = Play at Base</b> ·{' '}
                  <b style={{ color: RED_HOLD }}>Red = Hold (-0.35s)</b>
                </div>
              </div>

              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                {indoorPark ? (
                  <span style={{ fontSize: 11.5, fontWeight: 700, padding: '6px 10px', borderRadius: 99, background: '#F1F5F9', color: C.mute }}>
                    Indoor Stadium · Clean Field
                  </span>
                ) : (
                  <>
                    <div style={{ display: 'inline-flex', gap: 2, padding: 2, background: C.sand, border: `1px solid ${C.line}`, borderRadius: 6 }}>
                      {([
                        ['satellite', 'Satellite'],
                        ['tactical', 'Clean Field'],
                      ] as const).map(([k, lbl]) => (
                        <button
                          key={k}
                          type="button"
                          aria-pressed={surface === k}
                          onClick={() => setSurface(k)}
                          style={{
                            minHeight: 34,
                            padding: '0 10px',
                            border: 0,
                            borderRadius: 5,
                            background: surface === k ? '#FFFFFF' : 'transparent',
                            outline: surface === k ? `1px solid ${C.lineStrong}` : 'none',
                            fontSize: 12,
                            fontWeight: surface === k ? 800 : 600,
                            cursor: 'pointer',
                            fontFamily: 'inherit',
                          }}
                        >
                          {lbl}
                        </button>
                      ))}
                    </div>
                    {onSatellite && (
                      <button
                        type="button"
                        onClick={() => setShowAlignNudge(s => !s)}
                        style={{
                          minHeight: 36,
                          padding: '0 10px',
                          borderRadius: 6,
                          border: `1px solid ${showAlignNudge ? BLUE_PRIMARY : C.lineStrong}`,
                          background: showAlignNudge ? BLUE_TINT : '#FFFFFF',
                          color: showAlignNudge ? BLUE_INK : C.ink,
                          fontSize: 11.5,
                          fontWeight: 700,
                          cursor: 'pointer',
                          fontFamily: 'inherit',
                        }}
                      >
                        {showAlignNudge ? 'Done aligning' : 'Align park'}
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>

            {/* Live Outfield Coverage Share Bar */}
            <div style={{ display: 'grid', gap: 5 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, fontWeight: 700, flexWrap: 'wrap', gap: 8 }}>
                <span style={{ color: GREEN_SAFE }}>Always Scores: {zonePct.safe}% of OF</span>
                <span style={{ color: AMBER_CLOSE }}>Bang-Bang: {zonePct.close}%</span>
                <span style={{ color: RED_HOLD }}>Hold / Out: {zonePct.hold}%</span>
              </div>
              <div style={{ display: 'flex', height: 9, borderRadius: 5, overflow: 'hidden', background: '#E2E8F0' }}>
                <div style={{ width: `${zonePct.safe}%`, background: '#16A34A' }} />
                <div style={{ width: `${zonePct.close}%`, background: '#F59E0B' }} />
                <div style={{ width: `${zonePct.hold}%`, background: '#DC2626' }} />
              </div>
            </div>

            {showAlignNudge && onSatellite && activeAnchor && (
              <SatelliteAlignerBar
                parkTeamId={activePark.teamId}
                parkName={activePark.name}
                resolvedAnchor={activeAnchor}
                nudge={curNudge}
                onChangeNudge={updateNudge}
                onResetNudge={() => setNudge({ parkId: activePark.teamId, v: ZERO_NUDGE })}
                onSelectPark={tid => setParkTeamId(tid)}
                dimOverlay={dimOverlay}
                onToggleDimOverlay={() => setDimOverlay(d => !d)}
              />
            )}

            <svg
              viewBox={`0 0 ${SVG_W} ${SVG_H}`}
              width="100%"
              onClick={handleFieldTap}
              onPointerDown={handleSvgPointerDown}
              onPointerMove={handleSvgPointerMove}
              onPointerUp={handleSvgPointerUp}
              onPointerCancel={handleSvgPointerUp}
              style={{
                maxHeight: 540,
                borderRadius: 8,
                border: `1px solid ${showAlignNudge ? BLUE_PRIMARY : C.line}`,
                background: onSatellite ? '#1C2420' : '#F8FAF8',
                cursor: showAlignNudge ? 'grab' : tapMode === 'ball' ? 'crosshair' : 'copy',
                touchAction: showAlignNudge ? 'none' : 'auto',
              }}
              role="img"
              aria-label={`Satellite send or hold ballpark map for ${activePark.name} at ${exitVeloMph} mph exit velocity`}
            >
              <defs>
                <clipPath id="park-wall-clip">
                  <path d={fencePath} />
                </clipPath>
              </defs>

              {onSatellite && satData && activeAnchor ? (
                <g>
                  <path d={fencePath} fill="#264030" />
                  <g transform={`translate(${HOME_SVG_X} ${HOME_SVG_Y}) rotate(${-activeAnchor.heading}) scale(${satData.tileScale})`}>
                    {satData.tiles.map(t => (
                      <image
                        key={t.key}
                        href={t.url}
                        x={t.localX}
                        y={t.localY}
                        width={256.8}
                        height={256.8}
                        preserveAspectRatio="none"
                      />
                    ))}
                  </g>
                  <rect x={-400} y={-200} width={SVG_W + 800} height={SVG_H + 400} fill="rgba(12, 16, 20, 0.16)" />
                </g>
              ) : (
                <path d={fencePath} fill="#E9F2EC" stroke="#1D1D1F" strokeWidth={2.2} />
              )}

              {/* Green / Amber / Red 3-zone coach overlay + 0.00s tie contour */}
              <g clipPath="url(#park-wall-clip)">
                {cells.map(c => (
                  <path key={c.key} d={c.d} fill={cellColor(c.margin)} stroke="none" />
                ))}
                {onSatellite && contourSegs.map((s, i) => (
                  <line key={`h-${i}`} x1={s.x1} y1={s.y1} x2={s.x2} y2={s.y2} stroke="#FFFFFF" strokeWidth={4.4} strokeLinecap="round" opacity={0.9} />
                ))}
                {contourSegs.map((s, i) => (
                  <line key={`c-${i}`} x1={s.x1} y1={s.y1} x2={s.x2} y2={s.y2} stroke="#0F172A" strokeWidth={2.4} strokeLinecap="round" />
                ))}
              </g>

              {/* Real Ballpark Fence Outline */}
              <path d={fencePath} fill="none" stroke={onSatellite ? '#FFFFFF' : '#0F172A'} strokeWidth={2.2} opacity={0.94} />

              {/* Infield diamond */}
              <polygon
                points={`${hx},${hy} ${b1x},${b1y} ${b2x},${b2y} ${b3x},${b3y}`}
                fill={onSatellite ? 'rgba(239, 227, 211, 0.24)' : '#EFE3D3'}
                stroke={onSatellite ? '#FFFFFF' : '#0F172A'}
                strokeWidth={1.4}
              />

              {infielders.map(inf => {
                const [ix, iy] = toSvg(inf.x, inf.y)
                return (
                  <g key={inf.pos}>
                    <circle cx={ix} cy={iy} r={9.5} fill="#FFFFFF" fillOpacity={0.92} stroke="#475569" strokeWidth={1.2} />
                    <text x={ix} y={iy + 3.2} textAnchor="middle" fontSize={9} fontWeight={800} fill="#1D1D1F">{inf.pos}</text>
                  </g>
                )
              })}

              {/* Active runner path */}
              <polyline points={runnerPathPts} fill="none" stroke="#1D4ED8" strokeWidth={4.2} strokeLinecap="round" strokeLinejoin="round" />
              <circle cx={runnerStartSvg[0]} cy={runnerStartSvg[1]} r={6} fill="#1D4ED8" stroke="#FFFFFF" strokeWidth={2} />
              <circle cx={txSvg} cy={tySvg} r={7.5} fill="none" stroke={onSatellite ? '#FFFFFF' : '#0F172A'} strokeWidth={2.2} />

              {/* Ball trajectory, defender chase, and throw vector */}
              {scenario !== '3b_tag_home' && (
                <line x1={hx} y1={hy} x2={pxSvg} y2={pySvg} stroke={onSatellite ? '#FFFFFF' : '#475569'} strokeWidth={1.6} strokeDasharray="3 3" opacity={0.9} />
              )}
              <line x1={defStartX} y1={defStartY} x2={pxSvg} y2={pySvg} stroke="#FFFFFF" strokeWidth={4.2} strokeLinecap="round" opacity={0.85} />
              <line x1={defStartX} y1={defStartY} x2={pxSvg} y2={pySvg} stroke="#0F766E" strokeWidth={2.5} strokeLinecap="round" />
              <line x1={pxSvg} y1={pySvg} x2={txSvg} y2={tySvg} stroke={onSatellite ? '#FFFFFF' : '#0F172A'} strokeWidth={2.2} strokeDasharray="5 3" />

              {/* Outfielder Starting Spots */}
              {outfielders.map(of => {
                const pt = polarToFieldFt(of.depthFt, of.angleDeg)
                const [ox, oy] = toSvg(pt.x, pt.y)
                const isActive = probeEval.sector === of.pos
                return (
                  <g key={of.pos}>
                    <circle
                      cx={ox}
                      cy={oy}
                      r={isActive ? 13.5 : 11.5}
                      fill={isActive ? '#0F766E' : '#FFFFFF'}
                      stroke={isActive ? '#FFFFFF' : '#0F172A'}
                      strokeWidth={isActive ? 2.4 : 1.6}
                    />
                    <text
                      x={ox}
                      y={oy + 3.5}
                      textAnchor="middle"
                      fontSize={9.5}
                      fontWeight={800}
                      fill={isActive ? '#FFFFFF' : '#0F172A'}
                    >
                      {of.pos}
                    </text>
                    <rect x={ox - 36} y={oy - 28} width={72} height={14} rx={3} fill="rgba(255,255,255,0.92)" stroke="#CBD5E1" strokeWidth={0.7} />
                    <text x={ox} y={oy - 18} textAnchor="middle" fontSize={8.5} fontWeight={700} fill="#0F172A">
                      {of.depthFt}ft · {of.sprintFps.toFixed(1)}
                    </text>
                  </g>
                )
              })}

              {/* Tapped landing spot */}
              <circle cx={pxSvg} cy={pySvg} r={8} fill={probeZone.color} stroke="#FFFFFF" strokeWidth={2.4} />

              {/* On-picture model badge */}
              <rect x={16} y={16} width={118} height={28} rx={5} fill="#FFFFFF" fillOpacity={0.95} stroke="#0F172A" strokeWidth={1.2} />
              <text x={75} y={34} textAnchor="middle" fontSize={11.5} fontWeight={800} fill="#0F172A">
                {scenario === '3b_tag_home' ? 'Fly Tag Model' : `${exitVeloMph} mph Model`}
              </text>

              {/* On-picture stopwatch readout */}
              <rect x={384} y={16} width={200} height={60} rx={6} fill="#FFFFFF" fillOpacity={0.96} stroke={probeZone.border} strokeWidth={1.5} />
              <text x={484} y={35} textAnchor="middle" fontSize={13.5} fontWeight={800} fill={probeZone.color}>
                {probeZone.short} {probeEval.marginSec >= 0 ? `+${probeEval.marginSec.toFixed(2)}` : probeEval.marginSec.toFixed(2)} s
              </text>
              <text x={484} y={50} textAnchor="middle" fontSize={10} fontWeight={700} fill="#0F766E">
                {scenario === '3b_tag_home'
                  ? `${probeEval.sector} catch (${probeEval.defenderRunFt} ft)`
                  : `Ball ${probeEval.ballTravelSec.toFixed(2)}s · ${probeEval.sector} chase ${probeEval.defenderRunSec.toFixed(2)}s`}
              </text>
              <text x={484} y={64} textAnchor="middle" fontSize={10} fill="#64748B">
                Throw {probeEval.throwDistFt} ft ({probeEval.armMph} mph) to {meta.targetLabel}
              </text>
            </svg>

            <p style={{ margin: 0, fontSize: 12, color: C.mute, lineHeight: 1.45 }}>
              Send-or-hold concept inspired by Windmill (Jacob Gearity). Independent Statcast kinematics model combining exit velocity ball travel, outfielder starting depth, defender sprint chase, and arm strength on {activePark.name} dimensions.
              {onSatellite ? ' Satellite imagery: Esri World Imagery.' : ''}
            </p>
          </section>
        </div>
      )}

      {/* TAB 2: MODEL ASSUMPTIONS & LIVE TUNERS */}
      {tab === 'assumptions' && (
        <section style={{ border: `1px solid ${C.line}`, borderRadius: 10, padding: 18, background: '#FFFFFF' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, flexWrap: 'wrap', gap: 10 }}>
            <div>
              <b style={{ fontSize: 16 }}>Timing Assumptions in the Send-or-Hold Model</b>
              <p style={{ margin: '2px 0 0', fontSize: 12.5, color: C.mute }}>
                Every lead, read delay, crow-hop exchange, and air-drag constant is exposed here and updates the satellite map live.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setParams(DEFAULT_SEND_HOLD_PARAMS)}
              style={{ minHeight: 38, padding: '0 12px', borderRadius: 6, border: `1px solid ${C.lineStrong}`, background: '#FFFFFF', fontWeight: 700, fontSize: 12.5, cursor: 'pointer', fontFamily: 'inherit' }}
            >
              Reset defaults
            </button>
          </div>

          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
              <thead>
                <tr style={{ borderBottom: `1px solid ${C.lineStrong}`, color: C.mute, fontSize: 11 }}>
                  <th style={{ textAlign: 'left', padding: '8px 6px' }}>Assumption</th>
                  <th style={{ textAlign: 'right', padding: '8px 6px' }}>Current</th>
                  <th style={{ textAlign: 'left', padding: '8px 6px', minWidth: 160 }}>Live Tuner</th>
                  <th style={{ textAlign: 'left', padding: '8px 6px' }}>Plausible Range</th>
                  <th style={{ textAlign: 'left', padding: '8px 6px' }}>Source</th>
                  <th style={{ textAlign: 'left', padding: '8px 6px' }}>Note</th>
                </tr>
              </thead>
              <tbody>
                {SEND_HOLD_ASSUMPTIONS.map(a => (
                  <tr key={a.key} style={{ borderTop: `1px solid ${C.line}` }}>
                    <td style={{ padding: '9px 6px', fontWeight: 800 }}>{a.name}</td>
                    <td style={{ padding: '9px 6px', textAlign: 'right', fontWeight: 800, color: BLUE_INK, whiteSpace: 'nowrap' }}>
                      {params[a.key]} {a.unit}
                    </td>
                    <td style={{ padding: '9px 6px' }}>
                      <input
                        type="range"
                        min={a.min}
                        max={a.max}
                        step={a.step}
                        value={params[a.key]}
                        onChange={e => setParams(prev => ({ ...prev, [a.key]: Number(e.target.value) }))}
                        style={{ width: '100%', accentColor: BLUE_PRIMARY }}
                      />
                    </td>
                    <td style={{ padding: '9px 6px', color: C.body, whiteSpace: 'nowrap' }}>{a.plausibleRange}</td>
                    <td style={{ padding: '9px 6px', fontWeight: 700, color: a.checkable === 'Clips Only' ? AMBER_CLOSE : BLUE_INK, whiteSpace: 'nowrap' }}>
                      {a.checkable}
                    </td>
                    <td style={{ padding: '9px 6px', fontSize: 12, color: C.body }}>{a.note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  )
}
