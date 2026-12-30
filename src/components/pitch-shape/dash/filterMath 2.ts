// src/components/pitch-shape/dash/filterMath.ts
//
// "Filter shapes by results" (George, 2026-12-11: "find shapes that correlate with certain aspects, so you can filter for shapes with low contact wOBA and high whiff").
// Pure maths, client-safe. A criterion is a measure plus a line on its good side (whiffs at least .24; xwOBA on contact at most .340). A map sample passes when EVERY criterion's
// number is on the good side of its line; a sample under a measure's sample gate fails (never guessed). The numbers come from the same arm-angle x speed bins as the dial
// (dialMap.ts), so the filter follows the dial when it is on and uses every arm angle and speed when it is not.
// Only those five measures can be filtered: pitch_shape_bins holds whiffs, CSW, ground balls, hard-hit and xwOBA on contact. Real wOBA on contact (as opposed to expected) is not stored.
import { DIAL_INFO, dialAt, type DialGrid, type DialMeasure } from './dialMap'

export type Crit = { k: DialMeasure; v: number }
export const MAX_CRIT = 3

/** on the good side of the line for the pitcher */
export const meets = (k: DialMeasure, x: number, line: number) => (DIAL_INFO[k].lowerBetter ? x <= line : x >= line)

/** every sample's value for a measure, sorted low to high (samples under the gate left out) */
export function sortedValues(g: DialGrid, k: DialMeasure): number[] {
  const out: number[] = []
  for (let i = 0; i < g.sums[4].length; i++) { const v = dialAt(g, k, i).v; if (v != null) out.push(v) }
  return out.sort((a, b) => a - b)
}
const at = (v: number[], p: number) => (v.length ? v[Math.min(v.length - 1, Math.max(0, Math.round(p * (v.length - 1))))] : 0)
/** the slider's span (2nd to 98th percentile of the map) and a starting line at the middle of the map, on the good side (a stricter start leaves two opposed measures with almost nothing in common) */
export function lineRange(sorted: number[], k: DialMeasure) {
  return { lo: at(sorted, 0.02), hi: at(sorted, 0.98), start: at(sorted, 0.5) }
}

/** 1 where the sample passes every criterion */
export function passGrid(g: DialGrid, crit: Crit[]): Uint8Array {
  const n = g.sums[4].length, out = new Uint8Array(n)
  if (!crit.length) return out
  for (let i = 0; i < n; i++) {
    let ok = 1
    for (const c of crit) { const v = dialAt(g, c.k, i).v; if (v == null || !meets(c.k, v, c.v)) { ok = 0; break } }
    out[i] = ok
  }
  return out
}

/** the share of league pitches (smoothed, as the map is) thrown at shapes that pass, and how much of the map has data at all */
export function passShare(g: DialGrid, pass: Uint8Array) {
  const w = g.sums[4]
  let all = 0, hit = 0, cells = 0
  for (let i = 0; i < w.length; i++) { all += w[i]; if (pass[i]) { hit += w[i]; cells++ } }
  return { share: all > 0 ? hit / all : 0, cells }
}

export const median = (v: number[]): number | null => {
  if (!v.length) return null
  const s = [...v].sort((a, b) => a - b), m = s.length >> 1
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}

/** the address form: fl=whiff~0.24,xwcon~0.34 */
export const critToQuery = (c: Crit[]) => c.map(x => `${x.k}~${Number(x.v.toFixed(4))}`).join(',')
export function critFromQuery(s: string | null): Crit[] {
  const out: Crit[] = []
  for (const part of (s ?? '').split(',')) {
    const [k, v] = part.split('~'), num = Number(v)
    if (k in DIAL_INFO && Number.isFinite(num) && !out.some(o => o.k === k) && out.length < MAX_CRIT) out.push({ k: k as DialMeasure, v: num })
  }
  return out
}
