// src/lib/pitching-lab/league-zones.ts
//
// Reads league_zone17 (scripts/sql/create_league_zone17_gcp.sql; single writer scripts/build_league_zone17.py) for the Location tab's
// "Against the league" panel: every MLB pitcher's pitches in the 17 zones, filtered like the pitcher's own view (hand, pitch type, hitter
// side, count state) and summed per zone. Server only (Cloud SQL). Returns null when the table is missing or empty: the panel then shows
// an empty state, never invented numbers.

import 'server-only'
import { getGcpSqlPool } from '@/lib/gcp-sql'
import { ZONES17, type Agg17, type CountState, type Zone17 } from '@/lib/pitching-lab/zones17'

export type LeagueZones = { season: number; days: number; lastDay: string | null; pitches: number; by: Record<Zone17, Agg17>
  // With split = 'pitch': the same zones for each pitch type, so a caller can weight the league to a pitcher's own mix.
  byPitch?: Record<string, Record<Zone17, Agg17>> }

// Count states as SQL on the stored balls / strikes (fixed strings, never user text). Must match COUNT_STATES in zones17.ts.
const COUNT_SQL: Record<CountState, string> = {
  first: 'balls = 0 AND strikes = 0',
  ahead: 'strikes > balls',
  even: 'balls > 0 AND balls = strikes',
  behind: 'balls > strikes',
  two: 'strikes = 2',
}
const SUMS = ['n', 'swings', 'whiffs', 'called', 'cs', 'ab', 'hits', 'bases', 'woba', 'xwoba', 'den', 'bbe', 'hard', 'ev_sum', 'la_sum', 'la_n', 'lsa_n', 'barrels', 'bbt_n', 'gb'] as const

export async function getLeagueZones(q: { season: number; throws: 'L' | 'R'; pitchType: string | null; stand: 'L' | 'R' | null; count: CountState | null; split?: 'pitch' }): Promise<LeagueZones | null> {
  const pool = getGcpSqlPool()
  if (!pool) { console.error('[getLeagueZones] DB error: no Cloud SQL URL set'); return null }
  const where = ['season = $1', 'p_throws = $2']
  const args: (string | number)[] = [q.season, q.throws]
  if (q.pitchType) { args.push(q.pitchType); where.push(`pitch_type = $${args.length}`) }
  if (q.stand) { args.push(q.stand); where.push(`stand = $${args.length}`) }
  if (q.count) where.push(COUNT_SQL[q.count])
  try {
    const [rows, days] = await Promise.all([
      pool.query(q.split === 'pitch'
        ? `SELECT pitch_type, zone, ${SUMS.map(c => `SUM(${c}) AS ${c}`).join(', ')} FROM league_zone17 WHERE ${where.join(' AND ')} GROUP BY pitch_type, zone LIMIT 600`
        : `SELECT zone, ${SUMS.map(c => `SUM(${c}) AS ${c}`).join(', ')} FROM league_zone17 WHERE ${where.join(' AND ')} GROUP BY zone LIMIT 20`, args),
      pool.query(`SELECT COUNT(*)::int AS days, MAX(game_date)::text AS last FROM league_zone17_days WHERE season = $1 AND pitches > 0`, [q.season]),
    ])
    if (!rows.rows.length) return null
    const blank = () => Object.fromEntries(ZONES17.map(z => [z, emptyRow()])) as Record<Zone17, Agg17>
    const by = blank()
    const byPitch: Record<string, Record<Zone17, Agg17>> = {}
    let pitches = 0
    for (const r of rows.rows) {
      if (!(ZONES17 as readonly string[]).includes(r.zone)) continue
      if (q.split === 'pitch') {
        const t = String(r.pitch_type)
        fill((byPitch[t] ??= blank())[r.zone as Zone17], r)
        addInto(by[r.zone as Zone17], byPitch[t][r.zone as Zone17])
        pitches += Number(r.n)
        continue
      }
      const a = by[r.zone as Zone17]
      a.n = Number(r.n); a.swings = Number(r.swings); a.whiffs = Number(r.whiffs); a.takes = a.n - a.swings
      a.called = Number(r.called); a.cs = Number(r.cs); a.ab = Number(r.ab); a.hits = Number(r.hits); a.bases = Number(r.bases)
      a.woba = Number(r.woba); a.xwoba = Number(r.xwoba); a.den = Number(r.den); a.bbe = Number(r.bbe); a.hard = Number(r.hard)
      a.evSum = Number(r.ev_sum); a.laSum = Number(r.la_sum); a.laN = Number(r.la_n); a.lsaN = Number(r.lsa_n); a.barrels = Number(r.barrels)
      a.bbtN = Number(r.bbt_n); a.gb = Number(r.gb)
      pitches += a.n
    }
    return { season: q.season, days: Number(days.rows[0]?.days ?? 0), lastDay: days.rows[0]?.last ?? null, pitches, by, ...(q.split === 'pitch' ? { byPitch } : {}) }
  } catch (e) {
    console.error('[getLeagueZones] DB error:', (e as Error).message)
    return null
  }
}
const emptyRow = (): Agg17 => ({ n: 0, swings: 0, whiffs: 0, takes: 0, called: 0, ab: 0, hits: 0, bases: 0, woba: 0, xwoba: 0, den: 0, bbe: 0, hard: 0, cs: 0, evSum: 0, laSum: 0, laN: 0, lsaN: 0, barrels: 0, bbtN: 0, gb: 0 })
function fill(a: Agg17, r: Record<string, unknown>) {
  a.n = Number(r.n); a.swings = Number(r.swings); a.whiffs = Number(r.whiffs); a.takes = a.n - a.swings
  a.called = Number(r.called); a.cs = Number(r.cs); a.ab = Number(r.ab); a.hits = Number(r.hits); a.bases = Number(r.bases)
  a.woba = Number(r.woba); a.xwoba = Number(r.xwoba); a.den = Number(r.den); a.bbe = Number(r.bbe); a.hard = Number(r.hard)
  a.evSum = Number(r.ev_sum); a.laSum = Number(r.la_sum); a.laN = Number(r.la_n); a.lsaN = Number(r.lsa_n); a.barrels = Number(r.barrels)
  a.bbtN = Number(r.bbt_n); a.gb = Number(r.gb)
}
function addInto(to: Agg17, from: Agg17) { for (const k of Object.keys(to) as (keyof Agg17)[]) to[k] += from[k] }

/* ------------------------------------------------------------------ one hitter (batter_zone17, same writer) */
export type BatterZones = {
  batter: number; seasons: number[]; pitches: number
  /** His pitches by the side he batted from, pitch type and zone, against pitchers of the asked hand. */
  byStand: Partial<Record<'L' | 'R', Record<string, Record<Zone17, Agg17>>>>
  stands: Record<'L' | 'R', number>
}
export async function getBatterZones(q: { batter: number; seasons: number[]; throws: 'L' | 'R'; count: CountState | null }): Promise<BatterZones | null> {
  const pool = getGcpSqlPool()
  if (!pool) { console.error('[getBatterZones] DB error: no Cloud SQL URL set'); return null }
  const where = ['season = ANY($1::smallint[])', 'batter = $2', 'p_throws = $3']
  if (q.count) where.push(COUNT_SQL[q.count])
  try {
    const res = await pool.query(
      `SELECT stand, pitch_type, zone, ${SUMS.map(c => `SUM(${c}) AS ${c}`).join(', ')} FROM batter_zone17 WHERE ${where.join(' AND ')} GROUP BY stand, pitch_type, zone LIMIT 1300`,
      [q.seasons, q.batter, q.throws])
    if (!res.rows.length) return null
    const blank = () => Object.fromEntries(ZONES17.map(z => [z, emptyRow()])) as Record<Zone17, Agg17>
    const out: BatterZones = { batter: q.batter, seasons: q.seasons, pitches: 0, byStand: {}, stands: { L: 0, R: 0 } }
    for (const r of res.rows) {
      const st = r.stand === 'L' ? 'L' : r.stand === 'R' ? 'R' : null
      if (!st || !(ZONES17 as readonly string[]).includes(r.zone)) continue
      const side = (out.byStand[st] ??= {})
      fill((side[String(r.pitch_type)] ??= blank())[r.zone as Zone17], r)
      out.stands[st] += Number(r.n); out.pitches += Number(r.n)
    }
    return out
  } catch (e) {
    console.error('[getBatterZones] DB error:', (e as Error).message)
    return null
  }
}
