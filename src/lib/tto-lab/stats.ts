// src/lib/tto-lab/stats.ts
//
// The small amount of statistics the Three True Outcomes Lab uses, written out so a test can pin each one. Everything here DESCRIBES a set of hitters; none of it is a forecast.
//   pearson           the link between two lists of numbers, -1 to 1 (1 = a perfect rising line)
//   rSquared          the share (0 to 1) of the differences in one measure that a straight-line fit to some others accounts for, on the same hitters (not tested on other hitters)
//   positionR2        the same, but fitting a curve to where a hitter sits in the strikeout / walk / home run triangle, so it says how much of a measure his mix of the three accounts for
//   quartiles         four equal-sized groups by one measure
// Fits are ordinary least squares solved from the normal equations with partial pivoting.

import type { Dot, MetricKey } from './model'

const mean = (a: number[]) => a.reduce((s, v) => s + v, 0) / a.length

export function pearson(x: number[], y: number[]): number | null {
  if (x.length < 3 || x.length !== y.length) return null
  const mx = mean(x), my = mean(y)
  let sxy = 0, sxx = 0, syy = 0
  for (let i = 0; i < x.length; i++) { sxy += (x[i] - mx) * (y[i] - my); sxx += (x[i] - mx) ** 2; syy += (y[i] - my) ** 2 }
  return sxx && syy ? sxy / Math.sqrt(sxx * syy) : null
}

function solve(A: number[][], b: number[]): number[] | null {
  const n = b.length
  for (let i = 0; i < n; i++) {
    let p = i
    for (let r = i + 1; r < n; r++) if (Math.abs(A[r][i]) > Math.abs(A[p][i])) p = r
    if (Math.abs(A[p][i]) < 1e-12) return null
    ;[A[i], A[p]] = [A[p], A[i]]; [b[i], b[p]] = [b[p], b[i]]
    for (let r = i + 1; r < n; r++) {
      const f = A[r][i] / A[i][i]
      for (let c = i; c < n; c++) A[r][c] -= f * A[i][c]
      b[r] -= f * b[i]
    }
  }
  const x = new Array<number>(n).fill(0)
  for (let i = n - 1; i >= 0; i--) { let s = b[i]; for (let c = i + 1; c < n; c++) s -= A[i][c] * x[c]; x[i] = s / A[i][i] }
  return x
}

/** Straight-line fit of y on the columns of X (an intercept is added): the coefficients, or null when there are too few rows or the columns are degenerate. */
export function fitCoefs(X: number[][], y: number[]): number[] | null {
  const n = y.length, k = (X[0]?.length ?? 0) + 1
  if (n < k + 5) return null
  const M = X.map(r => [1, ...r])
  const XtX = Array.from({ length: k }, (_, i) => Array.from({ length: k }, (_, j) => M.reduce((a, r) => a + r[i] * r[j], 0)))
  const Xty = Array.from({ length: k }, (_, i) => M.reduce((a, r, m) => a + r[i] * y[m], 0))
  return solve(XtX, Xty)
}

/** what the straight-line fit of `target` on `predictors` gives for one hitter (the fit is made on `dots`, which should include him); null when the fit is not possible */
export function predictFor(dots: Dot[], predictors: MetricKey[], target: MetricKey, row: Dot): number | null {
  const c = fitCoefs(dots.map(d => predictors.map(k => d.v[k] as number)), dots.map(d => d.v[target] as number))
  if (!c) return null
  return c.reduce((a, v, i) => a + v * (i === 0 ? 1 : (row.v[predictors[i - 1]] as number)), 0)
}

/** the middle value of a list (null when empty) */
export function medianOf(a: number[]): number | null {
  if (!a.length) return null
  const s = [...a].sort((x, y) => x - y), m = Math.floor(s.length / 2)
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}

/** R-squared of y on the columns of X (an intercept is added). Null when there are too few rows for the number of columns or the columns are degenerate. */
export function fitR2(X: number[][], y: number[]): number | null {
  const n = y.length, k = (X[0]?.length ?? 0) + 1
  if (n < k + 5) return null
  const M = X.map(r => [1, ...r])
  const XtX = Array.from({ length: k }, (_, i) => Array.from({ length: k }, (_, j) => M.reduce((a, r) => a + r[i] * r[j], 0)))
  const Xty = Array.from({ length: k }, (_, i) => M.reduce((a, r, m) => a + r[i] * y[m], 0))
  const c = solve(XtX, Xty)
  if (!c) return null
  const my = mean(y)
  let ss = 0, st = 0
  M.forEach((r, m) => { const p = r.reduce((a, v, i) => a + v * c[i], 0); ss += (y[m] - p) ** 2; st += (y[m] - my) ** 2 })
  return st ? 1 - ss / st : null
}

export function rSquared(dots: Dot[], predictors: MetricKey[], target: MetricKey): number | null {
  return fitR2(dots.map(d => predictors.map(k => d.v[k] as number)), dots.map(d => d.v[target] as number))
}

/** how much of `target` follows from the hitter's strikeout / walk / home run mix alone (a curved fit on his walk and home run shares) */
export function positionR2(dots: Dot[], target: MetricKey): number | null {
  return fitR2(dots.map(d => { const b = d.shares[1], h = d.shares[2]; return [b, h, b * b, h * h, b * h] }), dots.map(d => d.v[target] as number))
}

export function correlation(dots: Dot[], a: MetricKey, b: MetricKey): number | null {
  return pearson(dots.map(d => d.v[a] as number), dots.map(d => d.v[b] as number))
}

/** four equal groups by one measure, lowest first; each says its range, size and the average of another measure */
export function quartiles(dots: Dot[], by: MetricKey, avgOf: MetricKey) {
  const s = [...dots].sort((p, q) => (p.v[by] as number) - (q.v[by] as number))
  const n = Math.floor(s.length / 4)
  if (n < 2) return []
  return [0, 1, 2, 3].map(i => {
    const g = s.slice(i * n, i === 3 ? undefined : (i + 1) * n)
    return { lo: g[0].v[by] as number, hi: g[g.length - 1].v[by] as number, n: g.length, avg: mean(g.map(d => d.v[avgOf] as number)) }
  })
}

/** hitters present in both seasons, as [earlier, later] pairs */
export function pairs(earlier: Dot[], later: Dot[]): [Dot, Dot][] {
  const byId = new Map(later.map(d => [d.id, d]))
  return earlier.flatMap(d => { const o = byId.get(d.id); return o ? [[d, o] as [Dot, Dot]] : [] })
}

export const meanOf = mean
export const sdOf = (a: number[]) => { const m = mean(a); return Math.sqrt(a.reduce((s, v) => s + (v - m) ** 2, 0) / a.length) }
