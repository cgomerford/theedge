// src/lib/similar-pitchers/data.ts
//
// Server-only reader for the Pitching Lab's Similar pitchers tab: pitcher_comps, written by scripts/build_pitcher_comps.py. Returns null on a read error (logged) and also when the pitcher has no comps
// (under 300 pitches, no release data, or the table not built yet), so the page shows an empty state rather than an invented one. numeric columns arrive as strings, so every figure is coerced.

import { createAdminClient } from '@/lib/supabase'
import { withStaleWhileRevalidate } from '@/lib/savant-cache'
import { log } from '@/lib/log'
import { GRID_KEYS, type Dist, type DeliveryKey, type Comp, type CompsData, type CompLine, type Delivery, type GridComp, type GridKey, type PitchCard, type PitchGrid, type TargetPitch } from './types'

export type Raw = Record<string, unknown>
const n = (v: unknown): number | null => (v == null || v === '' ? null : Number.isFinite(Number(v)) ? Number(v) : null)
const nz = (v: unknown): number => n(v) ?? 0
const card = (c: Raw | null | undefined): PitchCard | null => (c ? { n: nz(c.n), usage: n(c.usage), velo: n(c.velo), ivb: n(c.ivb), hb: n(c.hb), spin: n(c.spin), pz: n(c.pz), px: n(c.px), zone: n(c.zone), whiff: n(c.whiff), nSwings: nz(c.nSwings), chase: n(c.chase), nOoz: nz(c.nOoz), arm: n(c.arm), relz: n(c.relz), relx: n(c.relx), ext: n(c.ext) } : null)
const distOf = (r: Raw | undefined): Partial<Record<string, Dist>> => Object.fromEntries(Object.entries(r ?? {}).map(([k, v]) => { const d = v as Raw; return [k, { pct: nz(d.pct), lo: nz(d.lo), hi: nz(d.hi), med: nz(d.med), n: nz(d.n) }] }))
const grid = (g: Raw | undefined): PitchGrid | null => {
  if (!g) return null
  const keys = new Set<string>(GRID_KEYS)
  const counts: PitchGrid['counts'] = {}
  for (const [m, row] of Object.entries((g.counts ?? {}) as Raw)) counts[m] = Object.fromEntries(Object.entries(row as Raw).filter(([k]) => keys.has(k)).map(([k, v]) => [k, nz(v)])) as Partial<Record<GridKey, number>>
  return {
    pool: nz(g.pool), avail: ((g.avail ?? []) as string[]).filter((k): k is GridKey => keys.has(k)), match: g.match ? (g.match as string[]).filter((k): k is GridKey => keys.has(k)) : undefined, mults: ((g.mults ?? []) as unknown[]).map(Number),
    tol: Object.fromEntries(Object.entries((g.tol ?? {}) as Raw).map(([k, v]) => [k, nz(v)])) as Record<GridKey, number>, counts,
    all: Object.fromEntries(Object.entries((g.all ?? {}) as Raw).map(([k, v]) => [k, nz(v)])), dist: distOf(g.dist as Raw | undefined) as PitchGrid['dist'],
    comps: ((g.comps ?? []) as Raw[]).map((c): GridComp => ({ id: Number(c.id), name: (c.name as string | null) ?? null, team: (c.team as string | null) ?? null, score: nz(c.score), d: nz(c.d), pass: nz(c.pass), card: card(c.card as Raw) as PitchCard })),
  }
}
const delivery = (d: Raw | undefined): Delivery => ({ arm: n(d?.arm), relx: n(d?.relx), relz: n(d?.relz), ext: n(d?.ext) })

export type FeaturedMilbPitcher = {
  id: number
  name: string
  team: string | null
  level: string
  season: number
  hand: string | null
  nPitches: number
  topCompName: string | null
  topCompTeam: string | null
  topScore: number | null
}

/** Real minor-league pitchers (AAA / FSL) who already have precomputed MLB comps, for instant discovery. */
export async function listFeaturedMilbComps(limit = 6): Promise<FeaturedMilbPitcher[]> {
  return withStaleWhileRevalidate(`similar:milb-featured:${limit}`, 60 * 60, 24 * 60 * 60, async () => {
    const db = createAdminClient()
    const { data, error } = await db
      .from('pitcher_comps_milb')
      .select('level,season,pitcher_id,rank,comp_name,comp_team,p_throws,score,n_pitches')
      .in('rank', [0, 1])
      .order('season', { ascending: false })
      .order('n_pitches', { ascending: false })
      .limit(120)
    if (error) {
      log.error('listFeaturedMilbComps', 'Supabase error:', error.message)
      return []
    }
    const rows = (data ?? []) as unknown as Raw[]
    const rank0 = new Map<string, Raw>()
    const rank1 = new Map<string, Raw>()
    for (const r of rows) {
      const k = `${r.level}:${r.season}:${r.pitcher_id}`
      if (Number(r.rank) === 0 && !rank0.has(k)) rank0.set(k, r)
      if (Number(r.rank) === 1 && !rank1.has(k)) rank1.set(k, r)
    }
    const out: FeaturedMilbPitcher[] = []
    const seenIds = new Set<number>()
    for (const [k, r0] of rank0) {
      const id = Number(r0.pitcher_id)
      if (!Number.isInteger(id) || seenIds.has(id) || !r0.comp_name) continue
      const r1 = rank1.get(k)
      seenIds.add(id)
      out.push({
        id,
        name: String(r0.comp_name),
        team: r0.comp_team ? String(r0.comp_team) : null,
        level: String(r0.level),
        season: Number(r0.season),
        hand: r0.p_throws ? String(r0.p_throws) : null,
        nPitches: nz(r0.n_pitches),
        topCompName: r1?.comp_name ? String(r1.comp_name) : null,
        topCompTeam: r1?.comp_team ? String(r1.comp_team) : null,
        topScore: r1 ? n(r1.score) : null,
      })
      if (out.length >= limit) break
    }
    return out
  })
}

/**
 * Which levels have comps for him: 'mlb' when pitcher_comps has rows, and each minor-league level pitcher_comps_milb has. Newest-first order is not implied; the page decides the default.
 */
export async function compLevels(pitcherId: number): Promise<string[]> {
  return withStaleWhileRevalidate(`similar:levels:${pitcherId}`, 30 * 60, 24 * 60 * 60, async () => {
    const db = createAdminClient()
    const [m, mi] = await Promise.all([
      db.from('pitcher_comps').select('season').eq('pitcher_id', pitcherId).eq('rank', 0).limit(1),
      db.from('pitcher_comps_milb').select('level').eq('pitcher_id', pitcherId).eq('rank', 0).limit(20),
    ])
    if (m.error) log.error('compLevels', 'Supabase error (pitcher_comps):', m.error.message)
    if (mi.error) log.error('compLevels', 'Supabase error (pitcher_comps_milb):', mi.error.message)
    const out: string[] = []
    if (!m.error && (m.data ?? []).length) out.push('mlb')
    if (!mi.error) for (const l of [...new Set(((mi.data ?? []) as unknown as Raw[]).map(r => String(r.level)))]) out.push(l)
    return out
  })
}

/** the pitcher and his ten nearest comps for a level and season (MLB, or the newest season he has when none is asked for). null when there are none or on a read error. */
export async function loadPitcherComps(pitcherId: number, season: number | undefined, level: string, isPro: boolean): Promise<CompsData | null> {
  const full = await withStaleWhileRevalidate<CompsData | null>(
    `similar:comps:${pitcherId}:${level}:${season ?? 'latest'}`,
    30 * 60,
    24 * 60 * 60,
    async () => {
      const db = createAdminClient()
      const base = level === 'mlb' ? db.from('pitcher_comps').select('season,rank,comp_id,comp_name,comp_team,p_throws,score,dist,n_pitches,detail') : db.from('pitcher_comps_milb').select('season,rank,comp_id,comp_name,comp_team,p_throws,score,dist,n_pitches,detail').eq('level', level)
      const [{ data, error }, levels] = await Promise.all([
        base.eq('pitcher_id', pitcherId).order('season', { ascending: false }).order('rank').limit(100),
        compLevels(pitcherId),
      ])
      if (error) { log.error('loadPitcherComps', 'Supabase error:', error.message); return null }
      const shaped = shapeComps((data ?? []) as unknown as Raw[], pitcherId, season)
      if (!shaped) return null
      return { ...shaped, level, levels, partial: level !== 'mlb' }
    },
  )
  if (!full) return null
  return isPro ? full : lockForFree(full)
}

/**
 * The free view, cut ON THE SERVER so the rest never reaches the browser: his nearest comp and, for each pitch, the nearest pitcher inside tolerance. The counts (how many pitchers are inside on each component)
 * stay: they are totals with no names. `hidden` tells the page how many comps were withheld so it can draw number-free placeholder rows.
 */
export function lockForFree(d: CompsData): CompsData {
  return { ...d, hidden: Math.max(0, d.comps.length - 1), comps: d.comps.slice(0, 1), target: { ...d.target, pitches: d.target.pitches.map(p => (p.grid ? { ...p, grid: { ...p.grid, comps: p.grid.comps.slice(0, 1) } } : p)) } }
}

/** pitcher_comps rows for one pitcher (any seasons) -> the page's data; null when there is no rank-0 row for the season. Exported so a preview can feed it computed rows. */
export function shapeComps(rows: Raw[], pitcherId: number, season?: number): CompsData | null {
  if (!rows.length) return null
  const seasons = [...new Set(rows.map(r => Number(r.season)))].sort((a, b) => b - a)
  const yr = season != null && seasons.includes(season) ? season : seasons[0]
  const mine = rows.filter(r => Number(r.season) === yr)
  const t = mine.find(r => Number(r.rank) === 0)
  if (!t) return null
  const td = t.detail as Raw
  const comps: Comp[] = mine.filter(r => Number(r.rank) > 0).map(r => {
    const d = r.detail as Raw
    const g = (d.groups ?? {}) as Raw
    return {
      rank: Number(r.rank), id: Number(r.comp_id), name: (r.comp_name as string | null) ?? null, team: (r.comp_team as string | null) ?? null, hand: (r.p_throws as string | null) ?? null,
      score: nz(r.score), dist: nz(r.dist), nPitches: nz(r.n_pitches), coverage: nz(d.coverage), groups: { delivery: nz(g.delivery), shape: nz(g.shape), location: nz(g.location), mix: nz(g.mix) }, delivery: delivery(d.delivery as Raw),
      lines: ((d.pitches ?? []) as Raw[]).map((l): CompLine => ({ type: String(l.type), usage: nz(l.usage), theirUsage: n(l.theirUsage), d: n(l.d), theirs: card(l.his as Raw | null), mine: card(l.target as Raw) as PitchCard })),
      mix: Object.fromEntries(Object.entries((d.mix ?? {}) as Raw).map(([k, v]) => [k, nz(v)])),
    }
  })
  return {
    level: 'mlb', levels: ['mlb'], partial: false,
    season: yr, seasons,
    target: {
      id: pitcherId, name: (t.comp_name as string | null) ?? null, team: (t.comp_team as string | null) ?? null, hand: (t.p_throws as string | null) ?? null, nPitches: nz(t.n_pitches), delivery: delivery(td.delivery as Raw), deliveryDist: distOf(td.deliveryDist as Raw | undefined) as Partial<Record<DeliveryKey, Dist>>,
      pitches: ((td.pitches ?? []) as Raw[]).map((p): TargetPitch => ({ type: String(p.type), ...(card(p) as PitchCard), grid: grid(p.grid as Raw | undefined) })), mix: Object.fromEntries(Object.entries((td.mix ?? {}) as Raw).map(([k, v]) => [k, nz(v)])),
    },
    comps, hidden: 0,
  }
}
