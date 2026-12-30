// src/lib/lab-profile/arsenal-context.ts  (server only)
//
// What his pitch log lacks, read from statcast_pitches (writer: scripts/load_statcast_pitches.py): outs when each pitch was thrown and the run value of it.
// Looked up through the (game_pk, at_bat_number, pitch_number) index, using the games already in his log.
import 'server-only'
import { getGcpSqlPool } from '@/lib/gcp-sql'
import type { Side } from './overview'

export type ContextRow = { key: string; pt: string; stand: Side | null; outs: number | null; rv: number | null }

export async function getPitchContext(pitcherId: number, games: number[]): Promise<ContextRow[] | null> {
  const pool = getGcpSqlPool()
  if (!pool || !games.length) return null
  try {
    const r = await pool.query(
      `SELECT game_pk, at_bat_number, pitch_number, pitch_type, stand, outs_when_up, delta_run_exp
         FROM public.statcast_pitches WHERE game_pk = ANY($1::int[]) AND pitcher = $2 LIMIT 8000`, [games, pitcherId])
    // delta_run_exp is counted for the batting side, so it is turned round: above zero is good for the pitcher.
    return r.rows.map(x => ({ key: `${x.game_pk}:${x.at_bat_number}:${x.pitch_number}`, pt: x.pitch_type, stand: x.stand, outs: x.outs_when_up == null ? null : Number(x.outs_when_up), rv: x.delta_run_exp == null ? null : -Number(x.delta_run_exp) }))
  } catch (e) {
    console.error('[getPitchContext] DB error:', e instanceof Error ? e.message : e)
    return null
  }
}

/** Run value of each pitch type against all, left and right handed hitters: public season totals. */
export type RunValues = Record<'all' | Side, Record<string, { rv: number; n: number }>>
export function runValues(rows: ContextRow[]): RunValues {
  const out: RunValues = { all: {}, L: {}, R: {} }
  for (const x of rows) {
    if (x.rv == null) continue
    for (const s of x.stand ? (['all', x.stand] as const) : (['all'] as const)) { const a = (out[s][x.pt] ??= { rv: 0, n: 0 }); a.rv += x.rv; a.n++ }
  }
  return out
}
