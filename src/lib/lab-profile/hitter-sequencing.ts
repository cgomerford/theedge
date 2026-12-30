import 'server-only'
// src/lib/lab-profile/hitter-sequencing.ts
//
// Full Cloud SQL loader for Batting Lab Sequencing Studio & Hitter Scouting Dossier PDFs.
// Mirrors pitcher-sequencing.ts:
//   - Pitch-by-pitch log from savant_cache_gcp (getStoredPitches)
//   - Exact game state from public.bullpen_pas PK-joined on (season, game_pk, ab):
//     outs_before, bases bitmask (0-7), score margin (flipped to hitter perspective), lineup spot, opposing team
//   - Bat-tracking swing mechanics from public.pitch_swing (bat_speed, swing_length, attack_angle, attack_direction, contact_y_in, miss_in)
//   - League 17-zone & count baselines from public.league_zone17
//   - Season profile, wRC+, WAR, wRAA, expected numbers, and pitch-type splits

import { getGcpSqlPool, noteGcpSqlFailure, noteGcpSqlSuccess } from '@/lib/gcp-sql'
import { log } from '@/lib/log'
import { getSeasonProfile, getStoredPitches } from './data'
import { getHitterContactAndSpray, getHitterPitchSplits, type BatterPitchSplit } from './hitter-data'
import { getHitterWrcPlus } from './wrc-plus'
import { zoneOf, type Zone17 } from '@/lib/pitching-lab/zones17'
import { PITCH_NAMES } from '@/lib/pitch-shape/model'
import { MLB_TEAMS } from '@/lib/teams'

export type HitterSeqPitch = {
  gamePk: number
  gameDate: string
  opp: string
  atBatNumber: number
  pitchNumber: number
  inning: number
  outs: number | null
  bases: number // 0..7 bitmask (1=1B, 2=2B, 4=3B)
  margin: number | null // hitter's team score minus opponent
  spot: number | null // lineup spot 1-9
  balls: number
  strikes: number
  pThrows: 'R' | 'L'
  stand: 'R' | 'L'
  pitchType: string
  pitchName: string
  velo: number | null
  plateX: number | null
  plateZ: number | null
  szTop: number | null
  szBot: number | null
  zone17: Zone17 | null
  inZone: boolean
  description: string
  isSwing: boolean
  isWhiff: boolean
  isCalledStrike: boolean
  isBip: boolean
  result: string | null
  ev: number | null
  la: number | null
  woba: number | null
  xwoba: number | null
  wobaDen: number
  batSpeed: number | null
  swingLength: number | null
  attackAngle: number | null
  attackDir: number | null
  contactY: number | null
  missIn: number | null
}

export type HitterGameRow = {
  gamePk: number
  gameDate: string
  opp: string
  pa: number
  ab: number
  hits: number
  doubles: number
  triples: number
  hr: number
  bb: number
  k: number
  pitches: number
  swings: number
  whiffs: number
  chases: number
  outOfZone: number
  avgEv: number | null
  barrels: number
  xwoba: number | null
  woba: number | null
  batSpeed: number | null
}

export type SituationalRow = {
  key: string
  label: string
  pitches: number
  /** plate appearances that got to this situation, whatever happened next */
  reached: number
  /** plate appearances that ended here: what wOBA and xwOBA are divided by */
  pa: number
  swingPct: number | null
  chasePct: number | null
  whiffPct: number | null
  woba: number | null
  xwoba: number | null
  ba: number | null
  slg: number | null
  batSpeed: number | null
  attackAngle: number | null
}

export type LeagueCountBaseline = {
  swingPct: number | null
  whiffPct: number | null
  xwoba: number | null
  woba: number | null
}

export type HitterSequencingData = {
  batterId: number
  season: number
  name: string
  teamAbbrev: string | null
  position: string | null
  bats: 'R' | 'L' | 'S'
  profile: {
    pa: number
    avg: number | null
    xba: number | null
    obp: number | null
    slg: number | null
    xslg: number | null
    ops: number | null
    woba: number | null
    xwoba: number | null
    sxwoba: number | null
    wrcPlus: number | null
    war: number | null
    wRaa: number | null
    kPct: number | null
    bbPct: number | null
    ev: number | null
    barrelPct: number | null
    batSpeed: number | null
    sprintSpeed: number | null
    percentiles: { key: string; label: string; value: string; pct: number }[]
  }
  pitchSplits: BatterPitchSplit[]
  pitches: HitterSeqPitch[]
  games: HitterGameRow[]
  byCount: SituationalRow[]
  byBaseState: SituationalRow[]
  byOuts: SituationalRow[]
  byLeverage: SituationalRow[]
  leagueByCount: Record<string, LeagueCountBaseline>
}

const SWING_DESCS = new Set([
  'swinging_strike', 'swinging_strike_blocked', 'foul', 'foul_tip',
  'hit_into_play', 'foul_bunt', 'missed_bunt', 'bunt_foul_tip',
])
const WHIFF_DESCS = new Set(['swinging_strike', 'swinging_strike_blocked', 'foul_tip', 'missed_bunt'])
const HIT_EVENTS = new Set(['single', 'double', 'triple', 'home_run'])
const NON_AB_EVENTS = new Set([
  'walk', 'intent_walk', 'hit_by_pitch', 'sac_fly', 'sac_bunt',
  'sac_fly_double_play', 'sac_bunt_double_play', 'catcher_interf',
])
const NON_EVENT_DESCS = new Set([
  'ball', 'blocked_ball', 'called_strike', 'swinging_strike', 'swinging_strike_blocked',
  'foul', 'foul_tip', 'foul_bunt', 'missed_bunt', 'bunt_foul_tip', 'pitchout', 'hit_into_play',
  'truncated_pa',
])
/** Baserunning outs and notes that bullpen_pas lists against a hitter although his plate appearance did not end. */
const NOT_A_PA = /^(caught_stealing|pickoff|stolen_base|wild_pitch|passed_ball|balk|other_advance|other_out|runner|game_advisory)/
const BASES_VAL: Record<string, number> = { single: 1, double: 2, triple: 3, home_run: 4 }
const NON_PITCH = new Set(['PO', 'IN', 'AB', 'UN'])
const num = (v: unknown): number | null => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v))

/** Return the Statcast plate-appearance-ending event only, never a pitch-level description like "ball" or "foul". */
function realPaEvent(result: string | null | undefined, description: string | null | undefined): string | null {
  if (!result) return null
  if (result === 'hit_by_pitch') return 'hit_by_pitch'
  if (result === description) return null
  if (NON_EVENT_DESCS.has(result)) return null
  return result
}

function isStatcastBarrel(lsa: number | null | undefined, ev: number | null, la: number | null): boolean {
  if (lsa != null) return lsa === 6
  if (ev == null || la == null || ev < 98) return false
  const lo = Math.max(8, 26 - (ev - 98) * 1.6)
  const hi = Math.min(50, 30 + (ev - 98) * 1.35)
  return la >= lo && la <= hi
}

const BASE_LABELS: Record<number, string> = {
  0: 'Bases empty',
  1: 'Runner on 1B',
  2: 'Runner on 2B',
  3: '1B & 2B',
  4: 'Runner on 3B',
  5: '1B & 3B',
  6: '2B & 3B',
  7: 'Bases loaded',
}

function summarizeGroup(key: string, label: string, ps: HitterSeqPitch[]): SituationalRow {
  let swings = 0, whiffs = 0, outZ = 0, chases = 0
  let wSum = 0, xwSum = 0, den = 0
  let ab = 0, hits = 0, tb = 0, pa = 0
  let bsSum = 0, bsN = 0, aaSum = 0, aaN = 0
  const seenPa = new Set<string>()
  const reached = new Set<string>()

  for (const p of ps) {
    if (p.atBatNumber != null) reached.add(`${p.gamePk}:${p.atBatNumber}`)
    if (p.isSwing) swings += 1
    if (p.isWhiff) whiffs += 1
    if (!p.inZone) {
      outZ += 1
      if (p.isSwing) chases += 1
    }
    if (p.wobaDen > 0) {
      den += p.wobaDen
      if (p.woba != null) wSum += p.woba
      if (p.xwoba != null) xwSum += p.xwoba
    }
    if (p.result) {
      const k = `${p.gamePk}:${p.atBatNumber}`
      if (!seenPa.has(k)) {
        seenPa.add(k)
        pa += 1
        if (!NON_AB_EVENTS.has(p.result)) {
          ab += 1
          if (HIT_EVENTS.has(p.result)) {
            hits += 1
            tb += BASES_VAL[p.result] ?? 0
          }
        }
      }
    }
    if (p.batSpeed != null) { bsSum += p.batSpeed; bsN += 1 }
    if (p.attackAngle != null) { aaSum += p.attackAngle; aaN += 1 }
  }

  return {
    key,
    label,
    pitches: ps.length,
    reached: reached.size,
    pa,
    swingPct: ps.length > 0 ? swings / ps.length : null,
    chasePct: outZ > 0 ? chases / outZ : null,
    whiffPct: swings > 0 ? whiffs / swings : null,
    woba: den > 0 ? wSum / den : null,
    xwoba: den > 0 ? xwSum / den : null,
    ba: ab > 0 ? hits / ab : null,
    slg: ab > 0 ? tb / ab : null,
    batSpeed: bsN > 0 ? bsSum / bsN : null,
    attackAngle: aaN > 0 ? aaSum / aaN : null,
  }
}

const lgCountCache = new Map<string, { until: number; data: Record<string, LeagueCountBaseline> }>()

async function loadLeagueCountBaselines(season: number): Promise<Record<string, LeagueCountBaseline>> {
  const key = String(season)
  const hit = lgCountCache.get(key)
  if (hit && hit.until > Date.now()) return hit.data
  const pool = getGcpSqlPool()
  if (!pool) return {}
  try {
    const q = await pool.query<{ balls: number; strikes: number; n: string; sw: string; wh: string; w: string; xw: string; den: string }>(
      `SELECT balls, strikes, SUM(n)::text AS n, SUM(swings)::text AS sw, SUM(whiffs)::text AS wh,
              SUM(woba)::text AS w, SUM(xwoba)::text AS xw, SUM(den)::text AS den
         FROM public.league_zone17
        WHERE season = $1
        GROUP BY balls, strikes`,
      [season],
    )
    noteGcpSqlSuccess()
    const out: Record<string, LeagueCountBaseline> = {}
    for (const r of q.rows) {
      const n = Number(r.n), sw = Number(r.sw), wh = Number(r.wh), den = Number(r.den)
      out[`${r.balls}-${r.strikes}`] = {
        swingPct: n > 0 ? sw / n : null,
        whiffPct: sw > 0 ? wh / sw : null,
        woba: den > 0 ? Number(r.w) / den : null,
        xwoba: den > 0 ? Number(r.xw) / den : null,
      }
    }
    lgCountCache.set(key, { until: Date.now() + 3_600_000, data: out })
    return out
  } catch (e) {
    noteGcpSqlFailure(e)
    return {}
  }
}

export async function getHitterSequencing(batterId: number): Promise<HitterSequencingData | null> {
  const [stored, seasonProf] = await Promise.all([
    getStoredPitches('hitting', batterId),
    getSeasonProfile('hitting', batterId),
  ])
  if (!stored?.rawBat?.pitches.length) return null
  const season = stored.season

  const [wrc, pitchSplits, contactSpray, leagueByCount] = await Promise.all([
    getHitterWrcPlus(batterId, season).catch(() => null),
    getHitterPitchSplits(batterId, season).catch(() => []),
    getHitterContactAndSpray(batterId, season).catch(() => ({ contact: null, spray: null })),
    loadLeagueCountBaselines(season),
  ])

  const pool = getGcpSqlPool()
  const uniquePaKeys = new Map<string, { gamePk: number; ab: number }>()
  const uniqueGamePks = new Set<number>()
  for (const p of stored.rawBat.pitches) {
    if (p.gamePk != null) {
      uniqueGamePks.add(p.gamePk)
      if (p.atBatNumber != null) uniquePaKeys.set(`${p.gamePk}:${p.atBatNumber}`, { gamePk: p.gamePk, ab: p.atBatNumber })
    }
  }

  const paCtx = new Map<string, { outs: number | null; bases: number; margin: number | null; spot: number | null; opp: string | null }>()
  // How each plate appearance ended in the box score, by game then at-bat number. Fills the endings the pitch log cannot
  // hold: intentional walks (no pitches) and automatic balls or strikes (no pitch type).
  const boxEndings = new Map<number, Map<number, string>>()
  const gameTeams = new Map<number, { home: string; away: string }>()
  const swingMap = new Map<string, { bs: number | null; sl: number | null; aa: number | null; ad: number | null; cy: number | null; mi: number | null }>()

  if (pool) {
    const paArr = [...uniquePaKeys.values()]
    const gArr = [...uniqueGamePks]
    await Promise.all([
      // PK join to public.bullpen_pas for exact outs, bases, margin, spot, opponent
      paArr.length > 0
        ? pool
            .query<{ game_pk: string; ab: number; outs_before: number | null; bases: number | null; margin: number | null; spot: number | null; team: string | null }>(
              `SELECT b.game_pk::text, b.ab, b.outs_before, b.bases, b.margin, b.spot, b.team
                 FROM public.bullpen_pas b
                 JOIN unnest($2::bigint[], $3::int[]) AS k(game_pk, ab)
                   ON b.game_pk = k.game_pk AND b.ab = k.ab
                WHERE b.season = $1`,
              [season, paArr.map(x => x.gamePk), paArr.map(x => x.ab)],
            )
            .then(res => {
              noteGcpSqlSuccess()
              for (const r of res.rows) {
                paCtx.set(`${r.game_pk}:${r.ab}`, {
                  outs: r.outs_before,
                  bases: r.bases ?? 0,
                  // bullpen_pas.margin is pitching minus batting; negate for hitter perspective
                  margin: r.margin == null ? null : -r.margin,
                  spot: r.spot,
                  opp: r.team,
                })
              }
            })
            .catch(e => {
              noteGcpSqlFailure(e)
              log.error('hitter-sequencing', 'bullpen_pas join failed', e)
            })
        : Promise.resolve(),
      gArr.length > 0
        ? pool
            .query<{ game_pk: number; ab: number; event: string }>(
              `SELECT game_pk, ab, event FROM public.bullpen_pas
                WHERE season = $1 AND batter = $2 AND game_pk = ANY($3::int[]) AND event IS NOT NULL
                LIMIT 1500`,
              [season, batterId, gArr],
            )
            .then(res => {
              for (const r of res.rows) {
                if (NOT_A_PA.test(r.event)) continue
                const g = boxEndings.get(Number(r.game_pk)) ?? new Map<number, string>()
                g.set(Number(r.ab), r.event)
                boxEndings.set(Number(r.game_pk), g)
              }
            })
            .catch(e => {
              noteGcpSqlFailure(e)
              log.error('hitter-sequencing', 'bullpen_pas endings failed: intentional walks will be missing from the game lines', e)
            })
        : Promise.resolve(),
      // public.games for home/away fallback
      gArr.length > 0
        ? pool
            .query<{ game_pk: string; home_team: string; away_team: string }>(
              `SELECT game_pk::text, home_team, away_team FROM public.games WHERE game_pk = ANY($1::bigint[])`,
              [gArr],
            )
            .then(res => {
              for (const r of res.rows) gameTeams.set(Number(r.game_pk), { home: r.home_team, away: r.away_team })
            })
            .catch(() => {})
        : Promise.resolve(),
      // public.pitch_swing for bat tracking mechanics
      pool
        .query<{
          game_pk: string
          at_bat_number: number
          pitch_number: number
          bat_speed: string | null
          swing_length: string | null
          attack_angle: string | null
          attack_direction: string | null
          contact_y_in: string | null
          miss_in: string | null
        }>(
          `SELECT game_pk::text, at_bat_number, pitch_number, bat_speed::text, swing_length::text,
                  attack_angle::text, attack_direction::text, contact_y_in::text, miss_in::text
             FROM public.pitch_swing
            WHERE batter_id = $1 AND season = $2`,
          [batterId, season],
        )
        .then(res => {
          for (const r of res.rows) {
            swingMap.set(`${r.game_pk}:${r.at_bat_number}:${r.pitch_number}`, {
              bs: num(r.bat_speed),
              sl: num(r.swing_length),
              aa: num(r.attack_angle),
              ad: num(r.attack_direction),
              cy: num(r.contact_y_in),
              mi: num(r.miss_in),
            })
          }
        })
        .catch(() => {}),
    ])
  }

  const pitches: HitterSeqPitch[] = []
  const seen = new Set<string>()
  let rCnt = 0
  let lCnt = 0

  for (const raw of stored.rawBat.pitches) {
    if (raw.gamePk == null || raw.atBatNumber == null || raw.pitchNumber == null) continue
    const code = raw.pitchType ?? 'UN'
    if (NON_PITCH.has(code)) continue
    const pk = `${raw.gamePk}:${raw.atBatNumber}:${raw.pitchNumber}`
    if (seen.has(pk)) continue
    seen.add(pk)

    const st: 'R' | 'L' = raw.stand === 'L' ? 'L' : 'R'
    if (st === 'R') rCnt += 1
    else lCnt += 1

    const ctx = paCtx.get(`${raw.gamePk}:${raw.atBatNumber}`)
    const gt = gameTeams.get(raw.gamePk)
    const opp = ctx?.opp ?? (gt ? (raw.topBot === 'T' ? gt.home : gt.away) : 'OPP')
    const baseBits =
      ctx?.bases ??
      ((raw.onBase?.first ? 1 : 0) | (raw.onBase?.second ? 2 : 0) | (raw.onBase?.third ? 4 : 0))
    const sw = swingMap.get(pk)

    const desc = raw.description ?? ''
    const isSwing = SWING_DESCS.has(desc)
    const isWhiff = WHIFF_DESCS.has(desc)
    const isCalledStrike = desc === 'called_strike'
    const isBip = desc === 'hit_into_play'
    const z17 =
      raw.plateX != null && raw.plateZ != null
        ? zoneOf(raw.plateX, raw.plateZ)
        : null
    const inZone = z17 != null && z17.startsWith('z')

    pitches.push({
      gamePk: raw.gamePk,
      gameDate: raw.date ?? `${season}-01-01`,
      opp,
      atBatNumber: raw.atBatNumber,
      pitchNumber: raw.pitchNumber,
      inning: raw.inning ?? 1,
      outs: ctx?.outs ?? null,
      bases: baseBits,
      margin: ctx?.margin ?? null,
      spot: ctx?.spot ?? null,
      balls: raw.balls ?? 0,
      strikes: raw.strikes ?? 0,
      pThrows: raw.pitcherThrows === 'L' ? 'L' : 'R',
      stand: st,
      pitchType: code,
      pitchName: PITCH_NAMES[code] ?? code,
      velo: raw.releaseSpeed ?? null,
      plateX: raw.plateX ?? null,
      plateZ: raw.plateZ ?? null,
      szTop: raw.szTop ?? null,
      szBot: raw.szBot ?? null,
      zone17: z17,
      inZone,
      description: desc,
      isSwing,
      isWhiff,
      isCalledStrike,
      isBip,
      result: realPaEvent(raw.result, raw.description),
      ev: raw.launchSpeed ?? null,
      la: raw.launchAngle ?? null,
      woba: raw.woba ?? null,
      xwoba: raw.xwoba ?? null,
      wobaDen: raw.wobaDen ?? 0,
      batSpeed: sw?.bs ?? raw.batSpeed ?? null,
      swingLength: sw?.sl ?? raw.swingLength ?? null,
      attackAngle: sw?.aa ?? null,
      attackDir: sw?.ad ?? null,
      contactY: sw?.cy ?? null,
      missIn: sw?.mi ?? null,
    })
  }

  pitches.sort((a, b) => a.gameDate.localeCompare(b.gameDate) || a.gamePk - b.gamePk || a.atBatNumber - b.atBatNumber || a.pitchNumber - b.pitchNumber)

  // Group into Game-by-Game summaries
  const byGameMap = new Map<number, HitterSeqPitch[]>()
  for (const p of pitches) {
    const arr = byGameMap.get(p.gamePk) ?? []
    arr.push(p)
    byGameMap.set(p.gamePk, arr)
  }

  const lsaByKey = new Map<string, number | null>()
  for (const raw of stored.rawBat.pitches) {
    if (raw.gamePk != null && raw.atBatNumber != null && raw.pitchNumber != null && raw.lsa != null) {
      lsaByKey.set(`${raw.gamePk}:${raw.atBatNumber}:${raw.pitchNumber}`, raw.lsa)
    }
  }

  const games: HitterGameRow[] = [...byGameMap.entries()]
    .map(([gamePk, ps]) => {
      let ab = 0, hits = 0, doubles = 0, triples = 0, hr = 0, bb = 0, k = 0
      let swings = 0, whiffs = 0, chases = 0, outZ = 0
      let evSum = 0, evN = 0, barrels = 0, wSum = 0, xwSum = 0, den = 0, bsSum = 0, bsN = 0
      const abOutcome = new Map<number, string | null>()
      for (const p of ps) {
        if (p.isSwing) swings += 1
        if (p.isWhiff) whiffs += 1
        if (!p.inZone) { outZ += 1; if (p.isSwing) chases += 1 }
        if (p.isBip && p.ev != null) {
          evSum += p.ev; evN += 1
          const lsa = lsaByKey.get(`${p.gamePk}:${p.atBatNumber}:${p.pitchNumber}`) ?? null
          if (isStatcastBarrel(lsa, p.ev, p.la)) barrels += 1
        }
        if (p.wobaDen > 0) {
          den += p.wobaDen
          if (p.woba != null) wSum += p.woba
          if (p.xwoba != null) xwSum += p.xwoba
        }
        if (p.batSpeed != null) { bsSum += p.batSpeed; bsN += 1 }
        if (!abOutcome.has(p.atBatNumber) || p.result) {
          abOutcome.set(p.atBatNumber, p.result ?? abOutcome.get(p.atBatNumber) ?? null)
        }
      }
      for (const [abNumber, event] of boxEndings.get(gamePk) ?? []) {
        if (!abOutcome.get(abNumber)) abOutcome.set(abNumber, event)
      }
      let pa = 0
      for (const ev of abOutcome.values()) {
        if (!ev) continue
        pa += 1
        if (ev === 'walk' || ev === 'intent_walk') bb += 1
        else if (ev === 'strikeout' || ev === 'strikeout_double_play') { k += 1; ab += 1 }
        else if (!NON_AB_EVENTS.has(ev)) {
          ab += 1
          if (ev === 'single') hits += 1
          else if (ev === 'double') { hits += 1; doubles += 1 }
          else if (ev === 'triple') { hits += 1; triples += 1 }
          else if (ev === 'home_run') { hits += 1; hr += 1 }
        }
      }
      return {
        gamePk,
        gameDate: ps[0].gameDate,
        opp: ps[0].opp,
        pa,
        ab,
        hits,
        doubles,
        triples,
        hr,
        bb,
        k,
        pitches: ps.length,
        swings,
        whiffs,
        chases,
        outOfZone: outZ,
        avgEv: evN > 0 ? evSum / evN : null,
        barrels,
        xwoba: den > 0 ? xwSum / den : null,
        woba: den > 0 ? wSum / den : null,
        batSpeed: bsN > 0 ? bsSum / bsN : null,
      }
    })
    .sort((a, b) => b.gameDate.localeCompare(a.gameDate) || b.gamePk - a.gamePk)

  // 12-Count Matrix
  const counts = ['0-0', '1-0', '0-1', '2-0', '1-1', '0-2', '3-0', '2-1', '1-2', '3-1', '2-2', '3-2']
  const byCount = counts.map(c => {
    const [b, s] = c.split('-').map(Number)
    return summarizeGroup(c, c, pitches.filter(p => p.balls === b && p.strikes === s))
  })

  // 8 Base-Runner States + RISP rollup
  const byBaseState = [
    summarizeGroup('empty', BASE_LABELS[0], pitches.filter(p => p.bases === 0)),
    summarizeGroup('on1', BASE_LABELS[1], pitches.filter(p => p.bases === 1)),
    summarizeGroup('risp', 'RISP (2B or 3B)', pitches.filter(p => (p.bases & 6) !== 0)),
    ...[2, 3, 4, 5, 6, 7].map(b => summarizeGroup(`b${b}`, BASE_LABELS[b], pitches.filter(p => p.bases === b))),
  ]

  // Outs (0, 1, 2)
  const byOuts = [0, 1, 2].map(o => summarizeGroup(`out${o}`, `${o} ${o === 1 ? 'out' : 'outs'}`, pitches.filter(p => p.outs === o)))

  // Score Leverage
  const byLeverage = [
    summarizeGroup('tied', 'Tied game', pitches.filter(p => p.margin === 0)),
    summarizeGroup('close', 'Within 1-2 runs', pitches.filter(p => p.margin != null && Math.abs(p.margin) >= 1 && Math.abs(p.margin) <= 2)),
    summarizeGroup('late_close', 'Late & close (Inn 7+, <=2)', pitches.filter(p => p.inning >= 7 && p.margin != null && Math.abs(p.margin) <= 2)),
    summarizeGroup('ahead3', 'Ahead by 3+', pitches.filter(p => p.margin != null && p.margin >= 3)),
    summarizeGroup('behind3', 'Trailing by 3+', pitches.filter(p => p.margin != null && p.margin <= -3)),
  ]

  const st = seasonProf?.stats ?? {}
  const pctKeys = [
    { key: 'xwoba', label: 'xwOBA', fmt: (v: number) => v.toFixed(3).replace(/^0/, '') },
    { key: 'xba', label: 'xBA', fmt: (v: number) => v.toFixed(3).replace(/^0/, '') },
    { key: 'xslg', label: 'xSLG', fmt: (v: number) => v.toFixed(3).replace(/^0/, '') },
    { key: 'ev', label: 'Avg EV', fmt: (v: number) => `${v.toFixed(1)}` },
    { key: 'brl', label: 'Barrel%', fmt: (v: number) => `${(v * 100).toFixed(1)}%` },
    { key: 'hh', label: 'Hard-Hit%', fmt: (v: number) => `${(v * 100).toFixed(1)}%` },
    { key: 'kPct', label: 'K%', fmt: (v: number) => `${(v * 100).toFixed(1)}%` },
    { key: 'bbPct', label: 'BB%', fmt: (v: number) => `${(v * 100).toFixed(1)}%` },
    { key: 'chase', label: 'Chase%', fmt: (v: number) => `${(v * 100).toFixed(1)}%` },
    { key: 'whiff', label: 'Whiff%', fmt: (v: number) => `${(v * 100).toFixed(1)}%` },
    { key: 'batSpeed', label: 'Bat Speed', fmt: (v: number) => `${v.toFixed(1)}` },
    { key: 'sprint', label: 'Sprint', fmt: (v: number) => `${v.toFixed(1)}` },
  ]
  const percentiles = pctKeys
    .map(pk => {
      const sw = seasonProf?.swarms.find(x => x.key === pk.key)
      if (!sw || sw.value == null || sw.pct == null) return null
      return { key: pk.key, label: pk.label, value: pk.fmt(sw.value), pct: Math.round(sw.pct) }
    })
    .filter((x): x is NonNullable<typeof x> => x !== null)

  return {
    batterId,
    season,
    name: seasonProf?.name ?? `Batter ${batterId}`,
    teamAbbrev: MLB_TEAMS.find(t => t.id === seasonProf?.teamId)?.abbrev ?? null,
    position: seasonProf?.position ?? null,
    bats: rCnt > 10 && lCnt > 10 ? 'S' : lCnt > rCnt ? 'L' : 'R',
    profile: {
      pa: st.pa ?? 0,
      avg: st.avg ?? null,
      xba: st.xba ?? null,
      obp: st.obp ?? null,
      slg: st.slg ?? null,
      xslg: st.xslg ?? null,
      ops: st.ops ?? null,
      woba: st.woba ?? null,
      xwoba: st.xwoba ?? null,
      sxwoba: contactSpray.spray?.sxwoba ?? null,
      wrcPlus: wrc?.value ?? null,
      war: wrc?.war ?? null,
      wRaa: wrc?.wRaa ?? null,
      kPct: st.kPct ?? null,
      bbPct: st.bbPct ?? null,
      ev: st.ev ?? null,
      barrelPct: st.brl ?? null,
      batSpeed: st.batSpeed ?? null,
      sprintSpeed: st.sprint ?? null,
      percentiles,
    },
    pitchSplits,
    pitches,
    games,
    byCount,
    byBaseState,
    byOuts,
    byLeverage,
    leagueByCount,
  }
}
