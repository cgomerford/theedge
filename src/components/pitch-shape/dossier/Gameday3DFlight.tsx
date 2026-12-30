'use client'
// src/components/pitch-shape/dossier/Gameday3DFlight.tsx
//
// Broadcast-style MLB Gameday 3D / Statcast 3D pitch flight animation in Three.js WebGL:
//   - Night-game stadium stage: infield grass, pitcher's mound & rubber, foul lines, batter's boxes,
//     home plate pentagon, and translucent 3D strike-zone prism with 3x3 broadcast grid.
//   - Real Statcast kinematic flight (from vx0..az when stored, else exact physical trajectory from
//     velo / IVB / HB / release X, Z, ext) with luminous glowing pitch ribbon + zero-spin ghost curve
//     + 23.8 ft swing-decision tunnel ring + animated baseball flying continuously mound-to-plate.
//   - Default camera: TV Broadcast (center-field over-the-shoulder angle, exactly as seen on MLB broadcasts),
//     plus 1-tap switches: Batter (RHH), Batter (LHH), Catcher, 3B Side, Overhead, plus drag-to-orbit.

import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { pitchColor } from '@/lib/lab/pitch-meta'
import type { PitchViewMonth } from '@/lib/pitch-shape/model'
import { f1, f2, signed } from './fmt'

type CamId = 'broadcast' | 'batterR' | 'batterL' | 'catcher' | 'side' | 'top'

const CAMERAS: Record<CamId, { label: string; pos: [number, number, number]; target: [number, number, number]; fov: number }> = {
  // Coordinate system: +x toward 1B (catcher's view), +y up, z = 0 at home plate, z = -60.5 at rubber
  broadcast: { label: 'TV Broadcast', pos: [1.6, 8.4, -76.0], target: [0.0, 2.55, -2.0], fov: 22 },
  batterR:   { label: 'Batter (RHH)', pos: [-2.15, 4.95, 2.2], target: [-0.2, 4.6, -54.0], fov: 36 },
  batterL:   { label: 'Batter (LHH)', pos: [2.15, 4.95, 2.2], target: [0.2, 4.6, -54.0], fov: 36 },
  catcher:   { label: 'Catcher',      pos: [0.0, 2.9, 9.8], target: [0.0, 3.2, -32.0], fov: 34 },
  side:      { label: '3B Side',      pos: [-36.0, 5.2, -29.0], target: [0.0, 3.4, -29.0], fov: 28 },
  top:       { label: 'Overhead',     pos: [0.0, 62.0, -30.0], target: [0.0, 0.0, -30.0], fov: 38 },
}

const SPEEDS = [
  { v: 0.25, label: '0.25×' },
  { v: 0.5, label: '0.5×' },
  { v: 1.0, label: '1× Live' },
] as const

export type GamedayFlightProps = {
  pitchCode: string
  pitchName: string
  hand: 'L' | 'R'
  velo: number | null
  ivb: number | null
  hb: number | null
  relX: number | null
  relZ: number | null
  ext: number | null
  spin: number | null
  vaa: number | null
  monthSample: PitchViewMonth | null
}

function buildPaths(props: GamedayFlightProps, exaggerate: boolean) {
  const S = props.hand === 'L' ? 1 : -1 // +x is 1B side; RHP arm side is -x
  const ivbIn = props.ivb ?? props.monthSample?.ivb ?? 14
  const hbIn = props.hb ?? props.monthSample?.hb ?? 8
  const veloMph = props.velo ?? props.monthSample?.speed ?? 93
  const extFt = props.ext ?? props.monthSample?.extension ?? 6.2
  const relY = 60.5 - extFt
  const relX = props.relX ?? props.monthSample?.releaseX ?? (props.hand === 'R' ? -1.8 : 1.8)
  const relZ = props.relZ ?? props.monthSample?.releaseZ ?? 5.85
  const plateZ = props.monthSample?.plateZ ?? (['FF', 'FC', 'SI'].includes(props.pitchCode) ? 2.78 : 2.05)
  const plateX = props.monthSample?.plateX ?? 0

  const N = 64
  const exMul = exaggerate ? 2.0 : 1.0
  const m = props.monthSample

  // Flight time in seconds
  let T = (relY - 1.417) / (veloMph * 1.4667 * 0.92)
  const pts: THREE.Vector3[] = []
  const ghostPts: THREE.Vector3[] = []

  if (m && Number.isFinite(m.vy0) && Number.isFinite(m.ay) && Math.abs(m.ay) > 1e-4) {
    const timeAt = (y: number) => {
      const a = 0.5 * m.ay, b = m.vy0, c = 50 - y
      const disc = Math.max(0, b * b - 4 * a * c)
      return (-b - Math.sqrt(disc)) / (2 * a)
    }
    const tp = timeAt(17 / 12)
    const tr = timeAt(m.releaseY)
    const x50 = m.plateX - m.vx0 * tp - 0.5 * m.ax * tp * tp
    const z50 = m.plateZ - m.vz0 * tp - 0.5 * m.az * tp * tp
    T = Math.max(0.28, tp - tr)

    for (let i = 0; i <= N; i++) {
      const f = i / N
      const u = tr + T * f
      const bx = x50 + m.vx0 * u + 0.5 * m.ax * u * u
      const by = z50 + m.vz0 * u + 0.5 * m.az * u * u
      const bz = -(50 + m.vy0 * u + 0.5 * m.ay * u * u)
      const dxSpin = ((S * m.hb) / 12) * f * f
      const dySpin = (m.ivb / 12) * f * f
      const gx = bx - dxSpin
      const gy = by - dySpin
      const ax = gx + dxSpin * exMul
      const ay = gy + dySpin * exMul
      pts.push(new THREE.Vector3(ax, ay, bz))
      ghostPts.push(new THREE.Vector3(gx, gy, bz))
    }
  } else {
    // Clean physical kinematics for MiLB / fallback when vx0..az aren't stored
    const gAcc = -32.174
    const endZ = -17 / 12
    const startZ = -relY
    const dxSpinTot = (S * hbIn) / 12
    const dySpinTot = ivbIn / 12
    for (let i = 0; i <= N; i++) {
      const f = i / N
      const t = f * T
      const z = startZ + (endZ - startZ) * f
      const linX = relX + (plateX - dxSpinTot - relX) * f
      const v0z = (plateZ - dySpinTot - relZ - 0.5 * gAcc * T * T) / T
      const gx = linX
      const gy = relZ + v0z * t + 0.5 * gAcc * t * t
      const ax = gx + dxSpinTot * f * f * exMul
      const ay = gy + dySpinTot * f * f * exMul
      pts.push(new THREE.Vector3(ax, ay, z))
      ghostPts.push(new THREE.Vector3(gx, gy, z))
    }
  }

  return { pts, ghostPts, T }
}

export default function Gameday3DFlight(props: GamedayFlightProps) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [cam, setCam] = useState<CamId>('broadcast')
  const [speed, setSpeed] = useState<number>(0.5)
  const [playing, setPlaying] = useState(true)
  const [exaggerate, setExaggerate] = useState(false)
  const [showGhost, setShowGhost] = useState(true)
  const [elapsedMs, setElapsedMs] = useState(0)

  const stateRef = useRef({ playing, speed, showGhost })
  stateRef.current = { playing, speed, showGhost }

  const camApiRef = useRef<((id: CamId) => void) | null>(null)
  const paths = useMemo(() => buildPaths(props, exaggerate), [props, exaggerate])
  const accentHex = pitchColor(props.pitchCode)

  useEffect(() => {
    const wrap = wrapRef.current
    const canvas = canvasRef.current
    if (!wrap || !canvas) return

    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.setSize(wrap.clientWidth, wrap.clientHeight, false)
    renderer.setClearColor(0x0b1220, 1)

    const scene = new THREE.Scene()
    scene.fog = new THREE.Fog(0x0b1220, 95, 220)

    const initCam = CAMERAS.broadcast
    const camera = new THREE.PerspectiveCamera(initCam.fov, wrap.clientWidth / Math.max(1, wrap.clientHeight), 0.2, 300)
    camera.position.set(...initCam.pos)

    const controls = new OrbitControls(camera, canvas)
    controls.enableDamping = true
    controls.dampingFactor = 0.08
    controls.target.set(...initCam.target)
    controls.maxPolarAngle = Math.PI * 0.495
    controls.minDistance = 4
    controls.maxDistance = 120
    controls.update()

    camApiRef.current = (id: CamId) => {
      const c = CAMERAS[id]
      camera.fov = c.fov
      camera.updateProjectionMatrix()
      camera.position.set(...c.pos)
      controls.target.set(...c.target)
      controls.update()
    }

    // Stadium floodlight lighting
    scene.add(new THREE.HemisphereLight(0xdbeafe, 0x1e293b, 0.9))
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.15)
    keyLight.position.set(18, 42, -12)
    scene.add(keyLight)
    const rimLight = new THREE.DirectionalLight(0x93c5fd, 0.45)
    rimLight.position.set(-22, 18, -70)
    scene.add(rimLight)

    // 1. Stadium infield turf
    const turf = new THREE.Mesh(
      new THREE.PlaneGeometry(240, 240),
      new THREE.MeshStandardMaterial({ color: 0x123927, roughness: 0.92 }),
    )
    turf.rotation.x = -Math.PI / 2
    turf.position.set(0, 0, -45)
    scene.add(turf)

    // Subtle mown grass stripes
    for (let i = -8; i <= 8; i++) {
      if (i % 2 !== 0) continue
      const stripe = new THREE.Mesh(
        new THREE.PlaneGeometry(220, 10),
        new THREE.MeshStandardMaterial({ color: 0x164430, roughness: 0.94 }),
      )
      stripe.rotation.x = -Math.PI / 2
      stripe.position.set(0, 0.005, -45 + i * 10)
      scene.add(stripe)
    }

    // 2. Pitcher's mound dirt circle & raised mound + rubber
    const moundGeo = new THREE.CylinderGeometry(3.2, 9.0, 0.82, 32)
    const dirtMat = new THREE.MeshStandardMaterial({ color: 0x6c4c34, roughness: 0.95 })
    const mound = new THREE.Mesh(moundGeo, dirtMat)
    mound.position.set(0, 0.41, -60.5)
    scene.add(mound)

    const rubber = new THREE.Mesh(
      new THREE.BoxGeometry(2.0, 0.06, 0.5),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 }),
    )
    rubber.position.set(0, 0.84, -60.5)
    scene.add(rubber)

    // 3. Home plate dirt cutout + batter's boxes + foul lines + home plate
    const plateDirt = new THREE.Mesh(new THREE.CircleGeometry(13, 36), dirtMat)
    plateDirt.rotation.x = -Math.PI / 2
    plateDirt.position.set(0, 0.012, -0.5)
    scene.add(plateDirt)

    const chalkMat = new THREE.LineBasicMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.55 })
    const makeLine = (pts3: [number, number, number][], mat = chalkMat) => {
      const g = new THREE.BufferGeometry().setFromPoints(pts3.map(p => new THREE.Vector3(...p)))
      return new THREE.Line(g, mat)
    }
    // Foul lines (45° from back point of home plate)
    scene.add(makeLine([[0, 0.02, 0], [90, 0.02, -90]]))
    scene.add(makeLine([[0, 0.02, 0], [-90, 0.02, -90]]))
    // Batter's boxes (RHH at -x, LHH at +x in catcher's view)
    for (const side of [-1, 1]) {
      const x0 = side * 1.21, x1 = side * 5.21
      scene.add(makeLine([[x0, 0.025, 2.3], [x1, 0.025, 2.3], [x1, 0.025, -3.7], [x0, 0.025, -3.7], [x0, 0.025, 2.3]]))
    }
    // Home plate pentagon
    const hpShape = new THREE.Shape()
    hpShape.moveTo(0, 0)
    hpShape.lineTo(0.71, -0.71)
    hpShape.lineTo(0.71, -1.42)
    hpShape.lineTo(-0.71, -1.42)
    hpShape.lineTo(-0.71, -0.71)
    hpShape.closePath()
    const hpMesh = new THREE.Mesh(
      new THREE.ShapeGeometry(hpShape),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 }),
    )
    hpMesh.rotation.x = -Math.PI / 2
    hpMesh.position.set(0, 0.022, 0)
    scene.add(hpMesh)

    // 4. Translucent Broadcast 3D Strike Zone Prism (z = -1.42 ft, x = +-0.83 ft, y = 1.5..3.5 ft)
    const szGroup = new THREE.Group()
    const szZ = -17 / 12
    const szW = 1.66, szH = 2.0
    const szFill = new THREE.Mesh(
      new THREE.PlaneGeometry(szW, szH),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.07, side: THREE.DoubleSide }),
    )
    szFill.position.set(0, 2.5, szZ)
    szGroup.add(szFill)
    const szBorderMat = new THREE.LineBasicMaterial({ color: 0xf8fafc, transparent: true, opacity: 0.85 })
    const szInnerMat = new THREE.LineBasicMaterial({ color: 0x94a3b8, transparent: true, opacity: 0.35 })
    szGroup.add(makeLine([[-0.83, 1.5, szZ], [0.83, 1.5, szZ], [0.83, 3.5, szZ], [-0.83, 3.5, szZ], [-0.83, 1.5, szZ]], szBorderMat))
    for (const gx of [-0.277, 0.277]) szGroup.add(makeLine([[gx, 1.5, szZ], [gx, 3.5, szZ]], szInnerMat))
    for (const gy of [2.167, 2.833]) szGroup.add(makeLine([[-0.83, gy, szZ], [0.83, gy, szZ]], szInnerMat))
    scene.add(szGroup)

    // 5. 23.8 ft Swing-Decision Tunnel Ring (where hitter must commit swing)
    const curve = new THREE.CatmullRomCurve3(paths.pts)
    const ghostCurve = new THREE.CatmullRomCurve3(paths.ghostPts)
    const tunnelPt = paths.pts.find(p => p.z >= -23.8) ?? paths.pts[Math.floor(paths.pts.length * 0.62)]
    const tunnelRing = new THREE.Mesh(
      new THREE.RingGeometry(0.45, 0.56, 32),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.48, side: THREE.DoubleSide }),
    )
    tunnelRing.position.copy(tunnelPt)
    scene.add(tunnelRing)

    // 6. Luminous Glowing Pitch Trajectory Tube + Zero-Spin Ghost Tube
    const pitchCol = new THREE.Color(accentHex)
    const tubeGeo = new THREE.TubeGeometry(curve, 64, 0.085, 10, false)
    const tubeMat = new THREE.MeshStandardMaterial({
      color: pitchCol,
      emissive: pitchCol,
      emissiveIntensity: 0.55,
      roughness: 0.25,
      transparent: true,
      opacity: 0.92,
    })
    const pitchTube = new THREE.Mesh(tubeGeo, tubeMat)
    scene.add(pitchTube)

    const ghostGeo = new THREE.TubeGeometry(ghostCurve, 56, 0.045, 8, false)
    const ghostMat = new THREE.MeshBasicMaterial({ color: 0x94a3b8, transparent: true, opacity: 0.34 })
    const ghostTube = new THREE.Mesh(ghostGeo, ghostMat)
    scene.add(ghostTube)

    // Plate landing markers (actual pitch vs zero-spin gravity)
    const endPt = paths.pts[paths.pts.length - 1]
    const ghostEndPt = paths.ghostPts[paths.ghostPts.length - 1]
    const landRing = new THREE.Mesh(
      new THREE.RingGeometry(0.14, 0.22, 24),
      new THREE.MeshBasicMaterial({ color: pitchCol, side: THREE.DoubleSide }),
    )
    landRing.position.set(endPt.x, endPt.y, szZ + 0.02)
    scene.add(landRing)

    const ghostDot = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 14, 14),
      new THREE.MeshBasicMaterial({ color: 0x94a3b8, transparent: true, opacity: 0.65 }),
    )
    ghostDot.position.copy(ghostEndPt)
    scene.add(ghostDot)

    // Break connector line at home plate (visualizing exact IVB + HB displacement from zero-spin)
    const breakLine = makeLine(
      [[ghostEndPt.x, ghostEndPt.y, szZ + 0.01], [endPt.x, endPt.y, szZ + 0.01]],
      new THREE.LineBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.9 }),
    )
    scene.add(breakLine)

    // 7. Animated Baseball flying along the trajectory
    const ball = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 20, 20),
      new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.18, roughness: 0.35 }),
    )
    scene.add(ball)

    // Resize handling
    const ro = new ResizeObserver(() => {
      const w = wrap.clientWidth, h = wrap.clientHeight
      if (w > 0 && h > 0) {
        camera.aspect = w / h
        camera.updateProjectionMatrix()
        renderer.setSize(w, h, false)
      }
    })
    ro.observe(wrap)

    // IntersectionObserver so WebGL pauses off-screen
    let visible = true
    const io = new IntersectionObserver(entries => { visible = entries[0]?.isIntersecting ?? true }, { threshold: 0.05 })
    io.observe(wrap)

    let raf = 0
    let lastTs = performance.now()
    let phase = 0 // 0..1 flight, 1..1.45 pause at plate
    const T = paths.T

    const tick = (now: number) => {
      raf = requestAnimationFrame(tick)
      const dt = Math.min(0.05, (now - lastTs) / 1000)
      lastTs = now
      if (!visible) return

      const st = stateRef.current
      ghostTube.visible = st.showGhost
      ghostDot.visible = st.showGhost
      breakLine.visible = st.showGhost

      if (st.playing) {
        phase += (dt * st.speed) / Math.max(0.32, T)
        if (phase > 1.55) phase = 0
      }
      const u = Math.min(1, phase)
      const p = curve.getPointAt(u)
      ball.position.copy(p)
      ball.rotation.x += dt * 18
      // Update HUD timer lightly (~15fps via ref check)
      const ms = Math.round(u * T * 1000)
      if (Math.abs(ms - elapsedMs) >= 12) setElapsedMs(ms)

      controls.update()
      renderer.render(scene, camera)
    }
    raf = requestAnimationFrame(tick)

    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
      io.disconnect()
      controls.dispose()
      renderer.dispose()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paths, accentHex])

  const switchCam = (id: CamId) => {
    setCam(id)
    camApiRef.current?.(id)
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0 }}>
      {/* Broadcast Camera Presets */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center', justifyContent: 'space-between' }}>
        <div className="sd-seg" role="group" aria-label="Broadcast camera angle">
          {(Object.keys(CAMERAS) as CamId[]).map(id => (
            <button key={id} type="button" aria-pressed={cam === id} onClick={() => switchCam(id)}>
              {CAMERAS[id].label}
            </button>
          ))}
        </div>
        <div className="sd-seg" role="group" aria-label="Playback speed">
          {SPEEDS.map(s => (
            <button key={s.v} type="button" aria-pressed={speed === s.v} onClick={() => setSpeed(s.v)}>
              {s.label}
            </button>
          ))}
        </div>
      </div>

      {/* 3D Stadium Broadcast Viewport */}
      <div
        ref={wrapRef}
        style={{
          position: 'relative',
          width: '100%',
          height: 410,
          background: '#0B1220',
          border: '1px solid #263652',
          borderRadius: 6,
          overflow: 'hidden',
          cursor: 'grab',
          touchAction: 'none',
        }}
      >
        <canvas ref={canvasRef} style={{ width: '100%', height: '100%', display: 'block' }} />

        {/* Top-Left Broadcast Telemetry HUD */}
        <div
          style={{
            position: 'absolute',
            top: 10,
            left: 10,
            pointerEvents: 'none',
            background: 'rgba(11,18,32,0.84)',
            border: '1px solid rgba(148,163,184,0.28)',
            borderRadius: 6,
            padding: '7px 11px',
            color: '#F8FAFC',
            fontSize: 11.5,
            display: 'flex',
            gap: 12,
            flexWrap: 'wrap',
            alignItems: 'center',
          }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 800 }}>
            <i style={{ width: 9, height: 9, borderRadius: 2, background: accentHex, display: 'inline-block' }} />
            {props.pitchName}
          </span>
          <span><b>{f1(props.velo)}</b> mph</span>
          <span>IVB <b>{signed(props.ivb, 1, '"')}</b></span>
          <span>HB <b>{signed(props.hb, 1, '"')}</b></span>
          {props.vaa != null && <span>VAA <b>{f1(props.vaa)}°</b></span>}
          {props.ext != null && <span>Ext <b>{f2(props.ext)}'</b></span>}
          <span style={{ color: '#94A3B8' }}>{(elapsedMs / 1000).toFixed(3)}s</span>
        </div>

        {/* Bottom-Left Playback & Layer Toggles */}
        <div style={{ position: 'absolute', bottom: 10, left: 10, display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() => setPlaying(p => !p)}
            style={{
              minHeight: 32, padding: '0 10px', borderRadius: 4, border: '1px solid rgba(148,163,184,0.35)',
              background: 'rgba(15,23,42,0.88)', color: '#F8FAFC', fontSize: 11.5, fontWeight: 700, cursor: 'pointer',
            }}
          >
            {playing ? 'Pause' : 'Play'}
          </button>
          <button
            type="button"
            aria-pressed={showGhost}
            onClick={() => setShowGhost(g => !g)}
            style={{
              minHeight: 32, padding: '0 10px', borderRadius: 4,
              border: `1px solid ${showGhost ? '#38BDF8' : 'rgba(148,163,184,0.35)'}`,
              background: showGhost ? 'rgba(56,189,248,0.18)' : 'rgba(15,23,42,0.88)',
              color: showGhost ? '#BAE6FD' : '#CBD5E1', fontSize: 11.5, fontWeight: 700, cursor: 'pointer',
            }}
          >
            Zero-Spin Ghost
          </button>
          <button
            type="button"
            aria-pressed={exaggerate}
            onClick={() => setExaggerate(e => !e)}
            style={{
              minHeight: 32, padding: '0 10px', borderRadius: 4,
              border: `1px solid ${exaggerate ? '#FF5722' : 'rgba(148,163,184,0.35)'}`,
              background: exaggerate ? 'rgba(255,87,34,0.22)' : 'rgba(15,23,42,0.88)',
              color: exaggerate ? '#FED7AA' : '#CBD5E1', fontSize: 11.5, fontWeight: 700, cursor: 'pointer',
            }}
          >
            2× Break
          </button>
        </div>

        {/* Bottom-Right Legend */}
        <div
          style={{
            position: 'absolute',
            bottom: 10,
            right: 10,
            pointerEvents: 'none',
            background: 'rgba(11,18,32,0.82)',
            border: '1px solid rgba(148,163,184,0.25)',
            borderRadius: 6,
            padding: '4px 9px',
            fontSize: 10.5,
            color: '#CBD5E1',
          }}
        >
          Blue ring = 23.8 ft swing decision · Drag to orbit
        </div>
      </div>
    </div>
  )
}
