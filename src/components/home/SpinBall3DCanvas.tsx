'use client'

// src/components/home/SpinBall3DCanvas.tsx
//
// Shared single-context Three.js WebGL renderer for all 3D spinning baseball icons on a page.
// Uses ONE offscreen WebGLRenderer (160x160, alpha: true) with:
// - Exact 1:1 MLB Rawlings spherical figure-8 seam curve (k = 0.29, x^2 + y^2 + z^2 === 1).
// - High-contrast Savant-grade 3D studio lighting (bright upper-left specular highlight + rich
//   lower-right shadow wrap so the sphere pops in 3D even at 24px-36px).
// - Vivid crimson-red double-row V-stitches baked + raised in 3D so seams stay razor-sharp at small sizes.
// - Smooth 60fps quaternion rotation around each pitch's exact Statcast spin_axis & gyro tilt.

import { useEffect, useRef } from 'react'
import * as THREE from 'three'

type Entry = {
  canvas: HTMLCanvasElement
  omega: THREE.Vector3
  rpm: number
  paused: boolean
  visible: boolean
  quat: THREE.Quaternion
  dirty: boolean
}

type SharedEngine = {
  renderer: THREE.WebGLRenderer
  scene: THREE.Scene
  camera: THREE.PerspectiveCamera
  ballPivot: THREE.Group
  entries: Set<Entry>
  raf: number
  lastT: number
}

const SEAM_K = 0.29
const SEAM_Z = 2 * Math.sqrt(SEAM_K * (1 - SEAM_K))
const RENDER_PX = 160

function seamPoint(t: number, radius = 1): THREE.Vector3 {
  const x = (1 - SEAM_K) * Math.cos(t) + SEAM_K * Math.cos(3 * t)
  const y = (1 - SEAM_K) * Math.sin(t) - SEAM_K * Math.sin(3 * t)
  const z = SEAM_Z * Math.sin(2 * t)
  return new THREE.Vector3(x, y, z).multiplyScalar(radius)
}

function buildMiniTextures(seamCurve: THREE.CatmullRomCurve3): { colorMap: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const W = 512
  const H = 256
  const colC = document.createElement('canvas')
  colC.width = W
  colC.height = H
  const colCtx = colC.getContext('2d')!

  const bmpC = document.createElement('canvas')
  bmpC.width = W
  bmpC.height = H
  const bmpCtx = bmpC.getContext('2d')!

  const lookupN = 240
  const seamArr = new Float32Array(lookupN * 3)
  for (let i = 0; i < lookupN; i++) {
    const p = seamCurve.getPointAt(i / lookupN)
    seamArr[i * 3] = p.x
    seamArr[i * 3 + 1] = p.y
    seamArr[i * 3 + 2] = p.z
  }

  const colImg = colCtx.createImageData(W, H)
  const bmpImg = bmpCtx.createImageData(W, H)
  const cd = colImg.data
  const bd = bmpImg.data

  for (let py = 0; py < H; py++) {
    const phi = ((py + 0.5) / H) * Math.PI
    const sinPhi = Math.sin(phi)
    const cosPhi = Math.cos(phi)
    for (let px = 0; px < W; px++) {
      const theta = ((px + 0.5) / W) * Math.PI * 2
      const sx = -Math.cos(theta) * sinPhi
      const sy = cosPhi
      const sz = Math.sin(theta) * sinPhi

      let minD2 = 99
      let bestI = 0
      for (let i = 0; i < lookupN; i++) {
        const dx = sx - seamArr[i * 3]
        const dy = sy - seamArr[i * 3 + 1]
        const dz = sz - seamArr[i * 3 + 2]
        const d2 = dx * dx + dy * dy + dz * dz
        if (d2 < minD2) {
          minD2 = d2
          bestI = i
        }
      }
      const d = Math.sqrt(minD2)

      // Clean bright pearl-white baseball leather so 3D lighting creates crisp highlight-to-shadow depth
      let r = 252
      let g = 250
      let b = 245
      let hVal = 140

      // Vivid crimson stitched band + recessed cleft so the figure-8 seam is unmistakable even at 24px
      if (d < 0.015) {
        r = 165
        g = 32
        b = 26
        hVal = 60
      } else if (d < 0.048) {
        // Periodic stitch pattern along the seam (108 ticks around lookupN=240)
        const stitchWave = Math.sin((bestI / lookupN) * 108 * Math.PI * 2)
        if (stitchWave > -0.15) {
          r = 212
          g = 34
          b = 28
          hVal = 230
        } else {
          r = 236
          g = 230
          b = 220
          hVal = 185
        }
      } else if (d < 0.068) {
        const t = (d - 0.048) / 0.020
        const lip = Math.sin(t * Math.PI)
        hVal = 140 + lip * 55
      }

      const idx = (py * W + px) * 4
      cd[idx] = r
      cd[idx + 1] = g
      cd[idx + 2] = b
      cd[idx + 3] = 255

      bd[idx] = bd[idx + 1] = bd[idx + 2] = hVal
      bd[idx + 3] = 255
    }
  }

  colCtx.putImageData(colImg, 0, 0)
  bmpCtx.putImageData(bmpImg, 0, 0)

  const colorMap = new THREE.CanvasTexture(colC)
  colorMap.colorSpace = THREE.SRGBColorSpace
  const bumpMap = new THREE.CanvasTexture(bmpC)
  return { colorMap, bumpMap }
}

let engine: SharedEngine | null = null
let engineFailed = false

function getEngine(): SharedEngine | null {
  if (engineFailed) return null
  if (engine) return engine
  try {
    const offscreen = document.createElement('canvas')
    offscreen.width = RENDER_PX
    offscreen.height = RENDER_PX
    const renderer = new THREE.WebGLRenderer({ canvas: offscreen, antialias: true, alpha: true })
    renderer.setSize(RENDER_PX, RENDER_PX, false)
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.05

    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 20)
    camera.position.set(0, 0, 3.85)

    // High-contrast Savant-style 3D studio lighting: bright upper-left key + rich lower-right shadow wrap
    scene.add(new THREE.AmbientLight(0xffffff, 0.24))
    const key = new THREE.DirectionalLight(0xffffff, 2.35)
    key.position.set(-2.6, 3.8, 4.2)
    scene.add(key)
    const rim = new THREE.DirectionalLight(0xdbeafe, 0.35)
    rim.position.set(3.5, -3.5, -1.5)
    scene.add(rim)

    const R = 1.0
    const ballPivot = new THREE.Group()
    scene.add(ballPivot)

    const seamPts: THREE.Vector3[] = []
    for (let i = 0; i <= 240; i++) {
      seamPts.push(seamPoint((i / 240) * Math.PI * 2, R))
    }
    const seamCurve = new THREE.CatmullRomCurve3(seamPts, true)
    const { colorMap, bumpMap } = buildMiniTextures(seamCurve)

    const sphereMat = new THREE.MeshPhysicalMaterial({
      map: colorMap,
      bumpMap,
      bumpScale: 0.032,
      roughness: 0.38,
      metalness: 0.02,
      clearcoat: 0.28,
      clearcoatRoughness: 0.35,
    })
    ballPivot.add(new THREE.Mesh(new THREE.SphereGeometry(R, 48, 36), sphereMat))

    // Bold raised 3D red V-stitches so the seam silhouette also pops physically on the rim
    const stitchMat = new THREE.MeshStandardMaterial({ color: 0xc81e1e, roughness: 0.42 })
    const stitchCount = 108
    for (let i = 0; i < stitchCount; i++) {
      const u = i / stitchCount
      const p = seamCurve.getPointAt(u)
      const tangent = seamCurve.getTangentAt(u).normalize()
      const normal = p.clone().normalize()
      const bitangent = new THREE.Vector3().crossVectors(normal, tangent).normalize()
      for (const side of [-1, 1]) {
        const outer = p.clone().addScaledVector(bitangent, side * 0.048).addScaledVector(tangent, -0.026).normalize().multiplyScalar(R * 0.998)
        const mid = p.clone().addScaledVector(bitangent, side * 0.024).addScaledVector(tangent, 0.002).normalize().multiplyScalar(R * 1.028)
        const inner = p.clone().addScaledVector(bitangent, side * 0.004).addScaledVector(tangent, 0.026).normalize().multiplyScalar(R * 0.997)
        const geo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([outer, mid, inner]), 3, 0.017, 4, false)
        ballPivot.add(new THREE.Mesh(geo, stitchMat))
      }
    }

    engine = {
      renderer,
      scene,
      camera,
      ballPivot,
      entries: new Set(),
      raf: 0,
      lastT: performance.now(),
    }
    return engine
  } catch {
    engineFailed = true
    return null
  }
}

function drawEntry(eng: SharedEngine, entry: Entry) {
  const ctx = entry.canvas.getContext('2d')
  if (!ctx) return
  eng.ballPivot.quaternion.copy(entry.quat)
  eng.renderer.render(eng.scene, eng.camera)
  ctx.clearRect(0, 0, entry.canvas.width, entry.canvas.height)
  ctx.drawImage(eng.renderer.domElement, 0, 0, entry.canvas.width, entry.canvas.height)
  entry.dirty = false
}

function startLoop(eng: SharedEngine) {
  if (eng.raf) return
  eng.lastT = performance.now()
  const tick = (now: number) => {
    const dt = Math.min(0.05, (now - eng.lastT) / 1000)
    eng.lastT = now
    let anyActive = false
    for (const entry of eng.entries) {
      if (!entry.visible) continue
      if (!entry.paused) {
        anyActive = true
        // Calm, legible slow-motion (0.032x real RPM ≈ 1.25 rev/s at 2,350 rpm) so all 4 seams are easy to read
        const radPerSec = (entry.rpm / 60) * Math.PI * 2 * 0.032
        const dq = new THREE.Quaternion().setFromAxisAngle(entry.omega, radPerSec * dt)
        entry.quat.premultiply(dq)
        drawEntry(eng, entry)
      } else if (entry.dirty) {
        drawEntry(eng, entry)
      }
    }
    if (anyActive || eng.entries.size > 0) {
      eng.raf = requestAnimationFrame(tick)
    } else {
      eng.raf = 0
    }
  }
  eng.raf = requestAnimationFrame(tick)
}

function computeOmega(spinAxisDeg: number, rpm: number, ivb: number, hb: number, isGyro: boolean): THREE.Vector3 {
  const theta = (spinAxisDeg * Math.PI) / 180
  let gyroRad = 0.28
  if (isGyro) {
    gyroRad = (70 * Math.PI) / 180
  } else if (rpm >= 400) {
    const obs = Math.hypot(ivb, hb)
    const exp = (rpm / 2350) * 18.0
    const eff = Math.max(0.18, Math.min(1, exp > 0 ? obs / exp : 0.9))
    gyroRad = Math.acos(eff)
  }
  const cosPhi = Math.cos(gyroRad)
  return new THREE.Vector3(cosPhi * Math.cos(theta), cosPhi * Math.sin(theta), Math.sin(gyroRad)).normalize()
}

function initialSeamQuat(code: string, omega: THREE.Vector3): THREE.Quaternion {
  // In our exact seamPoint(t) mesh:
  // - local +Z (0, 0, 1) is the exact 4-seam symmetry pole (4 evenly spaced seam crossings around the equator).
  // - local (1, 1, 0) normalized is the 2-seam / horseshoe pole (classic sinker/changeup 2-seam flash).
  // - local (1, 0, 0) puts a tight horseshoe loop on the pole for a gyro slider "red dot".
  const c = code.toUpperCase()
  const isTwoSeam = c === 'SI' || c === 'CH' || c === 'FS' || c === 'FO'
  const isGyro = c === 'SL' || c === 'SV'
  const localAxis = isTwoSeam
    ? new THREE.Vector3(1, 1, 0).normalize()
    : isGyro
      ? new THREE.Vector3(1, 0, 0)
      : new THREE.Vector3(0, 0, 1)
  return new THREE.Quaternion().setFromUnitVectors(localAxis, omega)
}

export default function SpinBall3DCanvas({
  code,
  size,
  rpm,
  spinAxis,
  ivb,
  hb,
  isGyro,
  paused,
  label,
}: {
  code: string
  size: number
  rpm: number
  spinAxis: number
  ivb: number
  hb: number
  isGyro: boolean
  paused: boolean
  label: string
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const entryRef = useRef<Entry | null>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const eng = getEngine()
    if (!eng) return

    const reducedMotion = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const omega = computeOmega(spinAxis, rpm, ivb, hb, isGyro)
    const entry: Entry = {
      canvas,
      omega,
      rpm,
      paused: paused || reducedMotion,
      visible: true,
      quat: initialSeamQuat(code, omega),
      dirty: true,
    }
    entryRef.current = entry
    eng.entries.add(entry)
    drawEntry(eng, entry)
    startLoop(eng)

    const io = new IntersectionObserver(
      es => {
        entry.visible = es[0]?.isIntersecting ?? true
        if (entry.visible && entry.dirty) drawEntry(eng, entry)
      },
      { threshold: 0.01 },
    )
    io.observe(canvas)

    return () => {
      io.disconnect()
      eng.entries.delete(entry)
      entryRef.current = null
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const entry = entryRef.current
    if (!entry) return
    const reducedMotion = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const omega = computeOmega(spinAxis, rpm, ivb, hb, isGyro)
    entry.omega.copy(omega)
    entry.quat.copy(initialSeamQuat(code, omega))
    entry.rpm = rpm
    entry.paused = paused || reducedMotion
    entry.dirty = true
    const eng = getEngine()
    if (eng && entry.visible) drawEntry(eng, entry)
  }, [code, spinAxis, rpm, ivb, hb, isGyro, paused])

  const px = Math.max(64, Math.min(160, Math.round(size * 2.5)))

  return (
    <canvas
      ref={canvasRef}
      width={px}
      height={px}
      role="img"
      aria-label={label}
      style={{
        width: size,
        height: size,
        display: 'inline-block',
        verticalAlign: 'middle',
        flexShrink: 0,
      }}
    />
  )
}
