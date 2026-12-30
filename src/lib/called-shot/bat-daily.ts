// src/lib/called-shot/bat-daily.ts
//
// Server only. The batting ten for each day and level: whole at-bats that add up to ten pitches, the same for everyone.
// Pitches still to come are left blank, and one is filled in only once it has been guessed (api/called-shot/bat).

import 'server-only'
import { TEN, type AtBat, type Game } from './rules'
import { mulberry, seedOf } from './rules'
import { PACK, gameOf, packOf, veil, type Shown } from './daily'
import { shift } from './day'
import { kindShares, levelOfAtBat, type Kind, type Level } from './batting'

/** The first day with batting. Each day is dealt in turn from here, so an at-bat comes back only after the others have been used. */
const FIRST = '2026-12-26'
type Ref = [number, number] // [game, at-bat] in the full pack
export type BatTen = { games: Game[]; q: [number, number][] }

/** Pitchers who came to bat before the 2022 rule change: nobody wants to step in as one. Checked against MLB's player list on 2026-12-26; check again when games are added. */
const PITCHERS = new Set([453562, 621074, 643327]) // Arrieta, Rucker, Godley
let pools: Record<Level, Ref[]> | null = null
function poolOf(level: Level): Ref[] {
  if (!pools) { pools = { easy: [], medium: [], hard: [] }; PACK.games.forEach((g, gi) => g.abs.forEach((a, ai) => { const l = PITCHERS.has(a.id) ? null : levelOfAtBat(g, a); if (l) pools![l].push([gi, ai]) })) }
  return pools[level]
}
const size = ([g, a]: Ref) => PACK.games[g].abs[a].p.length
/** At-bats that add up to ten, taking the ones that have waited longest first */
function deal(order: Ref[]): Ref[] | null {
  for (let i = 0; i < order.length; i++) for (let j = i + 1; j < order.length; j++) {
    const left = TEN - size(order[i]) - size(order[j])
    if (!left) return [order[i], order[j]]
    if (left >= 3) { const k = order.findIndex((r, n) => n > j && size(r) === left); if (k > 0) return [order[i], order[j], order[k]] }
  }
  return null
}
const dealt: Record<Level, { next: string; used: Map<string, number>; decks: Map<string, Ref[]> }> = {
  easy: { next: FIRST, used: new Map(), decks: new Map() }, medium: { next: FIRST, used: new Map(), decks: new Map() }, hard: { next: FIRST, used: new Map(), decks: new Map() },
}
export function deckOf(day: string, level: Level): Ref[] {
  const s = dealt[level], want = day < FIRST ? FIRST : day
  while (!s.decks.has(want)) {
    // never from the game today's catcher is calling, which would give its answers away
    const d = s.next, catching = gameOf(d), r = mulberry(seedOf(level + d)), at = (x: Ref) => s.used.get(x.join()) ?? -1
    const order = poolOf(level).filter(x => x[0] !== catching).map(x => ({ x, w: at(x), o: r() })).sort((a, b) => a.w - b.w || a.o - b.o).map(y => y.x)
    const deck = deal(order); if (!deck) throw new Error(`[deckOf] no ten pitches for ${level} on ${d}`)
    deck.forEach(x => s.used.set(x.join(), s.decks.size)); s.decks.set(d, deck); s.next = shift(d, 1)
  }
  return s.decks.get(want)!
}
/** One entry in games per at-bat, so two pitchers can share a day */
export function batTen(day: string, level: Level): BatTen {
  const games = deckOf(day, level).map(([g, a]) => ({ ...PACK.games[g], abs: [PACK.games[g].abs[a]] }))
  return { games, q: games.flatMap((g, gi) => g.abs[0].p.map((_, j) => [gi, j] as [number, number])) }
}
export function batShown(day: string, level: Level): Shown {
  const { games, q } = batTen(day, level)
  return { ...packOf(games.map(g => ({ ...g, hot: undefined, abs: [veil(g.abs[0], 0)] }))), hot: {}, q }
}
/** The at-bat as it stands once pitch i has been guessed */
export function batReveal(day: string, level: Level, i: number): { g: number; ab: AtBat } {
  const { games, q } = batTen(day, level), [g, j] = q[i]
  return { g, ab: veil(games[g].abs[0], j + 1) }
}

/** The day's first question, for the front page */
export type Opener = { batter: string; pitcher: string; year: string; outs: number; on: boolean[]; shares: [Kind, number][] }
export function openerOf(day: string, level: Level): Opener {
  const g = batTen(day, level).games[0], a = g.abs[0], st = a.st[0]!
  const last = (n: string) => n.replace(/ (Jr\.|Sr\.|II|III)$/, '').split(' ').slice(1).join(' ') || n
  return { batter: PACK.names[a.id] ?? 'the hitter', pitcher: last(PACK.names[g.pid] ?? 'the pitcher'), year: g.date.slice(0, 4), outs: st[0], on: st[1].map(Boolean), shares: kindShares(g, a.s, a.p[0]![7]!, a.p[0]![8]!).list }
}
