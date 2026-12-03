// src/lib/mlb-test/maps.ts
//
// The pitch maps, hot zones and batted-ball shape behind The MLB test, as one shape for every level so the minors and the majors sit side by side:
//   minors  milb_pitch_maps (scripts/build_milb_pitch_maps.py): per player, role, level and season. Empty until that table is created and loaded; then this returns [] and the page says so.
//   majors  pitch_events (Statcast, 2022 on), aggregated here for ONE player into the same shape. A bounded read (a few thousand pitches, 1,000-row pages), no outside call.
// role 'bat' is the pitches he FACED; role 'pitch' the pitches he THREW. The grid is 12 x 16 quarter-foot squares over the plate (catcher's view); a point is [x, z, outcome] with outcome
// 0 ball, 1 called strike, 2 swing and miss, 3 foul, 4 in play out, 5 in play hit, 6 home run. Every figure keeps its counts: nothing here is smoothed into a rate without them.

import { createAdminClient } from '@/lib/supabase'
import { log } from '@/lib/log'

export const GRID = { x0: -1.5, z0: 0.5, step: 0.25, nx: 12, nz: 16 } as const
export const CELL_KEYS = ['n', 'sw', 'wh', 'cs', 'ab', 'h', 'tb', 'k'] as const
export type Cells = Record<(typeof CELL_KEYS)[number], number[]>
export type Batted = { n: number; gb: number; ld: number; fb: number; pu: number; hard: number; ev_sum: number; ev_n: number; la_sum: number; la_n: number }
export type MapSet = {
  level: string; season: number; role: 'bat' | 'pitch'
  pitches: number; tracked: number; bip: number; szTop: number | null; szBot: number | null
  cells: Cells | null; points: [number, number, number][]; spray: [number, number, number][]
  batted: Batted; monthly: Record<string, Batted>
}

const emptyBatted = (): Batted => ({ n: 0, gb: 0, ld: 0, fb: 0, pu: 0, hard: 0, ev_sum: 0, ev_n: 0, la_sum: 0, la_n: 0 })
const emptyCells = (): Cells => Object.fromEntries(CELL_KEYS.map(k => [k, new Array(GRID.nx * GRID.nz).fill(0)])) as Cells
const num = (v: unknown): number | null => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v))

type MapDb = { level: string; season: number; role: 'bat' | 'pitch'; pitches: number; tracked: number; bip: number; sz_top: string | number | null; sz_bot: string | number | null; cells: (Cells & Record<string, unknown>) | null; points: [number, number, number][] | null; spray: [number, number, number][] | null; batted: Batted | null; monthly: Record<string, Batted> | null }

/** His minor-league maps, one per level and season. [] when the table does not exist yet, has nothing for him, or cannot be read (logged). */
export async function loadMinorMaps(id: number, role: 'bat' | 'pitch'): Promise<MapSet[]> {
  const { data, error } = await createAdminClient().from('milb_pitch_maps').select('level,season,role,pitches,tracked,bip,sz_top,sz_bot,cells,points,spray,batted,monthly').eq('player_id', id).eq('role', role).order('season', { ascending: true })
  if (error) { if (!/does not exist|schema cache/i.test(error.message)) log.error('loadMinorMaps', 'Supabase error:', error.message); return [] }
  return ((data ?? []) as unknown as MapDb[]).map(r => ({
    level: r.level, season: Number(r.season), role: r.role, pitches: Number(r.pitches), tracked: Number(r.tracked), bip: Number(r.bip), szTop: num(r.sz_top), szBot: num(r.sz_bot),
    cells: r.cells ? (Object.fromEntries(CELL_KEYS.map(k => [k, (r.cells![k] as number[]) ?? new Array(GRID.nx * GRID.nz).fill(0)])) as Cells) : null,
    points: r.points ?? [], spray: r.spray ?? [], batted: { ...emptyBatted(), ...(r.batted ?? {}) }, monthly: Object.fromEntries(Object.entries(r.monthly ?? {}).map(([m, b]) => [m, { ...emptyBatted(), ...b }])),
  }))
}

type PitchRow = { game_date: string; plate_x: number | string | null; plate_z: number | string | null; sz_top: number | string | null; sz_bot: number | string | null; description: string | null; events: string | null; launch_speed: number | string | null; launch_angle: number | string | null; bb_type: string | null }
const HIT_TB: Record<string, number> = { single: 1, double: 2, triple: 3, home_run: 4 }
const NOT_AB = new Set(['walk', 'intent_walk', 'hit_by_pitch', 'sac_fly', 'sac_bunt', 'sac_fly_double_play', 'sac_bunt_double_play', 'catcher_interf'])
const TRAJ: Record<string, 'gb' | 'ld' | 'fb' | 'pu'> = { ground_ball: 'gb', line_drive: 'ld', fly_ball: 'fb', popup: 'pu' }

function code(desc: string | null, ev: string | null): number {
  const d = desc ?? ''
  if (d === 'hit_into_play' || d === 'hit_into_play_score' || d === 'hit_into_play_no_out') return ev === 'home_run' ? 6 : ev && HIT_TB[ev] ? 5 : 4
  if (d === 'called_strike') return 1
  if (d === 'swinging_strike' || d === 'swinging_strike_blocked' || d === 'foul_tip' || d === 'missed_bunt') return 2
  if (d === 'foul' || d === 'foul_bunt' || d === 'bunt_foul_tip') return 3
  return 0
}

const thin = <T,>(a: T[], cap: number): T[] => (a.length <= cap ? a : Array.from({ length: cap }, (_, i) => a[Math.floor((i * a.length) / cap)]))

/** His major-league maps from pitch_events (2022 on), one per season, in the same shape as the minors. [] when he has no pitches there or the read fails (logged). */
export async function loadMajorMaps(id: number, role: 'bat' | 'pitch'): Promise<MapSet[]> {
  const db = createAdminClient()
  const rows: PitchRow[] = []
  for (let page = 0; page < 25; page++) {
    const { data, error } = await db.from('pitch_events').select('game_date,plate_x,plate_z,sz_top,sz_bot,description,events,launch_speed,launch_angle,bb_type').eq(role === 'bat' ? 'batter_id' : 'pitcher_id', id).order('game_date', { ascending: true }).order('id', { ascending: true }).range(page * 1000, page * 1000 + 999)
    if (error) { log.error('loadMajorMaps', 'Supabase error:', error.message); return [] }
    const got = (data ?? []) as unknown as PitchRow[]
    rows.push(...got)
    if (got.length < 1000) break
  }
  const by = new Map<number, PitchRow[]>()
  for (const r of rows) { const y = Number(r.game_date.slice(0, 4)); by.set(y, [...(by.get(y) ?? []), r]) }
  return [...by.entries()].sort((a, b) => a[0] - b[0]).map(([season, rs]) => {
    const cells = emptyCells(), batted = emptyBatted(), monthly: Record<string, Batted> = {}
    const points: [number, number, number][] = []
    let tracked = 0, bip = 0, szT = 0, szB = 0, szN = 0
    for (const r of rs) {
      const px = num(r.plate_x), pz = num(r.plate_z), c = code(r.description, r.events)
      const month = r.game_date.slice(0, 7)
      if (px != null && pz != null) {
        tracked++
        points.push([Math.round(px * 100) / 100, Math.round(pz * 100) / 100, c])
        const t = num(r.sz_top), b = num(r.sz_bot)
        if (t != null && b != null) { szT += t; szB += b; szN++ }
        const ix = Math.floor((px - GRID.x0) / GRID.step), iz = Math.floor((pz - GRID.z0) / GRID.step)
        if (ix >= 0 && ix < GRID.nx && iz >= 0 && iz < GRID.nz) {
          const k = iz * GRID.nx + ix
          cells.n[k]++
          if (c >= 2) cells.sw[k]++
          if (c === 2) cells.wh[k]++
          if (c === 1) cells.cs[k]++
          if (r.events) {   // the pitch that ended the plate appearance
            if (!NOT_AB.has(r.events)) cells.ab[k]++
            if (HIT_TB[r.events]) { cells.h[k]++; cells.tb[k] += HIT_TB[r.events] }
            if (r.events === 'strikeout' || r.events === 'strikeout_double_play') cells.k[k]++
          }
        }
      }
      if (c >= 4) {
        bip++
        const ev = num(r.launch_speed), la = num(r.launch_angle), t = r.bb_type ? TRAJ[r.bb_type] : undefined
        for (const d of [batted, (monthly[month] ??= emptyBatted())]) {
          if (t) { d.n++; d[t]++ }
          if (ev != null) { d.ev_sum += ev; d.ev_n++; if (ev >= 95) d.hard++ }
          if (la != null) { d.la_sum += la; d.la_n++ }
        }
      }
    }
    return { level: 'mlb', season, role, pitches: rs.length, tracked, bip, szTop: szN ? szT / szN : null, szBot: szN ? szB / szN : null, cells: tracked ? cells : null, points: thin(points, 300), spray: [], batted, monthly }
  })
}

/** Adds the maps of several seasons at one level into one (counts add, points are thinned, the strike zone is the tracked-pitch-weighted mean). */
export function combine(sets: MapSet[]): MapSet | null {
  if (!sets.length) return null
  const out: MapSet = { level: sets[0].level, season: 0, role: sets[0].role, pitches: 0, tracked: 0, bip: 0, szTop: null, szBot: null, cells: null, points: [], spray: [], batted: emptyBatted(), monthly: {} }
  let szT = 0, szB = 0, szW = 0
  for (const s of sets) {
    out.pitches += s.pitches; out.tracked += s.tracked; out.bip += s.bip
    if (s.szTop != null && s.szBot != null && s.tracked) { szT += s.szTop * s.tracked; szB += s.szBot * s.tracked; szW += s.tracked }
    if (s.cells) { out.cells ??= emptyCells(); for (const k of CELL_KEYS) s.cells[k].forEach((v, i) => { out.cells![k][i] += v }) }
    out.points.push(...s.points); out.spray.push(...s.spray)
    for (const k of Object.keys(out.batted) as (keyof Batted)[]) out.batted[k] += s.batted[k]
    for (const [m, b] of Object.entries(s.monthly)) { const d = (out.monthly[m] ??= emptyBatted()); for (const k of Object.keys(d) as (keyof Batted)[]) d[k] += b[k] }
  }
  out.szTop = szW ? szT / szW : null; out.szBot = szW ? szB / szW : null
  out.points = thin(out.points, 300); out.spray = thin(out.spray, 200)
  return out
}
