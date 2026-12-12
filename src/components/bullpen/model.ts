// src/components/bullpen/model.ts
//
// Bullpen Lab: turns one club's stored appearances (src/lib/bullpen/data.ts) into handoffs, chains and counts. Pure functions, safe in the
// browser. Every number is a count of real appearances; nothing is modelled.
//
// Pressure is a plain rule, not a leverage index (George, 2026-12-10). The league query in data.ts uses the same High rule.
//   High   = 7th inning or later and (tied, down 1, or the tying run on base or at the plate: -1 <= margin <= inherited runners + 1)
//   Medium = 7th or later within 3 runs, or that close-game rule earlier in the game
//   Low    = everything else

import type { BullpenGame, BullpenNode, PaRow } from '@/lib/bullpen/data'

export type App = {
  id: number; gs: number; inn: number; outsIn: number; margin: number; ir: number; irs: number
  r: number; er: number; outs: number; h: number; bb: number; k: number; bf: number
  w: number; l: number; sv: number; hld: number; bs: number
  hand: 'L' | 'R'; faced: string; chance: number | null; pitches: number | null
  same: number; nf: number; pr: 0 | 1 | 2 | null; g: Game
}
export type Game = { pk: number; date: string; opp: string; rs: number; ra: number; won: boolean; p: App[] }
export type Handoff = { g: Game; A: App; B: App }
export type Edge = {
  a: number; b: number; list: Handoff[]; n: number
  bk: [number, number, number]          // entry-inning band of the pitcher taking over: 6th or earlier, 7th-8th, 9th+
  pr: [number, number, number]          // pressure when he took over: Low, Medium, High
  w: number; l: number; ir: number; irs: number
}
export type Node = BullpenNode & { relief: number; inn: number }

export const PR_NAME = ['Low', 'Medium', 'High'] as const
export const BAND_NAME = ['6th or earlier', '7th–8th', '9th or later'] as const

export function pressure(inn: number, margin: number, ir: number): 0 | 1 | 2 {
  const late = inn >= 7, close = margin >= -1 && margin <= ir + 1
  if (late && close) return 2
  if ((late && Math.abs(margin) <= 3) || close) return 1
  return 0
}
export const band = (inn: number): 0 | 1 | 2 => (inn <= 6 ? 0 : inn <= 8 ? 1 : 2)

export function buildGames(raw: BullpenGame[]): Game[] {
  return raw.map(rg => {
    const g: Game = { pk: rg.pk, date: rg.date, opp: rg.opp, rs: rg.rs, ra: rg.ra, won: rg.rs > rg.ra, p: [] }
    g.p = rg.p.map(r => {
      const faced = r[20] ?? '', hand = r[19]
      return {
        id: r[0], gs: r[1], inn: r[2], outsIn: r[3], margin: r[4], ir: r[5], irs: r[6], r: r[7], er: r[8], outs: r[9], h: r[10], bb: r[11],
        k: r[12], bf: r[13], w: r[14], l: r[15], sv: r[16], hld: r[17], bs: r[18], hand, faced, chance: r[21], pitches: r[22] ?? null,
        same: [...faced].filter(s => s === hand).length, nf: faced.length,
        pr: r[1] ? null : pressure(r[2], r[4], r[5]), g,
      }
    })
    return g
  })
}

/** Handoffs (pitcher n to n+1 in one game) over the given games. */
export function buildEdges(games: Game[]): Edge[] {
  const m = new Map<string, Edge>()
  for (const g of games) for (let i = 1; i < g.p.length; i++) {
    const A = g.p[i - 1], B = g.p[i], key = `${A.id}>${B.id}`
    let e = m.get(key)
    if (!e) { e = { a: A.id, b: B.id, list: [], n: 0, bk: [0, 0, 0], pr: [0, 0, 0], w: 0, l: 0, ir: 0, irs: 0 }; m.set(key, e) }
    e.list.push({ g, A, B }); e.n++
    e.bk[band(B.inn)]++; e.pr[B.pr ?? 0]++
    if (g.won) e.w++; else e.l++
    e.ir += B.ir; e.irs += B.irs
  }
  return [...m.values()]
}

export function buildNodes(raw: BullpenNode[], games: Game[]): Node[] {
  return raw.map(n => {
    const rel = games.flatMap(g => g.p.filter(a => a.id === n.id && !a.gs))
    return { ...n, relief: rel.length, inn: rel.length ? rel.reduce((s, a) => s + a.inn, 0) / rel.length : 1 }
  })
}

export const sum = <T,>(arr: T[], f: (x: T) => number) => arr.reduce((s, x) => s + f(x), 0)
export const ip = (outs: number) => `${Math.floor(outs / 3)}.${outs % 3}`
export const pct = (v: number) => `${Math.round(v * 100)}%`
export const ord = (i: number) => {
  const s = ['th', 'st', 'nd', 'rd'], v = i % 100
  return i + (s[(v - 20) % 10] || s[v] || s[0])
}
export const lastName = (name: string) => name.replace(/\s+(Jr\.|Sr\.|II|III|IV)$/, '').split(' ').slice(-1)[0]
export const marginTxt = (m: number) => (m === 0 ? 'tied' : m > 0 ? `up ${m}` : `down ${-m}`)
export const domIdx = (arr: number[]) => arr.indexOf(Math.max(...arr))
export const lineTxt = (rows: App[]) => `${ip(sum(rows, a => a.outs))} IP · ${sum(rows, a => a.r)} R · ${sum(rows, a => a.k)} K · ${sum(rows, a => a.bb)} BB`

// ---------- plate appearances (bullpen_pas) ----------

export type Pa = {
  pk: number; ab: number; pitcher: number; batter: number; inning: number; outs: number; bases: number; margin: number
  spot: number; stand: 'L' | 'R' | ''; event: string; runs: number
}
export const buildPas = (rows: PaRow[]): Pa[] => rows.map(r => ({
  pk: r[0], ab: r[1], pitcher: r[2], batter: r[3], inning: r[4], outs: r[5], bases: r[6], margin: r[7], spot: r[8], stand: r[9], event: r[10], runs: r[11],
}))

const K_EV = new Set(['strikeout', 'strikeout_double_play', 'strikeout_triple_play'])
const BB_EV = new Set(['walk', 'intent_walk'])
const HIT_EV = new Set(['single', 'double', 'triple', 'home_run'])
const NOT_PA = new Set(['caught_stealing_2b', 'caught_stealing_3b', 'caught_stealing_home', 'pickoff_1b', 'pickoff_2b', 'pickoff_3b',
  'pickoff_caught_stealing_2b', 'pickoff_caught_stealing_3b', 'pickoff_caught_stealing_home', 'stolen_base_2b', 'stolen_base_3b', 'stolen_base_home',
  'wild_pitch', 'passed_ball', 'balk', 'other_advance', 'runner_double_play', 'game_advisory', 'ejection', ''])
/** Counts over plate appearances. "On base" = hits + walks + hit by pitch, over plate appearances (a plain on-base share). */
export function paLine(pas: Pa[]) {
  const real = pas.filter(p => !NOT_PA.has(p.event))
  const n = real.length, k = real.filter(p => K_EV.has(p.event)).length, bb = real.filter(p => BB_EV.has(p.event)).length
  const hbp = real.filter(p => p.event === 'hit_by_pitch').length, h = real.filter(p => HIT_EV.has(p.event)).length
  const hr = real.filter(p => p.event === 'home_run').length
  return { n, k, bb, hbp, h, hr, kPct: n ? k / n : 0, bbPct: n ? bb / n : 0, onBase: n ? (h + bb + hbp) / n : 0 }
}
export const BASES_NAME = ['Empty', '1st', '2nd', '1st & 2nd', '3rd', '1st & 3rd', '2nd & 3rd', 'Loaded']
export const spotGroup = (s: number) => (s >= 1 && s <= 3 ? 0 : s >= 4 && s <= 6 ? 1 : s >= 7 ? 2 : -1)
export const SPOT_NAME = ['Top (1–3)', 'Middle (4–6)', 'Bottom (7–9)']

// ---------- roles ----------
/** Plain role rules on each relief entry (entry inning and the club's margin when he came in). Shown on the page. */
export const ROLES = [
  { key: 'ninth', label: '9th inning or later, ahead by 1–3', test: (a: App) => a.inn >= 9 && a.margin >= 1 && a.margin <= 3 },
  { key: 'eighth', label: '8th inning, within 3 runs', test: (a: App) => a.inn === 8 && Math.abs(a.margin) <= 3 },
  { key: 'seventh', label: '7th inning, within 3 runs', test: (a: App) => a.inn === 7 && Math.abs(a.margin) <= 3 },
  { key: 'high', label: 'High pressure, any inning', test: (a: App) => a.pr === 2 },
  { key: 'early', label: '6th inning or earlier', test: (a: App) => a.inn <= 6 },
  { key: 'wide', label: 'Ahead or behind by 4+', test: (a: App) => Math.abs(a.margin) >= 4 },
] as const
export type RoleKey = (typeof ROLES)[number]['key']
export const monthOf = (d: string) => d.slice(0, 7)
export const MONTH_NAME = (ym: string) => new Date(`${ym}-15T12:00:00`).toLocaleDateString('en-US', { month: 'short' })

// ---------- rest ----------
export const dayNum = (d: string) => Math.round(Date.parse(`${d}T12:00:00Z`) / 86_400_000)
/** Days of rest before each of a pitcher's outings (0 = pitched the day before). null on his first outing. */
export function restBefore(apps: App[]): Map<App, number | null> {
  const sorted = [...apps].sort((a, b) => a.g.date.localeCompare(b.g.date) || a.g.pk - b.g.pk)
  const m = new Map<App, number | null>()
  sorted.forEach((a, i) => m.set(a, i ? Math.max(0, dayNum(a.g.date) - dayNum(sorted[i - 1].g.date) - 1) : null))
  return m
}
