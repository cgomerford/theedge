// src/lib/mlb-test/data.ts
//
// Server-side readers for The MLB test. They read ONLY precomputed rows (milb_pa and player_mlb_outcome, written by scripts/build_milb_pa.py and scripts/build_player_mlb_outcome.py); nothing here
// calls an outside API, and one player's page is a bounded read (a few thousand plate appearances at most, in 1,000-row pages because PostgREST caps a response at 1,000).
// numeric columns come back as strings, so they are coerced with Number(). A failed read logs "[fnName] Supabase error:" and returns null / [] — never invented numbers.

import { createAdminClient } from '@/lib/supabase'
import type { Outcome, PaRow } from '@/lib/mlb-test/aggregate'
import type { Tier, WatchBucket } from '@/lib/mlb-test/config'
import { closestShapes, type MlbShape, type Shape } from '@/lib/milb-shape/closest'
import { MIN_MLB_POOL_PITCHES, MIN_SHAPE_PITCHES } from '@/lib/mlb-test/config'
import { log } from '@/lib/log'

const PA_COLS = 'game_pk,at_bat_number,game_date,season,level,batter_id,pitcher_id,event_type,is_ab,is_hit,balls,strikes,outs,inning,on_1b,on_2b,on_3b'
// `pitches` exists only after migration 20261114130000_milb_pa_pitches.sql: ask for it, and if the database says the column is not there, read without it (counts then show as a dash) and remember that for a minute
let pitchesColumn: { ok: boolean; at: number } = { ok: true, at: 0 }
const wantPitches = () => (Date.now() - pitchesColumn.at > 60_000 ? true : pitchesColumn.ok)
const MAX_PAGES = 12

type OutcomeDb = { player_id: number; role: string; full_name: string | null; tier: Tier; mlb_sample: number; mlb_ip: string | number | null; mlb_rel_ops: string | number | null; debut_date: string | null; tier_rule: string }
const toOutcome = (r: OutcomeDb): Outcome => ({ player_id: r.player_id, full_name: r.full_name, tier: r.tier, mlb_sample: Number(r.mlb_sample), mlb_ip: r.mlb_ip == null ? null : Number(r.mlb_ip), mlb_rel_ops: r.mlb_rel_ops == null ? null : Number(r.mlb_rel_ops), debut_date: r.debut_date })

export type FoundPlayer = { id: number; name: string; roles: ('bat' | 'pitch')[]; tier: Tier }

/** Players in the table (everyone with a plate appearance at a level we load) whose name contains the text. One row per player. */
export async function searchPlayers(q: string): Promise<FoundPlayer[]> {
  const clean = q.replace(/[%_,()]/g, ' ').trim().slice(0, 40)
  if (clean.length < 2) return []
  const { data, error } = await createAdminClient().from('player_mlb_outcome').select('player_id,role,full_name,tier,mlb_sample').ilike('full_name', `%${clean}%`).limit(40)
  if (error) { log.error('searchPlayers', 'Supabase error:', error.message); return [] }
  const by = new Map<number, FoundPlayer>()
  for (const r of (data ?? []) as { player_id: number; role: 'bat' | 'pitch'; full_name: string | null; tier: Tier }[]) {
    const cur = by.get(r.player_id)
    if (cur) cur.roles.push(r.role)
    else by.set(r.player_id, { id: r.player_id, name: r.full_name ?? String(r.player_id), roles: [r.role], tier: r.tier })
  }
  return [...by.values()].slice(0, 12)
}

/** Recent debutants to suggest on the empty page: players who reached the majors briefly, newest first. All of them have plate appearances in the table. */
export async function suggestedPlayers(limit = 6): Promise<FoundPlayer[]> {
  const { data, error } = await createAdminClient().from('player_mlb_outcome').select('player_id,role,full_name,tier,debut_date').eq('role', 'bat').in('tier', ['brief', 'regular']).not('debut_date', 'is', null).order('debut_date', { ascending: false }).limit(limit)
  if (error) { log.error('suggestedPlayers', 'Supabase error:', error.message); return [] }
  return ((data ?? []) as { player_id: number; full_name: string | null; tier: Tier }[]).map(r => ({ id: r.player_id, name: r.full_name ?? String(r.player_id), roles: ['bat'], tier: r.tier }))
}

async function allPa(col: 'batter_id' | 'pitcher_id', id: number): Promise<PaRow[] | null> {
  const db = createAdminClient()
  const out: PaRow[] = []
  for (let page = 0; page < MAX_PAGES; page++) {
    const run = (cols: string) => db.from('milb_pa').select(cols).eq(col, id).order('game_date', { ascending: true }).order('game_pk', { ascending: true }).order('at_bat_number', { ascending: true }).range(page * 1000, page * 1000 + 999)
    let { data, error } = await run(wantPitches() ? `${PA_COLS},pitches` : PA_COLS)
    if (error && /pitches/.test(error.message)) { pitchesColumn = { ok: false, at: Date.now() }; ({ data, error } = await run(PA_COLS)) }
    else if (!error && wantPitches()) pitchesColumn = { ok: true, at: Date.now() }
    if (error) { log.error('loadMlbTestPlayer', 'Supabase error:', error.message); return null }
    const got = (data ?? []) as unknown as PaRow[]
    out.push(...got)
    if (got.length < 1000) break
  }
  return out
}

async function outcomesFor(ids: number[], role: 'bat' | 'pitch'): Promise<Map<number, Outcome>> {
  const db = createAdminClient()
  const map = new Map<number, Outcome>()
  for (let i = 0; i < ids.length; i += 150) {
    const { data, error } = await db.from('player_mlb_outcome').select('player_id,role,full_name,tier,mlb_sample,mlb_ip,mlb_rel_ops,debut_date,tier_rule').eq('role', role).in('player_id', ids.slice(i, i + 150))
    if (error) { log.error('loadMlbTestPlayer', 'outcomes Supabase error:', error.message); continue }
    for (const r of (data ?? []) as OutcomeDb[]) map.set(r.player_id, toOutcome(r))
  }
  return map
}

export type MlbTestPlayer = {
  id: number; name: string; role: 'bat' | 'pitch'; rows: PaRow[]
  /** his own major-league outcome, if he has one (the tier is what he has done so far) */
  self: (Outcome & { tier_rule: string }) | null
  /** the tier of every opponent he faced, from the opposite role's rows */
  outcomes: Map<number, Outcome>
  hasBoth: boolean
}

/** Everything the page needs for one player: his plate appearances (as batter, or as pitcher), his own outcome and each opponent's. null when he has no plate appearances in the table. */
export async function loadMlbTestPlayer(id: number, wanted?: 'bat' | 'pitch'): Promise<MlbTestPlayer | null> {
  const [bat, pit] = await Promise.all([allPa('batter_id', id), allPa('pitcher_id', id)])
  if (bat == null || pit == null) return null
  const role: 'bat' | 'pitch' = wanted === 'bat' && bat.length ? 'bat' : wanted === 'pitch' && pit.length ? 'pitch' : bat.length >= pit.length ? 'bat' : 'pitch'
  const rows = role === 'bat' ? bat : pit
  if (!rows.length) return null
  const oppRole = role === 'bat' ? 'pitch' : 'bat'
  const oppIds = [...new Set(rows.map(r => (role === 'bat' ? r.pitcher_id : r.batter_id)))]
  const [outcomes, selfMap] = await Promise.all([outcomesFor(oppIds, oppRole), outcomesFor([id], role)])
  const self = selfMap.get(id)
  const { data: rule } = await createAdminClient().from('player_mlb_outcome').select('tier_rule,full_name').eq('player_id', id).eq('role', role).limit(1)
  const r0 = ((rule ?? []) as { tier_rule: string; full_name: string | null }[])[0]
  return {
    id, name: self?.full_name ?? r0?.full_name ?? String(id), role, rows, outcomes,
    self: self ? { ...self, tier_rule: r0?.tier_rule ?? '' } : null,
    hasBoth: bat.length > 0 && pit.length > 0,
  }
}


export type SimilarArm = {
  opponentId: number; opponentName: string; pitchType: string; hand: string; nPitches: number
  /** the nearest major-league pitcher's average pitch of the same type and hand, and how far off in standard-deviation units */
  comp: { pitcherId: number; name: string; teamAbbr: string; distance: number }
}

type ShapeRow = { pitcher_id: number; pitcher_name: string; pitch_type: string; p_throws: string; n_pitches: number; velo: string | number; ivb: string | number; hb: string | number; slot: string | number }

/**
 * For opposing pitchers who have tracked pitches in our shape tables (Triple-A and the Florida State League only; Double-A and below have no pitch tracking), find the major-league pitcher
 * whose average pitch of the same type and hand is nearest to his main pitch on speed, ride, run and arm angle. Physical shape only, no results. One read of the minor-league table for the ids,
 * then one read of the major-league pool per (pitch type, hand) needed. Opponents with no tracked pitches are simply absent (the page says how many).
 */
export async function loadSimilarArms(opponents: { id: number; name: string }[]): Promise<SimilarArm[]> {
  if (!opponents.length) return []
  const db = createAdminClient()
  const mine: ShapeRow[] = []
  for (let i = 0; i < opponents.length; i += 100) {
    const { data, error } = await db.from('pitch_shape_pitcher_milb').select('pitcher_id,pitcher_name,pitch_type,p_throws,n_pitches,velo,ivb,hb,slot').in('pitcher_id', opponents.slice(i, i + 100).map(o => o.id)).gte('n_pitches', MIN_SHAPE_PITCHES)
    if (error) { log.error('loadSimilarArms', 'Supabase error:', error.message); return [] }
    mine.push(...((data ?? []) as ShapeRow[]))
  }
  // his main pitch: the type with the most tracked pitches (summed over levels and seasons)
  const tot = new Map<string, { row: ShapeRow; n: number }>()
  for (const r of mine) {
    const k = `${r.pitcher_id}|${r.pitch_type}`
    const cur = tot.get(k)
    if (!cur || Number(r.n_pitches) > Number(cur.row.n_pitches)) tot.set(k, { row: r, n: (cur?.n ?? 0) + Number(r.n_pitches) })
    else cur.n += Number(r.n_pitches)
  }
  const main = new Map<number, { row: ShapeRow; n: number }>()
  for (const v of tot.values()) { const c = main.get(v.row.pitcher_id); if (!c || v.n > c.n) main.set(v.row.pitcher_id, v) }
  if (!main.size) return []

  const { data: sdata } = await db.from('pitch_shape_pitcher').select('season').order('season', { ascending: false }).limit(1)
  const season = Number((sdata as { season: number }[] | null)?.[0]?.season)
  if (!season) return []
  const pools = new Map<string, MlbShape[]>()
  const keys = [...new Set([...main.values()].map(v => `${v.row.pitch_type}|${v.row.p_throws}`))]
  await Promise.all(keys.map(async k => {
    const [type, hand] = k.split('|')
    const { data, error } = await db.from('pitch_shape_pitcher').select('pitcher_id,pitcher_name,team_abbr,n_pitches,velo,ivb,hb,slot').eq('season', season).eq('pitch_type', type).eq('p_throws', hand).gte('n_pitches', MIN_MLB_POOL_PITCHES).limit(1000)
    if (error) { log.error('loadSimilarArms', 'pool Supabase error:', error.message); return }
    pools.set(k, ((data ?? []) as { pitcher_id: number; pitcher_name: string; team_abbr: string | null; n_pitches: number; velo: string; ivb: string; hb: string; slot: string }[])
      .map(r => ({ pitcherId: r.pitcher_id, name: r.pitcher_name, teamAbbr: r.team_abbr ?? '', nPitches: Number(r.n_pitches), velo: Number(r.velo), ivb: Number(r.ivb), hb: Number(r.hb), slot: Number(r.slot) })))
  }))
  const out: SimilarArm[] = []
  for (const [id, v] of main) {
    const pool = pools.get(`${v.row.pitch_type}|${v.row.p_throws}`)
    if (!pool?.length) continue
    const target: Shape = { velo: Number(v.row.velo), ivb: Number(v.row.ivb), hb: Number(v.row.hb), slot: Number(v.row.slot) }
    const c = closestShapes(target, pool.filter(m => m.pitcherId !== id), 1)[0]
    if (!c) continue
    out.push({ opponentId: id, opponentName: opponents.find(o => o.id === id)?.name ?? v.row.pitcher_name, pitchType: v.row.pitch_type, hand: v.row.p_throws, nPitches: v.n, comp: { pitcherId: c.pitcherId, name: c.name, teamAbbr: c.teamAbbr, distance: c.distance } })
  }
  return out
}


export type WatchRow = {
  bucket: WatchBucket; level: string; role: 'bat' | 'pitch'; rank: number; playerId: number; name: string; season: number; age: number | null; sample: number
  edge: number | null; isoEdge: number | null; kPct: number | null; bbPct: number | null; vsMlbSample: number; vsMlbObp: number | null; overallObp: number | null; oppIndex: number | null
  mlbTier: Tier | null; mlbSample: number; reason: string
}
type WatchDb = { bucket: WatchBucket; level: string; role: 'bat' | 'pitch'; rank: number; player_id: number; full_name: string | null; season: number; age: string | number | null; sample: number; edge: string | number | null; iso_edge: string | number | null; k_pct: string | number | null; bb_pct: string | number | null; vs_mlb_sample: number | null; vs_mlb_obp: string | number | null; overall_obp: string | number | null; opp_index: string | number | null; mlb_tier: Tier | null; mlb_sample: number | null; reason: string }
const nz = (v: string | number | null): number | null => (v == null ? null : Number(v))

/** The home-screen watchlist (mlb_test_watchlist, rebuilt nightly): every row, ordered by bucket, level and rank. [] when the table has nothing yet or cannot be read (logged). */
export async function loadWatchlist(): Promise<WatchRow[]> {
  const db = createAdminClient()
  const out: WatchRow[] = []
  for (let page = 0; page < 5; page++) {
    const { data, error } = await db.from('mlb_test_watchlist').select('*').order('bucket').order('level').order('rank').range(page * 1000, page * 1000 + 999)
    if (error) { if (!/does not exist|schema cache/i.test(error.message)) log.error('loadWatchlist', 'Supabase error:', error.message); return [] }
    const got = (data ?? []) as unknown as WatchDb[]
    out.push(...got.map(r => ({ bucket: r.bucket, level: r.level, role: r.role, rank: r.rank, playerId: r.player_id, name: r.full_name ?? `Player ${r.player_id}`, season: Number(r.season), age: nz(r.age), sample: r.sample, edge: nz(r.edge), isoEdge: nz(r.iso_edge), kPct: nz(r.k_pct), bbPct: nz(r.bb_pct), vsMlbSample: r.vs_mlb_sample ?? 0, vsMlbObp: nz(r.vs_mlb_obp), overallObp: nz(r.overall_obp), oppIndex: nz(r.opp_index), mlbTier: r.mlb_tier, mlbSample: r.mlb_sample ?? 0, reason: r.reason })))
    if (got.length < 1000) break
  }
  return out
}
