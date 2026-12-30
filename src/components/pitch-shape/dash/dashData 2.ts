// src/components/pitch-shape/dash/dashData.ts
//
// Pitch Shape Lab dashboard (v4, ?ui=v4; George approved the admin-layout mockup 2026-12-09): the numbers for one pitch type and hand, from the same
// tables the classic page reads (no new tables, no new writers). Pure shaping of getShapeBoard / getMlbShapeMeasures results; nothing is fetched here.
import type { Board, BoardRow, MlbLite } from '@/lib/pitch-shape/results'

/**
 * Stabilisation constant M for whiffs per swing in the reliability weight R(n) = n / (n + M) (CLAUDE.md §10.4). A placeholder George has still to set:
 * the gap lists and the "more / fewer than shape" counts depend on it.
 */
export const GAP_M = 100
/** a gap counts in the "more / fewer whiffs than shape" totals at this size or bigger, after the shrink (whiff points, 0.03 = 3 points) */
export const GAP_COUNT_AT = 0.03

export type GapRow = { id: number; name: string; team: string; own: number; shape: number; swings: number; shapeSwings: number; gap: number; R: number; reg: number; small: boolean }

/** Every pitcher on the board with both rates, his gap and its shrunk size. */
export function gapRows(board: Board): GapRow[] {
  const out: GapRow[] = []
  for (const r of board.rows) {
    if (r.own.whiff == null || r.shape.whiff == null) continue
    const n = r.own.n.swings, R = n / (n + GAP_M), gap = r.own.whiff - r.shape.whiff
    out.push({ id: r.pitcherId, name: r.name, team: r.teamAbbr, own: r.own.whiff, shape: r.shape.whiff, swings: n, shapeSwings: r.shape.n.swings, gap, R, reg: R * gap, small: r.small })
  }
  return out.sort((a, b) => b.reg - a.reg)
}

export function gapSummary(rows: GapRow[]) {
  return {
    above: rows.filter(r => r.reg >= GAP_COUNT_AT).length,
    below: rows.filter(r => r.reg <= -GAP_COUNT_AT).length,
    total: rows.length,
    top: rows.slice(0, 3),
    bottom: rows.slice(-3).reverse(),
  }
}

/** Pitchers whose average shape is within `within` inches of the spot, closest first. */
export function nearRows(board: Board, hb: number, ivb: number, within = 1.5): (BoardRow & { d: number })[] {
  return board.rows.map(r => ({ ...r, d: Math.hypot(r.hb - hb, r.ivb - ivb) })).filter(r => r.d <= within).sort((a, b) => a.d - b.d)
}

export type Spot = { hb: number; ivb: number; m: MlbLite | null }

/** Clamp a ride or run from the address to a sane range; null when missing or not a number. */
export function inches(v: string | undefined): number | null {
  if (v == null || v === '') return null
  const n = Number(v)
  return Number.isFinite(n) ? Math.max(-30, Math.min(30, Math.round(n * 10) / 10)) : null
}

export const pct = (v: number | null | undefined, d = 1) => (v == null ? '—' : `${(100 * v).toFixed(d)}%`)
export const pts = (v: number) => `${v >= 0 ? '+' : '−'}${Math.abs(100 * v).toFixed(1)}`
export const f3 = (v: number | null | undefined) => (v == null ? '—' : v.toFixed(3).replace(/^0/, ''))
export const n0 = (v: number) => v.toLocaleString('en-US')
