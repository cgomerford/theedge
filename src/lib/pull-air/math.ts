// src/lib/pull-air/math.ts
//
// Pure maths for the Pull-Air mockup: empirical-Bayes shrinkage of a rate, the stabilization flags, the hexagon placement on the field in feet, and the park-line geometry
// (the OBSERVED home-run line of a park by spray angle). No data access, so every function here is unit-tested.

/** Empirical-Bayes shrinkage: (n * observed + M * prior) / (n + M). With n = 0 it returns the prior; with a large n it returns the observed rate. */
export function shrink(observed: number, n: number, prior: number, m = 160): number {
  if (n < 0 || m < 0 || n + m === 0) return prior
  return (n * observed + m * prior) / (n + m)
}

/** how far a hitter's Pull Air% has settled: under 80 balls is 'thin', 80 to 159 'settling', 160+ 'stable' (the stabilization range the page cites) */
export function stability(bbe: number): 'thin' | 'settling' | 'stable' {
  return bbe >= 160 ? 'stable' : bbe >= 80 ? 'settling' : 'thin'
}

/** the ten-degree bins the park line uses: centres -40 .. +40 (left line to right line) */
export const LINE_CENTRES = [-40, -30, -20, -10, 0, 10, 20, 30, 40]

/** index of the bin an angle (degrees, -45 left line .. +45 right line) falls in, clamped to the field */
export function lineBin(angle: number): number {
  return Math.min(8, Math.max(0, Math.round((angle + 40) / 10)))
}

/** the park line at an angle: linear between bin centres, null when either neighbour is unknown (never filled in) */
export function lineAt(line: (number | null)[], angle: number): number | null {
  const a = Math.min(40, Math.max(-40, angle))
  const i = Math.min(7, Math.floor((a + 40) / 10))
  const lo = line[i], hi = line[i + 1]
  if (lo == null || hi == null) return null
  return lo + (hi - lo) * ((a + 40 - i * 10) / 10)
}

/** Statcast hit coordinates to feet: x positive toward right field, y toward centre, home plate at (0, 0) (the Spray Lab's calibration) */
export function toFeet(hcX: number, hcY: number): { x: number; y: number; dist: number; angle: number } {
  const x = 2.5 * (hcX - 125.42), y = 2.5 * (198.27 - hcY)
  return { x, y, dist: Math.hypot(x, y), angle: (Math.atan2(x, y) * 180) / Math.PI }
}

/** centre of a pointy-top hexagon in axial coordinates (circumradius r feet) */
export function hexCentre(q: number, r: number, size = 14): { x: number; y: number } {
  return { x: size * Math.sqrt(3) * (q + r / 2), y: size * 1.5 * r }
}

/** a ball clears the park line when it travels at least as far as the line at its angle; null when the line is unknown there */
export function clearsLine(line: (number | null)[], angle: number, dist: number): boolean | null {
  const L = lineAt(line, angle)
  return L == null ? null : dist >= L
}

/** Polar hexbin: hexagons are laid out on a plane of (spray angle x K, distance), then each corner is bent onto the field, so a cell is wide in feet far from home plate and narrow near it. */
export const POLAR_R = 24
export const POLAR_K = 8
export function polarHexCorners(q: number, r: number, size = POLAR_R, k = POLAR_K): { x: number; y: number }[] {
  const cu = size * Math.sqrt(3) * (q + r / 2), cv = size * 1.5 * r
  return Array.from({ length: 6 }, (_, i) => {
    const a = (Math.PI / 180) * (60 * i - 30)
    const ang = ((cu + size * Math.cos(a)) / k) * (Math.PI / 180), dist = cv + size * Math.sin(a)
    return { x: dist * Math.sin(ang), y: dist * Math.cos(ang) }
  })
}

/** foul-line zones, from the pull foul line inward (spray_angle_pull: positive = pulled) */
export const ZONES = [['pullLine', 'Pull foul line', '30°+ pulled'], ['pullGap', 'Pull gap', '15–30° pulled'], ['mid', 'Middle', '±15°'], ['oppoGap', 'Oppo gap', '15–30° oppo'], ['oppoLine', 'Oppo foul line', '30°+ oppo']] as const

/** Pearson correlation of two equal-length series; null with fewer than 3 points or no spread (never a made-up zero) */
export function pearson(xs: number[], ys: number[]): number | null {
  const n = Math.min(xs.length, ys.length)
  if (n < 3) return null
  const mx = xs.reduce((a, b) => a + b, 0) / n, my = ys.reduce((a, b) => a + b, 0) / n
  let sxy = 0, sxx = 0, syy = 0
  for (let i = 0; i < n; i++) { sxy += (xs[i] - mx) * (ys[i] - my); sxx += (xs[i] - mx) ** 2; syy += (ys[i] - my) ** 2 }
  return sxx === 0 || syy === 0 ? null : sxy / Math.sqrt(sxx * syy)
}

/** least-squares line y = a + b x; null with fewer than 3 points or no spread in x */
export function linFit(xs: number[], ys: number[]): { a: number; b: number } | null {
  const n = Math.min(xs.length, ys.length)
  if (n < 3) return null
  const mx = xs.reduce((a, b) => a + b, 0) / n, my = ys.reduce((a, b) => a + b, 0) / n
  let sxy = 0, sxx = 0
  for (let i = 0; i < n; i++) { sxy += (xs[i] - mx) * (ys[i] - my); sxx += (xs[i] - mx) ** 2 }
  return sxx === 0 ? null : { a: my - (sxy / sxx) * mx, b: sxy / sxx }
}

/** plain word for the size of a correlation (by its absolute value) */
export function corrWord(r: number): string {
  const a = Math.abs(r)
  return a < 0.1 ? 'almost none' : a < 0.3 ? 'weak' : a < 0.5 ? 'moderate' : 'strong'
}

/** the band around zero a correlation can fall in by chance alone with n points (about 95%): 1.96 / sqrt(n) */
export function noiseBand(n: number): number {
  return n > 0 ? 1.96 / Math.sqrt(n) : 1
}

/** push labelled markers apart until none is closer than `gap`, keeping each inside the box; returns the new positions in the same order */
export function spread(pts: { x: number; y: number }[], gap: number, box: { x0: number; y0: number; x1: number; y1: number }): { x: number; y: number }[] {
  const p = pts.map(q => ({ ...q }))
  for (let it = 0; it < 120; it++) {
    let moved = false
    for (let i = 0; i < p.length; i++) for (let j = i + 1; j < p.length; j++) {
      let dx = p[j].x - p[i].x, dy = p[j].y - p[i].y
      let d = Math.hypot(dx, dy)
      if (d >= gap) continue
      if (d < 0.01) { dx = 1; dy = 0; d = 1 }
      const push = (gap - d) / 2
      p[i].x -= (dx / d) * push; p[i].y -= (dy / d) * push; p[j].x += (dx / d) * push; p[j].y += (dy / d) * push
      moved = true
    }
    for (const q of p) { q.x = Math.min(box.x1, Math.max(box.x0, q.x)); q.y = Math.min(box.y1, Math.max(box.y0, q.y)) }
    if (!moved) break
  }
  return p
}
