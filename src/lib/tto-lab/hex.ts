// src/lib/tto-lab/hex.ts
//
// Geometry of the strikeout / walk / home run triangle and its hexagon heat map. A hitter's position is his K, BB and HR counts as shares of the three (a barycentric point);
// each hexagon's value is the distance-weighted average of the hitters within RAD, so a patch of the triangle shows what hitters who live there look like. Hexagons with too little weight
// are returned as `empty` (outlined only), which keeps the empty home-run corner visible instead of painting it with a guess.

export type Pt = [number, number]
export const W = 440, H = 400
export const A: Pt = [220, 28], B: Pt = [34, 356], C: Pt = [406, 356] // strikeouts (top), walks (bottom left), home runs (bottom right)
// Small hexagons (R) read each hitter's neighbourhood over a wider radius (RAD, in the same units as the triangle), so the painted area reaches further toward the edges and corners
export const R = 4.5
const DX = R * Math.sqrt(3), DY = R * 1.5, RAD = 25, MIN_WEIGHT = 0.6

export const toXY = (s: [number, number, number]): Pt => [s[0] * A[0] + s[1] * B[0] + s[2] * C[0], s[0] * A[1] + s[1] * B[1] + s[2] * C[1]]

const D0 = (B[1] - C[1]) * (A[0] - C[0]) + (C[0] - B[0]) * (A[1] - C[1])
export function inTriangle(x: number, y: number): boolean {
  const l1 = ((B[1] - C[1]) * (x - C[0]) + (C[0] - B[0]) * (y - C[1])) / D0, l2 = ((C[1] - A[1]) * (x - C[0]) + (A[0] - C[0]) * (y - C[1])) / D0
  return l1 > -0.02 && l2 > -0.02 && 1 - l1 - l2 > -0.02
}

export type Cell = { cx: number; cy: number; v: number; w: number; n: number }
export const GRID: Pt[] = (() => {
  const g: Pt[] = []
  for (let row = 0; ; row++) {
    const cy = A[1] - 4 + row * DY
    if (cy > B[1] + 8) break
    for (let c = 0; ; c++) {
      const cx = B[0] - 14 + c * DX + (row % 2 ? DX / 2 : 0)
      if (cx > C[0] + 14) break
      g.push([cx, cy])
    }
  }
  return g
})()

/** `dots` = positions with the value to smooth. n counts hitters inside the hexagon itself (for the hover sample). */
export function hexCells(dots: { xy: Pt; v: number }[]): { cells: Cell[]; empty: Pt[] } {
  const cells: Cell[] = [], empty: Pt[] = []
  for (const [cx, cy] of GRID) {
    let w = 0, sv = 0, n = 0
    for (const d of dots) {
      const dist = Math.hypot(d.xy[0] - cx, d.xy[1] - cy)
      if (dist < RAD) { const k = 1 - dist / RAD; w += k; sv += k * d.v; if (dist < 8.4) n++ }
    }
    if (w >= MIN_WEIGHT) cells.push({ cx, cy, v: sv / w, w, n })
    else if (inTriangle(cx, cy)) empty.push([cx, cy])
  }
  return { cells, empty }
}

export const hexPoints = (cx: number, cy: number, r: number): string =>
  [0, 1, 2, 3, 4, 5].map(i => { const a = (Math.PI / 180) * (60 * i - 30); return `${(cx + r * Math.cos(a)).toFixed(1)},${(cy + r * Math.sin(a)).toFixed(1)}` }).join(' ')

export const BLUE: [number, number, number] = [47, 111, 181], RED: [number, number, number] = [212, 83, 59], MID: [number, number, number] = [239, 233, 220]
/** t in -1..1 (below / above the baseline) to a colour: blue to cream to red */
export function heat(t: number): string {
  const to = t >= 0 ? RED : BLUE, k = Math.min(1, Math.abs(t))
  return `rgb(${MID.map((v, i) => Math.round(v + (to[i] - v) * k)).join(',')})`
}
