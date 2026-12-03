// src/lib/situational-craft/data-v2.ts
//
// Server-only readers for Situational Craft v2 (/mlb/lab/situational-craft). They read situational_craft_v2_team, situational_craft_v2_player and situational_craft_v2_meta, all written by
// pipeline/export_v2.py (nightly via .github/workflows/nightly_xsit.yml). Nothing here fetches Savant or runs a model. Every reader returns null on a Supabase error with a prefixed log and never a made-up figure.
// numeric columns come back from PostgREST as strings, so every figure is coerced with Number(); a null stays null (never 0). PostgREST caps a response at 1,000 rows, so the hitter read is paged.

import { createAdminClient } from '@/lib/supabase'
import { log } from '@/lib/log'
import type { PillarKey } from './blend'

/** {pillar: [figure, sample]}: the raw figure (hitters) or club figure (clubs) and the sample it rests on */
export type Pillars = Partial<Record<PillarKey | 'xre_pa', [number | null, number]>>
export type SprayShift = { empty: [number | null, number] | null; adv: [number | null, number] | null } | null

export type Ledger = { raw: number | null; xre: number | null; xrePark: number | null; speed: number | null; arm: number | null; oaa: number | null; park: number | null; total: number | null }

export type TeamV2 = Ledger & {
  team: string; pa: number | null; paRob: number; xwoba: number | null; woba: number | null; sva: number | null; prodOut: number | null; gidpPct: number | null; gidp: number | null
  oppo: number | null; ld: number | null; spray: number | null; twoK: number | null; bunt: number | null; xsf: number | null; gidpAvoid: number | null; parkFactor: number | null; oaaFaced: number | null
  xsit: number | null; xsitPark: number | null; pillars: Pillars; shift: SprayShift
}
export type PlayerV2 = Ledger & {
  id: number; name: string | null; team: string | null; pa: number | null; paRob: number; woba: number | null; xwoba: number | null; kPct: number | null; ld: number | null; oppo: number | null
  gidp: number | null; gidp100: number | null; dpChances: number | null; sf: number | null; sh: number | null; sva: number | null; spray: number | null; sl2k: number | null; twoK: number | null
  bunt: number | null; buntN: number | null; xsf: number | null; gidpAvoid: number | null; xsit: number | null; xsitPark: number | null; thin: boolean; pillars: Pillars; shift: SprayShift
}
export type Stability = Partial<Record<PillarKey | 'xre_pa', { M: number | null; r_half: number | null; league_mean: number }>>
/** the Phase 2 numbers kept in pipeline/benchmark_v2.json */
export type BenchV2 = {
  probe_b?: { ball: { dist: number; ev: number; la: number }; arms: number[]; model_a_xre: number[]; model_b_p_score: number[]; model_b_xre: number[]; model_a_swing_80_98: number; model_b_swing_80_98: number
    taper: { dist: number; model_a_swing: number; model_b_swing: number; p_score_80: number; p_score_98: number }[] }
  probe_a?: Record<string, { values: number[]; strictly_increasing: boolean }>
  rmse?: Record<string, { naive: number; unconstrained: number; constrained: number; sac_brier: number; sac_brier_base: number }>
  break_even?: { sector: string; arm: number; speed: number; break_even_ft: number | null; p_at_260: number }[]
  ablation?: Record<string, Record<string, number>>
  yoy?: Record<string, Record<string, [number, number]>>
  parks?: Record<string, { secs: number; mae?: number; max_abs?: number; season_total_max_abs_batter_runs?: number; parks?: unknown }>
  next_season?: Record<string, { r2: number; r: number }>
  incremental?: Record<string, { oos_r2_with_xwoba: number; gain_over_xwoba: number }>
  n_pairs?: number
}
export type MetaV2 = {
  season: number; version: string; rmse: number | null; rmseNaive: number | null; nBip: number | null; nTagup: number | null
  arms: { lf: number; cf: number; rf: number; of: number } | null; stability: Stability; weights: Partial<Record<PillarKey, number>>; poolPa: number
  league: { xwoba: number | null; sacfly_rate_neutral: number | null; gidp_rate_r1: number | null; mean_runner_speed: number | null; re24?: Record<string, number> } | null
  bench: BenchV2 | null
}

const num = (v: unknown): number | null => (v == null || v === '' ? null : Number.isFinite(Number(v)) ? Number(v) : null)

function pillars(v: unknown): Pillars {
  const out: Pillars = {}
  if (!v || typeof v !== 'object') return out
  for (const [k, a] of Object.entries(v as Record<string, unknown>)) if (Array.isArray(a)) out[k as PillarKey] = [num(a[0]), Number(a[1]) || 0]
  return out
}
function shift(v: unknown): SprayShift {
  if (!v || typeof v !== 'object') return null
  const o = v as Record<string, unknown>
  const pair = (a: unknown): [number | null, number] | null => (Array.isArray(a) ? [num(a[0]), Number(a[1]) || 0] : null)
  return { empty: pair(o.empty), adv: pair(o.adv) }
}
const ledger = (r: Record<string, unknown>): Ledger => ({
  raw: num(r.raw_re24), xre: num(r.xre24_neutral), xrePark: num(r.xre24_park_actual), speed: num(r.speed_bias_runs), arm: num(r.arm_bias_runs), oaa: num(r.oaa_bias_runs), park: num(r.park_bias_runs), total: num(r.total_env_bias_runs),
})

export async function loadMetaV2(): Promise<MetaV2[] | null> {
  const db = createAdminClient()
  const { data, error } = await db.from('situational_craft_v2_meta').select('season,model_version,rmse,rmse_naive,n_bip_rob,n_tagup_flies,arm_baselines,stability,weights,pool_pa,league,benchmark').order('season', { ascending: false })
  if (error) { log.error('loadMetaV2', 'Supabase error:', error.message); return null }
  return ((data ?? []) as Record<string, unknown>[]).map(r => {
    const a = r.arm_baselines as Record<string, unknown> | null
    return {
      season: Number(r.season), version: String(r.model_version), rmse: num(r.rmse), rmseNaive: num(r.rmse_naive), nBip: num(r.n_bip_rob), nTagup: num(r.n_tagup_flies),
      arms: a ? { lf: Number(a.lf), cf: Number(a.cf), rf: Number(a.rf), of: Number(a.of) } : null,
      stability: (r.stability as Stability | null) ?? {}, weights: (r.weights as MetaV2['weights'] | null) ?? {}, poolPa: Number(r.pool_pa) || 100,
      league: (r.league as MetaV2['league']) ?? null, bench: (r.benchmark as BenchV2 | null) ?? null,
    }
  })
}

const TEAM_COLS = 'team_abbr,pa,pa_rob,xwoba,woba,raw_re24,xre24_neutral,xre24_park_actual,speed_bias_runs,arm_bias_runs,oaa_bias_runs,park_bias_runs,total_env_bias_runs,sva_4c,prdout_pct,gidp_pct,gidp,oppo_pct,ld_pct,delta_spray_sit,two_k_sva,bunt_exec,xsacfly_plus,gidp_avoid,park_factor,opp_oaa_faced,xsit_plus_v2,xsit_plus_v2_park_actual,pillars,spray_shift'

export async function loadTeamsV2(season: number): Promise<TeamV2[] | null> {
  const db = createAdminClient()
  const { data, error } = await db.from('situational_craft_v2_team').select(TEAM_COLS).eq('season', season)
  if (error) { log.error('loadTeamsV2', 'Supabase error:', error.message); return null }
  return ((data ?? []) as Record<string, unknown>[]).map(r => ({
    ...ledger(r), team: String(r.team_abbr), pa: num(r.pa), paRob: Number(r.pa_rob), xwoba: num(r.xwoba), woba: num(r.woba), sva: num(r.sva_4c), prodOut: num(r.prdout_pct), gidpPct: num(r.gidp_pct), gidp: num(r.gidp),
    oppo: num(r.oppo_pct), ld: num(r.ld_pct), spray: num(r.delta_spray_sit), twoK: num(r.two_k_sva), bunt: num(r.bunt_exec), xsf: num(r.xsacfly_plus), gidpAvoid: num(r.gidp_avoid), parkFactor: num(r.park_factor),
    oaaFaced: num(r.opp_oaa_faced), xsit: num(r.xsit_plus_v2), xsitPark: num(r.xsit_plus_v2_park_actual), pillars: pillars(r.pillars), shift: shift(r.spray_shift),
  }))
}

const PLAYER_COLS = 'mlbam_id,player_name,team,pa,pa_rob,woba,xwoba,k_pct,ld_pct,oppo_pct,gidp,gidp_per_100bip,dp_chances,sf,sh,raw_re24,xre24_neutral,xre24_park_actual,speed_bias_runs,arm_bias_runs,oaa_bias_runs,park_bias_runs,total_env_bias_runs,sva_4c,delta_spray_sit,delta_sl_2k,two_k_sva,bunt_exec,bunt_n,xsacfly_plus,gidp_avoid,xsit_plus_v2,xsit_plus_v2_park_actual,eb_shrunk_flag,pillars,spray_shift'

/** hitters with at least `minPa` runners-on plate appearances in the season */
export async function loadPlayersV2(season: number, minPa = 20): Promise<PlayerV2[] | null> {
  const db = createAdminClient()
  const out: PlayerV2[] = []
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db.from('situational_craft_v2_player').select(PLAYER_COLS).eq('season', season).gte('pa_rob', minPa).order('mlbam_id').range(from, from + 999)
    if (error) { log.error('loadPlayersV2', 'Supabase error:', error.message); return null }
    const rows = (data ?? []) as Record<string, unknown>[]
    for (const r of rows) out.push({
      ...ledger(r), id: Number(r.mlbam_id), name: (r.player_name as string | null) ?? null, team: (r.team as string | null) ?? null, pa: num(r.pa), paRob: Number(r.pa_rob), woba: num(r.woba), xwoba: num(r.xwoba),
      kPct: num(r.k_pct), ld: num(r.ld_pct), oppo: num(r.oppo_pct), gidp: num(r.gidp), gidp100: num(r.gidp_per_100bip), dpChances: num(r.dp_chances), sf: num(r.sf), sh: num(r.sh), sva: num(r.sva_4c),
      spray: num(r.delta_spray_sit), sl2k: num(r.delta_sl_2k), twoK: num(r.two_k_sva), bunt: num(r.bunt_exec), buntN: num(r.bunt_n), xsf: num(r.xsacfly_plus), gidpAvoid: num(r.gidp_avoid),
      xsit: num(r.xsit_plus_v2), xsitPark: num(r.xsit_plus_v2_park_actual), thin: Boolean(r.eb_shrunk_flag), pillars: pillars(r.pillars), shift: shift(r.spray_shift),
    })
    if (rows.length < 1000) break
  }
  return out
}
