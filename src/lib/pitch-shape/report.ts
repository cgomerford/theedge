import 'server-only'
// src/lib/pitch-shape/report.ts
//
// Data for the Pitcher report job of the four-job Pitch Shape Lab (mockup approved by George, 2026-12-10): one pitcher, every pitch type he threw in MLB, each set against
// BOTH comparison groups, plus his shape by season. Reads only precomputed rows (no live Savant or MLB Stats API calls):
//   pitch_shape_pitch_fit  (writer: scripts/build_pitch_shape_fit.py)  one row per pitcher, season, pitch type: shape, expected shape, both groups, the gap split into parts
//   pitch_shape_pitcher    (writer: the pitch-shape pipeline)          his average shape per season and pitch type, 2024 on
// Both tables now live on GCP Cloud SQL (x9lab-db, migrated 2026-12-18). Reads Cloud SQL via getGcpSqlPool() first,
// falling back to legacy Supabase only when no Cloud SQL URL is configured.
// Returns null on a failed read (empty state); fields are null when the table holds nothing, never filled in.
import { getGcpSqlPool } from '@/lib/gcp-sql'
import { createAdminClient } from '@/lib/supabase'
import { logOnce } from '@/lib/log'

type N = string | number | null
const num = (v: N | undefined) => (v == null || v === '' ? null : Number(v))

/** The parts the fit splits a gap into. They add up to the gap against the ride & run group (old_gap), not the matched group's gap: the build was written before that group. */
export type GapParts = { veloSlot: number | null; aim: number | null; scatter: number | null; usageCount: number | null; platoon: number | null; unexplained: number | null }

export type ReportPitch = {
  type: string; pitches: number; velo: number | null; slot: number | null; ivb: number | null; hb: number | null
  /** ride and run minus what his arm angle and speed usually give for this pitch type (inches) */
  ivbVsExp: number | null; hbVsExp: number | null
  /** his runs saved per 100 pitches; null under the fit's minimum (274 pitches with a run result) */
  ownSaved: number | null
  rideRun: { groupSaved: number | null; gap: number | null; weighted: number | null }
  matched: { groupSaved: number | null; gap: number | null; weighted: number | null; pitchers: number | null; pitches: number | null; label: string | null }
  R: number | null
  parts: GapParts | null
}
export type ReportSeason = { season: number; type: string; pitches: number; velo: number | null; ivb: number | null; hb: number | null }
export type PitcherReport = { pitcherId: number; season: number; hand: 'L' | 'R'; total: number; pitches: ReportPitch[]; trail: ReportSeason[] }

export async function getPitcherReport(pitcherId: number, season: number): Promise<PitcherReport | null> {
  type F = Record<string, N> & { pitch_type: string; p_throws: string; n_pitches: number; baseline_label: string | null }
  type T = { season: number; pitch_type: string; n_pitches: number; velo: N; ivb: N; hb: N }
  let rows: F[] = []
  let trailRows: T[] = []

  const pool = getGcpSqlPool()
  if (pool) {
    try {
      const [fit, trail] = await Promise.all([
        pool.query<F>(
          `SELECT pitch_type,p_throws,n_pitches,velo,slot,ivb,hb,ivb_vs_exp,hb_vs_exp,own_saved,shape_saved,gap,gap_shrunk,old_shape_saved,old_gap,shrink_weight,cohort_pitchers,cohort_rv_n,baseline_label,gap_velo_slot,gap_aim,gap_scatter,gap_usage_count,gap_platoon,gap_unexplained
           FROM public.pitch_shape_pitch_fit
           WHERE season = $1 AND level = 'mlb' AND pitcher_id = $2
           LIMIT 20`,
          [season, pitcherId],
        ),
        pool.query<T>(
          `SELECT season,pitch_type,n_pitches,velo,ivb,hb
           FROM public.pitch_shape_pitcher
           WHERE pitcher_id = $1 AND season >= 2024
           LIMIT 60`,
          [pitcherId],
        ),
      ])
      rows = fit.rows
      trailRows = trail.rows
    } catch (e) {
      logOnce('getPitcherReport:gcp', 'getPitcherReport', 'Cloud SQL error', e instanceof Error ? e.message : String(e))
      return null
    }
  } else {
    const supa = createAdminClient()
    const [fit, trail] = await Promise.all([
      supa.from('pitch_shape_pitch_fit')
        .select('pitch_type,p_throws,n_pitches,velo,slot,ivb,hb,ivb_vs_exp,hb_vs_exp,own_saved,shape_saved,gap,gap_shrunk,old_shape_saved,old_gap,shrink_weight,cohort_pitchers,cohort_rv_n,baseline_label,gap_velo_slot,gap_aim,gap_scatter,gap_usage_count,gap_platoon,gap_unexplained')
        .eq('season', season).eq('level', 'mlb').eq('pitcher_id', pitcherId).limit(20),
      supa.from('pitch_shape_pitcher').select('season,pitch_type,n_pitches,velo,ivb,hb').eq('pitcher_id', pitcherId).gte('season', 2024).limit(60),
    ])
    if (fit.error) { logOnce('getPitcherReport:fit', 'getPitcherReport', 'Supabase error', fit.error.message); return null }
    if (trail.error) { logOnce('getPitcherReport:trail', 'getPitcherReport', 'Supabase error', trail.error.message); return null }
    rows = (fit.data ?? []) as unknown as F[]
    trailRows = (trail.data ?? []) as unknown as T[]
  }

  if (!rows.length) return { pitcherId, season, hand: 'R', total: 0, pitches: [], trail: [] }
  const pitches: ReportPitch[] = rows.map(r => {
    const R = num(r.shrink_weight), oGap = num(r.old_gap)
    const parts = [r.gap_velo_slot, r.gap_aim, r.gap_scatter, r.gap_usage_count, r.gap_platoon, r.gap_unexplained].some(v => v != null)
      ? { veloSlot: num(r.gap_velo_slot), aim: num(r.gap_aim), scatter: num(r.gap_scatter), usageCount: num(r.gap_usage_count), platoon: num(r.gap_platoon), unexplained: num(r.gap_unexplained) } : null
    return {
      type: r.pitch_type, pitches: Number(r.n_pitches), velo: num(r.velo), slot: num(r.slot), ivb: num(r.ivb), hb: num(r.hb), ivbVsExp: num(r.ivb_vs_exp), hbVsExp: num(r.hb_vs_exp),
      ownSaved: num(r.own_saved), R, parts,
      rideRun: { groupSaved: num(r.old_shape_saved), gap: oGap, weighted: oGap != null && R != null ? oGap * R : null },
      matched: { groupSaved: num(r.shape_saved), gap: num(r.gap), weighted: num(r.gap_shrunk), pitchers: num(r.cohort_pitchers), pitches: num(r.cohort_rv_n), label: r.baseline_label },
    }
  }).sort((a, b) => b.pitches - a.pitches)
  const seasons = trailRows.map(t => ({ season: Number(t.season), type: t.pitch_type, pitches: Number(t.n_pitches), velo: num(t.velo), ivb: num(t.ivb), hb: num(t.hb) }))
  return { pitcherId, season, hand: rows[0].p_throws === 'L' ? 'L' : 'R', total: pitches.reduce((s, p) => s + p.pitches, 0), pitches, trail: seasons }
}
