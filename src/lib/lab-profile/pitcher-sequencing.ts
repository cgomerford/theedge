import 'server-only'
// src/lib/lab-profile/pitcher-sequencing.ts
//
// Cloud SQL server loader for the upgraded Pitching Lab Sequencing tab:
//   - Game-by-game list of counts, base situations, and pitch sequences
//   - Count & Zone Ambush detection ("Did hitters look zones and counts on him?")
//   - Real 2-pitch sequence vulnerability + Hawk-Eye bat-tracking proof (pitch_swing)
//
// Cloud SQL only: savant_cache_gcp (PK lookup via getStoredPitches), bullpen_apps,
// games (opponent fallback), pitch_swing (indexed by pitcher_id, season), and league_player_season.

import { getGcpSqlPool, isGcpSqlBackedOff, noteGcpSqlFailure, noteGcpSqlSuccess } from '@/lib/gcp-sql'
import { getSeasonProfile, getStoredPitches, hourly } from './data'
import { METRICS } from './metrics'

const db = () => {
  const p = getGcpSqlPool()
  if (!p) {
    throw new Error(
      isGcpSqlBackedOff()
        ? '[pitcher-sequencing] Cloud SQL proxy unreachable (backoff active)'
        : '[pitcher-sequencing] Cloud SQL is not configured',
    )
  }
  return p
}

const num = (v: unknown): number | null => {
  if (v == null || v === '') return null
  const x = Number(v)
  return Number.isFinite(x) ? x : null
}

export type SeqGameBox = {
  g: number
  date: string
  opp: string
  isStart: boolean
  outs: number | null
  er: number | null
  h: number | null
  bb: number | null
  k: number | null
  bf: number | null
  np: number | null
  note: string
}

export type SeqHandoffApp = {
  g: number
  date: string
  opp: string
  isStart: boolean
  inn: number | null
  outsIn: number | null
  margin: number | null
  ir: number
  irs: number
  outs: number
  r: number
  er: number
  h: number
  bb: number
  k: number
  bf: number
  np: number
  w: boolean
  l: boolean
  sv: boolean
  hld: boolean
  bs: boolean
  prevId: number | null
  prevName: string | null
  prevHand: 'L' | 'R' | null
  nextId: number | null
  nextName: string | null
  nextHand: 'L' | 'R' | null
  nextInn: number | null
  nextOutsIn: number | null
  nextIr: number
  nextIrs: number
  nextOuts: number
  nextEr: number
  nextR: number
  nextH: number
  nextBb: number
  nextK: number
  nextBf: number
  nextHld: boolean
  nextSv: boolean
  nextBs: boolean
}

export type SeqPitchRow = {
  g: number
  d: string
  a: number
  n: number
  inn: number
  tb: 'T' | 'B' | null
  tto: number | null
  bid: number
  bName: string
  s: 'L' | 'R'
  b: number
  k: number
  /** Outs before this PA (0, 1, or 2) from bullpen_pas. */
  o: number | null
  /** Score margin from pitcher's team perspective (+ ahead, 0 tied, - behind). */
  m: number | null
  /** Batting order spot (1-9). */
  spot: number | null
  /** Base state bitmask: 1 = 1B, 2 = 2B, 4 = 3B (0 = empty, 7 = loaded). */
  ob: number
  t: string
  v: number | null
  /** Statcast 13-zone code (1-9 strike zone, 11-14 shadow/chase). */
  z: number | null
  x: number
  pz: number
  desc: string
  res: string
  ev: number | null
  la: number | null
  brl: boolean
  woba: number | null
  xwoba: number | null
  den: number
  /** Hawk-Eye bat speed (mph) when tracked on swings. */
  bs: number | null
  /** Hawk-Eye contact depth out front (in) when tracked on swings. */
  cy: number | null
}

export type SeqArsenalShape = {
  code: string
  name: string
  n: number
  avgVelo: number | null
  maxVelo: number | null
  spin: number | null
  ivb: number | null
  hb: number | null // arm-side positive, inches
  sdIvb: number | null
  sdHb: number | null
  ext: number | null
  relX: number | null
  relZ: number | null
  armAngle: number | null
  /** Up to 70 sampled [hb_in, ivb_in] movement coordinates (arm-side positive). */
  pts: [number, number][]
}

export type SeqPercentile = {
  key: string
  label: string
  value: number | null
  pct: number | null
  median: number
}

export type SeqSeasonProfile = {
  era: number | null
  xera: number | null
  fip: number | null
  xwoba: number | null
  whiff: number | null
  chase: number | null
  kPct: number | null
  bbPct: number | null
  hh: number | null
  velo: number | null
  ip: number | null
  percentiles: SeqPercentile[]
}

export type SeqLeagueSlice = {
  n: number
  zonePct: number | null
  swPct: number | null
  zSwPct: number | null
  oSwPct: number | null
  whiffPct: number | null
  cswPct: number | null
  ba: number | null
  slg: number | null
  woba: number | null
  xwoba: number | null
  avgEv: number | null
  hardPct: number | null
}

export type SeqLeagueZoneCell = {
  n: number
  swPct: number | null
  whiffPct: number | null
  xwoba: number | null
}

export type SeqLeagueBaselines = {
  season: number
  throws: 'L' | 'R'
  overall: SeqLeagueSlice
  byCount: Record<string, SeqLeagueSlice>
  byPitch: Record<string, SeqLeagueSlice>
  byCountPitch: Record<string, SeqLeagueSlice>
  byZone: Record<string, SeqLeagueZoneCell>
  byPitchZone: Record<string, SeqLeagueZoneCell>
}

export type PitcherSequenceData = {
  season: number
  through: string
  throws: 'L' | 'R'
  pitchNames: Record<string, string>
  arsenal: { t: string; name: string }[]
  arsenalShape: SeqArsenalShape[]
  profile: SeqSeasonProfile | null
  league: SeqLeagueBaselines | null
  games: SeqGameBox[]
  handoffs?: SeqHandoffApp[]
  pitches: SeqPitchRow[]
  hasSwings: boolean
}

const INNER_Z17 = new Set(['z1', 'z2', 'z3', 'z4', 'z5', 'z6', 'z7', 'z8', 'z9'])

type LzAcc = {
  n: number
  zn: number
  on: number
  sw: number
  zsw: number
  osw: number
  wh: number
  csw: number
  ab: number
  hits: number
  bases: number
  woba: number
  xwoba: number
  den: number
  bbe: number
  hard: number
  evSum: number
}

const emptyLz = (): LzAcc => ({
  n: 0, zn: 0, on: 0, sw: 0, zsw: 0, osw: 0, wh: 0, csw: 0,
  ab: 0, hits: 0, bases: 0, woba: 0, xwoba: 0, den: 0, bbe: 0, hard: 0, evSum: 0,
})

function addLz(acc: LzAcc, r: Record<string, unknown>, inside: boolean) {
  const n = Number(r.n) || 0
  const sw = Number(r.sw) || 0
  acc.n += n
  acc.sw += sw
  if (inside) {
    acc.zn += n
    acc.zsw += sw
  } else {
    acc.on += n
    acc.osw += sw
  }
  acc.wh += Number(r.wh) || 0
  acc.csw += Number(r.csw) || 0
  acc.ab += Number(r.ab) || 0
  acc.hits += Number(r.hits) || 0
  acc.bases += Number(r.bases) || 0
  acc.woba += Number(r.woba_sum) || 0
  acc.xwoba += Number(r.xwoba_sum) || 0
  acc.den += Number(r.den) || 0
  acc.bbe += Number(r.bbe) || 0
  acc.hard += Number(r.hard) || 0
  acc.evSum += Number(r.ev_sum) || 0
}

const r4 = (v: number | null) => (v == null ? null : Math.round(v * 10000) / 10000)
const r1n = (v: number | null) => (v == null ? null : Math.round(v * 10) / 10)

function toLeagueSlice(a: LzAcc): SeqLeagueSlice {
  return {
    n: a.n,
    zonePct: a.n ? r4(a.zn / a.n) : null,
    swPct: a.n ? r4(a.sw / a.n) : null,
    zSwPct: a.zn ? r4(a.zsw / a.zn) : null,
    oSwPct: a.on ? r4(a.osw / a.on) : null,
    whiffPct: a.sw ? r4(a.wh / a.sw) : null,
    cswPct: a.n ? r4(a.csw / a.n) : null,
    ba: a.ab ? r4(a.hits / a.ab) : null,
    slg: a.ab ? r4(a.bases / a.ab) : null,
    woba: a.den ? r4(a.woba / a.den) : null,
    xwoba: a.den ? r4(a.xwoba / a.den) : null,
    avgEv: a.bbe ? r1n(a.evSum / a.bbe) : null,
    hardPct: a.bbe ? r4(a.hard / a.bbe) : null,
  }
}

function toZoneCell(a: LzAcc): SeqLeagueZoneCell {
  return {
    n: a.n,
    swPct: a.n ? r4(a.sw / a.n) : null,
    whiffPct: a.sw ? r4(a.wh / a.sw) : null,
    xwoba: a.den ? r4(a.xwoba / a.den) : null,
  }
}

const getLeagueZone17Baselines = (season: number, throwsHand: 'L' | 'R') =>
  hourly(`seq-lg-z17:${season}:${throwsHand}`, async (): Promise<SeqLeagueBaselines | null> => {
    const res = await db()
      .query(
        `SELECT pitch_type, balls, strikes, zone,
                SUM(n)::int AS n,
                SUM(swings)::int AS sw,
                SUM(whiffs)::int AS wh,
                SUM(cs)::int AS csw,
                SUM(ab)::int AS ab,
                SUM(hits)::int AS hits,
                SUM(bases)::int AS bases,
                SUM(woba)::float AS woba_sum,
                SUM(xwoba)::float AS xwoba_sum,
                SUM(den)::int AS den,
                SUM(bbe)::int AS bbe,
                SUM(hard)::int AS hard,
                SUM(ev_sum)::float AS ev_sum
           FROM public.league_zone17
          WHERE season = $1 AND p_throws = $2
          GROUP BY pitch_type, balls, strikes, zone`,
        [season, throwsHand],
      )
      .then(r => {
        noteGcpSqlSuccess()
        return r.rows
      })
      .catch(e => {
        noteGcpSqlFailure(e)
        return []
      })
    if (!res.length) return null

    const overall = emptyLz()
    const byCount = new Map<string, LzAcc>()
    const byPitch = new Map<string, LzAcc>()
    const byCountPitch = new Map<string, LzAcc>()
    const byZone = new Map<string, LzAcc>()
    const byPitchZone = new Map<string, LzAcc>()

    const bump = (m: Map<string, LzAcc>, k: string, r: Record<string, unknown>, inside: boolean) => {
      let acc = m.get(k)
      if (!acc) {
        acc = emptyLz()
        m.set(k, acc)
      }
      addLz(acc, r, inside)
    }

    for (const r of res) {
      const pt = String(r.pitch_type ?? '')
      const ck = `${r.balls}-${r.strikes}`
      const zn = String(r.zone ?? '')
      const inside = INNER_Z17.has(zn)
      addLz(overall, r, inside)
      bump(byCount, ck, r, inside)
      if (pt) {
        bump(byPitch, pt, r, inside)
        bump(byCountPitch, `${ck}|${pt}`, r, inside)
        if (zn) bump(byPitchZone, `${pt}|${zn}`, r, inside)
      }
      if (zn) bump(byZone, zn, r, inside)
    }

    const mapSlices = (m: Map<string, LzAcc>) =>
      Object.fromEntries([...m.entries()].map(([k, v]) => [k, toLeagueSlice(v)]))
    const mapZones = (m: Map<string, LzAcc>) =>
      Object.fromEntries([...m.entries()].map(([k, v]) => [k, toZoneCell(v)]))

    return {
      season,
      throws: throwsHand,
      overall: toLeagueSlice(overall),
      byCount: mapSlices(byCount),
      byPitch: mapSlices(byPitch),
      byCountPitch: mapSlices(byCountPitch),
      byZone: mapZones(byZone),
      byPitchZone: mapZones(byPitchZone),
    }
  })

function parseZone(rawZone: string | null, px: number, pz: number): number | null {
  if (rawZone != null && rawZone !== '') {
    const z = Number(rawZone)
    if ((z >= 1 && z <= 9) || (z >= 11 && z <= 14)) return z
  }
  if (!Number.isFinite(px) || !Number.isFinite(pz)) return null
  const halfW = 0.83
  const bot = 1.55
  const top = 3.45
  if (px >= -halfW && px <= halfW && pz >= bot && pz <= top) {
    const col = px < -halfW / 3 ? 0 : px <= halfW / 3 ? 1 : 2
    const row = pz > top - (top - bot) / 3 ? 0 : pz >= bot + (top - bot) / 3 ? 1 : 2
    return row * 3 + col + 1
  }
  const midZ = (bot + top) / 2
  if (pz >= midZ) return px < 0 ? 11 : 12
  return px < 0 ? 13 : 14
}

export async function getPitcherSequencing(
  pitcherId: number,
  isPro = true,
): Promise<PitcherSequenceData | null> {
  const log = await getStoredPitches('pitching', pitcherId).catch(e => {
    console.error('[getPitcherSequencing] stored log failed:', e)
    return null
  })
  if (!log?.raw?.pitches?.length) return null

  const rawPitches = log.raw.pitches
  const season = log.season

  // Free signed-in viewers only receive the minimal arsenal metadata needed for "Call an At-Bat";
  // full game logs, base/count sequences, and Hawk-Eye swings are strictly Pro.
  if (!isPro) {
    const used = new Map<string, number>()
    for (const p of rawPitches) {
      if (!p.pitchType || p.pitchType === 'PO' || p.pitchType === 'UN') continue
      used.set(p.pitchType, (used.get(p.pitchType) ?? 0) + 1)
    }
    const total = [...used.values()].reduce((s, n) => s + n, 0)
    const pitchNames = log.raw.pitchNames ?? {}
    const arsenal = [...used]
      .filter(([, n]) => total > 0 && n / total >= 0.01)
      .sort((a, b) => b[1] - a[1])
      .map(([t]) => ({ t, name: pitchNames[t] ?? t }))
    return {
      season,
      through: log.through,
      throws: log.raw.throws === 'L' ? 'L' : 'R',
      pitchNames,
      arsenal,
      arsenalShape: [],
      profile: null,
      league: null,
      games: [],
      handoffs: [],
      pitches: [],
      hasSwings: false,
    }
  }

  // Collect unique game PKs and any batter IDs missing from batterNames
  const gamePks = new Set<number>()
  const missingBatters = new Set<number>()
  const knownNames = log.raw.batterNames ?? {}
  for (const p of rawPitches) {
    if (p.gamePk != null) gamePks.add(p.gamePk)
    if (p.batterId != null && !knownNames[p.batterId]) missingBatters.add(p.batterId)
  }

  const pkList = [...gamePks]
  const missList = [...missingBatters]
  const throwsHand: 'L' | 'R' = log.raw.throws === 'L' ? 'L' : 'R'

  const [boxRes, gamesRes, swingRes, namesRes, seasonProf, paCtxRes, leagueFull] = await Promise.all([
    db()
      .query(
        `SELECT a.game_pk, to_char(a.game_date, 'YYYY-MM-DD') AS d, a.opp, a.is_start,
                a.inn, a.outs_in, a.margin, a.ir, a.irs, a.outs, a.r, a.er, a.h, a.bb, a.k, a.bf, a.pitches,
                a.w, a.l, a.sv, a.hld, a.bs,
                prev.player_id AS prev_id, prev.hand AS prev_hand,
                nxt.player_id AS next_id, nxt.hand AS next_hand, nxt.inn AS next_inn, nxt.outs_in AS next_outs_in,
                nxt.ir AS next_ir, nxt.irs AS next_irs, nxt.outs AS next_outs, nxt.r AS next_r, nxt.er AS next_er,
                nxt.h AS next_h, nxt.bb AS next_bb, nxt.k AS next_k, nxt.bf AS next_bf,
                nxt.hld AS next_hld, nxt.sv AS next_sv, nxt.bs AS next_bs
           FROM public.bullpen_apps a
           LEFT JOIN public.bullpen_apps prev
             ON prev.game_pk = a.game_pk AND prev.team_id = a.team_id AND prev.seq = a.seq - 1
           LEFT JOIN public.bullpen_apps nxt
             ON nxt.game_pk = a.game_pk AND nxt.team_id = a.team_id AND nxt.seq = a.seq + 1
          WHERE a.player_id = $1 AND a.season = $2
          ORDER BY a.game_date DESC, a.game_pk DESC
          LIMIT 200`,
        [pitcherId, season],
      )
      .then(r => {
        noteGcpSqlSuccess()
        return r.rows
      })
      .catch(e => {
        noteGcpSqlFailure(e)
        return []
      }),
    pkList.length
      ? db()
          .query(
            `SELECT game_pk, home_team, away_team
               FROM public.games
              WHERE game_pk = ANY($1::int[])
              LIMIT 400`,
            [pkList],
          )
          .then(r => r.rows)
          .catch(() => [])
      : Promise.resolve([]),
    db()
      .query(
        `SELECT game_pk, at_bat_number, pitch_number, bat_speed, contact_y_in
           FROM public.pitch_swing
          WHERE pitcher_id = $1 AND season = $2
          LIMIT 5000`,
        [pitcherId, season],
      )
      .then(r => {
        noteGcpSqlSuccess()
        return r.rows
      })
      .catch(e => {
        noteGcpSqlFailure(e)
        return []
      }),
    missList.length
      ? db()
          .query(
            `SELECT DISTINCT player_id, name
               FROM public.league_player_season
              WHERE season = $1 AND player_id = ANY($2::int[])
              LIMIT 1500`,
            [season, missList],
          )
          .then(r => r.rows)
          .catch(() => [])
      : Promise.resolve([]),
    getSeasonProfile('pitching', pitcherId).catch(() => null),
    db()
      .query(
        `SELECT game_pk, ab, outs_before, margin, spot
           FROM public.bullpen_pas
          WHERE season = $1 AND pitcher = $2
          LIMIT 3000`,
        [season, pitcherId],
      )
      .then(r => {
        noteGcpSqlSuccess()
        return r.rows
      })
      .catch(e => {
        noteGcpSqlFailure(e)
        return []
      }),
    getLeagueZone17Baselines(season, throwsHand).catch(() => null),
  ])

  const paCtxMap = new Map<string, { o: number | null; m: number | null; spot: number | null }>()
  for (const r of paCtxRes) {
    paCtxMap.set(`${r.game_pk}:${r.ab}`, {
      o: num(r.outs_before),
      m: num(r.margin),
      spot: num(r.spot),
    })
  }

  const batterMap: Record<number, string> = { ...knownNames }
  for (const r of namesRes) {
    if (r.player_id != null && r.name) batterMap[Number(r.player_id)] = String(r.name)
  }

  // Resolve teammate pitcher names for relief handoffs (prevId / nextId)
  const relayIds = new Set<number>()
  for (const x of boxRes) {
    const pid = num(x.prev_id)
    const nid = num(x.next_id)
    if (pid) relayIds.add(pid)
    if (nid) relayIds.add(nid)
  }
  const relayNameMap = new Map<number, string>()
  if (relayIds.size) {
    const rRows = await db()
      .query(
        `SELECT DISTINCT ON (player_id) player_id, name
           FROM public.league_player_season
          WHERE player_id = ANY($1::int[]) AND season IN ($2, $3)
          ORDER BY player_id, season DESC`,
        [[...relayIds], season, season - 1],
      )
      .then(r => r.rows)
      .catch(() => [])
    for (const r of rRows) {
      if (r.player_id != null && r.name) relayNameMap.set(Number(r.player_id), String(r.name))
    }
  }

  const boxByPk = new Map<number, SeqGameBox>()
  const handoffs: SeqHandoffApp[] = []
  for (const x of boxRes) {
    const g = Number(x.game_pk)
    const prevId = num(x.prev_id)
    const nextId = num(x.next_id)
    boxByPk.set(g, {
      g,
      date: String(x.d ?? ''),
      opp: String(x.opp ?? ''),
      isStart: Boolean(x.is_start),
      outs: num(x.outs),
      er: num(x.er),
      h: num(x.h),
      bb: num(x.bb),
      k: num(x.k),
      bf: num(x.bf),
      np: num(x.pitches),
      note: x.w ? 'W' : x.l ? 'L' : x.sv ? 'SV' : x.hld ? 'HLD' : x.bs ? 'BS' : '',
    })
    handoffs.push({
      g,
      date: String(x.d ?? ''),
      opp: String(x.opp ?? ''),
      isStart: Boolean(x.is_start),
      inn: num(x.inn),
      outsIn: num(x.outs_in),
      margin: num(x.margin),
      ir: num(x.ir) ?? 0,
      irs: num(x.irs) ?? 0,
      outs: num(x.outs) ?? 0,
      r: num(x.r) ?? 0,
      er: num(x.er) ?? 0,
      h: num(x.h) ?? 0,
      bb: num(x.bb) ?? 0,
      k: num(x.k) ?? 0,
      bf: num(x.bf) ?? 0,
      np: num(x.pitches) ?? 0,
      w: Boolean(x.w),
      l: Boolean(x.l),
      sv: Boolean(x.sv),
      hld: Boolean(x.hld),
      bs: Boolean(x.bs),
      prevId,
      prevName: prevId ? relayNameMap.get(prevId) ?? `Pitcher #${prevId}` : null,
      prevHand: x.prev_hand === 'L' ? 'L' : x.prev_hand === 'R' ? 'R' : null,
      nextId,
      nextName: nextId ? relayNameMap.get(nextId) ?? `Pitcher #${nextId}` : null,
      nextHand: x.next_hand === 'L' ? 'L' : x.next_hand === 'R' ? 'R' : null,
      nextInn: num(x.next_inn),
      nextOutsIn: num(x.next_outs_in),
      nextIr: num(x.next_ir) ?? 0,
      nextIrs: num(x.next_irs) ?? 0,
      nextOuts: num(x.next_outs) ?? 0,
      nextEr: num(x.next_er) ?? 0,
      nextR: num(x.next_r) ?? 0,
      nextH: num(x.next_h) ?? 0,
      nextBb: num(x.next_bb) ?? 0,
      nextK: num(x.next_k) ?? 0,
      nextBf: num(x.next_bf) ?? 0,
      nextHld: Boolean(x.next_hld),
      nextSv: Boolean(x.next_sv),
      nextBs: Boolean(x.next_bs),
    })
  }

  const teamsByPk = new Map<number, { home: string; away: string }>()
  for (const r of gamesRes) {
    teamsByPk.set(Number(r.game_pk), {
      home: String(r.home_team ?? ''),
      away: String(r.away_team ?? ''),
    })
  }

  const swingMap = new Map<string, { bs: number | null; cy: number | null }>()
  for (const r of swingRes) {
    swingMap.set(`${r.game_pk}:${r.at_bat_number}:${r.pitch_number}`, {
      bs: num(r.bat_speed),
      cy: num(r.contact_y_in),
    })
  }

  const pitches: SeqPitchRow[] = []
  const used = new Map<string, number>()
  const gameMeta = new Map<number, { date: string; topBot: 'T' | 'B' | null; opp: string }>()

  for (const p of rawPitches) {
    if (p.gamePk == null || p.atBatNumber == null || p.pitchNumber == null) continue
    if (!p.pitchType || p.pitchType === 'PO' || p.pitchType === 'UN') continue
    if (p.balls == null || p.strikes == null) continue
    if (!Number.isFinite(p.plateX) || !Number.isFinite(p.plateZ)) continue

    const ob =
      (p.onBase?.first ? 1 : 0) |
      (p.onBase?.second ? 2 : 0) |
      (p.onBase?.third ? 4 : 0)

    const sw = swingMap.get(`${p.gamePk}:${p.atBatNumber}:${p.pitchNumber}`)
    const paCtx = paCtxMap.get(`${p.gamePk}:${p.atBatNumber}`)
    const bid = p.batterId ?? 0
    const bName = batterMap[bid] ?? (bid ? `Hitter #${bid}` : 'Unknown')

    used.set(p.pitchType, (used.get(p.pitchType) ?? 0) + 1)

    if (!gameMeta.has(p.gamePk)) {
      gameMeta.set(p.gamePk, {
        date: p.date,
        topBot: p.topBot ?? null,
        opp: p.opp ?? '',
      })
    }

    pitches.push({
      g: p.gamePk,
      d: p.date,
      a: p.atBatNumber,
      n: p.pitchNumber,
      inn: p.inning ?? 0,
      tb: p.topBot ?? null,
      tto: p.tto ?? null,
      bid,
      bName,
      s: p.stand === 'L' ? 'L' : 'R',
      b: p.balls,
      k: p.strikes,
      o: paCtx?.o ?? null,
      m: paCtx?.m ?? null,
      spot: paCtx?.spot ?? null,
      ob,
      t: p.pitchType,
      v: p.velo != null ? Math.round(p.velo * 10) / 10 : null,
      z: parseZone(p.zone, p.plateX, p.plateZ),
      x: Math.round(p.plateX * 100) / 100,
      pz: Math.round(p.plateZ * 100) / 100,
      desc: p.description ?? '',
      res: p.result && p.result !== p.description ? p.result : '',
      ev: p.exitVelo != null ? Math.round(p.exitVelo * 10) / 10 : null,
      la: p.launchAngle != null ? Math.round(p.launchAngle * 10) / 10 : null,
      brl: p.lsa === 6,
      woba: p.woba,
      xwoba: p.xwoba,
      den: p.wobaDen ?? 0,
      bs: sw?.bs != null ? Math.round(sw.bs * 10) / 10 : null,
      cy: sw?.cy != null ? Math.round(sw.cy * 10) / 10 : null,
    })
  }

  // Chronological order within each game & at-bat
  pitches.sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : a.g - b.g || a.a - b.a || a.n - b.n))

  // Build unified game list (reverse chronological for outing list)
  const games: SeqGameBox[] = []
  for (const [pk, meta] of gameMeta) {
    const box = boxByPk.get(pk)
    const tm = teamsByPk.get(pk)
    // When pitcher is throwing in top of inning ('T'), away team is batting -> home team is pitching -> opp = away
    const derivedOpp =
      box?.opp
        ? `${meta.topBot === 'T' ? 'vs' : meta.topBot === 'B' ? 'at' : ''} ${box.opp}`.trim()
        : meta.opp
          ? `${meta.topBot === 'T' ? 'vs' : meta.topBot === 'B' ? 'at' : ''} ${meta.opp}`.trim()
          : tm
            ? meta.topBot === 'T'
              ? `vs ${tm.away}`
              : meta.topBot === 'B'
                ? `at ${tm.home}`
                : `${tm.away} @ ${tm.home}`
            : ''

    games.push({
      g: pk,
      date: box?.date || meta.date,
      opp: derivedOpp || `Game ${pk}`,
      isStart: box?.isStart ?? false,
      outs: box?.outs ?? null,
      er: box?.er ?? null,
      h: box?.h ?? null,
      bb: box?.bb ?? null,
      k: box?.k ?? null,
      bf: box?.bf ?? null,
      np: box?.np ?? null,
      note: box?.note ?? '',
    })
  }
  games.sort((a, b) => (b.date < a.date ? -1 : b.date > a.date ? 1 : b.g - a.g))

  const total = [...used.values()].reduce((s, n) => s + n, 0)
  const pitchNames = log.raw.pitchNames ?? {}
  const arsenal = [...used]
    .filter(([, n]) => total > 0 && n / total >= 0.01)
    .sort((a, b) => b[1] - a[1])
    .map(([t]) => ({ t, name: pitchNames[t] ?? t }))

  const armSign = throwsHand === 'R' ? -1 : 1
  const meanOf = (xs: number[]) => (xs.length ? xs.reduce((s, v) => s + v, 0) / xs.length : null)
  const sdOf = (xs: number[]) => {
    if (xs.length < 3) return null
    const m = xs.reduce((s, v) => s + v, 0) / xs.length
    return Math.sqrt(xs.reduce((s, v) => s + (v - m) * (v - m), 0) / xs.length)
  }
  const r1 = (v: number | null) => (v == null ? null : Math.round(v * 10) / 10)

  const rawByType = new Map<string, typeof rawPitches>()
  for (const p of rawPitches) {
    if (!p.pitchType || p.pitchType === 'PO' || p.pitchType === 'UN') continue
    let arr = rawByType.get(p.pitchType)
    if (!arr) {
      arr = []
      rawByType.set(p.pitchType, arr)
    }
    arr.push(p)
  }
  const arsenalShape: SeqArsenalShape[] = arsenal.map(({ t, name }) => {
    const arr = rawByType.get(t) ?? []
    const velos = arr.map(p => p.velo).filter((v): v is number => v != null && Number.isFinite(v))
    const spins = arr.map(p => p.spinRate).filter((v): v is number => v != null && Number.isFinite(v))
    const exts = arr.map(p => p.extension).filter((v): v is number => v != null && Number.isFinite(v))
    const rxs = arr.map(p => p.releasePosX).filter((v): v is number => v != null && Number.isFinite(v))
    const rzs = arr.map(p => p.releasePosZ).filter((v): v is number => v != null && Number.isFinite(v))
    const arms = arr.map(p => p.armAngle).filter((v): v is number => v != null && Number.isFinite(v))
    const mvs = arr
      .map(p => p.pfx)
      .filter((m): m is [number, number] => m != null && Number.isFinite(m[0]) && Number.isFinite(m[1]))
      .map(([px, pz]): [number, number] => [Math.round(armSign * px * 120) / 10, Math.round(pz * 120) / 10])
    const step = mvs.length > 70 ? Math.ceil(mvs.length / 70) : 1
    return {
      code: t,
      name,
      n: arr.length,
      avgVelo: r1(meanOf(velos)),
      maxVelo: velos.length ? r1(Math.max(...velos)) : null,
      spin: spins.length ? Math.round(meanOf(spins)!) : null,
      ivb: r1(meanOf(mvs.map(m => m[1]))),
      hb: r1(meanOf(mvs.map(m => m[0]))),
      sdIvb: r1(sdOf(mvs.map(m => m[1]))),
      sdHb: r1(sdOf(mvs.map(m => m[0]))),
      ext: r1(meanOf(exts)),
      relX: r1(meanOf(rxs)),
      relZ: r1(meanOf(rzs)),
      armAngle: r1(meanOf(arms)),
      pts: mvs.filter((_, i) => i % step === 0),
    }
  })

  const PCT_KEYS = ['xera', 'xwoba', 'whiff', 'chase', 'kPct', 'bbPct', 'hh', 'velo']
  const labelByKey = new Map(METRICS.pitching.map(m => [m.key, m.label]))
  const profile: SeqSeasonProfile | null = seasonProf
    ? {
        era: seasonProf.stats.era ?? null,
        xera: seasonProf.stats.xera ?? null,
        fip: seasonProf.stats.fip ?? null,
        xwoba: seasonProf.stats.xwoba ?? null,
        whiff: seasonProf.stats.whiff ?? null,
        chase: seasonProf.stats.chase ?? null,
        kPct: seasonProf.stats.kPct ?? null,
        bbPct: seasonProf.stats.bbPct ?? null,
        hh: seasonProf.stats.hh ?? null,
        velo: seasonProf.stats.velo ?? null,
        ip: seasonProf.stats.ip ?? null,
        percentiles: PCT_KEYS.map(k => {
          const sw = seasonProf.swarms.find(s => s.key === k)
          return {
            key: k,
            label: labelByKey.get(k) ?? k,
            value: sw?.value ?? null,
            pct: sw?.pct ?? null,
            median: sw?.median ?? 0,
          }
        }).filter(p => p.value != null),
      }
    : null

  // Filter league baselines down to this pitcher's pitch types so the RSC payload stays lightweight
  const arsenalCodes = new Set(arsenal.map(a => a.t))
  const league: SeqLeagueBaselines | null = leagueFull
    ? {
        season: leagueFull.season,
        throws: leagueFull.throws,
        overall: leagueFull.overall,
        byCount: leagueFull.byCount,
        byPitch: Object.fromEntries(
          Object.entries(leagueFull.byPitch).filter(([k]) => arsenalCodes.has(k)),
        ),
        byCountPitch: Object.fromEntries(
          Object.entries(leagueFull.byCountPitch).filter(([k]) => arsenalCodes.has(k.split('|')[1])),
        ),
        byZone: leagueFull.byZone,
        byPitchZone: Object.fromEntries(
          Object.entries(leagueFull.byPitchZone).filter(([k]) => arsenalCodes.has(k.split('|')[0])),
        ),
      }
    : null

  return {
    season,
    through: log.through,
    throws: throwsHand,
    pitchNames,
    arsenal,
    arsenalShape,
    profile,
    league,
    games,
    handoffs,
    pitches,
    hasSwings: swingMap.size > 0,
  }
}
