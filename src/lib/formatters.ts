// src/lib/formatters.ts
//
// Shared display formatters: ordinals, plurals, signed deltas and 0–99 percentiles.
// Dependency-free so client components can import it (same reason as ./ordinal).
// Every number on My x9Lab goes through these, so "72th", "1 clubs" and "+-2.1" can't ship.

import { ordinal } from './ordinal'

export { ordinal }

const MINUS = '−' // typographic minus: same width as "+" in tabular numbers

/** "1 club", "2 clubs", "0 clubs". Pass `plural` for irregular words ("1 match", "2 matches"). */
export function plural(n: number, singular: string, pluralWord = `${singular}s`): string {
  const word = Math.abs(n) === 1 ? singular : pluralWord
  return `${n.toLocaleString('en-US')} ${word}`
}

/** Just the word, for when the number is styled separately: pluralWord(2, 'club') → "clubs". */
export function pluralWord(n: number, singular: string, pluralForm = `${singular}s`): string {
  return Math.abs(n) === 1 ? singular : pluralForm
}

/**
 * Signed delta with a real minus sign: signedDelta(1.6, 'mph') → "+1.6 mph",
 * signedDelta(-2.1, '"') → "−2.1\"" (inch/foot marks and % sit tight; word units get a space).
 * Zero shows no sign. null/NaN → "—" (empty state, never a fabricated 0).
 */
export function signedDelta(v: number | null | undefined, unit = '', digits = 1): string {
  if (v == null || !Number.isFinite(v)) return '—'
  const rounded = Number(v.toFixed(digits))
  const abs = Math.abs(rounded).toFixed(digits)
  const sign = rounded > 0 ? '+' : rounded < 0 ? MINUS : ''
  const tight = unit === '"' || unit === "'" || unit === '%' || unit === ''
  return `${sign}${abs}${unit ? (tight ? unit : ` ${unit}`) : ''}`
}

/**
 * Clamp to the 0–99 percentile scale and flip "lower is better" stats so that
 * higher ALWAYS means better on screen (DESIGN_SYSTEM.md §0.5).
 * Returns null for missing input: callers render an empty state.
 */
export function normalizePercentile(p: number | null | undefined, lowerIsBetter = false): number | null {
  if (p == null || !Number.isFinite(p)) return null
  const v = lowerIsBetter ? 100 - p : p
  return Math.min(99, Math.max(0, Math.round(v)))
}

/** "72nd" (or "—"): a normalized 0–99 percentile as an ordinal. */
export function formatPercentile(p: number | null | undefined, lowerIsBetter = false): string {
  const v = normalizePercentile(p, lowerIsBetter)
  return v == null ? '—' : ordinal(v)
}
