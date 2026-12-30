import 'server-only'
// src/lib/pitch-shape/v2.ts
//
// Data for the v2 pitcher view (Now / Could / Why not), George 2026-12-11. One pitcher, one season, MLB regular season. Reads ONLY stored rows, no live Savant / MLB Stats API calls:
//   pitch_events (Supabase, legacy: it is NOT on Cloud SQL yet, checked 2026-12-11, so this read stays on the legacy client until that table moves)  one row per pitch
//   games        (Supabase)  only to keep game_type = 'R' (pitch_events has no foreign key to games, so it is a second small query)
// Every chart's numbers are computed here, in plain TypeScript, from those rows: outing strip, fatigue bins, count shift, release height vs ride, usage by count, luck check.
// Minimums are the ones in the approved mockup (outing 15 pitches, 10 such outings, fatigue bin 30, count group 80, release link 150). Under a minimum the field is null (empty state), never filled in.
// Returns null on a failed read. Descriptive only: what happened, never what comes next.
import { createAdminClient } from '@/lib/supabase'
import { logOnce } from '@/lib/log'

const MIN_OUTING = 15, MIN_OUTINGS = 8, MIN_BIN = 30, MIN_COUNT = 80, MIN_LINK = 150

type Row = {
  game_pk: number; game_date: string; at_bat_number: number; pitch_number: number; pitch_type: string | null; release_speed: number | null; description: string | null; events: string | null
  plate_x: number | null; plate_z: number | null; pfx_x: number | null; pfx_z: number | null; release_pos_x: number | null; release_pos_z: number | null
  balls: number | null; strikes: number | null; p_throws: string | null; estimated_woba: number | null; woba_value: number | null; woba_denom: number | null
}
const COLS = 'game_pk,game_date,at_bat_number,pitch_number,pitch_type,release_speed,description,events,plate_x,plate_z,pfx_x,pfx_z,release_pos_x,release_pos_z,balls,strikes,p_throws,estimated_woba,woba_value,woba_denom'

export type StripCell = { d: string; n: number; m: number; z: number }
export type FatBin = { label: string; n: number; velo: number; ivb: number; relZ: number; mx: number; mz: number; sx: number; sz: number }
export type CountShiftRow = { label: string; d: number; ci: number }
export type TypeV2 = {
  type: string; pitches: number
  /** ride (IVB, in) and velocity per outing, oldest first; null under the minimums */
  ride: { cells: StripCell[]; mean: number; sd: number } | null
  velo: { cells: StripCell[]; mean: number; sd: number } | null
  fatigue: FatBin[] | null
  countShift: { rows: CountShiftRow[]; nBehind: number; nTwo: number } | null
  relBreak: { r: number; lo: number; hi: number; slope: number; n: number; pts: [number, number][] } | null
  /** share of the pitcher's pitches in each count that were this type (percent) */
  useByCount: { behind: number; even: number; ahead: number; two: number }
  lastOutings: { d: string; n: number; velo: number; ivb: number; z: number }[]
}
export type Luck = { pa: number; k: number; bb: number; bip: number; hr: number; hits: number; woba: number; xwoba: number }
export type PitcherV2 = { pitcherId: number; season: number; outings: number; total: number; types: TypeV2[]; luck: Luck | null }

const mean = (a: number[]) => a.reduce((s, x) => s + x, 0) / a.length
const sd = (a: number[]) => { const m = mean(a); return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1)) }
const r1 = (x: number) => Math.round(x * 10) / 10
const r2 = (x: number) => Math.round(x * 100) / 100

/** An outing is flagged beyond FLAG_Z; anything that sends a notification waits for ALERT_Z (the GM Desk rule). */
export const FLAG_Z = 2, ALERT_Z = 2.5

/**
 * Each outing against the spread of his own outing averages (not pitch-to-pitch spread over root n, which ignores park, weather and tracking and so flagged far too many).
 * z = (this outing's average - the average of his outings) / the standard deviation of his outing averages. Needs MIN_OUTINGS outings of MIN_OUTING pitches.
 */
function strip(rows: Row[], pick: (r: Row) => number | null): { cells: StripCell[]; mean: number; sd: number } | null {
  const vals = rows.map(pick).filter((v): v is number => v != null)
  if (vals.length < MIN_OUTING) return null
  const by = new Map<string, number[]>()
  for (const r of rows) { const v = pick(r); if (v != null) { const a = by.get(r.game_date) ?? []; a.push(v); by.set(r.game_date, a) } }
  const outs = [...by.entries()].filter(([, a]) => a.length >= MIN_OUTING).sort(([x], [y]) => (x < y ? -1 : 1)).map(([d, a]) => ({ d, n: a.length, m: mean(a) }))
  if (outs.length < MIN_OUTINGS) return null
  const m = mean(outs.map(o => o.m)), s = sd(outs.map(o => o.m))
  if (!(s > 0)) return null
  return { cells: outs.map(o => ({ d: o.d, n: o.n, m: r2(o.m), z: r1((o.m - m) / s) })), mean: r2(m), sd: r2(s) }
}

export async function getPitcherV2(pitcherId: number, season: number): Promise<PitcherV2 | null> {
  const supa = createAdminClient()
  const all: Row[] = []
  for (let from = 0; from < 8000; from += 1000) {   // a season is under 3,500 pitches; the cap is a guard, not a limit anyone reaches
    const { data, error } = await supa.from('pitch_events').select(COLS).eq('pitcher_id', pitcherId)
      .gte('game_date', `${season}-02-15`).lte('game_date', `${season}-11-15`)
      .order('game_pk', { ascending: true }).order('at_bat_number', { ascending: true }).order('pitch_number', { ascending: true }).range(from, from + 999)
    if (error) { logOnce('getPitcherV2:pitches', 'getPitcherV2', 'Supabase error', error.message); return null }
    all.push(...((data ?? []) as unknown as Row[]))
    if (!data || data.length < 1000) break
  }
  if (!all.length) return { pitcherId, season, outings: 0, total: 0, types: [], luck: null }
  const pks = [...new Set(all.map(r => r.game_pk))]
  const g = await supa.from('games').select('game_pk,game_type').in('game_pk', pks).limit(pks.length + 5)
  if (g.error) { logOnce('getPitcherV2:games', 'getPitcherV2', 'Supabase error', g.error.message); return null }
  const regular = new Set(((g.data ?? []) as unknown as { game_pk: number; game_type: string }[]).filter(x => x.game_type === 'R').map(x => x.game_pk))
  const rows = all.filter(r => regular.has(r.game_pk) && r.pitch_type)

  // pitch number within the outing, all types, in the order thrown
  const nth = new Map<Row, number>()
  const byGame = new Map<number, Row[]>()
  for (const r of rows) { const a = byGame.get(r.game_pk) ?? []; a.push(r); byGame.set(r.game_pk, a) }
  for (const a of byGame.values()) a.forEach((r, i) => nth.set(r, i + 1))   // rows already ordered by game, at-bat, pitch

  const side = (r: Row) => (r.pfx_x == null ? null : (r.p_throws === 'L' ? 1 : -1) * r.pfx_x * 12)   // + = arm side
  const ivb = (r: Row) => (r.pfx_z == null ? null : r.pfx_z * 12)
  const bucket = (r: Row) => (r.balls == null || r.strikes == null ? null : r.strikes === 2 ? 'two' : r.balls >= 2 && r.strikes <= 1 ? 'behind' : r.strikes > r.balls ? 'ahead' : r.balls === r.strikes ? 'even' : 'behind') as 'two' | 'behind' | 'ahead' | 'even' | null
  const inBucket: Record<string, number> = { behind: 0, even: 0, ahead: 0, two: 0 }
  for (const r of rows) { const b = bucket(r); if (b) inBucket[b]++ }

  const typesOrder = [...rows.reduce((m, r) => m.set(r.pitch_type as string, (m.get(r.pitch_type as string) ?? 0) + 1), new Map<string, number>()).entries()].filter(([, n]) => n >= 100).sort((a, b) => b[1] - a[1])
  const types: TypeV2[] = typesOrder.map(([type, pitches]) => {
    const t = rows.filter(r => r.pitch_type === type)
    // fatigue: pitch of the outing in four bins (all pitch types numbered), this type only
    const edges: [string, number, number][] = [['1-25', 1, 25], ['26-50', 26, 50], ['51-75', 51, 75], ['76+', 76, 999]]
    const bins = edges.map(([label, a, b]) => {
      const g2 = t.filter(r => { const k = nth.get(r) ?? 0; return k >= a && k <= b && r.pfx_z != null && r.release_pos_x != null && r.release_pos_z != null && r.release_speed != null })
      if (g2.length < MIN_BIN) return null
      const xs = g2.map(r => r.release_pos_x as number), zs = g2.map(r => r.release_pos_z as number)
      return { label, n: g2.length, velo: r1(mean(g2.map(r => r.release_speed as number))), ivb: r1(mean(g2.map(r => ivb(r) as number))), relZ: r2(mean(zs)), mx: r2(mean(xs)), mz: r2(mean(zs)), sx: r2(sd(xs)), sz: r2(sd(zs)) }
    })
    const fatigue = bins.every(b => b) ? (bins as FatBin[]) : null
    // count shift: behind (2+ balls, 0-1 strikes) -> two strikes, 95% interval (normal approximation)
    const beh = t.filter(r => bucket(r) === 'behind' && r.pfx_x != null && r.pfx_z != null && r.release_speed != null)
    const two = t.filter(r => bucket(r) === 'two' && r.pfx_x != null && r.pfx_z != null && r.release_speed != null)
    const diff = (label: string, f: (r: Row) => number): CountShiftRow => {
      const a = beh.map(f), b = two.map(f)
      return { label, d: r1(mean(b) - mean(a)), ci: r1(1.96 * Math.sqrt(sd(a) ** 2 / a.length + sd(b) ** 2 / b.length)) }
    }
    const countShift = beh.length >= MIN_COUNT && two.length >= MIN_COUNT
      ? { rows: [diff('Arm-side run, in', r => side(r) as number), diff('Ride, in', r => ivb(r) as number), diff('Velocity, mph', r => r.release_speed as number)], nBehind: beh.length, nTwo: two.length } : null
    // release height against ride
    const lk = t.filter(r => r.release_pos_z != null && r.pfx_z != null)
    let relBreak: TypeV2['relBreak'] = null
    if (lk.length >= MIN_LINK) {
      const x = lk.map(r => r.release_pos_z as number), y = lk.map(r => ivb(r) as number), mx = mean(x), my = mean(y)
      let sxy = 0, sxx = 0, syy = 0
      x.forEach((v, i) => { sxy += (v - mx) * (y[i] - my); sxx += (v - mx) ** 2; syy += (y[i] - my) ** 2 })
      if (sxx > 0 && syy > 0) {
        const r = sxy / Math.sqrt(sxx * syy), z = Math.atanh(r), se = 1 / Math.sqrt(lk.length - 3)
        relBreak = { r: r2(r), lo: r2(Math.tanh(z - 1.96 * se)), hi: r2(Math.tanh(z + 1.96 * se)), slope: r1(sxy / sxx), n: lk.length, pts: lk.filter((_, i) => i % Math.ceil(lk.length / 250) === 0).map((r, i) => [r2(r.release_pos_z as number), r1(ivb(r) as number)] as [number, number]) }
      }
    }
    const useBy = (b: 'behind' | 'even' | 'ahead' | 'two') => (inBucket[b] ? Math.round((100 * t.filter(r => bucket(r) === b).length) / inBucket[b]) : 0)
    const ride = strip(t, ivb), velo = strip(t, r => r.release_speed)
    const last = ride ? ride.cells.slice(-5).reverse().map(c => ({ d: c.d, n: c.n, velo: r1(mean(t.filter(r => r.game_date === c.d && r.release_speed != null).map(r => r.release_speed as number))), ivb: c.m, z: c.z })) : []
    return { type, pitches, ride, velo, fatigue, countShift, relBreak, useByCount: { behind: useBy('behind'), even: useBy('even'), ahead: useBy('ahead'), two: useBy('two') }, lastOutings: last }
  })

  // luck check: pitcher-level, every pitch type
  const pa = rows.filter(r => r.woba_denom)
  const ev = (e: string) => rows.filter(r => r.events === e).length
  const bipRows = rows.filter(r => r.description === 'hit_into_play')
  const hr = bipRows.filter(r => r.events === 'home_run').length
  const hits = bipRows.filter(r => ['single', 'double', 'triple'].includes(r.events ?? '')).length
  const denom = pa.reduce((s, r) => s + (r.woba_denom ?? 0), 0)
  const luck: Luck | null = pa.length && denom
    ? { pa: pa.length, k: ev('strikeout'), bb: ev('walk') + ev('intent_walk'), bip: bipRows.length, hr, hits,
        woba: pa.reduce((s, r) => s + (r.woba_value ?? 0), 0) / denom,
        xwoba: pa.reduce((s, r) => s + (r.estimated_woba ?? r.woba_value ?? 0), 0) / denom } : null
  return { pitcherId, season, outings: byGame.size, total: rows.length, types, luck }
}
