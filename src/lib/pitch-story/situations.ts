// src/lib/pitch-story/situations.ts
//
// The "When he throws it" data: one pitcher's one pitch type in one regular season, split by count, batter side, runners, time through the order and the pitch before it.
// Reads pitch_events through the read-only function pitch_story_situations (supabase/migrations/20261218110000_pitch_story_situations.sql, the VM Postgres). Never calls Savant.
// Returns null on failure (logged); the page then shows an empty state, nothing estimated.
import { createAdminClient } from '@/lib/supabase'

export type SitCell = { key: string | number | null; balls?: number; strikes?: number; n_all: number; n: number; swings: number; whiffs: number; x_num: number; x_den: number }
export type Situations = {
  total: { n_all: number; n: number; swings: number; whiffs: number }
  counts: SitCell[]
  side: SitCell[]      // key 'same' | 'opp'
  bases: SitCell[]     // key 'empty' | 'first' | 'risp'
  tto: SitCell[]       // key 1 | 2 | 3 (3 = third time or later)
  prev: { key: string; n: number; swings: number; whiffs: number }[]   // key '' = first pitch of the plate appearance
}

const N = (v: unknown) => (v == null || Number.isNaN(Number(v)) ? 0 : Number(v))
const cell = (r: Record<string, unknown>): SitCell => ({
  key: r.key == null ? null : typeof r.key === 'number' ? r.key : String(r.key), balls: r.balls == null ? undefined : N(r.balls), strikes: r.strikes == null ? undefined : N(r.strikes),
  n_all: N(r.n_all), n: N(r.n), swings: N(r.swings), whiffs: N(r.whiffs), x_num: N(r.x_num), x_den: N(r.x_den),
})

export async function getPitchSituations(pitcherId: number, type: string, season: number): Promise<Situations | null> {
  if (!Number.isInteger(pitcherId) || pitcherId <= 0 || !/^[A-Z]{2}$/.test(type) || !Number.isInteger(season)) return null
  const { data, error } = await createAdminClient().rpc('pitch_story_situations', { p_pitcher: pitcherId, p_type: type, p_season: season })
  if (error || !data) {
    console.error('[getPitchSituations] DB error:', error?.message ?? 'no data')
    return null
  }
  const d = data as Record<string, Record<string, unknown>[] & Record<string, unknown>>
  const arr = (k: string) => (Array.isArray(d[k]) ? (d[k] as Record<string, unknown>[]) : [])
  const t = d.total as Record<string, unknown>
  return {
    total: { n_all: N(t?.n_all), n: N(t?.n), swings: N(t?.swings), whiffs: N(t?.whiffs) },
    counts: arr('counts').map(cell), side: arr('side').map(cell), bases: arr('bases').map(cell), tto: arr('tto').map(cell),
    prev: arr('prev').map(r => ({ key: r.key == null ? '' : String(r.key), n: N(r.n), swings: N(r.swings), whiffs: N(r.whiffs) })),
  }
}
