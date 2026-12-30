// src/components/lab-profile/trendsData.ts
//
// The maths behind the Trends tab. Everything is a count over the pitch log; nothing is fitted or estimated. A rate is a sum of
// numerators over a sum of denominators, so a rolling window pools pitches rather than averaging averages.

import type { RawPitch } from '@/lib/pitcher-pitch-log'
import allStar from '@/lib/lab-profile/all-star-dates.json'

export type Outing = { date: string; season: number; ps: RawPitch[]; rest: number | null }
export type Grain = 'outing' | 'month' | 'season'
export type Bucket = { key: string; label: string; date: string; season: number; ps: RawPitch[]; outings: number }
export type Measure = { key: string; label: string; unit: string; digits: number; min: number; of: string; per: (p: RawPitch) => [number, number] }

const SWING = new Set(['hit_into_play', 'foul', 'foul_tip', 'swinging_strike', 'swinging_strike_blocked', 'foul_bunt', 'missed_bunt'])
const WHIFF = new Set(['swinging_strike', 'swinging_strike_blocked', 'missed_bunt', 'foul_tip'])
const inZone = (z: string) => Number(z) >= 1 && Number(z) <= 9
const num = (v: number | null): [number, number] => (v != null && Number.isFinite(v) ? [v, 1] : [0, 0])
const flag = (b: boolean): number => (b ? 100 : 0)
const inPlay = (p: RawPitch) => p.description === 'hit_into_play'

export const M: Record<string, Measure> = {
  velo: { key: 'velo', label: 'Velocity', unit: ' mph', digits: 1, min: 8, of: 'pitches', per: p => num(p.velo) },
  spin: { key: 'spin', label: 'Spin rate', unit: ' rpm', digits: 0, min: 8, of: 'pitches', per: p => num(p.spinRate) },
  relz: { key: 'relz', label: 'Release height', unit: ' ft', digits: 2, min: 8, of: 'pitches', per: p => num(p.releasePosZ) },
  relx: { key: 'relx', label: 'Release side', unit: ' ft', digits: 2, min: 8, of: 'pitches', per: p => num(p.releasePosX) },
  arm: { key: 'arm', label: 'Arm angle', unit: '°', digits: 1, min: 8, of: 'pitches', per: p => num(p.armAngle) },
  ext: { key: 'ext', label: 'Extension', unit: ' ft', digits: 2, min: 8, of: 'pitches', per: p => num(p.extension) },
  ivb: { key: 'ivb', label: 'Rise (induced vertical break)', unit: '"', digits: 1, min: 8, of: 'pitches', per: p => (p.pfx ? [p.pfx[1] * 12, 1] : [0, 0]) },
  hb: { key: 'hb', label: 'Side break (catcher’s view)', unit: '"', digits: 1, min: 8, of: 'pitches', per: p => (p.pfx ? [p.pfx[0] * 12, 1] : [0, 0]) },
  whiff: { key: 'whiff', label: 'Whiff rate', unit: '%', digits: 1, min: 6, of: 'swings', per: p => (SWING.has(p.description ?? '') ? [flag(WHIFF.has(p.description ?? '')), 1] : [0, 0]) },
  csw: { key: 'csw', label: 'Called + swinging strikes', unit: '%', digits: 1, min: 8, of: 'pitches', per: p => [flag(p.description === 'called_strike' || WHIFF.has(p.description ?? '')), 1] },
  zone: { key: 'zone', label: 'Zone rate', unit: '%', digits: 1, min: 8, of: 'pitches', per: p => (p.zone ? [flag(inZone(p.zone)), 1] : [0, 0]) },
  chase: { key: 'chase', label: 'Chase rate', unit: '%', digits: 1, min: 6, of: 'pitches outside the zone', per: p => (p.zone && !inZone(p.zone) ? [flag(SWING.has(p.description ?? '')), 1] : [0, 0]) },
  xwoba: { key: 'xwoba', label: 'xwOBA against', unit: '', digits: 3, min: 5, of: 'plate appearances', per: p => (p.wobaDen != null && p.wobaDen > 0 ? [inPlay(p) && p.xwoba != null ? p.xwoba : p.woba ?? 0, p.wobaDen] : [0, 0]) },
  hard: { key: 'hard', label: 'Hard-hit rate (95+ mph)', unit: '%', digits: 1, min: 5, of: 'balls in play', per: p => (inPlay(p) && p.exitVelo != null ? [flag(p.exitVelo >= 95), 1] : [0, 0]) },
  ev: { key: 'ev', label: 'Exit speed', unit: ' mph', digits: 1, min: 5, of: 'balls in play', per: p => (inPlay(p) ? num(p.exitVelo) : [0, 0]) },
}

export function pool(ps: RawPitch[], per: Measure['per']): { v: number | null; n: number } {
  let a = 0, b = 0
  for (const p of ps) { const [x, y] = per(p); a += x; b += y }
  return { v: b > 0 ? a / b : null, n: b }
}
export const fmt = (m: Measure, v: number | null) => (v == null ? '—' : m.digits === 3 ? v.toFixed(3).replace(/^0\./, '.') : `${v.toFixed(m.digits)}${m.unit}`)

const day = (iso: string) => Date.parse(`${iso}T00:00:00Z`)
export const dayLabel = (iso: string, withYear = false) => new Date(day(iso)).toLocaleDateString('en-US', { day: 'numeric', month: 'short', ...(withYear ? { year: '2-digit' } : {}), timeZone: 'UTC' })

export function outingsOf(pitches: RawPitch[]): Outing[] {
  const by = new Map<string, RawPitch[]>()
  for (const p of pitches) { if (!by.has(p.date)) by.set(p.date, []); by.get(p.date)!.push(p) }
  const dates = [...by.keys()].sort()
  return dates.map((date, i) => {
    const season = Number(date.slice(0, 4)), prev = dates[i - 1]
    // days between outings with nothing in between: 4 means four full days off
    const rest = prev && prev.startsWith(String(season)) ? Math.round((day(date) - day(prev)) / 86400000) - 1 : null
    return { date, season, ps: by.get(date)!, rest }
  })
}

export function bucketsOf(outings: Outing[], grain: Grain, career: boolean): Bucket[] {
  if (grain === 'outing') return outings.map(o => ({ key: o.date, label: dayLabel(o.date, career), date: o.date, season: o.season, ps: o.ps, outings: 1 }))
  const by = new Map<string, Outing[]>()
  for (const o of outings) { const k = grain === 'month' ? o.date.slice(0, 7) : String(o.season); if (!by.has(k)) by.set(k, []); by.get(k)!.push(o) }
  return [...by].map(([key, os]) => ({
    key, date: os[0].date, season: os[0].season, outings: os.length, ps: os.flatMap(o => o.ps),
    label: grain === 'season' ? key : new Date(day(os[0].date)).toLocaleDateString('en-US', { month: 'short', ...(career ? { year: '2-digit' } : {}), timeZone: 'UTC' }),
  }))
}

/** Each point pools the pitches of the last `n` buckets of the same season. */
export const rolled = (b: Bucket[], n: number): Bucket[] => (n <= 1 ? b : b.map((x, i) => ({ ...x, ps: b.slice(Math.max(0, i - n + 1), i + 1).filter(y => y.season === x.season).flatMap(y => y.ps) })))

/* ── event markers: each one is a stated rule over the outings, with the numbers that triggered it ── */
export type MarkerKind = 'allstar' | 'season' | 'arsenal' | 'shift' | 'il' | 'trade'
export type Marker = { kind: MarkerKind; date: string; short: string; title: string; rule: string; math: [string, string][] }
export type Event = { kind: 'il' | 'trade'; date: string; end: string | null; text: string }
export const MARKER_LABEL: Record<MarkerKind, string> = { allstar: 'All-Star break', season: 'New season', arsenal: 'Arsenal change', shift: 'Velocity or release shift', il: 'Injured list', trade: 'Trade' }

const share = (os: Outing[], type: string) => { const all = os.reduce((s, o) => s + o.ps.length, 0), n = os.reduce((s, o) => s + o.ps.filter(p => p.pitchType === type).length, 0); return { n, all, pct: all ? (n / all) * 100 : 0 } }
const WIN = 4

export function markersOf(outings: Outing[], events: Event[], names: Record<string, string>): Marker[] {
  const out: Marker[] = []
  const name = (t: string) => names[t] ?? t
  const seasons = [...new Set(outings.map(o => o.season))]
  for (const y of seasons) {
    const inY = outings.filter(o => o.season === y)
    if (y !== seasons[0]) out.push({ kind: 'season', date: inY[0].date, short: String(y), title: `${y} season`, rule: 'The first outing of a new season.', math: [['First outing', dayLabel(inY[0].date, true)]] })
    const star = (allStar as Record<string, string>)[String(y)]
    if (star && inY.some(o => o.date < star) && inY.some(o => o.date > star)) out.push({ kind: 'allstar', date: star, short: 'ASB', title: `All-Star break ${y}`, rule: 'The date of the All-Star Game, from MLB’s season calendar.', math: [['All-Star Game', dayLabel(star, true)]] })
  }
  // A pitch arrives when it was under 2% of the previous four outings and is at least 5% of the next four (and the reverse for leaving).
  const types = [...new Set(outings.flatMap(o => o.ps.map(p => p.pitchType)))].filter(t => t && t !== 'PO' && t !== 'UN')
  for (const t of types) {
    let last = -WIN
    for (let i = WIN; i + WIN <= outings.length; i++) {
      if (i - last < WIN) continue
      const before = share(outings.slice(i - WIN, i), t), after = share(outings.slice(i, i + WIN), t)
      const added = before.pct < 2 && after.pct >= 5 && outings[i].ps.some(p => p.pitchType === t)
      const dropped = before.pct >= 5 && after.pct < 2 && !outings[i].ps.some(p => p.pitchType === t)
      if (!added && !dropped) continue
      last = i
      out.push({ kind: 'arsenal', date: outings[i].date, short: `${added ? '+' : '−'}${t}`, title: `${name(t)} ${added ? 'comes in' : 'goes out'}`,
        rule: added ? 'Under 2% of pitches over the previous four outings, at least 5% over the next four.' : 'At least 5% of pitches over the previous four outings, under 2% over the next four.',
        math: [['Previous 4 outings', `${before.pct.toFixed(1)}% (${before.n} of ${before.all})`], ['Next 4 outings', `${after.pct.toFixed(1)}% (${after.n} of ${after.all})`]] })
    }
  }
  // Shifts: the main fastball's average over four outings against the four before, and still there in the four after that.
  const count = new Map<string, number>()
  for (const o of outings) for (const p of o.ps) if (['FF', 'SI', 'FC'].includes(p.pitchType)) count.set(p.pitchType, (count.get(p.pitchType) ?? 0) + 1)
  const fb = [...count].sort((a, b) => b[1] - a[1])[0]?.[0]
  if (fb) {
    const checks: [Measure, number, string][] = [[M.velo, 1, 'velocity'], [M.relz, 0.2, 'release height'], [M.relx, 0.25, 'release side'], [M.arm, 3, 'arm angle']]
    for (const [m, floor, word] of checks) {
      let last = -WIN * 2
      for (let i = WIN; i + WIN * 2 <= outings.length; i++) {
        if (i - last < WIN * 2 || outings[i - WIN].season !== outings[i + WIN * 2 - 1].season) continue
        const win = (from: number) => pool(outings.slice(from, from + WIN).flatMap(o => o.ps.filter(p => p.pitchType === fb)), m.per)
        const a = win(i - WIN), b = win(i), c = win(i + WIN)
        if (a.v == null || b.v == null || c.v == null || a.n < 40 || b.n < 40) continue
        const d = b.v - a.v, held = c.v - a.v
        // the step has to be at this outing, not the middle of a slow drift
        const edge = pool(outings[i].ps.filter(p => p.pitchType === fb), m.per)
        if (Math.abs(d) < floor || Math.sign(held) !== Math.sign(d) || Math.abs(held) < floor * 0.75 || edge.v == null || Math.abs(edge.v - a.v) < floor * 0.75) continue
        last = i
        out.push({ kind: 'shift', date: outings[i].date, short: `${d > 0 ? '▲' : '▼'} ${word.split(' ').at(-1)}`, title: `${name(fb)} ${word} ${d > 0 ? 'up' : 'down'}`,
          rule: `${name(fb)} average over four outings moved at least ${fmt(m, floor)} from the four before, and was still moved in the four after those (same season).`,
          math: [['Four before', `${fmt(m, a.v)} (${a.n} pitches)`], ['Four from here', `${fmt(m, b.v)} (${b.n})`], ['Four after that', `${fmt(m, c.v)} (${c.n})`], ['Change', fmt(m, d)]] })
      }
    }
  }
  const first = outings[0]?.date, lastDate = outings.at(-1)?.date
  for (const e of events) {
    if (!first || !lastDate || (e.end ?? e.date) < first || e.date > lastDate) continue
    out.push({ kind: e.kind, date: e.date, short: e.kind === 'il' ? 'IL' : 'Trade', title: e.kind === 'il' ? 'Injured list' : 'Trade', rule: 'From MLB’s transaction log.', math: [[dayLabel(e.date, true), e.text], ...(e.end ? [['Came off', dayLabel(e.end, true)] as [string, string]] : [])] })
  }
  return out.sort((a, b) => (a.date < b.date ? -1 : 1))
}

/* ── "against what": the groups a measure is compared across ── */
export type Cond = { day_night: string | null; sky: string | null; temp_f: number | null; wind_mph: number | null; wind_dir: string | null; turf_type: string | null; roof_type: string | null }
export type Day = { rest: number | null; c: Cond | null }
type Test = (p: RawPitch, d: Day) => boolean
export type Factor = { key: string; label: string; pro: boolean; ordered: boolean; weather?: boolean; groups: [string, Test][]; numeric?: { label: string; of: (d: Day) => number | null } }

const indoors = (c: Cond) => c.sky === 'Roof Closed' || c.sky === 'Dome'
const rest = (lo: number, hi: number): Test => (_, d) => d.rest != null && d.rest >= lo && d.rest <= hi
const temp = (lo: number, hi: number): Test => (_, d) => d.c?.temp_f != null && d.c.temp_f >= lo && d.c.temp_f <= hi
const wind = (test: (dir: string) => boolean): Test => (_, d) => !!d.c && !indoors(d.c) && (d.c.wind_mph ?? 0) > 0 && test(d.c.wind_dir ?? '')
const sky = (re: RegExp): Test => (_, d) => re.test(d.c?.sky ?? '')

export const FACTORS: Factor[] = [
  { key: 'time', label: 'Over time', pro: false, ordered: true, groups: [] },
  { key: 'rest', label: 'Days of rest', pro: false, ordered: true, numeric: { label: 'Days off before the outing', of: d => d.rest },
    groups: [['0–1 days', rest(0, 1)], ['2–3 days', rest(2, 3)], ['4 days', rest(4, 4)], ['5 days', rest(5, 5)], ['6 or more', rest(6, 999)]] },
  { key: 'daynight', label: 'Day or night', pro: true, ordered: false, weather: true, groups: [['Day', (_, d) => d.c?.day_night === 'day'], ['Night', (_, d) => d.c?.day_night === 'night']] },
  { key: 'temp', label: 'Temperature', pro: true, ordered: true, weather: true, numeric: { label: 'Temperature (°F)', of: d => d.c?.temp_f ?? null },
    groups: [['Under 60°F', temp(-50, 59)], ['60–69°F', temp(60, 69)], ['70–79°F', temp(70, 79)], ['80–89°F', temp(80, 89)], ['90°F and up', temp(90, 150)]] },
  { key: 'wind', label: 'Wind', pro: true, ordered: false, weather: true, numeric: { label: 'Wind speed (mph, open air)', of: d => (d.c && !indoors(d.c) ? d.c.wind_mph : null) },
    groups: [['Out to centre', wind(x => x === 'Out To CF')], ['In from centre', wind(x => x === 'In From CF')], ['Out to a corner', wind(x => x === 'Out To LF' || x === 'Out To RF')],
      ['In from a corner', wind(x => x === 'In From LF' || x === 'In From RF')], ['Across', wind(x => x === 'L To R' || x === 'R To L')], ['Calm or indoors', (_, d) => !!d.c && (indoors(d.c) || (d.c.wind_mph ?? 0) === 0)]] },
  { key: 'sky', label: 'Sky', pro: true, ordered: false, weather: true, groups: [['Sunny or clear', sky(/sunny|clear/i)], ['Cloudy or overcast', sky(/cloudy|overcast/i)], ['Rain, drizzle or snow', sky(/rain|drizzle|snow/i)], ['Roof closed or dome', sky(/roof|dome/i)]] },
  { key: 'roof', label: 'Roof', pro: true, ordered: false, weather: true, groups: [['Open-air park', (_, d) => d.c?.roof_type === 'Open'], ['Retractable, open', (_, d) => d.c?.roof_type === 'Retractable' && !indoors(d.c)],
    ['Retractable, closed', (_, d) => d.c?.roof_type === 'Retractable' && d.c.sky === 'Roof Closed'], ['Dome', (_, d) => d.c?.roof_type === 'Dome']] },
  { key: 'turf', label: 'Grass or turf', pro: true, ordered: false, weather: true, groups: [['Grass', (_, d) => d.c?.turf_type === 'Grass'], ['Artificial turf', (_, d) => d.c?.turf_type === 'Artificial Turf']] },
  { key: 'home', label: 'Home or road', pro: true, ordered: false, groups: [['Home', p => p.topBot === 'T'], ['Road', p => p.topBot === 'B']] },
  { key: 'side', label: 'Hitter side', pro: true, ordered: false, groups: [['Right-handed', p => p.stand === 'R'], ['Left-handed', p => p.stand === 'L']] },
  { key: 'inning', label: 'Inning', pro: true, ordered: true, groups: [1, 2, 3, 4, 5, 6, 7, 8, 9].map(i => [String(i), (p: RawPitch) => p.inning === i] as [string, Test]) },
  { key: 'tto', label: 'Time through the order', pro: true, ordered: true, groups: [['1st', p => p.tto === 1], ['2nd', p => p.tto === 2], ['3rd or later', p => (p.tto ?? 0) >= 3]] },
  { key: 'number', label: 'Pitch of the at-bat', pro: true, ordered: true, groups: [1, 2, 3, 4, 5, 6].map(i => [i === 6 ? '6th or later' : String(i), (p: RawPitch) => (i === 6 ? (p.pitchNumber ?? 0) >= 6 : p.pitchNumber === i)] as [string, Test]) },
  { key: 'count', label: 'Count', pro: true, ordered: false, groups: ['0-0', '1-0', '0-1', '2-0', '1-1', '0-2', '3-0', '2-1', '1-2', '3-1', '2-2', '3-2'].map(c => [c, (p: RawPitch) => `${p.balls}-${p.strikes}` === c] as [string, Test]) },
]

/** Pearson correlation over (x, y) pairs; null with fewer than 10 outings or no spread. */
export function pearson(pairs: [number, number][]): number | null {
  const n = pairs.length
  if (n < 10) return null
  const mx = pairs.reduce((s, p) => s + p[0], 0) / n, my = pairs.reduce((s, p) => s + p[1], 0) / n
  let xy = 0, xx = 0, yy = 0
  for (const [x, y] of pairs) { xy += (x - mx) * (y - my); xx += (x - mx) ** 2; yy += (y - my) ** 2 }
  return xx && yy ? xy / Math.sqrt(xx * yy) : null
}
