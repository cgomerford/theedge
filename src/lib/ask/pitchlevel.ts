// src/lib/ask/pitchlevel.ts
//
// The ball-in-play path of "Ask the stats": questions the MLB stat API cannot answer ("Bryce Harper hits at 95 mph or harder", "line drives over 100 mph")
// are answered from our own pitch table, pitch_events (Statcast, 2022-04 onward). One row per season, built from the pitch that ended each plate appearance in play:
// it carries exit velocity, launch angle, batted-ball type, the result, and the count, outs, inning and runners at that moment.
// Situations reuse the same codes as everywhere else on the site (chipToPa in stats-query-catalog.ts), so "with RISP" means the same thing here.
// pitch_events has no game type, ballpark or team, so those filters cannot be combined with this path (the caller says so).
// Read-only. Reads are paginated (PostgREST returns at most 1,000 rows), numeric columns come back as strings so everything is coerced with Number().

import { createAdminClient } from '@/lib/supabase'
import { chipToPa } from '@/lib/stats-query-catalog'
import type { AskSpec } from '@/lib/ask/spec'
import { log } from '@/lib/log'

export const PITCH_TABLE_FIRST_SEASON = 2022
const PAGE = 1000, MAX_PAGES = 40
export const ZONE_GROUPS: Record<string, number[]> = { heart: [5], in_zone: [1, 2, 3, 4, 5, 6, 7, 8, 9], out_zone: [11, 12, 13, 14] }
const HIT = ['single', 'double', 'triple', 'home_run'], XBH = ['double', 'triple', 'home_run']

type Row = { game_date: string; events: string; launch_speed: number | string | null; launch_angle: number | string | null; estimated_woba: number | string | null; on_1b: number | null; on_2b: number | null; on_3b: number | null }
export type PitchSeason = { season: number; bbe: number; hits: number; hr: number; avgEv: number | null; maxEv: number | null; avgLa: number | null; xwoba: number | null }

const num = (v: number | string | null): number | null => (v == null || v === '' ? null : Number.isFinite(Number(v)) ? Number(v) : null)

/**
 * Every ball in play that matches the filters in one season, as raw rows (paginated, 1,000 a page). Shared by the season summary below and by the
 * "every instance" list, so the two can never apply different filters. `columns` is what to select. Throws when the table cannot be read.
 */
export async function ballsInPlayRows<T extends Row>(playerId: number, role: 'hitting' | 'pitching', spec: AskSpec, season: number, opponentId: number | null, columns: string, limit = MAX_PAGES * PAGE): Promise<T[]> {
  const db = createAdminClient()
  const pa = spec.situation ? chipToPa(spec.situation, role) : null
  const rows: T[] = []
  for (let page = 0; page * PAGE < limit; page++) {
    let q = db.from('pitch_events')
      .select(columns)
      .eq(role === 'hitting' ? 'batter_id' : 'pitcher_id', playerId)
      .gte('game_date', `${season}-01-01`).lte('game_date', `${season}-12-31`)
      .not('events', 'is', null).not('bb_type', 'is', null).not('launch_speed', 'is', null)
    if (spec.ev_min != null) q = q.gte('launch_speed', spec.ev_min)
    if (spec.ev_max != null) q = q.lte('launch_speed', spec.ev_max)
    if (spec.la_min != null) q = q.gte('launch_angle', spec.la_min)
    if (spec.la_max != null) q = q.lte('launch_angle', spec.la_max)
    if (spec.bb_type) q = q.eq('bb_type', spec.bb_type)
    if (spec.result === 'extra_base_hit') q = q.in('events', XBH)
    else if (spec.result === 'hit') q = q.in('events', HIT)
    else if (spec.result === 'out') q = q.not('events', 'in', `(${HIT.join(',')})`)
    else if (spec.result) q = q.eq('events', spec.result)
    if (spec.pitch_type) q = q.eq('pitch_type', spec.pitch_type)
    if (opponentId) q = q.eq(role === 'hitting' ? 'pitcher_id' : 'batter_id', opponentId)
    if (spec.date_from) q = q.gte('game_date', spec.date_from)
    if (spec.date_to) q = q.lte('game_date', spec.date_to)
    if (spec.velo_min != null) q = q.gte('release_speed', spec.velo_min)
    if (spec.velo_max != null) q = q.lte('release_speed', spec.velo_max)
    if (spec.zone) {
      // Savant zones: 1-9 are the cells of the strike zone (5 is the middle), 11-14 are the four areas outside it. heart, in_zone and out_zone are groups of those.
      const z = ZONE_GROUPS[spec.zone]
      q = z ? q.in('zone', z) : q.eq('zone', Number(spec.zone))
    }
    if (spec.inning_from != null) q = q.gte('inning', spec.inning_from)
    if (spec.inning_to != null) q = q.lte('inning', spec.inning_to)
    if (spec.balls != null) q = q.eq('balls', spec.balls)
    if (spec.strikes != null) q = q.eq('strikes', spec.strikes)
    if (spec.outs != null) q = q.eq('outs_when_up', spec.outs)
    if (spec.stand) q = q.eq('stand', spec.stand)
    if (spec.p_throws) q = q.eq('p_throws', spec.p_throws)
    if (pa?.inning_from != null) q = q.gte('inning', pa.inning_from)
    if (pa?.inning_to != null) q = q.lte('inning', pa.inning_to)
    if (pa?.outs) q = q.in('outs_when_up', pa.outs)
    if (pa?.stand) q = q.eq('stand', pa.stand)
    if (pa?.p_throws) q = q.eq('p_throws', pa.p_throws)
    if (pa?.last_balls != null) q = q.eq('balls', pa.last_balls)
    if (pa?.last_strikes != null) q = q.eq('strikes', pa.last_strikes)
    const { data, error } = await q.order('game_date', { ascending: true }).order('id', { ascending: true }).range(page * PAGE, page * PAGE + PAGE - 1)
    if (error) { log.error('ballsInPlayRows', 'Supabase error:', error.message); throw new Error(error.message) }
    const got = (data ?? []) as unknown as T[]
    rows.push(...got)
    if (got.length < PAGE) break
  }
  // runners on base are three columns (the runner's id, or null), turned into the same 1/2/4 bitmask the plate-appearance engine uses
  return pa?.base_states ? rows.filter(r => pa.base_states!.includes((r.on_1b ? 1 : 0) + (r.on_2b ? 2 : 0) + (r.on_3b ? 4 : 0))) : rows
}

/** The batted balls this person hit (role hitting) or allowed (pitching), per season. Throws if the table cannot be read, so the caller can say "unavailable". */
export async function battedBalls(playerId: number, role: 'hitting' | 'pitching', spec: AskSpec, from: number, to: number, opponentId: number | null): Promise<PitchSeason[]> {
  const out: PitchSeason[] = []
  for (let season = from; season <= to; season++) {
    const kept = await ballsInPlayRows<Row>(playerId, role, spec, season, opponentId, 'game_date,events,launch_speed,launch_angle,estimated_woba,on_1b,on_2b,on_3b')
    if (!kept.length) continue
    const evs = kept.map(r => num(r.launch_speed)).filter((v): v is number => v != null)
    const las = kept.map(r => num(r.launch_angle)).filter((v): v is number => v != null)
    const xs = kept.map(r => num(r.estimated_woba)).filter((v): v is number => v != null)
    const mean = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null)
    out.push({
      season, bbe: kept.length, hits: kept.filter(r => HIT.includes(r.events)).length, hr: kept.filter(r => r.events === 'home_run').length,
      avgEv: mean(evs), maxEv: evs.length ? Math.max(...evs) : null, avgLa: mean(las), xwoba: mean(xs),
    })
  }
  return out
}
