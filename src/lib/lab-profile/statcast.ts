// src/lib/lab-profile/statcast.ts  (server only)
//
// The sums behind the pitcher Statcast tab's month charts and pitch table, from his stored pitch log.
import 'server-only'
import { agg, type P } from '@/lib/lab-profile/stats'
import type { PitcherPitchLog } from '@/lib/pitcher-pitch-log'
type RawPitch = PitcherPitchLog['pitches'][number]

export type Point = { label: string; v: number; n: number }
export type Trend = { key: string; label: string; unit: string; fmt: 'f3' | 'pct' | 'pct1' | 'mph'; points: Point[] }
export type PitchRow = { code: string; n: number; share: number; mph: number | null; spin: number | null; side: number | null; rise: number | null; whiff: number | null; chase: number | null; avg: number | null; xwoba: number | null; ev: number | null; hard: number | null; gb: number | null }

const MONTHS: [string, number, number][] = [['Mar–Apr', 3, 4], ['May', 5, 5], ['June', 6, 6], ['July', 7, 7], ['Aug', 8, 8], ['Sep–Oct', 9, 10]]
/** Under this many, a rate in the pitch table is not shown. */
export const MIN = 10
const mean = (xs: (number | null | undefined)[]) => { const v = xs.filter((x): x is number => x != null && Number.isFinite(x)); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null }
const over = (a: number, b: number, min = 1) => (b >= min ? a / b : null)

export function trends(ps: P[], fastball: string): Trend[] {
  const months = MONTHS.map(([label, a, b]) => ({ label, ps: ps.filter(p => { const m = Number(p.date.slice(5, 7)); return m >= a && m <= b }) })).filter(m => m.ps.length)
  const line = (key: string, label: string, unit: string, fmt: Trend['fmt'], f: (xs: P[]) => [number | null, number]): Trend =>
    ({ key, label, unit, fmt, points: months.flatMap(m => { const [v, n] = f(m.ps); return v == null ? [] : [{ label: m.label, v, n }] }) })
  const exits = (xs: P[]) => xs.filter(p => p.desc === 'hit_into_play' && p.exit != null)
  return [
    line('xwoba', 'xwOBA', 'batters', 'f3', xs => { const a = agg(xs); return [over(a.xw, a.den), a.den] }),
    line('ev', 'Exit speed', 'balls in play', 'mph', xs => { const e = exits(xs); return [mean(e.map(p => p.exit)), e.length] }),
    line('hard', 'Hard-hit%', 'balls in play', 'pct', xs => { const a = agg(xs); return [over(a.hard, a.bip), a.bip] }),
    line('brl', 'Barrel%', 'balls in play', 'pct1', xs => { const a = agg(xs); return [over(a.brl, a.bbe), a.bbe] }),
    line('gb', 'Ground ball%', 'balls in play', 'pct', xs => { const a = agg(xs); return [over(a.gb, a.bip), a.bip] }),
    line('whiff', 'Whiff%', 'swings', 'pct', xs => { const a = agg(xs); return [over(a.wh, a.sw), a.sw] }),
    line('chase', 'Chase%', 'pitches outside the zone', 'pct', xs => { const a = agg(xs); return [over(a.ch, a.out), a.out] }),
    line('velo', 'Fastball speed', 'fastballs', 'mph', xs => { const f = xs.filter(p => p.pt === fastball && p.velo != null); return [mean(f.map(p => p.velo)), f.length] }),
  ].filter(t => t.points.length)
}

export function pitchRows(ps: P[], raw: RawPitch[], codes: string[], stand: 'L' | 'R' | null): PitchRow[] {
  const all = ps.filter(p => !stand || (p.side ?? p.stand) === stand), mine = raw.filter(p => !stand || p.stand === stand)
  return codes.flatMap((code): PitchRow[] => {
    const xs = all.filter(p => p.pt === code), rs = mine.filter(p => p.pitchType === code)
    if (!xs.length) return []
    const a = agg(xs), exits = xs.filter(p => p.desc === 'hit_into_play' && p.exit != null)
    const rise = mean(rs.map(p => p.pfx?.[1]))
    return [{ code, n: a.n, share: a.n / all.length, mph: mean(xs.map(p => p.velo)), spin: mean(rs.map(p => p.spinRate)), side: mean(xs.map(p => p.hb)), rise: rise == null ? null : rise * 12,
      whiff: over(a.wh, a.sw, MIN), chase: over(a.ch, a.out, MIN), avg: over(a.h, a.ab, MIN), xwoba: over(a.xw, a.den, MIN), ev: exits.length >= MIN ? mean(exits.map(p => p.exit)) : null, hard: over(a.hard, a.bip, MIN), gb: over(a.gb, a.bip, MIN) }]
  })
}
