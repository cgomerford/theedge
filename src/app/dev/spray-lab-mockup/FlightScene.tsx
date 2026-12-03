'use client'
// The 3D view: a dark wireframe field, the park's observed home-run line, and for each chosen ball two arcs from the flight model: solid cyan = neutral air (70F, sea level, no wind), dashed amber = the weather dialled in on the right.
// three.js directly (react-three-fiber is not installed in this project). Frame in: feet, x = right field (+), y = centre field, z = up; mapped to three's (x, up, -downrange).
import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { NEUTRAL, simulateTrajectory, type Launch, type Weather } from '@/lib/spray-lab/ballFlightPhysics'

export type Arc = { id: number; launch: Launch }
const P = (x: number, y: number, z: number) => new THREE.Vector3(x, z, -y)
const lineAt = (pts: THREE.Vector3[], color: number, opacity = 1) => new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color, transparent: opacity < 1, opacity }))

export default function FlightScene({ arcs, weather, wall }: { arcs: Arc[]; weather: Weather; wall: ([number, number])[] }) {
  const host = useRef<HTMLDivElement>(null)
  const live = useRef<{ setArcs: (a: Arc[], w: Weather) => void } | null>(null)

  useEffect(() => {
    const el = host.current
    if (!el) return
    const scene = new THREE.Scene(); scene.background = new THREE.Color(0x0e1116)
    const cam = new THREE.PerspectiveCamera(48, 1, 1, 3000); cam.position.set(0, 190, 150); 
    const ren = new THREE.WebGLRenderer({ antialias: true }); ren.setPixelRatio(Math.min(2, window.devicePixelRatio)); el.appendChild(ren.domElement)
    const ctl = new OrbitControls(cam, ren.domElement); ctl.target.set(0, 40, -210); ctl.maxPolarAngle = Math.PI / 2.05; ctl.update()
    // field: foul lines, infield diamond and arc, the observed home-run line as a low wireframe wall
    const grid = new THREE.GridHelper(900, 36, 0x1f2933, 0x161c24); grid.position.set(0, -0.1, -250); scene.add(grid)
    scene.add(lineAt([P(0, 0, 0), P(-330 * Math.sin(Math.PI / 4), 330 * Math.cos(Math.PI / 4), 0)], 0x9aa5b1)); scene.add(lineAt([P(0, 0, 0), P(330 * Math.sin(Math.PI / 4), 330 * Math.cos(Math.PI / 4), 0)], 0x9aa5b1))
    const b = 63.64; scene.add(lineAt([P(0, 0, 0), P(b, b, 0), P(0, 2 * b, 0), P(-b, b, 0), P(0, 0, 0)], 0x6b7785))
    const arc: THREE.Vector3[] = []; for (let a = -45; a <= 45; a += 3) arc.push(P(95 * Math.sin((a * Math.PI) / 180) , 60 + 95 * Math.cos((a * Math.PI) / 180) , 0)); scene.add(lineAt(arc, 0x3b4654))
    const WALL_H = 10
    if (wall.length > 1) {
      const top = wall.map(([a, d]) => P(d * Math.sin((a * Math.PI) / 180), d * Math.cos((a * Math.PI) / 180), WALL_H)), base = wall.map(([a, d]) => P(d * Math.sin((a * Math.PI) / 180), d * Math.cos((a * Math.PI) / 180), 0))
      scene.add(lineAt(top, 0x8b95a1)); scene.add(lineAt(base, 0x8b95a1)); base.forEach((p, i) => scene.add(lineAt([p, top[i]], 0x4a5563)))
    }
    const group = new THREE.Group(); scene.add(group)
    let raf = 0, t0 = 0, drawn: { line: THREE.Line; n: number }[] = []
    const build = (arcs: Arc[], w: Weather) => {
      group.clear(); drawn = []
      for (const a of arcs) {
        const neutral = simulateTrajectory(a.launch, NEUTRAL, 0.02), ghost = simulateTrajectory(a.launch, w, 0.02)
        const solid = lineAt(neutral.pts.map(p => P(p[0], p[1], p[2])), 0x22d3ee)
        const dashed = new THREE.Line(new THREE.BufferGeometry().setFromPoints(ghost.pts.map(p => P(p[0], p[1], p[2]))), new THREE.LineDashedMaterial({ color: 0xf59e0b, dashSize: 7, gapSize: 5 })); dashed.computeLineDistances()
        group.add(solid, dashed)
        const land = (pts: number[][], c: number) => { const s = new THREE.Mesh(new THREE.SphereGeometry(2.6, 12, 8), new THREE.MeshBasicMaterial({ color: c })); const e = pts[pts.length - 1]; s.position.copy(P(e[0], e[1], e[2] + 1)); group.add(s); return s }
        land(neutral.pts, 0x22d3ee); land(ghost.pts, 0xf59e0b)
        drawn.push({ line: solid, n: neutral.pts.length }, { line: dashed, n: ghost.pts.length })
      }
      t0 = performance.now()
    }
    live.current = { setArcs: build }
    const size = () => { const w = el.clientWidth, h = Math.max(320, Math.round(w * 0.62)); ren.setSize(w, h); cam.aspect = w / h; cam.updateProjectionMatrix() }
    size(); const ro = new ResizeObserver(size); ro.observe(el)
    const loop = () => {
      const k = Math.min(1, (performance.now() - t0) / 1400)
      for (const d of drawn) d.line.geometry.setDrawRange(0, Math.max(2, Math.floor(d.n * k)))
      ctl.update(); ren.render(scene, cam); raf = requestAnimationFrame(loop)
    }
    loop()
    return () => { cancelAnimationFrame(raf); ro.disconnect(); ctl.dispose(); scene.traverse(o => { const m = o as THREE.Mesh; m.geometry?.dispose(); const mat = m.material as THREE.Material | undefined; mat?.dispose?.() }); ren.dispose(); el.removeChild(ren.domElement); live.current = null }
  }, [wall])

  useEffect(() => { live.current?.setArcs(arcs, weather) }, [arcs, weather, wall])
  return <div ref={host} style={{ width: '100%', borderRadius: 6, overflow: 'hidden', background: '#0e1116', minHeight: 320 }} aria-label="3D flight paths: solid cyan is the model arc in neutral air, dashed amber is the arc in the weather you set" role="img" />
}
