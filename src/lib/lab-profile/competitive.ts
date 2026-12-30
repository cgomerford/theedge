// src/lib/lab-profile/competitive.ts
//
// The one definition of a "full" (competitive) swing for the Batting Lab, so bat speed and swing shape match on every tab.
// Rule: the fastest 90% of his swings, plus any swing of 60+ mph that sent the ball off the bat at 90+ mph. Check swings fall out.
// Checked 2026-12-30 against Baseball Savant's own bat-tracking board (209 hitters): mean gap 0.06 mph, against 2.1 mph when every swing is counted.
// The SQL twin of this rule is in hitter-overview.ts (SWINGS), hitter-swing.ts and hitter-data.ts.

/** The bat speed at the bottom tenth, worked out the way Postgres percentile_cont does. */
export function competitiveCut(speeds: number[]): number {
  if (!speeds.length) return Infinity
  const s = [...speeds].sort((a, b) => a - b)
  const at = (s.length - 1) * 0.1, lo = Math.floor(at)
  return s[lo] + (s[Math.min(lo + 1, s.length - 1)] - s[lo]) * (at - lo)
}

export const isCompetitive = (batSpeed: number | null, exitVelo: number | null, cut: number): boolean =>
  batSpeed != null && (batSpeed >= cut || (batSpeed >= 60 && exitVelo != null && exitVelo >= 90))
