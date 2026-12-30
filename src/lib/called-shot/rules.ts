// src/lib/called-shot/rules.ts
//
// The rules of Called Shot: how a call is scored, what "the data" calls, which ten pitches a day gets, and the badges.
// Pure functions, no imports. The server uses this file to score every call, and games/called-shot/build.mjs puts the same file inside
// the game the browser loads, so the number on screen and the number on the leaderboard always come from one place.

/** [type, plate x (ft, catcher's view), height (ft), zone top, zone bottom, mph, what happened, balls, strikes]. A pitch still to come has null in the hidden places. */
export type Pitch = [string | null, number | null, number | null, number, number, number | null, string | null, number | null, number | null]
/** [outs, [man on 1st, 2nd, 3rd], away runs, home runs] before that pitch */
export type State = [number, [number, number, number], number, number]
export type AtBat = { id: number; s: 'L' | 'R'; inn: number; o: number; on: number[]; ev: string; half: string; p: (Pitch | null)[]; st: (State | null)[] }
export type Spot = { x: number; z: number; n: number; p: number[][] }
export type Zone = Record<string, [number, number, number]>
export type Game = {
  pid: number; thr: string; date: string; pk: number; home: string; away: string; types: string[]
  mix: Record<string, Record<string, number>>; spots: Record<string, Spot>; two: Record<string, [number, number]>
  abs: AtBat[]; hot?: Record<string, Zone>; lg?: [number, number]; [k: string]: unknown
}
export type Call = { t: string; x: number; z: number }
export type Scored = Call & { inch: number; right: boolean; near: boolean; pp: number; sp: number; pts: number; ok: boolean; dx: number; dz: number }
/** One finished pitch of a round, as the game keeps it */
export type Entry = Scored & { who: number; i: number; ab: number; n: number; real: string; b: number; k: number; top: number; bot: number; data: Scored; pc?: boolean }
type Seen = { t: string; x: number; z: number; top: number; bot: number; v: number; d: string; b: number; k: number }

export const KIND: Record<string, string> = { FF: 'fastballs', SI: 'fastballs', FC: 'fastballs', SL: 'breaking balls', ST: 'breaking balls', CU: 'breaking balls', KC: 'breaking balls', SV: 'breaking balls', CH: 'slower pitches', FS: 'slower pitches' }
/** Inches from the middle of the target, and what each ring is worth */
export const RINGS: [number, number][] = [[3, 50], [6, 40], [9, 30], [12, 20], [18, 10]]
export const RIGHT = 50, SAME = 20
/** Pitches in a day's round, and the most a round can score */
export const TEN = 10, MAX = 1000

export const mulberry = (a: number) => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }
export const seedOf = (s: string) => [...s].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261)
const sum = (a: number[]) => a.reduce((x, y) => x + y, 0)

export const seenPitch = (r: Pitch): Seen => ({ t: r[0]!, x: r[1]!, z: r[2]!, top: r[3], bot: r[4], v: r[5]!, d: r[6]!, b: r[7]!, k: r[8]! })
export const inches = (a: { x: number; z: number }, p: { x: number; z: number }) => Math.hypot(a.x - p.x, a.z - p.z) * 12
export const ringPts = (inch: number) => (RINGS.find(([r]) => Math.round(inch) <= r) || [0, 0])[1]
/** Points out of 100: up to 50 for the pitch, up to 50 for the spot */
export function judge(c: Call, p: Seen): Scored {
  const inch = inches(c, p), right = c.t === p.t, near = !right && KIND[c.t] === KIND[p.t], pp = right ? RIGHT : near ? SAME : 0, sp = ringPts(inch), pts = pp + sp
  return { ...c, inch, right, near, pp, sp, pts, ok: pts >= 70, dx: (p.x - c.x) * 12, dz: (p.z - c.z) * 12 }
}

export const groupOf = (b: number, k: number) => k === 2 ? 'two' : k > b ? 'him' : b > k ? 'you' : 'level'
export type Mix = { n: number; list: [string, number][] }
export function mixOf(g: Game, side: string, test: (b: number, k: number) => boolean): Mix {
  const o: Record<string, number> = {}; let n = 0
  for (let b = 0; b < 4; b++) for (let k = 0; k < 3; k++) if (test(b, k)) for (const [t, c] of Object.entries(g.mix[side + b + k] || {})) { o[t] = (o[t] || 0) + c; n += c }
  return { n, list: g.types.map(t => [t, o[t] || 0] as [string, number]).sort((a, b) => b[1] - a[1]) }
}
/** His mix in this exact count, or in counts like it when he has thrown fewer than 15 there */
export function countMix(g: Game, side: string, b: number, k: number): Mix & { exact: boolean } {
  let m = mixOf(g, side, (x, y) => x === b && y === k), exact = true
  if (m.n < 15) { const q = groupOf(b, k); m = mixOf(g, side, (x, y) => groupOf(x, y) === q); exact = false }
  return { ...m, exact }
}
/** What "the data" calls: his most common pitch here, at its usual spot */
export function dataCall(g: Game, side: string, p: { top: number; bot: number; b: number; k: number }) {
  const m = countMix(g, side, p.b, p.k), t = m.list[0][0], q = g.spots[side + t], sp = (p.k === 2 && g.two[side + t]) || (q && [q.x, q.z]) || [0, .5]
  return { t, x: sp[0], z: p.bot + sp[1] * (p.top - p.bot), n: m.n, share: m.n ? Math.round(100 * m.list[0][1] / m.n) : 0 }
}
/** PitchCom, the beginner's help: his most common pitch here, one more to watch for, and which part of the zone to look at. What he really threw is always one of the two.
 *  The second pitch gives nothing away. When the first is right, the second is drawn at his own rates for the rest of his pitches, so whichever two are named,
 *  the first is right about as often as its percentage says. The draw is seeded by the real pitch, which a player's browser does not have during today's ten. */
export type Look = 'high' | 'low' | 'inside' | 'outside' | 'middle'
export type Hint = { two: [string, number][]; look: Look }
export function lookOf(side: string, p: { x: number; z: number; top: number; bot: number }): Look {
  const u = p.x / .83, v = (p.z - (p.top + p.bot) / 2) / ((p.top - p.bot) / 2)
  if (Math.max(Math.abs(u), Math.abs(v)) < 1 / 3) return 'middle'
  return Math.abs(v) >= Math.abs(u) ? (v > 0 ? 'high' : 'low') : (u < 0) === (side === 'R') ? 'inside' : 'outside'
}
export function hintOf(g: Game, side: string, p: Seen): Hint {
  const m = countMix(g, side, p.b, p.k), [first, ...rest] = m.list, share = (n: number) => m.n ? Math.round(100 * n / m.n) : 0
  let second = rest.find(r => r[0] === p.t)
  if (!second) { // half a pitch is added to each, so one he has never thrown here can still be named
    let left = mulberry(seedOf(`${p.x}|${p.z}|${p.v}|${p.d}|${p.t}`))() * rest.reduce((a, r) => a + r[1] + .5, 0)
    second = rest.find(r => (left -= r[1] + .5) < 0) ?? rest[0]
  }
  return { two: [first, second].filter(Boolean).map(r => [r[0], share(r[1])]), look: lookOf(side, p) }
}
/** A scored pitch, with everything the game needs to show it again */
export function entry(g: Game, at: [number, number], i: number, c: Call, who = 0): Entry {
  const a = g.abs[at[0]], p = seenPitch(a.p[at[1]]!)
  return { ...judge(c, p), who, i, ab: at[0], n: at[1], real: p.t, b: p.b, k: p.k, top: p.top, bot: p.bot, data: judge(dataCall(g, a.s, p), p) }
}

/** The daily mix: whole at-bats from pitch one, then big moments (two strikes or three balls) with the earlier pitches shown first. [at-bat, pitch] pairs */
export function mixDeck(g: Game, total: number, whole: number, seed: number): [number, number][] {
  const r = mulberry(seed), pool = g.abs.map((a, i) => ({ a, i, n: a.p.length }))
  for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1));[pool[i], pool[j]] = [pool[j], pool[i]] }
  const got: [number, number][] = []; let left = total
  for (let k = 0; k < whole; k++) {
    const keep = whole > 1 && !k ? 5 : whole > 1 ? 2 : 1, a = pool.find(x => !got.some(q => q[0] === x.i) && x.n >= 3 && x.n <= Math.min(5, left - keep))
    if (a) { got.push(...a.a.p.map((_, j) => [a.i, j] as [number, number])); left -= a.n }
  }
  const men = (x: { a: AtBat; n: number }) => Number(x.a.st[x.n - 1]![1].some(Boolean))
  const big = pool.filter(x => !got.some(q => q[0] === x.i) && x.n >= 3 && (x.a.p[x.n - 1]![8] === 2 || x.a.p[x.n - 1]![7] === 3))
    .sort((x, y) => men(y) - men(x)).slice(0, left).sort((x, y) => x.i - y.i)
  big.forEach(x => got.push([x.i, x.n - 1])); return got
}

/** The badge: fixed rules on the round's own ten pitches, first one that fits */
export type Badge = 'paint' | 'nerds' | 'fast' | 'fooled' | 'eye' | 'rookie'
const edgy = (r: Entry) => { const x = Math.abs(r.x + r.dx / 12), z = r.z + r.dz / 12, ix = x - .83, iz = Math.max(z - r.top, r.bot - z), out = Math.hypot(Math.max(ix, 0), Math.max(iz, 0)), d = ix < 0 && iz < 0 ? Math.min(-ix, -iz) : out; return d * 12 <= 3 }
export function badgeOf(log: Entry[]): Badge {
  const L = log.filter(r => r.who === 0), n = L.length; if (!n) return 'rookie'
  if (L.filter(r => r.top && edgy(r) && r.inch <= 6).length >= 4) return 'paint'
  if (sum(L.map(r => r.pts)) > sum(L.map(r => r.data.pts))) return 'nerds'
  if (L.filter(r => r.t === 'FF').length / n > .65) return 'fast'
  if (L.filter(r => KIND[r.real] === 'breaking balls' && !r.right && !r.near).length >= 3) return 'fooled'
  return L.filter(r => r.right).length >= 5 ? 'eye' : 'rookie'
}
/** The points, hitter by hitter: [[100, 50], [70]] */
export function groupsOf(log: Entry[]): number[][] {
  const o: { ab: number; p: number[] }[] = []
  log.filter(r => r.who === 0).forEach(r => { const l = o[o.length - 1]; if (l && l.ab === r.ab) l.p.push(r.pts); else o.push({ ab: r.ab, p: [r.pts] }) })
  return o.map(x => x.p)
}
/** Where a total came from: points for the pitch, points for the spot. For the player, and for the data on the same pitches. */
export type Split = { pp: number; sp: number; pts: number }
export function splitOf(log: Entry[]): { you: Split; data: Split } {
  const L = log.filter(r => r.who === 0), add = (a: Scored[]): Split => ({ pp: sum(a.map(r => r.pp)), sp: sum(a.map(r => r.sp)), pts: sum(a.map(r => r.pts)) })
  return { you: add(L), data: add(L.map(r => r.data)) }
}
/** 90 or more points on one pitch is a perfect call */
export const PERFECT = 90
export const LEVEL: [number, string][] = [[700, 'Mastermind'], [550, 'Field general'], [400, 'Everyday catcher'], [250, 'Backup catcher'], [0, 'Bullpen catcher']]
export const levelOf = (n: number) => LEVEL.find(([k]) => n >= k)![1]
