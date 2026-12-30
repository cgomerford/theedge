import 'server-only'
// src/lib/pitch-shape/shape-pool.ts
//
// Shape-Variance Pool Engine for the Pitch Shape Lab Pitcher Dossier:
//   Pitch shape is a movement cloud (typical MLB pitch-to-pitch 1-SD scatter is +-1.7" to +-2.7"),
//   not a single fixed point. This module pools real MLB pitches from Cloud SQL savant_cache_gcp
//   (pitch-log:v2) thrown by peers near a pitcher's (IVB, HB), filters each individual pitch to
//   +-1.0", +-1.5", and +-2.0" of his shape, and computes:
//     1. MLB Shape-Pocket Situational Baselines (Top 1-3, RISP, Late & Close, Platoon, Count, TTO)
//        so scouts can directly separate HIS personal split from what THIS SHAPE produces across MLB.
//     2. Shape-Specific Team & Top-of-Order Matchup Splits + 17-Zone Susceptibility maps
//        (e.g. how the Phillies' Top 3 or any batter hits pitches within +-1.5" of THIS exact shape).

import zlib from 'node:zlib'
import { getGcpSqlPool } from '@/lib/gcp-sql'
import { logOnce } from '@/lib/log'
import { zoneName, zoneOf, type Zone17 } from '@/lib/pitching-lab/zones17'
import type { EnvelopeArm } from './deep-context'
import type { Hand } from './model'

export type ShapeTolKey = '1.0' | '1.5' | '2.0'
export const SHAPE_TOLS: { key: ShapeTolKey; num: number; label: string }[] = [
  { key: '1.0', num: 1.0, label: '±1.0"' },
  { key: '1.5', num: 1.5, label: '±1.5"' },
  { key: '2.0', num: 2.0, label: '±2.0"' },
]

/** Empirical 2026 MLB pitch-to-pitch 1-SD scatter (inches) by pitch type (n >= 100 arms). */
export const MLB_PITCH_SD: Record<string, { ivb: number; hb: number }> = {
  FF: { ivb: 1.67, hb: 2.03 },
  SI: { ivb: 1.98, hb: 1.89 },
  SL: { ivb: 2.32, hb: 1.80 },
  CH: { ivb: 2.44, hb: 2.20 },
  FC: { ivb: 2.18, hb: 2.04 },
  ST: { ivb: 2.66, hb: 3.02 },
  CU: { ivb: 2.23, hb: 2.20 },
  FS: { ivb: 2.25, hb: 2.10 },
  KC: { ivb: 2.20, hb: 2.15 },
}

export type ShapeSplitBaseline = {
  n: number
  swings: number
  pa: number
  velo: number | null
  whiff: number | null
  csw: number | null
  xwoba: number | null
}

export type ShapeSituationalSet = {
  tol: ShapeTolKey
  totalPitches: number
  baseVelo: number | null
  baseWhiff: number | null
  baseXwoba: number | null
  avgRelZ: number | null
  avgExt: number | null
  avgSlot: number | null
  splits: Record<string, ShapeSplitBaseline>
}

export type ShapeSituationalBundle = {
  pitchType: string
  hand: Hand
  season: number
  ivb: number
  hb: number
  peersUsed: number
  mlbMedianSd: { ivb: number; hb: number }
  byTol: Record<ShapeTolKey, ShapeSituationalSet>
}

export type ShapeZoneCell = {
  zone: Zone17
  n: number
  swings: number
  whiff: number | null
  xwoba: number | null
  pa: number
}

export type BatterShapeSlice = {
  n: number
  swings: number
  pa: number
  whiff: number | null
  csw: number | null
  xwoba: number | null
  zones: ShapeZoneCell[]
  bestAttackZone: string | null
  dangerZone: string | null
}

export type TeamShapeOverlay = {
  tol: ShapeTolKey
  ivb: number
  hb: number
  peersUsed: number
  poolPitches: number
  teamSummary: {
    n: number
    swings: number
    pa: number
    whiff: number | null
    csw: number | null
    xwoba: number | null
    avgVelo: number | null
  }
  topOrder: {
    batterIds: number[]
    names: string[]
    n: number
    swings: number
    pa: number
    whiff: number | null
    csw: number | null
    xwoba: number | null
    bestAttackZone: string | null
    dangerZone: string | null
  }
  byBatter: Record<number, BatterShapeSlice>
}

type CompactShapePitch = {
  dIvb: number
  dHb: number
  velo: number | null
  relZ: number | null
  ext: number | null
  slot: number | null
  zone: Zone17 | null
  batterId: number | null
  stand: string
  balls: number | null
  strikes: number | null
  inning: number | null
  tto: number | null
  menOn: boolean
  risp: boolean
  spot: number | null
  margin: number | null
  swing: boolean
  whiff: boolean
  csw: boolean
  xwoba: number | null
  wobaDen: number
}

type RawLogPitch = {
  pitchType?: string
  plateX?: number | null
  plateZ?: number | null
  velo?: number | null
  description?: string | null
  balls?: number | null
  strikes?: number | null
  inning?: number | null
  batterId?: number | null
  onBase?: { first?: boolean; second?: boolean; third?: boolean } | null
  gamePk?: number | null
  atBatNumber?: number | null
  releasePosZ?: number | null
  armAngle?: number | null
  extension?: number | null
  pfx?: [number | null, number | null] | null
  tto?: number | null
  stand?: string | null
  woba?: number | null
  xwoba?: number | null
  wobaDen?: number | null
}

type CachedPoolEntry = {
  at: number
  peersUsed: number
  pitches: CompactShapePitch[]
  situations: ShapeSituationalBundle
}

const TTL_MS = 60 * 60 * 1000
const MAX_POOLS = 32
const MAX_PEERS = 42

const g = globalThis as unknown as {
  __x9ShapePoolV1?: Map<string, CachedPoolEntry>
  __x9ShapePoolInflightV1?: Map<string, Promise<CachedPoolEntry | null>>
}
const poolCache = (g.__x9ShapePoolV1 ??= new Map())
const inflightCache = (g.__x9ShapePoolInflightV1 ??= new Map())

const SWING_DESC = new Set([
  'swinging_strike',
  'swinging_strike_blocked',
  'foul',
  'foul_tip',
  'foul_bunt',
  'missed_bunt',
  'hit_into_play',
  'bunt_foul_tip',
])
const WHIFF_DESC = new Set(['swinging_strike', 'swinging_strike_blocked', 'foul_tip', 'missed_bunt'])
const CSW_DESC = new Set(['called_strike', 'swinging_strike', 'swinging_strike_blocked', 'foul_tip', 'missed_bunt'])

function snapHalf(v: number): number {
  return Math.round(v * 2) / 2
}

function aggCompact(rows: CompactShapePitch[], minSw = 8, minPa = 5): ShapeSplitBaseline {
  let vS = 0, vN = 0, sw = 0, wh = 0, csw = 0, xwS = 0, pa = 0
  for (const p of rows) {
    if (p.velo != null) { vS += p.velo; vN++ }
    if (p.swing) sw++
    if (p.whiff) wh++
    if (p.csw) csw++
    if (p.wobaDen > 0 && p.xwoba != null) { xwS += p.xwoba * p.wobaDen; pa += p.wobaDen }
  }
  return {
    n: rows.length,
    swings: sw,
    pa,
    velo: vN ? vS / vN : null,
    whiff: sw >= minSw ? wh / sw : null,
    csw: rows.length >= 10 ? csw / rows.length : null,
    xwoba: pa >= minPa ? xwS / pa : null,
  }
}

function buildSituationalSet(tol: ShapeTolKey, tolNum: number, all: CompactShapePitch[]): ShapeSituationalSet {
  const rows = all.filter(p => p.dIvb <= tolNum && p.dHb <= tolNum)
  const base = aggCompact(rows, 10, 6)
  let rzS = 0, rzN = 0, exS = 0, exN = 0, slS = 0, slN = 0
  for (const p of rows) {
    if (p.relZ != null) { rzS += p.relZ; rzN++ }
    if (p.ext != null) { exS += p.ext; exN++ }
    if (p.slot != null) { slS += p.slot; slN++ }
  }

  const pick = (pred: (p: CompactShapePitch) => boolean) => aggCompact(rows.filter(pred), 8, 5)
  const splits: Record<string, ShapeSplitBaseline> = {
    top: pick(p => p.spot != null && p.spot >= 1 && p.spot <= 3),
    mid: pick(p => p.spot != null && p.spot >= 4 && p.spot <= 6),
    bot: pick(p => p.spot != null && p.spot >= 7 && p.spot <= 9),
    empty: pick(p => !p.menOn),
    men: pick(p => p.menOn),
    risp: pick(p => p.risp),
    high: pick(p => (p.margin != null && Math.abs(p.margin) <= 2 && (p.inning ?? 0) >= 6) || ((p.inning ?? 0) >= 7 && p.menOn)),
    L: pick(p => p.stand === 'L'),
    R: pick(p => p.stand === 'R'),
    '00': pick(p => p.balls === 0 && p.strikes === 0),
    ahead: pick(p => p.balls != null && p.strikes != null && p.strikes > p.balls),
    behind: pick(p => p.balls != null && p.strikes != null && p.balls > p.strikes),
    '2k': pick(p => p.strikes === 2),
    tto1: pick(p => p.tto === 1),
    tto2: pick(p => p.tto === 2),
    tto3: pick(p => p.tto != null && p.tto >= 3),
    i13: pick(p => p.inning != null && p.inning <= 3),
    i46: pick(p => p.inning != null && p.inning >= 4 && p.inning <= 6),
    i7p: pick(p => p.inning != null && p.inning >= 7),
  }

  return {
    tol,
    totalPitches: rows.length,
    baseVelo: base.velo,
    baseWhiff: base.whiff,
    baseXwoba: base.xwoba,
    avgRelZ: rzN ? rzS / rzN : null,
    avgExt: exN ? exS / exN : null,
    avgSlot: slN ? slS / slN : null,
    splits,
  }
}

async function loadShapePoolEntry(
  pitchType: string,
  hand: Hand,
  season: number,
  ivb: number,
  hb: number,
  envelopePool?: EnvelopeArm[],
): Promise<CachedPoolEntry | null> {
  const sIvb = snapHalf(ivb)
  const sHb = snapHalf(hb)
  const key = `${season}|${pitchType}|${hand}|${sIvb.toFixed(1)}|${sHb.toFixed(1)}`
  const hit = poolCache.get(key)
  if (hit && Date.now() - hit.at < TTL_MS) return hit
  const pending = inflightCache.get(key)
  if (pending) return pending

  const work = (async (): Promise<CachedPoolEntry | null> => {
    const pool = getGcpSqlPool()
    if (!pool) return null

    try {
    // 1. Identify up to MAX_PEERS MLB arms in this season whose average shape sits within +-3.2" of target
    let peerIds: number[] = []
    if (envelopePool && envelopePool.length > 0) {
      peerIds = envelopePool
        .filter(a => a.season === season && Math.abs(a.ivb - sIvb) <= 3.2 && Math.abs(a.hb - sHb) <= 3.2 && a.n >= 60)
        .sort((a, b) => Math.hypot(a.ivb - sIvb, a.hb - sHb) - Math.hypot(b.ivb - sIvb, b.hb - sHb))
        .slice(0, MAX_PEERS)
        .map(a => a.id)
    }
    if (peerIds.length < 6) {
      const pRes = await pool.query<{ pitcher_id: number }>(
        `SELECT pitcher_id
           FROM public.pitch_shape_pitcher
          WHERE season = $1 AND pitch_type = $2 AND p_throws = $3
            AND ABS(ivb - $4) <= 3.5 AND ABS(hb - $5) <= 3.5 AND n_pitches >= 40
          ORDER BY ((ivb - $4) * (ivb - $4) + (hb - $5) * (hb - $5)) ASC
          LIMIT $6`,
        [season, pitchType, hand, sIvb, sHb, MAX_PEERS],
      )
      peerIds = [...new Set(pRes.rows.map(r => Number(r.pitcher_id)))]
    }
    if (!peerIds.length) return null

    // 2. Parallel primary-key batch read of pitch-log:v2 + bullpen_pas lineup spots/margins
    const cacheKeys = peerIds.map(id => `pitch-log:v2:mlb:season:${season}:${id}`)
    const [logsRes, bpRes] = await Promise.all([
      pool.query<{ cache_key: string; payload_gz: Buffer }>(
        `SELECT cache_key, payload_gz FROM public.savant_cache_gcp WHERE cache_key = ANY($1::text[])`,
        [cacheKeys],
      ),
      pool
        .query<{ pitcher: number; game_pk: number; ab: number; spot: number | null; margin: number | null }>(
          `SELECT pitcher, game_pk, ab, spot, margin FROM public.bullpen_pas WHERE season = $1 AND pitcher = ANY($2::int[])`,
          [season, peerIds],
        )
        .catch(() => ({ rows: [] })),
    ])

    if (!logsRes.rows.length) return null

    const bpMap = new Map<string, { spot: number | null; margin: number | null }>()
    for (const r of bpRes.rows) {
      bpMap.set(`${r.pitcher}:${r.game_pk}:${r.ab}`, { spot: r.spot, margin: r.margin })
    }

    const flip = hand === 'L' ? 1 : -1
    const pitches: CompactShapePitch[] = []

    for (const row of logsRes.rows) {
      if (!row.payload_gz) continue
      const pidStr = row.cache_key.split(':').pop() ?? ''
      const pid = Number(pidStr)
      let arr: RawLogPitch[]
      try {
        const parsed = JSON.parse(zlib.gunzipSync(row.payload_gz).toString('utf8')) as
          | RawLogPitch[]
          | { pitches?: RawLogPitch[]; rows?: RawLogPitch[] }
        arr = Array.isArray(parsed) ? parsed : (parsed.pitches ?? parsed.rows ?? [])
      } catch {
        continue
      }
      if (!arr.length) continue

      // Infer starter lineup order 1-9 per gamePk when pitcher started inning 1
      const inferredSpot = new Map<string, number>()
      const byGame = new Map<number, RawLogPitch[]>()
      for (const p of arr) {
        if (p.gamePk == null) continue
        const gArr = byGame.get(p.gamePk)
        if (gArr) gArr.push(p)
        else byGame.set(p.gamePk, [p])
      }
      for (const [pk, gArr] of byGame) {
        gArr.sort((a, b) => (a.atBatNumber ?? 0) - (b.atBatNumber ?? 0))
        if ((gArr[0]?.inning ?? 9) === 1) {
          const order: number[] = []
          for (const p of gArr) {
            if (p.batterId == null) continue
            if (!order.includes(p.batterId) && order.length < 9) order.push(p.batterId)
          }
          order.forEach((bid, idx) => inferredSpot.set(`${pk}:${bid}`, idx + 1))
        }
      }

      for (const p of arr) {
        if (p.pitchType !== pitchType || !p.pfx || p.pfx[0] == null || p.pfx[1] == null) continue
        const pIvb = p.pfx[1] * 12
        const pHb = flip * p.pfx[0] * 12
        const dIvb = Math.abs(pIvb - sIvb)
        const dHb = Math.abs(pHb - sHb)
        if (dIvb > 2.0 || dHb > 2.0) continue

        const pk = p.gamePk ?? 0
        const bp = p.atBatNumber != null ? bpMap.get(`${pid}:${pk}:${p.atBatNumber}`) : undefined
        const spot = bp?.spot ?? (p.batterId != null ? inferredSpot.get(`${pk}:${p.batterId}`) ?? null : null)
        const ob = p.onBase
        const menOn = Boolean(ob?.first || ob?.second || ob?.third)
        const risp = Boolean(ob?.second || ob?.third)
        const desc = p.description ?? ''
        const zone = p.plateX != null && p.plateZ != null ? zoneOf(p.plateX, p.plateZ) : null

        pitches.push({
          dIvb,
          dHb,
          velo: p.velo ?? null,
          relZ: p.releasePosZ ?? null,
          ext: p.extension ?? null,
          slot: p.armAngle ?? null,
          zone,
          batterId: p.batterId ?? null,
          stand: p.stand ?? '',
          balls: p.balls ?? null,
          strikes: p.strikes ?? null,
          inning: p.inning ?? null,
          tto: p.tto ?? null,
          menOn,
          risp,
          spot,
          margin: bp?.margin ?? null,
          swing: SWING_DESC.has(desc),
          whiff: WHIFF_DESC.has(desc),
          csw: CSW_DESC.has(desc),
          xwoba: p.xwoba ?? p.woba ?? null,
          wobaDen: p.wobaDen ?? 0,
        })
      }
    }

    const byTol: Record<ShapeTolKey, ShapeSituationalSet> = {
      '1.0': buildSituationalSet('1.0', 1.0, pitches),
      '1.5': buildSituationalSet('1.5', 1.5, pitches),
      '2.0': buildSituationalSet('2.0', 2.0, pitches),
    }

    const situations: ShapeSituationalBundle = {
      pitchType,
      hand,
      season,
      ivb: sIvb,
      hb: sHb,
      peersUsed: logsRes.rows.length,
      mlbMedianSd: MLB_PITCH_SD[pitchType] ?? { ivb: 2.1, hb: 2.05 },
      byTol,
    }

    // LRU cap to keep RAM tiny
    if (poolCache.size >= MAX_POOLS) {
      const oldest = poolCache.keys().next().value
      if (oldest) poolCache.delete(oldest)
    }

      const entry: CachedPoolEntry = { at: Date.now(), peersUsed: logsRes.rows.length, pitches, situations }
      poolCache.set(key, entry)
      return entry
    } catch (e) {
      logOnce('loadShapePoolEntry', 'shape-pool', 'Cloud SQL error', e instanceof Error ? e.message : String(e))
      return null
    } finally {
      inflightCache.delete(key)
    }
  })()

  inflightCache.set(key, work)
  return work
}

export async function getShapeSituationalBaselines(params: {
  pitchType: string
  hand: Hand
  season: number
  ivb: number
  hb: number
  envelopePool?: EnvelopeArm[]
}): Promise<ShapeSituationalBundle | null> {
  const entry = await loadShapePoolEntry(params.pitchType, params.hand, params.season, params.ivb, params.hb, params.envelopePool)
  return entry?.situations ?? null
}

function summarizeZoneList(
  pitches: CompactShapePitch[],
  hand: Hand,
  stand: 'L' | 'R' | null,
): { zones: ShapeZoneCell[]; bestAttackZone: string | null; dangerZone: string | null } {
  const map = new Map<Zone17, { n: number; sw: number; wh: number; xwS: number; pa: number }>()
  for (const p of pitches) {
    if (!p.zone) continue
    const cur = map.get(p.zone) ?? { n: 0, sw: 0, wh: 0, xwS: 0, pa: 0 }
    cur.n++
    if (p.swing) cur.sw++
    if (p.whiff) cur.wh++
    if (p.wobaDen > 0 && p.xwoba != null) { cur.xwS += p.xwoba * p.wobaDen; cur.pa += p.wobaDen }
    map.set(p.zone, cur)
  }
  const zones: ShapeZoneCell[] = [...map.entries()].map(([zone, v]) => ({
    zone,
    n: v.n,
    swings: v.sw,
    whiff: v.sw >= 2 ? v.wh / v.sw : null,
    xwoba: v.pa >= 2 ? v.xwS / v.pa : null,
    pa: v.pa,
  }))
  const best = [...zones]
    .filter(z => z.swings >= 2 && z.whiff != null)
    .sort((a, b) => (b.whiff! - a.whiff!) || (b.swings - a.swings))[0]
  const danger = [...zones]
    .filter(z => z.pa >= 2 && z.xwoba != null)
    .sort((a, b) => b.xwoba! - a.xwoba!)[0]
  return {
    zones,
    bestAttackZone: best ? `${zoneName(best.zone, hand, stand)} (${Math.round(best.whiff! * 100)}% W, n=${best.n})` : null,
    dangerZone: danger ? `${zoneName(danger.zone, hand, stand)} (${danger.xwoba!.toFixed(3).replace(/^0/, '')}, n=${danger.n})` : null,
  }
}

export async function getTeamShapeOverlay(params: {
  pitchType: string
  hand: Hand
  season: number
  ivb: number
  hb: number
  tol: ShapeTolKey
  batters: { id: number; name: string; bats: string }[]
  envelopePool?: EnvelopeArm[]
}): Promise<TeamShapeOverlay | null> {
  const entry = await loadShapePoolEntry(params.pitchType, params.hand, params.season, params.ivb, params.hb, params.envelopePool)
  if (!entry) return null

  const tolNum = params.tol === '1.0' ? 1.0 : params.tol === '2.0' ? 2.0 : 1.5
  const inShape = entry.pitches.filter(p => p.dIvb <= tolNum && p.dHb <= tolNum)
  const batterSet = new Set(params.batters.map(b => b.id))
  const top3 = params.batters.slice(0, 3)
  const topSet = new Set(top3.map(b => b.id))

  const teamPitches = inShape.filter(p => p.batterId != null && batterSet.has(p.batterId))
  const topPitches = teamPitches.filter(p => p.batterId != null && topSet.has(p.batterId))

  const tAgg = aggCompact(teamPitches, 5, 3)
  const topAgg = aggCompact(topPitches, 4, 3)
  const topZones = summarizeZoneList(topPitches, params.hand, null)

  const byBatter: Record<number, BatterShapeSlice> = {}
  for (const b of params.batters) {
    const bp = teamPitches.filter(p => p.batterId === b.id)
    const agg = aggCompact(bp, 3, 2)
    const stand: 'L' | 'R' | null = b.bats === 'L' ? 'L' : b.bats === 'R' ? 'R' : null
    const zSummary = summarizeZoneList(bp, params.hand, stand)
    byBatter[b.id] = {
      n: agg.n,
      swings: agg.swings,
      pa: agg.pa,
      whiff: agg.whiff,
      csw: agg.csw,
      xwoba: agg.xwoba,
      zones: zSummary.zones,
      bestAttackZone: zSummary.bestAttackZone,
      dangerZone: zSummary.dangerZone,
    }
  }

  return {
    tol: params.tol,
    ivb: entry.situations.ivb,
    hb: entry.situations.hb,
    peersUsed: entry.peersUsed,
    poolPitches: inShape.length,
    teamSummary: {
      n: tAgg.n,
      swings: tAgg.swings,
      pa: tAgg.pa,
      whiff: tAgg.whiff,
      csw: tAgg.csw,
      xwoba: tAgg.xwoba,
      avgVelo: tAgg.velo,
    },
    topOrder: {
      batterIds: top3.map(b => b.id),
      names: top3.map(b => b.name),
      n: topAgg.n,
      swings: topAgg.swings,
      pa: topAgg.pa,
      whiff: topAgg.whiff,
      csw: topAgg.csw,
      xwoba: topAgg.xwoba,
      bestAttackZone: topZones.bestAttackZone,
      dangerZone: topZones.dangerZone,
    },
    byBatter,
  }
}
