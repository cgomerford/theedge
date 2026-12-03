// src/lib/situational-craft/data.ts
//
// Server-only readers for Situational Craft (/mlb/lab/situational-craft). They read situational_craft_team, situational_craft_player and situational_craft_meta, all written by pipeline/export.py
// (nightly via .github/workflows/nightly_xsit.yml). Nothing here fetches Savant or runs a model. Every reader returns null on a Supabase error with a prefixed log and never a made-up figure.
// numeric columns come back from PostgREST as strings, so every figure is coerced with Number(); a null stays null (never 0). PostgREST caps a response at 1,000 rows, so the hitter read is paged.

import { createAdminClient } from '@/lib/supabase'
import { log } from '@/lib/log'

/** runner conversions by situation: A runner on 3rd, B on 2nd (3rd empty), C on 1st only, all with fewer than 2 outs. n situations, done converted, credit = conversions the runners' speed added (centred; the league sums to zero) */
export type ConvKind = 'A' | 'B' | 'C'
export type Conv = Partial<Record<ConvKind, { n: number; done: number; credit: number }>>

export type TeamRow = {
  team: string; paRob: number; observed: number; speedBias: number; avgRunnerSpeed: number | null; pRunObs: number | null
  /** feet; negative = shorter with two strikes. null before bat tracking */
  swing2k: number | null; swings2k: number | null; conv: Conv | null
}
export type PlayerRow = {
  id: number; name: string | null; team: string | null; paRob: number; observed: number; speedBias: number; avgRunnerSpeed: number | null; pRunObs: number | null
  woba: number | null; xwoba: number | null; kPct: number | null; swing2k: number | null; swing2kRaw: number | null; swings2k: number | null; conv: Conv | null
}
export type StabilityInfo = { rHalf: number | null; M: number | null; nHalf: number | null; nBatters: number | null; leagueMean: number | null }
export type MetaRow = {
  season: number; version: string; rmse: number | null; rmseNaive: number | null; nBip: number | null; swing: StabilityInfo | null
  leagueRunnerSpeed: number | null; leagueP: number | null; benchmark: Benchmark | null
}
/** the Phase 2 numbers kept in pipeline/benchmark.json */
export type Benchmark = {
  rmse_by_season?: Record<string, { naive: number; unconstrained: number; constrained: number }>
  oppo_shift_yoy_r?: number
  predict_next_season?: Record<string, { r2: number; rmse: number; r: number }>
  stability?: Record<string, Record<string, { r_half: number; M: number | null }>>
}

const num = (v: unknown): number | null => (v == null || v === '' ? null : Number.isFinite(Number(v)) ? Number(v) : null)

function parseConv(v: unknown): Conv | null {
  if (!v || typeof v !== 'object') return null
  const out: Conv = {}
  for (const k of ['A', 'B', 'C'] as const) {
    const c = (v as Record<string, { n?: unknown; done?: unknown; credit?: unknown }>)[k]
    if (c && num(c.n) != null) out[k] = { n: Number(c.n), done: Number(c.done), credit: Number(c.credit) }
  }
  return Object.keys(out).length ? out : null
}

export async function loadMeta(): Promise<MetaRow[] | null> {
  const db = createAdminClient()
  const { data, error } = await db.from('situational_craft_meta').select('season,model_version,rmse,rmse_naive,n_bip_rob,swing_stability,league_runner_speed,league_p_run_obs,benchmark').order('season', { ascending: false })
  if (error) { log.error('loadMeta', 'Supabase error:', error.message); return null }
  return ((data ?? []) as Record<string, unknown>[]).map(r => {
    const s = r.swing_stability as Record<string, unknown> | null
    return {
      season: Number(r.season), version: String(r.model_version), rmse: num(r.rmse), rmseNaive: num(r.rmse_naive), nBip: num(r.n_bip_rob),
      swing: s ? { rHalf: num(s.r_half), M: num(s.M), nHalf: num(s.n_half), nBatters: num(s.n_batters), leagueMean: num(s.league_mean) } : null,
      leagueRunnerSpeed: num(r.league_runner_speed), leagueP: num(r.league_p_run_obs), benchmark: (r.benchmark as Benchmark | null) ?? null,
    }
  })
}

export async function loadTeams(season: number): Promise<TeamRow[] | null> {
  const db = createAdminClient()
  const { data, error } = await db.from('situational_craft_team').select('team_abbr,pa_rob,raw_re24_rob,speed_bias_runs,avg_runner_speed,p_run_obs,delta_sl_2k,two_k_swings,conversions').eq('season', season)
  if (error) { log.error('loadTeams', 'Supabase error:', error.message); return null }
  return ((data ?? []) as Record<string, unknown>[]).map(r => ({
    team: String(r.team_abbr), paRob: Number(r.pa_rob), observed: Number(r.raw_re24_rob), speedBias: Number(r.speed_bias_runs), avgRunnerSpeed: num(r.avg_runner_speed), pRunObs: num(r.p_run_obs),
    swing2k: num(r.delta_sl_2k), swings2k: num(r.two_k_swings), conv: parseConv(r.conversions),
  }))
}

/** hitters with at least `minPa` runners-on plate appearances in the season */
export async function loadPlayers(season: number, minPa = 10): Promise<PlayerRow[] | null> {
  const db = createAdminClient()
  const out: PlayerRow[] = []
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db.from('situational_craft_player')
      .select('mlbam_id,player_name,team,pa_rob,raw_re24_rob,speed_bias_runs,avg_runner_speed,p_run_obs,woba,xwoba,k_pct,delta_sl_2k,delta_sl_2k_raw,two_k_swings,conversions')
      .eq('season', season).gte('pa_rob', minPa).order('mlbam_id').range(from, from + 999)
    if (error) { log.error('loadPlayers', 'Supabase error:', error.message); return null }
    const rows = (data ?? []) as Record<string, unknown>[]
    for (const r of rows) out.push({
      id: Number(r.mlbam_id), name: (r.player_name as string | null) ?? null, team: (r.team as string | null) ?? null, paRob: Number(r.pa_rob), observed: Number(r.raw_re24_rob), speedBias: Number(r.speed_bias_runs),
      avgRunnerSpeed: num(r.avg_runner_speed), pRunObs: num(r.p_run_obs), woba: num(r.woba), xwoba: num(r.xwoba), kPct: num(r.k_pct), swing2k: num(r.delta_sl_2k), swing2kRaw: num(r.delta_sl_2k_raw), swings2k: num(r.two_k_swings), conv: parseConv(r.conversions),
    })
    if (rows.length < 1000) break
  }
  return out
}
