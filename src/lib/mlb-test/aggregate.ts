// src/lib/mlb-test/aggregate.ts
//
// Pure calculations for The MLB test: given one player's minor-league plate appearances (src/lib/mlb-test/data.ts reads them from milb_pa) and each opponent's major-league tier
// (player_mlb_outcome), work out his line against each tier, in major-league situations, and by how many times he had seen the pitcher. No I/O, so it is tested directly.
// Every rate is recomputed from counts (never averaged), and carries the plate appearances behind it. A rate with no plate appearances is null, never zero.

import { MLB_LEVEL, TIERS, TIER_SCORE, type Tier } from '@/lib/mlb-test/config'

export type PaRow = {
  game_pk: number; at_bat_number: number; game_date: string; season: number; level: string
  batter_id: number; pitcher_id: number; event_type: string; is_ab: boolean; is_hit: boolean
  balls: number | null; strikes: number | null; outs: number | null; inning: number | null; on_1b: boolean; on_2b: boolean; on_3b: boolean
  /** pitches in the plate appearance (null until the column is filled for that row) */
  pitches?: number | null
}
export type Outcome = { player_id: number; full_name: string | null; tier: Tier; mlb_sample: number; mlb_ip: number | null; mlb_rel_ops: number | null; debut_date: string | null }

/** `pitches` is the total over the plate appearances that have a count, and `pitchPa` how many those are, so pitches per plate appearance is never diluted by rows with no count. */
export type Line = { pa: number; ab: number; h: number; hr: number; bb: number; hbp: number; k: number; tb: number; sf: number; pitches: number; pitchPa: number }
export type Rates = Line & { avg: number | null; obp: number | null; slg: number | null; ops: number | null; kPct: number | null; bbPct: number | null; pitchesPerPa: number | null }

const TB: Record<string, number> = { single: 1, double: 2, triple: 3, home_run: 4 }
const WALK = new Set(['walk', 'intent_walk'])
const STRIKEOUT = new Set(['strikeout', 'strikeout_double_play'])
const SAC_FLY = new Set(['sac_fly', 'sac_fly_double_play'])

export const emptyLine = (): Line => ({ pa: 0, ab: 0, h: 0, hr: 0, bb: 0, hbp: 0, k: 0, tb: 0, sf: 0, pitches: 0, pitchPa: 0 })

export function addPa(l: Line, r: PaRow): Line {
  l.pa++
  if (r.is_ab) l.ab++
  if (r.is_hit) l.h++
  if (r.event_type === 'home_run') l.hr++
  if (WALK.has(r.event_type)) l.bb++
  if (r.event_type === 'hit_by_pitch') l.hbp++
  if (STRIKEOUT.has(r.event_type)) l.k++
  if (SAC_FLY.has(r.event_type)) l.sf++
  l.tb += TB[r.event_type] ?? 0
  if (r.pitches != null) { l.pitches += r.pitches; l.pitchPa++ }
  return l
}

export function rates(l: Line): Rates {
  const obpDen = l.ab + l.bb + l.hbp + l.sf
  const avg = l.ab > 0 ? l.h / l.ab : null
  const obp = obpDen > 0 ? (l.h + l.bb + l.hbp) / obpDen : null
  const slg = l.ab > 0 ? l.tb / l.ab : null
  return { ...l, avg, obp, slg, ops: obp != null && slg != null ? obp + slg : null, kPct: l.pa > 0 ? l.k / l.pa : null, bbPct: l.pa > 0 ? l.bb / l.pa : null, pitchesPerPa: l.pitchPa > 0 ? l.pitches / l.pitchPa : null }
}

export const lineOf = (rows: PaRow[]): Rates => rates(rows.reduce(addPa, emptyLine()))

/** The opponent in a row: the pitcher when the subject batted, the batter when the subject pitched. */
export const opponentOf = (r: PaRow, role: 'bat' | 'pitch'): number => (role === 'bat' ? r.pitcher_id : r.batter_id)

export type TierRow = { tier: Tier; opponents: number; rates: Rates }

/** His line against each tier of opponent. `unknown` opponents (not yet in player_mlb_outcome) are counted as not reached and reported separately in `unknown` so nothing is hidden. */
export function byTier(rows: PaRow[], role: 'bat' | 'pitch', outcomes: Map<number, Outcome>): { tiers: TierRow[]; unknown: number } {
  const lines = new Map<Tier, Line>(TIERS.map(t => [t, emptyLine()]))
  const opp = new Map<Tier, Set<number>>(TIERS.map(t => [t, new Set()]))
  let unknown = 0
  for (const r of rows) {
    const id = opponentOf(r, role)
    const o = outcomes.get(id)
    if (!o) unknown++
    const t: Tier = o?.tier ?? 'not_reached'
    addPa(lines.get(t)!, r)
    opp.get(t)!.add(id)
  }
  return { tiers: TIERS.map(t => ({ tier: t, opponents: opp.get(t)!.size, rates: rates(lines.get(t)!) })), unknown }
}

/** Plate appearances against major-league-level opponents (regular, established, star) and against everyone else. */
export function mlbLevelSplit(rows: PaRow[], role: 'bat' | 'pitch', outcomes: Map<number, Outcome>): { mlb: Rates; other: Rates; all: Rates } {
  const mlb: PaRow[] = [], other: PaRow[] = []
  for (const r of rows) (MLB_LEVEL.includes(outcomes.get(opponentOf(r, role))?.tier ?? 'not_reached') ? mlb : other).push(r)
  return { mlb: lineOf(mlb), other: lineOf(other), all: lineOf(rows) }
}

/** "held" / "fell away" / "better" for a rate against major-league-level opposition beside his overall rate. null when either has too small a sample (the caller passes the minimum). */
export function verdict(mlbObp: number | null, overallObp: number | null, mlbPa: number, minPa: number, held: number, fell: number, higherIsBetter = true): 'held' | 'fell away' | 'better' | null {
  if (mlbObp == null || overallObp == null || mlbPa < minPa) return null
  const d = higherIsBetter ? mlbObp - overallObp : overallObp - mlbObp
  return d >= held * -1 && d <= held ? 'held' : d > held ? 'better' : d < -fell ? 'fell away' : 'held'
}

/** Average opponent tier (0 to 4) over his plate appearances, and the share of them against major-league-level opponents. */
export function opponentIndex(rows: PaRow[], role: 'bat' | 'pitch', outcomes: Map<number, Outcome>): { index: number | null; mlbShare: number | null } {
  if (!rows.length) return { index: null, mlbShare: null }
  let s = 0, m = 0
  for (const r of rows) {
    const t = outcomes.get(opponentOf(r, role))?.tier ?? 'not_reached'
    s += TIER_SCORE[t]
    if (MLB_LEVEL.includes(t)) m++
  }
  return { index: s / rows.length, mlbShare: m / rows.length }
}

export type Situation = { key: string; label: string; test: (r: PaRow) => boolean }
export const SITUATIONS: Situation[] = [
  { key: 'risp', label: 'Runners in scoring position', test: r => r.on_2b || r.on_3b },
  { key: 'two_outs', label: 'Two outs', test: r => r.outs === 2 },
  { key: 'late', label: '7th inning or later', test: r => (r.inning ?? 0) >= 7 },
  { key: 'two_strikes', label: 'Two strikes', test: r => r.strikes === 2 },
  { key: 'full', label: 'Full count', test: r => r.balls === 3 && r.strikes === 2 },
]

export type SituationRow = { key: string; label: string; mlb: Rates; other: Rates }
/** Each situation read twice: against major-league-level opponents and against everyone else, so "late and close against real pitching" is not blurred with the rest. */
export function bySituation(rows: PaRow[], role: 'bat' | 'pitch', outcomes: Map<number, Outcome>): SituationRow[] {
  return SITUATIONS.map(s => {
    const { mlb, other } = mlbLevelSplit(rows.filter(s.test), role, outcomes)
    return { key: s.key, label: s.label, mlb, other }
  })
}

/** By how many times he had faced that opponent earlier in the same season: the first meeting, the second, the third or later. */
export function byMeeting(rows: PaRow[], role: 'bat' | 'pitch'): { label: string; rates: Rates }[] {
  const seen = new Map<string, number>()
  const groups: PaRow[][] = [[], [], []]
  for (const r of [...rows].sort((a, b) => a.game_date.localeCompare(b.game_date) || a.game_pk - b.game_pk || a.at_bat_number - b.at_bat_number)) {
    const k = `${opponentOf(r, role)}|${r.season}`
    const n = (seen.get(k) ?? 0) + 1
    seen.set(k, n)
    groups[Math.min(n, 3) - 1].push(r)
  }
  return ['First meeting', 'Second meeting', 'Third meeting or later'].map((label, i) => ({ label, rates: lineOf(groups[i]) }))
}

export type Opponent = { id: number; name: string; tier: Tier; mlbSample: number; mlbIp: number | null; relOps: number | null; rates: Rates }
/** The most accomplished major leaguers he has faced (established and star first, then by their major-league sample), with his line against each. */
export function notableOpponents(rows: PaRow[], role: 'bat' | 'pitch', outcomes: Map<number, Outcome>, limit = 10): Opponent[] {
  const by = new Map<number, PaRow[]>()
  for (const r of rows) {
    const id = opponentOf(r, role)
    const o = outcomes.get(id)
    if (!o || !(o.tier === 'star' || o.tier === 'established')) continue
    by.set(id, [...(by.get(id) ?? []), r])
  }
  return [...by.entries()]
    .map(([id, rs]) => { const o = outcomes.get(id)!; return { id, name: o.full_name ?? String(id), tier: o.tier, mlbSample: o.mlb_sample, mlbIp: o.mlb_ip, relOps: o.mlb_rel_ops, rates: lineOf(rs) } })
    .sort((a, b) => (b.tier === 'star' ? 1 : 0) - (a.tier === 'star' ? 1 : 0) || b.mlbSample - a.mlbSample)
    .slice(0, limit)
}

export type OppRow = { id: number; name: string; tier: Tier | 'unknown'; mlbSample: number; mlbIp: number | null; relOps: number | null; levels: string[]; rates: Rates }
const TIER_RANK: Record<string, number> = { star: 5, established: 4, regular: 3, brief: 2, not_reached: 1, unknown: 0 }
/** Everyone he has faced: each opponent with his own major-league record (if loaded), the levels they met at, and the line between them. Best major-league record first, then most plate appearances. */
export function opponentList(rows: PaRow[], role: 'bat' | 'pitch', outcomes: Map<number, Outcome>): OppRow[] {
  const by = new Map<number, PaRow[]>()
  for (const r of rows) { const id = opponentOf(r, role); const a = by.get(id); if (a) a.push(r); else by.set(id, [r]) }
  return [...by.entries()].map(([id, rs]) => {
    const o = outcomes.get(id)
    return { id, name: o?.full_name ?? `Player ${id}`, tier: o?.tier ?? 'unknown', mlbSample: o?.mlb_sample ?? 0, mlbIp: o?.mlb_ip ?? null, relOps: o?.mlb_rel_ops ?? null, levels: [...new Set(rs.map(x => x.level))].sort(), rates: lineOf(rs) } as OppRow
  }).sort((a, b) => TIER_RANK[b.tier] - TIER_RANK[a.tier] || b.rates.pa - a.rates.pa || a.id - b.id)
}

/** His last `n` plate appearances before a date (his call-up), oldest first: the stretch to set beside his first `n` in the majors, so the two samples are the same size. */
export function lastBefore(rows: PaRow[], date: string | null, n: number): PaRow[] {
  const before = rows.filter(r => !date || r.game_date < date).sort((a, b) => a.game_date.localeCompare(b.game_date) || a.game_pk - b.game_pk || a.at_bat_number - b.at_bat_number)
  return n > 0 ? before.slice(-n) : []
}

export type RollPoint = { i: number; date: string; level: string; obp: number | null; pa: number }
/** Rolling on-base percentage across his whole minor-league career, one point every `step` plate appearances over the last `window`, with the level he was at. Starts once a full window exists. */
export function rolling(rows: PaRow[], window = 75, step = 10): RollPoint[] {
  const sorted = [...rows].sort((a, b) => a.game_date.localeCompare(b.game_date) || a.game_pk - b.game_pk || a.at_bat_number - b.at_bat_number)
  const out: RollPoint[] = []
  for (let end = window; end <= sorted.length; end += step) {
    const w = sorted.slice(end - window, end)
    out.push({ i: end, date: sorted[end - 1].game_date, level: sorted[end - 1].level, obp: lineOf(w).obp, pa: window })
  }
  return out
}
