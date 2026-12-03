// src/lib/spray-lab/hex.ts
//
// Pure geometry and statistics for the Spray Lab explorer (shared by the server loader and the client; no I/O).
//   Field coordinates are in FEET with home plate at (0, 0): x positive toward right field, y positive toward centre field (see supabase/migrations/20261118120000_spray_hex.sql for how hc_x, hc_y become feet).
//   Hexagons are pointy-top, circumradius HEX_R, the same grid scripts/build_spray_hex.py writes.
//   Park walls are APPROXIMATE: a smooth curve through the left pole, centre field and right pole distances. Real fences have corners and heights that this does not model.

export const HEX_R = 12
export const FT_PER_UNIT = 2.5
export const ORIGIN = { x: 125.42, y: 198.27 }

export type HexFilter = 'wall' | 'air' | 'hard'
export type HexStand = 'A' | 'R' | 'L'
/** one hexagon: centre in feet, balls, balls with a Statcast xwOBA, summed wOBA and xwOBA, home runs */
export type HexRow = { f: HexFilter; s: HexStand; cx: number; cy: number; n: number; nx: number; sw: number; sx: number; hr: number }

export const toFeet = (hcX: number, hcY: number): { x: number; y: number } => ({ x: FT_PER_UNIT * (hcX - ORIGIN.x), y: FT_PER_UNIT * (ORIGIN.y - hcY) })
export const distOf = (x: number, y: number): number => Math.hypot(x, y)
/** spray angle in degrees: -45 is the left-field line, +45 the right-field line */
export const angleOf = (x: number, y: number): number => (Math.atan2(x, y) * 180) / Math.PI

/** the six corners of a hexagon centred at (cx, cy), in feet (y up), slightly inset so neighbours show a hairline gap */
export function hexCorners(cx: number, cy: number, inset = 0.6): [number, number][] {
  const r = HEX_R - inset
  return [0, 1, 2, 3, 4, 5].map(k => { const a = (Math.PI / 180) * (30 + 60 * k); return [cx + r * Math.cos(a), cy + r * Math.sin(a)] as [number, number] })
}

export type Park = { key: string; label: string; left: number; centre: number; right: number; note?: string }
/** The average wall and four presets. Distances are the ones supplied for this page; a pole or centre not named is the MLB average. Approximate: heights are not modelled. */
export const PARKS: Park[] = [
  { key: 'avg', label: 'MLB average wall (325 ft poles, 405 ft centre)', left: 325, centre: 405, right: 325 },
  { key: 'HOU', label: 'HOU, Crawford Boxes (315 ft left)', left: 315, centre: 405, right: 325 },
  { key: 'BOS', label: 'BOS, Green Monster (310 ft left)', left: 310, centre: 405, right: 325, note: 'The Green Monster is 37 ft high; wall height is not modelled, so balls it stops are counted as beyond the wall here.' },
  { key: 'NYY', label: 'NYY, short porch (314 ft right)', left: 325, centre: 405, right: 314 },
  { key: 'DET', label: 'DET, Comerica (412 ft centre)', left: 325, centre: 412, right: 325 },
]

/** wall distance at a spray angle (degrees, -45..45): the pole distance at the line, easing out to centre field */
export function wallAt(park: Park, angleDeg: number): number {
  const t = Math.min(1, Math.abs(angleDeg) / 45)
  const pole = angleDeg < 0 ? park.left : park.right
  return pole + (park.centre - pole) * (1 - t * t)
}

/**
 * Empirical Bayes shrinkage of rates toward the group mean. `p` is a hitter's observed rate over `n` balls. The prior strength k comes from the data (method of moments):
 * the spread of rates beyond what binomial noise alone would give. k is clamped to [40, 400] so a tiny or huge spread cannot erase or freeze the rates.
 * Returns the PA-weighted mean, the prior strength and each hitter's shrunk rate, in the order given.
 */
export function shrinkRates(items: { n: number; p: number }[]): { mean: number; k: number; eb: number[] } {
  const N = items.reduce((a, i) => a + i.n, 0)
  if (items.length < 5 || N <= 0) return { mean: N > 0 ? items.reduce((a, i) => a + i.n * i.p, 0) / N : 0, k: 0, eb: items.map(i => i.p) }
  const mean = items.reduce((a, i) => a + i.n * i.p, 0) / N
  const varObs = items.reduce((a, i) => a + i.n * (i.p - mean) ** 2, 0) / N
  const noise = items.reduce((a, i) => a + i.n * ((mean * (1 - mean)) / i.n), 0) / N
  const tau2 = varObs - noise
  const k = tau2 > 1e-9 ? Math.min(400, Math.max(40, (mean * (1 - mean)) / tau2 - 1)) : 400
  return { mean, k, eb: items.map(i => (i.n * i.p + k * mean) / (i.n + k)) }
}

/** nearest-rank percentile (0..1) of a list; null when empty */
export function percentile(vals: number[], q: number): number | null {
  if (!vals.length) return null
  const s = [...vals].sort((a, b) => a - b)
  return s[Math.min(s.length - 1, Math.max(0, Math.ceil(q * s.length) - 1))]
}

/** local-linear (LOESS degree 1, tricube weights) smooth of y on x at `steps` evenly spaced points; null when there are too few points */
export function loess(pts: { x: number; y: number }[], span = 0.6, steps = 40): { x: number; y: number }[] | null {
  if (pts.length < 20) return null
  const xs = pts.map(p => p.x), lo = Math.min(...xs), hi = Math.max(...xs)
  const m = Math.max(5, Math.floor(span * pts.length))
  const out: { x: number; y: number }[] = []
  for (let i = 0; i <= steps; i++) {
    const x0 = lo + ((hi - lo) * i) / steps
    const d = pts.map(p => ({ p, d: Math.abs(p.x - x0) })).sort((a, b) => a.d - b.d).slice(0, m)
    const h = Math.max(d[d.length - 1].d, 1e-9)
    let sw = 0, swx = 0, swy = 0, swxx = 0, swxy = 0
    for (const { p, d: dd } of d) { const w = (1 - (dd / h) ** 3) ** 3; sw += w; swx += w * p.x; swy += w * p.y; swxx += w * p.x * p.x; swxy += w * p.x * p.y }
    const den = sw * swxx - swx * swx
    const b = Math.abs(den) < 1e-12 ? 0 : (sw * swxy - swx * swy) / den
    const a = (swy - b * swx) / sw
    out.push({ x: x0, y: a + b * x0 })
  }
  return out
}
