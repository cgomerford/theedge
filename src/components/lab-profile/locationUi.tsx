'use client'

// src/components/lab-profile/locationUi.tsx
//
// Shared drawing primitives for the Pitching Lab Location views.
// Coordinates are inches from the middle of the hitter's strike zone, catcher's view;
// SVG y points downward, so vertical position `v` is drawn at `-v`.

import { useEffect, useRef, type ReactNode } from 'react'
import { C } from '@/components/team/ui'
import { HALF_W, type LocPitch } from './locationMath'

export const one = (v: number | null, unit = '') => (v == null ? '-' : `${v.toFixed(1)}${unit}`)
export const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null)

export function Seg<T extends string | number>({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: T
  options: [T, string][]
  onChange: (v: T) => void
}) {
  return (
    <div className="lo-seg" role="group" aria-label={label}>
      {options.map(([k, t]) => (
        <button key={k} type="button" aria-pressed={value === k} onClick={() => onChange(k)}>
          {t}
        </button>
      ))}
    </div>
  )
}

export const ShowMath = ({ children }: { children: ReactNode }) => (
  <details className="lo-math">
    <summary>Show math</summary>
    <div>{children}</div>
  </details>
)

export type ZoneBounds = {
  x0: number
  x1: number
  v0: number
  v1: number
  viewBox: string
}

/**
 * Compute symmetric, aspect-true SVG bounds (in inches) that always include home plate,
 * the strike zone, and EVERY pitch in `points` without clipping or edge-clamping.
 */
export function zoneBounds(
  points: { x: number; v: number }[],
  h: number,
  opts?: { minX?: number; minDown?: number; minUp?: number; pad?: number; cap?: number },
): ZoneBounds {
  const minX = opts?.minX ?? 28
  const minDown = opts?.minDown ?? Math.max(h + 16, 28)
  const minUp = opts?.minUp ?? Math.max(h + 14, 26)
  const pad = opts?.pad ?? 4
  const cap = opts?.cap ?? 58

  let x0 = -minX
  let x1 = minX
  let v0 = -minDown
  let v1 = minUp

  for (const p of points) {
    if (!Number.isFinite(p.x) || !Number.isFinite(p.v)) continue
    const cx = Math.max(-cap, Math.min(cap, p.x))
    const cv = Math.max(-cap, Math.min(cap, p.v))
    if (cx - pad < x0) x0 = cx - pad
    if (cx + pad > x1) x1 = cx + pad
    if (cv - pad < v0) v0 = cv - pad
    if (cv + pad > v1) v1 = cv + pad
  }

  const halfX = Math.ceil(Math.max(Math.abs(x0), Math.abs(x1)))
  x0 = -halfX
  x1 = halfX
  v0 = Math.floor(v0)
  v1 = Math.ceil(v1)

  return {
    x0,
    x1,
    v0,
    v1,
    viewBox: `${x0} ${-v1} ${x1 - x0} ${v1 - v0}`,
  }
}

/** Home plate and the strike zone with its thirds. */
export function ZoneFrame({
  h,
  thirds = true,
  weight = 0.75,
  bounds,
  throws,
}: {
  h: number
  thirds?: boolean
  weight?: number
  bounds?: ZoneBounds
  throws?: 'L' | 'R'
}) {
  const W = HALF_W
  return (
    <g pointerEvents="none" fill="none">
      {bounds && (
        <rect
          x={bounds.x0 + 0.3}
          y={-bounds.v1 + 0.3}
          width={bounds.x1 - bounds.x0 - 0.6}
          height={bounds.v1 - bounds.v0 - 0.6}
          stroke={C.line}
          strokeWidth={0.45}
        />
      )}
      {thirds &&
        [-1 / 3, 1 / 3].map(f => (
          <path
            key={f}
            d={`M${W * f} ${-h}V${h}M${-W} ${h * f}H${W}`}
            stroke={C.ink}
            strokeOpacity={0.22}
            strokeWidth={0.3}
          />
        ))}
      <rect x={-W} y={-h} width={2 * W} height={2 * h} stroke={C.ink} strokeWidth={weight} />
      <path
        d={`M${-8.5} ${h + 7}H8.5V${h + 9.5}L0 ${h + 12.5}L-8.5 ${h + 9.5}Z`}
        stroke={C.lineStrong}
        strokeWidth={0.65}
        fill={C.card}
      />
      {bounds && throws && (
        <>
          <text x={bounds.x0 + 2.2} y={-bounds.v1 + 4.4} fontSize={2.4} fontWeight={700} fill={C.faint}>
            {throws === 'R' ? 'Arm side' : 'Glove side'}
          </text>
          <text x={bounds.x1 - 2.2} y={-bounds.v1 + 4.4} textAnchor="end" fontSize={2.4} fontWeight={700} fill={C.faint}>
            {throws === 'R' ? 'Glove side' : 'Arm side'}
          </text>
        </>
      )}
    </g>
  )
}

// Standard Baseball Savant / Statcast thermal density ramp:
// transparent -> cool sky blue -> blue -> yellow -> orange -> deep red core.
const HEAT_STOPS: readonly [number, number, number, number, number][] = [
  [0.0, 108, 171, 221, 0.0],
  [0.05, 108, 171, 221, 0.3],
  [0.24, 59, 130, 246, 0.6],
  [0.48, 250, 204, 21, 0.8],
  [0.74, 249, 115, 22, 0.9],
  [1.0, 185, 28, 28, 0.96],
]

function thermalRgba(t: number): [number, number, number, number] {
  if (t <= 0) return [0, 0, 0, 0]
  for (let i = 1; i < HEAT_STOPS.length; i++) {
    if (t <= HEAT_STOPS[i][0]) {
      const a = HEAT_STOPS[i - 1]
      const b = HEAT_STOPS[i]
      const k = (t - a[0]) / (b[0] - a[0])
      return [
        Math.round(a[1] + (b[1] - a[1]) * k),
        Math.round(a[2] + (b[2] - a[2]) * k),
        Math.round(a[3] + (b[3] - a[3]) * k),
        Math.round((a[4] + (b[4] - a[4]) * k) * 255),
      ]
    }
  }
  const last = HEAT_STOPS[HEAT_STOPS.length - 1]
  return [last[1], last[2], last[3], Math.round(last[4] * 255)]
}

/**
 * Standard smooth 2D Gaussian KDE pitch-density heatmap rendered via separable blur on an offscreen canvas
 * and embedded cleanly inside the parent SVG coordinate frame so zero blocky squares appear and every pitch
 * inside `bounds` contributes to the density surface.
 */
export function Heat({
  points,
  bounds,
  reach = 30,
  bandwidth,
  resolution = 112,
}: {
  points: { x: number; v: number }[]
  bounds?: ZoneBounds
  reach?: number
  bandwidth?: number
  resolution?: number
}) {
  const imgRef = useRef<SVGImageElement>(null)

  const x0 = bounds ? bounds.x0 : -reach
  const x1 = bounds ? bounds.x1 : reach
  const v0 = bounds ? bounds.v0 : -reach
  const v1 = bounds ? bounds.v1 : reach
  const spanX = Math.max(1, x1 - x0)
  const spanV = Math.max(1, v1 - v0)

  useEffect(() => {
    const el = imgRef.current
    if (!el || typeof document === 'undefined') return
    if (!points.length) {
      el.removeAttribute('href')
      return
    }

    const gw = resolution
    const gh = Math.max(48, Math.round((resolution * spanV) / spanX))
    const cw = spanX / gw
    const ch = spanV / gh

    // Adaptive kernel width in inches (roughly 3.1 in = 0.26 ft, matching SmoothHeatmap)
    const sig = bandwidth ?? (points.length < 60 ? 3.8 : 3.1)

    // Step 1: O(N) bilinear splat onto the fine grid
    const raw = new Float32Array(gw * gh)
    for (const p of points) {
      if (!Number.isFinite(p.x) || !Number.isFinite(p.v)) continue
      const gx = (p.x - x0) / cw - 0.5
      const gy = (v1 - p.v) / ch - 0.5
      const c0 = Math.floor(gx)
      const r0 = Math.floor(gy)
      const fx = gx - c0
      const fy = gy - r0
      if (r0 >= 0 && r0 < gh && c0 >= 0 && c0 < gw) raw[r0 * gw + c0] += (1 - fx) * (1 - fy)
      if (r0 >= 0 && r0 < gh && c0 + 1 >= 0 && c0 + 1 < gw) raw[r0 * gw + c0 + 1] += fx * (1 - fy)
      if (r0 + 1 >= 0 && r0 + 1 < gh && c0 >= 0 && c0 < gw) raw[(r0 + 1) * gw + c0] += (1 - fx) * fy
      if (r0 + 1 >= 0 && r0 + 1 < gh && c0 + 1 >= 0 && c0 + 1 < gw) raw[(r0 + 1) * gw + c0 + 1] += fx * fy
    }

    // Step 2: Separable 1D Gaussian blur (horizontal then vertical)
    const sigX = sig / cw
    const sigY = sig / ch
    const rx = Math.max(1, Math.ceil(3 * sigX))
    const ry = Math.max(1, Math.ceil(3 * sigY))

    const kx = new Float32Array(2 * rx + 1)
    for (let i = -rx; i <= rx; i++) kx[i + rx] = Math.exp(-(i * i) / (2 * sigX * sigX))
    const ky = new Float32Array(2 * ry + 1)
    for (let i = -ry; i <= ry; i++) ky[i + ry] = Math.exp(-(i * i) / (2 * sigY * sigY))

    const tmp = new Float32Array(gw * gh)
    for (let r = 0; r < gh; r++) {
      const rowOff = r * gw
      for (let c = 0; c < gw; c++) {
        let sum = 0
        const lo = Math.max(0, c - rx)
        const hi = Math.min(gw - 1, c + rx)
        for (let k = lo; k <= hi; k++) sum += raw[rowOff + k] * kx[k - c + rx]
        tmp[rowOff + c] = sum
      }
    }

    const blurred = new Float32Array(gw * gh)
    let maxVal = 0
    for (let r = 0; r < gh; r++) {
      const lo = Math.max(0, r - ry)
      const hi = Math.min(gh - 1, r + ry)
      for (let c = 0; c < gw; c++) {
        let sum = 0
        for (let k = lo; k <= hi; k++) sum += tmp[k * gw + c] * ky[k - r + ry]
        blurred[r * gw + c] = sum
        if (sum > maxVal) maxVal = sum
      }
    }

    const canvas = document.createElement('canvas')
    canvas.width = gw
    canvas.height = gh
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const img = ctx.createImageData(gw, gh)
    if (maxVal > 0) {
      for (let i = 0; i < blurred.length; i++) {
        const norm = blurred[i] / maxVal
        if (norm < 0.025) continue
        const [r, g, b, a] = thermalRgba(norm)
        const o = i * 4
        img.data[o] = r
        img.data[o + 1] = g
        img.data[o + 2] = b
        img.data[o + 3] = a
      }
    }
    ctx.putImageData(img, 0, 0)
    el.setAttribute('href', canvas.toDataURL('image/png'))
  }, [points, x0, x1, v0, v1, spanX, spanV, bandwidth, resolution])

  return (
    <image
      ref={imgRef}
      x={x0}
      y={-v1}
      width={spanX}
      height={spanV}
      preserveAspectRatio="none"
      pointerEvents="none"
    />
  )
}

/** Standard thermal density scale legend bar. */
export function HeatKey({ count }: { count?: number }) {
  return (
    <div className="lo-hkey">
      <span>Low density</span>
      <i
        style={{
          background:
            'linear-gradient(90deg, rgba(108,171,221,0.3) 0%, #3B82F6 26%, #FACC15 52%, #F97316 76%, #B91C1C 100%)',
        }}
      />
      <span>High density</span>
      {count != null && <small>{count.toLocaleString()} pitches in frame</small>}
    </div>
  )
}

/** The middle of a group of pitches and the size of the ring holding about half of them. */
export function spreadOf(ps: LocPitch[]) {
  if (ps.length < 3) return null
  const mx = mean(ps.map(p => p.x))!
  const mv = mean(ps.map(p => p.v))!
  const r = Math.sqrt(ps.reduce((a, p) => a + (p.x - mx) ** 2 + (p.v - mv) ** 2, 0) / ps.length / 2) * 1.18
  return { mx, mv, r }
}

/** 2D 50% core cluster ellipse (1.18 sigma) and plain-English target label for a pitch group. */
export function clusterOf(ps: LocPitch[], throws: 'L' | 'R') {
  if (ps.length < 8) return null
  const mx = mean(ps.map(p => p.x))!
  const mv = mean(ps.map(p => p.v))!
  let xx = 0
  let vv = 0
  let xv = 0
  for (const p of ps) {
    const dx = p.x - mx
    const dv = p.v - mv
    xx += dx * dx
    vv += dv * dv
    xv += dx * dv
  }
  xx /= ps.length
  vv /= ps.length
  xv /= ps.length
  const mid = (xx + vv) / 2
  const disc = Math.hypot((xx - vv) / 2, xv)
  const k = 1.18
  const rx = k * Math.sqrt(Math.max(0.5, mid + disc))
  const ry = k * Math.sqrt(Math.max(0.5, mid - disc))
  const angle = (0.5 * Math.atan2(2 * xv, xx - vv) * 180) / Math.PI
  const radius = Math.sqrt((xx + vv) / 2) * k
  const arm = throws === 'R' ? -1 : 1
  const vWord = mv > 4.5 ? 'Up' : mv < -4.5 ? 'Down' : 'Middle'
  const hWord = mx * arm > 4 ? 'arm side' : mx * arm < -4 ? 'glove side' : 'center'
  const spotLabel = vWord === 'Middle' && hWord === 'center' ? 'Middle of zone' : vWord === 'Middle' ? `${hWord[0].toUpperCase()}${hWord.slice(1)}` : hWord === 'center' ? `${vWord} in zone` : `${vWord}, ${hWord}`
  const tightness = radius <= 7.5 ? 'Tight cluster' : radius <= 10.5 ? 'Focused spot' : radius <= 13.5 ? 'Works both sides' : 'Wide spray'
  return { mx, mv, rx, ry, angle, radius, spotLabel, tightness }
}
