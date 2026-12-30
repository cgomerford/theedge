// src/lib/lab-profile/stats.ts
//
// Pure maths for the lab Profile tabs (Snapshot, Month by month, Pitches / Contact & swing). Safe in the browser.
// Everything is a count or a sum (Agg); rates are worked out at the end, so any two groups can be added together honestly.
// Definitions match Baseball Savant's season numbers (checked 2026-12-22 for Skenes, Judge and Arraez: whiff, chase, hard-hit and barrel to .001, xwOBA to .002).
//   Whiff%  = swings that missed / swings. A foul tip counts as a miss.
//   Contact% = 1 - Whiff%, so the two always add to 100%.
//   Hard-hit% = 95+ mph / every ball in play. Barrel% = barrels / balls in play with a measured speed. This is how Savant divides them
//             (checked 2026-12-30 on 60 hitters and 60 pitchers).
//   Chase%  = swings at pitches outside the zone / pitches outside the zone (Statcast zones 11-14).
//   xwOBA   = expected wOBA on contact, real wOBA on strikeouts, walks and hit batters, over plate appearances that count.

import type { PitcherPitchLog } from '@/lib/pitcher-pitch-log'
import type { BatterPitchLog } from '@/lib/batter-pitch-log'

export type Role = 'pitching' | 'hitting'

/** One pitch, the same shape for a pitcher's log and a hitter's log. `side` is the OPPONENT's side: the hitter's for a pitcher, the pitcher's hand for a hitter. */
export type P = {
  date: string; pt: string; velo: number | null; zone: string | null; desc: string; ev: string | null
  balls: number | null; strikes: number | null; inning: number | null; side: 'L' | 'R' | null; stand: 'L' | 'R' | null
  opp: number | null; g: number | null; ab: number | null; pn: number | null; topBot: 'T' | 'B' | null
  on: 'empty' | 'first' | 'risp'; tto: number | null
  woba: number | null; xwoba: number | null; den: number | null
  exit: number | null; la: number | null; barrel: boolean; bb: string | null; hcX: number | null; hcY: number | null
  ivb: number | null; hb: number | null; spin: number | null; batSpeed: number | null
}

const NOT_A_PITCH = new Set(['PO', 'IN', 'AB', 'UN'])
const onBase = (o: { first: boolean; second: boolean; third: boolean }): P['on'] => (o.second || o.third ? 'risp' : o.first ? 'first' : 'empty')
/** The event if this pitch ended the plate appearance. The log stores the event over the description, except a hit batter, where the two words are the same. */
const eventOf = (result: string | null, desc: string | null) => (result && (result !== desc || result === 'hit_by_pitch') && result !== 'truncated_pa' ? result : null)

/** Savant lists some balls in play twice: keep each pitch once. */
function once(ps: P[]): P[] {
  const seen = new Set<string>()
  return ps.filter(p => {
    if (p.g == null || p.ab == null || p.pn == null) return true
    const k = `${p.g}:${p.ab}:${p.pn}`
    if (seen.has(k)) return false
    seen.add(k)
    return true
  })
}

export function fromPitcherLog(log: PitcherPitchLog): P[] {
  const arm = log.throws === 'L' ? 1 : -1   // pfx is in the catcher's view; turn it so + is his arm side
  return once(log.pitches.filter(p => !NOT_A_PITCH.has(p.pitchType)).map(p => ({
    date: p.date, pt: p.pitchType, velo: p.velo, zone: p.zone, desc: p.description ?? '', ev: eventOf(p.result, p.description),
    balls: p.balls, strikes: p.strikes, inning: p.inning, side: p.stand, stand: p.stand, opp: p.batterId, g: p.gamePk, ab: p.atBatNumber, pn: p.pitchNumber, topBot: p.topBot,
    on: onBase(p.onBase), tto: p.tto ?? null, woba: p.woba, xwoba: p.xwoba, den: p.wobaDen,
    exit: p.exitVelo, la: p.launchAngle ?? null, barrel: p.lsa === 6, bb: p.bbType ?? null, hcX: p.hcX ?? null, hcY: p.hcY ?? null,
    ivb: p.pfx ? p.pfx[1] * 12 : null, hb: p.pfx ? p.pfx[0] * 12 * arm : null, spin: p.spinRate, batSpeed: null,
  })))
}

export function fromBatterLog(log: BatterPitchLog): P[] {
  return once(log.pitches.filter(p => !NOT_A_PITCH.has(p.pitchType)).map(p => ({
    date: p.date, pt: p.pitchType, velo: p.releaseSpeed, zone: p.zone, desc: p.description ?? '', ev: eventOf(p.result, p.description),
    balls: p.balls, strikes: p.strikes, inning: p.inning, side: p.pitcherThrows, stand: p.stand, opp: p.pitcherId, g: p.gamePk, ab: p.atBatNumber, pn: p.pitchNumber, topBot: p.topBot,
    on: onBase(p.onBase), tto: null, woba: p.woba, xwoba: p.xwoba, den: p.wobaDen,
    exit: p.launchSpeed, la: p.launchAngle, barrel: p.lsa === 6, bb: p.bbType, hcX: p.hcX, hcY: p.hcY,
    ivb: null, hb: null, spin: p.spinRate, batSpeed: p.batSpeed,
  })))
}

/* ------------------------------------------------------------------ counts */
export type Agg = {
  n: number; sw: number; wh: number; out: number; ch: number
  pa: number; k: number; bb: number; ab: number; h: number; tb: number; hr: number
  den: number; xw: number; wo: number; bbe: number; hard: number; brl: number; bip: number; gb: number; ld: number; fb: number; pu: number
  v: number; vn: number
}
const SWING = new Set(['swinging_strike', 'swinging_strike_blocked', 'foul', 'foul_tip', 'hit_into_play', 'foul_bunt', 'missed_bunt', 'bunt_foul_tip'])
const WHIFF = new Set(['swinging_strike', 'swinging_strike_blocked', 'foul_tip', 'missed_bunt', 'bunt_foul_tip'])
const NOT_AB = new Set(['walk', 'intent_walk', 'hit_by_pitch', 'sac_fly', 'sac_bunt', 'sac_fly_double_play', 'sac_bunt_double_play', 'catcher_interf'])
const BASES: Record<string, number> = { single: 1, double: 2, triple: 3, home_run: 4 }

export const isSwing = (d: string) => SWING.has(d)
export const isWhiff = (d: string) => WHIFF.has(d)
/** The one place whiff% and contact% are worked out. A foul tip is a miss, never contact, so the pair always adds to 100%. */
export const whiffContact = (whiffs: number, swings: number): { whiffPct: number | null; contactPct: number | null } =>
  swings > 0 ? { whiffPct: whiffs / swings, contactPct: 1 - whiffs / swings } : { whiffPct: null, contactPct: null }

export function agg(ps: P[]): Agg {
  const a: Agg = { n: 0, sw: 0, wh: 0, out: 0, ch: 0, pa: 0, k: 0, bb: 0, ab: 0, h: 0, tb: 0, hr: 0, den: 0, xw: 0, wo: 0, bbe: 0, hard: 0, brl: 0, bip: 0, gb: 0, ld: 0, fb: 0, pu: 0, v: 0, vn: 0 }
  for (const p of ps) {
    a.n++
    const sw = SWING.has(p.desc)
    if (sw) a.sw++
    if (WHIFF.has(p.desc)) a.wh++
    if (Number(p.zone) >= 11) { a.out++; if (sw) a.ch++ }
    if (p.velo != null) { a.v += p.velo; a.vn++ }
    if (p.ev) {
      a.pa++
      if (p.ev.startsWith('strikeout')) a.k++
      if (p.ev === 'walk' || p.ev === 'intent_walk') a.bb++
      if (!NOT_AB.has(p.ev)) a.ab++
      const b = BASES[p.ev]
      if (b) { a.h++; a.tb += b; if (b === 4) a.hr++ }
    }
    if (p.den === 1) { a.den++; a.xw += p.xwoba ?? p.woba ?? 0; a.wo += p.woba ?? 0 }
    if (p.desc === 'hit_into_play') {
      a.bip++
      if (p.bb === 'ground_ball') a.gb++; else if (p.bb === 'line_drive') a.ld++; else if (p.bb === 'fly_ball') a.fb++; else if (p.bb === 'popup') a.pu++
      if (p.exit != null) { a.bbe++; if (p.exit >= 95) a.hard++; if (p.barrel) a.brl++ }
    }
  }
  a.xw = Math.round(a.xw * 1000) / 1000
  a.wo = Math.round(a.wo * 1000) / 1000
  a.v = Math.round(a.v * 10) / 10
  return a
}

/** Side break in words, the same on every tab: + is toward his arm side. */
export const sideBreak = (v: number | null): string => (v == null ? '–' : `${Math.abs(v).toFixed(1)} in ${v >= 0 ? 'arm' : 'glove'} side`)

/* ------------------------------------------------------------------ rates */
export type StatKey = 'xwoba' | 'woba' | 'avg' | 'slg' | 'k' | 'bb' | 'whiff' | 'chase' | 'hard' | 'brl' | 'gb' | 'velo'
const div = (a: number, b: number) => (b > 0 ? a / b : null)
export const RATE: Record<StatKey, (a: Agg) => number | null> = {
  xwoba: a => div(a.xw, a.den), woba: a => div(a.wo, a.den), avg: a => div(a.h, a.ab), slg: a => div(a.tb, a.ab), k: a => div(a.k, a.pa), bb: a => div(a.bb, a.pa),
  whiff: a => div(a.wh, a.sw), chase: a => div(a.ch, a.out), hard: a => div(a.hard, a.bip), brl: a => div(a.brl, a.bbe), gb: a => div(a.gb, a.bip), velo: a => div(a.v, a.vn),
}
/** What each rate is divided by, for the sample shown beside it. */
export const SAMPLE: Record<StatKey, { n: (a: Agg) => number; unit: string }> = {
  xwoba: { n: a => a.den, unit: 'PA' }, woba: { n: a => a.den, unit: 'PA' }, avg: { n: a => a.ab, unit: 'AB' }, slg: { n: a => a.ab, unit: 'AB' }, k: { n: a => a.pa, unit: 'PA' }, bb: { n: a => a.pa, unit: 'PA' },
  whiff: { n: a => a.sw, unit: 'swings' }, chase: { n: a => a.out, unit: 'pitches outside the zone' }, hard: { n: a => a.bip, unit: 'balls in play' }, brl: { n: a => a.bbe, unit: 'tracked balls in play' },
  gb: { n: a => a.bip, unit: 'balls in play' }, velo: { n: a => a.vn, unit: 'pitches' },
}
/** Below this a rate is greyed, tagged and never coloured. Display cut-offs, not stabilisation points: most of these rates need far more to settle. */
export const THIN: Record<StatKey, number> = { xwoba: 20, woba: 20, avg: 20, slg: 20, k: 20, bb: 20, whiff: 20, chase: 20, hard: 10, brl: 10, gb: 10, velo: 10 }

const f3 = (v: number) => (v < 0 ? '-' : '') + Math.abs(v).toFixed(3).replace(/^0/, '')
const pc = (v: number) => `${(v * 100).toFixed(1)}%`
export const STAT: Record<StatKey, { label: string; what: string; fmt: (v: number) => string; /** which direction helps a PITCHER; null = neither */ pitcher: 1 | -1 | null }> = {
  xwoba: { label: 'xwOBA', what: 'Overall quality of results, judged on how hard and how high each ball was hit, plus strikeouts and walks. League average is about .315.', fmt: f3, pitcher: -1 },
  woba: { label: 'wOBA', what: 'Every way of reaching base, each weighted by how many runs it is worth.', fmt: f3, pitcher: -1 },
  avg: { label: 'AVG', what: 'Hits divided by at-bats.', fmt: f3, pitcher: -1 },
  slg: { label: 'SLG', what: 'Total bases divided by at-bats.', fmt: f3, pitcher: -1 },
  k: { label: 'K%', what: 'Share of plate appearances that ended in a strikeout.', fmt: pc, pitcher: 1 },
  bb: { label: 'BB%', what: 'Share of plate appearances that ended in a walk.', fmt: pc, pitcher: -1 },
  whiff: { label: 'Whiff%', what: 'Share of swings that missed.', fmt: pc, pitcher: 1 },
  chase: { label: 'Chase%', what: 'Share of pitches outside the strike zone that were swung at.', fmt: pc, pitcher: 1 },
  hard: { label: 'Hard-hit%', what: 'Share of balls in play hit at 95 mph or more.', fmt: pc, pitcher: -1 },
  brl: { label: 'Barrel%', what: 'Share of balls in play hit at the best mix of speed and angle.', fmt: pc, pitcher: -1 },
  gb: { label: 'Ground ball%', what: 'Share of balls in play hit on the ground.', fmt: pc, pitcher: null },
  velo: { label: 'Speed', what: 'Average pitch speed in mph.', fmt: v => v.toFixed(1), pitcher: null },
}
/** +1 = better for this player, -1 = worse, 0 = no direction or no difference. */
export function better(role: Role, k: StatKey, diff: number): -1 | 0 | 1 {
  const d = STAT[k].pitcher
  if (d == null || diff === 0) return 0
  return (Math.sign(diff) * d * (role === 'pitching' ? 1 : -1)) as -1 | 1
}

/** The smallest gap that gets a colour. Display lines, so tiny wobbles are not painted good or bad. */
const GAP: Record<StatKey, number> = { xwoba: 0.015, woba: 0.015, avg: 0.02, slg: 0.04, k: 0.02, bb: 0.02, whiff: 0.02, chase: 0.02, hard: 0.02, brl: 0.02, gb: 0.02, velo: 0.5 }
export const matters = (k: StatKey, diff: number) => Math.abs(diff) >= GAP[k] - 1e-9

/* ------------------------------------------------------------------ groups */
export type Group = { key: string; label: string; a: Agg }
export function groupBy(ps: P[], keyOf: (p: P) => string | null, order?: { key: string; label: string }[], labelOf: (k: string) => string = k => k): Group[] {
  const m = new Map<string, P[]>()
  for (const p of ps) { const k = keyOf(p); if (k == null) continue; const g = m.get(k); if (g) g.push(p); else m.set(k, [p]) }
  if (order) return order.filter(o => m.has(o.key)).map(o => ({ key: o.key, label: o.label, a: agg(m.get(o.key)!) }))
  return [...m].map(([key, g]) => ({ key, label: labelOf(key), a: agg(g) })).sort((x, y) => y.a.n - x.a.n)
}

/** March joins April and October joins September: both are a handful of games. */
export const monthOf = (date: string): number => { const m = Number(date.slice(5, 7)); return m <= 4 ? 4 : m >= 9 ? 9 : m }
export const MONTH: Record<number, string> = { 4: 'Mar–Apr', 5: 'May', 6: 'June', 7: 'July', 8: 'August', 9: 'Sep–Oct' }

export const countKey = (p: P): string | null => (p.balls == null || p.strikes == null ? null : p.strikes === 2 ? 'two' : p.balls === 0 && p.strikes === 0 ? 'first' : p.strikes > p.balls ? 'behind' : p.balls > p.strikes ? 'ahead' : 'even')
/** From the hitter's side of the count, so the same words mean the same thing in both labs. */
export const COUNTS = [{ key: 'first', label: 'First pitch' }, { key: 'ahead', label: 'Hitter ahead' }, { key: 'even', label: 'Even (1-1)' }, { key: 'behind', label: 'Pitcher ahead (0-1)' }, { key: 'two', label: 'Two strikes' }]
export const RUNNERS = [{ key: 'empty', label: 'Bases empty' }, { key: 'first', label: 'Runner on first only' }, { key: 'risp', label: 'Runner on second or third' }]
export const inningKey = (p: P) => (p.inning == null ? null : p.inning <= 3 ? 'e' : p.inning <= 6 ? 'm' : 'l')
export const INNINGS = [{ key: 'e', label: 'Innings 1–3' }, { key: 'm', label: 'Innings 4–6' }, { key: 'l', label: 'Innings 7+' }]

/** Which third of the field a ball in play went to, from its landing spot; 0 degrees is straight up the middle, 15 degrees either side is centre. */
export function direction(p: P): 'pull' | 'center' | 'oppo' | null {
  if (p.desc !== 'hit_into_play' || p.hcX == null || p.hcY == null || p.stand == null) return null
  const deg = (Math.atan2(p.hcX - 125.42, 198.27 - p.hcY) * 180) / Math.PI
  const toPull = p.stand === 'R' ? -deg : deg
  return toPull > 15 ? 'pull' : toPull < -15 ? 'oppo' : 'center'
}

/* ------------------------------------------------------------------ text (server and browser) */
export const shortDate = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
export const innings = (outs: number) => `${Math.floor(outs / 3)}.${outs % 3}`
export const era = (b: { outs: number; er: number } | null) => (b && b.outs > 0 ? ((27 * b.er) / b.outs).toFixed(2) : '–')
