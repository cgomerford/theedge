import 'server-only'
// src/lib/pitch-shape/matchups.ts
//
// Front-office Team Lineup & Hitter-Archetype Matchup engine for the Pitch Shape Lab.
// Reads Cloud SQL exclusively (batter_pitch_type_splits, batter_contact_profile, batter_zone17, players).
// Uses the exact 17-zone catcher's-view codes ('z1'..'z9' + 'ut','u','uf','t','f','dt','d','df') from zones17.ts.

import { getGcpSqlPool } from '@/lib/gcp-sql'
import { logOnce } from '@/lib/log'
import { ZONES17, zoneName, type Zone17 } from '@/lib/pitching-lab/zones17'
import type { EnvelopeArm } from './deep-context'
import { getTeamShapeOverlay, type ShapeTolKey, type TeamShapeOverlay } from './shape-pool'
import type { Hand } from './model'

export type BatterZoneCell = {
  zone: Zone17
  n: number
  swings: number
  whiff: number | null
  xwoba: number | null
  pa: number
}

export type LineupBatterMatchup = {
  id: number
  name: string
  team: string
  bats: string
  pa: number
  ba: number | null
  slg: number | null
  woba: number | null
  xwoba: number | null
  whiff: number | null
  kPct: number | null
  putAway: number | null
  hardHit: number | null
  rv100: number | null
  // Handedness-specific zone17 stats vs this pitch_type + p_throws
  handN: number
  handWhiff: number | null
  handXwoba: number | null
  handPa: number
  // Contact archetype tags
  pullAirPct: number | null
  gbPct: number | null
  barrelPct: number | null
  archetype: 'Pull-Air Power' | 'Contact / Low-K' | 'High-Whiff Power' | 'Ground-Ball' | 'Balanced'
  zones: BatterZoneCell[]
  bestAttackZone: string | null
  dangerZone: string | null
}

export type ArchetypeEdge = {
  key: string
  label: string
  batters: number
  pa: number
  whiff: number | null
  xwoba: number | null
  hardHit: number | null
  rv100: number | null
  dXwoba: number | null
  dWhiff: number | null
}

export type LineupMatchupPayload = {
  team: string
  pitchType: string
  hand: Hand
  season: number
  leagueAvg: { whiff: number | null; xwoba: number | null; woba: number | null; hardHit: number | null }
  teamSummary: {
    batters: number
    pa: number
    whiff: number | null
    xwoba: number | null
    woba: number | null
    hardHit: number | null
    rv100: number | null
    dXwoba: number | null
    dWhiff: number | null
  }
  archetypes: ArchetypeEdge[]
  batters: LineupBatterMatchup[]
  shapeOverlay: TeamShapeOverlay | null
}

const TTL_MS = 60 * 60 * 1000
const g = globalThis as unknown as {
  __x9MatchupPoolV2?: Map<string, { at: number; data: LineupMatchupPayload }>
  __x9PitchTypeBattersV2?: Map<string, { at: number; rows: CachedBatterRow[]; leagueAvg: LineupMatchupPayload['leagueAvg']; archetypes: ArchetypeEdge[] }>
}
const teamCache = (g.__x9MatchupPoolV2 ??= new Map())
const ptCache = (g.__x9PitchTypeBattersV2 ??= new Map())

type CachedBatterRow = {
  id: number
  name: string
  team: string
  bats: string
  pa: number
  ba: number | null
  slg: number | null
  woba: number | null
  xwoba: number | null
  whiff: number | null
  kPct: number | null
  putAway: number | null
  hardHit: number | null
  rv100: number | null
  pullAirPct: number | null
  gbPct: number | null
  barrelPct: number | null
  archetype: LineupBatterMatchup['archetype']
}

const VALID_ZONES = new Set<string>(ZONES17)

const num = (v: unknown): number | null => {
  if (v == null || v === '') return null
  const x = Number(v)
  return Number.isFinite(x) ? x : null
}

function classifyArchetype(b: {
  whiff: number | null
  kPct: number | null
  pullAirPct: number | null
  gbPct: number | null
  barrelPct: number | null
}): LineupBatterMatchup['archetype'] {
  if (b.pullAirPct != null && b.pullAirPct >= 0.22 && (b.barrelPct ?? 0) >= 0.08) return 'Pull-Air Power'
  if (b.whiff != null && b.whiff >= 0.28 && (b.barrelPct ?? 0) >= 0.08) return 'High-Whiff Power'
  if (b.kPct != null && b.kPct <= 0.16 && (b.whiff ?? 0.25) <= 0.19) return 'Contact / Low-K'
  if (b.gbPct != null && b.gbPct >= 0.48) return 'Ground-Ball'
  return 'Balanced'
}

async function getPitchTypeBatterPool(
  pitchType: string,
  season: number,
): Promise<{ at: number; rows: CachedBatterRow[]; leagueAvg: LineupMatchupPayload['leagueAvg']; archetypes: ArchetypeEdge[] } | null> {
  const key = `${season}|${pitchType}`
  const hit = ptCache.get(key)
  if (hit && Date.now() - hit.at < TTL_MS) return hit

  const pool = getGcpSqlPool()
  if (!pool) return null

  try {
    const res = await pool.query<{
      player_id: number
      player_name: string
      team_abbr: string
      bats: string | null
      pa: number
      ba: string | number | null
      slg: string | number | null
      woba: string | number | null
      est_woba: string | number | null
      whiff_percent: string | number | null
      k_percent: string | number | null
      put_away: string | number | null
      hard_hit_percent: string | number | null
      run_value_per_100: string | number | null
      n_bbe: number | null
      pull_air: number | null
      gb: number | null
      barrel: number | null
    }>(
      `SELECT s.player_id, s.player_name, s.team_abbr, p.bats,
              s.pa, s.ba, s.slg, s.woba, s.est_woba,
              s.whiff_percent, s.k_percent, s.put_away, s.hard_hit_percent, s.run_value_per_100,
              c.n_bbe, c.pull_air, c.gb, c.barrel
         FROM public.batter_pitch_type_splits s
         LEFT JOIN public.players p ON p.mlbam_id = s.player_id
         LEFT JOIN public.batter_contact_profile c
           ON c.batter_id = s.player_id AND c.season = s.season AND c.period = 'season' AND c.month = 0
        WHERE s.season = $1 AND s.pitch_type = $2 AND s.pa >= 10
        ORDER BY s.pa DESC`,
      [season, pitchType],
    )

    const rows: CachedBatterRow[] = res.rows.map(r => {
      const bbe = Number(r.n_bbe ?? 0)
      const pullAirPct = bbe >= 30 && r.pull_air != null ? Number(r.pull_air) / bbe : null
      const gbPct = bbe >= 30 && r.gb != null ? Number(r.gb) / bbe : null
      const barrelPct = bbe >= 30 && r.barrel != null ? Number(r.barrel) / bbe : null
      const whiff = num(r.whiff_percent) != null ? num(r.whiff_percent)! / 100 : null
      const kPct = num(r.k_percent) != null ? num(r.k_percent)! / 100 : null
      const hardHit = num(r.hard_hit_percent) != null ? num(r.hard_hit_percent)! / 100 : null
      const putAway = num(r.put_away) != null ? num(r.put_away)! / 100 : null
      return {
        id: Number(r.player_id),
        name: r.player_name,
        team: (r.team_abbr || '').toUpperCase(),
        bats: r.bats ?? 'R',
        pa: Number(r.pa),
        ba: num(r.ba),
        slg: num(r.slg),
        woba: num(r.woba),
        xwoba: num(r.est_woba),
        whiff,
        kPct,
        putAway,
        hardHit,
        rv100: num(r.run_value_per_100),
        pullAirPct,
        gbPct,
        barrelPct,
        archetype: classifyArchetype({ whiff, kPct, pullAirPct, gbPct, barrelPct }),
      }
    })

    const wAvg = (list: CachedBatterRow[], get: (x: CachedBatterRow) => number | null) => {
      let s = 0, w = 0
      for (const x of list) {
        const v = get(x)
        if (v != null && x.pa > 0) { s += v * x.pa; w += x.pa }
      }
      return w > 0 ? s / w : null
    }

    const leagueAvg = {
      whiff: wAvg(rows, x => x.whiff),
      xwoba: wAvg(rows, x => x.xwoba),
      woba: wAvg(rows, x => x.woba),
      hardHit: wAvg(rows, x => x.hardHit),
    }

    const archOrder: LineupBatterMatchup['archetype'][] = ['Pull-Air Power', 'High-Whiff Power', 'Contact / Low-K', 'Ground-Ball']
    const archetypes: ArchetypeEdge[] = archOrder
      .map(arch => {
        const sub = rows.filter(r => r.archetype === arch)
        const pa = sub.reduce((s, x) => s + x.pa, 0)
        const whiff = wAvg(sub, x => x.whiff)
        const xwoba = wAvg(sub, x => x.xwoba)
        const hardHit = wAvg(sub, x => x.hardHit)
        const rv100 = wAvg(sub, x => x.rv100)
        return {
          key: arch,
          label: arch,
          batters: sub.length,
          pa,
          whiff,
          xwoba,
          hardHit,
          rv100,
          dXwoba: xwoba != null && leagueAvg.xwoba != null ? xwoba - leagueAvg.xwoba : null,
          dWhiff: whiff != null && leagueAvg.whiff != null ? whiff - leagueAvg.whiff : null,
        }
      })
      .filter(a => a.batters >= 3)

    const out = { at: Date.now(), rows, leagueAvg, archetypes }
    ptCache.set(key, out)
    return out
  } catch (e) {
    logOnce('getPitchTypeBatterPool', 'matchups', 'Cloud SQL error', e instanceof Error ? e.message : String(e))
    return null
  }
}

export async function getLineupMatchup(
  teamAbbr: string,
  pitchType: string,
  hand: Hand,
  season: number,
  shapeCtx?: { ivb: number; hb: number; tol?: ShapeTolKey; envelopePool?: EnvelopeArm[] },
): Promise<LineupMatchupPayload | null> {
  const team = teamAbbr.toUpperCase()
  const ck = `${season}|${team}|${pitchType}|${hand}`
  let baseData: LineupMatchupPayload | null = null
  const hit = teamCache.get(ck)
  if (hit && Date.now() - hit.at < TTL_MS) {
    baseData = hit.data
  }

  if (!baseData) {
    const ptPool = await getPitchTypeBatterPool(pitchType, season)
    if (!ptPool) return null

    const teamRows = ptPool.rows.filter(r => r.team === team).slice(0, 12)
    const ids = teamRows.map(r => r.id)

    const pool = getGcpSqlPool()
    const zoneByBatter = new Map<number, BatterZoneCell[]>()
    const handTot = new Map<number, { n: number; sw: number; wh: number; xw: number; den: number }>()

    if (pool && ids.length > 0) {
      try {
        const zRes = await pool.query<{
          batter: number
          zone: string
          n: number
          swings: number
          whiffs: number
          xwoba: string | number | null
          den: number
        }>(
          `SELECT batter, zone, SUM(n)::int AS n, SUM(swings)::int AS swings, SUM(whiffs)::int AS whiffs,
                  SUM(xwoba) AS xwoba, SUM(den)::int AS den
             FROM public.batter_zone17
            WHERE season = $1 AND batter = ANY($2::int[]) AND p_throws = $3 AND pitch_type = $4
            GROUP BY batter, zone`,
          [season, ids, hand, pitchType],
        )
        for (const r of zRes.rows) {
          const zStr = String(r.zone ?? '').trim()
          if (!VALID_ZONES.has(zStr)) continue
          const zCode = zStr as Zone17
          const bid = Number(r.batter)
          const n = Number(r.n ?? 0)
          const sw = Number(r.swings ?? 0)
          const wh = Number(r.whiffs ?? 0)
          const den = Number(r.den ?? 0)
          const xwSum = num(r.xwoba) ?? 0
          const arr = zoneByBatter.get(bid) ?? []
          arr.push({
            zone: zCode,
            n,
            swings: sw,
            whiff: sw >= 3 ? wh / sw : null,
            xwoba: den >= 2 ? xwSum / den : null,
            pa: den,
          })
          zoneByBatter.set(bid, arr)

          const tot = handTot.get(bid) ?? { n: 0, sw: 0, wh: 0, xw: 0, den: 0 }
          tot.n += n; tot.sw += sw; tot.wh += wh; tot.xw += xwSum; tot.den += den
          handTot.set(bid, tot)
        }
      } catch (e) {
        logOnce('getLineupMatchup:zone17', 'matchups', 'Cloud SQL error', e instanceof Error ? e.message : String(e))
      }
    }

    const batters: LineupBatterMatchup[] = teamRows.map(r => {
      const zs = zoneByBatter.get(r.id) ?? []
      const ht = handTot.get(r.id)
      const stand: 'L' | 'R' | null = r.bats === 'L' ? 'L' : r.bats === 'R' ? 'R' : null
      const bestZ = [...zs]
        .filter(z => z.swings >= 4 && z.whiff != null)
        .sort((a, b) => (b.whiff! - a.whiff!) || (b.swings - a.swings))[0]
      const dangerZ = [...zs]
        .filter(z => z.pa >= 3 && z.xwoba != null)
        .sort((a, b) => b.xwoba! - a.xwoba!)[0]
      return {
        ...r,
        handN: ht?.n ?? 0,
        handWhiff: ht && ht.sw >= 8 ? ht.wh / ht.sw : null,
        handXwoba: ht && ht.den >= 5 ? ht.xw / ht.den : null,
        handPa: ht?.den ?? 0,
        zones: zs,
        bestAttackZone: bestZ ? `${zoneName(bestZ.zone, hand, stand)} (${Math.round(bestZ.whiff! * 100)}% W)` : null,
        dangerZone: dangerZ ? `${zoneName(dangerZ.zone, hand, stand)} (${dangerZ.xwoba!.toFixed(3).replace(/^0/, '')})` : null,
      }
    })

    const wAvg = (get: (b: LineupBatterMatchup) => number | null) => {
      let s = 0, w = 0
      for (const b of batters) {
        const v = get(b)
        if (v != null && b.pa > 0) { s += v * b.pa; w += b.pa }
      }
      return w > 0 ? s / w : null
    }
    const tWhiff = wAvg(b => b.whiff)
    const tXwoba = wAvg(b => b.xwoba)

    baseData = {
      team,
      pitchType,
      hand,
      season,
      leagueAvg: ptPool.leagueAvg,
      teamSummary: {
        batters: batters.length,
        pa: batters.reduce((s, b) => s + b.pa, 0),
        whiff: tWhiff,
        xwoba: tXwoba,
        woba: wAvg(b => b.woba),
        hardHit: wAvg(b => b.hardHit),
        rv100: wAvg(b => b.rv100),
        dXwoba: tXwoba != null && ptPool.leagueAvg.xwoba != null ? tXwoba - ptPool.leagueAvg.xwoba : null,
        dWhiff: tWhiff != null && ptPool.leagueAvg.whiff != null ? tWhiff - ptPool.leagueAvg.whiff : null,
      },
      archetypes: ptPool.archetypes,
      batters,
      shapeOverlay: null,
    }
    teamCache.set(ck, { at: Date.now(), data: baseData })
  }

  let shapeOverlay: TeamShapeOverlay | null = null
  if (shapeCtx && Number.isFinite(shapeCtx.ivb) && Number.isFinite(shapeCtx.hb)) {
    shapeOverlay = await getTeamShapeOverlay({
      pitchType,
      hand,
      season,
      ivb: shapeCtx.ivb,
      hb: shapeCtx.hb,
      tol: shapeCtx.tol ?? '1.5',
      batters: baseData.batters.map(b => ({ id: b.id, name: b.name, bats: b.bats })),
      envelopePool: shapeCtx.envelopePool,
    })
  }

  return { ...baseData, shapeOverlay }
}
