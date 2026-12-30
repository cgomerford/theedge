'use client'

// src/components/pitching-lab/dashboard/PitchSpin3D.tsx
//
// Exact 1:1 official MLB Rawlings baseball rendered in Three.js WebGL, driven by a pitcher's real
// Statcast spin_axis, release_spin_rate, pfx_x, and pfx_z from GCP Cloud SQL.
// - Seam curve: exact spherical figure-8 (x^2 + y^2 + z^2 === 1 identically, k = 0.29).
// - Cowhide texture + recessed center cleft + rolled leather edges baked procedurally on mount.
// - 108 curved 3D red V-stitches with outer needle holes.
// - Pauses automatically when scrolled off-screen (IntersectionObserver) or under prefers-reduced-motion.

import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { C } from '@/components/team/ui'

export type PitchSpin3DData = {
  code: string
  name: string
  rpm: number
  spinAxis: number         // Statcast degrees (180 = 12:00 backspin, 90 = 9:00 sweep, 0 = 6:00 topspin)
  axisSource: 'statcast' | 'movement'
  ivb: number | null       // Induced vertical break (in)
  hb: number | null        // Horizontal break, catcher's view or arm-side (in)
  velo: number | null      // mph
  n: number                // Sample size
}

type CamKey = 'catcher' | 'pitcher' | 'side' | 'iso'

const CAMS: Record<CamKey, { label: string; pos: [number, number, number]; sub: string }> = {
  catcher: { label: 'Catcher', pos: [0.32, 0.18, 4.25], sub: "Catcher's view · ball traveling toward you" },
  pitcher: { label: 'Pitcher', pos: [-0.32, 0.22, -4.25], sub: "Pitcher's view · ball traveling away" },
  side:    { label: '3B Side', pos: [-4.35, 0.14, 0.0], sub: 'Side view · ball traveling left to right' },
  iso:     { label: '3/4 Orbit', pos: [2.6, 1.65, 3.0], sub: '3/4 view · drag to inspect seams and axis' },
}

const SPEEDS = [
  { v: 0.02, label: '0.02×' },
  { v: 0.035, label: '0.035×' },
  { v: 0.08, label: '0.08×' },
] as const

const SEAM_K = 0.29
const SEAM_Z = 2 * Math.sqrt(SEAM_K * (1 - SEAM_K))

function seamPoint(t: number, radius = 1): THREE.Vector3 {
  const x = (1 - SEAM_K) * Math.cos(t) + SEAM_K * Math.cos(3 * t)
  const y = (1 - SEAM_K) * Math.sin(t) - SEAM_K * Math.sin(3 * t)
  const z = SEAM_Z * Math.sin(2 * t)
  return new THREE.Vector3(x, y, z).multiplyScalar(radius)
}

function axisToClock(deg: number): string {
  const norm = (((deg - 180) % 360) + 360) % 360
  const totalMins = Math.round((norm / 360) * 720) % 720
  const hr = Math.floor(totalMins / 60) || 12
  const min = totalMins % 60
  return `${hr}:${String(min).padStart(2, '0')}`
}

function inferSpinEfficiency(rpm: number, ivb: number | null, hb: number | null): { eff: number; gyroDeg: number } {
  if (ivb == null || hb == null || rpm < 400) return { eff: 0.9, gyroDeg: 26 }
  const observed = Math.hypot(ivb, hb)
  const expected = (rpm / 2350) * 18.0
  const eff = Math.max(0.15, Math.min(1, expected > 0 ? observed / expected : 0.9))
  const gyroDeg = Math.round((Math.acos(eff) * 180) / Math.PI)
  return { eff, gyroDeg }
}

function buildBaseballTextures(seamCurve: THREE.CatmullRomCurve3): { colorMap: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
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

  let s = 1337
  const rnd = () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }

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
      for (let i = 0; i < lookupN; i++) {
        const dx = sx - seamArr[i * 3]
        const dy = sy - seamArr[i * 3 + 1]
        const dz = sz - seamArr[i * 3 + 2]
        const d2 = dx * dx + dy * dy + dz * dz
        if (d2 < minD2) minD2 = d2
      }
      const d = Math.sqrt(minD2)

      const grain = (rnd() - 0.5) * 8
      let r = 243 + grain
      let g = 239 + grain
      let b = 229 + grain
      let hVal = 148 + grain * 1.4

      if (d < 0.014) {
        const t = d / 0.014
        const shade = 0.66 + 0.34 * t
        r *= shade
        g *= shade * 0.98
        b *= shade * 0.94
        hVal = 40 + t * 70
      } else if (d < 0.052) {
        const t = (d - 0.014) / 0.038
        const ridge = Math.sin(t * Math.PI)
        hVal = 148 + ridge * 78
        r += ridge * 4
        g += ridge * 3
        b += ridge * 1
      }

      const idx = (py * W + px) * 4
      cd[idx] = Math.max(0, Math.min(255, r))
      cd[idx + 1] = Math.max(0, Math.min(255, g))
      cd[idx + 2] = Math.max(0, Math.min(255, b))
      cd[idx + 3] = 255

      const hv = Math.max(0, Math.min(255, hVal))
      bd[idx] = bd[idx + 1] = bd[idx + 2] = hv
      bd[idx + 3] = 255
    }
  }

  colCtx.putImageData(colImg, 0, 0)
  bmpCtx.putImageData(bmpImg, 0, 0)

  colCtx.save()
  colCtx.translate(W * 0.25, H * 0.5)
  colCtx.fillStyle = 'rgba(42, 36, 32, 0.52)'
  colCtx.textAlign = 'center'
  colCtx.font = '800 11px sans-serif'
  colCtx.fillText('x9Lab', 0, -2)
  colCtx.font = '700 6px sans-serif'
  colCtx.fillText('OFFICIAL SPEC', 0, 6)
  colCtx.restore()

  const colorMap = new THREE.CanvasTexture(colC)
  colorMap.colorSpace = THREE.SRGBColorSpace
  colorMap.anisotropy = 4
  const bumpMap = new THREE.CanvasTexture(bmpC)
  bumpMap.anisotropy = 4
  return { colorMap, bumpMap }
}

export default function PitchSpin3D({ data }: { data: PitchSpin3DData }) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)

  const [cam, setCam] = useState<CamKey>('catcher')
  const [speed, setSpeed] = useState<number>(0.035)
  const [paused, setPaused] = useState<boolean>(false)
  const [showAxis, setShowAxis] = useState<boolean>(true)
  const [showMagnus, setShowMagnus] = useState<boolean>(true)
  const [showPlane, setShowPlane] = useState<boolean>(true)

  const { eff, gyroDeg } = useMemo(
    () => inferSpinEfficiency(data.rpm, data.ivb, data.hb),
    [data.rpm, data.ivb, data.hb],
  )

  const sceneRefs = useRef<{
    camera: THREE.PerspectiveCamera
    controls: OrbitControls
    ballPivot: THREE.Group
    axisGroup: THREE.Group
    planeGroup: THREE.Group
    magnusArrow: THREE.ArrowHelper
    omega: THREE.Vector3
    rpm: number
    speed: number
    paused: boolean
    visible: boolean
  } | null>(null)

  // Mount Three.js scene once
  useEffect(() => {
    const wrap = wrapRef.current
    const canvas = canvasRef.current
    if (!wrap || !canvas) return

    const reducedMotion = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.06

    const scene = new THREE.Scene()
    scene.background = new THREE.Color('#F5F2EB')

    const camera = new THREE.PerspectiveCamera(36, 4 / 3, 0.1, 100)
    camera.position.set(...CAMS.catcher.pos)

    const controls = new OrbitControls(camera, renderer.domElement)
    controls.enableDamping = true
    controls.dampingFactor = 0.08
    controls.minDistance = 2.4
    controls.maxDistance = 7.5
    controls.enablePan = false

    scene.add(new THREE.AmbientLight(0xfffaf2, 0.78))
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.35)
    keyLight.position.set(4, 6, 5)
    scene.add(keyLight)
    const fillLight = new THREE.DirectionalLight(0xeef4ff, 0.52)
    fillLight.position.set(-5, -2, 3)
    scene.add(fillLight)
    const rimLight = new THREE.DirectionalLight(0xffe7d6, 0.42)
    rimLight.position.set(0, 4, -5)
    scene.add(rimLight)

    // Exact 1:1 MLB baseball
    const R = 1.0
    const ballPivot = new THREE.Group()
    scene.add(ballPivot)

    const seamPts: THREE.Vector3[] = []
    for (let i = 0; i <= 320; i++) {
      seamPts.push(seamPoint((i / 320) * Math.PI * 2, R))
    }
    const seamCurve = new THREE.CatmullRomCurve3(seamPts, true)
    const { colorMap, bumpMap } = buildBaseballTextures(seamCurve)

    const disposables: { dispose: () => void }[] = [colorMap, bumpMap]

    const sphereGeo = new THREE.SphereGeometry(R, 72, 48)
    const sphereMat = new THREE.MeshStandardMaterial({
      map: colorMap,
      bumpMap,
      bumpScale: 0.026,
      roughness: 0.72,
      metalness: 0.02,
    })
    disposables.push(sphereGeo, sphereMat)
    ballPivot.add(new THREE.Mesh(sphereGeo, sphereMat))

    // 108 official MLB curved red V-stitches with outer needle holes
    const stitchMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.46, metalness: 0.04 })
    const holeMat = new THREE.MeshStandardMaterial({ color: 0x3b2f26, roughness: 0.95 })
    const holeGeo = new THREE.SphereGeometry(0.008, 6, 6)
    disposables.push(stitchMat, holeMat, holeGeo)

    const stitchCount = 108
    for (let i = 0; i < stitchCount; i++) {
      const u = i / stitchCount
      const p = seamCurve.getPointAt(u)
      const tangent = seamCurve.getTangentAt(u).normalize()
      const normal = p.clone().normalize()
      const bitangent = new THREE.Vector3().crossVectors(normal, tangent).normalize()

      for (const side of [-1, 1]) {
        const outerHole = p.clone().addScaledVector(bitangent, side * 0.04).addScaledVector(tangent, -0.022).normalize().multiplyScalar(R * 0.998)
        const midArch = p.clone().addScaledVector(bitangent, side * 0.021).addScaledVector(tangent, 0.002).normalize().multiplyScalar(R * 1.015)
        const innerTuck = p.clone().addScaledVector(bitangent, side * 0.004).addScaledVector(tangent, 0.022).normalize().multiplyScalar(R * 0.997)
        const threadGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([outerHole, midArch, innerTuck]), 5, 0.007, 5, false)
        disposables.push(threadGeo)
        ballPivot.add(new THREE.Mesh(threadGeo, stitchMat))

        const hole = new THREE.Mesh(holeGeo, holeMat)
        hole.position.copy(outerHole.clone().normalize().multiplyScalar(R * 1.001))
        ballPivot.add(hole)
      }
    }

    // Physics overlays
    const axisGroup = new THREE.Group()
    const rodGeo = new THREE.CylinderGeometry(0.022, 0.022, 3.2, 14)
    const rodMat = new THREE.MeshStandardMaterial({ color: 0xff5722, roughness: 0.35 })
    const coneGeo = new THREE.ConeGeometry(0.068, 0.21, 14)
    const capGeo = new THREE.SphereGeometry(0.042, 12, 12)
    disposables.push(rodGeo, rodMat, coneGeo, capGeo)
    axisGroup.add(new THREE.Mesh(rodGeo, rodMat))
    const topCone = new THREE.Mesh(coneGeo, rodMat)
    topCone.position.y = 1.68
    axisGroup.add(topCone)
    const botCap = new THREE.Mesh(capGeo, rodMat)
    botCap.position.y = -1.6
    axisGroup.add(botCap)
    scene.add(axisGroup)

    const planeGroup = new THREE.Group()
    const ringGeo = new THREE.TorusGeometry(1.24, 0.012, 10, 72)
    const ringMat = new THREE.MeshStandardMaterial({ color: 0x3f7cc4, roughness: 0.4, transparent: true, opacity: 0.85 })
    const arrowGeo = new THREE.ConeGeometry(0.04, 0.12, 10)
    disposables.push(ringGeo, ringMat, arrowGeo)
    const ringMesh = new THREE.Mesh(ringGeo, ringMat)
    ringMesh.rotation.x = Math.PI / 2
    planeGroup.add(ringMesh)
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2
      const arr = new THREE.Mesh(arrowGeo, ringMat)
      arr.position.set(Math.cos(a) * 1.24, 0, Math.sin(a) * 1.24)
      const tang = new THREE.Vector3(Math.sin(a), 0, -Math.cos(a)).normalize()
      arr.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tang)
      planeGroup.add(arr)
    }
    scene.add(planeGroup)

    const magnusArrow = new THREE.ArrowHelper(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 0), 1.8, 0x1d9e75, 0.22, 0.13)
    scene.add(magnusArrow)

    sceneRefs.current = {
      camera,
      controls,
      ballPivot,
      axisGroup,
      planeGroup,
      magnusArrow,
      omega: new THREE.Vector3(-1, 0, 0),
      rpm: data.rpm,
      speed: 0.035,
      paused: reducedMotion,
      visible: true,
    }
    if (reducedMotion) setPaused(true)

    const resize = () => {
      const rect = wrap.getBoundingClientRect()
      const w = Math.max(260, rect.width)
      const h = Math.max(220, rect.height)
      renderer.setSize(w, h, false)
      camera.aspect = w / h
      camera.updateProjectionMatrix()
    }
    const ro = new ResizeObserver(resize)
    ro.observe(wrap)
    resize()

    const io = new IntersectionObserver(
      entries => {
        if (sceneRefs.current) sceneRefs.current.visible = entries[0]?.isIntersecting ?? true
      },
      { threshold: 0.05 },
    )
    io.observe(wrap)

    let raf = 0
    let lastT = performance.now()
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick)
      const ref = sceneRefs.current
      if (!ref || !ref.visible) {
        lastT = now
        return
      }
      const dt = Math.min(0.05, (now - lastT) / 1000)
      lastT = now
      if (!ref.paused) {
        const radPerSec = (ref.rpm / 60) * Math.PI * 2 * ref.speed
        const dq = new THREE.Quaternion().setFromAxisAngle(ref.omega, radPerSec * dt)
        ballPivot.quaternion.premultiply(dq)
      }
      controls.update()
      renderer.render(scene, camera)
    }
    raf = requestAnimationFrame(tick)

    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
      io.disconnect()
      controls.dispose()
      for (const d of disposables) d.dispose()
      renderer.dispose()
      sceneRefs.current = null
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // Sync physics vectors & overlays whenever pitch data or toggles change
  useEffect(() => {
    const ref = sceneRefs.current
    if (!ref) return
    const theta = (data.spinAxis * Math.PI) / 180
    const phi = (gyroDeg * Math.PI) / 180
    const cosPhi = Math.cos(phi)

    const omega = new THREE.Vector3(cosPhi * Math.cos(theta), cosPhi * Math.sin(theta), Math.sin(phi)).normalize()
    ref.omega.copy(omega)
    // Align exact grip symmetry pole to spin axis: 4-seam (+Z) for FF/CU/ST, 2-seam for SI/CH/FS, gyro loop for SL
    const c = data.code.toUpperCase()
    const localPole =
      c === 'SI' || c === 'CH' || c === 'FS' || c === 'FO'
        ? new THREE.Vector3(1, 1, 0).normalize()
        : c === 'SL' || c === 'SV'
          ? new THREE.Vector3(1, 0, 0)
          : new THREE.Vector3(0, 0, 1)
    ref.ballPivot.quaternion.setFromUnitVectors(localPole, omega)
    ref.rpm = data.rpm
    ref.speed = speed
    ref.paused = paused

    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), omega)
    ref.axisGroup.quaternion.copy(q)
    ref.planeGroup.quaternion.copy(q)
    ref.axisGroup.visible = showAxis
    ref.planeGroup.visible = showPlane

    const magnusDir = new THREE.Vector3(cosPhi * Math.sin(theta), -cosPhi * Math.cos(theta), 0)
    const mag = magnusDir.length()
    if (showMagnus && mag > 0.04) {
      ref.magnusArrow.visible = true
      ref.magnusArrow.setDirection(magnusDir.clone().normalize())
      ref.magnusArrow.setLength(1.15 + Math.min(1.05, (data.rpm / 2800) * mag * 1.05), 0.22, 0.13)
    } else {
      ref.magnusArrow.visible = false
    }
  }, [data.code, data.rpm, data.spinAxis, gyroDeg, speed, paused, showAxis, showMagnus, showPlane])

  const selectCam = (k: CamKey) => {
    setCam(k)
    const ref = sceneRefs.current
    if (!ref) return
    ref.camera.position.set(...CAMS[k].pos)
    ref.controls.target.set(0, 0, 0)
    ref.controls.update()
  }

  const clock = axisToClock(data.spinAxis)

  return (
    <div style={{ display: 'grid', gap: 12 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }} role="group" aria-label="Camera angle">
          {(Object.keys(CAMS) as CamKey[]).map(k => (
            <button
              key={k}
              type="button"
              onClick={() => selectCam(k)}
              style={{
                minHeight: 36,
                padding: '6px 10px',
                borderRadius: 6,
                border: `1px solid ${cam === k ? C.ink : C.lineStrong}`,
                background: cam === k ? C.ink : C.card,
                color: cam === k ? C.card : C.body,
                fontSize: 12,
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              {CAMS[k].label}
            </button>
          ))}
        </div>

        <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
          {SPEEDS.map(sp => (
            <button
              key={sp.v}
              type="button"
              onClick={() => setSpeed(sp.v)}
              style={{
                minHeight: 36,
                padding: '6px 9px',
                borderRadius: 6,
                border: `1px solid ${speed === sp.v ? C.orange : C.line}`,
                background: speed === sp.v ? C.orangeTint : C.card,
                color: speed === sp.v ? C.orangeText : C.mute,
                fontSize: 11,
                fontWeight: 700,
                cursor: 'pointer',
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              {sp.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setPaused(p => !p)}
            style={{
              minHeight: 36,
              padding: '6px 12px',
              borderRadius: 6,
              border: 0,
              background: C.orange,
              color: '#FFFFFF',
              fontSize: 12,
              fontWeight: 800,
              cursor: 'pointer',
            }}
          >
            {paused ? 'Play' : 'Pause'}
          </button>
        </div>
      </div>

      <div
        ref={wrapRef}
        style={{
          position: 'relative',
          width: '100%',
          aspectRatio: '4 / 3',
          maxHeight: 360,
          background: '#F5F2EB',
          border: `1px solid ${C.line}`,
          borderRadius: 6,
          overflow: 'hidden',
          cursor: 'grab',
          touchAction: 'none',
        }}
      >
        <canvas ref={canvasRef} style={{ width: '100%', height: '100%', display: 'block' }} />
        <div
          style={{
            position: 'absolute',
            top: 10,
            left: 10,
            pointerEvents: 'none',
            background: 'rgba(255,255,255,0.92)',
            border: `1px solid ${C.line}`,
            borderRadius: 6,
            padding: '6px 10px',
            fontSize: 12,
          }}
        >
          <div style={{ fontWeight: 800, color: C.ink }}>
            {data.name} ({data.code})
          </div>
          <div style={{ fontSize: 11, color: C.mute }}>{CAMS[cam].sub}</div>
        </div>
        <div
          style={{
            position: 'absolute',
            bottom: 10,
            right: 10,
            pointerEvents: 'none',
            background: 'rgba(255,255,255,0.9)',
            border: `1px solid ${C.line}`,
            borderRadius: 6,
            padding: '4px 8px',
            fontSize: 11,
            fontWeight: 600,
            color: C.mute,
          }}
        >
          Drag to orbit · Scroll to zoom
        </div>
      </div>

      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center', fontSize: 12, color: C.body }}>
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer', fontWeight: 700 }}>
          <input type="checkbox" checked={showAxis} onChange={e => setShowAxis(e.target.checked)} style={{ accentColor: C.orange }} />
          <span style={{ display: 'inline-block', width: 10, height: 3, background: C.orange }} /> Spin axis
        </label>
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer', fontWeight: 700 }}>
          <input type="checkbox" checked={showMagnus} onChange={e => setShowMagnus(e.target.checked)} style={{ accentColor: C.orange }} />
          <span style={{ display: 'inline-block', width: 10, height: 3, background: '#1D9E75' }} /> Magnus break
        </label>
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer', fontWeight: 700 }}>
          <input type="checkbox" checked={showPlane} onChange={e => setShowPlane(e.target.checked)} style={{ accentColor: C.orange }} />
          <span style={{ display: 'inline-block', width: 10, height: 3, background: C.blue }} /> Spin equator
        </label>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(110px, 1fr))',
          gap: 8,
          fontVariantNumeric: 'tabular-nums',
        }}
      >
        <div style={{ padding: '10px 12px', background: C.cream, border: `1px solid ${C.line}`, borderRadius: 6 }}>
          <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.12em', textTransform: 'uppercase', color: C.mute }}>Spin rate</div>
          <div style={{ fontSize: 18, fontWeight: 800, color: C.ink, marginTop: 2 }}>{Math.round(data.rpm).toLocaleString('en-US')} rpm</div>
        </div>
        <div style={{ padding: '10px 12px', background: C.cream, border: `1px solid ${C.line}`, borderRadius: 6 }}>
          <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.12em', textTransform: 'uppercase', color: C.mute }}>Spin axis</div>
          <div style={{ fontSize: 18, fontWeight: 800, color: C.ink, marginTop: 2 }}>{Math.round(data.spinAxis)}° · {clock}</div>
        </div>
        <div style={{ padding: '10px 12px', background: C.cream, border: `1px solid ${C.line}`, borderRadius: 6 }}>
          <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.12em', textTransform: 'uppercase', color: C.mute }}>Est. active spin</div>
          <div style={{ fontSize: 18, fontWeight: 800, color: C.ink, marginTop: 2 }}>{Math.round(eff * 100)}%</div>
        </div>
        <div style={{ padding: '10px 12px', background: C.cream, border: `1px solid ${C.line}`, borderRadius: 6 }}>
          <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.12em', textTransform: 'uppercase', color: C.mute }}>Break (IVB / HB)</div>
          <div style={{ fontSize: 18, fontWeight: 800, color: C.ink, marginTop: 2 }}>
            {data.ivb != null ? `${data.ivb >= 0 ? '+' : ''}${data.ivb.toFixed(1)}` : '–'} / {data.hb != null ? `${data.hb >= 0 ? '+' : ''}${data.hb.toFixed(1)}` : '–'} in
          </div>
        </div>
      </div>

      <p className="pd-src" style={{ margin: 0 }}>
        Baseball Savant {data.axisSource === 'statcast' ? 'spin_axis' : 'movement-inferred axis'}, release_spin_rate, pfx_x and pfx_z · {data.n.toLocaleString('en-US')} pitches.
      </p>
    </div>
  )
}
