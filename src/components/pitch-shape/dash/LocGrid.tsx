'use client'

// src/components/pitch-shape/dash/LocGrid.tsx
//
// Where league pitches of the selected shape cross the plate, drawn the way Baseball Savant draws a pitch location chart (George, 2026-12-10, with a Savant screenshot):
// a density "blob" in stepped contour bands, blue at the thin edge through white to red at the densest spot, nothing drawn where pitches are rare, a dashed rulebook zone
// and home plate below it. The zone splits (above, below, inside, away) sit at the edges, and the in-zone line is written under the plate.
//
// The frame is the BATTER's (inside to the hitter on the left), because that is how pitch_shape_locations stores it: hitters of both sides are folded into inside / away,
// so a catcher's-view plot with a fixed left and right could not be drawn honestly from this table.
// Method: the 24 x 28 counts (one cell is about 2 in) are blurred with a Gaussian of SIGMA cells, drawn at UP x the resolution with bilinear interpolation, then cut into
// BANDS equal steps between FLOOR and the peak (the colour is a share of the peak, not a rate). Only the picture is smoothed: the shares written on it and the tap readout
// use the raw counts. Plain data in from dashCharts.locSummary.
import { useEffect, useMemo, useRef, useState } from 'react'
import { C } from '@/components/team/ui'
import { HEAT_GRADIENT_CSS, heatColors } from '@/components/pitch-shape/heatGrid'
import { LOC_COLS, LOC_ROWS, ZONE_COL0, ZONE_COL1, ZONE_ROW0, ZONE_ROW1 } from '@/lib/pitch-shape/location'

const hex = (h: string) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16))
/** canvas cannot read CSS variables: turn a C token (var(--x9-…, #hex)) into the colour live on this element, so dark mode draws right */
const live = (el: Element, v: string) => { const m = v.match(/^var\((--[\w-]+),\s*([^)]+)\)$/); return m ? getComputedStyle(el).getPropertyValue(m[1]).trim() || m[2] : v }
const pc = (v: number) => `${Math.round(100 * v)}%`

/** Gaussian blur width in grid cells (about 2 in each), drawing resolution, number of contour bands, and the share of the peak below which nothing is drawn */
export const SIGMA = 1.15
/** the picture is drawn at the screen's real pixel size (times the device ratio), so contours stay sharp; UP is the fallback before the box is measured */
const UP = 12
const BANDS = heatColors(false).length
const FLOOR = 0.1
/** extra rows under the grid for home plate */
const PLATE_ROWS = 5

/** the grid blurred with a separable Gaussian; the edges renormalise so a pitch near the border is not lost */
function smooth(grid: number[]): number[] {
  const r = Math.ceil(3 * SIGMA), k: number[] = []
  for (let i = -r; i <= r; i++) k.push(Math.exp(-(i * i) / (2 * SIGMA * SIGMA)))
  const ksum = k.reduce((t, v) => t + v, 0)   // outside the stored grid counts as empty, so the picture closes at the edge instead of being cut flat
  const pass = (src: number[], dx: number, dy: number) => {
    const out = new Array(src.length).fill(0)
    for (let z = 0; z < LOC_ROWS; z++) for (let x = 0; x < LOC_COLS; x++) {
      let s = 0
      for (let i = -r; i <= r; i++) {
        const xx = x + i * dx, zz = z + i * dy
        if (xx < 0 || zz < 0 || xx >= LOC_COLS || zz >= LOC_ROWS) continue
        s += src[zz * LOC_COLS + xx] * k[i + r]
      }
      out[z * LOC_COLS + x] = s / ksum
    }
    return out
  }
  return pass(pass(grid, 1, 0), 0, 1)
}

/** bilinear read of a cell-centred grid at a fractional position (x, z in cells); cells outside the grid read 0, so the edge slopes to empty over one cell */
function bilinear(g: number[], x: number, z: number) {
  if (x < -1 || z < -1 || x > LOC_COLS || z > LOC_ROWS) return 0
  const at = (cx: number, cz: number) => (cx < 0 || cz < 0 || cx >= LOC_COLS || cz >= LOC_ROWS ? 0 : g[cz * LOC_COLS + cx])
  const x0 = Math.floor(x), z0 = Math.floor(z), fx = x - x0, fz = z - z0
  return (at(x0, z0) * (1 - fx) + at(x0 + 1, z0) * fx) * (1 - fz) + (at(x0, z0 + 1) * (1 - fx) + at(x0 + 1, z0 + 1) * fx) * fz
}

/** the part of the grid worth drawing, in cells: the blob (above the floor), the rulebook zone with room for its labels, and home plate; the empty margin is cropped */
type View = { x0: number; x1: number; y0: number; y1: number; plate: number }
function viewOf(grid: number[]): View {
  const sm = smooth(grid), top = Math.max(...sm)
  const x0 = -1.5, x1 = LOC_COLS + 1.5
  let y0 = LOC_ROWS - 1 - ZONE_ROW1 - 4, y1 = LOC_ROWS - ZONE_ROW0 + 4
  if (top > 0) for (let z = 0; z < LOC_ROWS; z++) for (let x = 0; x < LOC_COLS; x++) {
    if (sm[z * LOC_COLS + x] / top < FLOOR) continue
    const row = LOC_ROWS - 1 - z
    y0 = Math.min(y0, row - 2); y1 = Math.max(y1, row + 3)
  }
  // home plate sits just under whatever is drawn, so there is no empty gap before it
  const plate = y1 + 0.2
  return { x0, x1, y0, y1: plate + 3.4, plate }
}

export type ZoneSplits = { inZone: number; upper: number; lower: number; above: number; below: number; inside: number; away: number }

const ROWS_ALL = LOC_ROWS + PLATE_ROWS
/** a grid position (x across in cells from the left, z up in cells from the bottom of the grid) as a % of the drawing */

export default function LocGrid({ grid, label, zones, n, hideLine }: { hideLine?: boolean; grid: number[]; /** kept for callers; the picture scales to its own peak */ max?: number; label: string; zones?: ZoneSplits; n?: number }) {
  const cv = useRef<HTMLCanvasElement>(null)
  const [tip, setTip] = useState<{ x: number; z: number } | null>(null)
  const V = useMemo(() => viewOf(grid), [grid])
  const vx = (x: number) => ((x - V.x0) / (V.x1 - V.x0)) * 100
  const vy = (y: number) => ((y - V.y0) / (V.y1 - V.y0)) * 100
  const [size, setSize] = useState(0)
  useEffect(() => {
    const c = cv.current
    if (!c) return
    const ro = new ResizeObserver(() => setSize(Math.round(c.clientWidth)))
    ro.observe(c); setSize(Math.round(c.clientWidth))
    return () => ro.disconnect()
  }, [])
  useEffect(() => {
    const c = cv.current
    if (!c) return
    const UP = size > 0 ? Math.max(12, Math.min(48, Math.ceil((size * Math.min(3, window.devicePixelRatio || 1)) / (V.x1 - V.x0)))) : 12
    const W = Math.round((V.x1 - V.x0) * UP), H = Math.round((V.y1 - V.y0) * UP), bandRgb = heatColors().map(hex)
    c.width = W; c.height = H
    const ctx = c.getContext('2d')
    if (!ctx) return
    const sm = smooth(grid), top = Math.max(...sm)
    const img = ctx.createImageData(W, H)
    for (let yy = 0; yy < H; yy++) for (let xx = 0; xx < W; xx++) {
      const x = (xx + 0.5) / UP + V.x0 - 0.5, z = LOC_ROWS - 1 - ((yy + 0.5) / UP + V.y0 - 0.5)
      const t = top > 0 ? bilinear(sm, x, z) / top : 0
      if (t < FLOOR) continue
      const rgb = bandRgb[Math.min(BANDS - 1, Math.floor(((t - FLOOR) / (1 - FLOOR)) * BANDS))], o = (yy * W + xx) * 4
      img.data[o] = rgb[0]; img.data[o + 1] = rgb[1]; img.data[o + 2] = rgb[2]; img.data[o + 3] = 235
    }
    ctx.putImageData(img, 0, 0)
    // dashed rulebook zone
    const zx0 = (ZONE_COL0 - V.x0) * UP, zx1 = (ZONE_COL1 + 1 - V.x0) * UP, zy0 = (LOC_ROWS - 1 - ZONE_ROW1 - V.y0) * UP, zy1 = (LOC_ROWS - ZONE_ROW0 - V.y0) * UP
    ctx.setLineDash([UP * 0.5, UP * 0.4]); ctx.lineWidth = UP * 0.2; ctx.strokeStyle = live(c, C.ink)
    ctx.strokeRect(zx0, zy0, zx1 - zx0, zy1 - zy0)
    ctx.setLineDash([])
    // home plate (17 in wide, the zone's width), seen from the batter's box, under the grid
    const pTop = (V.plate - V.y0) * UP, pMid = pTop + UP * 1.1, pBot = pTop + UP * 2.2, inset = (zx1 - zx0) * 0.08
    ctx.beginPath(); ctx.moveTo(zx0, pTop); ctx.lineTo(zx1, pTop); ctx.lineTo(zx1 - inset, pMid); ctx.lineTo((zx0 + zx1) / 2, pBot); ctx.lineTo(zx0 + inset, pMid); ctx.closePath()
    ctx.fillStyle = live(c, C.sand); ctx.fill(); ctx.lineWidth = UP * 0.08; ctx.strokeStyle = live(c, C.lineStrong); ctx.stroke()
  }, [grid, size, V])
  const pick = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    setTip({ x: Math.floor(V.x0 + ((e.clientX - r.left) / r.width) * (V.x1 - V.x0)), z: LOC_ROWS - 1 - Math.floor(V.y0 + ((e.clientY - r.top) / r.height) * (V.y1 - V.y0)) })
  }
  const zl = vx(ZONE_COL0), zr = vx(ZONE_COL1 + 1), yTop = LOC_ROWS - 1 - ZONE_ROW1, yBot = LOC_ROWS - ZONE_ROW0, zt = vy(yTop), zb = vy(yBot)
  // the readout matches the colour: the picture is smoothed over about 2 in, so one 2 in cell (often under 1%) says little. Show the share inside the 3 x 3 cells around the spot
  // (about 6 in square) and how busy the spot is next to the busiest one, which is what the colour band encodes
  const total = useMemo(() => grid.reduce((t, v) => t + v, 0), [grid])
  const smooth2 = useMemo(() => smooth(grid), [grid])
  const peak = useMemo(() => Math.max(...smooth2), [smooth2])
  const inGrid = tip && tip.x >= 0 && tip.x < LOC_COLS && tip.z >= 0 && tip.z < LOC_ROWS
  const share = inGrid && tip && total > 0 ? (() => { let t = 0; for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { const xx = tip.x + dx, zz = tip.z + dz; if (xx >= 0 && xx < LOC_COLS && zz >= 0 && zz < LOC_ROWS) t += grid[zz * LOC_COLS + xx] } return t / total })() : null
  const rel = inGrid && tip && peak > 0 ? smooth2[tip.z * LOC_COLS + tip.x] / peak : null
  return (
    <div className="lg">
      <div className="lg-box" onPointerMove={pick} onPointerDown={pick} onPointerLeave={() => setTip(null)}>
        <canvas ref={cv} role="img" aria-label={zones ? `${label}. In the zone ${pc(zones.inZone)} (upper half ${pc(zones.upper)}, lower half ${pc(zones.lower)}); above ${pc(zones.above)}; below ${pc(zones.below)}; inside ${pc(zones.inside)}; away ${pc(zones.away)}.` : label} className="lg-canvas" />
        {zones && (
          <>
            <span className="lg-lab" style={{ left: `${(zl + zr) / 2}%`, top: `${Math.max(4, vy(yTop - 2.5))}%` }}>above <b>{pc(zones.above)}</b></span>
            <span className="lg-lab" style={{ left: `${(zl + zr) / 2}%`, top: `${Math.min(96, vy(yBot + 2.5))}%` }}>below <b>{pc(zones.below)}</b></span>
            <span className="lg-lab col" style={{ left: `${Math.max(7, vx(ZONE_COL0 - 2.6))}%`, top: `${(zt + zb) / 2}%` }}>inside<b>{pc(zones.inside)}</b></span>
            <span className="lg-lab col" style={{ left: `${Math.min(93, vx(ZONE_COL1 + 1 + 2.6))}%`, top: `${(zt + zb) / 2}%` }}>away<b>{pc(zones.away)}</b></span>
          </>
        )}
        {share != null && tip && <span className="lg-tip" style={{ left: `${Math.max(0, vx(tip.x + 0.5))}%`, top: `${vy(LOC_ROWS - 1 - tip.z)}%`, transform: `translate(${vx(tip.x) > 50 ? '-100%' : '0'}, -120%)` }}><b>{(100 * share).toFixed(1)}%</b> of pitches within about 3 in{rel != null && <small>{Math.round(100 * rel)}% as busy as the densest spot</small>}</span>}
      </div>
      {zones && !hideLine && <p className="lg-zline">In the zone <b>{pc(zones.inZone)}</b> · upper half <b>{pc(zones.upper)}</b> · lower half <b>{pc(zones.lower)}</b>{n ? ` · ${n.toLocaleString('en-US')} pitches` : ''}</p>}
      <div className="lg-key" aria-hidden>
        <span>fewer</span><i style={{ background: HEAT_GRADIENT_CSS }} /><span>most pitches</span>
      </div>
      <div className="lg-axis"><span>← inside</span><span>batter’s view</span><span>away →</span></div>
    </div>
  )
}
