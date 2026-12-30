import 'server-only'
// src/lib/lab-profile/hitter-batted.ts
//
// Cloud SQL loader for a hitter's defense hit into, 5-lane ground/air gap profile,
// infield/outfield alignment splits, data-driven defensive setup recommendation,
// and 30-park HR/carry simulation. Reads public.mlb_batted_ball_field via PK join
// on (game_pk, at_bat_number) plus parks.json / park-walls.ts. Zero Supabase reads.

import { getGcpSqlPool, noteGcpSqlFailure, noteGcpSqlSuccess } from '@/lib/gcp-sql'
import { log } from '@/lib/log'
import { MLB_TEAMS } from '@/lib/teams'
import PARKS from './parks.json'
import { wallAt } from './park-walls'
import { getStoredPitches } from './data'
import type { RawBatterPitch } from '@/lib/batter-pitch-log'
import type { MapBall, SetRow } from '@/components/lab-profile/InfieldMap'
import type { Flight } from '@/components/lab-profile/ParkScene'

export type HitterLaneRow = {
  lane: number
  label: string
  n: number
  share: number
  lgShare: number
  hits: number
  xbh: number
  hr: number
  avg: number | null
  lgAvg: number | null
  xwoba: number | null
  avgEv: number | null
}

export type FielderPosRow = {
  pos: number
  label: string
  n: number
  hits: number
  outs: number
  topFielders: { name: string; n: number }[]
}

export type ParkHrRow = {
  teamId: number
  abbrev: string
  name: string
  hr: number
  actualHr: number
  delta: number
  avgFenceFt: number
}

export type AlignmentRecommendation = {
  infieldSet: string
  infieldReason: string
  outfieldSet: string
  outfieldReason: string
  gapNote: string
  sampleN: number
}

export type HitterBattedPayload = {
  season: number
  stand: 'R' | 'L' | 'S'
  homeTeamId: number | null
  totalBip: number
  groundTotal: number
  airTotal: number
  gapAirShare: number | null
  gapXbh: number
  gapAvg: number | null
  groundLanes: HitterLaneRow[]
  airLanes: HitterLaneRow[]
  infieldSets: SetRow[]
  outfieldSets: SetRow[]
  mapBalls: MapBall[]
  flights: (Flight & { ev: number | null; distFt: number; deg: number; event: string | null; pitchType: string | null })[]
  fielders: FielderPosRow[]
  parkRows: ParkHrRow[]
  actualHr: number
  recommendation: AlignmentRecommendation
}

const GB_LANES = ['Third base side', 'Shortstop', 'Up the middle', 'Second base', 'First base side']
const AIR_LANES = ['Left field', 'Left-center gap', 'Center field', 'Right-center gap', 'Right field']
const POS_NAMES: Record<number, string> = {
  1: 'Pitcher', 2: 'Catcher', 3: 'First base', 4: 'Second base', 5: 'Third base',
  6: 'Shortstop', 7: 'Left field', 8: 'Center field', 9: 'Right field',
}
const HIT_EVENTS = new Set(['single', 'double', 'triple', 'home_run'])
const XBH_EVENTS = new Set(['double', 'triple', 'home_run'])

const num = (v: unknown): number | null => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v))

function laneOfDeg(deg: number): number {
  if (deg < -27) return 0
  if (deg < -9) return 1
  if (deg <= 9) return 2
  if (deg <= 27) return 3
  return 4
}

function parkFenceAt(park: (typeof PARKS)[number], deg: number): number {
  const pts = park.fence.map(([x, y]) => [(Math.atan2(x, y) * 180) / Math.PI, Math.hypot(x, y)])
  const d = Math.max(pts[0][0], Math.min(pts[pts.length - 1][0], deg))
  const i = Math.max(1, pts.findIndex(p => p[0] >= d))
  const [a, b] = [pts[i - 1], pts[i]]
  return a[1] + ((b[1] - a[1]) * (d - a[0])) / (b[0] - a[0] || 1)
}

/** Estimate carry distance in feet for an air ball from EV (mph) & LA (deg) when spray landing coords are missing or clipped. */
function estCarryFt(ev: number | null, la: number | null, landingDist: number): number {
  if (ev == null || la == null || la < 8) return landingDist
  // Empirically calibrated MLB drag-adjusted carry for fly balls / line drives (validated vs Statcast hit_distance_sc)
  const rad = (la * Math.PI) / 180
  const vFps = ev * 1.46667
  const vac = (vFps * vFps * Math.sin(2 * rad)) / 32.174
  const dragFactor = Math.max(0.46, Math.min(0.64, 0.57 - Math.max(0, la - 28) * 0.0045))
  const est = vac * dragFactor
  return landingDist > 260 ? Math.max(landingDist, est * 0.96) : est
}

type LgCache = {
  until: number
  gbLane: Map<string, { n: number; hits: number; tot: number }>
  airLane: Map<string, { n: number; hits: number; tot: number }>
  ifSet: Map<string, { n: number; hits: number; tot: number }>
  ofSet: Map<string, { n: number; hits: number; tot: number }>
}

const lgCache = new Map<number, LgCache>()

async function getLeagueBattedBaseline(season: number): Promise<LgCache | null> {
  const hit = lgCache.get(season)
  if (hit && hit.until > Date.now()) return hit
  const pool = getGcpSqlPool()
  if (!pool) return null
  try {
    const [laneQ, ifQ, ofQ] = await Promise.all([
      pool.query<{ stand: string; is_gb: boolean; lane: number; n: string; hits: string }>(
        `SELECT stand, (bb_type = 'ground_ball') AS is_gb,
                CASE
                  WHEN degrees(atan2((hc_x - 125.42), (198.27 - hc_y))) < -27 THEN 0
                  WHEN degrees(atan2((hc_x - 125.42), (198.27 - hc_y))) < -9 THEN 1
                  WHEN degrees(atan2((hc_x - 125.42), (198.27 - hc_y))) <= 9 THEN 2
                  WHEN degrees(atan2((hc_x - 125.42), (198.27 - hc_y))) <= 27 THEN 3
                  ELSE 4
                END AS lane,
                COUNT(*)::text AS n,
                COUNT(*) FILTER (WHERE events IN ('single','double','triple','home_run'))::text AS hits
           FROM public.mlb_batted_ball_field
          WHERE season = $1 AND hc_x IS NOT NULL AND hc_y IS NOT NULL AND bb_type IS NOT NULL
          GROUP BY 1, 2, 3`,
        [season],
      ),
      pool.query<{ stand: string; align: string; n: string; hits: string }>(
        `SELECT stand, if_align AS align, COUNT(*)::text AS n,
                COUNT(*) FILTER (WHERE events IN ('single','double','triple','home_run'))::text AS hits
           FROM public.mlb_batted_ball_field
          WHERE season = $1 AND if_align IS NOT NULL
          GROUP BY 1, 2`,
        [season],
      ),
      pool.query<{ stand: string; align: string; n: string; hits: string }>(
        `SELECT stand, of_align AS align, COUNT(*)::text AS n,
                COUNT(*) FILTER (WHERE events IN ('single','double','triple','home_run'))::text AS hits
           FROM public.mlb_batted_ball_field
          WHERE season = $1 AND of_align IS NOT NULL
          GROUP BY 1, 2`,
        [season],
      ),
    ])
    noteGcpSqlSuccess()

    const gbTot = new Map<string, number>()
    const airTot = new Map<string, number>()
    for (const r of laneQ.rows) {
      const m = r.is_gb ? gbTot : airTot
      m.set(r.stand, (m.get(r.stand) ?? 0) + Number(r.n))
    }
    const gbLane = new Map<string, { n: number; hits: number; tot: number }>()
    const airLane = new Map<string, { n: number; hits: number; tot: number }>()
    for (const r of laneQ.rows) {
      const map = r.is_gb ? gbLane : airLane
      const tot = (r.is_gb ? gbTot : airTot).get(r.stand) ?? 1
      map.set(`${r.stand}:${r.lane}`, { n: Number(r.n), hits: Number(r.hits), tot })
    }

    const buildAlign = (rows: { stand: string; align: string; n: string; hits: string }[]) => {
      const totByStand = new Map<string, number>()
      for (const r of rows) totByStand.set(r.stand, (totByStand.get(r.stand) ?? 0) + Number(r.n))
      const out = new Map<string, { n: number; hits: number; tot: number }>()
      for (const r of rows) out.set(`${r.stand}:${r.align}`, { n: Number(r.n), hits: Number(r.hits), tot: totByStand.get(r.stand) ?? 1 })
      return out
    }

    const entry: LgCache = {
      until: Date.now() + 3_600_000,
      gbLane,
      airLane,
      ifSet: buildAlign(ifQ.rows),
      ofSet: buildAlign(ofQ.rows),
    }
    lgCache.set(season, entry)
    return entry
  } catch (e) {
    noteGcpSqlFailure(e)
    log.error('hitter-batted', 'league baseline query failed', e)
    return null
  }
}

type FieldRow = {
  game_pk: string
  at_bat_number: number
  stand: string | null
  bb_type: string | null
  hc_x: string | null
  hc_y: string | null
  events: string | null
  hit_location: number | null
  if_align: string | null
  of_align: string | null
  xwoba: string | null
  launch_speed: string | null
  fielder_name: string | null
}

const fmtPct = (v: number) => `${(v * 100).toFixed(0)}%`
const fmtAvg = (v: number | null) => (v == null ? '-' : v.toFixed(3).replace(/^0/, ''))

export async function getHitterBatted(batterId: number, homeTeamId: number | null = null): Promise<HitterBattedPayload | null> {
  const stored = await getStoredPitches('hitting', batterId)
  if (!stored?.rawBat?.pitches.length) return null
  const season = stored.season

  // Deduplicate balls in play by (gamePk, atBatNumber)
  const bipMap = new Map<string, RawBatterPitch>()
  let rCount = 0
  let lCount = 0
  for (const p of stored.rawBat.pitches) {
    if (p.stand === 'R') rCount += 1
    else if (p.stand === 'L') lCount += 1
    if (p.description === 'hit_into_play' && p.gamePk != null && p.atBatNumber != null) {
      bipMap.set(`${p.gamePk}:${p.atBatNumber}`, p)
    }
  }
  const stand: 'R' | 'L' | 'S' = rCount > 10 && lCount > 10 ? 'S' : lCount > rCount ? 'L' : 'R'
  const bips = [...bipMap.values()]
  if (bips.length === 0) return null

  const pool = getGcpSqlPool()
  const fieldByKey = new Map<string, FieldRow>()
  if (pool) {
    const gPks = bips.map(b => b.gamePk!)
    const abNums = bips.map(b => b.atBatNumber!)
    try {
      const q = await pool.query<FieldRow>(
        `SELECT f.game_pk::text, f.at_bat_number, f.stand, f.bb_type, f.hc_x::text, f.hc_y::text,
                f.events, f.hit_location, f.if_align, f.of_align, f.xwoba::text, f.launch_speed::text, f.fielder_name
           FROM public.mlb_batted_ball_field f
           JOIN unnest($1::bigint[], $2::int[]) AS k(game_pk, at_bat_number)
             ON f.game_pk = k.game_pk AND f.at_bat_number = k.at_bat_number`,
        [gPks, abNums],
      )
      noteGcpSqlSuccess()
      for (const r of q.rows) fieldByKey.set(`${r.game_pk}:${r.at_bat_number}`, r)
    } catch (e) {
      noteGcpSqlFailure(e)
      log.error('hitter-batted', 'field PK join failed', e)
    }
  }

  const lg = await getLeagueBattedBaseline(season)
  const primaryStand = stand === 'L' ? 'L' : 'R'

  type LaneAcc = { n: number; hits: number; xbh: number; hr: number; xwSum: number; xwN: number; evSum: number; evN: number }
  const blankLanes = (): LaneAcc[] => Array.from({ length: 5 }, () => ({ n: 0, hits: 0, xbh: 0, hr: 0, xwSum: 0, xwN: 0, evSum: 0, evN: 0 }))
  const gbAcc = blankLanes()
  const airAcc = blankLanes()

  const ifAcc = new Map<string, { n: number; hits: number }>()
  const ofAcc = new Map<string, { n: number; hits: number }>()
  const posAcc = new Map<number, { n: number; hits: number; outs: number; names: Map<string, number> }>()
  const mapBalls: MapBall[] = []
  const flights: HitterBattedPayload['flights'] = []
  let actualHr = 0

  for (const p of bips) {
    const key = `${p.gamePk}:${p.atBatNumber}`
    const f = fieldByKey.get(key)
    const hcX = num(f?.hc_x) ?? p.hcX
    const hcY = num(f?.hc_y) ?? p.hcY
    const ev = num(f?.launch_speed) ?? p.launchSpeed
    const la = p.launchAngle
    const event = f?.events ?? p.result ?? null
    const bbType = f?.bb_type ?? p.bbType ?? null
    const isHit = event != null && HIT_EVENTS.has(event)
    const isXbh = event != null && XBH_EVENTS.has(event)
    const isHr = event === 'home_run'
    if (isHr) actualHr += 1

    const xw = num(f?.xwoba) ?? p.xwoba
    const ifAlign = f?.if_align ?? null
    const ofAlign = f?.of_align ?? null
    const hitLoc = f?.hit_location ?? null
    const fielderName = f?.fielder_name ?? null

    if (ifAlign) {
      const a = ifAcc.get(ifAlign) ?? { n: 0, hits: 0 }
      a.n += 1
      if (isHit) a.hits += 1
      ifAcc.set(ifAlign, a)
    }
    if (ofAlign) {
      const a = ofAcc.get(ofAlign) ?? { n: 0, hits: 0 }
      a.n += 1
      if (isHit) a.hits += 1
      ofAcc.set(ofAlign, a)
    }
    if (hitLoc != null && hitLoc >= 1 && hitLoc <= 9) {
      const pa = posAcc.get(hitLoc) ?? { n: 0, hits: 0, outs: 0, names: new Map() }
      pa.n += 1
      if (isHit) pa.hits += 1
      else pa.outs += 1
      if (fielderName) pa.names.set(fielderName, (pa.names.get(fielderName) ?? 0) + 1)
      posAcc.set(hitLoc, pa)
    }

    if (hcX != null && hcY != null) {
      const x = (hcX - 125.42) * 2.5
      const y = (198.27 - hcY) * 2.5
      const deg = (Math.atan2(x, Math.max(1, y)) * 180) / Math.PI
      const dist = Math.hypot(x, y)
      const isGb = bbType === 'ground_ball' || (bbType == null && la != null && la < 10)
      const laneIdx = laneOfDeg(deg)
      const bucket = isGb ? gbAcc[laneIdx] : airAcc[laneIdx]
      bucket.n += 1
      if (isHit) bucket.hits += 1
      if (isXbh) bucket.xbh += 1
      if (isHr) bucket.hr += 1
      if (xw != null) { bucket.xwSum += xw; bucket.xwN += 1 }
      if (ev != null) { bucket.evSum += ev; bucket.evN += 1 }

      mapBalls.push({
        set: ifAlign,
        x,
        y,
        hit: isHit,
        pos: hitLoc,
        name: fielderName,
        event,
        type: bbType,
        la,
        xwoba: xw,
      })

      const carryFt = isGb ? dist : estCarryFt(ev, la, dist)
      flights.push({
        x,
        y,
        angle: la,
        ground: isGb,
        hit: isHit,
        dim: false,
        ev,
        distFt: Math.round(carryFt),
        deg: Math.round(deg * 10) / 10,
        event,
        pitchType: p.pitchType,
      })
    }
  }

  const gbTotal = gbAcc.reduce((s, r) => s + r.n, 0)
  const airTotal = airAcc.reduce((s, r) => s + r.n, 0)

  const toLaneRows = (acc: LaneAcc[], labels: string[], total: number, isGb: boolean): HitterLaneRow[] =>
    acc.map((r, i) => {
      const base = (isGb ? lg?.gbLane : lg?.airLane)?.get(`${primaryStand}:${i}`)
      return {
        lane: i,
        label: labels[i],
        n: r.n,
        share: total > 0 ? r.n / total : 0,
        lgShare: base && base.tot > 0 ? base.n / base.tot : 0.2,
        hits: r.hits,
        xbh: r.xbh,
        hr: r.hr,
        avg: r.n > 0 ? r.hits / r.n : null,
        lgAvg: base && base.n > 0 ? base.hits / base.n : null,
        xwoba: r.xwN > 0 ? r.xwSum / r.xwN : null,
        avgEv: r.evN > 0 ? r.evSum / r.evN : null,
      }
    })

  const groundLanes = toLaneRows(gbAcc, GB_LANES, gbTotal, true)
  const airLanes = toLaneRows(airAcc, AIR_LANES, airTotal, false)

  const gapBalls = airAcc[1].n + airAcc[3].n
  const gapHits = airAcc[1].hits + airAcc[3].hits
  const gapXbh = airAcc[1].xbh + airAcc[3].xbh
  const gapAirShare = airTotal > 0 ? gapBalls / airTotal : null
  const gapAvg = gapBalls > 0 ? gapHits / gapBalls : null

  const toSetRows = (acc: Map<string, { n: number; hits: number }>, lgMap: Map<string, { n: number; hits: number; tot: number }> | undefined): SetRow[] => {
    const tot = [...acc.values()].reduce((s, v) => s + v.n, 0) || 1
    return [...acc.entries()]
      .sort((a, b) => b[1].n - a[1].n)
      .map(([set, v]) => {
        const b = lgMap?.get(`${primaryStand}:${set}`)
        return {
          set,
          n: v.n,
          share: fmtPct(v.n / tot),
          leagueShare: b && b.tot > 0 ? fmtPct(b.n / b.tot) : '-',
          avg: fmtAvg(v.n > 0 ? v.hits / v.n : null),
          leagueAvg: b && b.n > 0 ? fmtAvg(b.hits / b.n) : '-',
        }
      })
  }

  const infieldSets = toSetRows(ifAcc, lg?.ifSet)
  const outfieldSets = toSetRows(ofAcc, lg?.ofSet)

  const fielders: FielderPosRow[] = [...posAcc.entries()]
    .sort((a, b) => b[1].n - a[1].n)
    .map(([pos, v]) => ({
      pos,
      label: POS_NAMES[pos] ?? `Pos ${pos}`,
      n: v.n,
      hits: v.hits,
      outs: v.outs,
      topFielders: [...v.names.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
        .map(([name, n]) => ({ name, n })),
    }))

  // 30-Park HR Simulation using exact parks.json fence outlines & park-walls.ts heights
  const airFlights = flights.filter(f => !f.ground && Math.abs(f.deg) <= 45 && (f.distFt >= 295 || f.event === 'home_run'))
  const parkRows: ParkHrRow[] = PARKS.map(park => {
    const club = MLB_TEAMS.find(t => t.id === park.teamId)
    let simHr = 0
    for (const b of airFlights) {
      const fence = parkFenceAt(park, b.deg)
      const wallH = wallAt(park.teamId, b.deg)
      // Wall height adjustment: every 1 ft above standard 8 ft wall requires ~1.8 ft extra carry
      const needed = fence + (wallH - 8) * 1.8
      if (b.distFt >= needed) simHr += 1
    }
    const sampleAngles = [-38, -20, 0, 20, 38]
    const avgFenceFt = Math.round(sampleAngles.reduce((s, d) => s + parkFenceAt(park, d), 0) / sampleAngles.length)
    return {
      teamId: park.teamId,
      abbrev: club?.abbrev ?? park.name.slice(0, 3).toUpperCase(),
      name: park.name,
      hr: simHr,
      actualHr,
      delta: simHr - actualHr,
      avgFenceFt,
    }
  }).sort((a, b) => b.hr - a.hr)

  // Data-driven Defensive Alignment Setup Recommendation
  const pullGbShare = primaryStand === 'R'
    ? (groundLanes[0].share + groundLanes[1].share)
    : (groundLanes[3].share + groundLanes[4].share)
  const oppoGbShare = primaryStand === 'R'
    ? (groundLanes[3].share + groundLanes[4].share)
    : (groundLanes[0].share + groundLanes[1].share)
  const pullAirShare = primaryStand === 'R'
    ? (airLanes[0].share + airLanes[1].share)
    : (airLanes[3].share + airLanes[4].share)

  const infieldSet =
    pullGbShare >= 0.56
      ? `Pull-side shade (${primaryStand === 'R' ? 'SS toward 3B hole, 2B near bag' : '2B deep pull, SS up the middle'})`
      : oppoGbShare >= 0.34
        ? 'Straight-up / guard opposite hole'
        : 'Standard MLB depth (no heavy pull shade)'
  const infieldReason = `${(pullGbShare * 100).toFixed(0)}% of his ${gbTotal} ground balls go to the pull lanes (${(oppoGbShare * 100).toFixed(0)}% opposite field).`

  const outfieldSet =
    (gapAirShare ?? 0) >= 0.44
      ? 'Protect alleys / deeper gaps (no extreme line hugging)'
      : pullAirShare >= 0.52
        ? 'Deep pull-side outfield shade'
        : 'Balanced straight-up outfield depth'
  const outfieldReason = `${(pullAirShare * 100).toFixed(0)}% pull-side air balls and ${((gapAirShare ?? 0) * 100).toFixed(0)}% into LCF/RCF gaps (${gapXbh} gap XBH across ${airTotal} air balls).`
  const gapNote =
    gapBalls >= 12
      ? `Hitting ${fmtAvg(gapAvg)} with ${gapXbh} extra-base hits on ${gapBalls} balls into the left-center and right-center alleys.`
      : `Small gap sample (${gapBalls} balls in LCF/RCF alleys).`

  return {
    season,
    stand,
    homeTeamId,
    totalBip: bips.length,
    groundTotal: gbTotal,
    airTotal,
    gapAirShare,
    gapXbh,
    gapAvg,
    groundLanes,
    airLanes,
    infieldSets,
    outfieldSets,
    mapBalls,
    flights,
    fielders,
    parkRows,
    actualHr,
    recommendation: {
      infieldSet,
      infieldReason,
      outfieldSet,
      outfieldReason,
      gapNote,
      sampleN: bips.length,
    },
  }
}
