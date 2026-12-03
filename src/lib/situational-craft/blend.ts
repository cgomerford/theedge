// src/lib/situational-craft/blend.ts
//
// xSit+ v2 in the browser: the same arithmetic as pipeline/export_v2.py (standardise_and_blend), so the page can re-weight the pillars and change the shrinkage without a server call.
//   1. shrink each hitter's pillar toward the league mean:  shrunk = (n * figure + M * mean) / (n + M); M from the season's odd/even split-half (null = the halves did not agree, so the pillar is all mean)
//   2. z-score each pillar on the pool (hitters with 100+ runners-on plate appearances; clubs: all 30), sample standard deviation
//   3. blend with the weights, then rescale the blend to mean 100 / SD 10 on the pool
// DESCRIPTIVE: the blend does not predict next season better than xwOBA (pipeline/MODEL_BENCHMARK_v2.md, Experiment 6). Pure functions, no imports: safe in client components and tests.

export const PILLARS = ['xre', 'sva', 'spray', 'ld', 'two_k', 'bunt', 'xsf', 'gidp'] as const
export type PillarKey = (typeof PILLARS)[number]
export type Weights = Partial<Record<PillarKey, number>>

export const PILLAR_LABEL: Record<PillarKey, string> = {
  xre: 'Run worth of the contact', sva: 'Runs beyond contact quality (SVA)', spray: 'Opposite-field shift', ld: 'Line drives with runners on',
  two_k: 'Two-strike survival', bunt: 'Bunt execution', xsf: 'Tag-up flies (xSacFly)', gidp: 'Double plays avoided',
}

type Row = { key: string; pillars: Partial<Record<string, [number | null, number]>>; inPool: boolean }
type Stab = Partial<Record<string, { M: number | null; league_mean: number }>>

/** a pillar's working figure for one row: shrunk for hitters (shrink=true), the club figure as is for clubs */
export function pillarOf(row: Row, k: PillarKey, stab: Stab, opts: { shrink: boolean; mMult: number; parkActual: boolean }): number | null {
  const key = k === 'xre' && opts.parkActual ? 'xre_pa' : k
  const cell = row.pillars[key]
  const s = stab[key] ?? stab[k]
  if (!opts.shrink) return cell?.[0] ?? null
  if (!s) return null
  const mean = s.league_mean
  const obs = cell?.[0] ?? mean, n = cell?.[1] ?? 0
  if (s.M == null) return mean
  const M = s.M * opts.mMult
  return n + M > 0 ? (n * obs + M * mean) / (n + M) : mean
}

const meanSd = (xs: number[]) => {
  const m = xs.reduce((a, b) => a + b, 0) / (xs.length || 1)
  const v = xs.length > 1 ? xs.reduce((a, b) => a + (b - m) ** 2, 0) / (xs.length - 1) : 0
  return [m, Math.sqrt(v)] as const
}

/** row key -> xSit+ v2 (mean 100 / SD 10 on the pool). Rows outside the pool are scored on the pool's scale. */
export function blend(rows: Row[], weights: Weights, stab: Stab, opts: { shrink: boolean; mMult: number; parkActual: boolean }): Map<string, number> {
  const out = new Map<string, number>()
  if (!rows.length) return out
  const score = new Map<string, number>(rows.map(r => [r.key, 0]))
  for (const k of PILLARS) {
    const w = weights[k] ?? 0
    if (!w) continue
    const vals = rows.map(r => pillarOf(r, k, stab, opts))
    const pool = vals.filter((v, i) => v != null && rows[i].inPool) as number[]
    const [m, sd] = meanSd(pool)
    if (!sd || !Number.isFinite(sd)) continue
    rows.forEach((r, i) => { const v = vals[i] ?? m; score.set(r.key, (score.get(r.key) ?? 0) + (w * (v - m)) / sd) })
  }
  const [m, sd] = meanSd(rows.filter(r => r.inPool).map(r => score.get(r.key) ?? 0))
  for (const r of rows) out.set(r.key, 100 + (10 * ((score.get(r.key) ?? 0) - m)) / (sd || 1))
  return out
}

/** share of the pool at or below v (0..100), for Savant-style percentile pills */
export function percentile(pool: number[], v: number | null): number | null {
  if (v == null || !pool.length) return null
  let below = 0
  for (const x of pool) if (x <= v) below++
  return Math.round((100 * below) / pool.length)
}

export type Preset = { key: string; label: string; note: string; weights: Weights | 'fitted' }
/** the fitted weights come from the season's meta row; the others are views George's readers can choose, not tested blends */
export const PRESETS: Preset[] = [
  { key: 'fitted', label: 'All-context (fitted)', note: 'Weights fitted to next-season runners-on production (ridge). Mostly the run worth of the contact.', weights: 'fitted' },
  { key: 'onerun', label: 'One-run innings', note: 'A view, not a fitted blend: tag-up flies, bunts and runs beyond contact quality count most.', weights: { xsf: 1, bunt: 0.6, sva: 0.6, xre: 0.4, gidp: 0.3 } },
  { key: 'smallball', label: 'Small ball and bunting', note: 'A view, not a fitted blend: bunt execution, tag-up flies and the opposite-field shift.', weights: { bunt: 1, xsf: 0.7, spray: 0.7, ld: 0.3 } },
  { key: 'rally', label: 'Keeping the inning alive', note: 'A view, not a fitted blend: double plays avoided with a runner on first, two-strike survival and line drives.', weights: { gidp: 1, two_k: 0.7, ld: 0.5, xre: 0.3 } },
]
