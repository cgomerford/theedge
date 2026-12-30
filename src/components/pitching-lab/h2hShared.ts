// src/components/pitching-lab/h2hShared.ts
//
// Shared shapes and maths for the H2H views (network, clubs, bead strings). Everything is a sum of the compact matchup rows MatchupLab
// already loads (/api/mlb/pitch-log?summary=matchups: one row per game and opponent). Nothing is estimated.

import { C } from '@/components/team/ui'
import { MIN_SAMPLE } from '@/lib/min-sample'
import { merge, metric, type Agg } from '@/lib/zone-stats'
import { MLB_TEAMS } from '@/lib/teams'

/** One opponent's meetings in one game. */
export type H2HGame = { g: number; d: string; agg: Agg; k: number; bb: number; hr: number; team: number | null; side: 'L' | 'R' | null }
export type H2HOpp = { id: number; name: string; games: H2HGame[] }
export type H2HMetric = 'xw' | 'k' | 'avg'
export type Tone = 'good' | 'bad' | 'even' | 'thin'

export type Line = { agg: Agg; pa: number; k: number; bb: number; hr: number; games: number; xw: number | null; kp: number | null; avg: number | null }
export function lineOf(gs: H2HGame[]): Line {
  const agg = merge(gs.map(g => g.agg)), pa = agg.den
  const k = gs.reduce((s, g) => s + g.k, 0)
  return { agg, pa, k, bb: gs.reduce((s, g) => s + g.bb, 0), hr: gs.reduce((s, g) => s + g.hr, 0), games: gs.length,
    xw: metric(agg, 'xwoba', 0).v, kp: pa ? k / pa : null, avg: agg.ab ? agg.hits / agg.ab : null }
}
export const valueOf = (l: Line, m: H2HMetric) => (m === 'xw' ? l.xw : m === 'k' ? l.kp : l.avg)
export const METRIC_LABEL: Record<H2HMetric, string> = { xw: 'xwOBA', k: 'K%', avg: 'AVG' }
const EVEN: Record<H2HMetric, number> = { xw: 0.015, k: 0.02, avg: 0.015 }

/**
 * An opponent's line against the subject's usual (his line over every meeting in the range). For a pitcher, a lower xwOBA / AVG or a higher
 * K% is "good" (he did better than his usual); for a hitter it is the other way round. Under the H2H floor it is "thin", never called.
 */
export function toneOf(l: Line, usual: Line, m: H2HMetric, role: 'pitcher' | 'batter'): Tone {
  const v = valueOf(l, m), u = valueOf(usual, m)
  if (l.pa < MIN_SAMPLE.h2hPA || v == null || u == null) return 'thin'
  const d = v - u
  if (Math.abs(d) < EVEN[m]) return 'even'
  const pitcherBetter = m === 'k' ? d > 0 : d < 0
  return (role === 'pitcher' ? pitcherBetter : !pitcherBetter) ? 'good' : 'bad'
}
export const TONE_COLOR: Record<Tone, string> = { good: C.orange, bad: C.blue, even: C.stone, thin: C.lineStrong }
export const mixc = (c: string, op: number) => `color-mix(in srgb, ${c} ${Math.round(op * 100)}%, ${C.card})`

/** Bead outcomes, worked out from a game's counts: the order inside one game is not kept in the compact rows. */
export type Bead = 'K' | 'O' | 'BB' | 'H' | 'HR' | 'X'
export const BEAD: Record<Bead, { label: string; color: string }> = {
  K: { label: 'Strikeout', color: C.orange }, O: { label: 'Out in play', color: mixc(C.orange, 0.45) },
  BB: { label: 'Walk', color: mixc(C.blue, 0.45) }, H: { label: 'Hit', color: C.blue }, HR: { label: 'Home run', color: C.blueText },
  X: { label: 'Other (hit by pitch, sacrifice)', color: C.stone },
}
export function beadsOf(g: H2HGame): Bead[] {
  const a = g.agg, hits = a.hits, outs = Math.max(0, a.ab - hits - g.k), other = Math.max(0, a.den - a.ab - g.bb)
  return [...Array(g.k).fill('K'), ...Array(outs).fill('O'), ...Array(g.bb).fill('BB'), ...Array(Math.max(0, hits - g.hr)).fill('H'), ...Array(g.hr).fill('HR'), ...Array(other).fill('X')]
}
export const f3 = (v: number | null) => (v == null ? '—' : v.toFixed(3).replace(/^0\./, '.'))
export const pc = (v: number | null) => (v == null ? '—' : `${Math.round(v * 100)}%`)
export const fmtM = (m: H2HMetric, v: number | null) => (m === 'k' ? pc(v) : f3(v))
/** The club an opponent played for in most of the given games (by PA), or null. */
export function mainClub(gs: H2HGame[]): number | null {
  const m = new Map<number, number>()
  for (const g of gs) if (g.team != null) m.set(g.team, (m.get(g.team) ?? 0) + g.agg.den)
  return m.size ? [...m.entries()].sort((a, b) => b[1] - a[1])[0][0] : null
}
export function mainSide(gs: H2HGame[]): 'L' | 'R' | null {
  let l = 0, r = 0
  for (const g of gs) { if (g.side === 'L') l += g.agg.den; else if (g.side === 'R') r += g.agg.den }
  return l === 0 && r === 0 ? null : l >= r ? 'L' : 'R'
}

/** The 30 clubs in division order (AL East … NL West), for the club rail and tables. */
export const DIVS = (['AL', 'NL'] as const).flatMap(l => (['East', 'Central', 'West'] as const).map(d => ({ label: `${l} ${d}`, teams: MLB_TEAMS.filter(t => t.league === l && t.division === d) })))
/** Per-club lines (the club the opponent played for in each game). */
export function clubLines(opps: H2HOpp[]): Map<number, Line> {
  const m = new Map<number, H2HGame[]>()
  for (const o of opps) for (const g of o.games) if (g.team != null) { if (!m.has(g.team)) m.set(g.team, []); m.get(g.team)!.push(g) }
  return new Map([...m].map(([t, gs]) => [t, lineOf(gs)]))
}
export const slgOfLine = (l: Line) => (l.agg.ab ? l.agg.bases / l.agg.ab : null)
export const toneWord = (t: Tone) => (t === 'thin' ? 'too few to read' : t === 'good' ? 'better than his usual' : t === 'bad' ? 'worse than his usual' : 'about his usual')
