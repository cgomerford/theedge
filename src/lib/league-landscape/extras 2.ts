// src/lib/league-landscape/extras.ts
//
// Read side for the league dashboard's games calendar, Leaders tab and "overlooked" Overview tiles.
// Tables: league_games / league_bip_hex (writer: scripts/sync_league_landscape.py) and league_player_season
// (writer: scripts/sync_league_players.py). Cloud SQL only, parameterised, LIMITed, aggregated in SQL.
// Each loader returns null / [] on failure with a [fnName] log. Nothing is invented: a tile whose inputs are
// missing is left out, and every tile carries its inputs and formula (`math`) for the tooltip.

import 'server-only'
import { getGcpSqlPool } from '@/lib/gcp-sql'
import type { LeagueKey } from './data'

const n = (v: unknown): number => Number(v)
const iso = (d: unknown): string => d instanceof Date
  ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  : String(d).slice(0, 10)

async function rows(fn: string, sql: string, params: unknown[]): Promise<Record<string, unknown>[] | null> {
  const pool = getGcpSqlPool()
  if (!pool) {
    console.error(`[${fn}] no Cloud SQL URL set`)
    return null
  }
  try {
    return (await pool.query(sql, params)).rows
  } catch (e) {
    console.error(`[${fn}] DB error:`, (e as Error).message)
    return null
  }
}

/* ------------------------------------------------------------------ calendar */
export type GameDay = { date: string; games: number }
export type GameResult = {
  gamePk: number; date: string; homeId: number; awayId: number; homeRuns: number | null; awayRuns: number | null
  hits: number | null; hr: number | null; pitches: number; absChallenges: number
}

export async function getGameDays(lk: LeagueKey, season: number): Promise<GameDay[]> {
  const r = await rows('getGameDays',
    `SELECT game_date d, count(*) g FROM public.league_games WHERE league_key = $1 AND season = $2 GROUP BY 1 ORDER BY 1 LIMIT 400`,
    [lk, season])
  return (r ?? []).map((x) => ({ date: iso(x.d), games: n(x.g) }))
}

export async function getGamesOn(lk: LeagueKey, date: string): Promise<GameResult[]> {
  const r = await rows('getGamesOn',
    `SELECT game_pk, game_date, home_id, away_id, home_runs, away_runs, h, hr, pitches, abs_challenges
     FROM public.league_games WHERE league_key = $1 AND game_date = $2 ORDER BY game_pk LIMIT 60`, [lk, date])
  return (r ?? []).map((x) => ({
    gamePk: n(x.game_pk), date: iso(x.game_date), homeId: n(x.home_id), awayId: n(x.away_id),
    homeRuns: x.home_runs == null ? null : n(x.home_runs), awayRuns: x.away_runs == null ? null : n(x.away_runs),
    hits: x.h == null ? null : n(x.h), hr: x.hr == null ? null : n(x.hr), pitches: n(x.pitches), absChallenges: n(x.abs_challenges),
  }))
}

/* ------------------------------------------------------------------ leaders */
export type PlayerLine = {
  id: number; name: string; teamId: number | null; teams: number; pos: string | null; qualified: boolean
  s: Record<string, number>
}

/** Every player above a small floor (100 PA / 20 IP), so the table can show qualifiers or the wider pool. */
export async function getLeaders(lk: LeagueKey, season: number): Promise<{ hitting: PlayerLine[]; pitching: PlayerLine[] } | null> {
  const r = await rows('getLeaders',
    `SELECT grp, player_id, name, team_id, team_count, position, qualified, stats
     FROM public.league_player_season
     WHERE league_key = $1 AND season = $2
       AND ((grp = 'hitting' AND (stats->>'pa')::float >= 100) OR (grp = 'pitching' AND (stats->>'outs')::float >= 60))
     ORDER BY grp, player_id LIMIT 2500`, [lk, season])
  if (!r) return null
  const out = { hitting: [] as PlayerLine[], pitching: [] as PlayerLine[] }
  for (const x of r) {
    const line: PlayerLine = {
      id: n(x.player_id), name: String(x.name), teamId: x.team_id == null ? null : n(x.team_id), teams: n(x.team_count),
      pos: x.position == null ? null : String(x.position), qualified: Boolean(x.qualified), s: x.stats as Record<string, number>,
    }
    ;(x.grp === 'hitting' ? out.hitting : out.pitching).push(line)
  }
  return out
}

/* ------------------------------------------------------------------ overlooked tiles */
export type Tile = { key: string; label: string; value: string; sub: string; math: string[] }

const pct = (x: number, d = 1) => `${(x * 100).toFixed(d)}%`

export async function getOverlooked(lk: LeagueKey, season: number): Promise<Tile[]> {
  const [g, bb, pit, hit] = await Promise.all([
    rows('getOverlooked:games',
      `SELECT count(*) g,
              count(*) FILTER (WHERE home_runs > away_runs) home_w,
              count(*) FILTER (WHERE abs(home_runs - away_runs) = 1) one_run,
              count(*) FILTER (WHERE abs(home_runs - away_runs) >= 5) blowout,
              count(*) FILTER (WHERE home_runs = 0 OR away_runs = 0) shutout,
              sum(pitches) pitches, sum(pa) pa
       FROM public.league_games WHERE league_key = $1 AND season = $2 AND home_runs IS NOT NULL AND away_runs IS NOT NULL`,
      [lk, season]),
    rows('getOverlooked:batted',
      `SELECT trajectory t, sum(n) n, sum(hits) hits, sum(hr) hr, sum(n_ev) n_ev, sum(sum_ev) sum_ev
       FROM public.league_bip_hex WHERE league_key = $1 AND season = $2 GROUP BY 1 LIMIT 20`, [lk, season]),
    rows('getOverlooked:pitchers',
      `SELECT name, (stats->>'era')::float era, (stats->>'fip')::float fip, (stats->>'ip')::float ip, (stats->>'fip_c')::float c
       FROM public.league_player_season
       WHERE league_key = $1 AND season = $2 AND grp = 'pitching' AND qualified AND stats ? 'fip' AND stats ? 'era'
       ORDER BY abs((stats->>'era')::float - (stats->>'fip')::float) DESC LIMIT 1`, [lk, season]),
    rows('getOverlooked:hitters',
      `SELECT name, (stats->>'chase')::float chase, (stats->>'pa')::float pa,
              (SELECT avg((s.stats->>'chase')::float) FROM public.league_player_season s
                WHERE s.league_key = $1 AND s.season = $2 AND s.grp = 'hitting' AND s.qualified AND s.stats ? 'chase') lg
       FROM public.league_player_season
       WHERE league_key = $1 AND season = $2 AND grp = 'hitting' AND qualified AND stats ? 'chase'
       ORDER BY (stats->>'chase')::float ASC LIMIT 1`, [lk, season]),
  ])

  const tiles: Tile[] = []
  const G = g?.[0]
  const games = G ? n(G.g) : 0
  if (G && games > 0) {
    const hw = n(G.home_w), one = n(G.one_run), blow = n(G.blowout), sh = n(G.shutout)
    tiles.push({ key: 'home', label: 'Home teams won', value: pct(hw / games), sub: `${hw.toLocaleString()} of ${games.toLocaleString()} games`,
      math: ['Home-field record', `Home wins ÷ games = ${hw.toLocaleString()} ÷ ${games.toLocaleString()}`, `= ${pct(hw / games, 2)}`, 'Source: final regular-season game feeds'] })
    tiles.push({ key: 'one-run', label: 'Decided by one run', value: pct(one / games), sub: `${one.toLocaleString()} games; ${pct(blow / games, 0)} by 5+`,
      math: ['Margin of victory', `One-run games: ${one.toLocaleString()} of ${games.toLocaleString()} (${pct(one / games, 2)})`, `Five runs or more: ${blow.toLocaleString()} (${pct(blow / games, 2)})`, 'Source: final scores, game feeds'] })
    tiles.push({ key: 'shutouts', label: 'Shutouts', value: sh.toLocaleString(), sub: `one every ${(games / Math.max(sh, 1)).toFixed(1)} games`,
      math: ['Games where one side scored 0', `${sh.toLocaleString()} of ${games.toLocaleString()} games (${pct(sh / games, 2)})`, 'Source: final scores, game feeds'] })
    const pitches = n(G.pitches)
    if (pitches > 0) tiles.push({ key: 'pitches', label: 'Pitches per game', value: (pitches / games).toFixed(0), sub: `${(pitches / Math.max(n(G.pa), 1)).toFixed(2)} per plate appearance`,
      math: ['Both teams combined', `${pitches.toLocaleString()} pitches ÷ ${games.toLocaleString()} games`, `Per PA: ${pitches.toLocaleString()} ÷ ${n(G.pa).toLocaleString()} PA`, 'Source: every pitch event in the game feeds'] })
  }

  if (bb && bb.length) {
    const by = new Map(bb.map((x) => [String(x.t), x]))
    const sum = (ts: string[], k: string) => ts.reduce((a, t) => a + n(by.get(t)?.[k] ?? 0), 0)
    const fly = sum(['fly_ball'], 'n'), flyHr = sum(['fly_ball'], 'hr')
    // Exit velocity only counts as league-wide when most balls were measured (tracked levels).
    const allN = bb.reduce((a, x) => a + n(x.n), 0), nEv = bb.reduce((a, x) => a + n(x.n_ev), 0), sEv = bb.reduce((a, x) => a + n(x.sum_ev), 0)
    if (fly >= 500) tiles.push({ key: 'hr-fb', label: 'Fly balls that left the park', value: pct(flyHr / fly), sub: `${flyHr.toLocaleString()} of ${fly.toLocaleString()} fly balls`,
      math: ['Home runs per fly ball', `Fly-ball home runs ÷ fly balls = ${flyHr.toLocaleString()} ÷ ${fly.toLocaleString()}`, 'Line-drive home runs are not counted here', 'Source: batted-ball type and result, game feeds'] })
    const gb = sum(['ground_ball', 'bunt_grounder'], 'n'), gbH = sum(['ground_ball', 'bunt_grounder'], 'hits')
    const ld = sum(['line_drive', 'bunt_line_drive'], 'n'), ldH = sum(['line_drive', 'bunt_line_drive'], 'hits')
    if (gb >= 500 && ld >= 500) tiles.push({ key: 'ld', label: 'Line drives that fell for hits', value: pct(ldH / ld, 0), sub: `vs ${pct(gbH / gb, 0)} of ground balls`,
      math: ['Hit rate by batted-ball type', `Line drives: ${ldH.toLocaleString()} hits ÷ ${ld.toLocaleString()} (${pct(ldH / ld, 1)})`, `Ground balls: ${gbH.toLocaleString()} ÷ ${gb.toLocaleString()} (${pct(gbH / gb, 1)})`, 'Hits include home runs. Source: game feeds'] })
    if (allN > 0 && nEv / allN > 0.5) tiles.push({ key: 'ev', label: 'Avg exit velocity', value: `${(sEv / nEv).toFixed(1)} mph`, sub: `${nEv.toLocaleString()} measured balls in play`,
      math: ['Balls in play with a measured launch speed', `${Math.round(sEv).toLocaleString()} mph total ÷ ${nEv.toLocaleString()} balls`, `${pct(nEv / allN, 1)} of balls in play were measured`, 'Source: tracking data in the game feeds'] })
  }

  const P = pit?.[0]
  if (P) {
    const gap = n(P.era) - n(P.fip)
    tiles.push({ key: 'era-fip', label: 'Biggest ERA vs FIP gap', value: `${gap > 0 ? '+' : ''}${gap.toFixed(2)}`, sub: `${String(P.name)}: ${n(P.era).toFixed(2)} ERA, ${n(P.fip).toFixed(2)} FIP`,
      math: ['Qualified pitchers only', `${String(P.name)}, ${n(P.ip).toFixed(1)} IP`, 'FIP = (13·HR + 3·(BB+HBP) − 2·K) ÷ IP + c', `c = ${n(P.c).toFixed(3)} (league ERA minus league raw FIP)`, gap > 0 ? 'ERA above FIP: more runs allowed than his walks, strikeouts and homers account for' : 'ERA below FIP: fewer runs allowed than his walks, strikeouts and homers account for'] })
  }
  const H = hit?.[0]
  if (H && H.lg != null) {
    tiles.push({ key: 'chase', label: 'Lowest chase rate', value: pct(n(H.chase), 1), sub: `${String(H.name)}; qualified avg ${pct(n(H.lg), 1)}`,
      math: ['Swings at pitches outside the zone ÷ pitches outside the zone', `${String(H.name)}, ${n(H.pa).toLocaleString()} PA`, `Qualified-hitter average ${pct(n(H.lg), 1)}`, 'Source: Baseball Savant'] })
  }
  return tiles
}

/* ------------------------------------------------------------------ age */
export type ClubAge = { teamId: number; name: string; w: number; l: number; winPct: number; batAge: number; pitAge: number | null; pa: number; ip: number }
export type AgeBucket = {
  label: string; lo: number; hi: number
  pa: number; obp: number | null; slg: number | null; xwoba: number | null; hitters: number
  ip: number; era: number | null; fip: number | null; kPct: number | null; velo: number | null; pitchers: number
}
export type AgeView = { clubs: ClubAge[]; buckets: AgeBucket[]; totalPa: number; totalIp: number; fipC: number | null }

const BUCKETS: [string, number, number][] = [['23 and under', 0, 23], ['24–25', 24, 25], ['26–27', 26, 27], ['28–29', 28, 29], ['30–31', 30, 31], ['32–33', 32, 33], ['34 and up', 34, 99]]

/** Club age against record, and the league's playing time and production by season age (age on June 30). */
export async function getAgeView(lk: LeagueKey, season: number): Promise<AgeView | null> {
  const [clubs, hit, pit] = await Promise.all([
    rows('getAgeView:clubs', `SELECT team_id, name, stats FROM public.league_team_season WHERE league_key = $1 AND season = $2 ORDER BY team_id LIMIT 60`, [lk, season]),
    rows('getAgeView:hitting',
      `SELECT (stats->>'age')::float::int age, sum((stats->>'pa')::float) pa, sum((stats->>'ab')::float) ab, sum((stats->>'h')::float) h,
              sum(coalesce((stats->>'bb')::float, 0)) bb, sum(coalesce((stats->>'hbp')::float, 0)) hbp, sum(coalesce((stats->>'sf')::float, 0)) sf,
              sum(coalesce((stats->>'tb')::float, 0)) tb, count(*) n,
              sum((stats->>'pa')::float * (stats->>'xwoba')::float) FILTER (WHERE stats ? 'xwoba') xw_sum,
              sum((stats->>'pa')::float) FILTER (WHERE stats ? 'xwoba') xw_pa
       FROM public.league_player_season WHERE league_key = $1 AND season = $2 AND grp = 'hitting' AND stats ? 'age'
       GROUP BY 1 ORDER BY 1 LIMIT 60`, [lk, season]),
    rows('getAgeView:pitching',
      `SELECT (stats->>'age')::float::int age, sum((stats->>'outs')::float) outs, sum(coalesce((stats->>'er')::float, 0)) er,
              sum(coalesce((stats->>'hr')::float, 0)) hr, sum(coalesce((stats->>'bb')::float, 0)) bb, sum(coalesce((stats->>'hbp')::float, 0)) hbp,
              sum(coalesce((stats->>'so')::float, 0)) so, sum(coalesce((stats->>'bf')::float, 0)) bf, count(*) n, max((stats->>'fip_c')::float) c,
              sum((stats->>'outs')::float * (stats->>'velo')::float) FILTER (WHERE stats ? 'velo') v_sum,
              sum((stats->>'outs')::float) FILTER (WHERE stats ? 'velo') v_outs
       FROM public.league_player_season WHERE league_key = $1 AND season = $2 AND grp = 'pitching' AND stats ? 'age'
       GROUP BY 1 ORDER BY 1 LIMIT 60`, [lk, season]),
  ])
  if (!clubs || !hit || !pit) return null
  const clubRows: ClubAge[] = clubs.map((x) => {
    const s = x.stats as Record<string, number | null>
    return { teamId: n(x.team_id), name: String(x.name), w: n(s.w), l: n(s.l), winPct: n(s.win_pct), batAge: n(s.bat_age), pitAge: s.pit_age == null ? null : n(s.pit_age), pa: n(s.pa), ip: n(s.outs) / 3 }
  }).filter((c) => Number.isFinite(c.batAge) && Number.isFinite(c.winPct) && c.w + c.l > 0)

  const fipC = pit.map((x) => x.c).find((c) => c != null)
  const buckets: AgeBucket[] = BUCKETS.map(([label, lo, hi]) => {
    const H = hit.filter((x) => n(x.age) >= lo && n(x.age) <= hi)
    const P = pit.filter((x) => n(x.age) >= lo && n(x.age) <= hi)
    const s = (a: Record<string, unknown>[], k: string) => a.reduce((t, x) => t + n(x[k] ?? 0), 0)
    const ab = s(H, 'ab'), obpDen = ab + s(H, 'bb') + s(H, 'hbp') + s(H, 'sf'), xwPa = s(H, 'xw_pa')
    const outs = s(P, 'outs'), ip = outs / 3, bf = s(P, 'bf'), vOuts = s(P, 'v_outs')
    return {
      label, lo, hi,
      pa: s(H, 'pa'), hitters: s(H, 'n'),
      obp: obpDen ? (s(H, 'h') + s(H, 'bb') + s(H, 'hbp')) / obpDen : null,
      slg: ab ? s(H, 'tb') / ab : null,
      xwoba: xwPa ? s(H, 'xw_sum') / xwPa : null,
      ip, pitchers: s(P, 'n'),
      era: ip ? (9 * s(P, 'er')) / ip : null,
      fip: ip && fipC != null ? (13 * s(P, 'hr') + 3 * (s(P, 'bb') + s(P, 'hbp')) - 2 * s(P, 'so')) / ip + n(fipC) : null,
      kPct: bf ? s(P, 'so') / bf : null,
      velo: vOuts ? s(P, 'v_sum') / vOuts : null,
    }
  })
  return {
    clubs: clubRows, buckets,
    totalPa: buckets.reduce((a, b) => a + b.pa, 0), totalIp: buckets.reduce((a, b) => a + b.ip, 0),
    fipC: fipC == null ? null : n(fipC),
  }
}

/** Pearson correlation; null when fewer than 5 points. Descriptive only (shown with its n). */
export function pearson(xs: number[], ys: number[]): number | null {
  const k = Math.min(xs.length, ys.length)
  if (k < 5) return null
  const mx = xs.reduce((a, b) => a + b, 0) / k, my = ys.reduce((a, b) => a + b, 0) / k
  let sxy = 0, sxx = 0, syy = 0
  for (let i = 0; i < k; i++) { sxy += (xs[i] - mx) * (ys[i] - my); sxx += (xs[i] - mx) ** 2; syy += (ys[i] - my) ** 2 }
  return sxx && syy ? sxy / Math.sqrt(sxx * syy) : null
}
