// src/lib/league-landscape/data.ts
//
// Read side of the league landscape tables (scripts/sql/create_league_landscape_gcp.sql), written only by
// scripts/sync_league_landscape.py. One loader serves /mlb now and the AAA / AA / High-A / FSL / AFL pages later.
//
// Cloud SQL via getGcpSqlPool(): parameterised SQL, every query aggregated in SQL and LIMITed, no per-row loops.
// numeric / bigint come back as strings: everything goes through n() / ni().
// On any failure a block is null (or the whole packet is null) with a [fnName] log. Nothing is invented.

import 'server-only'
import { getGcpSqlPool } from '@/lib/gcp-sql'

export type LeagueKey = 'mlb' | 'aaa' | 'aa' | 'higha' | 'fsl' | 'afl'

export type StandingRow = {
  teamId: number; name: string; abbrev: string | null; parentOrgId: number | null
  leagueId: number; divisionId: number | null; division: string | null
  w: number; l: number; gb: string | null; rs: number | null; ra: number | null; diff: number | null
  xw: number | null; xl: number | null; streak: string | null
  l10: string | null; home: string | null; away: string | null; divRank: number | null
}
export type RaceSeries = { teamId: number; abbrev: string | null; name: string; divisionId: number | null; division: string | null; points: { date: string; overFive: number }[] }
export type SeasonEnv = {
  season: number; teamGames: number; rpg: number; hrPct: number; kPct: number; bbPct: number
  avg: number; obp: number; slg: number; sbPerG: number; pa: number
}
export type MonthEnv = { month: string; games: number; rpg: number; kPct: number; bbPct: number; hrPct: number; pa: number }
export type AbsRole = { role: string; n: number; overturned: number }
export type AbsCount = { balls: number; strikes: number; n: number; overturned: number }
export type AbsTeam = { teamId: number; n: number; overturned: number; games: number }
export type AbsPoint = { x: number; z: number; top: number; bot: number; overturned: boolean; originalCall: string | null; side: string }
export type AbsBlock = {
  total: number; overturned: number; games: number
  bySide: { side: string; n: number; overturned: number }[]
  byRole: AbsRole[]; byCount: AbsCount[]; byTeam: AbsTeam[]
  points: AbsPoint[]; pointsOf: number          // points is a sample of pointsOf located challenges
}
export type PitchBlock = {
  pitches: number
  fourSeam: { month: string; n: number; mph: number }[]          // mean of 0.5 mph bins (bin midpoint)
  fourSeamHist: { mph: number; n: number }[]
  mix: { month: string; type: string; n: number }[]
}
export type SprayHex = { q: number; r: number; n: number; hits: number; hr: number; ev: number | null }
// cells: one row per (hex, batted-ball type), every ball, for the interactive explorer:
// [q, r, type (0 ground, 1 line drive, 2 fly, 3 pop-up; bunts folded into their type), n, hits, hr, n_ev, sum_ev]
export type SprayBlock = { bip: number; hits: number; tracked: boolean; hexes: SprayHex[]; cells: [number, number, number, number, number, number, number, number][] }

export type LandscapeData = {
  league: LeagueKey
  season: number
  updatedAt: string | null          // last write by the sync (ISO)
  lastGameDate: string | null
  games: number
  standings: { asOf: string; rows: StandingRow[] } | null
  race: RaceSeries[] | null
  seasons: SeasonEnv[] | null
  months: MonthEnv[] | null
  abs: AbsBlock | null
  pitch: PitchBlock | null
  spray: SprayBlock | null
}

const n = (v: unknown): number => Number(v)
const ni = (v: unknown): number | null => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v))
const wl = (w: unknown, l: unknown): string | null => (w == null || l == null ? null : `${w}–${l}`)
// pg turns a DATE into local midnight; toISOString() would shift it to the previous day east of UTC.
const iso = (d: unknown): string => d instanceof Date
  ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  : String(d).slice(0, 10)

type Q = (sql: string, params: unknown[]) => Promise<Record<string, unknown>[]>

async function block<T>(name: string, fn: () => Promise<T>): Promise<T | null> {
  try {
    return await fn()
  } catch (e) {
    console.error(`[getLeagueLandscape:${name}] DB error:`, (e as Error).message)
    return null
  }
}

async function standings(q: Q, lk: LeagueKey, season: number) {
  const rows = await q(
    `SELECT * FROM public.league_standings_daily
     WHERE league_key = $1 AND season = $2 AND standings_type = 'regularSeason'
       AND as_of = (SELECT max(as_of) FROM public.league_standings_daily
                    WHERE league_key = $1 AND season = $2 AND standings_type = 'regularSeason')
     ORDER BY league_id, division_id, division_rank LIMIT 80`, [lk, season])
  if (rows.length === 0) return null
  return {
    asOf: iso(rows[0].as_of),
    rows: rows.map((r): StandingRow => ({
      teamId: n(r.team_id), name: String(r.team_name), abbrev: (r.abbrev as string) ?? null,
      parentOrgId: ni(r.parent_org_id), leagueId: n(r.league_id), divisionId: ni(r.division_id),
      division: (r.division_name as string) ?? null, w: n(r.wins), l: n(r.losses), gb: (r.games_back as string) ?? null,
      rs: ni(r.runs_scored), ra: ni(r.runs_allowed), diff: ni(r.run_diff), xw: ni(r.x_wins), xl: ni(r.x_losses),
      streak: (r.streak_code as string) ?? null, l10: wl(r.last10_w, r.last10_l), home: wl(r.home_w, r.home_l),
      away: wl(r.away_w, r.away_l), divRank: ni(r.division_rank),
    })),
  }
}

// Games over .500, one point per week (Sundays) plus the final day: about 27 points a club, small SVG.
async function race(q: Q, lk: LeagueKey, season: number): Promise<RaceSeries[] | null> {
  const rows = await q(
    `WITH last AS (SELECT max(as_of) d FROM public.league_standings_daily
                   WHERE league_key = $1 AND season = $2 AND standings_type = 'regularSeason')
     SELECT s.as_of, s.team_id, s.abbrev, s.team_name, s.division_id, s.division_name, s.wins - s.losses AS over
     FROM public.league_standings_daily s, last
     WHERE s.league_key = $1 AND s.season = $2 AND s.standings_type = 'regularSeason'
       AND (extract(dow FROM s.as_of) = 0 OR s.as_of = last.d)
     ORDER BY s.as_of LIMIT 12000`, [lk, season])
  if (rows.length === 0) return null
  const by = new Map<number, RaceSeries>()
  for (const r of rows) {
    const id = n(r.team_id)
    let s = by.get(id)
    if (!s) {
      s = { teamId: id, abbrev: (r.abbrev as string) ?? null, name: String(r.team_name), divisionId: ni(r.division_id), division: (r.division_name as string) ?? null, points: [] }
      by.set(id, s)
    }
    s.points.push({ date: iso(r.as_of), overFive: n(r.over) })
  }
  return [...by.values()]
}

async function seasons(q: Q, lk: LeagueKey): Promise<SeasonEnv[] | null> {
  const rows = await q(`SELECT * FROM public.league_season_env WHERE league_key = $1 ORDER BY season LIMIT 60`, [lk])
  if (rows.length === 0) return null
  return rows.filter((r) => n(r.pa) > 0 && n(r.team_games) > 0).map((r) => {
    const pa = n(r.pa), ab = n(r.ab), h = n(r.h), bb = n(r.bb), hbp = n(r.hbp), sf = n(r.sf)
    const tb = h + n(r.doubles) + 2 * n(r.triples) + 3 * n(r.hr)
    return {
      season: n(r.season), teamGames: n(r.team_games), pa,
      rpg: n(r.runs) / n(r.team_games), hrPct: n(r.hr) / pa, kPct: n(r.so) / pa, bbPct: bb / pa,
      avg: h / ab, obp: (h + bb + hbp) / (ab + bb + hbp + sf), slg: tb / ab, sbPerG: n(r.sb) / n(r.team_games),
    }
  })
}

async function months(q: Q, lk: LeagueKey, season: number): Promise<MonthEnv[] | null> {
  const rows = await q(
    `SELECT to_char(date_trunc('month', game_date), 'YYYY-MM') AS m, count(*) AS games,
            sum(home_runs + away_runs) AS runs, sum(pa) AS pa, sum(so) AS so, sum(bb) AS bb, sum(hr) AS hr
     FROM public.league_games WHERE league_key = $1 AND season = $2
     GROUP BY 1 ORDER BY 1 LIMIT 13`, [lk, season])
  if (rows.length === 0) return null
  return rows.filter((r) => n(r.pa) > 0).map((r) => ({
    month: String(r.m), games: n(r.games), pa: n(r.pa),
    rpg: n(r.runs) / (2 * n(r.games)), kPct: n(r.so) / n(r.pa), bbPct: n(r.bb) / n(r.pa), hrPct: n(r.hr) / n(r.pa),
  }))
}

async function abs(q: Q, lk: LeagueKey, season: number): Promise<AbsBlock | null> {
  const args = [lk, season]
  const base = `FROM public.league_abs_challenges WHERE league_key = $1 AND season = $2`
  const [tot, side, role, count, team, pts, ptsOf, games] = await Promise.all([
    q(`SELECT count(*) n, count(*) FILTER (WHERE is_overturned) o ${base}`, args),
    q(`SELECT challenge_side k, count(*) n, count(*) FILTER (WHERE is_overturned) o ${base} GROUP BY 1 ORDER BY 1 LIMIT 5`, args),
    q(`SELECT challenger_role k, count(*) n, count(*) FILTER (WHERE is_overturned) o ${base} GROUP BY 1 ORDER BY 2 DESC LIMIT 6`, args),
    q(`SELECT balls_before b, strikes_before s, count(*) n, count(*) FILTER (WHERE is_overturned) o ${base}
         AND balls_before BETWEEN 0 AND 3 AND strikes_before BETWEEN 0 AND 2 GROUP BY 1, 2 LIMIT 12`, args),
    q(`WITH c AS (SELECT challenging_team_id t, count(*) n, count(*) FILTER (WHERE is_overturned) o ${base} GROUP BY 1),
            g AS (SELECT t, count(*) games FROM (SELECT home_id t FROM public.league_games WHERE league_key = $1 AND season = $2
                                                 UNION ALL SELECT away_id FROM public.league_games WHERE league_key = $1 AND season = $2) x GROUP BY t)
       SELECT c.t, c.n, c.o, coalesce(g.games, 0) games FROM c LEFT JOIN g USING (t) ORDER BY c.n DESC LIMIT 60`, args),
    // play_id is a UUID, so ordering by it is an even, repeatable sample across the season.
    q(`SELECT plate_x, plate_z, sz_top, sz_bot, is_overturned, original_call, challenge_side ${base}
         AND plate_x IS NOT NULL AND plate_z IS NOT NULL AND sz_top IS NOT NULL ORDER BY play_id LIMIT 900`, args),
    q(`SELECT count(*) n ${base} AND plate_x IS NOT NULL AND plate_z IS NOT NULL AND sz_top IS NOT NULL`, args),
    q(`SELECT count(*) n FROM public.league_games WHERE league_key = $1 AND season = $2`, args),
  ])
  const total = n(tot[0]?.n ?? 0)
  if (total === 0) return null
  return {
    total, overturned: n(tot[0].o), games: n(games[0]?.n ?? 0),
    bySide: side.map((r) => ({ side: String(r.k), n: n(r.n), overturned: n(r.o) })),
    byRole: role.map((r) => ({ role: String(r.k ?? 'unknown'), n: n(r.n), overturned: n(r.o) })),
    byCount: count.map((r) => ({ balls: n(r.b), strikes: n(r.s), n: n(r.n), overturned: n(r.o) })),
    byTeam: team.map((r) => ({ teamId: n(r.t), n: n(r.n), overturned: n(r.o), games: n(r.games) })),
    points: pts.map((r) => ({
      x: n(r.plate_x), z: n(r.plate_z), top: n(r.sz_top), bot: n(r.sz_bot),
      overturned: Boolean(r.is_overturned), originalCall: (r.original_call as string) ?? null, side: String(r.challenge_side),
    })),
    pointsOf: n(ptsOf[0]?.n ?? 0),
  }
}

async function pitch(q: Q, lk: LeagueKey, season: number): Promise<PitchBlock | null> {
  const args = [lk, season]
  const base = `FROM public.league_pitch_bins WHERE league_key = $1 AND season = $2`
  const [tot, ff, hist, mix] = await Promise.all([
    q(`SELECT sum(n) n ${base}`, args),
    q(`SELECT to_char(date_trunc('month', game_date), 'YYYY-MM') m, sum(n) n, sum(n * (velo_bin + 0.25)) / sum(n) mph
         ${base} AND pitch_type = 'FF' GROUP BY 1 ORDER BY 1 LIMIT 13`, args),
    q(`SELECT velo_bin b, sum(n) n ${base} AND pitch_type = 'FF' AND velo_bin BETWEEN 84 AND 103 GROUP BY 1 ORDER BY 1 LIMIT 60`, args),
    q(`SELECT to_char(date_trunc('month', game_date), 'YYYY-MM') m, pitch_type t, sum(n) n ${base} GROUP BY 1, 2 ORDER BY 1 LIMIT 400`, args),
  ])
  const pitches = n(tot[0]?.n ?? 0)
  if (!pitches) return null
  return {
    pitches,
    fourSeam: ff.map((r) => ({ month: String(r.m), n: n(r.n), mph: n(r.mph) })),
    fourSeamHist: hist.map((r) => ({ mph: n(r.b), n: n(r.n) })),
    mix: mix.map((r) => ({ month: String(r.m), type: String(r.t), n: n(r.n) })),
  }
}

async function spray(q: Q, lk: LeagueKey, season: number): Promise<SprayBlock | null> {
  // Hexes with fewer than 3 balls are dropped from the drawing (noise, and page weight: they were most of the marks).
  // bip / hits totals still count every ball: they come from the unfiltered sum.
  const rows = await q(
    `WITH h AS (SELECT hex_q q, hex_r r, sum(n) n, sum(hits) hits, sum(hr) hr, sum(n_ev) n_ev, sum(sum_ev) sum_ev
                FROM public.league_bip_hex WHERE league_key = $1 AND season = $2 GROUP BY 1, 2)
     SELECT h.*, (SELECT sum(n) FROM h) AS total, (SELECT sum(hits) FROM h) AS total_hits
     FROM h WHERE h.n >= 3 LIMIT 4000`, [lk, season])
  if (rows.length === 0) return null
  const hexes = rows.map((r) => ({
    q: n(r.q), r: n(r.r), n: n(r.n), hits: n(r.hits), hr: n(r.hr),
    ev: n(r.n_ev) > 0 ? n(r.sum_ev) / n(r.n_ev) : null,
  }))
  const typed = await q(
    `SELECT hex_q q, hex_r r,
            CASE WHEN trajectory IN ('ground_ball', 'bunt_grounder') THEN 0 WHEN trajectory IN ('line_drive', 'bunt_line_drive') THEN 1
                 WHEN trajectory = 'fly_ball' THEN 2 WHEN trajectory IN ('popup', 'bunt_popup') THEN 3 END AS t,
            sum(n) n, sum(hits) hits, sum(hr) hr, sum(n_ev) n_ev, sum(sum_ev) sum_ev
     FROM public.league_bip_hex WHERE league_key = $1 AND season = $2 AND trajectory <> 'unknown'
     GROUP BY 1, 2, 3 LIMIT 6000`, [lk, season])
  const cells = typed.map((r) => [n(r.q), n(r.r), n(r.t), n(r.n), n(r.hits), n(r.hr), n(r.n_ev), Math.round(n(r.sum_ev))] as [number, number, number, number, number, number, number, number])
  const drawn = hexes.reduce((a, h) => a + h.n, 0)
  const tracked = hexes.reduce((a, h) => a + (h.ev != null ? h.n : 0), 0) / Math.max(drawn, 1) > 0.5
  return { bip: n(rows[0].total), hits: n(rows[0].total_hits), tracked, hexes, cells }
}

export async function getLeagueLandscape(lk: LeagueKey, season: number): Promise<LandscapeData | null> {
  const pool = getGcpSqlPool()
  if (!pool) {
    console.error('[getLeagueLandscape] no Cloud SQL URL set')
    return null
  }
  const q: Q = async (sql, params) => (await pool.query(sql, params)).rows

  const meta = await block('meta', () => q(
    `SELECT max(ingested_at) u, max(game_date) d, count(*) g FROM public.league_games WHERE league_key = $1 AND season = $2`,
    [lk, season]))
  if (!meta) return null

  // Separate Promise.all blocks: adding a fetch never shifts the others (CLAUDE.md §4).
  const [st, rc, se] = await Promise.all([
    block('standings', () => standings(q, lk, season)),
    block('race', () => race(q, lk, season)),
    block('seasons', () => seasons(q, lk)),
  ])
  const [mo, ab, pi, sp] = await Promise.all([
    block('months', () => months(q, lk, season)),
    block('abs', () => abs(q, lk, season)),
    block('pitch', () => pitch(q, lk, season)),
    block('spray', () => spray(q, lk, season)),
  ])

  const m = meta[0] ?? {}
  return {
    league: lk, season,
    updatedAt: m.u ? new Date(m.u as string).toISOString() : null,
    lastGameDate: m.d ? iso(m.d) : null,
    games: n(m.g ?? 0),
    standings: st, race: rc, seasons: se, months: mo, abs: ab, pitch: pi, spray: sp,
  }
}

// Five-minute in-memory cache per server instance. The page reads ?tab=, so every tab click is a fresh server
// render; this keeps those clicks from re-running the same aggregate queries. A failed (null) load is not kept.
const TTL_MS = 5 * 60 * 1000
const memo = new Map<string, { at: number; v: Promise<LandscapeData | null> }>()

export function getLeagueLandscapeCached(lk: LeagueKey, season: number): Promise<LandscapeData | null> {
  const key = `${lk}:${season}`
  const hit = memo.get(key)
  if (hit && Date.now() - hit.at < TTL_MS) return hit.v
  const v = getLeagueLandscape(lk, season).then((r) => {
    if (!r) memo.delete(key)
    return r
  })
  memo.set(key, { at: Date.now(), v })
  return v
}
