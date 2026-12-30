import 'server-only'
// src/lib/pitch-shape/deep-context.ts
//
// Front-office deep context for the Pitch Shape Lab Pitcher Dossier:
//   1. Mechanics Envelope Pool (2024-2026 MLB pitcher-seasons from Cloud SQL, 1h RAM cache)
//      enabling live client-side filtering by +-arm angle, +-extension, +-release side (3B/1B), +-release height.
//   2. Situational & Leverage Splits + Ballpark / Weather Break Splits (Drew Rasmussen stadium-break view)
//      read from Cloud SQL savant_cache_gcp pitch-log + batched game_conditions + games + bullpen_pas.

import zlib from 'node:zlib'
import { getGcpSqlPool } from '@/lib/gcp-sql'
import { logOnce } from '@/lib/log'
import type { Hand } from './model'

export type EnvelopeArm = {
  id: number
  name: string
  team: string
  season: number
  n: number
  velo: number
  ivb: number
  hb: number
  slot: number | null
  relX: number | null
  relZ: number | null
  ext: number | null
  spin: number | null
  swings: number
  whiff: number | null
  pa: number
  xwoba: number | null
  woba: number | null
  rvN: number
  saved: number | null
}

export type SplitMetrics = {
  key: string
  label: string
  group: string
  n: number
  velo: number | null
  dVelo: number | null
  ivb: number | null
  dIvb: number | null
  hb: number | null
  dHb: number | null
  spin: number | null
  whiff: number | null
  swings: number
  csw: number | null
  xwoba: number | null
  pa: number
}

export type BallparkBreakRow = {
  venue: string
  team: string
  roof: string
  avgTemp: number | null
  n: number
  velo: number | null
  dVelo: number | null
  ivb: number | null
  dIvb: number | null
  hb: number | null
  dHb: number | null
  spin: number | null
  whiff: number | null
  swings: number
  xwoba: number | null
  pa: number
}

export type DeepPitchContext = {
  totalPitches: number
  baseVelo: number | null
  baseIvb: number | null
  baseHb: number | null
  baseWhiff: number | null
  baseXwoba: number | null
  meanSpinAxis: number | null
  lineupTiers: SplitMetrics[]
  leverageSplits: SplitMetrics[]
  platoonSplits: SplitMetrics[]
  countSplits: SplitMetrics[]
  ttoSplits: SplitMetrics[]
  inningSplits: SplitMetrics[]
  envSplits: SplitMetrics[]
  ballparks: BallparkBreakRow[]
}

const TTL_MS = 60 * 60 * 1000
const g = globalThis as unknown as {
  __x9EnvPool?: Map<string, { at: number; rows: EnvelopeArm[] }>
  __x9DeepCtx?: Map<string, { at: number; data: DeepPitchContext }>
}
const envCache = (g.__x9EnvPool ??= new Map())
const ctxCache = (g.__x9DeepCtx ??= new Map())

const num = (v: unknown): number | null => {
  if (v == null || v === '') return null
  const x = Number(v)
  return Number.isFinite(x) ? x : null
}

/**
 * All 2024-2026 MLB pitcher-seasons of one pitch type and throwing hand with full release mechanics
 * (arm angle, extension, release X/Z, spin) and outcomes (Whiff%, xwOBA, Runs Saved/100 vs league).
 * Cached in RAM for 1 hour so live browser slider adjustments run instantaneously.
 */
export async function getMechanicsEnvelopePool(type: string, hand: Hand): Promise<EnvelopeArm[]> {
  const key = `${type}|${hand}`
  const hit = envCache.get(key)
  if (hit && Date.now() - hit.at < TTL_MS) return hit.rows

  const pool = getGcpSqlPool()
  if (!pool) return []

  try {
    const res = await pool.query<{
      pitcher_id: number
      pitcher_name: string | null
      team_abbr: string | null
      season: number
      n_pitches: number
      velo: string | number | null
      ivb: string | number | null
      hb: string | number | null
      slot: string | number | null
      rel_x: string | number | null
      rel_z: string | number | null
      ext: string | number | null
      spin: string | number | null
      n_swings: number | null
      n_whiffs: number | null
      rv_n: number | null
      rv: string | number | null
      woba_den: number | null
      woba_sum: string | number | null
      xwoba_sum: string | number | null
    }>(
      `WITH m AS (
         SELECT pitcher_id, season, pitch_type,
                SUM(release_pos_x * n_pitches) / NULLIF(SUM(n_pitches), 0) AS rel_x,
                SUM(release_pos_z * n_pitches) / NULLIF(SUM(n_pitches), 0) AS rel_z,
                SUM(release_extension * n_pitches) / NULLIF(SUM(CASE WHEN release_extension IS NOT NULL THEN n_pitches ELSE 0 END), 0) AS ext,
                SUM(release_spin_rate * n_pitches) / NULLIF(SUM(CASE WHEN release_spin_rate IS NOT NULL THEN n_pitches ELSE 0 END), 0) AS spin
           FROM public.pitch_shape_monthly
          WHERE pitch_type = $1 AND season >= 2024
          GROUP BY pitcher_id, season, pitch_type
       )
       SELECT p.pitcher_id, p.pitcher_name, p.team_abbr, p.season, p.n_pitches,
              p.velo, p.ivb, p.hb, p.slot,
              m.rel_x, m.rel_z, m.ext, m.spin,
              r.n_swings, r.n_whiffs, r.rv_n, r.rv, r.woba_den, r.woba_sum, r.xwoba_sum
         FROM public.pitch_shape_pitcher p
         LEFT JOIN m ON m.pitcher_id = p.pitcher_id AND m.season = p.season AND m.pitch_type = p.pitch_type
         LEFT JOIN public.pitch_shape_results_pitcher r
           ON r.pitcher_id = p.pitcher_id AND r.season = p.season AND r.pitch_type = p.pitch_type AND r.p_throws = p.p_throws
        WHERE p.pitch_type = $1 AND p.p_throws = $2 AND p.season >= 2024 AND p.n_pitches >= 60`,
      [type, hand],
    )

    // League average runs per 100 pitches for this pitch type & hand across the pool
    let lgRvSum = 0
    let lgRvN = 0
    for (const r of res.rows) {
      const rn = Number(r.rv_n ?? 0)
      const rv = num(r.rv)
      if (rn > 0 && rv != null) {
        lgRvSum += rv
        lgRvN += rn
      }
    }
    const lgRuns100 = lgRvN > 0 ? (100 * lgRvSum) / lgRvN : 0

    const rows: EnvelopeArm[] = []
    for (const r of res.rows) {
      const velo = num(r.velo)
      const ivb = num(r.ivb)
      const hb = num(r.hb)
      if (velo == null || ivb == null || hb == null) continue
      const sw = Number(r.n_swings ?? 0)
      const wh = Number(r.n_whiffs ?? 0)
      const pa = Number(r.woba_den ?? 0)
      const ws = num(r.woba_sum)
      const xs = num(r.xwoba_sum)
      const rvN = Number(r.rv_n ?? 0)
      const rv = num(r.rv)
      rows.push({
        id: Number(r.pitcher_id),
        name: r.pitcher_name ?? `#${r.pitcher_id}`,
        team: r.team_abbr ?? '',
        season: Number(r.season),
        n: Number(r.n_pitches),
        velo,
        ivb,
        hb,
        slot: num(r.slot),
        relX: num(r.rel_x),
        relZ: num(r.rel_z),
        ext: num(r.ext),
        spin: num(r.spin) != null ? Math.round(num(r.spin)!) : null,
        swings: sw,
        whiff: sw >= 25 ? wh / sw : null,
        pa,
        xwoba: pa >= 15 && xs != null ? xs / pa : null,
        woba: pa >= 15 && ws != null ? ws / pa : null,
        rvN,
        saved: rvN >= 60 && rv != null ? lgRuns100 - (100 * rv) / rvN : null,
      })
    }

    envCache.set(key, { at: Date.now(), rows })
    return rows
  } catch (e) {
    logOnce('getMechanicsEnvelopePool', 'deep-context', 'Cloud SQL error', e instanceof Error ? e.message : String(e))
    return []
  }
}

type RawLogPitch = {
  date?: string
  pitchType?: string
  velo?: number | null
  description?: string | null
  balls?: number | null
  strikes?: number | null
  inning?: number | null
  batterId?: number | null
  onBase?: { first?: boolean; second?: boolean; third?: boolean } | null
  gamePk?: number | null
  atBatNumber?: number | null
  spinRate?: number | null
  spinAxis?: number | null
  pfx?: [number | null, number | null] | null
  topBot?: string | null
  tto?: number | null
  stand?: string | null
  woba?: number | null
  xwoba?: number | null
  wobaDen?: number | null
}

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

function aggBucket(
  key: string,
  label: string,
  group: string,
  pitches: { velo: number | null; ivb: number | null; hb: number | null; spin: number | null; desc: string; xwoba: number | null; wobaDen: number }[],
  base: { velo: number | null; ivb: number | null; hb: number | null },
): SplitMetrics {
  let vS = 0, vN = 0, iS = 0, iN = 0, hS = 0, hN = 0, spS = 0, spN = 0
  let sw = 0, wh = 0, csw = 0, xwS = 0, pa = 0
  for (const p of pitches) {
    if (p.velo != null) { vS += p.velo; vN++ }
    if (p.ivb != null) { iS += p.ivb; iN++ }
    if (p.hb != null) { hS += p.hb; hN++ }
    if (p.spin != null) { spS += p.spin; spN++ }
    if (SWING_DESC.has(p.desc)) sw++
    if (WHIFF_DESC.has(p.desc)) wh++
    if (CSW_DESC.has(p.desc)) csw++
    if (p.wobaDen > 0 && p.xwoba != null) { xwS += p.xwoba * p.wobaDen; pa += p.wobaDen }
  }
  const velo = vN ? vS / vN : null
  const ivb = iN ? iS / iN : null
  const hb = hN ? hS / hN : null
  return {
    key,
    label,
    group,
    n: pitches.length,
    velo,
    dVelo: velo != null && base.velo != null ? velo - base.velo : null,
    ivb,
    dIvb: ivb != null && base.ivb != null ? ivb - base.ivb : null,
    hb,
    dHb: hb != null && base.hb != null ? hb - base.hb : null,
    spin: spN ? Math.round(spS / spN) : null,
    whiff: sw >= 8 ? wh / sw : null,
    swings: sw,
    csw: pitches.length >= 10 ? csw / pitches.length : null,
    xwoba: pa >= 5 ? xwS / pa : null,
    pa,
  }
}

/**
 * Situational, leverage, lineup-tier, and ballpark/weather break splits for one MLB pitcher's pitch.
 * Reads cached gzipped pitch log from Cloud SQL savant_cache_gcp + batched game_conditions & bullpen_pas.
 */
export async function getPitcherDeepContext(
  pitcherId: number,
  season: number,
  type: string,
  hand: Hand,
  ownTeamAbbr: string,
): Promise<DeepPitchContext | null> {
  const key = `${pitcherId}|${season}|${type}`
  const hit = ctxCache.get(key)
  if (hit && Date.now() - hit.at < TTL_MS) return hit.data

  const pool = getGcpSqlPool()
  if (!pool) return null

  try {
    const cacheKey = `pitch-log:v2:mlb:season:${season}:${pitcherId}`
    const sc = await pool.query<{ payload_gz: Buffer }>(
      `SELECT payload_gz FROM public.savant_cache_gcp WHERE cache_key = $1 LIMIT 1`,
      [cacheKey],
    )
    if (!sc.rows.length || !sc.rows[0].payload_gz) return null

    const parsed = JSON.parse(zlib.gunzipSync(sc.rows[0].payload_gz).toString('utf8')) as
      | RawLogPitch[]
      | { pitches?: RawLogPitch[]; rows?: RawLogPitch[] }
    const allPitches: RawLogPitch[] = Array.isArray(parsed) ? parsed : (parsed.pitches ?? parsed.rows ?? [])
    if (!allPitches.length) return null

    const pks = [...new Set(allPitches.map(p => p.gamePk).filter((x): x is number => typeof x === 'number' && x > 0))]

    // Batched lookups for game_conditions (venue/roof/temp), games (home_team), and bullpen_pas (lineup spot & score margin)
    const [gcRes, gmRes, bpRes] = await Promise.all([
      pks.length
        ? pool.query<{ game_pk: number; venue_name: string | null; roof_type: string | null; temp_f: number | null; day_night: string | null }>(
            `SELECT game_pk, venue_name, roof_type, temp_f, day_night FROM public.game_conditions WHERE game_pk = ANY($1::int[])`,
            [pks],
          )
        : Promise.resolve({ rows: [] }),
      pks.length
        ? pool.query<{ game_pk: string | number; home_team: string | null; away_team: string | null }>(
            `SELECT game_pk, home_team, away_team FROM public.games WHERE game_pk = ANY($1::int[])`,
            [pks],
          )
        : Promise.resolve({ rows: [] }),
      pool
        .query<{ game_pk: number; ab: number; spot: number | null; margin: number | null }>(
          `SELECT game_pk, ab, spot, margin FROM public.bullpen_pas WHERE season = $1 AND pitcher = $2`,
          [season, pitcherId],
        )
        .catch(() => ({ rows: [] })),
    ])

    const gcMap = new Map(gcRes.rows.map(r => [Number(r.game_pk), r]))
    const gmMap = new Map(gmRes.rows.map(r => [Number(r.game_pk), r]))
    const bpMap = new Map(bpRes.rows.map(r => [`${r.game_pk}:${r.ab}`, { spot: r.spot, margin: r.margin }]))

    // Infer lineup spot (1-9) for starters via distinct batters in 1st TTO ordered by atBatNumber per game
    const inferredSpot = new Map<string, number>()
    const byGame = new Map<number, RawLogPitch[]>()
    for (const p of allPitches) {
      if (p.gamePk == null) continue
      const arr = byGame.get(p.gamePk) ?? []
      arr.push(p)
      byGame.set(p.gamePk, arr)
    }
    for (const [pk, arr] of byGame) {
      const sorted = [...arr].sort((a, b) => (a.atBatNumber ?? 0) - (b.atBatNumber ?? 0))
      const firstInning = sorted[0]?.inning ?? 9
      // Only infer 1-9 lineup slots directly when the pitcher started inning 1
      if (firstInning === 1) {
        const order: number[] = []
        for (const p of sorted) {
          if (p.batterId == null) continue
          if (!order.includes(p.batterId) && order.length < 9) order.push(p.batterId)
        }
        order.forEach((bid, idx) => inferredSpot.set(`${pk}:${bid}`, idx + 1))
      }
    }

    // Filter to active pitch type and enrich each pitch
    const flip = hand === 'L' ? 1 : -1
    const rows = allPitches
      .filter(p => p.pitchType === type)
      .map(p => {
        const pk = p.gamePk ?? 0
        const gc = gcMap.get(pk)
        const gm = gmMap.get(pk)
        const bp = p.atBatNumber != null ? bpMap.get(`${pk}:${p.atBatNumber}`) : undefined
        const spot = bp?.spot ?? (p.batterId != null ? inferredSpot.get(`${pk}:${p.batterId}`) ?? null : null)
        const margin = bp?.margin ?? null
        const ob = p.onBase
        const menOn = Boolean(ob?.first || ob?.second || ob?.third)
        const risp = Boolean(ob?.second || ob?.third)
        const ivb = p.pfx?.[1] != null ? p.pfx[1] * 12 : null
        const hb = p.pfx?.[0] != null ? flip * p.pfx[0] * 12 : null
        const homeTeam = gm?.home_team?.toUpperCase() ?? ''
        const isHome = homeTeam !== '' && homeTeam === ownTeamAbbr.toUpperCase()
        const roofRaw = (gc?.roof_type ?? '').toLowerCase()
        const isIndoor = roofRaw.includes('dome') || roofRaw.includes('closed') || roofRaw.includes('retract')
        return {
          velo: p.velo ?? null,
          ivb,
          hb,
          spin: p.spinRate ?? null,
          spinAxis: p.spinAxis ?? null,
          desc: p.description ?? '',
          xwoba: p.xwoba ?? p.woba ?? null,
          wobaDen: p.wobaDen ?? 0,
          stand: p.stand ?? '',
          balls: p.balls ?? null,
          strikes: p.strikes ?? null,
          inning: p.inning ?? null,
          tto: p.tto ?? null,
          menOn,
          risp,
          spot,
          margin,
          isHome,
          hasHome: homeTeam !== '',
          homeTeam,
          venue: gc?.venue_name ?? null,
          roof: gc?.roof_type ?? 'Unknown',
          isIndoor,
          hasRoof: Boolean(gc?.roof_type),
          temp: gc?.temp_f ?? null,
          dayNight: gc?.day_night ?? null,
        }
      })

    if (!rows.length) return null

    const baseAll = aggBucket('all', 'Season', 'base', rows, { velo: null, ivb: null, hb: null })
    const base = { velo: baseAll.velo, ivb: baseAll.ivb, hb: baseAll.hb }

    const mk = (k: string, l: string, grp: string, pred: (r: (typeof rows)[number]) => boolean) =>
      aggBucket(k, l, grp, rows.filter(pred), base)

    const lineupTiers = [
      mk('top', 'Top (1-3)', 'Lineup', r => r.spot != null && r.spot >= 1 && r.spot <= 3),
      mk('mid', 'Middle (4-6)', 'Lineup', r => r.spot != null && r.spot >= 4 && r.spot <= 6),
      mk('bot', 'Bottom (7-9)', 'Lineup', r => r.spot != null && r.spot >= 7 && r.spot <= 9),
    ].filter(x => x.n > 0)

    const leverageSplits = [
      mk('empty', 'Bases Empty', 'Leverage', r => !r.menOn),
      mk('men', 'Runners On', 'Leverage', r => r.menOn),
      mk('risp', 'RISP (2B/3B)', 'Leverage', r => r.risp),
      mk('high', 'Late / Close', 'Leverage', r => (r.margin != null && Math.abs(r.margin) <= 2 && (r.inning ?? 0) >= 6) || ((r.inning ?? 0) >= 7 && r.menOn)),
    ].filter(x => x.n > 0)

    const platoonSplits = [
      mk('L', 'vs LHH', 'Platoon', r => r.stand === 'L'),
      mk('R', 'vs RHH', 'Platoon', r => r.stand === 'R'),
    ].filter(x => x.n > 0)

    const countSplits = [
      mk('00', '0-0 First Pitch', 'Count', r => r.balls === 0 && r.strikes === 0),
      mk('ahead', 'Ahead', 'Count', r => r.balls != null && r.strikes != null && r.strikes > r.balls),
      mk('behind', 'Behind', 'Count', r => r.balls != null && r.strikes != null && r.balls > r.strikes),
      mk('2k', 'Two Strikes', 'Count', r => r.strikes === 2),
    ].filter(x => x.n > 0)

    const ttoSplits = [
      mk('tto1', '1st Time Thru', 'TTO', r => r.tto === 1),
      mk('tto2', '2nd Time Thru', 'TTO', r => r.tto === 2),
      mk('tto3', '3rd+ Time Thru', 'TTO', r => r.tto != null && r.tto >= 3),
    ].filter(x => x.n > 0)

    const inningSplits = [
      mk('i13', 'Innings 1-3', 'Inning', r => r.inning != null && r.inning <= 3),
      mk('i46', 'Innings 4-6', 'Inning', r => r.inning != null && r.inning >= 4 && r.inning <= 6),
      mk('i7p', 'Innings 7+', 'Inning', r => r.inning != null && r.inning >= 7),
    ].filter(x => x.n > 0)

    const envSplits = [
      mk('home', 'Home Park', 'Venue', r => r.hasHome && r.isHome),
      mk('road', 'Road Parks', 'Venue', r => r.hasHome && !r.isHome),
      mk('indoor', 'Dome / Retract.', 'Roof', r => r.hasRoof && r.isIndoor),
      mk('open', 'Open Air', 'Roof', r => r.hasRoof && !r.isIndoor),
      mk('cool', 'Cool (<65°F)', 'Temp', r => r.temp != null && r.temp < 65),
      mk('mild', 'Mild (65-79°F)', 'Temp', r => r.temp != null && r.temp >= 65 && r.temp <= 79),
      mk('hot', 'Hot (80°F+)', 'Temp', r => r.temp != null && r.temp >= 80),
      mk('day', 'Day Games', 'Time', r => r.dayNight === 'day'),
      mk('night', 'Night Games', 'Time', r => r.dayNight === 'night'),
    ].filter(x => x.n > 0)

    // Group by ballpark venue
    const byVenue = new Map<string, (typeof rows)>()
    for (const r of rows) {
      if (!r.venue) continue
      const arr = byVenue.get(r.venue) ?? []
      arr.push(r)
      byVenue.set(r.venue, arr)
    }
    const ballparks: BallparkBreakRow[] = [...byVenue.entries()]
      .filter(([, arr]) => arr.length >= 6)
      .map(([venue, arr]) => {
        const a = aggBucket(venue, venue, 'park', arr, base)
        const temps = arr.map(x => x.temp).filter((t): t is number => t != null)
        const avgTemp = temps.length ? Math.round(temps.reduce((s, t) => s + t, 0) / temps.length) : null
        return {
          venue,
          team: arr[0]?.homeTeam ?? '',
          roof: arr[0]?.roof ?? 'Unknown',
          avgTemp,
          n: a.n,
          velo: a.velo,
          dVelo: a.dVelo,
          ivb: a.ivb,
          dIvb: a.dIvb,
          hb: a.hb,
          dHb: a.dHb,
          spin: a.spin,
          whiff: a.whiff,
          swings: a.swings,
          xwoba: a.xwoba,
          pa: a.pa,
        }
      })
      .sort((a, b) => b.n - a.n)

    // Circular mean of Statcast spinAxis (degrees)
    let sinA = 0, cosA = 0, axisN = 0
    for (const r of rows) {
      if (r.spinAxis != null && Number.isFinite(r.spinAxis)) {
        const rad = (r.spinAxis * Math.PI) / 180
        sinA += Math.sin(rad); cosA += Math.cos(rad); axisN++
      }
    }
    const meanSpinAxis = axisN > 0 ? ((((Math.atan2(sinA, cosA) * 180) / Math.PI) % 360) + 360) % 360 : null

    const data: DeepPitchContext = {
      totalPitches: rows.length,
      baseVelo: baseAll.velo,
      baseIvb: baseAll.ivb,
      baseHb: baseAll.hb,
      baseWhiff: baseAll.whiff,
      baseXwoba: baseAll.xwoba,
      meanSpinAxis,
      lineupTiers,
      leverageSplits,
      platoonSplits,
      countSplits,
      ttoSplits,
      inningSplits,
      envSplits,
      ballparks,
    }

    ctxCache.set(key, { at: Date.now(), data })
    return data
  } catch (e) {
    logOnce('getPitcherDeepContext', 'deep-context', 'Cloud SQL error', e instanceof Error ? e.message : String(e))
    return null
  }
}
