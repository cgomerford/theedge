// src/lib/lab-profile/batted.ts  (server only)
//
// Balls in play for the pitcher Statcast tab: his own, and the league's by direction and by infield alignment, for pitchers of his hand.
// Table mlb_batted_ball_field (single writer: scripts/build_bip_fielding.py).
import 'server-only'
import { getGcpSqlPool } from '@/lib/gcp-sql'
import { hourly } from '@/lib/lab-profile/data'
import { log } from '@/lib/log'

/**
 * Per-ball pitch & contact metadata joined from the stored pitch log (`gamePk:atBatNumber`)
 * because `mlb_batted_ball_field` does not store pitch type, pitch speed, launch angle, barrel, batter name, or date.
 */
export type BallPitchMeta = {
  la: number | null
  pt: string | null
  ev: number | null
  barrel: boolean
  velo: number | null
  batter: string | null
  date: string | null
}

/**
 * Compact per-ball tuple:
 * [0] hitter side ('L'|'R'), [1] bb_type, [2] hc_x, [3] hc_y, [4] event,
 * [5] fielder 1-9, [6] infield set, [7] xwOBA, [8] launch angle, [9] fielder's name,
 * [10] pitch type code, [11] exit velocity (mph), [12] barrel (lsa === 6),
 * [13] pitch velocity (mph), [14] batter name, [15] game date (YYYY-MM-DD)
 */
export type Ball = [
  string,
  string | null,
  number | null,
  number | null,
  string | null,
  number | null,
  string | null,
  number | null,
  number | null,
  string | null,
  string | null,
  number | null,
  boolean,
  number | null,
  string | null,
  string | null,
]
/** The league, grouped: lane 0-4 from the third-base side (null when the landing spot is missing). */
export type LeagueRow = { stand: string; bb: string; lane: number | null; set: string | null; n: number; hits: number }
export type Batted = { balls: Ball[]; league: LeagueRow[] }

/** Degrees from straight up the middle, cut into five lanes of 18. StatcastBoard does the same sum for his own balls. */
const LANE = `CASE WHEN hc_x IS NULL OR hc_y IS NULL THEN NULL ELSE LEAST(4, GREATEST(0, FLOOR((DEGREES(ATAN2((hc_x - 125.42)::float8, (198.27 - hc_y)::float8)) + 45) / 18)))::int END`

/** `meta` is keyed by `gamePk:atBatNumber` from his pitch log so every ball carries pitch type, exit speed, launch angle, barrel, batter, and date. */
export async function getBatted(pitcher: number, season: number, throws: 'L' | 'R', meta: Map<string, BallPitchMeta>): Promise<Batted | null> {
  const pool = getGcpSqlPool()
  if (!pool) { log.error('getBatted', 'no Cloud SQL URL set'); return null }
  try {
    const [mine, league] = await Promise.all([
      pool.query('SELECT game_pk, at_bat_number, stand, bb_type, hc_x, hc_y, events, hit_location, if_align, xwoba, launch_speed, fielder_name FROM public.mlb_batted_ball_field WHERE season = $1 AND pitcher = $2 ORDER BY game_pk, at_bat_number LIMIT 2000', [season, pitcher]),
      hourly(`bip-league:${season}:${throws}`, async () => {
        const r = await pool.query(`SELECT stand, bb_type AS bb, ${LANE} AS lane, if_align AS set, COUNT(*)::int AS n, COUNT(*) FILTER (WHERE events IN ('single','double','triple','home_run'))::int AS hits
          FROM public.mlb_batted_ball_field WHERE season = $1 AND p_throws = $2 AND stand IS NOT NULL AND bb_type IS NOT NULL GROUP BY 1, 2, 3, 4 LIMIT 1000`, [season, throws])
        return r.rows as LeagueRow[]
      }),
    ])
    if (!mine.rows.length) return null
    const num = (v: unknown) => (v == null ? null : Number(v))
    return {
      league,
      balls: mine.rows.map((r): Ball => {
        const m = meta.get(`${r.game_pk}:${r.at_bat_number}`)
        const ev = num(r.launch_speed) ?? m?.ev ?? null
        return [
          r.stand,
          r.bb_type,
          num(r.hc_x),
          num(r.hc_y),
          r.events,
          num(r.hit_location),
          r.if_align,
          num(r.xwoba),
          m?.la ?? null,
          r.fielder_name ?? null,
          m?.pt ?? null,
          ev,
          m?.barrel ?? false,
          m?.velo ?? null,
          m?.batter ?? null,
          m?.date ?? null,
        ]
      }),
    }
  } catch (e) {
    log.error('getBatted', (e as Error).message)
    return null
  }
}
