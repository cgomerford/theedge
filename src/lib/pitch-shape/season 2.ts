import 'server-only'
// src/lib/pitch-shape/season.ts
//
// The MLB season the Pitch Shape Lab shows when none is asked for: the newest season with rows in pitch_shape_pitcher (cached for six hours), else a calendar rule (January and February
// still count as last season). Replaces `new Date().getFullYear()`, which emptied every pitcher view on 1 January until the new season's first rows were written.
import { createAdminClient } from '@/lib/supabase'
import { logOnce } from '@/lib/log'

const TTL = 6 * 60 * 60 * 1000
let hit: { at: number; v: number } | null = null

/** calendar fallback: March on is the new season, January and February belong to the last one */
export const calendarSeason = (d = new Date()) => (d.getMonth() < 2 ? d.getFullYear() - 1 : d.getFullYear())

export async function latestMlbSeason(): Promise<number> {
  if (hit && Date.now() - hit.at < TTL) return hit.v
  const { data, error } = await createAdminClient().from('pitch_shape_pitcher').select('season').order('season', { ascending: false }).limit(1)
  if (error) { logOnce('shape.season', 'latestMlbSeason', 'Supabase error', error.message); return calendarSeason() }
  const v = Number((data as unknown as { season: number }[] | null)?.[0]?.season) || calendarSeason()
  hit = { at: Date.now(), v }
  return v
}

const throwsCache = new Map<number, { at: number; v: 'L' | 'R' | null }>()
/** Which hand a pitcher throws with, from his newest pitch_shape_pitcher row (MLB), then pitch_shape_pitcher_milb; null when neither has him. So a link that names a pitcher but no hand
 * opens the right board (a left-hander used to land on the right-handers' board and read "not on the board"). */
export async function pitcherThrows(id: number): Promise<'L' | 'R' | null> {
  const c = throwsCache.get(id)
  if (c && Date.now() - c.at < TTL) return c.v
  const supa = createAdminClient()
  let v: 'L' | 'R' | null = null
  for (const table of ['pitch_shape_pitcher', 'pitch_shape_pitcher_milb']) {
    const { data, error } = await supa.from(table).select('p_throws').eq('pitcher_id', id).order('season', { ascending: false }).limit(1)
    if (error) { logOnce(`shape.throws.${table}`, 'pitcherThrows', 'Supabase error', error.message); continue }
    const t = (data as unknown as { p_throws: string }[] | null)?.[0]?.p_throws
    if (t === 'L' || t === 'R') { v = t; break }
  }
  throwsCache.set(id, { at: Date.now(), v })
  return v
}
