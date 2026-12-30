import 'server-only'
// src/lib/lab-profile/hitter-arsenal.ts
//
// Cloud SQL server loader for the Batting Lab "vs pitch type" (Arsenal) tab:
//   - Stored batter pitch log (savant_cache_gcp PK lookup)
//   - Official batter pitch-type splits (batter_pitch_type_splits: RV/100, xBA, xSLG, xwOBA, Put-Away%)
//   - Hawk-Eye bat-tracking mechanics by pitch type (indexed pitch_swing on batter_id, season)
//   - Per-pitch opposing pitcher variable splits (Release Height / Tall vs Low, Velocity Windows,
//     Arm Angle / Slot, and Release Extension) with Cloud SQL pitch_shape fallback
//   - Statcast 9-parameter kinematic flight paths per pitch type & pitcher hand (for live 2D FlightPlayer & 3D SpinBall/PitchSpin3D).

import { getGcpSqlPool, noteGcpSqlFailure, noteGcpSqlSuccess } from '@/lib/gcp-sql'
import type { RawBatterPitch } from '@/lib/batter-pitch-log'
import { pitchLabel } from '@/lib/lab/pitch-meta'
import type { PitchPath } from '@/components/pitching-lab/PitchFlight'
import { competitiveCut, isCompetitive } from './competitive'
import { getStoredPitches } from './data'
import { isSwing, isWhiff } from './stats'
import { getHitterPitchSplits, type BatterPitchSplit } from './hitter-data'
import type { P } from './stats'

const PLATE_Y = 17 / 12
const PLATE_DIST_FT = 60.5
const SWING_MS = 150
const REACTION_MS = 200

const FASTBALLS = new Set(['FF', 'SI', 'FC', 'FA'])
const BREAKING = new Set(['SL', 'ST', 'CU', 'KC', 'SV', 'CS', 'KN'])
const OFFSPEED = new Set(['CH', 'FS', 'FO', 'SC'])

const num = (v: unknown): number | null => {
  if (v == null || v === '') return null
  const x = Number(v)
  return Number.isFinite(x) ? x : null
}
const mean = (xs: number[]): number | null => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null)

export type PitchVarRow = {
  key: string
  label: string
  rangeNote: string
  pitches: number
  swings: number
  den: number
  bbe: number
  /** standard error of xwOBA, so the page can tell a real gap from noise; null with under 10 results */
  xwobaSe: number | null
  whiffPct: number | null
  chasePct: number | null
  xwoba: number | null
  woba: number | null
  avgEv: number | null
  hardPct: number | null
  barrelPct: number | null
  batSpeed: number | null
  attackAngle: number | null
  contactDepthIn: number | null
}

export type HitterPitchVarProfile = {
  releaseHeight: PitchVarRow[]
  veloWindow: PitchVarRow[]
  armAngle: PitchVarRow[]
  extension: PitchVarRow[]
}

export type HitterPitchDetails = {
  code: string
  // Pitch physics seen
  avgVelo: number | null
  avgSpin: number | null
  avgExt: number | null
  avgRelZ: number | null
  avgArmAngle: number | null
  avgIvb: number | null
  avgHb: number | null
  flightMs: number | null
  decisionMs: number | null
  // Extra discipline & contact details
  calledPct: number | null
  cswPct: number | null
  foulPct: number | null
  maxEv: number | null
  sweetPct: number | null
  avgLa: number | null
  gbPct: number | null
  pullPct: number | null
  oppoPct: number | null
  // Hawk-Eye swing mechanics vs this pitch
  swings: number
  batSpeed: number | null
  fastPct: number | null
  swingLen: number | null
  attackAngle: number | null
  swingTilt: number | null
  contactY: number | null
  missIn: number | null
}

export type HitterArsenalPayload = {
  season: number
  through: string
  pitches: P[]
  splits: BatterPitchSplit[]
  details: Record<string, HitterPitchDetails>
  /** Keyed by `${side}:${code}` where side is 'all' | 'R' | 'L' and code is pitch type or 'ALL'. */
  pitchVars: Record<string, HitterPitchVarProfile>
  pathsByHand: {
    R: PitchPath[]
    L: PitchPath[]
  }
  majorityHand: 'R' | 'L'
}

/** full = a competitive swing (competitive.ts); check swings are kept out of every bat speed and swing shape average */
type SwRec = { full: boolean; bs: number; sl: number | null; aa: number | null; st: number | null; cy: number | null; ms: number | null }

type VarAcc = {
  pitches: number; swings: number; whiffs: number; ooz: number; chases: number
  xwSum: number; xwSq: number; wSum: number; den: number
  evSum: number; evN: number; hard: number; barrels: number
  bsSum: number; bsN: number; aaSum: number; aaN: number; cySum: number; cyN: number
}

const blankVar = (): VarAcc => ({
  pitches: 0, swings: 0, whiffs: 0, ooz: 0, chases: 0,
  xwSum: 0, xwSq: 0, wSum: 0, den: 0,
  evSum: 0, evN: 0, hard: 0, barrels: 0,
  bsSum: 0, bsN: 0, aaSum: 0, aaN: 0, cySum: 0, cyN: 0,
})

const REL_HEIGHT_DEFS = [
  { key: 'low', label: 'Low release', rangeNote: 'Under 5.5 ft (low slot / shorter)' },
  { key: 'mid', label: 'Average release', rangeNote: '5.5 to 6.1 ft' },
  { key: 'high', label: 'High / tall release', rangeNote: '6.1+ ft (tall / steep plane)' },
] as const

const EXT_DEFS = [
  { key: 'short', label: 'Short extension', rangeNote: 'Under 6.1 ft' },
  { key: 'avg', label: 'Average extension', rangeNote: '6.1 to 6.6 ft' },
  { key: 'long', label: 'Long / elite extension', rangeNote: '6.6+ ft (gets on him faster)' },
] as const

const ARM_DEFS = [
  { key: 'low', label: 'Low / Sidearm', rangeNote: 'Under 25° arm angle' },
  { key: 'tq', label: 'Three-Quarter', rangeNote: '25° to 40°' },
  { key: 'htq', label: 'High Three-Quarter', rangeNote: '40° to 52°' },
  { key: 'ott', label: 'Over-the-Top', rangeNote: '52°+ arm angle' },
] as const

function veloDefsFor(code: string) {
  if (FASTBALLS.has(code)) {
    return [
      { key: 'v1', label: 'Under 92 mph', rangeNote: 'Softer fastballs', test: (v: number) => v < 92 },
      { key: 'v2', label: '92 to 94.9 mph', rangeNote: 'Average velocity band', test: (v: number) => v >= 92 && v < 95 },
      { key: 'v3', label: '95 to 96.9 mph', rangeNote: 'Plus velocity', test: (v: number) => v >= 95 && v < 97 },
      { key: 'v4', label: '97+ mph', rangeNote: 'Elite velocity', test: (v: number) => v >= 97 },
    ]
  }
  if (BREAKING.has(code)) {
    return [
      { key: 'v1', label: 'Under 81 mph', rangeNote: 'Slower / loopier break', test: (v: number) => v < 81 },
      { key: 'v2', label: '81 to 84.9 mph', rangeNote: 'Mid-speed breaker', test: (v: number) => v >= 81 && v < 85 },
      { key: 'v3', label: '85 to 88.9 mph', rangeNote: 'Firm slider / cutter-like', test: (v: number) => v >= 85 && v < 89 },
      { key: 'v4', label: '89+ mph', rangeNote: 'Power breaker', test: (v: number) => v >= 89 },
    ]
  }
  if (OFFSPEED.has(code)) {
    return [
      { key: 'v1', label: 'Under 82 mph', rangeNote: 'Deep velocity separation', test: (v: number) => v < 82 },
      { key: 'v2', label: '82 to 85.9 mph', rangeNote: 'Standard offspeed', test: (v: number) => v >= 82 && v < 86 },
      { key: 'v3', label: '86 to 88.9 mph', rangeNote: 'Firm change / split', test: (v: number) => v >= 86 && v < 89 },
      { key: 'v4', label: '89+ mph', rangeNote: 'Power offspeed', test: (v: number) => v >= 89 },
    ]
  }
  return [
    { key: 'v1', label: 'Under 85 mph', rangeNote: 'Breaking & offspeed range', test: (v: number) => v < 85 },
    { key: 'v2', label: '85 to 91.9 mph', rangeNote: 'Mid-velocity window', test: (v: number) => v >= 85 && v < 92 },
    { key: 'v3', label: '92 to 95.9 mph', rangeNote: 'Standard MLB fastball', test: (v: number) => v >= 92 && v < 96 },
    { key: 'v4', label: '96+ mph', rangeNote: 'High-velocity heat', test: (v: number) => v >= 96 },
  ]
}

function addVarPitch(acc: VarAcc, p: RawBatterPitch, sw: SwRec | undefined) {
  const desc = p.description ?? ''
  const swing = isSwing(desc)
  const zNum = Number(p.zone)
  const isOut = Number.isFinite(zNum) ? zNum >= 11 : Math.abs(p.plateX) > 0.83 || p.plateZ < (p.szBot ?? 1.55) || p.plateZ > (p.szTop ?? 3.45)

  acc.pitches += 1
  if (swing) acc.swings += 1
  if (isWhiff(desc)) acc.whiffs += 1
  if (isOut) {
    acc.ooz += 1
    if (swing) acc.chases += 1
  }
  if ((p.wobaDen ?? 0) > 0) {
    acc.den += p.wobaDen ?? 0
    if (p.woba != null) acc.wSum += p.woba
    if (p.xwoba != null) { acc.xwSum += p.xwoba; acc.xwSq += p.xwoba * p.xwoba }
  }
  if (desc === 'hit_into_play' && p.launchSpeed != null) {
    acc.evSum += p.launchSpeed
    acc.evN += 1
    if (p.launchSpeed >= 95) acc.hard += 1
    if (p.lsa === 6) acc.barrels += 1
  }
  if (!sw?.full) return   // swing shape is averaged over full swings only, as on the Swing tab
  acc.bsSum += sw.bs; acc.bsN += 1
  if (sw?.aa != null) { acc.aaSum += sw.aa; acc.aaN += 1 }
  if (sw?.cy != null) { acc.cySum += sw.cy; acc.cyN += 1 }
}

function packVar(meta: { key: string; label: string; rangeNote: string }, a: VarAcc): PitchVarRow {
  return {
    key: meta.key,
    label: meta.label,
    rangeNote: meta.rangeNote,
    pitches: a.pitches,
    swings: a.swings,
    den: a.den,
    bbe: a.evN,
    xwobaSe: a.den >= 10 ? Math.sqrt(Math.max(0, a.xwSq / a.den - (a.xwSum / a.den) ** 2) / (a.den - 1)) : null,
    whiffPct: a.swings >= 5 ? a.whiffs / a.swings : null,
    chasePct: a.ooz >= 5 ? a.chases / a.ooz : null,
    xwoba: a.den >= 4 ? a.xwSum / a.den : null,
    woba: a.den >= 4 ? a.wSum / a.den : null,
    avgEv: a.evN >= 3 ? a.evSum / a.evN : null,
    hardPct: a.evN >= 3 ? a.hard / a.evN : null,
    barrelPct: a.evN >= 3 ? a.barrels / a.evN : null,
    batSpeed: a.bsN >= 4 ? a.bsSum / a.bsN : null,
    attackAngle: a.aaN >= 4 ? a.aaSum / a.aaN : null,
    contactDepthIn: a.cyN >= 4 ? a.cySum / a.cyN : null,
  }
}

function buildVarProfile(
  code: string,
  list: RawBatterPitch[],
  swByKey: Map<string, SwRec>,
  slotByPitcherPitch: Map<string, number>,
  slotByPitcherAvg: Map<number, number>,
  extByPitcher: Map<number, number>,
): HitterPitchVarProfile {
  const relMap = new Map<string, VarAcc>(REL_HEIGHT_DEFS.map(d => [d.key, blankVar()]))
  const extMap = new Map<string, VarAcc>(EXT_DEFS.map(d => [d.key, blankVar()]))
  const armMap = new Map<string, VarAcc>(ARM_DEFS.map(d => [d.key, blankVar()]))
  const vDefs = veloDefsFor(code)
  const vMap = new Map<string, VarAcc>(vDefs.map(d => [d.key, blankVar()]))

  for (const p of list) {
    const sw =
      p.gamePk != null && p.atBatNumber != null && p.pitchNumber != null
        ? swByKey.get(`${p.gamePk}:${p.atBatNumber}:${p.pitchNumber}`)
        : undefined

    if (p.releasePosZ != null) {
      const k = p.releasePosZ < 5.5 ? 'low' : p.releasePosZ < 6.1 ? 'mid' : 'high'
      addVarPitch(relMap.get(k)!, p, sw)
    }

    const ext = p.extension ?? (p.pitcherId != null ? extByPitcher.get(p.pitcherId) ?? null : null)
    if (ext != null) {
      const k = ext < 6.1 ? 'short' : ext < 6.6 ? 'avg' : 'long'
      addVarPitch(extMap.get(k)!, p, sw)
    }

    const arm =
      p.armAngle ??
      (p.pitcherId != null
        ? slotByPitcherPitch.get(`${p.pitcherId}:${p.pitchType}`) ?? slotByPitcherAvg.get(p.pitcherId) ?? null
        : null)
    if (arm != null) {
      const k = arm < 25 ? 'low' : arm < 40 ? 'tq' : arm < 52 ? 'htq' : 'ott'
      addVarPitch(armMap.get(k)!, p, sw)
    }

    if (p.releaseSpeed != null) {
      const def = vDefs.find(d => d.test(p.releaseSpeed!))
      if (def) addVarPitch(vMap.get(def.key)!, p, sw)
    }
  }

  return {
    releaseHeight: REL_HEIGHT_DEFS.map(d => packVar(d, relMap.get(d.key)!)),
    veloWindow: vDefs.map(d => packVar(d, vMap.get(d.key)!)),
    armAngle: ARM_DEFS.map(d => packVar(d, armMap.get(d.key)!)),
    extension: EXT_DEFS.map(d => packVar(d, extMap.get(d.key)!)),
  }
}

/** Build Statcast 9-param flight paths for one pitcher throwing hand (same kinematic math as PitchFlight.tsx). */
function buildHandPaths(raw: RawBatterPitch[], hand: 'R' | 'L'): PitchPath[] {
  const subset = raw.filter(p => p.pitcherThrows === hand && p.pitchType && p.pitchType !== 'PO' && p.pitchType !== 'UN')
  if (!subset.length) return []
  const by = new Map<string, RawBatterPitch[]>()
  for (const p of subset) {
    const arr = by.get(p.pitchType)
    if (arr) arr.push(p)
    else by.set(p.pitchType, [p])
  }
  const total = subset.length
  const out: PitchPath[] = []
  for (const [type, ps] of by) {
    if (ps.length < 10) continue
    const tr = ps.filter(p => Array.isArray(p.traj) && p.traj.length >= 7).map(p => p.traj as number[])
    if (!tr.length) continue
    const m = [0, 1, 2, 3, 4, 5, 6].map(k => mean(tr.map(t => t[k]))!)
    const [vx0, vy0, vz0, ax, ay, az, ry] = m
    const rx = mean(ps.map(p => p.releasePosX).filter((v): v is number => v != null))
    const rz = mean(ps.map(p => p.releasePosZ).filter((v): v is number => v != null))
    if (rx == null || rz == null) continue
    const g1 = ry - 50
    const qa = ay / 2
    if (qa === 0) continue
    const dr = vy0 * vy0 + 4 * qa * g1
    if (dr < 0) continue
    const tau = Math.max(0, (vy0 + Math.sqrt(dr)) / (2 * qa))
    const rel = (c0: number, v0: number, a0: number) => c0 + v0 * tau - (a0 * tau * tau) / 2
    const x50 = rel(rx, vx0, ax), z50 = rel(rz, vz0, az)
    const A = ay / 2, B = vy0, Cc = 50 - PLATE_Y
    const disc = B * B - 4 * A * Cc
    if (disc <= 0) continue
    const roots = [(-B + Math.sqrt(disc)) / (2 * A), (-B - Math.sqrt(disc)) / (2 * A)].filter(t => t > 0)
    if (!roots.length) continue
    const T50 = Math.min(...roots)
    const T = tau + T50
    const at = (u: number) => {
      const s0 = u - tau
      return {
        x: x50 + vx0 * s0 + (ax * s0 * s0) / 2,
        y: 50 + vy0 * s0 + (ay * s0 * s0) / 2,
        z: z50 + vz0 * s0 + (az * s0 * s0) / 2,
      }
    }
    const pts = Array.from({ length: 61 }, (_, i) => at((T * i) / 60))
    const pfxX = mean(ps.map(p => p.pfxX).filter((v): v is number => v != null))
    const pfxZ = mean(ps.map(p => p.pfxZ).filter((v): v is number => v != null))
    const armSign = hand === 'L' ? 1 : -1
    const hb = pfxX != null ? pfxX * 12 * armSign : 0
    const ivb = pfxZ != null ? pfxZ * 12 : 0
    out.push({
      type,
      name: pitchLabel(type),
      n: ps.length,
      share: ps.length / total,
      pts,
      T,
      release: pts[0],
      plate: pts[pts.length - 1],
      velo: mean(ps.map(p => p.releaseSpeed).filter((v): v is number => v != null)),
      spin: mean(ps.map(p => p.spinRate).filter((v): v is number => v != null)),
      ext: mean(ps.map(p => p.extension).filter((v): v is number => v != null)),
      hb,
      ivb,
    })
  }
  return out.sort((a, b) => b.n - a.n)
}

export async function getHitterArsenal(batterId: number): Promise<HitterArsenalPayload | null> {
  const stored = await getStoredPitches('hitting', batterId)
  if (!stored?.pitches?.length) return null

  const raw = stored.rawBat?.pitches ?? []
  const pitcherIds = [...new Set(raw.map(p => p.pitcherId).filter((x): x is number => x != null && x > 0))]

  const pool = getGcpSqlPool()
  const [splits, swRows, slotRows, extRows] = await Promise.all([
    getHitterPitchSplits(batterId, stored.season),
    pool
      ? pool
          .query(
            `SELECT game_pk, at_bat_number, pitch_number, bat_speed, swing_length,
                    attack_angle, swing_tilt, contact_y_in, miss_in, exit_velo
               FROM public.pitch_swing
              WHERE batter_id = $1 AND season = $2 AND bat_speed IS NOT NULL
              LIMIT 5000`,
            [batterId, stored.season],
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
    pool && pitcherIds.length
      ? pool
          .query<{ pitcher_id: number; pitch_type: string; slot: string | null; n_pitches: string | null }>(
            `SELECT pitcher_id, pitch_type, slot::text, n_pitches::text
               FROM public.pitch_shape_pitcher
              WHERE season = $1 AND pitcher_id = ANY($2::int[]) AND slot IS NOT NULL`,
            [stored.season, pitcherIds],
          )
          .then(r => r.rows)
          .catch(() => [])
      : Promise.resolve([]),
    pool && pitcherIds.length
      ? pool
          .query<{ pitcher_id: number; ext: string | null }>(
            `SELECT pitcher_id,
                    (SUM(release_extension * COALESCE(n_pitches, 1)) / NULLIF(SUM(COALESCE(n_pitches, 1)), 0))::text AS ext
               FROM public.pitch_shape_monthly
              WHERE season = $1 AND pitcher_id = ANY($2::int[]) AND release_extension IS NOT NULL
              GROUP BY pitcher_id`,
            [stored.season, pitcherIds],
          )
          .then(r => r.rows)
          .catch(() => [])
      : Promise.resolve([]),
  ])

  const swByKey = new Map<string, SwRec>()
  const cut = competitiveCut(swRows.map(r => num(r.bat_speed)).filter((v): v is number => v != null))
  for (const r of swRows) {
    const bs = num(r.bat_speed)
    if (bs == null) continue
    swByKey.set(`${r.game_pk}:${r.at_bat_number}:${r.pitch_number}`, {
      full: isCompetitive(bs, num(r.exit_velo), cut),
      bs,
      sl: num(r.swing_length),
      aa: num(r.attack_angle),
      st: num(r.swing_tilt),
      cy: num(r.contact_y_in),
      ms: num(r.miss_in),
    })
  }

  const slotByPitcherPitch = new Map<string, number>()
  const slotByPitcherAvg = new Map<number, number>()
  const slotWeighted = new Map<number, { sum: number; n: number }>()
  for (const r of slotRows) {
    const sl = num(r.slot)
    if (sl == null) continue
    slotByPitcherPitch.set(`${r.pitcher_id}:${r.pitch_type}`, sl)
    const w = num(r.n_pitches) ?? 1
    const acc = slotWeighted.get(r.pitcher_id) ?? { sum: 0, n: 0 }
    acc.sum += sl * w
    acc.n += w
    slotWeighted.set(r.pitcher_id, acc)
  }
  for (const [pid, v] of slotWeighted.entries()) {
    if (v.n > 0) slotByPitcherAvg.set(pid, v.sum / v.n)
  }
  const extByPitcher = new Map<number, number>()
  for (const r of extRows) {
    const ex = num(r.ext)
    if (ex != null) extByPitcher.set(r.pitcher_id, ex)
  }

  let rCnt = 0, lCnt = 0
  const validRaw: RawBatterPitch[] = []
  const byCode = new Map<string, RawBatterPitch[]>()
  for (const p of raw) {
    if (!p.pitchType || p.pitchType === 'PO' || p.pitchType === 'UN') continue
    validRaw.push(p)
    if (p.pitcherThrows === 'L') lCnt++
    else rCnt++
    const arr = byCode.get(p.pitchType)
    if (arr) arr.push(p)
    else byCode.set(p.pitchType, [p])
  }

  const details: Record<string, HitterPitchDetails> = {}
  const pitchVars: Record<string, HitterPitchVarProfile> = {}

  const registerVars = (code: string, list: RawBatterPitch[]) => {
    pitchVars[`all:${code}`] = buildVarProfile(code, list, swByKey, slotByPitcherPitch, slotByPitcherAvg, extByPitcher)
    const rList = list.filter(p => p.pitcherThrows === 'R')
    const lList = list.filter(p => p.pitcherThrows === 'L')
    if (rList.length) pitchVars[`R:${code}`] = buildVarProfile(code, rList, swByKey, slotByPitcherPitch, slotByPitcherAvg, extByPitcher)
    if (lList.length) pitchVars[`L:${code}`] = buildVarProfile(code, lList, swByKey, slotByPitcherPitch, slotByPitcherAvg, extByPitcher)
  }

  if (validRaw.length) registerVars('ALL', validRaw)

  for (const [code, list] of byCode) {
    const n = list.length
    if (n >= 15) registerVars(code, list)

    const velos = list.map(p => p.releaseSpeed).filter((v): v is number => v != null)
    const spins = list.map(p => p.spinRate).filter((v): v is number => v != null)
    const exts = list.map(p => p.extension ?? (p.pitcherId != null ? extByPitcher.get(p.pitcherId) ?? null : null)).filter((v): v is number => v != null)
    const relZs = list.map(p => p.releasePosZ).filter((v): v is number => v != null)
    const arms = list
      .map(p => p.armAngle ?? (p.pitcherId != null ? slotByPitcherPitch.get(`${p.pitcherId}:${p.pitchType}`) ?? slotByPitcherAvg.get(p.pitcherId) ?? null : null))
      .filter((v): v is number => v != null)
    const ivbs = list.map(p => (p.pfxZ != null ? p.pfxZ * 12 : null)).filter((v): v is number => v != null)
    const hbs = list.map(p => (p.pfxX != null ? p.pfxX * 12 : null)).filter((v): v is number => v != null)
    const avgVelo = mean(velos)
    const avgExt = mean(exts)
    const distFt = PLATE_DIST_FT - (avgExt ?? 6.3)
    const flightMs = avgVelo != null && avgVelo > 40 ? (distFt / (avgVelo * (5280 / 3600))) * 1000 : null
    const decisionMs = flightMs != null ? Math.max(0, flightMs - SWING_MS - REACTION_MS) : null

    let called = 0, csw = 0, foul = 0
    const evs: number[] = [], las: number[] = []
    let sweet = 0, gb = 0, pull = 0, oppo = 0, dirN = 0
    const bs: number[] = [], sl: number[] = [], aa: number[] = [], st: number[] = [], cy: number[] = [], ms: number[] = []
    let fast = 0

    for (const p of list) {
      const d = p.description ?? ''
      if (d === 'called_strike') { called++; csw++ }
      else if (d === 'swinging_strike' || d === 'swinging_strike_blocked' || d === 'foul_tip') { csw++ }
      else if (d === 'foul') { foul++ }

      if (d === 'hit_into_play') {
        if (p.launchSpeed != null) evs.push(p.launchSpeed)
        if (p.launchAngle != null) {
          las.push(p.launchAngle)
          if (p.launchAngle >= 8 && p.launchAngle <= 32) sweet++
          if (p.bbType === 'ground_ball' || p.launchAngle < 10) gb++
        }
        if (p.hcX != null && p.hcY != null && p.stand != null) {
          const deg = (Math.atan2(p.hcX - 125.42, 198.27 - p.hcY) * 180) / Math.PI
          const toPull = p.stand === 'R' ? -deg : deg
          dirN++
          if (toPull > 15) pull++
          else if (toPull < -15) oppo++
        }
      }

      if (p.gamePk != null && p.atBatNumber != null && p.pitchNumber != null) {
        const sw = swByKey.get(`${p.gamePk}:${p.atBatNumber}:${p.pitchNumber}`)
        if (sw?.full) {
          bs.push(sw.bs)
          if (sw.bs >= 75) fast++
          if (sw.sl != null) sl.push(sw.sl)
          if (sw.aa != null) aa.push(sw.aa)
          if (sw.st != null) st.push(sw.st)
          if (sw.cy != null) cy.push(sw.cy)
          if (sw.ms != null) ms.push(sw.ms)
        }
      }
    }

    details[code] = {
      code,
      avgVelo,
      avgSpin: mean(spins),
      avgExt,
      avgRelZ: mean(relZs),
      avgArmAngle: mean(arms),
      avgIvb: mean(ivbs),
      avgHb: mean(hbs),
      flightMs,
      decisionMs,
      calledPct: n >= 10 ? called / n : null,
      cswPct: n >= 10 ? csw / n : null,
      foulPct: n >= 10 ? foul / n : null,
      maxEv: evs.length ? Math.max(...evs) : null,
      sweetPct: las.length >= 6 ? sweet / las.length : null,
      avgLa: las.length >= 6 ? mean(las) : null,
      gbPct: las.length >= 6 ? gb / las.length : null,
      pullPct: dirN >= 6 ? pull / dirN : null,
      oppoPct: dirN >= 6 ? oppo / dirN : null,
      swings: bs.length,
      batSpeed: mean(bs),
      fastPct: bs.length >= 8 ? fast / bs.length : null,
      swingLen: mean(sl),
      attackAngle: mean(aa),
      swingTilt: mean(st),
      contactY: mean(cy),
      missIn: mean(ms),
    }
  }

  return {
    season: stored.season,
    through: stored.through,
    pitches: stored.pitches,
    splits,
    details,
    pitchVars,
    pathsByHand: {
      R: buildHandPaths(raw, 'R'),
      L: buildHandPaths(raw, 'L'),
    },
    majorityHand: lCnt > rCnt ? 'L' : 'R',
  }
}
