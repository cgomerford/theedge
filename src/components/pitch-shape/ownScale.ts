// src/components/pitch-shape/ownScale.ts
// A heat map's own colour range (no hooks, so server and client files can both use it).
import type { CoarseHeat } from '@/lib/pitch-shape/coarse-heat'

/** this map's own colour range: the 5th and 95th percentile of its rates, weighted by the swings behind each, rounded to whole points. Null when the map is too thin or too flat to stretch. */
export function ownScale(heat: CoarseHeat): { lo: number; hi: number } | null {
  const pts: [number, number][] = []
  heat.rates.forEach((r, i) => { if (r != null && heat.sampleSwings[i] > 0) pts.push([r, heat.sampleSwings[i]]) })
  if (pts.length < 40) return null
  pts.sort((a, b) => a[0] - b[0])
  const tot = pts.reduce((a, p) => a + p[1], 0)
  const q = (p: number) => { let c = 0; for (const [v, w] of pts) { c += w; if (c >= p * tot) return v } return pts[pts.length - 1][0] }
  const lo = Math.floor(q(0.05) * 100) / 100, hi = Math.ceil(q(0.95) * 100) / 100
  return hi - lo >= 0.04 ? { lo, hi } : null
}

