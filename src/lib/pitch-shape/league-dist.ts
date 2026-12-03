// src/lib/pitch-shape/league-dist.ts: where one pitcher's value sits among the league's pitchers of the same pitch type (for the export card's percentile bars). Pure.
import type { Dist } from '@/lib/similar-pitchers/types'

/** percentile (share of the league at or below x, 0-100), the 2nd and 98th percentile (the drawn range), the median and the count; null when fewer than 20 pitchers have a value */
export function distOf(values: (number | null | undefined)[], x: number | null | undefined): Dist | null {
  const vs = values.filter((v): v is number => v != null && Number.isFinite(v)).sort((a, b) => a - b)
  if (vs.length < 20 || x == null) return null
  const q = (f: number) => vs[Math.min(vs.length - 1, Math.max(0, Math.round(f * (vs.length - 1))))]
  return { pct: (100 * vs.filter(v => v <= x).length) / vs.length, lo: q(0.02), hi: q(0.98), med: q(0.5), n: vs.length }
}
