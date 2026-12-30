import 'server-only'
// src/lib/lab-profile/hitter-visual.ts
//
// Reads the nightly rows behind the Batting Lab Swing and Contact tabs: hitter_visual_season (one per hitter, season and side) and hitter_visual_league.
// Both are written by scripts/build_hitter_visual.py only. Nothing is worked out from Savant here and nothing missing is filled in.
import { getGcpSqlPool, noteGcpSqlFailure, noteGcpSqlSuccess } from '@/lib/gcp-sql'

export type Averages = { n: number; bs: number | null; fast: number | null; len: number | null; tilt: number | null; aa: number | null; ad: number | null; depth: number | null }
export type Bins = { lo: number; w: number; c: number[]; mean: number | null } | null
export type Family = 'all' | 'fb' | 'brk' | 'off'
export type ContactLine = { swings: number; missN: number; miss: number | null; bip: number; tracked: number; hard: number | null; barrel: number | null; gb: number | null; ev90: number | null }
/** [swings, misses, full swings, sum bat speed, sum swing length, balls in play, tracked, sum exit speed, with xwOBA, sum xwOBA] */
export type ZoneBox = number[]
/** [spray angle (+ = right field), projected distance, launch angle, exit speed, home run, ground ball, distance to where it was fielded] */
export type Ball = [number | null, number | null, number | null, number | null, 0 | 1, 0 | 1 | null, number | null]
/** [depth in, inches from the middle of the plate (catcher's view, + = right), outcome 0 missed 1 foul 2 in play 3 hard-hit, family 0 fb 1 brk 2 off 3 other] */
export type Dot = [number, number, 0 | 1 | 2 | 3, 0 | 1 | 2 | 3]
export type VisualSeason = {
  season: number
  averages: Averages
  months: Record<string, Averages>
  zone: ZoneBox[]
  contact: ContactLine
  by_pitch?: Record<string, { n: number; aa: number | null; tilt: number | null; depth: number | null }>
  bat_speed_bins?: Record<Family, Bins>
  depth_bins?: Record<string, Bins>
  depth_outcome?: Record<Family, [number, number, number, number, number][]>
  swing_dots?: Dot[]
  batted_balls?: Ball[]
  /** [from degrees, count, share, average exit speed] */
  launch_bins?: [number, number, number | null, number | null][]
}
export type LeagueMark = { p10: number | null; p50: number | null; p90: number | null }
export type VisualLeague = {
  averages: { hitters: number } & Record<'bs' | 'fast' | 'len' | 'tilt' | 'aa' | 'ad' | 'depth' | 'miss' | 'hard' | 'barrel' | 'gb' | 'ev90', LeagueMark>
  by_pitch: Record<string, { hitters: number; aa: number | null; tilt: number | null; depth: number | null }>
}
export type Side = 'L' | 'R'
/** `sides` holds up to three seasons per side, oldest first. A switch-hitter's sides are never blended. */
export type HitterVisual = { sides: Partial<Record<Side, VisualSeason[]>>; main: Side; league: VisualLeague | null }

const SHARED = 'season, stand, averages, months, zone, contact'
const COLS = {
  swing: `${SHARED}, by_pitch, bat_speed_bins`,
  contact: `${SHARED}, depth_bins, depth_outcome, swing_dots, batted_balls, launch_bins`,
}
/** A side needs this many full swings in a season to be drawn; a few swings from the "wrong" side are not a season. */
const MIN_SIDE = 25

export async function getHitterVisual(batterId: number, tab: keyof typeof COLS): Promise<HitterVisual | null> {
  const db = getGcpSqlPool()
  if (!db) return null
  try {
    const r = await db.query(
      `SELECT ${COLS[tab]} FROM public.hitter_visual_season
        WHERE batter_id = $1 AND season > (SELECT max(season) FROM public.hitter_visual_season WHERE batter_id = $1) - 4
        ORDER BY season LIMIT 8`, [batterId])
    const sides: HitterVisual['sides'] = {}
    for (const { stand, ...x } of r.rows as (VisualSeason & { stand: Side })[]) {
      if ((x.averages?.n ?? 0) >= MIN_SIDE) (sides[stand] ??= []).push({ ...x, season: Number(x.season) })
    }
    const swings = (s: Side) => (sides[s] ?? []).reduce((t, x) => t + x.averages.n, 0)
    if (!swings('L') && !swings('R')) { noteGcpSqlSuccess(); return null }
    const last = Math.max(...Object.values(sides).flat().map(x => x.season))
    // Three seasons back from his latest one that has enough swings, so the first week of a new season doesn't hide an old one.
    for (const s of ['L', 'R'] as const) if (sides[s]) { sides[s] = sides[s]!.filter(x => x.season > last - 3); if (!sides[s]!.length) delete sides[s] }
    const lg = await db.query('SELECT averages, by_pitch FROM public.hitter_visual_league WHERE season = $1 LIMIT 1', [last])
    noteGcpSqlSuccess()
    return { sides, main: swings('R') > swings('L') ? 'R' : 'L', league: (lg.rows[0] as VisualLeague | undefined) ?? null }
  } catch (e) {
    noteGcpSqlFailure(e)
    console.error('[getHitterVisual] DB error:', (e as Error).message)
    return null
  }
}
