// src/lib/pitching-lab/lookalike.ts
//
// "Pitches that look like his": for each pitch type, the pitcher's spread of speed, spin, rise and arm-side break (mean and standard
// deviation), and a test for whether a hitter's pitch sits within k standard deviations on all four. Used by the Hot Zone Overlay
// (OverlayExplorer.tsx and dashboard/OverlayDashboard.tsx). Moved here unchanged from OverlayExplorer.tsx on 2026-12-08.

import type { RawBatterPitch } from '@/lib/batter-pitch-log'
import type { RawPitch } from '@/lib/pitcher-pitch-log'

export const FLOOR = { v: 1.5, s: 150, i: 2.5, a: 2.5 }   // a standard deviation never counts as narrower than this: speed mph, spin rpm, break inches (one pitcher's own game-to-game spread is tighter than hitters can tell apart)

const mean = (a: number[]) => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : null)
function spread(a: number[], floor: number): [number, number] | null {
  const m = mean(a)
  if (m == null || a.length < 5) return null
  const v = a.reduce((s, x) => s + (x - m) * (x - m), 0) / a.length
  return [m, Math.max(Math.sqrt(v), floor)]
}

export type Profile = { type: string; n: number; v: [number, number] | null; s: [number, number] | null; i: [number, number] | null; a: [number, number] | null }

/** The pitcher's spread of speed, spin, rise and arm-side break for one pitch type. */
export function profileOf(type: string, ps: RawPitch[], throws: 'L' | 'R'): Profile {
  const mine = ps.filter(p => p.pitchType === type)
  const sign = throws === 'L' ? 1 : -1
  return {
    type, n: mine.length,
    v: spread(mine.flatMap(p => (p.velo != null ? [p.velo] : [])), FLOOR.v),
    s: spread(mine.flatMap(p => (p.spinRate != null ? [p.spinRate] : [])), FLOOR.s),
    i: spread(mine.flatMap(p => (p.pfx ? [p.pfx[1] * 12] : [])), FLOOR.i),
    a: spread(mine.flatMap(p => (p.pfx ? [sign * p.pfx[0] * 12] : [])), FLOOR.a),
  }
}

/** True when the hitter's pitch sits within k standard deviations of the profile on speed, spin, rise and arm-side break. */
export function looksLike(b: RawBatterPitch, pr: Profile, k: number): boolean {
  if (!pr.v || !pr.s || !pr.i || !pr.a) return false
  if (b.releaseSpeed == null || b.spinRate == null || b.pfxX == null || b.pfxZ == null) return false
  const sign = b.pitcherThrows === 'L' ? 1 : -1
  return Math.abs(b.releaseSpeed - pr.v[0]) <= k * pr.v[1]
    && Math.abs(b.spinRate - pr.s[0]) <= k * pr.s[1]
    && Math.abs(b.pfxZ * 12 - pr.i[0]) <= k * pr.i[1]
    && Math.abs(sign * b.pfxX * 12 - pr.a[0]) <= k * pr.a[1]
}

