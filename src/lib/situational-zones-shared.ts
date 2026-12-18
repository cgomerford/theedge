// src/lib/situational-zones-shared.ts
// Client-safe constants, types, and pure roll-up helpers shared by
// pitcher-situational-zones.ts, batter-situational-zones.ts, and HotZoneOverlay components.

import type { Cell } from '@/components/pitching-lab/ZoneGrid'

export type Situation = 'first_pitch' | 'even' | '2strike' | '3ball'
export const SITUATIONS: Situation[] = ['first_pitch', 'even', '2strike', '3ball']
export const SITUATION_LABELS: Record<Situation, string> = {
  first_pitch: 'First pitch',
  even: 'Even count',
  '2strike': '2-strike',
  '3ball': '3-ball',
}

export type Split = 'all' | 'vs_lhb' | 'vs_rhb'

export type BaseState = 'empty' | 'man_on_1st' | 'man_on_2nd' | 'man_on_3rd' | '1st_2nd' | '1st_3rd' | '2nd_3rd' | 'loaded'
export const BASE_STATES: BaseState[] = ['empty', 'man_on_1st', 'man_on_2nd', 'man_on_3rd', '1st_2nd', '1st_3rd', '2nd_3rd', 'loaded']
export const BASE_STATE_LABELS: Record<BaseState, string> = {
  empty: 'Bases empty',
  man_on_1st: 'Man on 1st',
  man_on_2nd: 'Man on 2nd',
  man_on_3rd: 'Man on 3rd',
  '1st_2nd': '1st & 2nd',
  '1st_3rd': '1st & 3rd',
  '2nd_3rd': '2nd & 3rd',
  loaded: 'Bases loaded',
}
export const RISP_STATES: BaseState[] = ['man_on_2nd', 'man_on_3rd', '1st_2nd', '1st_3rd', '2nd_3rd', 'loaded']

export type ExactCount = '0-0' | '1-0' | '0-1' | '1-1' | '2-0' | '0-2' | '2-1' | '1-2' | '3-0' | '3-1' | '2-2' | '3-2'
export const EXACT_COUNTS: ExactCount[] = ['0-0', '1-0', '0-1', '1-1', '2-0', '0-2', '2-1', '1-2', '3-0', '3-1', '2-2', '3-2']

export const SITUATION_TO_COUNTS: Record<Situation, ExactCount[]> = {
  first_pitch: ['0-0'],
  even: ['1-0', '0-1', '1-1', '2-0', '2-1'],
  '2strike': ['0-2', '1-2', '2-2', '3-2'],
  '3ball': ['3-0', '3-1'],
}

export type FineEntry = {
  pitchType: string; zone: string; count: ExactCount; baseState: BaseState; stand: 'L' | 'R' | ''
  pitches: number; swings: number; whiffs: number; ab: number; hits: number; totalBases: number
  battedBalls: number; hardHit: number; wobaSum: number; wobaCount: number; rvSum: number; rvCount: number
}

export type PitcherSituationalZones = {
  pitcherId: number
  season: number
  totalPitches: number
  pitchNames: Record<string, string>
  bySituation: Record<Situation, Record<Split, Record<string, Cell>>>
  byPitchSituation: Record<Situation, Record<string, Record<string, Cell>>>
  fine: FineEntry[]
}

type Accum = {
  pitches: number; swings: number; whiffs: number
  ab: number; hits: number; totalBases: number
  battedBalls: number; hardHit: number
  wobaSum: number; wobaCount: number
  rvSum: number; rvCount: number
}

function freshAccum(): Accum {
  return { pitches: 0, swings: 0, whiffs: 0, ab: 0, hits: 0, totalBases: 0, battedBalls: 0, hardHit: 0, wobaSum: 0, wobaCount: 0, rvSum: 0, rvCount: 0 }
}

export function reduceCell(a: Accum): Cell {
  return {
    pitches: a.pitches,
    swings: a.swings,
    whiffs: a.whiffs,
    ab: a.ab,
    batted_balls: a.battedBalls,
    usage_pct: 0,
    ba_against: a.ab > 0 ? Math.round((a.hits / a.ab) * 1000) / 1000 : null,
    slg_against: a.ab > 0 ? Math.round((a.totalBases / a.ab) * 1000) / 1000 : null,
    whiff_pct: a.swings > 0 ? Math.round((a.whiffs / a.swings) * 1000) / 10 : null,
    hard_hit_pct: a.battedBalls > 0 ? Math.round((a.hardHit / a.battedBalls) * 1000) / 10 : null,
    woba_against: a.wobaCount > 0 ? Math.round((a.wobaSum / a.wobaCount) * 1000) / 1000 : null,
    run_value_per_100: a.rvCount > 0 ? Math.round((a.rvSum / a.rvCount) * 1000) / 10 : null,
  } as Cell
}

function addInto(a: Accum, f: FineEntry) {
  a.pitches += f.pitches; a.swings += f.swings; a.whiffs += f.whiffs; a.ab += f.ab
  a.hits += f.hits; a.totalBases += f.totalBases; a.battedBalls += f.battedBalls; a.hardHit += f.hardHit
  a.wobaSum += f.wobaSum; a.wobaCount += f.wobaCount; a.rvSum += f.rvSum; a.rvCount += f.rvCount
}

function matchesFilter(
  f: FineEntry,
  opts: { counts?: ExactCount[] | 'any'; baseStates?: BaseState[] | 'any'; split?: Split },
): boolean {
  if (opts.counts && opts.counts !== 'any' && !opts.counts.includes(f.count)) return false
  if (opts.baseStates && opts.baseStates !== 'any' && !opts.baseStates.includes(f.baseState)) return false
  const split = opts.split ?? 'all'
  if (split === 'vs_lhb' && f.stand !== 'L') return false
  if (split === 'vs_rhb' && f.stand !== 'R') return false
  return true
}

export function rollUpZones(
  fine: FineEntry[],
  opts: { counts?: ExactCount[] | 'any'; baseStates?: BaseState[] | 'any'; split?: Split },
): Record<string, Cell> {
  const zoneAccum = new Map<string, Accum>()
  let grandTotal = 0
  for (const f of fine) {
    if (!matchesFilter(f, opts)) continue
    if (!zoneAccum.has(f.zone)) zoneAccum.set(f.zone, freshAccum())
    addInto(zoneAccum.get(f.zone)!, f)
    grandTotal += f.pitches
  }
  const out: Record<string, Cell> = {}
  for (const [zone, accum] of zoneAccum) {
    const cell = reduceCell(accum)
    ;(cell as { usage_pct: number }).usage_pct = grandTotal > 0 ? Math.round((accum.pitches / grandTotal) * 1000) / 10 : 0
    out[zone] = cell
  }
  return out
}

export function rollUpByPitchZones(
  fine: FineEntry[],
  opts: { counts?: ExactCount[] | 'any'; baseStates?: BaseState[] | 'any'; split?: Split },
): Record<string, Record<string, Cell>> {
  const byPitch = new Map<string, Map<string, Accum>>()
  const pitchTotal = new Map<string, number>()
  for (const f of fine) {
    if (!matchesFilter(f, opts)) continue
    if (!byPitch.has(f.pitchType)) byPitch.set(f.pitchType, new Map())
    const zm = byPitch.get(f.pitchType)!
    if (!zm.has(f.zone)) zm.set(f.zone, freshAccum())
    addInto(zm.get(f.zone)!, f)
    pitchTotal.set(f.pitchType, (pitchTotal.get(f.pitchType) ?? 0) + f.pitches)
  }
  const out: Record<string, Record<string, Cell>> = {}
  for (const [pitchType, zm] of byPitch) {
    const total = pitchTotal.get(pitchType) ?? 0
    const zones: Record<string, Cell> = {}
    for (const [zone, accum] of zm) {
      const cell = reduceCell(accum)
      ;(cell as { usage_pct: number }).usage_pct = total > 0 ? Math.round((accum.pitches / total) * 1000) / 10 : 0
      zones[zone] = cell
    }
    out[pitchType] = zones
  }
  return out
}
