// src/lib/sequencing-lab/game-engine.ts
//
// The rules of the Sequencing Lab's at-bat game, with no React and no server code (unit-tested in game-engine.test.ts).
//
// Call the game: you call a pitch type and a 17-zone. Its result is drawn from what happened to real pitches of that type in that zone, in that
// count, for this pitcher hand and hitter side (the deck, src/lib/sequencing-lab/game.ts). A thin cell widens step by step (same count → same
// strike state → any count → the pitch type anywhere), and every draw reports the level it used and its sample. For a hitter or hitter group, his
// own pitches are blended in by reliability, R(n) = n / (n + M) (CLAUDE.md §10.4): pBlend = R · pHis + (1 − R) · pLeague, and both are shown.
// Guess the pitch: a real at-bat replays; you guess each pitch's type and zone and score points for getting them right.
// Points describe how a called at-bat turned out. They are a game score, never a forecast of a real game.

import { LAYOUT, ZONES17, type Zone17 } from '@/lib/pitching-lab/zones17'
import type { Deck, DeckCell, InPlayCell } from './game'

export type Outcome = 'B' | 'C' | 'W' | 'F' | 'XH' | 'XO' | 'HP'
export const OUTCOMES: Outcome[] = ['B', 'C', 'W', 'F', 'XH', 'XO', 'HP']
export const OUTCOME_LABEL: Record<Outcome, string> = { B: 'Ball', C: 'Called strike', W: 'Swinging strike', F: 'Foul', XH: 'In play, a hit', XO: 'In play, an out', HP: 'Hit by pitch' }
const IDX: Record<Outcome, number> = { B: 5, C: 6, W: 7, F: 8, XH: 9, XO: 10, HP: 11 }
export const MIN_CELL = 25        // pitches a level needs before it is used on its own
export const M_PITCH = 60         // stabilisation constant for a hitter's own pitch outcomes (pitches)
export const M_INPLAY = 25        // and for his own balls-in-play results (balls in play)
export const HITS = new Set(['single', 'double', 'triple', 'home_run'])

export type Count = { balls: number; strikes: number }
export type Level = 'count' | 'strikes' | 'any count' | 'type anywhere'
export const LEVEL_TEXT: Record<Level, string> = {
  count: 'this exact count', strikes: 'the same strike count (any balls)', 'any count': 'every count', 'type anywhere': 'this pitch type in any zone and count',
}
export type Draw = {
  probs: Record<Outcome, number>
  league: { n: number; level: Level; probs: Record<Outcome, number> }
  scope: { n: number; R: number; probs: Record<Outcome, number> } | null
}

const zeroProbs = (): Record<Outcome, number> => ({ B: 0, C: 0, W: 0, F: 0, XH: 0, XO: 0, HP: 0 })

function sumCells(cells: DeckCell[]): { n: number; c: Record<Outcome, number> } {
  const c = zeroProbs()
  let n = 0
  for (const x of cells) for (const o of OUTCOMES) { const v = Number(x[IDX[o]]); c[o] += v; n += v }
  return { n, c }
}
const norm = (s: { n: number; c: Record<Outcome, number> }) => { const p = zeroProbs(); if (s.n) for (const o of OUTCOMES) p[o] = s.c[o] / s.n; return p }

/** The cells of a deck for one pitch at a widening level. */
function at(deck: Deck, k: Count, type: string, zone: string, level: Level): DeckCell[] {
  return deck.cells.filter(x => x[2] === type && (level === 'type anywhere' || x[3] === zone)
    && (level === 'count' ? x[0] === k.balls && x[1] === k.strikes : level === 'strikes' ? (x[1] === 2) === (k.strikes === 2) : level === 'type anywhere' ? (x[1] === 2) === (k.strikes === 2) : true))
}

/** What happened to real pitches like this one, at the first level with MIN_CELL pitches, blended with the hitter's own when there is a scope. */
export function drawFor(league: Deck, scope: Deck | null, k: Count, type: string, zone: string): Draw {
  let lv: Level = 'count', s = sumCells(at(league, k, type, zone, 'count'))
  for (const l of ['strikes', 'any count', 'type anywhere'] as Level[]) {
    if (s.n >= MIN_CELL) break
    lv = l; s = sumCells(at(league, k, type, zone, l))
  }
  const pL = norm(s)
  let sc: Draw['scope'] = null, probs = pL
  if (scope) {
    const h = sumCells(at(scope, k, type, zone, 'strikes'))
    const R = h.n / (h.n + M_PITCH)
    const pH = norm(h)
    sc = { n: h.n, R, probs: pH }
    if (h.n > 0) { probs = zeroProbs(); for (const o of OUTCOMES) probs[o] = R * pH[o] + (1 - R) * pL[o] }
  }
  return { probs, league: { n: s.n, level: lv, probs: pL }, scope: sc }
}

/** How a ball in play ended (a hit or an out, already drawn), from real balls in play of this type and zone; widens when thin. */
export function inplayFor(league: Deck, scope: Deck | null, type: string, zone: string, hit: boolean): { probs: Record<string, number>; n: number; hisN: number; R: number } {
  const keep = (x: InPlayCell) => HITS.has(x[2]) === hit
  const tally = (cells: InPlayCell[]) => { const m: Record<string, number> = {}; let n = 0; for (const x of cells) if (keep(x)) { m[x[2]] = (m[x[2]] ?? 0) + x[3]; n += x[3] } return { m, n } }
  let L = tally(league.inplay.filter(x => x[0] === type && x[1] === zone))
  if (L.n < 20) L = tally(league.inplay.filter(x => x[0] === type))
  if (L.n < 20) L = tally(league.inplay)
  const H = scope ? tally(scope.inplay.filter(x => x[0] === type)) : { m: {}, n: 0 }
  const R = H.n / (H.n + M_INPLAY)
  const probs: Record<string, number> = {}
  for (const [e, v] of Object.entries(L.m)) probs[e] = (1 - (H.n ? R : 0)) * (v / L.n)
  if (H.n) for (const [e, v] of Object.entries(H.m)) probs[e] = (probs[e] ?? 0) + R * (v / H.n)
  return { probs, n: L.n, hisN: H.n, R: H.n ? R : 0 }
}

/** One draw from a set of shares (they need not add to exactly 1). rnd is in [0, 1). */
export function sample<K extends string>(probs: Record<K, number>, rnd: number): K | null {
  const ks = (Object.keys(probs) as K[]).filter(k => probs[k] > 0)
  const tot = ks.reduce((s, k) => s + probs[k], 0)
  if (!tot) return null
  let r = rnd * tot
  for (const k of ks) { r -= probs[k]; if (r < 0) return k }
  return ks[ks.length - 1]
}

/** The count after a pitch, or how the at-bat ended. A foul with two strikes leaves the count alone. */
export function after(k: Count, o: Outcome): { count: Count } | { end: 'strikeout' | 'walk' | 'hit_by_pitch' | 'in_play' } {
  if (o === 'HP') return { end: 'hit_by_pitch' }
  if (o === 'XH' || o === 'XO') return { end: 'in_play' }
  if (o === 'B') return k.balls === 3 ? { end: 'walk' } : { count: { balls: k.balls + 1, strikes: k.strikes } }
  if (o === 'F') return { count: { balls: k.balls, strikes: Math.min(2, k.strikes + 1) } }
  return k.strikes === 2 ? { end: 'strikeout' } : { count: { balls: k.balls, strikes: k.strikes + 1 } }
}

/** Points for how a called at-bat ended (the pitcher's side): outs score, men on base cost. */
export function abPoints(events: string): number {
  switch (events) {
    case 'strikeout': case 'strikeout_double_play': return 3
    case 'triple_play': return 4
    case 'grounded_into_double_play': case 'double_play': return 3
    case 'field_out': case 'force_out': return 2
    case 'sac_fly': case 'sac_bunt': case 'fielders_choice': case 'fielders_choice_out': return 1
    case 'single': return -1
    case 'double': return -2
    case 'triple': return -3
    case 'home_run': return -4
    default: return -1   // walk, hit by pitch, error, catcher's interference
  }
}
export const isOut = (events: string) => abPoints(events) > 0

/** What real pitchers threw at this count (this hand and side): share by pitch type, and by zone for one type. */
export function thrownAt(deck: Deck, k: Count): { types: [string, number][]; total: number } {
  const m = new Map<string, number>()
  let total = 0
  for (const x of deck.cells) if (x[0] === k.balls && x[1] === k.strikes) { m.set(x[2], (m.get(x[2]) ?? 0) + x[4]); total += x[4] }
  return { types: [...m.entries()].sort((a, b) => b[1] - a[1]), total }
}
export function zonesAt(deck: Deck, k: Count, type: string | null): { zone: string | null; n: number }[] {
  const m = new Map<string, number>()
  for (const x of deck.cells) if (x[0] === k.balls && x[1] === k.strikes && (type == null || x[2] === type)) m.set(x[3], (m.get(x[3]) ?? 0) + x[4])
  return [...m.entries()].map(([zone, n]) => ({ zone, n }))
}
/** A call earns a bonus point when pitchers threw that pitch type at least this share of the time in the same count. */
export const PRO_SHARE = 0.2

/** Guess the pitch: 2 for the type, 2 for the exact zone or 1 for a zone touching it, and 1 more for both exact. */
export function guessPoints(guess: { type: string; zone: string }, real: { type: string; zone: string | null }): { pts: number; typeRight: boolean; zone: 'exact' | 'near' | 'miss' } {
  const typeRight = guess.type === real.type
  const zone = real.zone == null ? 'miss' : guess.zone === real.zone ? 'exact' : touching(guess.zone, real.zone) ? 'near' : 'miss'
  const pts = (typeRight ? 2 : 0) + (zone === 'exact' ? 2 : zone === 'near' ? 1 : 0) + (typeRight && zone === 'exact' ? 1 : 0)
  return { pts, typeRight, zone }
}

/** Two zones touch when any of their grid squares are side by side or corner to corner on the 5 x 5 layout. */
export function touching(a: string, b: string): boolean {
  const za = (ZONES17 as readonly string[]).includes(a) ? LAYOUT[a as Zone17] : null, zb = (ZONES17 as readonly string[]).includes(b) ? LAYOUT[b as Zone17] : null
  if (!za || !zb || a === b) return false
  const sq = (g: { c: number; r: number; w: number; h: number }) => { const out: [number, number][] = []; for (let i = 0; i < g.w; i++) for (let j = 0; j < g.h; j++) out.push([g.c + i, g.r + j]); return out }
  return sq(za).some(([c1, r1]) => sq(zb).some(([c2, r2]) => Math.max(Math.abs(c1 - c2), Math.abs(r1 - r2)) <= 1))
}
