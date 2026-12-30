import 'server-only'
// src/lib/lab-profile/hitter-setup.ts
//
// Cloud SQL loader for Batting Lab AB Setup & Sequencing tabs.
// Reads the hitter's stored pitch log (savant_cache_gcp) in exact at-bat + pitch order,
// and enriches with bat-tracking swing mechanics (pitch_swing) for Pro viewers.

import { getGcpSqlPool, isGcpSqlBackedOff, noteGcpSqlFailure, noteGcpSqlSuccess } from '@/lib/gcp-sql'
import { getStoredPitches } from './data'

const db = () => {
  const p = getGcpSqlPool()
  if (!p) throw new Error(isGcpSqlBackedOff() ? '[hitter-setup] Cloud SQL proxy unreachable (backoff active)' : '[hitter-setup] Cloud SQL is not configured')
  return p
}

const num = (v: unknown): number | null => {
  if (v == null || v === '') return null
  const x = Number(v)
  return Number.isFinite(x) ? x : null
}

export type HitterSetupPitch = {
  g: number
  a: number
  n: number
  d: string
  pid: number
  pName: string
  pThrows: 'L' | 'R'
  stand: 'L' | 'R'
  b: number
  k: number
  inning: number | null
  topBot: 'T' | 'B' | null
  bases: number
  t: string
  velo: number | null
  x: number
  z: number
  szTop: number
  szBot: number
  desc: string
  res: string
  ev: number | null
  la: number | null
  woba: number | null
  xwoba: number | null
  den: number
  sw?: {
    bs: number | null
    aa: number | null
    ad: number | null
    cx: number | null
    cy: number | null
    miss: number | null
  } | null
}

export type HitterSetupGame = {
  away: string
  home: string
  awayScore: number | null
  homeScore: number | null
}

export type HitterSetupData = {
  season: number
  through: string
  pitches: HitterSetupPitch[]
  pitchNames: Record<string, string>
  games: Record<number, HitterSetupGame>
  hasSwings: boolean
}

export async function getHitterSetup(batterId: number, isPro: boolean): Promise<HitterSetupData | null> {
  const log = await getStoredPitches('hitting', batterId).catch(() => null)
  if (!log?.rawBat?.pitches?.length) return null

  const gamePks = [...new Set(log.rawBat.pitches.map(p => p.gamePk).filter((x): x is number => x != null && x > 0))]
  const games: Record<number, HitterSetupGame> = {}

  const swMap = new Map<string, NonNullable<HitterSetupPitch['sw']>>()
  const [swRes, gmRes] = await Promise.all([
    isPro
      ? db()
          .query(
            `SELECT game_pk, at_bat_number, pitch_number, bat_speed, attack_angle, attack_direction,
                    contact_x_in, contact_y_in, miss_in
               FROM public.pitch_swing
              WHERE batter_id = $1 AND season = $2
              LIMIT 5000`,
            [batterId, log.season],
          )
          .then(r => {
            noteGcpSqlSuccess()
            return r.rows
          })
          .catch(e => {
            noteGcpSqlFailure(e)
            return []
          })
      : Promise.resolve([]),
    gamePks.length
      ? db()
          .query<{ game_pk: string; away_team: string | null; home_team: string | null; away_score: number | null; home_score: number | null }>(
            `SELECT game_pk::text, away_team, home_team, away_score, home_score
               FROM public.games
              WHERE game_pk = ANY($1::bigint[])`,
            [gamePks],
          )
          .then(r => r.rows)
          .catch(() => [])
      : Promise.resolve([]),
  ])

  for (const x of swRes) {
    swMap.set(`${x.game_pk}:${x.at_bat_number}:${x.pitch_number}`, {
      bs: num(x.bat_speed),
      aa: num(x.attack_angle),
      ad: num(x.attack_direction),
      cx: num(x.contact_x_in),
      cy: num(x.contact_y_in),
      miss: num(x.miss_in),
    })
  }
  for (const g of gmRes) {
    const pk = Number(g.game_pk)
    if (!Number.isFinite(pk)) continue
    games[pk] = {
      away: g.away_team ?? '',
      home: g.home_team ?? '',
      awayScore: g.away_score != null ? Number(g.away_score) : null,
      homeScore: g.home_score != null ? Number(g.home_score) : null,
    }
  }

  const pNames = log.rawBat.pitcherNames ?? {}
  const pitches: HitterSetupPitch[] = []
  for (const p of log.rawBat.pitches) {
    if (p.gamePk == null || p.atBatNumber == null || p.pitchNumber == null) continue
    if (!p.pitchType || p.pitchType === 'PO' || p.pitchType === 'UN') continue
    if (p.balls == null || p.strikes == null) continue
    if (!Number.isFinite(p.plateX) || !Number.isFinite(p.plateZ)) continue
    const pid = p.pitcherId ?? 0
    const sw = isPro ? swMap.get(`${p.gamePk}:${p.atBatNumber}:${p.pitchNumber}`) ?? null : undefined
    pitches.push({
      g: p.gamePk,
      a: p.atBatNumber,
      n: p.pitchNumber,
      d: p.date,
      pid,
      pName: pNames[pid] ?? (pid ? `Pitcher #${pid}` : 'Unknown'),
      pThrows: p.pitcherThrows === 'L' ? 'L' : 'R',
      stand: p.stand === 'L' ? 'L' : 'R',
      b: p.balls,
      k: p.strikes,
      inning: p.inning ?? null,
      topBot: p.topBot ?? null,
      bases: (p.onBase?.first ? 1 : 0) | (p.onBase?.second ? 2 : 0) | (p.onBase?.third ? 4 : 0),
      t: p.pitchType,
      velo: p.releaseSpeed,
      x: p.plateX,
      z: p.plateZ,
      szTop: p.szTop ?? 3.45,
      szBot: p.szBot ?? 1.55,
      desc: p.description ?? '',
      res: p.result ?? p.description ?? '',
      ev: p.launchSpeed,
      la: p.launchAngle,
      woba: p.woba,
      xwoba: p.xwoba,
      den: p.wobaDen ?? 0,
      ...(isPro ? { sw } : {}),
    })
  }

  pitches.sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : a.g - b.g || a.a - b.a || a.n - b.n))

  return {
    season: log.season,
    through: log.through,
    pitches,
    pitchNames: log.rawBat.pitchNames ?? {},
    games,
    hasSwings: swMap.size > 0,
  }
}
