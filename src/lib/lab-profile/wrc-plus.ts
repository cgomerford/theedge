import 'server-only'
// src/lib/lab-profile/wrc-plus.ts
//
// Official MLB wRC+ (plus wRAA and WAR) from MLB Stats API sabermetrics (`stats=sabermetrics&group=hitting`),
// paired with the 200+ PA qualified hitter pool from Cloud SQL `league_player_season` for exact 0-99 MLB percentiles.
// Cached hourly in-process (one bulk MLB API call serves every Batting Lab visitor for the hour).

import { getGcpSqlPool, noteGcpSqlFailure, noteGcpSqlSuccess } from '@/lib/gcp-sql'
import { hourly } from './data'

const MLB_API = 'https://statsapi.mlb.com/api/v1'

type SabSplit = {
  player?: { id?: number }
  team?: { id?: number }
  stat?: { wRcPlus?: number | string | null; wRaa?: number | string | null; war?: number | string | null }
}

export type WrcPlusEntry = {
  wrcPlus: number
  wRaa: number | null
  war: number | null
}

export type WrcPlusResult = {
  value: number | null
  pct: number | null
  median: number | null
  poolN: number
  wRaa: number | null
  war: number | null
}

const num = (v: unknown): number | null => {
  if (v == null || v === '') return null
  const n = Number(v)
  return Number.isFinite(n) ? n : null
}

async function fetchLeagueSabermetrics(season: number): Promise<Map<number, WrcPlusEntry>> {
  const res = await fetch(
    `${MLB_API}/stats?stats=sabermetrics&group=hitting&season=${season}&sportId=1&playerPool=ALL&limit=1000`,
    { next: { revalidate: 3600 } },
  )
  if (!res.ok) throw new Error(`[wrc-plus] MLB API HTTP ${res.status}`)
  const json = (await res.json()) as { stats?: { splits?: SabSplit[] }[] }
  const splits = json.stats?.[0]?.splits ?? []

  // For traded players MLB Stats API emits team-specific splits plus one combined row (no `team` field).
  // Prefer the combined row when present so multi-team hitters get their true full-season wRC+.
  const byId = new Map<number, WrcPlusEntry & { combined: boolean }>()
  for (const s of splits) {
    const id = Number(s.player?.id)
    const wrc = num(s.stat?.wRcPlus)
    if (!id || wrc == null) continue
    const combined = !s.team?.id
    const prev = byId.get(id)
    if (!prev || (combined && !prev.combined)) {
      byId.set(id, {
        wrcPlus: wrc,
        wRaa: num(s.stat?.wRaa),
        war: num(s.stat?.war),
        combined,
      })
    }
  }
  const out = new Map<number, WrcPlusEntry>()
  for (const [id, v] of byId) out.set(id, { wrcPlus: v.wrcPlus, wRaa: v.wRaa, war: v.war })
  return out
}

async function loadQualifiedHitterIds(season: number): Promise<Set<number>> {
  const pool = getGcpSqlPool()
  if (!pool) return new Set()
  try {
    const r = await pool.query(
      `SELECT player_id
         FROM public.league_player_season
        WHERE league_key = 'mlb' AND grp = 'hitting' AND season = $1
          AND COALESCE((stats->>'pa')::numeric, 0) >= 200
        LIMIT 1500`,
      [season],
    )
    noteGcpSqlSuccess()
    return new Set(r.rows.map(x => Number(x.player_id)))
  } catch (e) {
    noteGcpSqlFailure(e)
    return new Set()
  }
}

const getSeasonWrcBoard = (season: number) =>
  hourly(`wrc-plus-board:${season}`, async () => {
    const [byId, qualIds] = await Promise.all([
      fetchLeagueSabermetrics(season),
      loadQualifiedHitterIds(season),
    ])
    const poolVals: number[] = []
    for (const [id, v] of byId) {
      if (qualIds.size === 0 || qualIds.has(id)) poolVals.push(v.wrcPlus)
    }
    poolVals.sort((a, b) => a - b)
    const median = poolVals.length ? poolVals[Math.floor(poolVals.length / 2)] : null
    return { byId, poolVals, median }
  })

/** Official MLB wRC+ for one hitter, with 0-99 percentile against qualified (200+ PA) MLB hitters. */
export async function getHitterWrcPlus(playerId: number, season: number): Promise<WrcPlusResult | null> {
  try {
    const { byId, poolVals } = await getSeasonWrcBoard(season)
    let entry = byId.get(playerId)
    if (!entry) {
      // Fallback single-player lookup if outside the top-1000 bulk page
      const res = await fetch(
        `${MLB_API}/people/${playerId}/stats?stats=sabermetrics&group=hitting&season=${season}`,
        { next: { revalidate: 3600 } },
      )
      if (res.ok) {
        const json = (await res.json()) as { stats?: { splits?: SabSplit[] }[] }
        const splits = json.stats?.[0]?.splits ?? []
        const pick = splits.find(s => !s.team?.id) ?? splits[0]
        const wrc = num(pick?.stat?.wRcPlus)
        if (wrc != null) {
          entry = { wrcPlus: wrc, wRaa: num(pick?.stat?.wRaa), war: num(pick?.stat?.war) }
        }
      }
    }
    if (!entry) return null

    let pct: number | null = null
    if (poolVals.length > 0) {
      let below = 0, ties = 0
      for (const x of poolVals) {
        if (x < entry.wrcPlus) below++
        else if (x === entry.wrcPlus) ties++
      }
      const share = (below + ties * 0.5) / poolVals.length
      pct = Math.max(0, Math.min(99, Math.round(share * 99)))
    }

    return {
      value: Math.round(entry.wrcPlus),
      pct,
      median: 100,
      poolN: poolVals.length,
      wRaa: entry.wRaa,
      war: entry.war,
    }
  } catch {
    return null
  }
}
