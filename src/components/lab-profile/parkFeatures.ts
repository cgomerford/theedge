// src/components/lab-profile/parkFeatures.ts
//
// Each park's signature sights, hand-drawn from simple shapes for the Stadium look. These are likenesses, not the real architecture:
// sizes and places are by eye. Wall heights are not here: see lib/lab-profile/park-walls.ts.
import * as THREE from 'three'
import { C_HEX } from '@/components/team/ui'

/** Angles are degrees from straight center (negative = left field). `back` is feet beyond the fence, `up` is feet off the ground. */
export type Feature =
  | { k: 'box'; at: number; back: number; w: number; h: number; d?: number; up?: number; color: string; windows?: number }
  | { k: 'sign'; at: number; back: number; up: number; text: string; color: string; w?: number }
  | { k: 'water'; from: number; to: number; near: number; far: number }
  | { k: 'pool'; at: number; back: number; w: number; fountains?: number }
  | { k: 'trees'; at: number; back: number; n: number }
  | { k: 'rocks'; at: number; back: number }
  | { k: 'arches'; back: number; h: number; color: string; n: number }
  | { k: 'arch'; back: number }
  | { k: 'apple' | 'bell'; at: number; back: number }
  | { k: 'pinwheels' | 'train'; from: number; back: number; up: number }

const BRICK = '#9E5A45', GREEN = '#2F5D46', WATER = '#8DBBE0', STEEL = '#8C8F94', NAVY = '#1F2F4F'

/** Walls that are not the usual dark green, by MLB team id. */
export const WALL_COLORS: Record<number, [number, number, string][]> = { 134: [[16, 45, NAVY]], 137: [[14, 45, BRICK]], 144: [[16, 45, BRICK]] }

/** By MLB team id. `open` is a stretch with no outfield seats drawn, so what is behind it can be seen. */
export const FEATURES: Record<number, { items: Feature[]; open?: [number, number][]; frieze?: boolean }> = {
  108: { items: [{ k: 'rocks', at: -15, back: 80 }, { k: 'sign', at: -40, back: 90, up: 75, text: 'BIG A', color: '#BA0021', w: 50 }] },
  109: { items: [{ k: 'pool', at: 26, back: 30, w: 60 }, { k: 'arches', back: 130, h: 190, color: STEEL, n: 3 }] },
  110: { items: [{ k: 'box', at: 34, back: 150, w: 330, h: 95, d: 30, color: BRICK, windows: 5 }, ] },
  111: { items: [{ k: 'sign', at: -28, back: -3, up: 14, text: 'GREEN MONSTER', color: GREEN, w: 110 }, { k: 'sign', at: 4, back: 110, up: 110, text: 'CITGO', color: '#D4233B', w: 55 }], open: [[-45, -10]] },
  112: { items: [{ k: 'box', at: 0, back: 90, w: 110, h: 55, up: 40, color: GREEN }, { k: 'sign', at: 0, back: 72, up: 80, text: 'WRIGLEY FIELD', color: '#B3282D', w: 100 }] },
  113: { items: [{ k: 'water', from: -10, to: 45, near: 190, far: 420 }, { k: 'box', at: 10, back: 95, w: 90, h: 24, color: C_HEX.card, windows: 1 }, { k: 'box', at: 6, back: 95, w: 9, h: 90, color: STEEL }, { k: 'box', at: 14, back: 95, w: 9, h: 90, color: STEEL }] },
  114: { items: [{ k: 'box', at: -28, back: 130, w: 130, h: 70, color: NAVY, windows: 3 }] },
  115: { items: [{ k: 'trees', at: 8, back: 70, n: 16 }, { k: 'pool', at: 8, back: 35, w: 55, fountains: 6 }] },
  116: { items: [{ k: 'pool', at: 0, back: 40, w: 45, fountains: 9 }, { k: 'sign', at: -28, back: 100, up: 70, text: 'TIGERS', color: NAVY, w: 80 }] },
  117: { items: [{ k: 'box', at: -32, back: 20, w: 120, h: 55, d: 22, color: BRICK, windows: 2 }, { k: 'train', from: -36, back: 24, up: 60 }], open: [[-45, -20]] },
  118: { items: [{ k: 'pool', at: 24, back: 45, w: 150, fountains: 14 }, { k: 'sign', at: 0, back: 100, up: 75, text: 'ROYALS', color: '#174885', w: 75 }] },
  119: { items: [{ k: 'sign', at: -24, back: 100, up: 70, text: 'DODGERS', color: '#005A9C', w: 80 }, { k: 'sign', at: 24, back: 100, up: 70, text: 'DODGERS', color: '#005A9C', w: 80 }, { k: 'trees', at: 0, back: 150, n: 18 }] },
  120: { items: [{ k: 'sign', at: 28, back: 95, up: 75, text: 'NATIONALS', color: '#AB0003', w: 90 }, { k: 'box', at: -30, back: 130, w: 120, h: 75, color: STEEL, windows: 4 }] },
  121: { items: [{ k: 'apple', at: 4, back: 40 }, { k: 'box', at: -36, back: 110, w: 90, h: 70, color: NAVY, windows: 2 }, { k: 'sign', at: -36, back: 100, up: 90, text: 'CITI FIELD', color: '#002D72', w: 80 }] },
  133: { items: [{ k: 'trees', at: 0, back: 80, n: 20 }, { k: 'sign', at: 0, back: 40, up: 35, text: 'SACRAMENTO', color: GREEN, w: 90 }], open: [[-45, 45]] },
  134: { items: [{ k: 'water', from: -5, to: 45, near: 170, far: 400 }, { k: 'box', at: 14, back: 230, w: 420, h: 9, d: 16, up: 26, color: '#E8B93C' }, { k: 'arches', back: 232, h: 60, color: '#E8B93C', n: 2 }], open: [[16, 45]] },
  135: { items: [{ k: 'box', at: -44, back: 14, w: 46, h: 80, d: 90, color: BRICK, windows: 5 }], open: [[-45, -36]] },
  136: { items: [{ k: 'arches', back: 170, h: 120, color: STEEL, n: 3 }, { k: 'sign', at: -22, back: 100, up: 80, text: 'MARINERS', color: '#0C2C56', w: 90 }] },
  137: { items: [{ k: 'water', from: 5, to: 75, near: 70, far: 330 }, { k: 'sign', at: 30, back: -2, up: 6, text: 'ARCADE', color: BRICK, w: 45 }], open: [[14, 45]] },
  138: { items: [{ k: 'arch', back: 330 }, { k: 'box', at: -30, back: 200, w: 60, h: 120, color: BRICK, windows: 6 }, { k: 'box', at: 26, back: 220, w: 70, h: 150, color: STEEL, windows: 7 }] },
  139: { items: [{ k: 'arches', back: 60, h: 235, color: C_HEX.stone, n: 6 }, { k: 'sign', at: 0, back: 100, up: 75, text: 'TROPICANA', color: '#092C5C', w: 90 }] },
  140: { items: [{ k: 'arches', back: 60, h: 210, color: STEEL, n: 5 }, { k: 'box', at: -30, back: 120, w: 140, h: 75, color: BRICK, windows: 3 }] },
  141: { items: [{ k: 'box', at: 0, back: 85, w: 240, h: 95, d: 30, color: STEEL, windows: 6 }, { k: 'arches', back: 120, h: 200, color: C_HEX.stone, n: 3 }] },
  142: { items: [{ k: 'sign', at: 0, back: 95, up: 80, text: 'MINNIE + PAUL', color: '#002B5C', w: 110 }, { k: 'trees', at: 0, back: 62, n: 10 }] },
  143: { items: [{ k: 'bell', at: 22, back: 80 }] },
  144: { items: [{ k: 'box', at: 36, back: 85, w: 130, h: 55, color: BRICK, windows: 3 }, { k: 'sign', at: 36, back: 66, up: 70, text: 'CHOP HOUSE', color: '#CE1141', w: 90 }, { k: 'trees', at: -5, back: 70, n: 12 }] },
  145: { items: [{ k: 'pinwheels', from: -12, back: 80, up: 80 }] },
  146: { items: [{ k: 'arches', back: 140, h: 170, color: C_HEX.stone, n: 4 }, { k: 'sign', at: 0, back: 95, up: 70, text: 'MARLINS', color: '#00A3E0', w: 85 }] },
  147: { frieze: true, items: [{ k: 'sign', at: 0, back: 100, up: 80, text: 'YANKEE STADIUM', color: '#0C2340', w: 130 }, { k: 'box', at: 0, back: 30, w: 80, h: 10, color: NAVY }] },
  158: { items: [{ k: 'arches', back: 80, h: 180, color: GREEN, n: 4 }, { k: 'box', at: -44, back: 75, w: 16, h: 70, color: '#E8B93C' }, { k: 'sign', at: -40, back: 60, up: 75, text: 'BREWERS', color: NAVY, w: 70 }] },
}

type Place = (deg: number, back: number, up: number) => THREE.Vector3
export type Painter = (color: string, text: string) => THREE.CanvasTexture

const solid = (color: string, opacity = 1) => new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: opacity < 1, opacity })
const shade = (color: string, f: number) => `#${new THREE.Color(color).multiplyScalar(f).getHexString()}`
const stroke = (pts: THREE.Vector3[], color: string, r: number) => new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, r, 6), solid(color))

/** A block that faces home plate, with a darker side and optional rows of windows. */
function block(at: THREE.Vector3, w: number, h: number, d: number, color: string, windows = 0) {
  const g = new THREE.Group()
  const faces = [shade(color, 0.75), shade(color, 0.75), shade(color, 1.15), shade(color, 0.6), color, shade(color, 0.85)].map(c => solid(c))
  g.add(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), faces))
  for (let i = 0; i < windows; i++) {
    const row = new THREE.Mesh(new THREE.BoxGeometry(w * 0.9, (h / (windows + 1)) * 0.28, d + 1), solid(C_HEX.sand))
    row.position.y = -h / 2 + ((i + 1) * h) / (windows + 1); g.add(row)
  }
  g.position.copy(at); g.lookAt(0, at.y, -140)
  return g
}

export function buildFeatures(items: Feature[], fence: (deg: number) => number, xy: (x: number, y: number, up: number) => THREE.Vector3, paint: Painter) {
  const g = new THREE.Group()
  const place: Place = (deg, back, up) => { const r = fence(deg) + back, a = (deg * Math.PI) / 180; return xy(r * Math.sin(a), r * Math.cos(a), up) }
  const span = (from: number, to: number, back: number, up: number) => Array.from({ length: 25 }, (_, i) => place(from + ((to - from) * i) / 24, back, up))
  const band = (a: THREE.Vector3[], b: THREE.Vector3[], color: string, opacity = 1) => {
    const v: number[] = []
    for (let i = 0; i < a.length - 1; i++) for (const p of [a[i], a[i + 1], b[i + 1], a[i], b[i + 1], b[i]]) v.push(p.x, p.y, p.z)
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(v, 3))
    g.add(new THREE.Mesh(geo, solid(color, opacity)))
  }
  const ball = (p: THREE.Vector3, r: number, color: string) => { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), solid(color)); m.position.copy(p); g.add(m) }

  for (const f of items) {
    if (f.k === 'box') {
      g.add(block(place(f.at, f.back, (f.up ?? 0) + f.h / 2), f.w, f.h, f.d ?? 26, f.color, f.windows))
    } else if (f.k === 'sign') {
      const w = f.w ?? 80
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w * 0.3), new THREE.MeshBasicMaterial({ map: paint(f.color, f.text), side: THREE.DoubleSide }))
      m.position.copy(place(f.at, f.back, f.up)); m.lookAt(0, f.up, -140); g.add(m)
      if (f.up > 30 && f.back > 0) g.add(block(place(f.at, f.back + 2, (f.up - w * 0.15) / 2), 5, f.up - w * 0.15, 5, STEEL))
    } else if (f.k === 'water') {
      band(span(f.from, f.to, f.near, -0.5), span(f.from, f.to, f.far, -0.5), WATER)
    } else if (f.k === 'pool') {
      g.add(block(place(f.at, f.back, 41), f.w, 4, 28, WATER))
      g.add(block(place(f.at, f.back, 20), f.w, 40, 24, C_HEX.lineStrong))
      for (let i = 0; i < (f.fountains ?? 0); i++) {
        const deg = f.at + (((i + 0.5) / f.fountains! - 0.5) * f.w * 57.3) / (fence(f.at) + f.back), h = 16 + (i % 3) * 7
        g.add(stroke([place(deg, f.back, 43), place(deg, f.back, 43 + h)], WATER, 1.1)); ball(place(deg, f.back, 43 + h), 2.6, C_HEX.blueTint)
      }
    } else if (f.k === 'trees' || f.k === 'rocks') {
      const n = f.k === 'trees' ? f.n : 14
      for (let i = 0; i < n; i++) {
        const row = i % 3, deg = f.at + ((i / n - 0.5) * (f.k === 'trees' ? 30 : 13)), back = f.back + row * 13
        if (f.k === 'trees') { const c = new THREE.Mesh(new THREE.ConeGeometry(8, 30 + row * 6, 7), solid(i % 2 ? GREEN : shade(GREEN, 1.35))); c.position.copy(place(deg, back, 40 + row * 4)); g.add(c) }
        else ball(place(deg, back, 34 + row * 10), 13 - row * 2, i % 2 ? '#B89B78' : '#9C8264')
      }
    } else if (f.k === 'arches') {
      for (let i = 0; i < f.n; i++) {
        const back = f.back + i * 34
        g.add(stroke(Array.from({ length: 21 }, (_, k) => { const t = k / 20; return place(-42 + 84 * t, back, 30 + (f.h - i * 16 - 30) * Math.sin(Math.PI * t)) }), f.color, 2.6))
      }
    } else if (f.k === 'arch') {
      const d = fence(0) + f.back
      g.add(stroke(Array.from({ length: 31 }, (_, k) => { const t = k / 30, x = -150 + 300 * t; return xy(x, d, 290 * (1 - (2 * t - 1) ** 2) ** 0.8) }), STEEL, 6))
    } else if (f.k === 'apple') {
      g.add(block(place(f.at, f.back, 22), 26, 44, 22, '#222F45'))
      ball(place(f.at, f.back, 58), 15, '#C8202F'); g.add(stroke([place(f.at, f.back, 72), place(f.at + 1, f.back, 82)], GREEN, 1.4))
    } else if (f.k === 'bell') {
      for (const s of [-1.6, 1.6]) g.add(block(place(f.at + s, f.back, 40), 4, 80, 4, STEEL))
      const bell = new THREE.Mesh(new THREE.LatheGeometry([[1, 30], [8, 28], [11, 22], [12, 12], [17, 3], [19, 0]].map(([x, y]) => new THREE.Vector2(x, y)), 16), solid('#B9852F'))
      bell.position.copy(place(f.at, f.back, 48)); g.add(bell)
    } else if (f.k === 'pinwheels') {
      g.add(block(place(0, f.back + 4, f.up - 18), 170, 30, 8, NAVY))
      for (let i = 0; i < 7; i++) {
        const deg = f.from + i * 4, at = place(deg, f.back, f.up + 14), color = ['#D4233B', '#F2B134', '#2E8B57', '#3F7CC4'][i % 4]
        for (let s = 0; s < 8; s++) { const a = (s * Math.PI) / 4; g.add(stroke([at, at.clone().add(new THREE.Vector3(Math.cos(a) * 9, Math.sin(a) * 9, 0))], color, 1)) }
        ball(at, 2.5, C_HEX.ink)
      }
    } else if (f.k === 'train') {
      g.add(stroke(span(f.from - 6, f.from + 14, f.back, f.up), C_HEX.ink, 1))
      for (const [i, color] of ['#C8501E', C_HEX.ink, NAVY].entries()) g.add(block(place(f.from + i * 4, f.back, f.up + 9), 20, i ? 12 : 17, 10, color))
    }
  }
  return g
}
