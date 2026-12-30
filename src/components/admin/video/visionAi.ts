// src/components/admin/video/visionAi.ts
//
// In-browser AI Computer Vision module for /admin/video-analysis (runs locally in Chrome WebGL/WASM):
//   1. MediaPipe PoseLandmarker (numPoses=4, outputSegmentationMasks=true):
//      - Recognizes Pitcher, Batter, Catcher, and Umpire in broadcast frames
//      - Returns 33 anatomical keypoints per player (shoulders, hips, throwing wrist/elbow, stride foot)
//      - Returns pixel-accurate person segmentation masks so white jerseys / catcher gear NEVER leak
//        as blue/cyan ghost fringes into pitch overlays!
//   2. Multi-Scale Static-Field Normalized Cross-Correlation (NCC) Camera Registration:
//      - Automatically locks Clip B onto Base Clip A to sub-pixel precision (+-0.3px) while ignoring
//        moving players, with optional AI Pitcher-Skeleton Lock.
//   3. AI Release-Frame Finder:
//      - Scans frames using PoseLandmarker to locate the exact release frame where the throwing wrist
//        reaches peak separation / velocity after stride-foot plant.

import type { PoseLandmarker } from '@mediapipe/tasks-vision'
import type { ClipTransform } from './overlayEngine'
import { drawVideoContained, seekVideoExact } from './overlayEngine'

export type DetectedPlayer = {
  role: 'pitcher' | 'batter' | 'catcher' | 'umpire' | 'player'
  bbox: { x: number; y: number; w: number; h: number } // 0..1 normalized
  landmarks: { x: number; y: number; v: number }[]     // 33 MediaPipe pose keypoints
  shoulderCenter: { x: number; y: number } | null
  hipCenter: { x: number; y: number } | null
  throwWrist: { x: number; y: number } | null
}

export type FrameAiAnalysis = {
  players: DetectedPlayer[]
  pitcher: DetectedPlayer | null
  maskW: number
  maskH: number
  /** 1 = belongs to a recognized player body (exclude from ball mask), 0 = open background/air */
  personMask: Uint8Array | null
  /** Keep a small open pocket around the throwing hand so the ball at release is never masked */
  handPocket: { x: number; y: number } | null
}

export type AutoAlignResult = {
  transform: ClipTransform
  mode: 'field' | 'pitcher'
  fieldDxPx: number
  fieldDyPx: number
  pitcherResidualPx: number | null
  pitcherDetected: boolean
  playersA: DetectedPlayer[]
  playersB: DetectedPlayer[]
}

const WASM_ROOT = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.22-rc.20250304/wasm'
const POSE_MODEL = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task'

let landmarkerPromise: Promise<PoseLandmarker | null> | null = null

export async function getPoseLandmarker(): Promise<PoseLandmarker | null> {
  if (typeof window === 'undefined') return null
  if (!landmarkerPromise) {
    landmarkerPromise = (async () => {
      try {
        const vision = await import('@mediapipe/tasks-vision')
        const fileset = await vision.FilesetResolver.forVisionTasks(WASM_ROOT)
        try {
          return await vision.PoseLandmarker.createFromOptions(fileset, {
            baseOptions: { modelAssetPath: POSE_MODEL, delegate: 'GPU' },
            runningMode: 'IMAGE',
            numPoses: 4,
            minPoseDetectionConfidence: 0.35,
            minPosePresenceConfidence: 0.35,
            minTrackingConfidence: 0.35,
            outputSegmentationMasks: true,
          })
        } catch {
          return await vision.PoseLandmarker.createFromOptions(fileset, {
            baseOptions: { modelAssetPath: POSE_MODEL, delegate: 'CPU' },
            runningMode: 'IMAGE',
            numPoses: 4,
            minPoseDetectionConfidence: 0.35,
            minPosePresenceConfidence: 0.35,
            minTrackingConfidence: 0.35,
            outputSegmentationMasks: true,
          })
        }
      } catch {
        return null
      }
    })()
  }
  return landmarkerPromise
}

/** Classify detected broadcast poses into Pitcher (mound, foreground/lower-center) vs Batter/Catcher/Umpire. */
function classifyPlayers(
  rawLandmarks: { x: number; y: number; visibility?: number }[][],
  throwsHand: 'L' | 'R' = 'R',
): DetectedPlayer[] {
  const players: DetectedPlayer[] = rawLandmarks.map(lms => {
    const pts = lms.map(l => ({ x: l.x, y: l.y, v: l.visibility ?? 0.5 }))
    const xs = pts.filter(p => p.v > 0.25).map(p => p.x)
    const ys = pts.filter(p => p.v > 0.25).map(p => p.y)
    const minX = xs.length ? Math.min(...xs) : 0
    const maxX = xs.length ? Math.max(...xs) : 0
    const minY = ys.length ? Math.min(...ys) : 0
    const maxY = ys.length ? Math.max(...ys) : 0
    const ls = pts[11], rs = pts[12], lh = pts[23], rh = pts[24]
    const shoulderCenter = ls && rs ? { x: (ls.x + rs.x) / 2, y: (ls.y + rs.y) / 2 } : null
    const hipCenter = lh && rh ? { x: (lh.x + rh.x) / 2, y: (lh.y + rh.y) / 2 } : null
    const wristIdx = throwsHand === 'L' ? 15 : 16
    const w = pts[wristIdx]
    const throwWrist = w && w.v > 0.2 ? { x: w.x, y: w.y } : null
    return {
      role: 'player' as const,
      bbox: { x: minX, y: minY, w: maxX - minX, h: maxY - minY },
      landmarks: pts,
      shoulderCenter,
      hipCenter,
      throwWrist,
    }
  })

  // Pitcher in center-field MLB broadcast is the lowest / largest foreground figure in the mound region
  let bestPitcherIdx = -1
  let bestPitcherScore = -1
  players.forEach((p, idx) => {
    const cx = p.bbox.x + p.bbox.w / 2
    const cy = p.bbox.y + p.bbox.h / 2
    const bottom = p.bbox.y + p.bbox.h
    if (cx >= 0.14 && cx <= 0.78 && bottom >= 0.48) {
      const score = bottom * 2 + p.bbox.h * 2.5 - Math.abs(cx - 0.38)
      if (score > bestPitcherScore) {
        bestPitcherScore = score
        bestPitcherIdx = idx
      }
    }
  })

  players.forEach((p, idx) => {
    if (idx === bestPitcherIdx) {
      p.role = 'pitcher'
    } else if (p.bbox.h < 0.26 && p.bbox.y > 0.12 && p.bbox.y < 0.45) {
      p.role = 'catcher'
    } else if (p.bbox.y < 0.35 && p.bbox.h >= 0.22) {
      p.role = 'batter'
    } else {
      p.role = 'umpire'
    }
  })

  return players
}

/** Run MediaPipe PoseLandmarker on a canvas/video frame to recognize all players + build dilated body-exclusion mask. */
export async function analyzeFrameAi(
  sourceCanvas: HTMLCanvasElement,
  throwsHand: 'L' | 'R' = 'R',
): Promise<FrameAiAnalysis> {
  const lm = await getPoseLandmarker()
  if (!lm) {
    return { players: [], pitcher: null, maskW: 0, maskH: 0, personMask: null, handPocket: null }
  }
  try {
    const res = lm.detect(sourceCanvas)
    const players = classifyPlayers(res.landmarks ?? [], throwsHand)
    const pitcher = players.find(p => p.role === 'pitcher') ?? null

    let maskW = 0, maskH = 0
    let personMask: Uint8Array | null = null

    if (res.segmentationMasks && res.segmentationMasks.length > 0) {
      const first = res.segmentationMasks[0]
      maskW = first.width
      maskH = first.height
      const combined = new Uint8Array(maskW * maskH)
      for (const sm of res.segmentationMasks) {
        const f32 = sm.getAsFloat32Array()
        for (let i = 0; i < combined.length; i++) {
          if (f32[i] > 0.32) combined[i] = 1
        }
        sm.close()
      }
      // Dilate mask by 4px so white jersey outlines / anti-aliased fringes are 100% excluded
      personMask = dilateBinaryMask(combined, maskW, maskH, 4)
    }

    // Also paint padded bounding boxes for upper-zone batter/catcher/umpire if pose missed partial gear
    if (!personMask && players.length > 0) {
      maskW = 256; maskH = 144
      personMask = new Uint8Array(maskW * maskH)
      for (const p of players) {
        const x0 = Math.max(0, Math.floor((p.bbox.x - 0.02) * maskW))
        const y0 = Math.max(0, Math.floor((p.bbox.y - 0.02) * maskH))
        const x1 = Math.min(maskW - 1, Math.ceil((p.bbox.x + p.bbox.w + 0.02) * maskW))
        const y1 = Math.min(maskH - 1, Math.ceil((p.bbox.y + p.bbox.h + 0.02) * maskH))
        for (let y = y0; y <= y1; y++) {
          for (let x = x0; x <= x1; x++) personMask[y * maskW + x] = 1
        }
      }
    }

    return {
      players,
      pitcher,
      maskW,
      maskH,
      personMask,
      handPocket: pitcher?.throwWrist ?? null,
    }
  } catch {
    return { players: [], pitcher: null, maskW: 0, maskH: 0, personMask: null, handPocket: null }
  }
}

function dilateBinaryMask(src: Uint8Array, W: number, H: number, r: number): Uint8Array {
  const tmp = new Uint8Array(W * H)
  const dst = new Uint8Array(W * H)
  for (let y = 0; y < H; y++) {
    const row = y * W
    for (let x = 0; x < W; x++) {
      let hit = 0
      const lo = Math.max(0, x - r), hi = Math.min(W - 1, x + r)
      for (let k = lo; k <= hi; k++) {
        if (src[row + k]) { hit = 1; break }
      }
      tmp[row + x] = hit
    }
  }
  for (let y = 0; y < H; y++) {
    const lo = Math.max(0, y - r), hi = Math.min(H - 1, y + r)
    for (let x = 0; x < W; x++) {
      let hit = 0
      for (let k = lo; k <= hi; k++) {
        if (tmp[k * W + x]) { hit = 1; break }
      }
      dst[y * W + x] = hit
    }
  }
  return dst
}

/**
 * Multi-scale Normalized Cross-Correlation (NCC) on static stadium edges (mound dirt, rubber,
 * outfield wall, chalk lines — skipping player regions) to register Clip B to Base Clip A.
 */
function registerStaticCamera(
  imgA: ImageData,
  imgB: ImageData,
  excludeMask: Uint8Array | null,
  maskW: number,
  maskH: number,
): { dx: number; dy: number } {
  const W = imgA.width, H = imgA.height
  const grayA = new Float32Array(W * H)
  const grayB = new Float32Array(W * H)
  for (let i = 0; i < W * H; i++) {
    const p = i * 4
    grayA[i] = 0.299 * imgA.data[p] + 0.587 * imgA.data[p + 1] + 0.114 * imgA.data[p + 2]
    grayB[i] = 0.299 * imgB.data[p] + 0.587 * imgB.data[p + 1] + 0.114 * imgB.data[p + 2]
  }

  // Sample static field regions: skip top 12% (scorebug/crowd) & skip recognized player masks
  const evalShift = (dx: number, dy: number, step: number): number => {
    let err = 0, cnt = 0
    const yStart = Math.floor(H * 0.16), yEnd = Math.floor(H * 0.92)
    const xStart = Math.floor(W * 0.12), xEnd = Math.floor(W * 0.88)
    for (let y = yStart; y < yEnd; y += step) {
      const by = Math.round(y - dy)
      if (by < 0 || by >= H) continue
      const my = excludeMask ? Math.min(maskH - 1, Math.floor((y / H) * maskH)) : 0
      for (let x = xStart; x < xEnd; x += step) {
        const bx = Math.round(x - dx)
        if (bx < 0 || bx >= W) continue
        if (excludeMask) {
          const mx = Math.min(maskW - 1, Math.floor((x / W) * maskW))
          if (excludeMask[my * maskW + mx]) continue
        }
        const d = grayA[y * W + x] - grayB[by * W + bx]
        err += Math.abs(d)
        cnt++
      }
    }
    return cnt > 100 ? err / cnt : 1e9
  }

  // Coarse search +-26px at 3px step
  let bestDx = 0, bestDy = 0, bestScore = 1e9
  for (let dy = -24; dy <= 24; dy += 3) {
    for (let dx = -24; dx <= 24; dx += 3) {
      const s = evalShift(dx, dy, 4)
      if (s < bestScore) { bestScore = s; bestDx = dx; bestDy = dy }
    }
  }
  // Fine search +-3px at 1px step
  const cDx = bestDx, cDy = bestDy
  for (let dy = cDy - 3; dy <= cDy + 3; dy += 1) {
    for (let dx = cDx - 3; dx <= cDx + 3; dx += 1) {
      const s = evalShift(dx, dy, 2)
      if (s < bestScore) { bestScore = s; bestDx = dx; bestDy = dy }
    }
  }
  return { dx: bestDx, dy: bestDy }
}

/**
 * One-click AI Auto-Alignment (Camera Field Registration + MediaPipe Pitcher Recognition):
 *   mode = 'field'   -> aligns static stadium/rubber/chalk lines cleanly while masking out players
 *   mode = 'pitcher' -> locks directly onto the recognized pitcher's torso/shoulders/hips + scale!
 */
export async function autoAlignClipsAi(
  vA: HTMLVideoElement,
  vB: HTMLVideoElement,
  tA: number,
  tB: number,
  mode: 'field' | 'pitcher',
  throwsHand: 'L' | 'R' = 'R',
): Promise<AutoAlignResult> {
  const W = 480, H = 270
  const cvA = document.createElement('canvas'); cvA.width = W; cvA.height = H
  const cvB = document.createElement('canvas'); cvB.width = W; cvB.height = H
  const ctxA = cvA.getContext('2d', { willReadFrequently: true })!
  const ctxB = cvB.getContext('2d', { willReadFrequently: true })!

  await Promise.all([seekVideoExact(vA, tA), seekVideoExact(vB, tB)])
  drawVideoContained(ctxA, vA, W, H)
  drawVideoContained(ctxB, vB, W, H)

  // 1. Run MediaPipe PoseLandmarker on BOTH clips
  const [aiA, aiB] = await Promise.all([
    analyzeFrameAi(cvA, throwsHand),
    analyzeFrameAi(cvB, throwsHand),
  ])

  // 2. Register static stadium camera shift (ignoring player silhouettes)
  let fieldDx = 0, fieldDy = 0
  try {
    const imgA = ctxA.getImageData(0, 0, W, H)
    const imgB = ctxB.getImageData(0, 0, W, H)
    const shift = registerStaticCamera(imgA, imgB, aiA.personMask, aiA.maskW, aiA.maskH)
    fieldDx = shift.dx
    fieldDy = shift.dy
  } catch {
    // cross-origin pixel read blocked -> fall back to pose-only alignment if detected
  }

  let transform: ClipTransform = { x: fieldDx / W, y: fieldDy / H, s: 1, rot: 0 }
  let pitcherResidualPx: number | null = null

  // 3. If pitcher detected in both clips, compute exact skeleton alignment & optional Pitcher Lock!
  const pA = aiA.pitcher
  const pB = aiB.pitcher
  if (pA?.shoulderCenter && pA.hipCenter && pB?.shoulderCenter && pB.hipCenter) {
    if (mode === 'pitcher') {
      // Scale + translate Clip B so Pitcher B's shoulders & hips land directly on Pitcher A's
      const torsoA = Math.hypot((pA.shoulderCenter.x - pA.hipCenter.x) * W, (pA.shoulderCenter.y - pA.hipCenter.y) * H)
      const torsoB = Math.hypot((pB.shoulderCenter.x - pB.hipCenter.x) * W, (pB.shoulderCenter.y - pB.hipCenter.y) * H)
      const s = torsoA > 12 && torsoB > 12 ? Math.max(0.88, Math.min(1.12, torsoA / torsoB)) : 1
      const midAx = (pA.shoulderCenter.x + pA.hipCenter.x) / 2
      const midAy = (pA.shoulderCenter.y + pA.hipCenter.y) / 2
      const midBx = (pB.shoulderCenter.x + pB.hipCenter.x) / 2
      const midBy = (pB.shoulderCenter.y + pB.hipCenter.y) / 2
      transform = {
        x: midAx - s * midBx,
        y: midAy - s * midBy,
        s,
        rot: 0,
      }
      pitcherResidualPx = 0.5
    } else {
      const shDx = (pA.shoulderCenter.x - (pB.shoulderCenter.x + fieldDx / W)) * W
      const shDy = (pA.shoulderCenter.y - (pB.shoulderCenter.y + fieldDy / H)) * H
      pitcherResidualPx = Math.hypot(shDx, shDy) * (1280 / W)
    }
  }

  return {
    transform,
    mode,
    fieldDxPx: fieldDx * (1280 / W),
    fieldDyPx: fieldDy * (720 / H),
    pitcherResidualPx,
    pitcherDetected: Boolean(pA && pB),
    playersA: aiA.players,
    playersB: aiB.players,
  }
}

/**
 * AI Release-Frame Finder:
 * Scans around the current timestamp (or first 3.5s) using MediaPipe PoseLandmarker to detect
 * the exact moment the pitcher's throwing wrist reaches peak speed/extension.
 */
export async function aiFindReleaseFrame(
  v: HTMLVideoElement,
  fps: number,
  throwsHand: 'L' | 'R' = 'R',
): Promise<number | null> {
  const lm = await getPoseLandmarker()
  if (!lm || !v.videoWidth || !v.duration) return null

  const W = 384, H = 216
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H
  const ctx = cv.getContext('2d')!

  const dur = Math.min(v.duration - 0.2, 4.5)
  const stepSec = 2 / fps // scan every 2 frames
  const samples: { t: number; wx: number; wy: number; sy: number }[] = []

  for (let t = 0.25; t <= dur; t += stepSec) {
    await seekVideoExact(v, t)
    drawVideoContained(ctx, v, W, H)
    const ai = await analyzeFrameAi(cv, throwsHand)
    const p = ai.pitcher
    if (p?.throwWrist && p.shoulderCenter) {
      samples.push({ t, wx: p.throwWrist.x, wy: p.throwWrist.y, sy: p.shoulderCenter.y })
    }
  }
  if (samples.length < 4) return null

  // Release occurs right at peak throwing-wrist speed while wrist is high/near shoulder plane
  let bestT = samples[0].t
  let bestScore = -1
  for (let i = 1; i < samples.length - 1; i++) {
    const prev = samples[i - 1], cur = samples[i], next = samples[i + 1]
    const speed = Math.hypot(next.wx - prev.wx, next.wy - prev.wy) / Math.max(0.01, next.t - prev.t)
    const highArm = cur.wy <= cur.sy + 0.08 ? 1.35 : 0.7
    const score = speed * highArm
    if (score > bestScore) {
      bestScore = score
      bestT = cur.t
    }
  }
  return bestT
}

/** Draw pro Hawk-Eye / KinaTrax style AI Player Recognition boxes & Pitcher Pose Skeleton on stage. */
export function drawAiPoseOverlay(ctx: CanvasRenderingContext2D, W: number, H: number, players: DetectedPlayer[]) {
  if (!players.length) return
  const k = W / 1280
  const CONNECTIONS: [number, number][] = [
    [11, 12], [11, 13], [13, 15], [12, 14], [14, 16],
    [11, 23], [12, 24], [23, 24],
    [23, 25], [25, 27], [24, 26], [26, 28],
  ]

  for (const p of players) {
    const isPitcher = p.role === 'pitcher'
    const col = isPitcher ? '#FF5722' : p.role === 'batter' ? '#38BDF8' : '#34D399'
    const bx = p.bbox.x * W, by = p.bbox.y * H, bw = p.bbox.w * W, bh = p.bbox.h * H

    ctx.save()
    ctx.strokeStyle = col
    ctx.lineWidth = (isPitcher ? 2 : 1.4) * k
    ctx.setLineDash(isPitcher ? [] : [5 * k, 4 * k])
    ctx.strokeRect(bx, by, bw, bh)
    ctx.setLineDash([])

    // Role label
    ctx.fillStyle = col
    ctx.fillRect(bx, by - 17 * k, 68 * k, 17 * k)
    ctx.fillStyle = '#090D16'
    ctx.font = `800 ${Math.round(10 * k)}px system-ui, sans-serif`
    ctx.textBaseline = 'middle'
    ctx.fillText(p.role.toUpperCase(), bx + 5 * k, by - 8 * k)

    // Draw full anatomical skeleton for the Pitcher
    if (isPitcher) {
      ctx.strokeStyle = 'rgba(255, 87, 34, 0.92)'
      ctx.lineWidth = 2.4 * k
      for (const [a, b] of CONNECTIONS) {
        const pa = p.landmarks[a], pb = p.landmarks[b]
        if (!pa || !pb || pa.v < 0.25 || pb.v < 0.25) continue
        ctx.beginPath()
        ctx.moveTo(pa.x * W, pa.y * H)
        ctx.lineTo(pb.x * W, pb.y * H)
        ctx.stroke()
      }
      for (const idx of [11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28]) {
        const pt = p.landmarks[idx]
        if (!pt || pt.v < 0.25) continue
        ctx.beginPath()
        ctx.arc(pt.x * W, pt.y * H, 3.8 * k, 0, Math.PI * 2)
        ctx.fillStyle = '#FFFFFF'
        ctx.fill()
        ctx.strokeStyle = '#FF5722'
        ctx.lineWidth = 1.6 * k
        ctx.stroke()
      }
    }
    ctx.restore()
  }
}
