import 'server-only'
// src/lib/lab-profile/hitter-release-splits.ts
//
// Cloud SQL loader measuring how a hitter's swing mechanics (bat speed, attack angle,
// contact depth, swing length) and outcomes (whiff%, contact%, EV, xwOBA, wOBA) change
// against opposing pitchers' Release Point (Arm Angle / Slot) and Release Extension.
// Joins stored hitter pitches + public.pitch_swing + public.pitch_shape_pitcher + public.pitch_shape_monthly.

import { getGcpSqlPool, noteGcpSqlFailure, noteGcpSqlSuccess } from '@/lib/gcp-sql'
import { log } from '@/lib/log'
import { competitiveCut, isCompetitive } from './competitive'
import { getStoredPitches } from './data'
import { isSwing, isWhiff, whiffContact } from './stats'

export type ReleaseBucketRow = {
  key: string
  label: string
  rangeNote: string
  pitches: number
  swings: number
  /** plate appearances that ended on one of these pitches: what xwOBA and wOBA are divided by */
  results: number
  whiffPct: number | null
  contactPct: number | null
  xwoba: number | null
  woba: number | null
  avgEv: number | null
  batSpeed: number | null
  attackAngle: number | null
  contactDepthIn: number | null
  swingLength: number | null
}

export type ReleaseGroup = 'ff' | 'all' | 'fb' | 'brk' | 'off'
export type ReleaseHand = 'all' | 'R' | 'L'
export type ReleaseSplitSet = Record<ReleaseHand, Record<ReleaseGroup, ReleaseBucketRow[]>>

export type HitterReleaseSplits = {
  season: number
  totalMatchedPitches: number
  /** the hand he has seen the most four-seamers from: the table opens on four-seamers from it, so pitch and hand are held constant */
  mainHand: 'R' | 'L'
  bySlot: ReleaseSplitSet
  byExtension: ReleaseSplitSet
}

const FASTBALLS = new Set(['FF', 'SI', 'FC', 'FA'])
const BREAKING = new Set(['SL', 'ST', 'CU', 'KC', 'SV', 'CS', 'KN'])
const OFFSPEED = new Set(['CH', 'FS', 'FO', 'SC'])
const num = (v: unknown): number | null => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v))

type Acc = {
  pitches: number; swings: number; whiffs: number
  xwSum: number; wSum: number; den: number
  evSum: number; evN: number
  bsSum: number; bsN: number
  aaSum: number; aaN: number
  cySum: number; cyN: number
  slSum: number; slN: number
}

const blank = (): Acc => ({
  pitches: 0, swings: 0, whiffs: 0,
  xwSum: 0, wSum: 0, den: 0,
  evSum: 0, evN: 0,
  bsSum: 0, bsN: 0, aaSum: 0, aaN: 0, cySum: 0, cyN: 0, slSum: 0, slN: 0,
})

const SLOT_BUCKETS = [
  { key: 'low', label: 'Low / Sidearm', rangeNote: '< 25° arm angle' },
  { key: 'tq', label: 'Three-Quarter', rangeNote: '25° to 40°' },
  { key: 'htq', label: 'High Three-Quarter', rangeNote: '40° to 52°' },
  { key: 'ott', label: 'Over-the-Top', rangeNote: '>= 52° arm angle' },
] as const

const EXT_BUCKETS = [
  { key: 'short', label: 'Short Extension', rangeNote: '< 6.1 ft' },
  { key: 'avg', label: 'Average Extension', rangeNote: '6.1 to 6.6 ft' },
  { key: 'elite', label: 'Elite Extension', rangeNote: '>= 6.6 ft' },
] as const

function slotBucketOf(deg: number): string {
  if (deg < 25) return 'low'
  if (deg < 40) return 'tq'
  if (deg < 52) return 'htq'
  return 'ott'
}

function extBucketOf(ft: number): string {
  if (ft < 6.1) return 'short'
  if (ft < 6.6) return 'avg'
  return 'elite'
}

function groupOfPitch(code: string): 'fb' | 'brk' | 'off' | null {
  if (FASTBALLS.has(code)) return 'fb'
  if (BREAKING.has(code)) return 'brk'
  if (OFFSPEED.has(code)) return 'off'
  return null
}

function toRow(meta: { key: string; label: string; rangeNote: string }, a: Acc): ReleaseBucketRow {
  return {
    ...meta,
    pitches: a.pitches,
    swings: a.swings,
    results: a.den,
    ...whiffContact(a.whiffs, a.swings),
    xwoba: a.den > 0 ? a.xwSum / a.den : null,
    woba: a.den > 0 ? a.wSum / a.den : null,
    avgEv: a.evN > 0 ? a.evSum / a.evN : null,
    batSpeed: a.bsN > 0 ? a.bsSum / a.bsN : null,
    attackAngle: a.aaN > 0 ? a.aaSum / a.aaN : null,
    contactDepthIn: a.cyN > 0 ? a.cySum / a.cyN : null,
    swingLength: a.slN > 0 ? a.slSum / a.slN : null,
  }
}

export async function getHitterReleaseSplits(batterId: number, seasonArg?: number): Promise<HitterReleaseSplits | null> {
  const stored = await getStoredPitches('hitting', batterId)
  if (!stored?.rawBat?.pitches.length) return null
  const season = seasonArg ?? stored.season
  const pool = getGcpSqlPool()
  if (!pool) return null

  const pitcherIds = [...new Set(stored.rawBat.pitches.map(p => p.pitcherId).filter((x): x is number => x != null && x > 0))]
  if (pitcherIds.length === 0) return null

  const slotByPitcherPitch = new Map<string, number>()
  const slotByPitcherAvg = new Map<number, number>()
  const extByPitcher = new Map<number, number>()
  const swingMap = new Map<string, { bs: number | null; sl: number | null; aa: number | null; cy: number | null; ev: number | null }>()

  try {
    const [slotQ, extQ, swingQ] = await Promise.all([
      pool.query<{ pitcher_id: number; pitch_type: string; slot: string | null; n_pitches: string | null }>(
        `SELECT pitcher_id, pitch_type, slot::text, n_pitches::text
           FROM public.pitch_shape_pitcher
          WHERE season = $1 AND pitcher_id = ANY($2::int[]) AND slot IS NOT NULL`,
        [season, pitcherIds],
      ),
      pool.query<{ pitcher_id: number; ext: string | null }>(
        `SELECT pitcher_id,
                (SUM(release_extension * COALESCE(n_pitches, 1)) / NULLIF(SUM(COALESCE(n_pitches, 1)), 0))::text AS ext
           FROM public.pitch_shape_monthly
          WHERE season = $1 AND pitcher_id = ANY($2::int[]) AND release_extension IS NOT NULL
          GROUP BY pitcher_id`,
        [season, pitcherIds],
      ),
      pool.query<{ game_pk: string; at_bat_number: number; pitch_number: number; bat_speed: string | null; swing_length: string | null; attack_angle: string | null; contact_y_in: string | null; exit_velo: string | null }>(
        `SELECT game_pk::text, at_bat_number, pitch_number, bat_speed::text, swing_length::text, attack_angle::text, contact_y_in::text, exit_velo::text
           FROM public.pitch_swing
          WHERE batter_id = $1 AND season = $2
          LIMIT 5000`,
        [batterId, season],
      ),
    ])
    noteGcpSqlSuccess()

    const slotWeighted = new Map<number, { sum: number; n: number }>()
    for (const r of slotQ.rows) {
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
    for (const r of extQ.rows) {
      const ex = num(r.ext)
      if (ex != null) extByPitcher.set(r.pitcher_id, ex)
    }
    for (const r of swingQ.rows) {
      swingMap.set(`${r.game_pk}:${r.at_bat_number}:${r.pitch_number}`, {
        bs: num(r.bat_speed),
        sl: num(r.swing_length),
        aa: num(r.attack_angle),
        cy: num(r.contact_y_in),
        ev: num(r.exit_velo),
      })
    }
  } catch (e) {
    noteGcpSqlFailure(e)
    log.error('hitter-release-splits', 'Cloud SQL query failed', e)
    return null
  }

  const cut = competitiveCut([...swingMap.values()].map(s => s.bs).filter((v): v is number => v != null))

  const makeMap = (defs: readonly { key: string }[]) => {
    const m = () => new Map(defs.map(d => [d.key, blank()]))
    const groups = () => ({ ff: m(), all: m(), fb: m(), brk: m(), off: m() })
    return { all: groups(), R: groups(), L: groups() }
  }

  const slotAcc = makeMap(SLOT_BUCKETS)
  const extAcc = makeMap(EXT_BUCKETS)
  let totalMatchedPitches = 0
  const fourSeamers = { R: 0, L: 0 }
  const seen = new Set<string>()

  const addPitch = (
    acc: Acc,
    p: (typeof stored.rawBat.pitches)[number],
    sw: { bs: number | null; sl: number | null; aa: number | null; cy: number | null; ev: number | null } | undefined,
  ) => {
    const desc = p.description ?? ''
    acc.pitches += 1
    if (isSwing(desc)) acc.swings += 1
    if (isWhiff(desc)) acc.whiffs += 1
    if ((p.wobaDen ?? 0) > 0) {
      acc.den += p.wobaDen ?? 0
      if (p.woba != null) acc.wSum += p.woba
      if (p.xwoba != null) acc.xwSum += p.xwoba
    }
    if (desc === 'hit_into_play' && p.launchSpeed != null) { acc.evSum += p.launchSpeed; acc.evN += 1 }
    if (!sw || !isCompetitive(sw.bs, sw.ev, cut)) return   // swing shape is averaged over full swings only, as on the Swing tab
    if (sw.bs != null) { acc.bsSum += sw.bs; acc.bsN += 1 }
    if (sw.sl != null) { acc.slSum += sw.sl; acc.slN += 1 }
    if (sw?.aa != null) { acc.aaSum += sw.aa; acc.aaN += 1 }
    if (sw?.cy != null) { acc.cySum += sw.cy; acc.cyN += 1 }
  }

  for (const p of stored.rawBat.pitches) {
    if (p.gamePk == null || p.atBatNumber == null || p.pitchNumber == null || p.pitcherId == null) continue
    const pk = `${p.gamePk}:${p.atBatNumber}:${p.pitchNumber}`
    if (seen.has(pk)) continue
    seen.add(pk)

    const sw = swingMap.get(pk)
    const grp = groupOfPitch(p.pitchType)
    const slot = slotByPitcherPitch.get(`${p.pitcherId}:${p.pitchType}`) ?? slotByPitcherAvg.get(p.pitcherId)
    const ext = extByPitcher.get(p.pitcherId)

    if (slot != null || ext != null) totalMatchedPitches += 1
    const hand = p.pitcherThrows === 'R' || p.pitcherThrows === 'L' ? p.pitcherThrows : null
    if (hand && p.pitchType === 'FF') fourSeamers[hand] += 1
    const into = (set: typeof slotAcc, k: string) => {
      for (const h of hand ? (['all', hand] as const) : (['all'] as const)) {
        addPitch(set[h].all.get(k)!, p, sw)
        if (grp) addPitch(set[h][grp].get(k)!, p, sw)
        if (p.pitchType === 'FF') addPitch(set[h].ff.get(k)!, p, sw)
      }
    }
    if (slot != null) {
      const k = slotBucketOf(slot)
      into(slotAcc, k)
    }
    if (ext != null) {
      const k = extBucketOf(ext)
      into(extAcc, k)
    }
  }

  if (totalMatchedPitches === 0) return null

  const pack = (
    defs: readonly { key: string; label: string; rangeNote: string }[],
    src: typeof slotAcc,
  ): ReleaseSplitSet => {
    const one = (h: ReleaseHand) => {
      const rows = (g: ReleaseGroup) => defs.map(d => toRow(d, src[h][g].get(d.key)!))
      return { ff: rows('ff'), all: rows('all'), fb: rows('fb'), brk: rows('brk'), off: rows('off') }
    }
    return { all: one('all'), R: one('R'), L: one('L') }
  }

  return {
    season,
    totalMatchedPitches,
    mainHand: fourSeamers.L > fourSeamers.R ? 'L' : 'R',
    bySlot: pack(SLOT_BUCKETS, slotAcc),
    byExtension: pack(EXT_BUCKETS, extAcc),
  }
}
