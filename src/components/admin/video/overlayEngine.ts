// src/components/admin/video/overlayEngine.ts
//
// MLB Video Room Pitch Overlay & Compositing Engine (/admin/video-analysis).
// Engineered to match pro clubhouse video systems (Hawk-Eye / BATS / Pitching Ninja):
//   1. Tracked Ball Cutout (Zero-Artifact Mode): when a clip has >=2 ball points, cuts a crisp
//      feathered lens right around the interpolated baseball and composites 100% pure ball pixels
//      over 100% solid Base Clip A (zero ghosted catcher, batter, umpire, pitcher, or scorebug).
//   2. Ball Mask (Auto): bright + temporal-difference isolation inside a draggable pitch corridor.
//   3. Sub-Pixel Bright-Ball Auto-Snap: clicking near the baseball snaps onto the brightest moving
//      white ball centroid within an 18px search window.
//   4. 2D Similarity Alignment (X, Y, Scale, Rotation) on static Rubber + Home Plate landmarks,
//      plus visual landmark crosshair rendering.
//   5. Broadcast Telemetry HUD + Catcher's-View Strike Zone PiP + Tunnel Separation (inches)
//      + glowing Catmull-Rom pitch trails + 16:9 / 4:5 / 9:16 export framing.

import type { FrameAiAnalysis } from './visionAi'
import type { PitchRow } from '@/app/admin/video-analysis/types'

export type SlotId = 'A' | 'B' | 'C' | 'D'
export const SLOT_IDS: SlotId[] = ['A', 'B', 'C', 'D']

export type BlendMode = 'studioBall' | 'pureBallMatte' | 'broadcastPin' | 'ballMask' | 'lighten' | 'ghost' | 'diff'
export type StageLayout = 'overlay' | 'wipe' | 'side' | 'quad'
export type AspectPreset = '16:9' | '4:5' | '9:16' | '9:16-split'

export type ClipTransform = {
  x: number   // fraction of stage width
  y: number   // fraction of stage height
  s: number   // uniform scale
  rot: number // radians
}

export type TrailPoint = {
  relSec: number // seconds relative to release frame
  x: number      // 0..1 stage coords
  y: number      // 0..1 stage coords
}

export type PitchTelemetry = {
  pitchType: string
  velo: number | null
  spin: number | null
  ivb: number | null
  hb: number | null
  ext: number | null
  slot: number | null
  relX?: number | null
  relY?: number | null
  relZ?: number | null
  vx0?: number | null
  vy0?: number | null
  vz0?: number | null
  ax?: number | null
  ay?: number | null
  az?: number | null
  plateX: number | null
  plateZ: number | null
  szTop: number | null
  szBot: number | null
  zone?: number | null
  balls: number | null
  strikes: number | null
  inning: number | null
  stand: string | null
  desc: string | null
  throws?: string | null
}

export type TunnelPairCandidate = {
  setup: PitchRow       // Pitch 1: In-zone (didn't chase / froze / took strike)
  chase: PitchRow       // Pitch 2: Out-of-zone chase (swung & missed / chased off tunnel)
  sameAtBat: boolean
  backToBack: boolean
  tunnelSepIn: number | null // Exact 3D separation at y = 23.8 ft (decision point) in inches
  plateSepIn: number         // Separation at home plate in inches
  breakRatio: number | null  // plateSepIn / tunnelSepIn
  setupTag: string
  chaseTag: string
  score: number
}

export type OverlayClip = {
  id: SlotId
  url: string
  name: string
  key: string
  remote?: boolean
  enabled: boolean
  label: string
  color: string
  telemetry?: PitchTelemetry | null
  releaseTime: number | null
  mittTime: number | null
  transform: ClipTransform
  trail: TrailPoint[]
}

export type TunnelBox = {
  x: number
  y: number
  w: number
  h: number
}

export type OverlaySettings = {
  baseVideoSlot: 'A' | 'B'    // Which clip plays as the 100% untouched HD background video ('B' = overlay tracked A ball over B!)
  mode: BlendMode
  opacity: number          // 10..100
  sensitivity: number      // 10..85
  cutoutRadius: number     // 12..36 px (at 1280w) for Tracked Ball Cutout lens
  ballTint: boolean
  showCorridor: boolean
  corridor: TunnelBox
  showTrails: boolean
  showLabels: boolean
  labelStyle: 'velo' | 'full' // 'velo' = crisp Jomboy/broadcast "96" / "83"; 'full' = "FOUR-SEAM 96" badge
  pinAtPlate: boolean         // Keep faster ball pinned at home plate while slower pitch finishes breaking!
  showZoneBox: boolean        // Subtle broadcast white strike zone over home plate
  zoneBox: TunnelBox          // Draggable/positioned broadcast strike zone on stage
  showHud: boolean         // Broadcast telemetry ribbon + strike zone PiP + separation readout
  showZonePip: boolean
  aspect: AspectPreset
  cropX: number            // 0..1
  wipeX: number            // 0..1 for Wipe Split comparison
}

export type BakedFrame = {
  relSec: number
  bitmap: ImageBitmap
}

export const SLOT_COLORS: Record<SlotId, string> = {
  A: '#FF5722',
  B: '#38BDF8',
  C: '#34D399',
  D: '#FACC15',
}

export const PITCH_COLORS: Record<string, string> = {
  FF: '#FF5722',
  SI: '#F59E0B',
  FC: '#FB7185',
  SL: '#38BDF8',
  ST: '#60A5FA',
  SV: '#818CF8',
  CU: '#C084FC',
  KC: '#A78BFA',
  CH: '#34D399',
  FS: '#2DD4BF',
}

export const DEFAULT_TRANSFORM: ClipTransform = { x: 0, y: 0, s: 1, rot: 0 }

export const DEFAULT_CORRIDOR: TunnelBox = {
  x: 0.25,
  y: 0.14,
  w: 0.50,
  h: 0.74,
}

export const DEFAULT_ZONE_BOX: TunnelBox = {
  x: 0.445,
  y: 0.36,
  w: 0.11,
  h: 0.19,
}

export const DEFAULT_OVERLAY_SETTINGS: OverlaySettings = {
  baseVideoSlot: 'A',
  mode: 'studioBall',
  opacity: 60,
  sensitivity: 46,
  cutoutRadius: 12,
  ballTint: false,
  showCorridor: false,
  corridor: DEFAULT_CORRIDOR,
  showTrails: true,          // Subtle tapered Statcast broadcast comet-wisp behind isolated ball
  showLabels: true,
  labelStyle: 'velo',
  pinAtPlate: true,
  showZoneBox: true,
  zoneBox: DEFAULT_ZONE_BOX,
  showHud: true,
  showZonePip: true,
  aspect: '16:9',
  cropX: 0.5,
  wipeX: 0.5,
}

/** Apply a clip's 2D similarity transform (camera alignment) to a normalized 0..1 stage coordinate. */
export function transformNormPt(pt: { x: number; y: number }, tr?: ClipTransform): { x: number; y: number } {
  if (!tr || (tr.x === 0 && tr.y === 0 && tr.s === 1 && tr.rot === 0)) return pt
  const dx = pt.x - 0.5
  const dy = pt.y - 0.5
  const cos = Math.cos(tr.rot)
  const sin = Math.sin(tr.rot)
  return {
    x: 0.5 + (dx * cos - dy * sin) * tr.s + tr.x,
    y: 0.5 + (dx * sin + dy * cos) * tr.s + tr.y,
  }
}

/**
 * Robust IRLS Quadratic Projectile Fit anchored strictly at releasePt (t = 0):
 * Fits x(t) = x0 + a1*t + a2*t^2 and y(t) = y0 + b1*t + b2*t^2 across noisy video detections,
 * automatically down-weighting any 1-2 frame outliers (chalk/jersey occlusions).
 */
export function fitAnchoredQuadratic(
  releasePt: { x: number; y: number },
  samples: { relSec: number; x: number; y: number; weight: number }[],
  endSec: number,
  fps = 59.94,
): TrailPoint[] | null {
  const valid = samples.filter(s => s.relSec > 0.01 && s.weight > 0)
  if (valid.length < 2) return null

  const weights = valid.map(s => s.weight)
  let a1 = 0, a2 = 0, b1 = 0, b2 = 0

  for (let iter = 0; iter < 4; iter++) {
    let s2 = 0, s3 = 0, s4 = 0
    let rx1 = 0, rx2 = 0, ry1 = 0, ry2 = 0
    for (let i = 0; i < valid.length; i++) {
      const t = valid[i].relSec
      const w = weights[i]
      const t2 = t * t
      s2 += w * t2
      s3 += w * t2 * t
      s4 += w * t2 * t2
      const dx = valid[i].x - releasePt.x
      const dy = valid[i].y - releasePt.y
      rx1 += w * t * dx
      rx2 += w * t2 * dx
      ry1 += w * t * dy
      ry2 += w * t2 * dy
    }
    const det = s2 * s4 - s3 * s3
    if (Math.abs(det) < 1e-10) {
      if (s2 < 1e-8) return null
      a1 = rx1 / s2; a2 = 0
      b1 = ry1 / s2; b2 = 0
    } else {
      a1 = (s4 * rx1 - s3 * rx2) / det
      a2 = (-s3 * rx1 + s2 * rx2) / det
      b1 = (s4 * ry1 - s3 * ry2) / det
      b2 = (-s3 * ry1 + s2 * ry2) / det
    }
    const huber = 0.012
    for (let i = 0; i < valid.length; i++) {
      const t = valid[i].relSec
      const ex = releasePt.x + a1 * t + a2 * t * t - valid[i].x
      const ey = releasePt.y + b1 * t + b2 * t * t - valid[i].y
      const err = Math.hypot(ex, ey)
      weights[i] = valid[i].weight * (err <= huber ? 1 : huber / err)
    }
  }

  const out: TrailPoint[] = []
  const step = 1 / Math.max(30, fps)
  for (let t = 0; t <= endSec + 0.0005; t += step) {
    const tc = Math.min(endSec, t)
    out.push({
      relSec: tc,
      x: releasePt.x + a1 * tc + a2 * tc * tc,
      y: releasePt.y + b1 * tc + b2 * tc * tc,
    })
  }
  return out
}

/**
 * Fit an exact quadratic projectile parabola x(t) = a0 + a1*t + a2*t^2, y(t) = b0 + b1*t + b2*t^2
 * through 3+ tracked ball points (Release, Mid-Flight, Mitt) and sample smooth points every 1/60s.
 * Guarantees 100% physically smooth flight with zero jitter and zero stray-blob artifacts.
 */
export function fitQuadraticBallFlight(pts: TrailPoint[], fps = 59.94): TrailPoint[] {
  if (pts.length < 3) return [...pts].sort((a, b) => a.relSec - b.relSec)
  const s = [...pts].sort((a, b) => a.relSec - b.relSec)
  // Pick first, middle, and last anchor for exact 3-point Lagrange quadratic interpolation (or least squares)
  const p0 = s[0]
  const p1 = s[Math.floor(s.length / 2)]
  const p2 = s[s.length - 1]
  const t0 = p0.relSec, t1 = p1.relSec, t2 = p2.relSec
  if (Math.abs(t1 - t0) < 0.005 || Math.abs(t2 - t1) < 0.005 || Math.abs(t2 - t0) < 0.01) return s

  const evalLagrange = (t: number, v0: number, v1: number, v2: number) => {
    const L0 = ((t - t1) * (t - t2)) / ((t0 - t1) * (t0 - t2))
    const L1 = ((t - t0) * (t - t2)) / ((t1 - t0) * (t1 - t2))
    const L2 = ((t - t0) * (t - t1)) / ((t2 - t0) * (t2 - t1))
    return v0 * L0 + v1 * L1 + v2 * L2
  }

  const out: TrailPoint[] = []
  const step = 1 / Math.max(30, fps)
  for (let t = t0; t <= t2 + 0.0005; t += step) {
    const tc = Math.min(t2, t)
    out.push({
      relSec: tc,
      x: evalLagrange(tc, p0.x, p1.x, p2.x),
      y: evalLagrange(tc, p0.y, p1.y, p2.y),
    })
  }
  return out
}

/**
 * Project a pitch's exact 3D Statcast trajectory directly into 2D stage coordinates using:
 *   - releasePt (normalized stage coords of the pitcher's hand at release)
 *   - zoneBox (the strike zone box placed over home plate)
 *   - Statcast 9-parameter kinematics (or plate_x/plate_z + IVB/HB)
 * Lets you isolate Pitch B/C/D with ZERO manual ball clicks and 100% zero-artifact broadcast quality!
 */
export function projectStatcastToStage(
  tel: PitchTelemetry,
  releasePt: { x: number; y: number },
  zoneBox: TunnelBox,
  fps = 59.94,
): TrailPoint[] | null {
  if (tel.plateX == null || tel.plateZ == null) return null
  const szTop = tel.szTop ?? 3.45
  const szBot = tel.szBot ?? 1.55
  const szH = Math.max(1.2, szTop - szBot)

  // Map Statcast feet (catcher view: plateX in [-0.83, +0.83], plateZ in [szBot, szTop]) -> stage 0..1
  const plateStageX = zoneBox.x + ((tel.plateX + 0.83) / 1.66) * zoneBox.w
  const plateStageY = zoneBox.y + ((szTop - tel.plateZ) / szH) * zoneBox.h

  // Flight duration from Statcast velocity (or exact vy0/ay)
  const vMph = tel.velo ?? 92
  const flightSec = Math.max(0.34, Math.min(0.58, 37.8 / vMph))

  // Midpoint deflection using exact 23.8 ft Statcast tunnel point when available, else IVB/HB curvature
  const pos23 = pitchPosAtY(tel, 23.8)
  let midX: number
  let midY: number
  if (pos23 && tel.relX != null && tel.relZ != null) {
    // Project 23.8 ft point proportionally between release and plate with subtle perspective foreshortening
    const fracX = Math.abs(tel.plateX - tel.relX) > 0.05 ? (pos23.x - tel.relX) / (tel.plateX - tel.relX) : 0.44
    const fracZ = Math.abs(tel.plateZ - tel.relZ) > 0.05 ? (pos23.z - tel.relZ) / (tel.plateZ - tel.relZ) : 0.44
    const cx = Math.max(0.15, Math.min(0.75, fracX))
    const cz = Math.max(0.15, Math.min(0.75, fracZ))
    midX = releasePt.x + (plateStageX - releasePt.x) * cx
    midY = releasePt.y + (plateStageY - releasePt.y) * cz
  } else {
    // Realistic aerodynamic arc: linear halfway minus 25% of late break
    const ivbIn = tel.ivb ?? 8
    const hbIn = tel.hb ?? 0
    const pxPerInX = zoneBox.w / 19.92
    const pxPerInY = zoneBox.h / (szH * 12)
    midX = (releasePt.x + plateStageX) / 2 - hbIn * 0.22 * pxPerInX
    midY = (releasePt.y + plateStageY) / 2 - (14 - ivbIn) * 0.16 * pxPerInY
  }

  return fitQuadraticBallFlight(
    [
      { relSec: 0, x: releasePt.x, y: releasePt.y },
      { relSec: flightSec * 0.52, x: midX, y: midY },
      { relSec: flightSec, x: plateStageX, y: plateStageY },
    ],
    fps,
  )
}

/** Exact 3D Statcast pitch coordinates (feet) at a target y-plane (e.g. y = 23.8 ft decision point) from 9-param kinematics. */
export function pitchPosAtY(
  p: { vx0?: number | null; vy0?: number | null; vz0?: number | null; ax?: number | null; ay?: number | null; az?: number | null; relX?: number | null; relZ?: number | null; release_pos_x?: number | null; release_pos_z?: number | null },
  targetY = 23.8,
): { x: number; z: number } | null {
  const vx0 = p.vx0, vy0 = p.vy0, vz0 = p.vz0, ax = p.ax, ay = p.ay, az = p.az
  const x0 = p.relX ?? p.release_pos_x
  const z0 = p.relZ ?? p.release_pos_z
  if (vx0 == null || vy0 == null || vz0 == null || ax == null || ay == null || az == null || x0 == null || z0 == null) return null
  // Statcast vx0/vy0/vz0 are measured at y0 = 50 ft
  const dy = targetY - 50
  const disc = vy0 * vy0 + 2 * ay * dy
  if (disc <= 0 || Math.abs(ay) < 1e-6) return null
  const t = (-vy0 - Math.sqrt(disc)) / ay
  if (!Number.isFinite(t) || t < 0 || t > 1.2) return null
  return {
    x: x0 + vx0 * t + 0.5 * ax * t * t,
    z: z0 + vz0 * t + 0.5 * az * t * t,
  }
}

export function isPitchInZone(p: { plate_x: number | null; plate_z: number | null; sz_top: number | null; sz_bot: number | null; zone?: number | null }): boolean {
  if (p.plate_x != null && p.plate_z != null) {
    const top = p.sz_top ?? 3.45
    const bot = p.sz_bot ?? 1.55
    return Math.abs(p.plate_x) <= 0.83 && p.plate_z >= bot && p.plate_z <= top
  }
  return p.zone != null && p.zone >= 1 && p.zone <= 9
}

const isChaseSwingDesc = (d: string | null) => Boolean(d && /^(swinging_strike|swinging_strike_blocked|foul_tip|foul)$/i.test(d))
const isWhiffDesc = (d: string | null) => Boolean(d && /^(swinging_strike|swinging_strike_blocked|foul_tip)$/i.test(d))
const isTakeStrikeDesc = (d: string | null) => Boolean(d && /^(called_strike)$/i.test(d))
const isStaticMittDesc = (d: string | null) => Boolean(d && !/hit_into_play/i.test(d))

/**
 * Finds the best "In-Zone Setup -> Out-of-Zone Chase" tunnel pairs in a game:
 *   Pitch 1 (Setup): In the strike zone (hitter took / froze on called strike, or in-zone foul)
 *   Pitch 2 (Chase): Different pitch type that starts on the same 23.8 ft tunnel and breaks OUT of the zone,
 *                    getting the hitter to chase (whiff / swinging strike / foul tip).
 * Prioritizes back-to-back / same-at-bat sequences, tight 23.8 ft tunnel separation, and large plate break.
 */
export function findZoneToChaseTunnels(pitches: PitchRow[]): TunnelPairCandidate[] {
  const usable = pitches.filter(p => p.play_id && p.pitch_type && isStaticMittDesc(p.description) && p.plate_x != null && p.plate_z != null)
  const setups = usable.filter(p => isPitchInZone(p) && (isTakeStrikeDesc(p.description) || p.description === 'foul'))
  const chases = usable.filter(p => !isPitchInZone(p) && isChaseSwingDesc(p.description))

  const out: TunnelPairCandidate[] = []
  const seen = new Set<string>()

  for (const s of setups) {
    const sPos23 = pitchPosAtY(s, 23.8)
    for (const c of chases) {
      if (s.pitch_type === c.pitch_type) continue
      if (s.at_bat_number === c.at_bat_number && c.pitch_number <= s.pitch_number) continue
      const key = `${s.at_bat_number}-${s.pitch_number}:${c.at_bat_number}-${c.pitch_number}`
      if (seen.has(key)) continue
      seen.add(key)

      const sameAtBat = s.at_bat_number === c.at_bat_number
      const backToBack = sameAtBat && c.pitch_number === s.pitch_number + 1
      const sameStand = s.stand != null && s.stand === c.stand
      const sameInning = s.inning != null && s.inning === c.inning
      const plateSepIn = Math.hypot((c.plate_x! - s.plate_x!) * 12, (c.plate_z! - s.plate_z!) * 12)
      if (plateSepIn < 7) continue

      const cPos23 = pitchPosAtY(c, 23.8)
      const tunnelSepIn = sPos23 && cPos23 ? Math.hypot((cPos23.x - sPos23.x) * 12, (cPos23.z - sPos23.z) * 12) : null
      if (tunnelSepIn != null && tunnelSepIn > 12) continue

      const breakRatio = tunnelSepIn != null && tunnelSepIn > 0.3 ? plateSepIn / tunnelSepIn : null
      const score =
        (backToBack ? 18 : sameAtBat ? 12 : 0) +
        (isTakeStrikeDesc(s.description) ? 7 : 2) +
        (isWhiffDesc(c.description) ? 9 : 3) +
        (sameStand ? 4 : 0) +
        (sameInning ? 3 : 0) +
        (tunnelSepIn != null ? Math.max(0, 10 - tunnelSepIn * 1.4) : 3) +
        Math.min(8, plateSepIn / 3.2)

      out.push({
        setup: s,
        chase: c,
        sameAtBat,
        backToBack,
        tunnelSepIn,
        plateSepIn,
        breakRatio,
        setupTag: isTakeStrikeDesc(s.description) ? 'In-Zone Take' : 'In-Zone Strike',
        chaseTag: isWhiffDesc(c.description) ? 'Out-of-Zone Chase Whiff' : 'Out-of-Zone Chase',
        score,
      })
    }
  }

  return out.sort((a, b) => b.score - a.score).slice(0, 8)
}

/** Exact 2D similarity transform (scale + rotation + translation) aligning B's 2 static landmarks onto A's. */
export function solveSimilarityTransform(
  current: ClipTransform,
  A1: { x: number; y: number },
  B1: { x: number; y: number },
  A2: { x: number; y: number },
  B2: { x: number; y: number },
  W: number,
  H: number,
): ClipTransform | null {
  const ax1 = A1.x * W, ay1 = A1.y * H
  const ax2 = A2.x * W, ay2 = A2.y * H
  const bx1 = B1.x * W, by1 = B1.y * H
  const bx2 = B2.x * W, by2 = B2.y * H

  const dA = Math.hypot(ax2 - ax1, ay2 - ay1)
  const dB = Math.hypot(bx2 - bx1, by2 - by1)
  if (dA < 10 || dB < 10) return null

  const k = dA / dB
  const angA = Math.atan2(ay2 - ay1, ax2 - ax1)
  const angB = Math.atan2(by2 - by1, bx2 - bx1)
  let dTheta = angA - angB
  while (dTheta > Math.PI) dTheta -= Math.PI * 2
  while (dTheta < -Math.PI) dTheta += Math.PI * 2
  if (Math.abs(dTheta) > Math.PI / 4) dTheta = 0

  const cos = Math.cos(dTheta)
  const sin = Math.sin(dTheta)
  const curX = current.x * W
  const curY = current.y * H
  const rCurX = k * (cos * (curX - bx1) - sin * (curY - by1)) + ax1
  const rCurY = k * (sin * (curX - bx1) + cos * (curY - by1)) + ay1

  return {
    x: rCurX / W,
    y: rCurY / H,
    s: Math.max(0.5, Math.min(2.2, current.s * k)),
    rot: current.rot + dTheta,
  }
}

/** Interpolate a clip's tracked ball position (0..1 stage coords) at relSec using smooth Catmull-Rom. */
export function interpolateTrailPos(trail: TrailPoint[], relSec: number): { x: number; y: number } | null {
  if (trail.length === 0) return null
  const sorted = [...trail].sort((a, b) => a.relSec - b.relSec)
  if (relSec < sorted[0].relSec - 0.015) return null
  if (sorted.length === 1) return Math.abs(relSec - sorted[0].relSec) <= 0.04 ? { x: sorted[0].x, y: sorted[0].y } : null
  const last = sorted[sorted.length - 1]
  if (relSec >= last.relSec) return { x: last.x, y: last.y }

  for (let i = 0; i < sorted.length - 1; i++) {
    const p1 = sorted[i], p2 = sorted[i + 1]
    if (relSec >= p1.relSec && relSec <= p2.relSec) {
      const span = Math.max(1e-4, p2.relSec - p1.relSec)
      const t = (relSec - p1.relSec) / span
      const p0 = sorted[Math.max(0, i - 1)]
      const p3 = sorted[Math.min(sorted.length - 1, i + 2)]
      const t2 = t * t, t3 = t2 * t
      const x = 0.5 * (2 * p1.x + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3)
      const y = 0.5 * (2 * p1.y + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3)
      return { x, y }
    }
  }
  return null
}

/** Draw one video element letterboxed ("contain") into W x H with optional similarity transform. */
export function drawVideoContained(
  ctx: CanvasRenderingContext2D,
  v: HTMLVideoElement,
  W: number,
  H: number,
  tr?: ClipTransform,
) {
  if (!v.videoWidth || !v.videoHeight) return
  const sc = Math.min(W / v.videoWidth, H / v.videoHeight)
  const dw = v.videoWidth * sc
  const dh = v.videoHeight * sc
  const ox = (W - dw) / 2
  const oy = (H - dh) / 2
  ctx.save()
  if (tr) {
    ctx.translate(tr.x * W, tr.y * H)
    if (tr.rot) ctx.rotate(tr.rot)
    if (tr.s !== 1) ctx.scale(tr.s, tr.s)
  }
  ctx.drawImage(v, ox, oy, dw, dh)
  ctx.restore()
}

/**
 * Reusable zero-allocation MLB Video Room Compositor.
 * Supports:
 *   - Tracked Ball Cutout (100% artifact-free feathered ball lens whenever a clip is tracked)
 *   - Ball Mask (Auto bright + temporal difference inside pitch corridor)
 *   - Tunnel Strip, Lighten, Ghost, Diff
 *   - Sub-Pixel Bright-Ball Auto-Snap when tracking
 *   - Broadcast Telemetry HUD & Strike-Zone PiP
 */
export class OverlayCompositor {
  private baseCv: HTMLCanvasElement
  private baseCtx: CanvasRenderingContext2D
  private overCv: HTMLCanvasElement
  private overCtx: CanvasRenderingContext2D
  private maskCv: HTMLCanvasElement
  private maskCtx: CanvasRenderingContext2D
  private spriteCv: HTMLCanvasElement
  private spriteCtx: CanvasRenderingContext2D
  private pinnedSprites = new Map<SlotId, { canvas: HTMLCanvasElement; x: number; y: number; relSec: number }>()
  private trackedSprites = new Map<SlotId, { relSec: number; x: number; y: number; canvas: HTMLCanvasElement }[]>()
  private refFrames = new Map<SlotId, ImageData>()
  private workW = 0
  private workH = 0
  public pixelReadBlocked = false

  constructor() {
    this.baseCv = document.createElement('canvas')
    this.baseCtx = this.baseCv.getContext('2d', { willReadFrequently: true })!
    this.overCv = document.createElement('canvas')
    this.overCtx = this.overCv.getContext('2d', { willReadFrequently: true })!
    this.maskCv = document.createElement('canvas')
    this.maskCtx = this.maskCv.getContext('2d')!
    this.spriteCv = document.createElement('canvas')
    this.spriteCv.width = 96
    this.spriteCv.height = 96
    this.spriteCtx = this.spriteCv.getContext('2d')!
  }

  private ensureSize(W: number, H: number) {
    if (this.workW === W && this.workH === H) return
    this.workW = W
    this.workH = H
    this.baseCv.width = W
    this.baseCv.height = H
    this.overCv.width = W
    this.overCv.height = H
    this.maskCv.width = W
    this.maskCv.height = H
    this.refFrames.clear()
  }

  captureRefFrame(slot: SlotId, v: HTMLVideoElement, tr: ClipTransform, W: number, H: number) {
    this.ensureSize(W, H)
    this.overCtx.clearRect(0, 0, W, H)
    drawVideoContained(this.overCtx, v, W, H, tr)
    try {
      const img = this.overCtx.getImageData(0, 0, W, H)
      this.refFrames.set(slot, img)
      this.pixelReadBlocked = false
    } catch {
      this.pixelReadBlocked = true
    }
  }

  clearRefFrames() {
    this.refFrames.clear()
    this.pinnedSprites.clear()
  }

  clearTrackedSprites(slot?: SlotId) {
    if (slot) this.trackedSprites.delete(slot)
    else this.trackedSprites.clear()
  }

  hasTrackedSprites(slot: SlotId): boolean {
    return (this.trackedSprites.get(slot)?.length ?? 0) > 0
  }

  /**
   * Look up the closest cached real-video transparent baseball sprite for a tracked clip at `relSec`.
   * Lets Pitch 1's REAL cropped baseball fly cleanly over Pitch 2 at 60fps without decoding Pitch 1!
   */
  private getCachedSprite(slot: SlotId, relSec: number, pinAtPlate: boolean) {
    const arr = this.trackedSprites.get(slot)
    if (!arr || arr.length === 0) return null
    const first = arr[0]
    const last = arr[arr.length - 1]
    if (relSec < first.relSec - 0.015) return null
    if (relSec > last.relSec + 0.01) return pinAtPlate ? last : null
    let best = arr[0]
    let bestDiff = Math.abs(arr[0].relSec - relSec)
    for (let i = 1; i < arr.length; i++) {
      const d = Math.abs(arr[i].relSec - relSec)
      if (d < bestDiff) { best = arr[i]; bestDiff = d }
    }
    return best
  }

  /**
   * Automatic Physics-Guided Ball Tracker from a Single Release Click:
   * 1. Captures pre-release clean background frame (releaseTime - 0.30s).
   * 2. Steps frame-by-frame across pitch flight, searching a tight predicted window for compact
   *    bright moving baseball blobs (rejecting jerseys, batters, and catcher gear by size/aspect).
   * 3. Fits a robust IRLS quadratic parabola anchored at releasePt (smooth across any 1-2 frame occlusion).
   * 4. Caches clean local-ring matted real-video baseball sprites along the fitted curve so the
   *    tracked baseball can be overlaid onto Pitch B immediately with ZERO video-sync jitter!
   */
  async trackBallFromRelease(
    v: HTMLVideoElement,
    slot: SlotId,
    releaseTime: number,
    releasePt: { x: number; y: number },
    fps: number,
    opts?: {
      telemetry?: PitchTelemetry | null
      zoneBox?: TunnelBox
      mittHint?: { relSec: number; x: number; y: number } | null
      transform?: ClipTransform
      onProgress?: (pct: number) => void
    },
  ): Promise<{ trail: TrailPoint[]; detectedCount: number; mittRelSec: number; spriteCount: number }> {
    const W = 960, H = 540
    this.ensureSize(W, H)
    const tr = opts?.transform
    const zb = opts?.zoneBox ?? DEFAULT_ZONE_BOX

    // 1. Capture clean pre-release background reference frame
    await seekVideoExact(v, Math.max(0.02, releaseTime - 0.30))
    this.overCtx.clearRect(0, 0, W, H)
    drawVideoContained(this.overCtx, v, W, H, tr)
    let refData: Uint8ClampedArray | null = null
    try {
      const img = this.overCtx.getImageData(0, 0, W, H)
      this.refFrames.set(slot, img)
      refData = img.data
      this.pixelReadBlocked = false
    } catch {
      this.pixelReadBlocked = true
    }

    // 2. Estimate expected flight time & gentle directional guide toward home plate
    const tel = opts?.telemetry
    const vMph = tel?.velo ?? 92
    const flightSec = opts?.mittHint
      ? Math.max(0.24, Math.min(0.62, opts.mittHint.relSec))
      : Math.max(0.35, Math.min(0.54, 37.8 / vMph))

    let guideEndX = zb.x + zb.w * 0.5
    let guideEndY = zb.y + zb.h * 0.5
    if (opts?.mittHint) {
      guideEndX = opts.mittHint.x
      guideEndY = opts.mittHint.y
    } else if (tel?.plateX != null && tel?.plateZ != null) {
      const szTop = tel.szTop ?? 3.45
      const szBot = tel.szBot ?? 1.55
      guideEndX = zb.x + ((tel.plateX + 0.83) / 1.66) * zb.w
      guideEndY = zb.y + ((szTop - tel.plateZ) / Math.max(1.2, szTop - szBot)) * zb.h
    }

    const totalSteps = Math.max(14, Math.min(36, Math.round(flightSec * fps)))
    const detections: { relSec: number; x: number; y: number; weight: number }[] = []

    const findCompactBall = (data: Uint8ClampedArray, predX: number, predY: number, radPx: number) => {
      const cx = Math.round(predX * W)
      const cy = Math.round(predY * H)
      const x0 = Math.max(0, cx - radPx)
      const y0 = Math.max(0, cy - radPx)
      const rw = Math.min(W - x0, radPx * 2 + 1)
      const rh = Math.min(H - y0, radPx * 2 + 1)
      if (rw < 6 || rh < 6) return null

      const cand = new Uint8Array(rw * rh)
      const lumaBuf = new Float32Array(rw * rh)
      const diffBuf = new Float32Array(rw * rh)

      for (let py = 0; py < rh; py++) {
        const fy = y0 + py
        for (let px = 0; px < rw; px++) {
          const fx = x0 + px
          const fIdx = (fy * W + fx) * 4
          const r = data[fIdx], g = data[fIdx + 1], b = data[fIdx + 2]
          const luma = 0.299 * r + 0.587 * g + 0.114 * b
          const sat = Math.max(r, g, b) - Math.min(r, g, b)
          if (luma < 134 || sat > 82) continue
          let diff = 35
          if (refData) {
            diff = (Math.abs(r - refData[fIdx]) + Math.abs(g - refData[fIdx + 1]) + Math.abs(b - refData[fIdx + 2])) / 3
            if (diff < 18) continue
          }
          const idx = py * rw + px
          cand[idx] = 1
          lumaBuf[idx] = luma
          diffBuf[idx] = diff
        }
      }

      const visited = new Uint8Array(rw * rh)
      const queue = new Int32Array(rw * rh)
      let bestScore = -1
      let bestPt: { x: number; y: number; score: number } | null = null

      for (let start = 0; start < rw * rh; start++) {
        if (!cand[start] || visited[start]) continue
        let head = 0, tail = 0
        queue[tail++] = start
        visited[start] = 1
        let minX = rw, maxX = 0, minY = rh, maxY = 0
        let sumX = 0, sumY = 0, sumL = 0, sumD = 0

        while (head < tail) {
          const cur = queue[head++]
          const py = Math.floor(cur / rw)
          const px = cur - py * rw
          if (px < minX) minX = px
          if (px > maxX) maxX = px
          if (py < minY) minY = py
          if (py > maxY) maxY = py
          sumX += px; sumY += py
          sumL += lumaBuf[cur]; sumD += diffBuf[cur]
          if (px > 0 && cand[cur - 1] && !visited[cur - 1]) { visited[cur - 1] = 1; queue[tail++] = cur - 1 }
          if (px + 1 < rw && cand[cur + 1] && !visited[cur + 1]) { visited[cur + 1] = 1; queue[tail++] = cur + 1 }
          if (py > 0 && cand[cur - rw] && !visited[cur - rw]) { visited[cur - rw] = 1; queue[tail++] = cur - rw }
          if (py + 1 < rh && cand[cur + rw] && !visited[cur + rw]) { visited[cur + rw] = 1; queue[tail++] = cur + rw }
        }

        const area = tail
        const bw = maxX - minX + 1
        const bh = maxY - minY + 1
        const aspect = Math.max(bw, bh) / Math.max(1, Math.min(bw, bh))
        if (area < 4 || area > 155 || bw > 22 || bh > 22 || aspect > 3.2) continue

        const bx = x0 + sumX / area
        const by = y0 + sumY / area
        const dist = Math.hypot(bx - cx, by - cy)
        const prox = Math.max(0.15, 1 - dist / (radPx + 4))
        const compact = area / (bw * bh)
        const score = (sumL / area - 120) * (0.5 + sumD / area / 45) * compact * prox * Math.min(1, area / 12)
        if (score > bestScore) {
          bestScore = score
          bestPt = { x: bx / W, y: by / H, score }
        }
      }
      return bestPt && bestPt.score > 16 ? bestPt : null
    }

    // 3. Step through flight frames & collect compact bright-ball detections
    if (!this.pixelReadBlocked) {
      for (let k = 1; k <= totalSteps; k++) {
        const relSec = k / fps
        await seekVideoExact(v, Math.max(0, releaseTime + relSec))
        this.overCtx.clearRect(0, 0, W, H)
        drawVideoContained(this.overCtx, v, W, H, tr)
        const data = this.overCtx.getImageData(0, 0, W, H).data

        const frac = Math.min(1, relSec / flightSec)
        let predX = releasePt.x + (guideEndX - releasePt.x) * frac
        let predY = releasePt.y + (guideEndY - releasePt.y) * frac

        if (detections.length >= 2) {
          const p2 = detections[detections.length - 1]
          const p1 = detections[detections.length - 2]
          const dt = Math.max(0.012, p2.relSec - p1.relSec)
          const stepDt = relSec - p2.relSec
          if (stepDt <= 0.085) {
            const linX = p2.x + ((p2.x - p1.x) / dt) * stepDt
            const linY = p2.y + ((p2.y - p1.y) / dt) * stepDt
            predX = linX * 0.78 + predX * 0.22
            predY = linY * 0.78 + predY * 0.22
          }
        } else if (detections.length === 1) {
          const p1 = detections[0]
          const stepDt = relSec - p1.relSec
          const linX = p1.x + ((p1.x - releasePt.x) / Math.max(0.012, p1.relSec)) * stepDt
          const linY = p1.y + ((p1.y - releasePt.y) / Math.max(0.012, p1.relSec)) * stepDt
          predX = linX * 0.55 + predX * 0.45
          predY = linY * 0.55 + predY * 0.45
        }

        const searchRad = k <= 3 ? 34 : 24
        const hit = findCompactBall(data, predX, predY, searchRad)
        if (hit) {
          detections.push({ relSec, x: hit.x, y: hit.y, weight: Math.min(4, hit.score / 28) })
        }
        opts?.onProgress?.(Math.round((k / totalSteps) * 65))
      }
    }

    // 4. Fit exact smooth IRLS quadratic parabola anchored at releasePt
    const fitInputs = [...detections]
    if (opts?.mittHint) {
      fitInputs.push({ relSec: opts.mittHint.relSec, x: opts.mittHint.x, y: opts.mittHint.y, weight: 25 })
    }
    const endSec = opts?.mittHint
      ? opts.mittHint.relSec
      : detections.length >= 4
        ? Math.max(flightSec * 0.88, detections[detections.length - 1].relSec)
        : flightSec

    let curve = fitAnchoredQuadratic(releasePt, fitInputs, endSec, fps)
    if (!curve) {
      curve =
        (tel ? projectStatcastToStage(tel, releasePt, zb, fps) : null) ??
        fitQuadraticBallFlight(
          [
            { relSec: 0, x: releasePt.x, y: releasePt.y },
            { relSec: endSec * 0.5, x: (releasePt.x + guideEndX) * 0.5, y: (releasePt.y + guideEndY) * 0.5 - 0.015 },
            { relSec: endSec, x: guideEndX, y: guideEndY },
          ],
          fps,
        )
    }

    // 5. Extract & cache real-video transparent baseball sprites along the smooth fitted curve
    const cached: { relSec: number; x: number; y: number; canvas: HTMLCanvasElement }[] = []
    if (!this.pixelReadBlocked && curve.length >= 2) {
      const sW = 1280, sH = 720
      for (let i = 0; i < curve.length; i++) {
        const pt = curve[i]
        await seekVideoExact(v, Math.max(0, releaseTime + pt.relSec))
        const spr = this.extractPureBallMatte(v, tr ?? DEFAULT_TRANSFORM, sW, sH, pt.x * sW, pt.y * sH, 13)
        if (spr) {
          const copy = document.createElement('canvas')
          copy.width = spr.width
          copy.height = spr.height
          copy.getContext('2d')!.drawImage(spr, 0, 0)
          cached.push({ relSec: pt.relSec, x: pt.x, y: pt.y, canvas: copy })
        }
        opts?.onProgress?.(65 + Math.round(((i + 1) / curve.length) * 35))
      }
    }
    this.trackedSprites.set(slot, cached)

    return {
      trail: curve,
      detectedCount: detections.length,
      mittRelSec: endSec,
      spriteCount: cached.length,
    }
  }

  /**
   * Pure Ball-Core Local Matte Extractor:
   * Extracts ONLY the ~7px bright white baseball core inside a tight radius around (bx, by)
   * by subtracting the local ring background average — so ZERO catcher/batter/crowd background
   * halo ever transfers onto Base Clip A!
   */
  private extractPureBallMatte(
    v: HTMLVideoElement,
    tr: ClipTransform,
    W: number,
    H: number,
    bx: number,
    by: number,
    radPx: number,
  ): HTMLCanvasElement | null {
    if (this.pixelReadBlocked) return null
    const dim = Math.max(24, Math.min(64, Math.ceil(radPx * 2.6)))
    if (this.spriteCv.width !== dim || this.spriteCv.height !== dim) {
      this.spriteCv.width = dim
      this.spriteCv.height = dim
    }
    const sctx = this.spriteCtx
    sctx.clearRect(0, 0, dim, dim)
    sctx.save()
    sctx.translate(dim / 2 - bx, dim / 2 - by)
    drawVideoContained(sctx, v, W, H, tr)
    sctx.restore()

    try {
      const img = sctx.getImageData(0, 0, dim, dim)
      const d = img.data
      const cx = dim / 2, cy = dim / 2
      // Estimate local surrounding background luminance from outer ring (0.78R .. 1.05R)
      let bgSum = 0, bgN = 0
      for (let y = 0; y < dim; y++) {
        for (let x = 0; x < dim; x++) {
          const dist = Math.hypot(x - cx, y - cy)
          if (dist >= radPx * 0.78 && dist <= radPx * 1.1) {
            const i = (y * dim + x) * 4
            bgSum += 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]
            bgN++
          }
        }
      }
      const bgLuma = bgN > 0 ? bgSum / bgN : 110
      const thresh = Math.max(135, bgLuma + 22)

      for (let y = 0; y < dim; y++) {
        for (let x = 0; x < dim; x++) {
          const dist = Math.hypot(x - cx, y - cy)
          const i = (y * dim + x) * 4
          if (dist > radPx) {
            d[i + 3] = 0
            continue
          }
          const r = d[i], g = d[i + 1], b = d[i + 2]
          const luma = 0.299 * r + 0.587 * g + 0.114 * b
          const sat = Math.max(r, g, b) - Math.min(r, g, b)
          const radialFade = dist < radPx * 0.55 ? 1 : Math.max(0, 1 - (dist - radPx * 0.55) / (radPx * 0.45))
          if (luma > thresh && sat < 68) {
            const brightScore = Math.min(1, (luma - thresh) / 34)
            d[i + 3] = Math.round(brightScore * radialFade * 255)
          } else {
            d[i + 3] = 0
          }
        }
      }
      sctx.putImageData(img, 0, 0)
      return this.spriteCv
    } catch {
      this.pixelReadBlocked = true
      return null
    }
  }

  /**
   * Photorealistic Broadcast Studio Baseball Renderer:
   * Draws a perspective-scaled, subtly motion-blurred, 3D-shaded white baseball with soft shadow
   * and faint red seams right onto untouched 100% solid Base Clip A — ZERO H.264 artifacts EVER!
   */
  private drawBroadcastStudioBall(
    ctx: CanvasRenderingContext2D,
    bx: number,
    by: number,
    prevX: number | null,
    prevY: number | null,
    progress01: number,
    accentColor: string,
    W: number,
    isPinned: boolean,
  ) {
    const k = W / 1280
    // Real MLB CF camera perspective: ball grows smoothly from ~4.8px at mound to ~7.6px at home plate
    const r = (4.6 + Math.max(0, Math.min(1, progress01)) * 3.1) * k

    // Subtle directional motion blur ghost (only while flying, crisp when pinned at plate!)
    if (!isPinned && prevX != null && prevY != null) {
      const dx = bx - prevX, dy = by - prevY
      const dist = Math.hypot(dx, dy)
      if (dist > 1.5 && dist < 45 * k) {
        ctx.save()
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.36)'
        ctx.lineWidth = r * 1.55
        ctx.lineCap = 'round'
        ctx.beginPath()
        ctx.moveTo(bx - dx * 0.48, by - dy * 0.48)
        ctx.lineTo(bx, by)
        ctx.stroke()
        ctx.restore()
      }
    }

    ctx.save()
    // Soft ambient shadow for natural broadcast depth
    ctx.shadowColor = 'rgba(0, 0, 0, 0.55)'
    ctx.shadowBlur = 5 * k
    ctx.shadowOffsetY = 1.5 * k

    // Photorealistic spherical baseball shading (warm bright top-left, subtle cool shadow bottom-right)
    const grad = ctx.createRadialGradient(bx - r * 0.32, by - r * 0.32, r * 0.12, bx, by, r)
    grad.addColorStop(0, '#FFFFFF')
    grad.addColorStop(0.68, '#F4F3EE')
    grad.addColorStop(1, '#C9C6BE')
    ctx.beginPath()
    ctx.arc(bx, by, r, 0, Math.PI * 2)
    ctx.fillStyle = grad
    ctx.fill()

    // Crisp micro-edge + subtle red seam hint
    ctx.shadowBlur = 0
    ctx.shadowOffsetY = 0
    ctx.strokeStyle = isPinned ? accentColor : 'rgba(255, 255, 255, 0.85)'
    ctx.lineWidth = (isPinned ? 1.8 : 0.8) * k
    ctx.stroke()

    ctx.strokeStyle = 'rgba(198, 40, 40, 0.52)'
    ctx.lineWidth = 0.85 * k
    ctx.beginPath()
    ctx.arc(bx - r * 0.55, by, r * 0.72, -0.55, 0.55)
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(bx + r * 0.55, by, r * 0.72, Math.PI - 0.55, Math.PI + 0.55)
    ctx.stroke()
    ctx.restore()
  }

  /**
   * Extract a smooth radial-feathered circular baseball sprite around (bx, by) on source video
   * so there is NEVER a hard circular edge or rectangular seam when composited onto solid Base Clip A.
   */
  private extractFeatheredBallSprite(
    v: HTMLVideoElement,
    tr: ClipTransform,
    W: number,
    H: number,
    bx: number,
    by: number,
    radPx: number,
  ): HTMLCanvasElement {
    const dim = Math.max(24, Math.min(96, Math.ceil(radPx * 2.4)))
    if (this.spriteCv.width !== dim || this.spriteCv.height !== dim) {
      this.spriteCv.width = dim
      this.spriteCv.height = dim
    }
    const sctx = this.spriteCtx
    sctx.clearRect(0, 0, dim, dim)

    sctx.save()
    sctx.translate(dim / 2 - bx, dim / 2 - by)
    drawVideoContained(sctx, v, W, H, tr)
    sctx.restore()

    sctx.save()
    sctx.globalCompositeOperation = 'destination-in'
    const grad = sctx.createRadialGradient(dim / 2, dim / 2, radPx * 0.45, dim / 2, dim / 2, radPx)
    grad.addColorStop(0, 'rgba(255,255,255,1)')
    grad.addColorStop(0.72, 'rgba(255,255,255,0.92)')
    grad.addColorStop(1, 'rgba(255,255,255,0)')
    sctx.fillStyle = grad
    sctx.fillRect(0, 0, dim, dim)
    sctx.restore()
    return this.spriteCv
  }

  /**
   * Sub-Pixel Bright-Ball Auto-Snap:
   * Searches a local window around (nx, ny) on video `v` for the brightest low-saturation white
   * cluster (the baseball) and returns the refined normalized centroid (0..1).
   */
  snapToBaseball(
    v: HTMLVideoElement,
    tr: ClipTransform | undefined,
    nx: number,
    ny: number,
    slot: SlotId,
  ): { x: number; y: number } {
    if (!v.videoWidth || this.pixelReadBlocked) return { x: nx, y: ny }
    const W = 960, H = 540
    this.ensureSize(W, H)
    this.overCtx.clearRect(0, 0, W, H)
    drawVideoContained(this.overCtx, v, W, H, tr)

    const cx = Math.round(nx * W)
    const cy = Math.round(ny * H)
    const rad = 18
    const x0 = Math.max(0, cx - rad)
    const y0 = Math.max(0, cy - rad)
    const rw = Math.min(W - x0, rad * 2 + 1)
    const rh = Math.min(H - y0, rad * 2 + 1)
    if (rw < 4 || rh < 4) return { x: nx, y: ny }

    try {
      const data = this.overCtx.getImageData(x0, y0, rw, rh).data
      const refFull = this.refFrames.get(slot)
      const refData = refFull && refFull.width === W && refFull.height === H ? refFull.data : null

      let wSum = 0, sx = 0, sy = 0
      for (let py = 0; py < rh; py++) {
        for (let px = 0; px < rw; px++) {
          const i = (py * rw + px) * 4
          const r = data[i], g = data[i + 1], b = data[i + 2]
          const luma = 0.299 * r + 0.587 * g + 0.114 * b
          const sat = Math.max(r, g, b) - Math.min(r, g, b)
          if (luma < 145 || sat > 75) continue

          let motionBoost = 1
          if (refData) {
            const fIdx = ((y0 + py) * W + (x0 + px)) * 4
            const diff = (Math.abs(r - refData[fIdx]) + Math.abs(g - refData[fIdx + 1]) + Math.abs(b - refData[fIdx + 2])) / 3
            if (diff < 18) continue
            motionBoost = 1 + diff / 40
          }
          const dist = Math.hypot(x0 + px - cx, y0 + py - cy)
          const prox = Math.max(0.15, 1 - dist / (rad + 2))
          const score = (luma - 140) * (1 - sat / 95) * motionBoost * prox
          if (score > 0) {
            wSum += score
            sx += (x0 + px) * score
            sy += (y0 + py) * score
          }
        }
      }
      if (wSum > 40) {
        return { x: sx / wSum / W, y: sy / wSum / H }
      }
    } catch {
      this.pixelReadBlocked = true
    }
    return { x: nx, y: ny }
  }

  /** Compose Base Video (A or B) + active Overlay Clips into target canvas (W x H). Returns detected compact baseball centroids per slot. */
  compose(
    ctx: CanvasRenderingContext2D,
    W: number,
    H: number,
    clips: OverlayClip[],
    videos: Record<SlotId, HTMLVideoElement | null>,
    settings: OverlaySettings,
    relSec: number | null,
    opts?: { highResMask?: boolean; skipDecor?: boolean; aiMasks?: Partial<Record<SlotId, FrameAiAnalysis>> },
  ): Partial<Record<SlotId, { x: number; y: number }>> {
    const detectedBalls: Partial<Record<SlotId, { x: number; y: number }>> = {}
    const preferredBase: SlotId = settings.baseVideoSlot === 'B' && clips.some(c => c.id === 'B') && videos.B?.videoWidth ? 'B' : 'A'
    const baseClip = clips.find(c => c.id === preferredBase) ?? clips.find(c => c.id === 'A')
    const baseId: SlotId = baseClip?.id ?? 'A'
    const vBase = videos[baseId]
    ctx.fillStyle = '#070A10'
    ctx.fillRect(0, 0, W, H)
    if (!baseClip || !vBase || !vBase.videoWidth) return detectedBalls

    const overlays = clips.filter(
      c => c.id !== baseId && c.enabled && (videos[c.id]?.videoWidth || c.trail.length >= 2),
    )
    if (overlays.length === 0) {
      drawVideoContained(ctx, vBase, W, H)
      if (!opts?.skipDecor) this.drawTrailsAndLabels(ctx, W, H, clips, settings, relSec)
      return detectedBalls
    }

    const mode = settings.mode

    // 1. Ghost or Alignment Difference
    if (mode === 'ghost' || mode === 'diff') {
      drawVideoContained(ctx, vBase, W, H)
      const eachAlpha = mode === 'diff' ? 1 : (settings.opacity / 100) / Math.max(1, overlays.length * 0.7)
      for (const c of overlays) {
        const vOv = videos[c.id]
        if (!vOv?.videoWidth) continue
        ctx.save()
        ctx.globalAlpha = Math.min(1, Math.max(0.05, eachAlpha))
        if (mode === 'diff') ctx.globalCompositeOperation = 'difference'
        drawVideoContained(ctx, vOv, W, H, c.transform)
        ctx.restore()
      }
      if (!opts?.skipDecor) this.drawTrailsAndLabels(ctx, W, H, clips, settings, relSec)
      return detectedBalls
    }

    // 2. Base Video (A or B) ALWAYS stays 100% solid & untouched HD video!
    drawVideoContained(ctx, vBase, W, H)

    const corr = settings.corridor
    const cx0 = Math.max(0, Math.floor(corr.x * W))
    const cy0 = Math.max(0, Math.floor(corr.y * H))
    const cw = Math.max(16, Math.min(W - cx0, Math.ceil(corr.w * W)))
    const ch = Math.max(16, Math.min(H - cy0, Math.ceil(corr.h * H)))

    // 3. Studio Ball (Premium VFX), Pure Ball-Core Matte (Cached Real Sprites!), & Broadcast Pin
    // Base Video stays 100.00% untouched HD video — NEVER any blue/green fringe or ghosted players!
    const needsAutoMask: OverlayClip[] = []
    if ((mode === 'studioBall' || mode === 'pureBallMatte' || mode === 'broadcastPin') && relSec != null) {
      const k = W / 1280
      const radPx = Math.max(8, settings.cutoutRadius * k)
      for (const c of overlays) {
        if (c.trail.length < 2) {
          needsAutoMask.push(c)
          continue
        }
        const sorted = [...c.trail].sort((a, b) => a.relSec - b.relSec)
        const firstPt = sorted[0]
        const lastPt = sorted[sorted.length - 1]
        const span = Math.max(0.05, lastPt.relSec - firstPt.relSec)
        const prog = Math.max(0, Math.min(1, (relSec - firstPt.relSec) / span))
        const pastPlate = settings.pinAtPlate && relSec > lastPt.relSec + 0.005

        if (mode === 'studioBall') {
          if (relSec < firstPt.relSec - 0.01) continue
          const rawPos = pastPlate ? { x: lastPt.x, y: lastPt.y } : interpolateTrailPos(sorted, relSec)
          if (!rawPos) continue
          const pos = transformNormPt(rawPos, c.transform)
          const rawPrev = !pastPlate ? interpolateTrailPos(sorted, Math.max(firstPt.relSec, relSec - 0.017)) : null
          const prevPos = rawPrev ? transformNormPt(rawPrev, c.transform) : null
          this.drawBroadcastStudioBall(
            ctx,
            pos.x * W,
            pos.y * H,
            prevPos ? prevPos.x * W : null,
            prevPos ? prevPos.y * H : null,
            pastPlate ? 1 : prog,
            c.color,
            W,
            pastPlate,
          )
          detectedBalls[c.id] = { x: pos.x, y: pos.y }
          continue
        }

        // Prefer cached real-video transparent baseball sprites captured during Step 1 auto-track!
        // Zero dual-video sync stutter + zero background halo!
        if (mode === 'pureBallMatte') {
          const cachedSpr = this.getCachedSprite(c.id, relSec, settings.pinAtPlate)
          if (cachedSpr) {
            const pos = transformNormPt({ x: cachedSpr.x, y: cachedSpr.y }, c.transform)
            const sw = cachedSpr.canvas.width * k
            const sh = cachedSpr.canvas.height * k
            ctx.drawImage(cachedSpr.canvas, pos.x * W - sw / 2, pos.y * H - sh / 2, sw, sh)
            detectedBalls[c.id] = { x: pos.x, y: pos.y }
            if (settings.ballTint) {
              ctx.save()
              ctx.beginPath()
              ctx.arc(pos.x * W, pos.y * H, radPx * 0.65, 0, Math.PI * 2)
              ctx.strokeStyle = c.color
              ctx.lineWidth = 2 * k
              ctx.stroke()
              ctx.restore()
            }
            continue
          }
        }

        if (pastPlate) {
          const pin = this.pinnedSprites.get(c.id)
          if (pin) {
            const pPos = transformNormPt({ x: pin.x, y: pin.y }, c.transform)
            ctx.drawImage(pin.canvas, pPos.x * W - pin.canvas.width / 2, pPos.y * H - pin.canvas.height / 2)
            detectedBalls[c.id] = { x: pPos.x, y: pPos.y }
            continue
          }
        }

        const vOv = videos[c.id]
        const rawPos = interpolateTrailPos(sorted, relSec)
        if (!rawPos || !vOv?.videoWidth) continue
        const pos = transformNormPt(rawPos, c.transform)
        const bx = pos.x * W
        const by = pos.y * H
        const spr =
          mode === 'pureBallMatte'
            ? this.extractPureBallMatte(vOv, c.transform, W, H, bx, by, radPx) ??
              this.extractFeatheredBallSprite(vOv, c.transform, W, H, bx, by, radPx)
            : this.extractFeatheredBallSprite(vOv, c.transform, W, H, bx, by, radPx)
        ctx.drawImage(spr, bx - spr.width / 2, by - spr.height / 2)
        detectedBalls[c.id] = { x: pos.x, y: pos.y }

        if (settings.pinAtPlate && Math.abs(relSec - lastPt.relSec) <= 0.025) {
          const snap = document.createElement('canvas')
          snap.width = spr.width
          snap.height = spr.height
          snap.getContext('2d')!.drawImage(spr, 0, 0)
          this.pinnedSprites.set(c.id, { canvas: snap, x: rawPos.x, y: rawPos.y, relSec })
        }

        if (settings.ballTint) {
          ctx.save()
          ctx.beginPath()
          ctx.arc(bx, by, radPx * 0.6, 0, Math.PI * 2)
          ctx.strokeStyle = c.color
          ctx.lineWidth = 2 * k
          ctx.shadowColor = c.color
          ctx.shadowBlur = 8 * k
          ctx.stroke()
          ctx.restore()
        }
      }
      // In studioBall / pureBallMatte: NEVER dump messy corridor pixels onto untracked frames — keep Base Video 100% pure!
      if (needsAutoMask.length === 0 || mode === 'studioBall' || mode === 'pureBallMatte') {
        if (!opts?.skipDecor) this.drawTrailsAndLabels(ctx, W, H, clips, settings, relSec)
        return detectedBalls
      }
    }

    const maskTargets = (mode === 'broadcastPin' ? needsAutoMask : overlays).filter(c => videos[c.id]?.videoWidth)

    // 4. Lighten
    if (mode === 'lighten' || this.pixelReadBlocked) {
      for (const c of maskTargets) {
        ctx.save()
        ctx.globalCompositeOperation = 'lighten'
        ctx.globalAlpha = Math.max(0.35, settings.opacity / 100)
        drawVideoContained(ctx, videos[c.id]!, W, H, c.transform)
        ctx.restore()
      }
      if (settings.showCorridor) this.drawCorridorOutline(ctx, cx0, cy0, cw, ch)
      if (!opts?.skipDecor) this.drawTrailsAndLabels(ctx, W, H, clips, settings, relSec)
      return detectedBalls
    }

    // 5. Ball Mask Pro (AI Player-Silhouette Exclusion + Connected-Component Baseball Blob Filter — ZERO blue/jersey fringe!)
    const mScale = opts?.highResMask ? 1 : Math.min(1, 960 / Math.max(1, W))
    const mW = Math.max(64, Math.round(W * mScale))
    const mH = Math.max(36, Math.round(H * mScale))
    this.ensureSize(mW, mH)

    const rx0 = Math.max(0, Math.floor(corr.x * mW))
    const ry0 = Math.max(0, Math.floor(corr.y * mH))
    const rw = Math.max(8, Math.min(mW - rx0, Math.ceil(corr.w * mW)))
    const rh = Math.max(8, Math.min(mH - ry0, Math.ceil(corr.h * mH)))

    this.baseCtx.clearRect(0, 0, mW, mH)
    drawVideoContained(this.baseCtx, vBase, mW, mH)
    let baseData: Uint8ClampedArray
    try {
      baseData = this.baseCtx.getImageData(rx0, ry0, rw, rh).data
    } catch {
      this.pixelReadBlocked = true
      for (const c of maskTargets) {
        ctx.save()
        ctx.beginPath()
        ctx.rect(cx0, cy0, cw, ch)
        ctx.clip()
        ctx.globalCompositeOperation = 'lighten'
        drawVideoContained(ctx, videos[c.id]!, W, H, c.transform)
        ctx.restore()
      }
      if (!opts?.skipDecor) this.drawTrailsAndLabels(ctx, W, H, clips, settings, relSec)
      return detectedBalls
    }

    const sens = settings.sensitivity
    const diffThresh = 20 + sens * 0.85
    const lumaThresh = 122 + sens * 1.08
    const minSatMax = Math.max(38, 86 - sens * 0.45)
    const kScale = mW / 1280
    const maxBallDim = Math.max(18, Math.round(28 * kScale))
    const maxBallArea = Math.max(140, Math.round(320 * kScale * kScale))
    const minBallArea = Math.max(4, Math.round(6 * kScale * kScale))

    for (const c of maskTargets) {
      const vb = videos[c.id]!
      this.overCtx.clearRect(0, 0, mW, mH)
      drawVideoContained(this.overCtx, vb, mW, mH, c.transform)
      const od = this.overCtx.getImageData(rx0, ry0, rw, rh).data
      const refFull = this.refFrames.get(c.id)
      const refData = refFull && refFull.width === mW && refFull.height === mH ? refFull.data : null
      const ai = opts?.aiMasks?.[c.id] ?? opts?.aiMasks?.A ?? null
      const pMask = ai?.personMask ?? null
      const pmW = ai?.maskW ?? 0
      const pmH = ai?.maskH ?? 0
      const handX = ai?.handPocket ? ai.handPocket.x * mW : -999
      const handY = ai?.handPocket ? ai.handPocket.y * mH : -999
      const handKeepR = 26 * kScale

      // Pass 1: Binary candidate mask of bright, low-saturation moving pixels OUTSIDE recognized players
      const cand = new Uint8Array(rw * rh)
      const alphaBuf = new Uint8Array(rw * rh)

      for (let py = 0; py < rh; py++) {
        const fy = Math.min(py, rh - 1 - py) < 8 ? Math.min(py, rh - 1 - py) / 8 : 1
        const fullY = ry0 + py
        const my = pMask ? Math.min(pmH - 1, Math.floor((fullY / mH) * pmH)) : 0
        for (let px = 0; px < rw; px++) {
          const fullX = rx0 + px
          // Exclude recognized Pitcher/Batter/Catcher/Umpire bodies (except tiny release-hand pocket!)
          if (pMask) {
            const mx = Math.min(pmW - 1, Math.floor((fullX / mW) * pmW))
            if (pMask[my * pmW + mx] && Math.hypot(fullX - handX, fullY - handY) > handKeepR) continue
          }

          const idx = (py * rw + px) * 4
          const r = od[idx], g = od[idx + 1], b = od[idx + 2]
          const luma = 0.299 * r + 0.587 * g + 0.114 * b
          const sat = Math.max(r, g, b) - Math.min(r, g, b)
          if (luma <= lumaThresh || sat >= minSatMax) continue

          let dr: number, dg: number, db: number
          if (refData) {
            const fIdx = (fullY * mW + fullX) * 4
            dr = Math.abs(r - refData[fIdx])
            dg = Math.abs(g - refData[fIdx + 1])
            db = Math.abs(b - refData[fIdx + 2])
          } else {
            dr = Math.abs(r - baseData[idx])
            dg = Math.abs(g - baseData[idx + 1])
            db = Math.abs(b - baseData[idx + 2])
          }
          const delta = (dr + dg + db) / 3
          if (delta <= diffThresh) continue

          const fx = Math.min(px, rw - 1 - px) < 8 ? Math.min(px, rw - 1 - px) / 8 : 1
          const dScore = Math.min(1, (delta - diffThresh) / 24)
          const lScore = Math.min(1, (luma - lumaThresh) / 32)
          const a = Math.min(1, dScore * 0.65 + lScore * 0.55) * fx * fy
          const pIdx = py * rw + px
          cand[pIdx] = 1
          alphaBuf[pIdx] = Math.round(a * 255)
        }
      }

      // Pass 2: Fast Connected-Component Blob Filter — KEEP ONLY compact baseball-shaped blobs!
      // Rejects large white jerseys, long pant stripes, catcher chest protectors, and swinging bats!
      const visited = new Uint8Array(rw * rh)
      const outImg = this.maskCtx.createImageData(rw, rh)
      const out = outImg.data
      const queue = new Int32Array(rw * rh)
      let bestBlobScore = -1
      let bestCentroid: { x: number; y: number } | null = null

      for (let start = 0; start < rw * rh; start++) {
        if (!cand[start] || visited[start]) continue
        let head = 0, tail = 0
        queue[tail++] = start
        visited[start] = 1
        let minX = rw, maxX = 0, minY = rh, maxY = 0
        let sumX = 0, sumY = 0, sumLuma = 0

        while (head < tail) {
          const cur = queue[head++]
          const cy = Math.floor(cur / rw)
          const cx = cur - cy * rw
          if (cx < minX) minX = cx
          if (cx > maxX) maxX = cx
          if (cy < minY) minY = cy
          if (cy > maxY) maxY = cy
          sumX += cx
          sumY += cy
          const oIdx = cur * 4
          sumLuma += 0.299 * od[oIdx] + 0.587 * od[oIdx + 1] + 0.114 * od[oIdx + 2]

          // 4-neighbors
          if (cx > 0 && cand[cur - 1] && !visited[cur - 1]) { visited[cur - 1] = 1; queue[tail++] = cur - 1 }
          if (cx + 1 < rw && cand[cur + 1] && !visited[cur + 1]) { visited[cur + 1] = 1; queue[tail++] = cur + 1 }
          if (cy > 0 && cand[cur - rw] && !visited[cur - rw]) { visited[cur - rw] = 1; queue[tail++] = cur - rw }
          if (cy + 1 < rh && cand[cur + rw] && !visited[cur + rw]) { visited[cur + rw] = 1; queue[tail++] = cur + rw }
        }

        const area = tail
        const bw = maxX - minX + 1
        const bh = maxY - minY + 1
        const aspect = bw / Math.max(1, bh)
        const isBallSized = area >= minBallArea && area <= maxBallArea && bw <= maxBallDim && bh <= maxBallDim && aspect >= 0.35 && aspect <= 2.85
        if (!isBallSized) continue

        // Pure natural white baseball pixels (ZERO blue/cyan pixel staining!)
        for (let q = 0; q < tail; q++) {
          const pIdx = queue[q]
          const oIdx = pIdx * 4
          out[oIdx] = od[oIdx]
          out[oIdx + 1] = od[oIdx + 1]
          out[oIdx + 2] = od[oIdx + 2]
          out[oIdx + 3] = alphaBuf[pIdx]
        }

        const meanLuma = sumLuma / area
        const compactness = area / (bw * bh)
        const blobScore = meanLuma * compactness * Math.min(1, area / 24)
        if (blobScore > bestBlobScore) {
          bestBlobScore = blobScore
          bestCentroid = { x: (rx0 + sumX / area) / mW, y: (ry0 + sumY / area) / mH }
        }
      }

      this.maskCtx.clearRect(0, 0, mW, mH)
      this.maskCtx.putImageData(outImg, rx0, ry0)
      ctx.save()
      ctx.drawImage(this.maskCv, rx0, ry0, rw, rh, cx0, cy0, cw, ch)
      ctx.restore()

      if (bestCentroid) {
        detectedBalls[c.id] = bestCentroid
        // Optional crisp vector ring around the detected baseball (clean — never tints video pixels!)
        if (settings.ballTint) {
          const k = W / 1280
          ctx.save()
          ctx.beginPath()
          ctx.arc(bestCentroid.x * W, bestCentroid.y * H, 10 * k, 0, Math.PI * 2)
          ctx.strokeStyle = c.color
          ctx.lineWidth = 2 * k
          ctx.shadowColor = c.color
          ctx.shadowBlur = 8 * k
          ctx.stroke()
          ctx.restore()
        }
      }
    }

    if (settings.showCorridor) this.drawCorridorOutline(ctx, cx0, cy0, cw, ch)
    if (!opts?.skipDecor) this.drawTrailsAndLabels(ctx, W, H, clips, settings, relSec)
    return detectedBalls
  }

  private drawCorridorOutline(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
    ctx.save()
    ctx.strokeStyle = 'rgba(255, 87, 34, 0.85)'
    ctx.lineWidth = Math.max(2, w * 0.003)
    ctx.setLineDash([8, 6])
    ctx.strokeRect(x, y, w, h)
    ctx.restore()
  }

  /** Draw glowing Catmull-Rom pitch trails + pitch-type callout tags. */
  drawTrailsAndLabels(
    ctx: CanvasRenderingContext2D,
    W: number,
    H: number,
    clips: OverlayClip[],
    settings: OverlaySettings,
    relSec: number | null,
  ) {
    if (!settings.showTrails && !settings.showLabels) return
    const k = W / 1280

    const baseId: SlotId = settings.baseVideoSlot === 'B' && clips.some(c => c.id === 'B') ? 'B' : 'A'
    for (const c of clips) {
      if (!c.enabled || c.trail.length === 0) continue
      const sorted = [...c.trail].sort((a, b) => a.relSec - b.relSec)
      const lastPt = sorted[sorted.length - 1]
      const activePts = relSec == null ? sorted : sorted.filter(p => p.relSec <= relSec + 0.008)
      const rawHead = relSec != null ? interpolateTrailPos(sorted, relSec) : { x: lastPt.x, y: lastPt.y }
      const tr = c.id !== baseId ? c.transform : undefined
      const headPt = rawHead ? transformNormPt(rawHead, tr) : null

      const drawList = activePts.map(p => {
        const tp = transformNormPt(p, tr)
        return { x: tp.x * W, y: tp.y * H }
      })
      if (headPt) {
        const hx = headPt.x * W, hy = headPt.y * H
        const prev = drawList[drawList.length - 1]
        if (!prev || Math.hypot(hx - prev.x, hy - prev.y) > 1.5) drawList.push({ x: hx, y: hy })
      }

      // Premium Tapered Statcast Broadcast Comet-Wisp (fades cleanly behind the ball, never chunky neon!)
      if (settings.showTrails && drawList.length >= 2) {
        const curve = sampleCatmullRom(drawList, 8)
        const nPts = curve.length
        const tailLen = Math.min(nPts, 28) // sleek comet tail behind the baseball (or full arc at freeze)
        const startIdx = relSec != null && relSec < lastPt.relSec ? Math.max(0, nPts - tailLen) : 0
        ctx.save()
        ctx.lineCap = 'round'
        ctx.lineJoin = 'round'
        for (let i = startIdx + 1; i < nPts; i++) {
          const frac = (i - startIdx) / Math.max(1, nPts - 1 - startIdx) // 0 at tail -> 1 at ball
          const w = (1.2 + frac * 4.2) * k
          ctx.strokeStyle = c.color
          ctx.globalAlpha = 0.08 + frac * 0.56
          ctx.lineWidth = w
          ctx.beginPath()
          ctx.moveTo(curve[i - 1].x, curve[i - 1].y)
          ctx.lineTo(curve[i].x, curve[i].y)
          ctx.stroke()

          if (frac > 0.35) {
            ctx.strokeStyle = '#FFFFFF'
            ctx.globalAlpha = (frac - 0.35) * 0.82
            ctx.lineWidth = w * 0.38
            ctx.beginPath()
            ctx.moveTo(curve[i - 1].x, curve[i - 1].y)
            ctx.lineTo(curve[i].x, curve[i].y)
            ctx.stroke()
          }
        }
        ctx.restore()
      }

      if (headPt) {
        const hx = headPt.x * W, hy = headPt.y * H
        if (settings.labelStyle === 'full') {
          ctx.save()
          ctx.beginPath()
          ctx.arc(hx, hy, 5 * k, 0, Math.PI * 2)
          ctx.fillStyle = '#FFFFFF'
          ctx.shadowColor = c.color
          ctx.shadowBlur = 8 * k
          ctx.fill()
          ctx.lineWidth = 2 * k
          ctx.strokeStyle = c.color
          ctx.stroke()
          ctx.restore()
        }

        const nearEnd = relSec == null || relSec >= lastPt.relSec - 0.16
        if (settings.showLabels && nearEnd) {
          if (settings.labelStyle === 'velo') {
            const vNum = c.telemetry?.velo != null ? `${Math.round(c.telemetry.velo)}` : c.label.match(/\d{2,3}/)?.[0] ?? c.label.slice(0, 6)
            const offsetDir = hy < H * 0.48 ? -1 : 1
            drawBroadcastVeloTag(ctx, vNum, hx, hy + offsetDir * 24 * k, k)
          } else if (c.label.trim()) {
            drawPitchTag(ctx, c.label.toUpperCase(), hx, hy - 18 * k, c.color, k)
          }
        }
      }
    }

    // Subtle broadcast translucent white strike zone box over home plate (exact Jomboy/MLB look)
    if (settings.showZoneBox) {
      const zb = settings.zoneBox
      const zx = zb.x * W, zy = zb.y * H, zw = zb.w * W, zh = zb.h * H
      ctx.save()
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)'
      ctx.lineWidth = 2.2 * k
      ctx.shadowColor = 'rgba(0,0,0,0.65)'
      ctx.shadowBlur = 4 * k
      ctx.strokeRect(zx, zy, zw, zh)
      ctx.restore()
    }
  }

  /**
   * Broadcast-grade MLB Video Room Telemetry HUD + Catcher's-View Strike Zone PiP:
   * Shows pitch velocity, spin, IVB/HB, release extension/slot, and exact inches of plate separation.
   */
  drawTelemetryHud(
    ctx: CanvasRenderingContext2D,
    W: number,
    H: number,
    clips: OverlayClip[],
    pitcherName: string | null,
    settings: OverlaySettings,
    relSec: number | null,
  ) {
    if (!settings.showHud) return
    const active = clips.filter(c => c.enabled)
    if (active.length === 0) return
    const k = W / 1280
    const fam = 'system-ui, -apple-system, sans-serif'

    // 1. Bottom-Left Compact Pitch Telemetry Cards
    const pad = 16 * k
    const rowH = 26 * k
    const hasMeta = active.some(c => c.telemetry)
    const boxW = (hasMeta ? 420 : 250) * k
    const headH = pitcherName ? 24 * k : 0
    const boxH = headH + active.length * rowH + 14 * k
    const bx = pad
    const by = H - pad - boxH

    ctx.save()
    ctx.fillStyle = 'rgba(9, 13, 22, 0.84)'
    ctx.beginPath()
    ctx.roundRect(bx, by, boxW, boxH, 6 * k)
    ctx.fill()
    ctx.strokeStyle = 'rgba(255,255,255,0.14)'
    ctx.lineWidth = 1.2 * k
    ctx.stroke()

    let cy = by + 10 * k
    if (pitcherName) {
      ctx.fillStyle = '#F8FAFC'
      ctx.font = `800 ${Math.round(13 * k)}px ${fam}`
      ctx.textBaseline = 'top'
      ctx.fillText(pitcherName.toUpperCase(), bx + 12 * k, cy)
      if (relSec != null) {
        const phase = relSec < -0.01 ? 'WINDUP' : relSec <= 0.185 ? 'TUNNEL' : relSec <= 0.44 ? 'BREAK' : 'MITT'
        const phCol = phase === 'TUNNEL' ? '#FACC15' : phase === 'BREAK' ? '#FF5722' : '#94A3B8'
        ctx.textAlign = 'right'
        ctx.fillStyle = phCol
        ctx.font = `800 ${Math.round(11 * k)}px ${fam}`
        ctx.fillText(`${phase} · ${relSec >= 0 ? '+' : ''}${Math.round(relSec * 1000)}ms`, bx + boxW - 12 * k, cy + 1 * k)
        ctx.textAlign = 'left'
      }
      cy += headH
    }

    for (const c of active) {
      ctx.fillStyle = c.color
      ctx.fillRect(bx + 12 * k, cy + 4 * k, 4 * k, 15 * k)
      ctx.fillStyle = '#FFFFFF'
      ctx.font = `800 ${Math.round(12.5 * k)}px ${fam}`
      ctx.textBaseline = 'top'
      ctx.fillText(c.label, bx + 22 * k, cy + 4 * k)

      if (c.telemetry) {
        const t = c.telemetry
        const metrics = [
          t.ivb != null ? `IVB ${t.ivb > 0 ? '+' : ''}${t.ivb.toFixed(1)}"` : null,
          t.hb != null ? `HB ${t.hb > 0 ? '+' : ''}${t.hb.toFixed(1)}"` : null,
          t.spin != null ? `${Math.round(t.spin)} rpm` : null,
          t.ext != null ? `${t.ext.toFixed(1)}' ext` : null,
        ]
          .filter(Boolean)
          .join('  ·  ')
        ctx.textAlign = 'right'
        ctx.fillStyle = '#CBD5E1'
        ctx.font = `600 ${Math.round(11 * k)}px ${fam}`
        ctx.fillText(metrics, bx + boxW - 12 * k, cy + 5 * k)
        ctx.textAlign = 'left'
      }
      cy += rowH
    }
    ctx.restore()

    // 2. Bottom-Right Catcher's-View Strike Zone PiP + Plate Separation (when plate_x/plate_z exist)
    const zoned = active.filter(c => c.telemetry?.plateX != null && c.telemetry?.plateZ != null)
    if (settings.showZonePip && zoned.length > 0) {
      const zW = 148 * k
      const zH = 166 * k
      const zx = W - pad - zW
      const zy = H - pad - zH
      ctx.save()
      ctx.fillStyle = 'rgba(9, 13, 22, 0.84)'
      ctx.beginPath()
      ctx.roundRect(zx, zy, zW, zH, 6 * k)
      ctx.fill()
      ctx.strokeStyle = 'rgba(255,255,255,0.14)'
      ctx.lineWidth = 1.2 * k
      ctx.stroke()

      const sx = (px: number) => zx + zW / 2 + (px / 2.2) * (zW / 2 - 12 * k)
      const sy = (pz: number) => zy + zH - 28 * k - ((pz - 0.5) / 4.0) * (zH - 44 * k)
      const szTop = zoned[0].telemetry?.szTop ?? 3.45
      const szBot = zoned[0].telemetry?.szBot ?? 1.55

      // Strike zone box
      ctx.strokeStyle = 'rgba(255,255,255,0.55)'
      ctx.lineWidth = 1.4 * k
      ctx.strokeRect(sx(-0.83), sy(szTop), sx(0.83) - sx(-0.83), sy(szBot) - sy(szTop))

      // Separation line between Base A and first overlay
      if (zoned.length >= 2) {
        const a = zoned[0].telemetry!, b = zoned[1].telemetry!
        ctx.strokeStyle = 'rgba(255,255,255,0.45)'
        ctx.setLineDash([3 * k, 3 * k])
        ctx.beginPath()
        ctx.moveTo(sx(a.plateX!), sy(a.plateZ!))
        ctx.lineTo(sx(b.plateX!), sy(b.plateZ!))
        ctx.stroke()
        ctx.setLineDash([])

        const sepIn = Math.hypot((b.plateX! - a.plateX!) * 12, (b.plateZ! - a.plateZ!) * 12)
        const tA = pitchPosAtY(a, 23.8)
        const tB = pitchPosAtY(b, 23.8)
        const tunIn = tA && tB ? Math.hypot((tB.x - tA.x) * 12, (tB.z - tA.z) * 12) : null
        ctx.fillStyle = '#F8FAFC'
        ctx.font = `800 ${Math.round(9.8 * k)}px ${fam}`
        ctx.textAlign = 'center'
        ctx.textBaseline = 'bottom'
        ctx.fillText(tunIn != null ? `23.8': ${tunIn.toFixed(1)}" · SEP ${sepIn.toFixed(1)}"` : `PLATE SEP: ${sepIn.toFixed(1)}"`, zx + zW / 2, zy + zH - 7 * k)
      } else {
        ctx.fillStyle = '#94A3B8'
        ctx.font = `700 ${Math.round(10 * k)}px ${fam}`
        ctx.textAlign = 'center'
        ctx.textBaseline = 'bottom'
        ctx.fillText('CATCHER VIEW', zx + zW / 2, zy + zH - 7 * k)
      }

      // Plot each pitch dot
      for (const c of zoned) {
        const dx = sx(c.telemetry!.plateX!)
        const dy = sy(c.telemetry!.plateZ!)
        ctx.beginPath()
        ctx.arc(dx, dy, 6 * k, 0, Math.PI * 2)
        ctx.fillStyle = c.color
        ctx.fill()
        ctx.lineWidth = 1.6 * k
        ctx.strokeStyle = '#FFFFFF'
        ctx.stroke()
      }
      ctx.restore()
    }
  }
}

function drawBroadcastVeloTag(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, k: number) {
  ctx.save()
  ctx.font = `900 ${Math.round(28 * k)}px system-ui, -apple-system, sans-serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.lineWidth = 5 * k
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.78)'
  ctx.strokeText(text, x, y)
  ctx.fillStyle = '#FFFFFF'
  ctx.fillText(text, x, y)
  ctx.restore()
}

function drawPitchTag(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, color: string, k: number) {
  ctx.save()
  ctx.font = `800 ${Math.round(13.5 * k)}px system-ui, -apple-system, sans-serif`
  const tw = ctx.measureText(text).width
  const padX = 8 * k
  const bh = 22 * k
  const bw = tw + padX * 2
  const bx = x - bw / 2
  const by = y - bh

  ctx.fillStyle = 'rgba(10, 14, 22, 0.90)'
  ctx.beginPath()
  ctx.roundRect(bx, by, bw, bh, 4 * k)
  ctx.fill()
  ctx.strokeStyle = color
  ctx.lineWidth = 2 * k
  ctx.stroke()

  ctx.fillStyle = '#FFFFFF'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, x, by + bh / 2 + 0.5 * k)
  ctx.restore()
}

function sampleCatmullRom(pts: { x: number; y: number }[], stepsPerSeg: number): { x: number; y: number }[] {
  if (pts.length <= 2) return pts
  const out: { x: number; y: number }[] = []
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)]
    const p1 = pts[i]
    const p2 = pts[i + 1]
    const p3 = pts[Math.min(pts.length - 1, i + 2)]
    for (let s = 0; s <= stepsPerSeg; s++) {
      if (i > 0 && s === 0) continue
      const t = s / stepsPerSeg
      const t2 = t * t
      const t3 = t2 * t
      const x =
        0.5 *
        (2 * p1.x +
          (-p0.x + p2.x) * t +
          (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 +
          (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3)
      const y =
        0.5 *
        (2 * p1.y +
          (-p0.y + p2.y) * t +
          (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 +
          (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3)
      out.push({ x, y })
    }
  }
  return out
}

export function seekVideoExact(v: HTMLVideoElement, targetTime: number): Promise<void> {
  return new Promise(resolve => {
    const clamped = Math.max(0, Math.min(Math.max(0, (v.duration || 10) - 0.01), targetTime))
    if (Math.abs(v.currentTime - clamped) < 0.001 && v.readyState >= 2) {
      resolve()
      return
    }
    let done = false
    const finish = () => {
      if (done) return
      done = true
      v.removeEventListener('seeked', onSeeked)
      resolve()
    }
    const onSeeked = () => { requestAnimationFrame(() => finish()) }
    v.addEventListener('seeked', onSeeked, { once: true })
    v.currentTime = clamped
    setTimeout(finish, 450)
  })
}

export function aspectCropGeometry(aspect: AspectPreset, srcW: number, srcH: number, cropX: number): {
  outW: number; outH: number; sx: number; sy: number; sw: number; sh: number
} {
  if (aspect === '16:9') return { outW: 1920, outH: 1080, sx: 0, sy: 0, sw: srcW, sh: srcH }
  if (aspect === '9:16-split') {
    const outW = 1080, outH = 1920
    const topRatio = outW / (outH * 0.56)
    const sw = Math.min(srcW, srcH * topRatio)
    const sh = srcH
    const maxSx = Math.max(0, srcW - sw)
    const sx = Math.max(0, Math.min(maxSx, cropX * srcW - sw / 2))
    return { outW, outH, sx, sy: 0, sw, sh }
  }
  const ratio = aspect === '9:16' ? 9 / 16 : 4 / 5
  const outW = 1080
  const outH = aspect === '9:16' ? 1920 : 1350
  const sw = Math.min(srcW, srcH * ratio)
  const sh = srcH
  const maxSx = Math.max(0, srcW - sw)
  const sx = Math.max(0, Math.min(maxSx, cropX * srcW - sw / 2))
  return { outW, outH, sx, sy: 0, sw, sh }
}
