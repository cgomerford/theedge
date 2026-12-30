// src/lib/follows/me-pitcher-studio.ts
//
// Batched Cloud SQL loader for the My x9Lab Pitcher Heat Map & Shape Studio:
// Reads `pitcher_zone_arsenal` (all / vs_lhb / vs_rhb 13-zone heatmaps per pitch type)
// and `pitch_shape_pitcher` (season average velo, IVB, HB, slot, pitch counts) for all
// followed pitchers in two parameterized queries, wrapped in stale-while-revalidate caching
// so /me stays sub-second. Server only.
import { getGcpSqlPool, noteGcpSqlFailure, noteGcpSqlSuccess } from '@/lib/gcp-sql'
import { withStaleWhileRevalidate } from '@/lib/savant-cache'
import { log } from '@/lib/log'
import type { ArsenalPitch, ArsenalZoneCell } from '@/lib/pitcher-arsenal'

export type StudioPitchShape = {
  pitchType: string
  throws: 'L' | 'R'
  nPitches: number
  velo: number | null
  ivb: number | null
  hb: number | null
  slot: number | null
}

export type StudioSplitMap = Partial<Record<'all' | 'vs_lhb' | 'vs_rhb', {
  totalPitches: number
  arsenal: Record<string, ArsenalPitch>
}>>

export type PitcherStudioBundle = {
  pitcherId: number
  name: string
  season: number
  splits: StudioSplitMap
  seasonShape: StudioPitchShape[]
}

const num = (v: unknown): number | null => {
  if (v == null || v === '') return null
  const n = Number(v)
  return Number.isFinite(n) ? n : null
}

function normalizeArsenal(raw: unknown): Record<string, ArsenalPitch> {
  if (!raw || typeof raw !== 'object') return {}
  const out: Record<string, ArsenalPitch> = {}
  for (const [code, val] of Object.entries(raw as Record<string, Record<string, unknown>>)) {
    if (!val || typeof val !== 'object') continue
    const rawZones = (val.zones && typeof val.zones === 'object' ? val.zones : {}) as Record<string, Record<string, unknown>>
    const zones: Record<string, ArsenalZoneCell> = {}
    for (const [zk, zv] of Object.entries(rawZones)) {
      if (!zv || typeof zv !== 'object') continue
      zones[zk] = {
        usage_pct: num(zv.usage_pct),
        ba_against: num(zv.ba_against),
        slg_against: num(zv.slg_against),
        whiff_pct: num(zv.whiff_pct),
        hard_hit_pct: num(zv.hard_hit_pct),
        woba_against: num(zv.woba_against),
        run_value_per_100: num(zv.run_value_per_100),
        pitches: num(zv.pitches) ?? 0,
        swings: num(zv.swings) ?? 0,
        whiffs: num(zv.whiffs) ?? 0,
        ab: num(zv.ab) ?? 0,
        batted_balls: num(zv.batted_balls) ?? 0,
        low_sample: Boolean(zv.low_sample),
      }
    }
    out[code] = {
      pitch_name: typeof val.pitch_name === 'string' ? val.pitch_name : code,
      usage_pct: num(val.usage_pct),
      avg_velo: num(val.avg_velo),
      total_pitches: num(val.total_pitches) ?? 0,
      zones,
    }
  }
  return out
}

async function fetchStudiosUncached(
  pitchers: { id: number; name: string }[],
  season: number,
): Promise<PitcherStudioBundle[]> {
  if (pitchers.length === 0) return []
  const pool = getGcpSqlPool()
  if (!pool) {
    log.error('getFollowedPitcherStudios', 'Cloud SQL not configured', '')
    return []
  }

  const ids = pitchers.slice(0, 40).map(p => p.id)
  const nameById = new Map(pitchers.map(p => [p.id, p.name]))

  try {
    const [arsRes, shapeRes] = await Promise.all([
      pool.query<{
        player_id: number | string
        split: string
        total_pitches: number | string | null
        arsenal: unknown
      }>(
        `SELECT player_id, split, total_pitches, arsenal
           FROM public.pitcher_zone_arsenal
          WHERE player_id = ANY($1::int[])
            AND season = $2
            AND split IN ('all', 'vs_lhb', 'vs_rhb')
          LIMIT 120`,
        [ids, season],
      ),
      pool.query<{
        pitcher_id: number | string
        pitch_type: string
        p_throws: string | null
        n_pitches: number | string | null
        velo: number | string | null
        ivb: number | string | null
        hb: number | string | null
        slot: number | string | null
      }>(
        `SELECT pitcher_id, pitch_type, p_throws, n_pitches, velo, ivb, hb, slot
           FROM public.pitch_shape_pitcher
          WHERE pitcher_id = ANY($1::int[])
            AND season = $2
          ORDER BY n_pitches DESC
          LIMIT 240`,
        [ids, season],
      ),
    ])
    noteGcpSqlSuccess()

    const byId = new Map<number, PitcherStudioBundle>()
    const ensure = (pid: number): PitcherStudioBundle => {
      let b = byId.get(pid)
      if (!b) {
        b = {
          pitcherId: pid,
          name: nameById.get(pid) ?? `Pitcher ${pid}`,
          season,
          splits: {},
          seasonShape: [],
        }
        byId.set(pid, b)
      }
      return b
    }

    for (const r of arsRes.rows) {
      const pid = Number(r.player_id)
      if (!Number.isFinite(pid)) continue
      const split = r.split as 'all' | 'vs_lhb' | 'vs_rhb'
      const bundle = ensure(pid)
      bundle.splits[split] = {
        totalPitches: num(r.total_pitches) ?? 0,
        arsenal: normalizeArsenal(r.arsenal),
      }
    }

    for (const r of shapeRes.rows) {
      const pid = Number(r.pitcher_id)
      if (!Number.isFinite(pid) || !r.pitch_type) continue
      const bundle = ensure(pid)
      bundle.seasonShape.push({
        pitchType: r.pitch_type,
        throws: r.p_throws === 'L' ? 'L' : 'R',
        nPitches: num(r.n_pitches) ?? 0,
        velo: num(r.velo),
        ivb: num(r.ivb),
        hb: num(r.hb),
        slot: num(r.slot),
      })
    }

    // Preserve followed order; keep only pitchers with either zone arsenal or season shape
    const out: PitcherStudioBundle[] = []
    for (const p of pitchers.slice(0, 40)) {
      const b = byId.get(p.id)
      if (b && (Object.keys(b.splits).length > 0 || b.seasonShape.length > 0)) {
        out.push(b)
      }
    }
    return out
  } catch (error) {
    noteGcpSqlFailure(error)
    console.error('[getFollowedPitcherStudios] DB error:', error instanceof Error ? error.message : error)
    return []
  }
}

export async function getFollowedPitcherStudios(
  pitchers: { id: number; name: string }[],
  season: number,
): Promise<PitcherStudioBundle[]> {
  if (pitchers.length === 0) return []
  const sig = [...pitchers]
    .slice(0, 40)
    .map(p => p.id)
    .sort((a, b) => a - b)
    .join(',')
  return withStaleWhileRevalidate(
    `me:pitcher-studio:${season}:${sig}`,
    30 * 60,
    24 * 60 * 60,
    () => fetchStudiosUncached(pitchers, season),
  )
}
