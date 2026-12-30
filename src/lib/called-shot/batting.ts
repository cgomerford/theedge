// src/lib/called-shot/batting.ts
//
// The rules of batting in Called Shot: guess what kind of pitch is coming, then swing or let it go.
// Pure functions. games/called-shot/build.mjs packs this same file into the game, so a score is only ever worked out in one way.

import { KIND, countMix, type AtBat, type Game } from './rules'

/** Parked on 2026-12-26: for now Called Shot is only about calling the pitches. While this is false the batting page and its route are closed and nothing links to them.
 *  To bring it back: set it to true, and put components/called-shot/OpeningBat.tsx on a page. */
export const BATTING: boolean = false

export type Level = 'easy' | 'medium' | 'hard'
/** ms: flight time is this divided by the pitch's mph. k: how much wider than real the timing window is. */
export const LEVELS: Record<Level, { name: string; ms: number; k: number; say: string }> = {
  easy: { name: 'Easy', ms: 72000, k: 1.45, say: 'He follows the numbers. Slower pitches.' },
  medium: { name: 'Medium', ms: 54000, k: 1.15, say: 'The numbers are right about half the time.' },
  hard: { name: 'Hard', ms: 39500, k: 1, say: 'He goes against the numbers. Real speed.' },
}
export const isLevel = (s: unknown): s is Level => s === 'easy' || s === 'medium' || s === 'hard'

export type Kind = 'fastballs' | 'breaking balls' | 'slower pitches'
export const KINDS: Kind[] = ['fastballs', 'breaking balls', 'slower pitches']
export const KIND_NAME: Record<Kind, string> = { fastballs: 'Fastball', 'breaking balls': 'Breaking ball', 'slower pitches': 'Off-speed' }
export const isKind = (s: unknown): s is Kind => KINDS.includes(s as Kind)

/** How often he throws each kind of pitch in this count, in whole percent. Kinds he doesn't throw are left out. */
export function kindShares(g: Game, side: string, b: number, k: number): { n: number; list: [Kind, number][] } {
  const m = countMix(g, side, b, k), o: Record<string, number> = {}
  for (const [t, c] of m.list) o[KIND[t]] = (o[KIND[t]] || 0) + c
  return { n: m.n, list: KINDS.filter(x => g.types.some(t => KIND[t] === x)).map(x => [x, m.n ? Math.round(100 * (o[x] || 0) / m.n) : 0]) }
}

/** A strike? If he let it go, the umpire's real call stands. If he swung, it comes down to where the pitch was: the zone plus a ball's width. */
export function inZone(p: { x: number; z: number; top: number; bot: number; d: string }): boolean {
  if (p.d === 'called_strike') return true
  if (/^(blocked_)?ball$/.test(p.d)) return false
  return Math.abs(p.x) <= .83 + .12 && p.z <= p.top + .12 && p.z >= p.bot - .12
}

/** Milliseconds early or late, measured against a window that is wider on easier levels and when the guess was right */
export const windowOf = (level: Level, right: boolean) => LEVELS[level].k * (right ? 1.2 : 1)
export const contactOf = (err: number, w: number): 'miss' | 'foul' | 'hit' => { const a = Math.abs(err) / w; return a > 125 ? 'miss' : a > 78 ? 'foul' : 'hit' }
export const onTime = (err: number, w: number) => Math.abs(err) <= 30 * w

export type BatScore = { right: boolean; z: boolean; swing: boolean; gp: number; eye: number; pts: number }
/** Out of 100: 50 for the guess, up to 50 for the swing. err is null when the pitch was let go. */
export function batScore(p: { t: string; x: number; z: number; top: number; bot: number; d: string }, guess: Kind, err: number | null, level: Level): BatScore {
  const right = KIND[p.t] === guess, z = inZone(p), swing = err !== null, gp = right ? 50 : 0
  let eye = 0
  if (err === null) eye = z ? 0 : 50
  else if (z) { const w = windowOf(level, right), c = contactOf(err, w); eye = c === 'miss' ? 10 : c === 'foul' ? 25 : onTime(err, w) ? 50 : 40 }
  return { right, z, swing, gp, eye, pts: gp + eye }
}

/** Which level an at-bat belongs to: how often his most common kind of pitch in each count is what he really threw. null = between levels, or too short or long to use. */
export function levelOfAtBat(g: Game, a: AtBat): Level | null {
  if (a.p.length < 3 || a.p.length > 6) return null
  let ok = 0
  for (const r of a.p) {
    if (!r || !r[0] || !KIND[r[0]]) return null
    const top = [...kindShares(g, a.s, r[7]!, r[8]!).list].sort((x, y) => y[1] - x[1])[0]
    if (top && top[0] === KIND[r[0]]) ok++
  }
  const s = ok / a.p.length
  return s >= .75 ? 'easy' : s >= .45 && s <= .67 ? 'medium' : s <= .34 ? 'hard' : null
}
