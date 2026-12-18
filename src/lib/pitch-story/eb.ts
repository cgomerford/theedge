// src/lib/pitch-story/eb.ts
//
// Empirical Bayes reliability for the pitch story (CLAUDE.md §10.4): R = n / (n + M), regressed = R * observed + (1 - R) * prior.
// Pure functions, safe in server and client code. The M values are WORKING NUMBERS George sets; whiff per swing uses the live page's 100 swings (GAP_M in dash/dashData.ts).
export const M_WHIFF = 100          // swings
export const THIN_R = 0.5           // under this, a figure is greyed and tagged "thin" (the same rule the live page uses); it is never hidden

export const rel = (n: number, M: number) => (n + M > 0 ? n / (n + M) : 0)
export const regress = (obs: number | null, n: number, M: number, prior: number | null): number | null => {
  if (obs == null || prior == null) return null
  const R = rel(n, M)
  return R * obs + (1 - R) * prior
}
