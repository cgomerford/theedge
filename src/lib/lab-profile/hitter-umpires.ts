import 'server-only'
// src/lib/lab-profile/hitter-umpires.ts
//
// Cloud SQL & Savant-cache Umpire Audit for a hitter:
//   - Called strikes outside the rulebook strike zone (missed balls + inches off edge)
//   - "Walks he should have got" (3-ball called strikes outside the zone + eventual PA outcome)
//   - Robbed 2-strike ring-ups (called strike 3 outside the zone)
//   - Gifted balls inside the rulebook zone (net umpire favor)
//   - ABS challenges with exact catcher's-view mid-plate coordinates (public.abs_challenges)

import { getGcpSqlPool, noteGcpSqlFailure, noteGcpSqlSuccess } from '@/lib/gcp-sql'
import { log } from '@/lib/log'
import { getStoredPitches } from './data'

// Rulebook half-plate (8.5 in) + baseball radius (1.45 in) = 9.95 in = 0.8292 ft
const HALF_PLATE_WITH_BALL_FT = (8.5 + 1.45) / 12
const BALL_RAD_FT = 1.45 / 12

export type MissedCallPoint = {
  gamePk: number
  gameDate: string | null
  atBatNumber: number
  pitchNumber: number
  balls: number
  strikes: number
  pitchType: string | null
  velo: number | null
  plateX: number
  plateZ: number
  szTop: number
  szBot: number
  normZ: number // normalized 0..1 inside zone (<0 low, >1 high)
  edgeIn: number // inches outside the rulebook zone (>0 = clearly outside)
  kind: 'missed_walk' | 'robbed_k' | 'called_strike_out' | 'gifted_ball'
  paOutcome: string | null
}

export type AbsPoint = {
  gamePk: number
  atBatNumber: number
  pitchNumber: number
  challengerRole: string | null
  finalStrike: boolean
  overturned: boolean
  xIn: number | null
  zIn: number | null
  szTopIn: number | null
  szBotIn: number | null
  normZ: number | null
  edgeIn: number | null
}

export type HitterUmpireAudit = {
  season: number
  takenPitches: number
  calledStrikes: number
  calledBalls: number
  outsideCalledStrikes: number
  outsideClearMisses: number // >= 1.0 in outside rulebook ball edge
  missedWalksTotal: number // 3-ball called strikes outside zone
  missedWalksCostOut: number // 3-ball missed calls where the PA did NOT end in a walk/HBP/hit
  robbedStrikeouts: number // 2-strike called strike 3 outside zone
  giftedBallsInside: number // called balls completely inside rulebook zone
  netFavor: number // giftedBallsInside - outsideCalledStrikes
  avgMissInches: number | null
  points: MissedCallPoint[]
  missedWalkLog: MissedCallPoint[]
  absPoints: AbsPoint[]
  absSummary: {
    total: number
    overturned: number
    batterChallenges: number
    batterWon: number
    oppChallenges: number
    oppWon: number
  }
}

const num = (v: unknown): number | null => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v))

function outsideInches(x: number, z: number, szTop: number, szBot: number): number {
  const dx = Math.max(0, Math.abs(x) - HALF_PLATE_WITH_BALL_FT)
  const dz = Math.max(0, z - (szTop + BALL_RAD_FT), (szBot - BALL_RAD_FT) - z)
  return Math.hypot(dx, dz) * 12
}

function insideMarginInches(x: number, z: number, szTop: number, szBot: number): number {
  // Positive when the entire baseball is inside the rulebook strike zone
  const mx = (8.5 / 12 - BALL_RAD_FT) - Math.abs(x)
  const mz = Math.min(szTop - BALL_RAD_FT - z, z - (szBot + BALL_RAD_FT))
  return Math.min(mx, mz) * 12
}

export async function getHitterUmpireAudit(batterId: number): Promise<HitterUmpireAudit | null> {
  const stored = await getStoredPitches('hitting', batterId)
  if (!stored?.rawBat?.pitches.length) return null
  const season = stored.season

  // Map final PA outcome by (gamePk, atBatNumber) using real PA-ending events only (never pitch descriptions like "ball")
  const NON_EVENT_DESCS = new Set([
    'ball', 'blocked_ball', 'called_strike', 'swinging_strike', 'swinging_strike_blocked',
    'foul', 'foul_tip', 'foul_bunt', 'missed_bunt', 'bunt_foul_tip', 'pitchout', 'hit_into_play', 'truncated_pa',
  ])
  const paOutcome = new Map<string, string>()
  const paDate = new Map<string, string>()
  for (const p of stored.rawBat.pitches) {
    if (p.gamePk == null || p.atBatNumber == null) continue
    const k = `${p.gamePk}:${p.atBatNumber}`
    const ev =
      p.result && (p.result !== p.description || p.result === 'hit_by_pitch') && !NON_EVENT_DESCS.has(p.result)
        ? p.result
        : null
    if (ev) paOutcome.set(k, ev)
    if (p.date) paDate.set(k, p.date)
  }

  let takenPitches = 0
  let calledStrikes = 0
  let calledBalls = 0
  let outsideCalledStrikes = 0
  let outsideClearMisses = 0
  let missedWalksTotal = 0
  let missedWalksCostOut = 0
  let robbedStrikeouts = 0
  let giftedBallsInside = 0
  let missInSum = 0
  const points: MissedCallPoint[] = []

  const seen = new Set<string>()
  for (const p of stored.rawBat.pitches) {
    if (p.gamePk == null || p.atBatNumber == null || p.pitchNumber == null) continue
    const pk = `${p.gamePk}:${p.atBatNumber}:${p.pitchNumber}`
    if (seen.has(pk)) continue
    seen.add(pk)

    const desc = p.description ?? ''
    const isCS = desc === 'called_strike'
    const isBall = desc === 'ball' || desc === 'blocked_ball'
    if (!isCS && !isBall) continue
    if (p.plateX == null || p.plateZ == null || p.szTop == null || p.szBot == null) continue

    takenPitches += 1
    const szH = Math.max(0.8, p.szTop - p.szBot)
    const normZ = (p.plateZ - p.szBot) / szH
    const outcome = paOutcome.get(`${p.gamePk}:${p.atBatNumber}`) ?? p.result ?? null
    const date = p.date ?? paDate.get(`${p.gamePk}:${p.atBatNumber}`) ?? null

    if (isCS) {
      calledStrikes += 1
      const outIn = outsideInches(p.plateX, p.plateZ, p.szTop, p.szBot)
      if (outIn > 0.15) {
        outsideCalledStrikes += 1
        missInSum += outIn
        if (outIn >= 1.0) outsideClearMisses += 1

        let kind: MissedCallPoint['kind'] = 'called_strike_out'
        if (p.balls === 3) {
          kind = 'missed_walk'
          missedWalksTotal += 1
          if (outcome && !['walk', 'intent_walk', 'hit_by_pitch', 'single', 'double', 'triple', 'home_run'].includes(outcome)) {
            missedWalksCostOut += 1
          }
        } else if (p.strikes === 2) {
          kind = 'robbed_k'
          robbedStrikeouts += 1
        }

        points.push({
          gamePk: p.gamePk,
          gameDate: date,
          atBatNumber: p.atBatNumber,
          pitchNumber: p.pitchNumber,
          balls: p.balls ?? 0,
          strikes: p.strikes ?? 0,
          pitchType: p.pitchType ?? null,
          velo: p.releaseSpeed ?? null,
          plateX: p.plateX,
          plateZ: p.plateZ,
          szTop: p.szTop,
          szBot: p.szBot,
          normZ,
          edgeIn: Math.round(outIn * 10) / 10,
          kind,
          paOutcome: outcome,
        })
      }
    } else if (isBall) {
      calledBalls += 1
      const inIn = insideMarginInches(p.plateX, p.plateZ, p.szTop, p.szBot)
      if (inIn > 0.25) {
        giftedBallsInside += 1
        points.push({
          gamePk: p.gamePk,
          gameDate: date,
          atBatNumber: p.atBatNumber,
          pitchNumber: p.pitchNumber,
          balls: p.balls ?? 0,
          strikes: p.strikes ?? 0,
          pitchType: p.pitchType ?? null,
          velo: p.releaseSpeed ?? null,
          plateX: p.plateX,
          plateZ: p.plateZ,
          szTop: p.szTop,
          szBot: p.szBot,
          normZ,
          edgeIn: -Math.round(inIn * 10) / 10,
          kind: 'gifted_ball',
          paOutcome: outcome,
        })
      }
    }
  }

  // Load ABS Challenges with exact coordinates from Cloud SQL
  const absPoints: AbsPoint[] = []
  const pool = getGcpSqlPool()
  if (pool) {
    try {
      const q = await pool.query<{
        game_pk: string
        at_bat_number: number
        pitch_number: number
        challenger_role: string | null
        final_strike: boolean
        overturned: boolean
        x_mid: string | null
        z_mid: string | null
        sz_top: string | null
        sz_bot: string | null
        edge_in: string | null
      }>(
        `SELECT game_pk::text, at_bat_number, pitch_number, challenger_role, final_strike, overturned,
                x_mid::text, z_mid::text, sz_top::text, sz_bot::text, edge_in::text
           FROM public.abs_challenges
          WHERE batter_id = $1 AND season = $2
          ORDER BY game_pk DESC, at_bat_number DESC, pitch_number DESC
          LIMIT 80`,
        [batterId, season],
      )
      noteGcpSqlSuccess()
      for (const r of q.rows) {
        const zIn = num(r.z_mid)
        const topIn = num(r.sz_top)
        const botIn = num(r.sz_bot)
        const normZ = zIn != null && topIn != null && botIn != null && topIn > botIn ? (zIn - botIn) / (topIn - botIn) : null
        absPoints.push({
          gamePk: Number(r.game_pk),
          atBatNumber: r.at_bat_number,
          pitchNumber: r.pitch_number,
          challengerRole: r.challenger_role,
          finalStrike: Boolean(r.final_strike),
          overturned: Boolean(r.overturned),
          xIn: num(r.x_mid),
          zIn,
          szTopIn: topIn,
          szBotIn: botIn,
          normZ,
          edgeIn: num(r.edge_in),
        })
      }
    } catch (e) {
      noteGcpSqlFailure(e)
      log.error('hitter-umpires', 'abs_challenges query failed', e)
    }
  }

  const batterAbs = absPoints.filter(a => a.challengerRole === 'batter')
  const oppAbs = absPoints.filter(a => a.challengerRole && a.challengerRole !== 'batter')

  const missedWalkLog = points
    .filter(pt => pt.kind === 'missed_walk' || pt.kind === 'robbed_k')
    .sort((a, b) => b.edgeIn - a.edgeIn)

  return {
    season,
    takenPitches,
    calledStrikes,
    calledBalls,
    outsideCalledStrikes,
    outsideClearMisses,
    missedWalksTotal,
    missedWalksCostOut,
    robbedStrikeouts,
    giftedBallsInside,
    netFavor: giftedBallsInside - outsideCalledStrikes,
    avgMissInches: outsideCalledStrikes > 0 ? Math.round((missInSum / outsideCalledStrikes) * 10) / 10 : null,
    points,
    missedWalkLog,
    absPoints,
    absSummary: {
      total: absPoints.length,
      overturned: absPoints.filter(a => a.overturned).length,
      batterChallenges: batterAbs.length,
      batterWon: batterAbs.filter(a => a.overturned).length,
      oppChallenges: oppAbs.length,
      oppWon: oppAbs.filter(a => a.overturned).length,
    },
  }
}
