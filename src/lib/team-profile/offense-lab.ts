// src/lib/team-profile/offense-lab.ts
//
// Precomputed server loader for the compact 4-tab Offense Visual Lab:
//   1. Luck vs Skill Dumbbell (wOBA vs xwOBA from mlb_hitter_spray_season)
//   2. Approach 2x2 Quadrant (BB% vs Barrel%/ISO from roster + batter_contact_profile)
//   3. 12-Count Leverage Grid (0-0 to 3-2 from getSituational)
//   4. Pitch-Type Matchup Diverging Bars (team PA-weighted xwOBA & Whiff% from batter_pitch_type_splits)
//
// Zero Baseball Savant fetches in render path; returns clean empty arrays on missing data.

import { createAdminClient } from '@/lib/supabase'
import { getBatterPitchSplits } from '@/lib/game-cockpit'
import { getSituational, type CountCell } from './situational'
import type { HitterLine } from './roster'
import { PITCH_NAMES } from './roster'
import { log } from '@/lib/log'

export type DumbbellRow = {
  id: number
  name: string
  pos: string
  bbe: number
  woba: number
  xwoba: number
  gap: number // xwoba - woba (positive = due for positive regression)
}

export type ApproachDot = {
  id: number
  name: string
  pos: string
  pa: number
  bbPct: number
  kPct: number
  powerVal: number // Barrel% when available, otherwise ISO * 100
  powerMode: 'barrel' | 'iso'
}

export type PitchMatchupRow = {
  code: string
  name: string
  pa: number
  xwoba: number
  delta: number // xwoba - 0.315 MLB baseline
  whiffPct: number | null
}

export type TeamOffenseLabData = {
  dumbbells: DumbbellRow[]
  approach: ApproachDot[]
  powerMode: 'barrel' | 'iso'
  counts: CountCell[]
  pitchTypes: PitchMatchupRow[]
}

const MLB_AVG_XWOBA = 0.315
const MAIN_PITCHES = ['FF', 'SI', 'FC', 'SL', 'ST', 'CU', 'CH', 'FS']

export async function getTeamOffenseLab(
  teamId: number,
  season: number,
  hitters: HitterLine[],
): Promise<TeamOffenseLabData> {
  const regulars = hitters.filter(h => h.pa >= 50)
  const ids = regulars.map(h => h.id)
  const byId = new Map(regulars.map(h => [h.id, h]))

  if (ids.length === 0) {
    const sit = await getSituational(teamId, season).catch(() => null)
    return {
      dumbbells: [],
      approach: [],
      powerMode: 'iso',
      counts: sit?.counts ?? [],
      pitchTypes: [],
    }
  }

  const db = createAdminClient()

  const [sprayRes, contactRes, pitchSplits, sit] = await Promise.all([
    db
      .from('mlb_hitter_spray_season')
      .select('batter_id, bbe, woba, xwoba')
      .eq('season', season)
      .in('batter_id', ids)
      .limit(100),
    db
      .from('batter_contact_profile')
      .select('batter_id, n_bbe, barrel')
      .eq('season', season)
      .eq('period', 'season')
      .in('batter_id', ids)
      .limit(100),
    getBatterPitchSplits(ids).catch((): Awaited<ReturnType<typeof getBatterPitchSplits>> => ({ rows: new Map(), through: null })),
    getSituational(teamId, season).catch(() => null),
  ])

  if (sprayRes.error) log.error('getTeamOffenseLab', 'spray error', sprayRes.error.message)
  if (contactRes.error) log.error('getTeamOffenseLab', 'contact error', contactRes.error.message)

  // 1. Luck vs Skill Dumbbell (wOBA vs xwOBA, min 40 BBE)
  const dumbbells: DumbbellRow[] = []
  for (const r of (sprayRes.data ?? []) as { batter_id: number; bbe: number | string | null; woba: number | string | null; xwoba: number | string | null }[]) {
    const id = Number(r.batter_id)
    const h = byId.get(id)
    const bbe = Number(r.bbe ?? 0)
    const woba = r.woba != null ? Number(r.woba) : null
    const xwoba = r.xwoba != null ? Number(r.xwoba) : null
    if (!h || bbe < 40 || woba == null || xwoba == null) continue
    dumbbells.push({
      id,
      name: h.name,
      pos: h.pos,
      bbe,
      woba,
      xwoba,
      gap: xwoba - woba,
    })
  }
  dumbbells.sort((a, b) => b.gap - a.gap)

  // 2. Approach 2x2 Quadrant (BB% vs Barrel% or ISO)
  const barrelById = new Map<number, number>()
  for (const r of (contactRes.data ?? []) as { batter_id: number; n_bbe: number | string | null; barrel: number | string | null }[]) {
    const nBbe = Number(r.n_bbe ?? 0)
    const barrel = Number(r.barrel ?? 0)
    if (nBbe >= 30) {
      barrelById.set(Number(r.batter_id), (barrel / nBbe) * 100)
    }
  }
  const hasBarrels = regulars.filter(h => barrelById.has(h.id)).length >= 4
  const powerMode: 'barrel' | 'iso' = hasBarrels ? 'barrel' : 'iso'

  const approach: ApproachDot[] = regulars
    .filter(h => h.pa >= 80)
    .map(h => {
      const bbPct = h.pa > 0 ? (h.bb / h.pa) * 100 : 0
      const kPct = h.pa > 0 ? (h.so / h.pa) * 100 : 0
      const powerVal =
        powerMode === 'barrel'
          ? barrelById.get(h.id) ?? 0
          : (h.iso ?? 0) * 1000
      return {
        id: h.id,
        name: h.name,
        pos: h.pos,
        pa: h.pa,
        bbPct: Math.round(bbPct * 10) / 10,
        kPct: Math.round(kPct * 10) / 10,
        powerVal: Math.round(powerVal * 10) / 10,
        powerMode,
      }
    })
    .filter(d => (powerMode === 'barrel' ? barrelById.has(d.id) : true))
    .slice(0, 12)

  // 3. Pitch-Type Matchups (PA-weighted team xwOBA & Whiff% vs pitch type)
  const ptTotals = new Map<string, { pa: number; xwSum: number; whiffSum: number; whiffPa: number }>()
  for (const row of pitchSplits.rows.values()) {
    for (const [code, stat] of Object.entries(row.byPitch)) {
      if (!MAIN_PITCHES.includes(code) || stat.pa <= 0 || stat.xwoba == null) continue
      const cur = ptTotals.get(code) ?? { pa: 0, xwSum: 0, whiffSum: 0, whiffPa: 0 }
      cur.pa += stat.pa
      cur.xwSum += stat.xwoba * stat.pa
      if (stat.whiff != null) {
        cur.whiffSum += stat.whiff * stat.pa
        cur.whiffPa += stat.pa
      }
      ptTotals.set(code, cur)
    }
  }

  const pitchTypes: PitchMatchupRow[] = [...ptTotals.entries()]
    .filter(([, t]) => t.pa >= 40)
    .map(([code, t]) => {
      const xwoba = t.xwSum / t.pa
      return {
        code,
        name: PITCH_NAMES[code] ?? code,
        pa: t.pa,
        xwoba,
        delta: xwoba - MLB_AVG_XWOBA,
        whiffPct: t.whiffPa > 0 ? t.whiffSum / t.whiffPa : null,
      }
    })
    .sort((a, b) => b.delta - a.delta)

  return {
    dumbbells: dumbbells.slice(0, 10),
    approach,
    powerMode,
    counts: sit?.counts ?? [],
    pitchTypes,
  }
}
