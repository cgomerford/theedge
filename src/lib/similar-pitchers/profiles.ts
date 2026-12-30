import 'server-only'
// src/lib/similar-pitchers/profiles.ts
//
// Outcome-profile enrichment + 8-axis Spider Wheel metrics for Pitching Lab Similar Pitchers.
// Reads SWR-cached `league_player_stats` (getLeagueRows('pitcher')) so each pitcher carries:
//   - Real MLB outcome rates: K%, BB%, GB%, Whiff%, Chase%, Hard-Hit%, Barrel%, xERA, Velo
//   - Same-season MLB percentiles (0-100) for the 8-axis Spider Wheel (higher = stronger trait)
//   - Archetype label (Strikeout, Ground-ball, Bat-misser, Command, Balanced)
//   - Outcome-based MLB comps (ranked by physical + result profile distance across K%, BB%, GB%,
//     Whiff%, Chase%, Hard-Hit%, Barrel%, Velo) alongside pitch-shape comps.
// Nothing is fabricated: missing MiLB batted-ball fields remain null.

import { getLeagueRows } from '@/lib/dashboard/data'
import type { LeagueRow } from '@/lib/dashboard/compute'
import type { CompsData } from './types'

export type SpiderAxisKey = 'k' | 'whiff' | 'chase' | 'gb' | 'control' | 'soft' | 'velo' | 'slot'

export type PitcherArchetype = 'Strikeout' | 'Ground-ball' | 'Bat-misser' | 'Command' | 'Balanced'

export type SpiderProfile = {
  id: number
  name: string
  team: string | null
  archetype: PitcherArchetype
  ip: number | null
  era: number | null
  xera: number | null
  /** Raw values (null when untracked at level) */
  raw: {
    k: number | null        // K% (0-100)
    bb: number | null       // BB% (0-100)
    whiff: number | null    // Whiff% (0-100)
    chase: number | null    // Chase% (0-100)
    gb: number | null       // Ground-ball% (0-100)
    hh: number | null       // Hard-hit% allowed (0-100)
    barrel: number | null   // Barrel% allowed (0-100)
    velo: number | null     // Fastball mph
    slot: number | null     // Arm angle deg
  }
  /** 0-100 MLB percentile for each of the 8 Spider Wheel spokes (higher = more of that trait) */
  pct: Record<SpiderAxisKey, number | null>
}

export type OutcomeComp = {
  rank: number
  id: number
  name: string
  team: string | null
  score: number
  archetype: PitcherArchetype
  profile: SpiderProfile
}

export type SimilarProfilesBundle = {
  target: SpiderProfile | null
  byId: Record<number, SpiderProfile>
  outcomeComps: OutcomeComp[]
}

const pctOf = (sorted: number[], val: number | null | undefined, invert = false): number | null => {
  if (val == null || !Number.isFinite(val) || sorted.length < 15) return null
  let lo = 0
  let hi = sorted.length
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (sorted[mid] <= val) lo = mid + 1
    else hi = mid
  }
  const p = Math.round((lo / sorted.length) * 100)
  return Math.max(1, Math.min(99, invert ? 100 - p : p))
}

function classifyArchetype(p: Record<SpiderAxisKey, number | null>): PitcherArchetype {
  const k = p.k ?? 50
  const whiff = p.whiff ?? 50
  const gb = p.gb ?? 50
  const control = p.control ?? 50
  const soft = p.soft ?? 50
  if (gb >= 72 && gb >= k + 8) return 'Ground-ball'
  if (k >= 74 && whiff >= 68) return 'Strikeout'
  if (whiff >= 72 || (p.chase ?? 50) >= 75) return 'Bat-misser'
  if (control >= 72 && soft >= 60) return 'Command'
  return 'Balanced'
}

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null)

/** Fallback SpiderProfile from precomputed target pitches (for MiLB pitchers not in MLB league_player_stats). */
function profileFromTarget(data: CompsData, dists: Record<string, number[]>): SpiderProfile {
  const t = data.target
  const ps = t.pitches
  const totN = ps.reduce((s, p) => s + p.n, 0) || 1
  const swTot = ps.reduce((s, p) => s + p.nSwings, 0)
  const oozTot = ps.reduce((s, p) => s + p.nOoz, 0)
  const whiff = swTot > 0 ? (ps.reduce((s, p) => s + (p.whiff ?? 0) * p.nSwings, 0) / swTot) * 100 : null
  const chase = oozTot > 0 ? (ps.reduce((s, p) => s + (p.chase ?? 0) * p.nOoz, 0) / oozTot) * 100 : null
  const fb = ps.find(p => p.type === 'FF' || p.type === 'SI' || p.type === 'FC') ?? ps[0]
  const velo = fb?.velo ?? null
  const slot = t.delivery.arm ?? null
  const zone = ps.reduce((s, p) => s + (p.zone ?? 0) * p.n, 0) / totN
  const slotPct = t.deliveryDist.arm?.pct != null ? Math.round(t.deliveryDist.arm.pct) : null
  const pct: Record<SpiderAxisKey, number | null> = {
    k: null,
    whiff: pctOf(dists.whiff, whiff),
    chase: pctOf(dists.chase, chase),
    gb: null,
    control: zone > 0 ? Math.max(1, Math.min(99, Math.round(((zone - 0.36) / 0.22) * 100))) : null,
    soft: null,
    velo: pctOf(dists.velo, velo),
    slot: slotPct,
  }
  return {
    id: t.id,
    name: t.name ?? 'Pitcher',
    team: t.team,
    archetype: classifyArchetype(pct),
    ip: null,
    era: null,
    xera: null,
    raw: {
      k: null,
      bb: null,
      whiff: whiff != null ? Math.round(whiff * 10) / 10 : null,
      chase: chase != null ? Math.round(chase * 10) / 10 : null,
      gb: null,
      hh: null,
      barrel: null,
      velo,
      slot,
    },
    pct,
  }
}

export async function loadSimilarProfiles(data: CompsData, isPro: boolean): Promise<SimilarProfilesBundle> {
  const league = await getLeagueRows('pitcher', data.season).catch(() => null)
  const fallbackLeague = league?.rows?.length ? league : await getLeagueRows('pitcher').catch(() => null)
  const rows: LeagueRow[] = fallbackLeague?.rows ?? []
  if (rows.length === 0) {
    return { target: null, byId: {}, outcomeComps: [] }
  }

  // Qualified pool for clean MLB percentiles (25+ IP)
  const qual = rows.filter(r => (r.s.p_ip ?? 0) >= 25)
  const pool = qual.length >= 40 ? qual : rows
  const sortedOf = (key: string) =>
    pool.map(r => num(r.s[key])).filter((x): x is number => x != null).sort((a, b) => a - b)

  const dists = {
    k: sortedOf('k_pct'),
    bb: sortedOf('bb_pct'),
    whiff: sortedOf('whiff_percent'),
    chase: sortedOf('oz_swing_percent'),
    gb: sortedOf('groundballs_percent'),
    hh: sortedOf('hard_hit_percent'),
    velo: sortedOf('ff_avg_speed'),
  }

  const slotById = new Map<number, number | null>()
  slotById.set(data.target.id, data.target.delivery.arm)
  for (const c of data.comps) slotById.set(c.id, c.delivery.arm)

  const toProfile = (r: LeagueRow): SpiderProfile => {
    const k = num(r.s.k_pct)
    const bb = num(r.s.bb_pct)
    const whiff = num(r.s.whiff_percent)
    const chase = num(r.s.oz_swing_percent)
    const gb = num(r.s.groundballs_percent)
    const hh = num(r.s.hard_hit_percent)
    const barrel = num(r.s.barrel_batted_rate)
    const velo = num(r.s.ff_avg_speed)
    const slot = slotById.get(r.id) ?? null
    const pct: Record<SpiderAxisKey, number | null> = {
      k: pctOf(dists.k, k),
      whiff: pctOf(dists.whiff, whiff),
      chase: pctOf(dists.chase, chase),
      gb: pctOf(dists.gb, gb),
      control: pctOf(dists.bb, bb, true),
      soft: pctOf(dists.hh, hh, true),
      velo: pctOf(dists.velo, velo),
      slot: slot != null ? Math.max(1, Math.min(99, Math.round(((slot - 5) / 65) * 100))) : null,
    }
    return {
      id: r.id,
      name: r.name,
      team: r.team,
      archetype: classifyArchetype(pct),
      ip: num(r.s.p_ip),
      era: num(r.s.p_era),
      xera: num(r.s.xera),
      raw: { k, bb, whiff, chase, gb, hh, barrel, velo, slot },
      pct,
    }
  }

  const rowById = new Map<number, LeagueRow>(rows.map(r => [r.id, r]))
  const targetRow = data.partial ? undefined : rowById.get(data.target.id)
  const target = targetRow ? toProfile(targetRow) : profileFromTarget(data, dists)

  const byId: Record<number, SpiderProfile> = {}
  byId[data.target.id] = target
  for (const c of data.comps) {
    const r = rowById.get(c.id)
    if (r) byId[c.id] = toProfile(r)
  }

  // Compute Outcome-Profile Comps (MLB pitchers whose K%, BB%, GB%, Whiff%, Chase%, Hard-Hit%, Barrel%, Velo match)
  const outcomeComps: OutcomeComp[] = []
  if (targetRow) {
    const metrics: [string, number, number][] = [
      ['k_pct', 5.0, 1.3],
      ['bb_pct', 2.5, 1.0],
      ['groundballs_percent', 7.0, 1.3],
      ['whiff_percent', 4.5, 1.1],
      ['oz_swing_percent', 3.5, 0.9],
      ['hard_hit_percent', 4.5, 1.0],
      ['barrel_batted_rate', 2.2, 0.8],
      ['ff_avg_speed', 2.2, 1.1],
    ]
    const scored: { dist: number; row: LeagueRow }[] = []
    for (const r of pool) {
      if (r.id === targetRow.id) continue
      let wSum = 0
      let dSum = 0
      let matched = 0
      for (const [key, scale, weight] of metrics) {
        const a = num(targetRow.s[key])
        const b = num(r.s[key])
        if (a == null || b == null) continue
        dSum += weight * ((a - b) / scale) ** 2
        wSum += weight
        matched++
      }
      if (matched < 5 || wSum <= 0) continue
      scored.push({ dist: Math.sqrt(dSum / wSum), row: r })
    }
    scored.sort((a, b) => a.dist - b.dist)
    const limit = isPro ? 10 : 1
    for (const [idx, item] of scored.slice(0, limit).entries()) {
      const prof = byId[item.row.id] ?? toProfile(item.row)
      byId[item.row.id] = prof
      outcomeComps.push({
        rank: idx + 1,
        id: item.row.id,
        name: item.row.name,
        team: item.row.team,
        score: Math.round(100 * Math.exp(-item.dist / 1.45)),
        archetype: prof.archetype,
        profile: prof,
      })
    }
  }

  return { target, byId, outcomeComps }
}
