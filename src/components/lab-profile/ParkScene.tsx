'use client'

// src/components/lab-profile/ParkScene.tsx
//
// A ballpark in 3D with his balls in play laid over it. The fence line is each park's own (parks.json, scripts/build_park_outlines.py).
// Wall height is a fixed drawing height: MLB does not publish it. Each arc ends where the ball was picked up; its height comes from
// the launch angle, so it is a drawing of the flight, not the tracked path.
import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { C_HEX } from '@/components/team/ui'
import { MLB_TEAMS } from '@/lib/teams'
import PARKS from '@/lib/lab-profile/parks.json'
import { buildFeatures, FEATURES, WALL_COLORS } from './parkFeatures'
import { wallAt } from '@/lib/lab-profile/park-walls'

export type Flight = { x: number; y: number; angle: number | null; ground: boolean; hit: boolean; dim: boolean }
export type Park = (typeof PARKS)[number]
export const PARK_LIST: Park[] = PARKS
const VIEWS = [['home', 'Behind home'], ['side', 'From the side'], ['top', 'Above'], ['field', 'From center field']] as const
type View = typeof VIEWS[number][0]
const CAMERA: Record<Look, Record<View, [number, number, number]>> = {
  clean: { home: [0, 240, 290], side: [520, 260, -40], top: [0, 640, -150], field: [0, 150, -560] },
  stadium: { home: [0, 370, 370], side: [620, 390, 40], top: [0, 900, -130], field: [0, 300, -760] },
}
/** Feet with x to the first-base side and y to center field, as three.js sees it. */
const V = (x: number, y: number, up = 0) => new THREE.Vector3(x, up, -y)

/** The fence distance in a direction (degrees from straight center), between the two nearest points of the outline. */
export function fenceAt(park: Park, deg: number): number {
  const pts = park.fence.map(([x, y]) => [(Math.atan2(x, y) * 180) / Math.PI, Math.hypot(x, y)])
  const d = Math.max(pts[0][0], Math.min(pts[pts.length - 1][0], deg))
  const i = Math.max(1, pts.findIndex(p => p[0] >= d))
  const [a, b] = [pts[i - 1], pts[i]]
  return a[1] + ((b[1] - a[1]) * (d - a[0])) / (b[0] - a[0] || 1)
}

function label(text: string, font: string) {
  const c = document.createElement('canvas')
  c.width = 128; c.height = 64
  const g = c.getContext('2d')!
  g.font = `800 40px ${font}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = C_HEX.ink
  g.fillText(text, 64, 32)
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false }))
  s.scale.set(56, 28, 1)
  return s
}

type XY = [number, number]
export type Look = 'clean' | 'stadium'
const basic = (color: string, extra: THREE.MeshBasicMaterialParameters = {}) => new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, ...extra })
const line = (pts: THREE.Vector3[], color: string, opacity = 1) => new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color, transparent: opacity < 1, opacity }))

/** A flat piece of ground. */
function flat(points: XY[], color: string, up: number, opacity = 1) {
  const shape = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)))
  const m = new THREE.Mesh(new THREE.ShapeGeometry(shape), basic(color, { transparent: opacity < 1, opacity }))
  m.rotation.x = -Math.PI / 2; m.position.y = up
  return m
}
/** A surface between two runs of points, each point with its own height. */
function ribbon(a: THREE.Vector3[], b: THREE.Vector3[], color: string, opacity = 1) {
  const v: number[] = []
  for (let i = 0; i < a.length - 1; i++) for (const p of [a[i], a[i + 1], b[i + 1], a[i], b[i + 1], b[i]]) v.push(p.x, p.y, p.z)
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3))
  return new THREE.Mesh(g, basic(color, { transparent: opacity < 1, opacity }))
}
const arc = (cx: number, cy: number, r: number, from: number, to: number, n = 32): XY[] =>
  Array.from({ length: n + 1 }, (_, i) => { const a = ((from + ((to - from) * i) / n) * Math.PI) / 180; return [cx + r * Math.sin(a), cy + r * Math.cos(a)] })

const degOf = ([x, y]: XY) => (Math.atan2(x, y) * 180) / Math.PI
/** The wall as separate panels, each at its own stretch's height, with its colour and a top line. */
function walls(park: Park, color: string, top: string, opacity = 1) {
  const g = new THREE.Group(), pts = resample(park.fence as XY[], 6)
  for (let i = 0; i < pts.length - 1; i++) {
    const [a, b] = [pts[i], pts[i + 1]], deg = degOf([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]), h = wallAt(park.teamId, deg)
    const own = opacity === 1 ? WALL_COLORS[park.teamId]?.find(([from, to]) => deg >= from && deg <= to)?.[2] : undefined
    g.add(ribbon([V(...a, 0), V(...b, 0)], [V(...a, h), V(...b, h)], own ?? color, opacity))
    g.add(line([V(...a, h), V(...b, h)], top))
  }
  return g
}

/** The edge of the playing field: the fence, then back round foul ground behind home. The foul ground is a drawing; MLB publishes no outline for it. */
function edge(park: Park) {
  const f = park.fence as XY[], left = f[0], right = f[f.length - 1]
  // Fenway's foul ground is famously tight, tightest down the left-field line.
  const foul: XY[] = park.teamId === 111 ? [[226, 200], [142, 98], [76, 6], [42, -38], [0, -52], [-40, -38], [-68, 8], [-136, 102], [left[0] - 8, left[1] - 10]]
    : [[right[0] + 14, right[1] - 16], [125, 62], [58, -8], ...arc(0, 0, 58, 122, 238, 16), [-58, -8], [-125, 62], [left[0] - 14, left[1] - 16]]
  return { fence: f, foul, all: [...f, ...foul] as XY[], left, right }
}
/** Push a point straight out from the middle of the outfield. */
const out = ([x, y]: XY, d: number): XY => { const l = Math.hypot(x, y - 140) || 1; return [x + (x / l) * d, y + ((y - 140) / l) * d] }
/** Evenly spaced points along a run, so tiers curve smoothly. */
function resample(run: XY[], step = 14): XY[] {
  const res: XY[] = [run[0]]
  for (let i = 1; i < run.length; i++) {
    const [a, b] = [run[i - 1], run[i]], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / step))
    for (let k = 1; k <= n; k++) res.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n])
  }
  return res
}

/** One seating tier over a run of the edge: a sloped deck from (near, low) to (far, high), its rows, a back wall and a front rail. */
function tier(run: XY[], near: number, low: number, far: number, high: number, deck: string, rail: string, floor = 0, back: string = C_HEX.stone, front: string = C_HEX.soft) {
  const g = new THREE.Group(), pts = resample(run)
  const at = (d: number, h: number) => pts.map(p => V(...out(p, d), h))
  g.add(ribbon(at(near, low), at(far, high), deck))
  g.add(ribbon(at(far, floor), at(far, high), back))
  g.add(ribbon(at(near, floor), at(near, low), front))
  g.add(ribbon(at(near, low), at(near, low + 3), rail))
  for (let t = 0.2; t < 1; t += 0.2) g.add(line(at(near + (far - near) * t, low + (high - low) * t + 0.6), C_HEX.stone, 0.8))
  g.add(line(at(far, high), C_HEX.mute))
  for (let i = 4; i < pts.length - 1; i += 6) g.add(line([V(...out(pts[i], near), low + 0.8), V(...out(pts[i], far), high + 0.8)], C_HEX.card))
  return g
}

function fieldLines(g: THREE.Group, e: ReturnType<typeof edge>) {
  g.add(line([V(e.left[0], e.left[1], 1.6), V(0, 0, 1.6), V(e.right[0], e.right[1], 1.6)], C_HEX.card))
  for (const p of [e.left, e.right]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 75, 8), basic(C_HEX.yellow))
    pole.position.copy(V(p[0], p[1], 37)); g.add(pole)
  }
}
function bases(g: THREE.Group, color: string) {
  for (const [x, y] of [[63.6, 63.6], [0, 127.3], [-63.6, 63.6], [0, 0], [0, 60.5]]) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(5, 1.5, 5), basic(color))
    b.position.copy(V(x, y, 2)); b.rotation.y = Math.PI / 4; g.add(b)
  }
}

/** The plain model: a pale slab on a grid, white infield, walls and foul poles. */
function clean(park: Park) {
  const g = new THREE.Group(), e = edge(park)
  const grid = new THREE.GridHelper(2400, 36, C_HEX.lineStrong, C_HEX.line)
  grid.position.y = -10; g.add(grid)
  g.add(flat(e.all, C_HEX.blueTint, 0))
  g.add(ribbon(e.all.concat([e.all[0]]).map(p => V(...p, -9)), e.all.concat([e.all[0]]).map(p => V(...p, 0)), C_HEX.stone))
  g.add(flat([...arc(0, 60.5, 95, -68, 68), [0, -8]], C_HEX.card, 0.4))
  g.add(flat([[0, 14], [50, 64], [0, 114], [-50, 64]], C_HEX.blueTint, 0.8))
  g.add(flat(arc(0, 60.5, 9, 0, 360), C_HEX.card, 1.2))
  g.add(flat(arc(0, 0, 15, 0, 360), C_HEX.card, 1.2))
  g.add(walls(park, C_HEX.blue, C_HEX.blueText, 0.35))
  bases(g, C_HEX.stone); fieldLines(g, e)
  return g
}

/** A flat panel drawn on a canvas, facing home plate. */
function panel(w: number, h: number, at: THREE.Vector3, draw: (c: CanvasRenderingContext2D, w: number, h: number) => void, face = V(0, 0, at.y)) {
  const c = document.createElement('canvas')
  c.width = 1024; c.height = Math.round((1024 * h) / w)
  draw(c.getContext('2d')!, c.width, c.height)
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c) }))
  m.position.copy(at); m.lookAt(face)
  return m
}
const words = (c: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, font: string, color: string) => {
  c.fillStyle = color; c.font = `800 ${size}px ${font}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, x, y)
}

/** Fenway Park's own surroundings, hand-built: a likeness sized by eye, not a survey. */
function fenway(g: THREE.Group, e: ReturnType<typeof edge>, park: Park, font: string) {
  const DARK = '#24503C', SEAT = '#2F6B4E', ROOF = '#3A4A42', RED = '#B23A35'
  const at = (deg: number, back: number, up: number) => { const r = fenceAt(park, deg) + back, a = (deg * Math.PI) / 180; return V(r * Math.sin(a), r * Math.cos(a), up) }
  const xy = (deg: number, back = 0): XY => { const r = fenceAt(park, deg) + back, a = (deg * Math.PI) / 180; return [r * Math.sin(a), r * Math.cos(a)] }
  const sweep = (from: number, to: number, back: number) => Array.from({ length: 15 }, (_, i) => xy(from + ((to - from) * i) / 14, back))
  const box = (p: THREE.Vector3, w: number, h: number, d: number, color: string) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), basic(color)); m.position.copy(p); m.lookAt(0, p.y, 0); g.add(m) }

  // Monster seats: three short rows standing on top of the wall
  const top = sweep(-45, -9, 0)
  for (let row = 0; row < 3; row++) {
    const a = top.map(p => V(...out(p, 2 + row * 9), 38 + row * 5)), b = top.map(p => V(...out(p, 10 + row * 9), 40 + row * 5))
    g.add(ribbon(a, b, RED)); g.add(line(b, C_HEX.card))
  }
  g.add(ribbon(top.map(p => V(...out(p, 30), 0)), top.map(p => V(...out(p, 30), 52)), DARK))
  // the hand-turned scoreboard low on the Monster, and its distance numbers
  g.add(panel(92, 20, at(-28, -2.5, 12), (c, w, h) => {
    c.fillStyle = '#16362A'; c.fillRect(0, 0, w, h)
    c.strokeStyle = C_HEX.card; c.lineWidth = 3
    for (let col = 0; col <= 14; col++) for (let row = 0; row < 3; row++) c.strokeRect(150 + col * 56, 18 + row * (h - 36) / 3, 46, (h - 36) / 3 - 10)
    words(c, 'BOS', 76, h * 0.34, 44, font, C_HEX.card); words(c, 'VIS', 76, h * 0.68, 44, font, C_HEX.card)
  }))
  g.add(panel(80, 9, at(-28, -2.5, 29), (c, w, h) => { c.fillStyle = DARK; c.fillRect(0, 0, w, h); words(c, 'GREEN MONSTER', w / 2, h / 2, h * 0.8, font, C_HEX.card) }))
  // the batter's eye in center, then the bleachers out to right, behind the two bullpens
  box(at(-5, 34, 24), 74, 48, 6, '#152B22')
  for (const from of [13, 22]) g.add(flat([...sweep(from, from + 8, 6), ...sweep(from, from + 8, 28).reverse()], C_HEX.orangeBorder, 1.4))
  g.add(tier(sweep(1, 36, 0), 34, 11, 170, 66, SEAT, DARK, 0, DARK, DARK))
  g.add(flat([xy(15, 90), xy(16.4, 90), xy(16.4, 97), xy(15, 97)], RED, 39))                 // the lone red seat
  g.add(panel(150, 50, at(3, 190, 112), (c, w, h) => { c.fillStyle = '#16362A'; c.fillRect(0, 0, w, h); words(c, 'FENWAY PARK', w / 2, h / 2, h * 0.42, font, C_HEX.card) }, V(0, 0, 112)))
  for (const s of [-60, 60]) box(at(3 + s / 9, 192, 55), 6, 90, 6, ROOF)
  // right field: the low grandstand curling to Pesky's Pole, with the retired numbers on its front
  g.add(tier(sweep(36, 45, 0), 5, 9, 70, 34, SEAT, DARK, 0, DARK, DARK))
  // the grandstand down both lines and behind home: lower seats, then a roofed upper level on posts
  const bowl: XY[] = [e.right, ...e.foul, e.left]
  g.add(tier(bowl, 4, 6, 52, 27, SEAT, DARK, 0, DARK, DARK))
  const upper = resample(bowl.slice(1, -1), 14)
  g.add(tier(upper, 56, 34, 86, 54, SEAT, RED, 0, DARK, DARK))
  const eave = upper.map(p => V(...out(p, 48), 68)), rear = upper.map(p => V(...out(p, 94), 80))
  g.add(ribbon(eave, rear, ROOF, 0.35)); g.add(line(eave, C_HEX.card))
  upper.forEach((p, i) => { if (i % 3 === 0) g.add(line([V(...out(p, 56), 34), V(...out(p, 56), 69)], C_HEX.card)) })
  box(V(0, -150, 66), 120, 14, 18, DARK); box(V(0, -150, 66), 116, 5, 19, C_HEX.blueTint)   // press box behind home
  g.add(panel(66, 11, V(214, 122, 46), (c, w, h) => {
    c.fillStyle = DARK; c.fillRect(0, 0, w, h)
    ;['9', '4', '1', '8', '27', '6', '14', '42'].forEach((n, i) => { c.fillStyle = C_HEX.card; c.beginPath(); c.arc(64 + i * 128, h / 2, h * 0.42, 0, 7); c.fill(); words(c, n, 64 + i * 128, h / 2, h * 0.5, font, '#B23A35') })
  }, V(0, 60, 46)))
  // Citgo sign over the Monster, and the light stands on the roof
  g.add(panel(52, 52, at(-20, 150, 125), (c, w, h) => {
    c.fillStyle = C_HEX.card; c.fillRect(0, 0, w, h)
    c.fillStyle = '#D4233B'; c.beginPath(); c.moveTo(w / 2, h * 0.08); c.lineTo(w * 0.9, h * 0.68); c.lineTo(w * 0.1, h * 0.68); c.fill()
    words(c, 'CITGO', w / 2, h * 0.84, h * 0.2, font, '#1F2F4F')
  }))
  box(at(-20, 152, 50), 5, 100, 5, ROOF)
  for (const [x, y, h] of [[-185, 90, 150], [-80, -55, 150], [85, -55, 150], [215, 110, 150], [xy(-32, 45)[0], xy(-32, 45)[1], 135], [xy(26, 185)[0], xy(26, 185)[1], 140]] as const) {
    box(V(x, y, h / 2 + 20), 3, h - 40, 3, ROOF); box(V(x, y, h), 30, 16, 4, '#1F2A26')
  }
}

/** The ballpark: mown grass, dirt and warning track, two decks of stands, a scoreboard and light towers. */
function stadium(park: Park, font: string, club: string) {
  const g = new THREE.Group(), e = edge(park)
  g.add(flat([...e.fence.map(p => out(p, 150)), ...e.foul.map(p => out(p, 150))], C_HEX.line, -1))
  g.add(flat(e.all, C_HEX.orangeBorder, 0))                                   // the dirt shows as the warning track
  const inner = e.all.map(p => out(p, -15))
  g.add(flat(inner, C_HEX.good, 0.3, 0.78))
  // mowing stripes: bands running out from home, clipped to the grass inside the fence
  for (let a = -45; a < 45; a += 10) {
    const far = (d: number) => fenceAt(park, d) - 16
    g.add(flat([[0, 0], ...Array.from({ length: 6 }, (_, i): XY => { const d = a + i, r = far(d); return [r * Math.sin((d * Math.PI) / 180), r * Math.cos((d * Math.PI) / 180)] })], C_HEX.goodText, 0.5, 0.45))
  }
  g.add(flat([...arc(0, 60.5, 95, -68, 68), [0, -10]], C_HEX.orangeBorder, 0.8))
  g.add(flat([[0, 16], [48, 64], [0, 112], [-48, 64]], C_HEX.good, 1))
  g.add(flat(arc(0, 60.5, 9, 0, 360), C_HEX.orangeBorder, 1.3))
  g.add(flat(arc(0, 0, 15, 0, 360), C_HEX.orangeBorder, 1.3))
  g.add(walls(park, C_HEX.goodText, C_HEX.yellow))
  bases(g, C_HEX.card); fieldLines(g, e)
  if (park.teamId === 111) { fenway(g, e, park, font); return g }
  // decks: round foul ground (two tiers), and bleachers beyond the fence with a gap in center for the hitter's background
  const foul: XY[] = [e.right, ...e.foul, e.left]
  g.add(tier(foul, 6, 8, 62, 36, C_HEX.lineStrong, club))
  g.add(tier(foul.slice(1, -1), 56, 46, 100, 84, C_HEX.stone, club, 36))
  const own = FEATURES[park.teamId] ?? { items: [] }
  const seated = (p: XY) => { const d = (Math.atan2(p[0], p[1]) * 180) / Math.PI; return Math.abs(d) > 7 && !(own.open ?? []).some(([from, to]) => d >= from && d <= to) }
  let run: XY[] = []
  for (const p of [...resample(e.fence, 10), [0, 0] as XY]) {
    if (p[1] > 0 && seated(p)) { run.push(p); continue }
    if (run.length > 2) {
      const low = Math.max(...run.map(q => wallAt(park.teamId, degOf(q)))) + 2
      g.add(tier(run, 6, low, 62, Math.max(38, low + 24), C_HEX.lineStrong, club))
    }
    run = []
  }
  const paint = (color: string, text: string) => {
    const c = document.createElement('canvas')
    c.width = 512; c.height = 154
    const x = c.getContext('2d')!
    x.fillStyle = color; x.fillRect(0, 0, 512, 154)
    x.fillStyle = C_HEX.card; x.textAlign = 'center'; x.textBaseline = 'middle'
    let size = 90
    do { x.font = `800 ${size--}px ${font}` } while (x.measureText(text).width > 470)
    x.fillText(text, 256, 80)
    return new THREE.CanvasTexture(c)
  }
  g.add(buildFeatures(own.items, d => fenceAt(park, d), V, paint))
  if (own.frieze) {
    // Yankee Stadium's scalloped white frieze, standing on the back of the top deck
    // only down the two lines: behind home it would hang across the view
    const all = resample(foul.slice(1, -1), 7).filter(p => p[1] > 45)
    for (const run of [all.filter(p => p[0] > 0), all.filter(p => p[0] < 0)]) {
      const pts = run.map(p => out(p, 100))
      g.add(ribbon(pts.map((p, i) => V(...p, i % 2 ? 93 : 97)), pts.map(p => V(...p, 104)), C_HEX.card))
      g.add(line(pts.map(p => V(...p, 104)), C_HEX.mute))
    }
  }
  // scoreboard behind center
  const top = fenceAt(park, 0) + 70
  const board = document.createElement('canvas')
  board.width = 512; board.height = 192
  const c = board.getContext('2d')!
  c.fillStyle = club; c.fillRect(0, 0, 512, 192)
  c.fillStyle = C_HEX.card; c.textAlign = 'center'; c.textBaseline = 'middle'
  let size = 56
  do { c.font = `800 ${size--}px ${font}` } while (c.measureText(park.name!).width > 470)
  c.fillText(park.name!, 256, 96)
  const face = new THREE.Mesh(new THREE.PlaneGeometry(150, 56), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(board), side: THREE.DoubleSide }))
  face.position.copy(V(0, top, 68))
  if (!own.items.some(f => f.k === 'sign' || f.k === 'arch' || f.k === 'box')) {
    g.add(face)
    for (const x of [-55, 55]) { const post = new THREE.Mesh(new THREE.BoxGeometry(6, 40, 6), basic(C_HEX.stone)); post.position.copy(V(x, top + 3, 20)); g.add(post) }
  }
  // light towers
  for (const p of [out([e.left[0] * 0.55, fenceAt(park, -28) * 0.9], 88), out([e.right[0] * 0.55, fenceAt(park, 28) * 0.9], 88)] as XY[]) {
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 2.5, 140, 6), basic(C_HEX.mute))
    mast.position.copy(V(...p, 70)); g.add(mast)
    const lamps = new THREE.Mesh(new THREE.BoxGeometry(30, 14, 5), basic(C_HEX.body))
    lamps.position.copy(V(...p, 146)); lamps.lookAt(V(0, 140, 40)); g.add(lamps)
  }
  return g
}

function ground(park: Park, font: string, look: Look, club: string) {
  const g = look === 'stadium' ? stadium(park, font, club) : clean(park)
  // The numbers are published distances, not read off the drawn line.
  for (const [deg, feet] of park.labels) {
    const d = fenceAt(park, deg) + (look === 'stadium' ? -26 : 24), a = (deg * Math.PI) / 180, s = label(String(feet), font)
    s.position.copy(V(d * Math.sin(a), d * Math.cos(a), 20)); g.add(s)
  }
  return g
}

function flights(balls: Flight[]) {
  const g = new THREE.Group()
  for (const b of balls) {
    const d = Math.hypot(b.x, b.y)
    // A plain parabola: its top is distance × tan(launch angle) / 4. Steep pop-ups are held at 60 degrees so they stay on screen.
    const apex = b.ground || b.angle == null || b.angle <= 0 ? 0 : (d * Math.tan((Math.min(60, b.angle) * Math.PI) / 180)) / 4
    const pts = Array.from({ length: 25 }, (_, i) => { const t = i / 24; return V(b.x * t, b.y * t, 2 + 4 * apex * t * (1 - t)) })
    const color = b.hit ? C_HEX.orange : C_HEX.body, opacity = b.dim ? 0.06 : b.hit ? 0.9 : 0.4
    g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color, transparent: true, opacity })))
    const dot = new THREE.Mesh(new THREE.SphereGeometry(3.6, 10, 8), new THREE.MeshBasicMaterial({ color: b.hit ? C_HEX.orange : C_HEX.body, transparent: true, opacity: b.dim ? 0.1 : 1 }))
    dot.position.copy(pts[24]); g.add(dot)
  }
  return g
}

const free = (o: THREE.Object3D) => o.traverse(c => {
  const m = c as THREE.Mesh
  m.geometry?.dispose()
  for (const mat of [m.material].flat()) if (mat) { (mat as THREE.SpriteMaterial).map?.dispose(); mat.dispose() }
})

export default function ParkScene({ park, balls }: { park: Park; balls: Flight[] }) {
  const host = useRef<HTMLDivElement>(null)
  const live = useRef<{ scene: THREE.Scene; camera: THREE.PerspectiveCamera; controls: OrbitControls; draw: () => void } | null>(null)
  const [view, setView] = useState<View>('home'), [look, setLook] = useState<Look>('clean'), [failed, setFailed] = useState(false), [shown, setShown] = useState(true)

  useEffect(() => {
    const el = host.current
    if (!el) return
    let renderer: THREE.WebGLRenderer
    try { renderer = new THREE.WebGLRenderer({ antialias: true }) } catch { setFailed(true); return }
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio)); el.appendChild(renderer.domElement)
    const scene = new THREE.Scene(); scene.background = new THREE.Color(C_HEX.cream)
    const camera = new THREE.PerspectiveCamera(48, 1, 1, 3000)
    const controls = new OrbitControls(camera, renderer.domElement)
    controls.enableZoom = false; controls.enablePan = false; controls.maxPolarAngle = Math.PI / 2.05
    const draw = () => renderer.render(scene, camera)
    controls.addEventListener('change', draw)
    const size = () => { const w = el.clientWidth, h = el.clientHeight; renderer.setSize(w, h); camera.aspect = w / h; camera.fov = w < 600 ? 66 : 48; camera.updateProjectionMatrix(); draw() }
    const ro = new ResizeObserver(size); ro.observe(el)
    live.current = { scene, camera, controls, draw }
    return () => { ro.disconnect(); controls.dispose(); free(scene); renderer.dispose(); renderer.domElement.remove(); live.current = null }
  }, [])

  useEffect(() => {
    const s = live.current
    if (!s) return
    const g = new THREE.Group()
    const club = MLB_TEAMS.find(t => t.id === park.teamId)?.primary_color ?? C_HEX.body
    g.add(ground(park, getComputedStyle(host.current!).fontFamily, look, club), flights(shown ? balls : []))
    s.scene.add(g); s.draw()
    return () => { s.scene.remove(g); free(g) }
  }, [park, balls, look, shown])

  useEffect(() => {
    const s = live.current
    if (!s) return
    s.camera.position.set(...CAMERA[look][view]); s.controls.target.set(0, 0, view === 'top' ? -170 : -190); s.controls.update(); s.draw()
  }, [view, look])

  return (
    <div>
      <div className="st-togs"><div className="ov-seg" role="group" aria-label="Model">{([['clean', 'Clean'], ['stadium', 'Stadium']] as const).map(([k, l]) => <button key={k} type="button" aria-pressed={look === k} onClick={() => setLook(k)}>{l}</button>)}</div>
      <div className="ov-seg" role="group" aria-label="Camera">{VIEWS.map(([k, l]) => <button key={k} type="button" aria-pressed={view === k} onClick={() => setView(k)}>{l}</button>)}</div>
      <div className="ov-seg" role="group" aria-label="Balls"><button type="button" aria-pressed={shown} onClick={() => setShown(!shown)}>Balls {shown ? 'on' : 'off'}</button></div></div>
      {failed ? <p className="ov-empty">This browser cannot draw 3D. Use the flat view.</p> : <div ref={host} className="st-park" role="img" aria-label={`${park.name} with his balls in play. Drag to turn.`} />}
    </div>
  )
}
