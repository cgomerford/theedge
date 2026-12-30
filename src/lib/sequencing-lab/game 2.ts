// src/lib/sequencing-lab/game.ts
//
// The Sequencing Lab's at-bat game (George, 2026-12-09: "an interactive tool like a game", combining Call the game, Guess the pitch and the free
// builder; simple score and streaks; any hitter or a hitter type). Server only: reads league_pitch_seq and league_batter_groups
// (scripts/sql/create_league_pitch_seq_gcp.sql; single writer scripts/build_league_sequences.py) in Cloud SQL.
//
//   getGameDeck   every real pitch for one pitcher hand and hitter side, counted by count, pitch type and 17-zone, with what happened on it
//                 (ball, called strike, swinging strike, foul, in play, hit by pitch) and, for balls in play, how the at-bat ended. Read once per game;
//                 the browser draws each called pitch's result from these counts, so a result is always something that happened to real pitches.
//                 A hitter or hitter group comes back as its own deck beside the league's; the browser blends the two with R(n) = n / (n + M).
//   getRandomAb   one real at-bat (3+ pitches) for Guess the pitch, with every pitch in order.
// Every number is a count of real pitches. Nothing is projected.

import 'server-only'
import { getGcpSqlPool } from '@/lib/gcp-sql'
import { resolveBatters } from '@/lib/pitcher-pitch-log'
import { HITTER_GROUPS, type AbPitch, type HitterGroup } from './builder'

/** [balls, strikes, pitch type, zone, pitches, ball, called strike, swinging strike, foul, in play hit, in play out, hit by pitch] */
export type DeckCell = [number, number, string, string, number, number, number, number, number, number, number, number]
/** [pitch type, zone, how the at-bat ended, pitches] for balls in play */
export type InPlayCell = [string, string, string, number]
export type Deck = { cells: DeckCell[]; inplay: InPlayCell[]; pitches: number }
export type GameDeck = { season: number; throws: 'L' | 'R'; stand: 'L' | 'R'; league: Deck; scope: Deck | null; scopeLabel: string | null }
export type GameScope = { batter?: number | null; group?: HitterGroup | null }
export type RandomAb = {
  gamePk: number; ab: number; date: string; pitcher: number; pitcherName: string | null; batter: number; batterName: string | null
  throws: 'L' | 'R'; stand: 'L' | 'R'; events: string | null; pitches: AbPitch[]
}

const GROUP_COL: Record<string, string> = { ops: 'ops_grp', gb: 'gb_grp', pull: 'pull_grp', chase: 'chase_grp' }
const TTL = 30 * 60 * 1000
const cache = new Map<string, { at: number; v: Deck }>()

function scopeWhere(s: GameScope, args: (string | number)[]): string {
  const arg = (v: string | number) => { args.push(v); return `$${args.length}` }
  if (s.batter) return ` AND batter = ${arg(s.batter)}`
  if (s.group && HITTER_GROUPS.includes(s.group)) {
    const [g, v] = s.group.split('.')
    return ` AND batter IN (SELECT batter FROM league_batter_groups WHERE season = $1 AND ${GROUP_COL[g]} = ${arg(v)})`
  }
  return ''
}

async function readDeck(season: number, throws: 'L' | 'R', stand: 'L' | 'R', s: GameScope): Promise<Deck | null> {
  const key = `${season}|${throws}|${stand}|${s.batter ?? ''}|${s.group ?? ''}`
  const hit = cache.get(key)
  if (hit && Date.now() - hit.at < TTL) return hit.v
  const pool = getGcpSqlPool()
  if (!pool) { console.error('[readDeck] DB error: no Cloud SQL URL set'); return null }
  const args: (string | number)[] = [season, throws, stand]
  const sw = scopeWhere(s, args)
  const base = `FROM league_pitch_seq WHERE season = $1 AND p_throws = $2 AND stand = $3 AND zone IS NOT NULL${sw}`
  try {
    const [c, ip] = await Promise.all([
      pool.query(`SELECT balls, strikes, pitch_type, zone, COUNT(*)::int AS n,
          COUNT(*) FILTER (WHERE res = 'B' AND events IS DISTINCT FROM 'hit_by_pitch')::int AS b,
          COUNT(*) FILTER (WHERE res = 'C')::int AS c, COUNT(*) FILTER (WHERE res = 'W')::int AS w, COUNT(*) FILTER (WHERE res = 'F')::int AS f,
          COUNT(*) FILTER (WHERE res = 'XH')::int AS xh, COUNT(*) FILTER (WHERE res = 'XO')::int AS xo,
          COUNT(*) FILTER (WHERE events = 'hit_by_pitch')::int AS hp
        ${base} AND balls BETWEEN 0 AND 3 AND strikes BETWEEN 0 AND 2 GROUP BY 1, 2, 3, 4 LIMIT 8000`, args),
      pool.query(`SELECT pitch_type, zone, events, COUNT(*)::int AS n ${base} AND res IN ('XH', 'XO') AND events IS NOT NULL GROUP BY 1, 2, 3 LIMIT 8000`, args),
    ])
    const cells: DeckCell[] = c.rows.map(r => [Number(r.balls), Number(r.strikes), r.pitch_type, r.zone, r.n, r.b, r.c, r.w, r.f, r.xh, r.xo, r.hp])
    const inplay: InPlayCell[] = ip.rows.map(r => [r.pitch_type, r.zone, r.events, r.n])
    const v: Deck = { cells, inplay, pitches: cells.reduce((t, x) => t + x[4], 0) }
    if (v.pitches > 0) cache.set(key, { at: Date.now(), v })
    return v
  } catch (e) {
    console.error('[readDeck] DB error:', (e as Error).message)
    return null
  }
}

/** The side a hitter mostly bats from against this hand (a switch hitter bats the other way), or null if he has no pitches against it. */
async function hitterStand(season: number, batter: number, throws: 'L' | 'R'): Promise<'L' | 'R' | null> {
  const pool = getGcpSqlPool()
  if (!pool) return null
  try {
    const r = await pool.query(`SELECT stand, COUNT(*)::int AS n FROM league_pitch_seq WHERE season = $1 AND batter = $2 AND p_throws = $3 GROUP BY stand ORDER BY n DESC LIMIT 2`, [season, batter, throws])
    return r.rows.length ? (r.rows[0].stand as 'L' | 'R') : null
  } catch (e) {
    console.error('[hitterStand] DB error:', (e as Error).message)
    return null
  }
}

export async function getGameDeck(season: number, throws: 'L' | 'R', stand: 'L' | 'R', s: GameScope): Promise<GameDeck | null> {
  let side = stand, scopeLabel: string | null = null
  if (s.batter) {
    const st = await hitterStand(season, s.batter, throws)
    if (st) side = st
    scopeLabel = (await resolveBatters([s.batter])).names[s.batter] ?? 'This hitter'
  }
  const [league, scope] = await Promise.all([readDeck(season, throws, side, {}), s.batter || s.group ? readDeck(season, throws, side, s) : Promise.resolve(null)])
  if (!league || league.pitches === 0) return null
  return { season, throws, stand: side, league, scope, scopeLabel }
}

export async function getRandomAb(season: number, throws: 'L' | 'R' | null, stand: 'L' | 'R' | null, s: GameScope, pitcher?: number | null): Promise<RandomAb | null> {
  const pool = getGcpSqlPool()
  if (!pool) { console.error('[getRandomAb] DB error: no Cloud SQL URL set'); return null }
  const args: (string | number)[] = [season]
  const arg = (v: string | number) => { args.push(v); return `$${args.length}` }
  let w = 'season = $1 AND pn = 1 AND ab_len >= 3 AND ab_events IS NOT NULL'
  if (throws) w += ` AND p_throws = ${arg(throws)}`
  if (stand) w += ` AND stand = ${arg(stand)}`
  if (pitcher) w += ` AND pitcher = ${arg(pitcher)}`
  w += scopeWhere(s, args)
  try {
    // A random at-bat: a random date first keeps the sort small, then a random at-bat on it.
    const d = await pool.query(`SELECT game_date FROM league_seq_days WHERE season = $1 AND pitches > 0 ORDER BY random() LIMIT 40`, [season])
    let pickRow: { game_pk: number; ab: number } | null = null
    const narrow = !!(s.batter || pitcher)
    if (!narrow) {
      for (const day of d.rows.slice(0, 5)) {
        const r = await pool.query(`SELECT game_pk, ab FROM league_pitch_seq WHERE ${w} AND game_date = ${`$${args.length + 1}`} ORDER BY random() LIMIT 1`, [...args, day.game_date])
        if (r.rows.length) { pickRow = r.rows[0]; break }
      }
    }
    if (!pickRow) {
      const r = await pool.query(`SELECT game_pk, ab FROM league_pitch_seq WHERE ${w} ORDER BY random() LIMIT 1`, args)
      pickRow = r.rows[0] ?? null
    }
    if (!pickRow) return null
    const p = await pool.query(`SELECT pn, game_date::text AS date, pitcher, pitcher_name, batter, p_throws, stand, pitch_type, zone, res, events, speed, plate_x, plate_z, traj, balls, strikes
      FROM league_pitch_seq WHERE season = $1 AND game_pk = $2 AND ab = $3 ORDER BY pn LIMIT 40`, [season, pickRow.game_pk, pickRow.ab])
    if (!p.rows.length) return null
    const f = p.rows[0], last = p.rows[p.rows.length - 1]
    const names = await resolveBatters([Number(f.batter)])
    return {
      gamePk: Number(pickRow.game_pk), ab: Number(pickRow.ab), date: f.date, pitcher: Number(f.pitcher), pitcherName: f.pitcher_name ?? null,
      batter: Number(f.batter), batterName: names.names[Number(f.batter)] ?? null, throws: f.p_throws, stand: f.stand, events: last.events ?? null,
      pitches: p.rows.map(r => ({
        pn: Number(r.pn), type: r.pitch_type, zone: r.zone, res: r.events === 'hit_by_pitch' ? 'HP' : r.res, speed: r.speed == null ? null : Number(r.speed),
        x: r.plate_x == null ? null : Number(r.plate_x), z: r.plate_z == null ? null : Number(r.plate_z), traj: r.traj ?? null, balls: Number(r.balls), strikes: Number(r.strikes),
      })),
    }
  } catch (e) {
    console.error('[getRandomAb] DB error:', (e as Error).message)
    return null
  }
}
