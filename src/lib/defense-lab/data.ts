import 'server-only'
// src/lib/defense-lab/data.ts
//
// Server data loader for the Defense Lab (/mlb/lab/defense-lab).
// Combines live Cloud SQL savant_cache_gcp tables:
//   - oaa_league_2026 (4-way directional OAA, FRP, Actual vs Est Success%)
//   - fieldingbible_drs_2026 (DRS, OF Arm Runs, Good Fielding Plays, Catcher SB/StrikeZone)
//   - scout-runlab:v1:2026 (Pitcher Hold Runs Prevented, Primary/Secondary Leads)
//   - statcast-full:batter-sprint:2026 (Sprint Speed ft/s)
//   - defense:savant-arm:2026 (Savant Arm Strength CSV, cached in Cloud SQL)
//   - defense:savant-poptime:2026 (Savant Catcher Pop Time CSV, cached in Cloud SQL)
//   - defense:savant-framing:2026 (Savant Catcher 8-Zone Shadow Framing CSV, cached in Cloud SQL)

import { gunzipSync } from 'node:zlib'
import { readStoredCache, withSavantCache } from '@/lib/savant-cache'
import { getGcpSqlPool, noteGcpSqlFailure, noteGcpSqlSuccess } from '@/lib/gcp-sql'
import {
  aggregateTeamDefense,
  nameMatchKey,
  normalizePlayerName,
  normalizePosition,
  parseCsvRows,
  percentileRank,
  resolveTeam,
  type DefenseCatcher,
  type DefenseFielder,
  type DefenseLabPayload,
  type FielderPosition,
  type PitcherHoldProfile,
  type ShadowZoneCell,
} from './metrics'

const TTL_24H = 86_400
const MEM_TTL_MS = 10 * 60 * 1000

const gDefense = globalThis as typeof globalThis & {
  __x9DefenseLabCacheV2?: Map<number, { value: DefenseLabPayload; exp: number }>
  __x9DefenseLabInflightV2?: Map<number, Promise<DefenseLabPayload>>
}
const DEFENSE_MEM = (gDefense.__x9DefenseLabCacheV2 ??= new Map())
const DEFENSE_INFLIGHT = (gDefense.__x9DefenseLabInflightV2 ??= new Map())

/** Batch-read multiple savant_cache_gcp keys in ONE single PostgreSQL query with 1 automatic retry on stale socket. */
async function readStoredCacheBatch(keys: string[]): Promise<Map<string, unknown>> {
  const out = new Map<string, unknown>()
  const pool = getGcpSqlPool()
  if (pool) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const res = await pool.query<{ cache_key: string; payload_gz: Buffer }>(
          `SELECT cache_key, payload_gz FROM public.savant_cache_gcp WHERE cache_key = ANY($1::text[])`,
          [keys],
        )
        noteGcpSqlSuccess()
        for (const row of res.rows) {
          try {
            out.set(row.cache_key, JSON.parse(gunzipSync(row.payload_gz).toString('utf8')))
          } catch {
            // ignore corrupt entry
          }
        }
        return out
      } catch (e) {
        if (attempt === 1) noteGcpSqlFailure(e)
      }
    }
  }
  // Fallback: sequential readStoredCache only if GCP pool is unavailable
  for (const k of keys) {
    const hit = await readStoredCache<unknown>(k).catch(() => null)
    if (hit?.value != null) out.set(k, hit.value)
  }
  return out
}

function parseSprintRaw(raw: unknown): Map<number, { sprint: number; team: string; name: string }> {
  const map = new Map<number, { sprint: number; team: string; name: string }>()
  if (!raw) return map
  const obj = raw as { headers?: string[]; rows?: unknown[]; lines?: string[][] } | Record<string, unknown>[]
  let rows: Record<string, unknown>[] = []
  if (Array.isArray(obj)) rows = obj
  else if (Array.isArray(obj.rows) && obj.rows.length > 0) {
    if (typeof obj.rows[0] === 'object' && !Array.isArray(obj.rows[0])) rows = obj.rows as Record<string, unknown>[]
    else if (Array.isArray(obj.headers)) rows = (obj.rows as unknown[][]).map(a => Object.fromEntries(obj.headers!.map((h, i) => [h, a[i]])))
  } else if (Array.isArray(obj.headers) && Array.isArray(obj.lines)) {
    rows = obj.lines.map(a => Object.fromEntries(obj.headers!.map((h, i) => [h, a[i]])))
  }
  for (const r of rows) {
    const id = Number(r.player_id ?? r.playerId ?? 0)
    const sp = Number(r.sprint_speed ?? r.sprintSpeed ?? 0)
    if (!Number.isFinite(id) || id <= 0 || !Number.isFinite(sp) || sp < 20) continue
    map.set(id, {
      sprint: Math.round(sp * 10) / 10,
      team: String(r.team ?? r.team_abbrev ?? ''),
      name: normalizePlayerName(String(r['last_name, first_name'] ?? r.name ?? '')),
    })
  }
  return map
}

type OaaRow = {
  playerId: number
  name: string
  team: string
  position: string
  outsAboveAverage: number
  fieldingRunsPrevented: number
  oaaInFront: number
  oaaLateralToward3B: number
  oaaLateralToward1B: number
  oaaBehind: number
  oaaVsRHH: number
  oaaVsLHH: number
  actualSuccessRate: string
  estimatedSuccessRate: string
  diffSuccessRate: string
}

type DrsRow = {
  name: string
  innings: number | null
  drs: number | null
  ofArm: number | null
  gfp: number | null
  gdp: number | null
  strikeZone: number | null
  sb: number | null
  bunts: number | null
}

type RunlabPayload = {
  pitcher?: Record<string, { chances: number; sb: number; cs: number; pk: number; bk: number; runsPrevented: number; primary: number; secondary: number }>
  league?: { primary?: number; secondary?: number }
}

const numOrNull = (v: unknown): number | null => {
  if (v == null || v === '' || v === 'NA') return null
  const n = Number(String(v).replace('%', '').trim())
  return Number.isFinite(n) ? n : null
}

async function fetchSavantCsvCached(cacheKey: string, url: string): Promise<Record<string, string>[]> {
  try {
    return await withSavantCache<Record<string, string>[]>(cacheKey, TTL_24H, async () => {
      const res = await fetch(url, {
        headers: { 'User-Agent': 'Mozilla/5.0 (x9Lab Defense Lab)' },
        signal: AbortSignal.timeout(9000),
      })
      if (!res.ok) return []
      const text = await res.text()
      return parseCsvRows(text)
    })
  } catch {
    try {
      const hit = await readStoredCache<Record<string, string>[]>(cacheKey)
      return hit?.value ?? []
    } catch {
      return []
    }
  }
}

export async function loadSavantArmRows(season = 2026): Promise<Record<string, string>[]> {
  return fetchSavantCsvCached(
    `defense:v2:savant-arm:${season}`,
    `https://baseballsavant.mlb.com/leaderboard/arm-strength?type=player&year=${season}&minThrows=10&pos=&team=&csv=true`,
  )
}

export async function loadSavantPopTimeRows(season = 2026): Promise<Record<string, string>[]> {
  return fetchSavantCsvCached(
    `defense:v2:savant-poptime:${season}`,
    `https://baseballsavant.mlb.com/leaderboard/poptime?year=${season}&team=&min2b=1&min3b=0&csv=true`,
  )
}

async function loadSavantFramingRows(season = 2026): Promise<Record<string, string>[]> {
  return fetchSavantCsvCached(
    `defense:v2:savant-framing:${season}`,
    `https://baseballsavant.mlb.com/leaderboard/catcher-framing?year=${season}&team=&min=q&csv=true`,
  )
}

async function loadSprintMap(season = 2026): Promise<Map<number, { sprint: number; team: string; name: string }>> {
  const map = new Map<number, { sprint: number; team: string; name: string }>()
  for (const key of [`statcast-full:batter-sprint:${season}`, `stats-search-csv:v1:savant-sprint-speed:${season}`]) {
    try {
      const hit = await readStoredCache<unknown>(key)
      if (!hit?.value) continue
      const raw = hit.value as { headers?: string[]; rows?: unknown[]; lines?: string[][] } | Record<string, unknown>[]
      let rows: Record<string, unknown>[] = []
      if (Array.isArray(raw)) rows = raw
      else if (Array.isArray(raw.rows) && raw.rows.length > 0) {
        if (typeof raw.rows[0] === 'object' && !Array.isArray(raw.rows[0])) rows = raw.rows as Record<string, unknown>[]
        else if (Array.isArray(raw.headers)) rows = (raw.rows as unknown[][]).map(a => Object.fromEntries(raw.headers!.map((h, i) => [h, a[i]])))
      } else if (Array.isArray(raw.headers) && Array.isArray(raw.lines)) {
        rows = raw.lines.map(a => Object.fromEntries(raw.headers!.map((h, i) => [h, a[i]])))
      }
      for (const r of rows) {
        const id = Number(r.player_id ?? r.playerId ?? 0)
        const sp = Number(r.sprint_speed ?? r.sprintSpeed ?? 0)
        if (!Number.isFinite(id) || id <= 0 || !Number.isFinite(sp) || sp < 20) continue
        map.set(id, {
          sprint: Math.round(sp * 10) / 10,
          team: String(r.team ?? r.team_abbrev ?? ''),
          name: normalizePlayerName(String(r['last_name, first_name'] ?? r.name ?? '')),
        })
      }
      if (map.size > 20) break
    } catch {
      // continue to next cache key
    }
  }
  return map
}

async function loadPlayerDirectory(season = 2026): Promise<Map<number, { name: string; teamAbbrev: string }>> {
  const map = new Map<number, { name: string; teamAbbrev: string }>()
  const pool = getGcpSqlPool()
  if (!pool) return map
  try {
    const res = await pool.query<{ player_id: number; name: string; team_id: number | null }>(
      `SELECT DISTINCT ON (player_id) player_id, name, team_id
       FROM public.league_player_season
       WHERE season IN ($1, $2) AND league_key = 'mlb'
       ORDER BY player_id, season DESC`,
      [season, season - 1],
    )
    for (const r of res.rows) {
      const team = resolveTeam(r.team_id)
      map.set(Number(r.player_id), {
        name: normalizePlayerName(r.name ?? ''),
        teamAbbrev: team?.abbrev ?? '',
      })
    }
  } catch {
    // non-fatal directory fallback
  }
  return map
}

const SHADOW_ZONE_META: { zone: 11 | 12 | 13 | 14 | 16 | 17 | 18 | 19; label: string }[] = [
  { zone: 11, label: 'Up-Left' },
  { zone: 12, label: 'Top' },
  { zone: 13, label: 'Up-Right' },
  { zone: 14, label: 'Left' },
  { zone: 16, label: 'Right' },
  { zone: 17, label: 'Low-Left' },
  { zone: 18, label: 'Bottom' },
  { zone: 19, label: 'Low-Right' },
]

export async function loadDefenseLabData(season = 2026): Promise<DefenseLabPayload> {
  const cached = DEFENSE_MEM.get(season)
  if (
    cached &&
    Date.now() < cached.exp &&
    cached.value.fielders.length > 50 &&
    cached.value.fielders.some((f: DefenseFielder) => f.drs != null)
  ) {
    return cached.value
  }
  const existing = DEFENSE_INFLIGHT.get(season)
  if (existing) return existing

  const promise = loadDefenseLabDataInner(season)
    .then(res => {
      if (res.fielders.length > 50 && res.fielders.some(f => f.drs != null) && res.catchers.length > 20) {
        DEFENSE_MEM.set(season, { value: res, exp: Date.now() + MEM_TTL_MS })
      }
      return res
    })
    .finally(() => {
      DEFENSE_INFLIGHT.delete(season)
    })

  DEFENSE_INFLIGHT.set(season, promise)
  return promise
}

async function loadDefenseLabDataInner(season = 2026): Promise<DefenseLabPayload> {
  const oaaKey = `oaa_league_${season}`
  const drsKey = `fieldingbible_drs_${season}`
  const runlabKey = `scout-runlab:v1:${season}`
  const armKey = `defense:v2:savant-arm:${season}`
  const popKey = `defense:v2:savant-poptime:${season}`
  const framingKey = `defense:v2:savant-framing:${season}`
  const sprintKey1 = `statcast-full:batter-sprint:${season}`
  const sprintKey2 = `stats-search-csv:v1:savant-sprint-speed:${season}`

  // Only 2 total DB queries (batch cache read + player directory) instead of 10+ concurrent connections
  const [batch, directory] = await Promise.all([
    readStoredCacheBatch([oaaKey, drsKey, runlabKey, armKey, popKey, framingKey, sprintKey1, sprintKey2]),
    loadPlayerDirectory(season),
  ])

  const oaaHit = batch.has(oaaKey) ? { value: batch.get(oaaKey) as Record<string, OaaRow> } : null
  const drsHit = batch.has(drsKey) ? { value: batch.get(drsKey) as DrsRow[] } : null
  const runlabHit = batch.has(runlabKey) ? { value: batch.get(runlabKey) as RunlabPayload } : null

  const armRows = Array.isArray(batch.get(armKey)) && (batch.get(armKey) as unknown[]).length > 0
    ? (batch.get(armKey) as Record<string, string>[])
    : await loadSavantArmRows(season)
  const popRows = Array.isArray(batch.get(popKey)) && (batch.get(popKey) as unknown[]).length > 0
    ? (batch.get(popKey) as Record<string, string>[])
    : await loadSavantPopTimeRows(season)
  const framingRows = Array.isArray(batch.get(framingKey)) && (batch.get(framingKey) as unknown[]).length > 0
    ? (batch.get(framingKey) as Record<string, string>[])
    : await loadSavantFramingRows(season)

  const sprintMap1 = parseSprintRaw(batch.get(sprintKey1))
  const sprintMap = sprintMap1.size > 20 ? sprintMap1 : parseSprintRaw(batch.get(sprintKey2))
  if (sprintMap.size === 0) {
    const fb = await loadSprintMap(season)
    for (const [k, v] of fb.entries()) sprintMap.set(k, v)
  }

  const drsByName = new Map<string, DrsRow>()
  for (const d of drsHit?.value ?? []) {
    const k = nameMatchKey(d.name)
    if (!k) continue
    const prev = drsByName.get(k)
    if (!prev || (d.innings ?? 0) > (prev.innings ?? 0)) drsByName.set(k, d)
  }

  const armById = new Map<number, Record<string, string>>()
  for (const r of armRows) {
    const id = Number(r.player_id ?? 0)
    if (id > 0) armById.set(id, r)
  }

  // Build unified MLB Fielders list (joining OAA + DRS + Arm Strength + Sprint Speed)
  const fielderMap = new Map<number, DefenseFielder>()
  const oaaObj = oaaHit?.value ?? {}

  const pickPosArm = (armRow: Record<string, string> | undefined, pos: FielderPosition): number | null => {
    if (!armRow) return null
    const mapKey: Record<FielderPosition, string> = {
      C: 'arm_overall',
      '1B': 'arm_1b',
      '2B': 'arm_2b',
      '3B': 'arm_3b',
      SS: 'arm_ss',
      LF: 'arm_lf',
      CF: 'arm_cf',
      RF: 'arm_rf',
    }
    return numOrNull(armRow[mapKey[pos]]) ?? numOrNull(armRow.arm_overall)
  }

  for (const row of Object.values(oaaObj)) {
    const pos = normalizePosition(row.position)
    if (!pos || pos === 'C') continue
    const name = normalizePlayerName(row.name)
    const dir = directory.get(row.playerId)
    const sp = sprintMap.get(row.playerId)
    const teamResolved = resolveTeam(row.team) ?? resolveTeam(dir?.teamAbbrev) ?? resolveTeam(sp?.team)
    const drs = drsByName.get(nameMatchKey(name))
    const armRow = armById.get(row.playerId)
    const armMph = pickPosArm(armRow, pos)
    const maxArmMph = numOrNull(armRow?.max_arm_strength)
    const totalThrows = numOrNull(armRow?.total_throws)
    const innings = drs?.innings ?? null

    let sampleNote: string | null = null
    if (innings != null && innings < 300) sampleNote = `Small sample (${innings} inn)`
    else if (totalThrows != null && totalThrows < 25) sampleNote = `Low throw sample (${totalThrows} throws)`

    fielderMap.set(row.playerId, {
      playerId: row.playerId,
      name,
      teamAbbrev: teamResolved?.abbrev ?? 'MLB',
      teamName: teamResolved?.name ?? row.team,
      position: pos,
      oaa: Number.isFinite(row.outsAboveAverage) ? row.outsAboveAverage : null,
      frp: Number.isFinite(row.fieldingRunsPrevented) ? row.fieldingRunsPrevented : null,
      oaaInFront: Number.isFinite(row.oaaInFront) ? row.oaaInFront : null,
      oaaBehind: Number.isFinite(row.oaaBehind) ? row.oaaBehind : null,
      oaaToward3B: Number.isFinite(row.oaaLateralToward3B) ? row.oaaLateralToward3B : null,
      oaaToward1B: Number.isFinite(row.oaaLateralToward1B) ? row.oaaLateralToward1B : null,
      oaaVsRHH: Number.isFinite(row.oaaVsRHH) ? row.oaaVsRHH : null,
      oaaVsLHH: Number.isFinite(row.oaaVsLHH) ? row.oaaVsLHH : null,
      actualSuccessPct: numOrNull(row.actualSuccessRate),
      estSuccessPct: numOrNull(row.estimatedSuccessRate),
      diffSuccessPct: numOrNull(row.diffSuccessRate),
      drs: drs?.drs ?? null,
      innings,
      ofArmRuns: drs?.ofArm ?? null,
      gfp: drs?.gfp ?? null,
      gdp: drs?.gdp ?? null,
      armMph: armMph != null ? Math.round(armMph * 10) / 10 : null,
      maxArmMph: maxArmMph != null ? Math.round(maxArmMph * 10) / 10 : null,
      totalThrows,
      sprintFps: sp?.sprint ?? null,
      oaaPct: null,
      drsPct: null,
      armPct: null,
      sprintPct: null,
      sampleNote,
    })
  }

  // Also include arm-strength fielders not in OAA map (e.g., 1B or part-time OF arms)
  for (const r of armRows) {
    const id = Number(r.player_id ?? 0)
    if (!id || fielderMap.has(id)) continue
    const pos = normalizePosition(r.primary_position || r.primary_position_name)
    if (!pos || pos === 'C') continue
    const name = normalizePlayerName(r.fielder_name ?? '')
    const dir = directory.get(id)
    const sp = sprintMap.get(id)
    const teamResolved = resolveTeam(dir?.teamAbbrev) ?? resolveTeam(sp?.team) ?? resolveTeam(r.team_name)
    if (!teamResolved) continue
    const drs = drsByName.get(nameMatchKey(name))
    const armMph = pickPosArm(r, pos)
    const totalThrows = numOrNull(r.total_throws)
    fielderMap.set(id, {
      playerId: id,
      name,
      teamAbbrev: teamResolved.abbrev,
      teamName: teamResolved.name,
      position: pos,
      oaa: null,
      frp: null,
      oaaInFront: null,
      oaaBehind: null,
      oaaToward3B: null,
      oaaToward1B: null,
      oaaVsRHH: null,
      oaaVsLHH: null,
      actualSuccessPct: null,
      estSuccessPct: null,
      diffSuccessPct: null,
      drs: drs?.drs ?? null,
      innings: drs?.innings ?? null,
      ofArmRuns: drs?.ofArm ?? null,
      gfp: drs?.gfp ?? null,
      gdp: drs?.gdp ?? null,
      armMph: armMph != null ? Math.round(armMph * 10) / 10 : null,
      maxArmMph: numOrNull(r.max_arm_strength),
      totalThrows,
      sprintFps: sp?.sprint ?? null,
      oaaPct: null,
      drsPct: null,
      armPct: null,
      sprintPct: null,
      sampleNote: totalThrows != null && totalThrows < 25 ? `Low throw sample (${totalThrows} throws)` : null,
    })
  }

  const fielders = [...fielderMap.values()]
  const oaaPop = fielders.map(f => f.oaa).filter((x): x is number => x != null)
  const drsPop = fielders.map(f => f.drs).filter((x): x is number => x != null)
  const ofArmPop = fielders.filter(f => ['LF', 'CF', 'RF'].includes(f.position)).map(f => f.armMph).filter((x): x is number => x != null)
  const infArmPop = fielders.filter(f => ['1B', '2B', '3B', 'SS'].includes(f.position)).map(f => f.armMph).filter((x): x is number => x != null)
  const sprintPop = fielders.map(f => f.sprintFps).filter((x): x is number => x != null)

  for (const f of fielders) {
    const isOf = f.position === 'LF' || f.position === 'CF' || f.position === 'RF'
    f.oaaPct = percentileRank(f.oaa, oaaPop)
    f.drsPct = percentileRank(f.drs, drsPop)
    f.armPct = percentileRank(f.armMph, isOf ? ofArmPop : infArmPop)
    f.sprintPct = percentileRank(f.sprintFps, sprintPop)
  }
  fielders.sort((a, b) => (b.oaa ?? -99) - (a.oaa ?? -99) || (b.drs ?? -99) - (a.drs ?? -99))

  // Build unified Catchers list (Pop Time + 8-Zone Shadow Framing + Fielding Bible)
  const popById = new Map<number, Record<string, string>>()
  for (const r of popRows) {
    const id = Number(r.entity_id ?? 0)
    if (id > 0) popById.set(id, r)
  }
  const framingById = new Map<number, Record<string, string>>()
  for (const r of framingRows) {
    const id = Number(r.id ?? 0)
    if (id > 0) framingById.set(id, r)
  }

  const catcherIds = new Set<number>([...popById.keys(), ...framingById.keys()])
  const catchers: DefenseCatcher[] = []
  for (const id of catcherIds) {
    const pop = popById.get(id)
    const fr = framingById.get(id)
    const dir = directory.get(id)
    const rawName = pop?.entity_name || fr?.name || dir?.name || `Catcher ${id}`
    const name = normalizePlayerName(rawName)
    const teamResolved = resolveTeam(pop?.team_id) ?? resolveTeam(dir?.teamAbbrev)
    const drs = drsByName.get(nameMatchKey(name))

    const shadowCells: ShadowZoneCell[] = fr
      ? SHADOW_ZONE_META.map(z => ({
          zone: z.zone,
          label: z.label,
          rv: Math.round((numOrNull(fr[`rv_${z.zone}`]) ?? 0) * 10) / 10,
          pct: Math.round((numOrNull(fr[`pct_${z.zone}`]) ?? 0) * 1000) / 10,
        }))
      : []

    const pop2bCount = numOrNull(pop?.pop_2b_sba_count)
    const framingPitches = numOrNull(fr?.pitches)
    let sampleNote: string | null = null
    if (pop2bCount != null && pop2bCount < 10) sampleNote = `Small SB sample (${pop2bCount} att)`
    else if (framingPitches != null && framingPitches < 1500) sampleNote = `Low framing sample (${framingPitches} pit)`

    const pctTotRaw = numOrNull(fr?.pct_tot)
    catchers.push({
      playerId: id,
      name,
      teamAbbrev: teamResolved?.abbrev ?? 'MLB',
      teamName: teamResolved?.name ?? 'MLB',
      framingPitches,
      framingRuns: fr ? Math.round((numOrNull(fr.rv_tot) ?? 0) * 10) / 10 : null,
      shadowStrikePct: pctTotRaw != null ? Math.round(pctTotRaw * 1000) / 10 : null,
      shadowCells,
      pop2bSec: numOrNull(pop?.pop_2b_sba),
      pop2bCsSec: numOrNull(pop?.pop_2b_cs),
      pop2bSbSec: numOrNull(pop?.pop_2b_sb),
      pop2bCount,
      pop3bSec: numOrNull(pop?.pop_3b_sba),
      pop3bCount: numOrNull(pop?.pop_3b_sba_count),
      pop3bCsSec: numOrNull(pop?.pop_3b_cs),
      pop3bSbSec: numOrNull(pop?.pop_3b_sb),
      exchangeSec: numOrNull(pop?.exchange_2b_3b_sba),
      armMph: numOrNull(pop?.maxeff_arm_2b_3b_sba),
      drs: drs?.drs ?? null,
      innings: drs?.innings ?? null,
      sbRuns: drs?.sb ?? null,
      strikeZoneRuns: drs?.strikeZone ?? null,
      framingPct: null,
      popPct: null,
      exchangePct: null,
      armPct: null,
      sampleNote,
    })
  }

  const framingPop = catchers.map(c => c.framingRuns).filter((x): x is number => x != null)
  const popTimePop = catchers.filter(c => (c.pop2bCount ?? 0) >= 5).map(c => c.pop2bSec).filter((x): x is number => x != null)
  const exchPop = catchers.filter(c => (c.pop2bCount ?? 0) >= 5).map(c => c.exchangeSec).filter((x): x is number => x != null)
  const cArmPop = catchers.filter(c => (c.pop2bCount ?? 0) >= 5).map(c => c.armMph).filter((x): x is number => x != null)

  for (const c of catchers) {
    c.framingPct = percentileRank(c.framingRuns, framingPop)
    c.popPct = percentileRank(c.pop2bSec, popTimePop, true)
    c.exchangePct = percentileRank(c.exchangeSec, exchPop, true)
    c.armPct = percentileRank(c.armMph, cArmPop)
  }
  catchers.sort((a, b) => (b.framingRuns ?? -99) - (a.framingRuns ?? -99) || (a.pop2bSec ?? 9) - (b.pop2bSec ?? 9))

  // Pitcher Run-Game Hold Profiles (from scout-runlab:v1:2026)
  const pitcherHolds: PitcherHoldProfile[] = []
  for (const [idStr, row] of Object.entries(runlabHit?.value?.pitcher ?? {})) {
    const pid = Number(idStr)
    if (!pid || row.chances < 120) continue
    const dir = directory.get(pid)
    pitcherHolds.push({
      pitcherId: pid,
      name: dir?.name || `Pitcher ${pid}`,
      teamAbbrev: dir?.teamAbbrev || 'MLB',
      chances: row.chances,
      sbAllowed: row.sb,
      cs: row.cs,
      pickoffs: row.pk,
      balks: row.bk,
      runsPrevented: Math.round(row.runsPrevented * 10) / 10,
      primaryLeadFt: Math.round(row.primary * 10) / 10,
      secondaryLeadFt: Math.round(row.secondary * 10) / 10,
      holdPct: null,
    })
  }
  const holdPop = pitcherHolds.map(p => p.runsPrevented)
  for (const p of pitcherHolds) p.holdPct = percentileRank(p.runsPrevented, holdPop)
  pitcherHolds.sort((a, b) => b.runsPrevented - a.runsPrevented)

  const avg = (arr: number[], fb: number, digits = 1) =>
    arr.length > 0 ? Math.round((arr.reduce((s, x) => s + x, 0) / arr.length) * Math.pow(10, digits)) / Math.pow(10, digits) : fb

  const teams = aggregateTeamDefense(fielders, catchers)

  return {
    season,
    fielders,
    catchers,
    pitcherHolds: pitcherHolds.slice(0, 120),
    teams,
    leagueBaselines: {
      avgOfArmMph: avg(ofArmPop, 87.4, 1),
      avgInfArmMph: avg(infArmPop, 82.8, 1),
      avgPop2bSec: avg(popTimePop, 1.96, 2),
      avgExchangeSec: avg(exchPop, 0.70, 2),
      avgShadowStrikePct: avg(catchers.map(c => c.shadowStrikePct).filter((x): x is number => x != null), 48.2, 1),
      avgPrimaryLeadFt: Math.round((runlabHit?.value?.league?.primary ?? 11.6) * 10) / 10,
      avgSecondaryLeadFt: Math.round((runlabHit?.value?.league?.secondary ?? 15.1) * 10) / 10,
      avgSprintFps: avg(sprintPop, 27.6, 1),
    },
    dataFreshness: `Cloud SQL ${season} Statcast OAA, Fielding Bible DRS, Run-Game Leads, Savant Arm Strength, Pop Time & 8-Zone Framing`,
  }
}
