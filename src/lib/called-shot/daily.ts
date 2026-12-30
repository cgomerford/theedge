// src/lib/called-shot/daily.ts
//
// Server only. Holds the real pitches and decides what a player may see: today's ten goes out with every pitch still to be called left blank,
// and each one is filled in only after the call for it has been made (see store.ts and api/called-shot/call).

import 'server-only'
import raw from './games.json'
import { TEN, countMix, dataCall, entry, hintOf, judge, mixDeck, mulberry, seedOf, seenPitch, type AtBat, type Call, type Entry, type Game, type Hint, type Pitch, type State, type Zone } from './rules'
import { dayNumber } from './day'

type Pack = { games: Game[]; names: Record<string, string>; hot: Record<string, Zone>; lg: [number, number]; M: number }
const D = raw as unknown as Pack
/** The full pack, answers and all: for server code only (bat-daily.ts) */
export const PACK = D
export type Ten = { game: Game; q: [number, number][] }
/** What the browser gets: a small copy of the same shape as the full pack */
export type Shown = Pack & { q: [number, number][] }

/** Every pitcher once before any comes round again, in an order that changes each time through */
export function gameOf(day: string): number {
  const n = D.games.length, at = dayNumber(day), round = Math.floor(at / n)
  const order = (r: number) => { const f = mulberry(seedOf('round' + r)), a = D.games.map((_, i) => i); for (let i = n - 1; i > 0; i--) { const j = Math.floor(f() * (i + 1));[a[i], a[j]] = [a[j], a[i]] } return a }
  const now = order(round); if (now[0] === order(round - 1)[n - 1]) now.push(now.shift()!)
  return now[at % n]
}
const cache = new Map<string, Ten>()
/** The day's game and its ten pitches, cut down to the hitters who come up */
export function tenOf(day: string): Ten {
  const hit = cache.get(day); if (hit) return hit
  const g = D.games[gameOf(day)], q = mixDeck(g, TEN, 2, seedOf(day)), used = [...new Set(q.map(x => x[0]))]
  const ten: Ten = { game: { ...g, abs: used.map(i => g.abs[i]) }, q: q.map(([a, j]) => [used.indexOf(a), j]) }
  if (cache.size > 6) cache.clear(); cache.set(day, ten); return ten
}

const people = (g: Game) => [g.pid, ...g.abs.flatMap(a => [a.id, ...a.st.flatMap(s => s ? s[1].filter(Boolean) : [])])]
const pick = <T,>(o: Record<string, T>, keys: (string | number)[]) => Object.fromEntries([...new Set(keys.map(String))].filter(k => k in o).map(k => [k, o[k]])) as Record<string, T>
const hotKeys = (g: Game) => g.abs.map(a => a.id + a.s + g.thr)
export function packOf(games: Game[]): Pack {
  const slim = games.map(g => ({ ...g, ...(g.hot ? { hot: pick(g.hot, g.abs.map(a => a.id + a.s)) } : {}) }))
  return { games: slim, names: pick(D.names, games.flatMap(people)), hot: pick(D.hot, games.flatMap(hotKeys)), lg: D.lg, M: D.M }
}

/** An at-bat with everything after the last called pitch left blank. `open` pitches are known; the next one shows only its count and the zone. */
export function veil(a: AtBat, open: number): AtBat {
  const n = a.p.length
  return {
    ...a, ev: open >= n ? a.ev : '',
    p: a.p.map((r, j): Pitch | null => j < open ? r : j === open ? [null, null, null, r![3], r![4], null, null, r![7], r![8]] : null),
    st: a.st.map((s, j): State | null => j <= open ? s : null),
  }
}
/** How many pitches of each hitter's at-bat are known after `made` calls */
export function openAfter(ten: Ten, made: number): number[] {
  return ten.game.abs.map((_, a) => { const mine = ten.q.map((x, i) => ({ j: x[1], i })).filter((x, i) => ten.q[i][0] === a); const next = mine.find(x => x.i >= made); return next ? next.j : mine[mine.length - 1].j + 1 })
}
export function shown(day: string, made: number): Shown {
  const ten = tenOf(day), open = openAfter(ten, made)
  return { ...packOf([{ ...ten.game, abs: ten.game.abs.map((a, i) => veil(a, open[i])) }, practiceGame(day)]), q: ten.q }
}
/** PitchCom's help for one of the ten. Worked out here because it leans on the real pitch; sent only when that pitch is the next to be called (api/called-shot/hint). */
export function hintFor(day: string, i: number): Hint { const { game, q } = tenOf(day), a = game.abs[q[i][0]]; return hintOf(game, a.s, seenPitch(a.p[q[i][1]]!)) }
export function scoreCall(day: string, i: number, c: Call): Entry { const ten = tenOf(day); return entry(ten.game, ten.q[i], i, c) }

/** The practice pitch everyone may try: a man on first, second pitch, where the scout's own call is right. Never from today's game. */
let practice: { gi: number; ai: number; j: number }[] | null = null
function practiceGame(day: string): Game {
  practice ??= D.games.flatMap((g, gi) => g.abs.flatMap((a, ai) => {
    const p = a.p[1] && seenPitch(a.p[1]), on = a.st[1]?.[1]; if (!p || !on || !on[0] || on[1] || on[2]) return []
    const r = judge(dataCall(g, a.s, p), p); return r.right && r.inch <= 6 ? [{ gi, ai, j: 1 }] : []
  }))
  const today = gameOf(day), x = practice.find(q => q.gi !== today)
  const g = D.games[x ? x.gi : (today + 1) % D.games.length]; return { ...g, abs: [g.abs[x ? x.ai : 0]] }
}

/** Pro modes: every game except today's, whose answers stay here. skip: at-bats in use today by batting, as "game,at-bat" */
export function proPack(day: string, skip: Set<string> = new Set()): Pack {
  const today = gameOf(day)
  return packOf(D.games.map((g, i) => ({ ...g, abs: g.abs.filter((_, a) => !skip.has(i + ',' + a)) })).filter((_, i) => i !== today))
}

/** Facts for the pages: who is on the mound today, and what the game holds */
export function moundOf(day: string) { const g = tenOf(day).game; return { pid: g.pid, name: D.names[g.pid] ?? 'Pitcher', away: g.away, home: g.home, date: g.date, thr: g.thr } }
/** Today's first pitch as a question: who is up, and how often he throws each of his pitches in that count */
export type Opener = { batter: string; pitcher: string; year: string; outs: number; on: boolean[]; shares: [string, number][] }
export function openerOf(day: string): Opener {
  const { game: g, q } = tenOf(day), a = g.abs[q[0][0]], p = a.p[q[0][1]]!, st = a.st[q[0][1]]!, m = countMix(g, a.s, p[7]!, p[8]!)
  return { batter: D.names[a.id] ?? 'The hitter', pitcher: D.names[g.pid] ?? 'the pitcher', year: g.date.slice(0, 4), outs: st[0], on: st[1].map(Boolean), shares: m.list.map(([t, n]) => [t, m.n ? Math.round(100 * n / m.n) : 0]) }
}
export const HOLDS = (() => { const y = D.games.map(g => +g.date.slice(0, 4)); return { games: D.games.length, atBats: D.games.reduce((a, g) => a + g.abs.length, 0), pitches: D.games.reduce((a, g) => a + g.abs.reduce((b, x) => b + x.p.length, 0), 0), from: Math.min(...y), to: Math.max(...y), shrink: D.M } })()
