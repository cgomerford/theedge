// src/lib/bullpen/data.ts
//
// Bullpen Lab reads (server only). Tables: bullpen_apps, bullpen_people (scripts/sql/create_bullpen_gcp.sql; single writer
// scripts/build_bullpen.py) in Cloud SQL. No live API calls here.
//
//   getBullpenSeasons()     seasons loaded, newest first
//   getTeamBullpen(s, id)   one club's season (by MLB team id; the API's abbreviations differ from MLB_TEAMS for a few clubs): every game's pitching order with the entry situation, line, decisions, inherited runners and
//                           the sides of the first 3 batters each pitcher faced; plus a node per pitcher. The browser builds the relay web,
//                           chains and tables from these rows, so every number on the page is a count of real appearances.
//   getLeagueBullpen(s)     one row per club for the MLB view: how often its relievers faced same-side hitters against the lineup alone,
//                           and how much of its high-pressure work went to its top 3 arms, each with its standard error.
//   getLeagueClubRelief(s)  one row per club: its season relief line (runs, K, BB, inherited runners, saves, high-pressure entries) for ranks.
//
// Pressure (a plain rule, not a leverage index; the same rule as src/components/bullpen/model.ts):
//   High   = 7th inning or later and (tied, down 1, or the tying run on base or at the plate: 0 <= margin <= inherited runners + 1)

import 'server-only'
import { getGcpSqlPool } from '@/lib/gcp-sql'

/** [player_id, is_start 0/1, inn, outs_in, margin, ir, irs, r, er, outs, h, bb, k, bf, w, l, sv, hld, bs, hand, faced, lineup_same, pitches] */
export type AppRow = [number, number, number, number, number, number, number, number, number, number, number, number, number, number,
  number, number, number, number, number, 'L' | 'R', string, number | null, number | null]
export type BullpenGame = { pk: number; date: string; opp: string; rs: number; ra: number; p: AppRow[] }
export type BullpenNode = { id: number; name: string; apps: number; gs: number; sp: boolean; pos: boolean; hand: 'L' | 'R' }
export type TeamBullpen = { season: number; teamId: number; asOf: string; games: BullpenGame[]; nodes: BullpenNode[] }
export type ClubRow = {
  team: string; teamId: number; n: number; obs: number; chance: number; gapSe: number
  ln: number; lobs: number | null; lch: number | null
  hpn: number; top3: number | null; top3Se: number | null; topNames: [string, number][]
}
export type LeagueBullpen = { season: number; asOf: string; clubs: ClubRow[] }

const TTL = 30 * 60 * 1000
const cache = new Map<string, { at: number; v: unknown }>()
function cached<T>(key: string): T | undefined {
  const hit = cache.get(key)
  return hit && Date.now() - hit.at < TTL ? (hit.v as T) : undefined
}

export async function getBullpenSeasons(): Promise<number[]> {
  const pool = getGcpSqlPool()
  if (!pool) return []
  const hit = cached<number[]>('seasons')
  if (hit) return hit
  try {
    const { rows } = await pool.query('SELECT DISTINCT season FROM bullpen_days ORDER BY season DESC LIMIT 20')
    const v = rows.map(r => Number(r.season))
    cache.set('seasons', { at: Date.now(), v })
    return v
  } catch (e) {
    console.error('[getBullpenSeasons] DB error:', (e as Error).message)
    return []
  }
}

export async function getTeamBullpen(season: number, teamId: number): Promise<TeamBullpen | null> {
  const pool = getGcpSqlPool()
  if (!pool) return null
  const key = `team:${season}:${teamId}`
  const hit = cached<TeamBullpen>(key)
  if (hit) return hit
  try {
    const { rows } = await pool.query(
      `SELECT game_pk, to_char(game_date, 'YYYY-MM-DD') AS d, opp, team_runs, opp_runs, player_id, is_start, inn, outs_in, margin, ir, irs,
              r, er, outs, h, bb, k, bf, w, l, sv, hld, bs, hand, faced, lineup_same, pitches
         FROM bullpen_apps WHERE season = $1 AND team_id = $2
        ORDER BY game_date, game_pk, seq LIMIT 3000`, [season, teamId])
    if (!rows.length) return null
    const games: BullpenGame[] = []
    const byPk = new Map<number, BullpenGame>()
    const ids = new Set<number>()
    for (const r of rows) {
      const pk = Number(r.game_pk)
      let g = byPk.get(pk)
      if (!g) { g = { pk, date: r.d, opp: r.opp, rs: Number(r.team_runs), ra: Number(r.opp_runs), p: [] }; byPk.set(pk, g); games.push(g) }
      const id = Number(r.player_id)
      ids.add(id)
      g.p.push([id, r.is_start ? 1 : 0, Number(r.inn), Number(r.outs_in), Number(r.margin), Number(r.ir), Number(r.irs), Number(r.r), Number(r.er),
        Number(r.outs), Number(r.h), Number(r.bb), Number(r.k), Number(r.bf), Number(r.w), Number(r.l), Number(r.sv), Number(r.hld), Number(r.bs),
        r.hand === 'L' ? 'L' : 'R', String(r.faced ?? ''), r.lineup_same == null ? null : Number(r.lineup_same), r.pitches == null ? null : Number(r.pitches)])
    }
    const ppl = await pool.query('SELECT player_id, name, primary_pos FROM bullpen_people WHERE season = $1 AND player_id = ANY($2::int[]) LIMIT 400',
      [season, [...ids]])
    const meta = new Map(ppl.rows.map(p => [Number(p.player_id), { name: String(p.name), pos: String(p.primary_pos ?? 'P') }]))
    const tally = new Map<number, { apps: number; gs: number; hand: 'L' | 'R' }>()
    for (const g of games) for (const a of g.p) {
      const t = tally.get(a[0]) ?? { apps: 0, gs: 0, hand: a[19] }
      t.apps++; t.gs += a[1]; t.hand = a[19]
      tally.set(a[0], t)
    }
    const nodes: BullpenNode[] = [...tally].map(([id, t]) => {
      const m = meta.get(id)
      return { id, name: m?.name ?? `#${id}`, apps: t.apps, gs: t.gs, sp: t.gs >= t.apps / 2, pos: !!m && m.pos !== 'P' && m.pos !== 'TWP', hand: t.hand }
    })
    const v: TeamBullpen = { season, teamId, asOf: games[games.length - 1].date, games, nodes }
    cache.set(key, { at: Date.now(), v })
    return v
  } catch (e) {
    console.error('[getTeamBullpen] DB error:', (e as Error).message)
    return null
  }
}

export async function getLeagueBullpen(season: number): Promise<LeagueBullpen | null> {
  const pool = getGcpSqlPool()
  if (!pool) return null
  const key = `league:${season}`
  const hit = cached<LeagueBullpen>(key)
  if (hit) return hit
  try {
    // One pass over the season's relief entries (about 16,000 rows). same = share of his first 3 batters on his side; d = same - lineup alone.
    const { rows } = await pool.query(
      `WITH rel AS (
         SELECT team, team_id, player_id, hand, lineup_same,
                (length(faced) - length(replace(faced, hand, '')))::real / length(faced) AS same,
                (inn >= 7 AND margin BETWEEN -1 AND ir + 1) AS high
           FROM bullpen_apps
          WHERE season = $1 AND NOT is_start AND length(faced) > 0 AND lineup_same IS NOT NULL
       ), club AS (
         SELECT team, max(team_id) AS team_id, count(*) AS n, avg(same) AS obs, avg(lineup_same) AS chance,
                coalesce(stddev_samp(same - lineup_same), 0) / sqrt(count(*)) AS gap_se,
                count(*) FILTER (WHERE hand = 'L') AS ln,
                avg(same) FILTER (WHERE hand = 'L') AS lobs, avg(lineup_same) FILTER (WHERE hand = 'L') AS lch,
                count(*) FILTER (WHERE high) AS hpn
           FROM rel GROUP BY team
       ), arms AS (
         SELECT team, player_id, count(*) AS hp, row_number() OVER (PARTITION BY team ORDER BY count(*) DESC, player_id) AS rk
           FROM rel WHERE high GROUP BY team, player_id
       ), top AS (
         SELECT a.team, sum(a.hp) AS top_hp,
                json_agg(json_build_array(coalesce(p.name, a.player_id::text), a.hp) ORDER BY a.rk) AS names
           FROM arms a LEFT JOIN bullpen_people p ON p.season = $1 AND p.player_id = a.player_id
          WHERE a.rk <= 3 GROUP BY a.team
       )
       SELECT c.*, t.top_hp, t.names, (SELECT to_char(max(game_date), 'YYYY-MM-DD') FROM bullpen_days WHERE season = $1) AS as_of
         FROM club c LEFT JOIN top t USING (team) ORDER BY c.team LIMIT 40`, [season])
    if (!rows.length) return null
    const clubs: ClubRow[] = rows.map(r => {
      const hpn = Number(r.hpn), top3 = hpn ? Number(r.top_hp ?? 0) / hpn : null
      return {
        team: r.team, teamId: Number(r.team_id), n: Number(r.n), obs: Number(r.obs), chance: Number(r.chance), gapSe: Number(r.gap_se),
        ln: Number(r.ln), lobs: r.lobs == null ? null : Number(r.lobs), lch: r.lch == null ? null : Number(r.lch),
        hpn, top3, top3Se: top3 == null ? null : Math.sqrt(top3 * (1 - top3) / hpn),
        topNames: ((r.names ?? []) as [string, number | string][]).map(([nm, v]) => [String(nm), Number(v)] as [string, number]),
      }
    })
    const v: LeagueBullpen = { season, asOf: rows[0].as_of ?? '', clubs }
    cache.set(key, { at: Date.now(), v })
    return v
  } catch (e) {
    console.error('[getLeagueBullpen] DB error:', (e as Error).message)
    return null
  }
}

/** [game_pk, ab, pitcher, batter, inning, outs_before, bases (1 first, 2 second, 4 third), margin, spot (0 = unknown), stand, event, runs] */
export type PaRow = [number, number, number, number, number, number, number, number, number, 'L' | 'R' | '', string, number]

/** Every plate appearance the club's pitchers threw (bullpen_pas, written by scripts/build_bullpen.py): about 6,200 rows a season.
 *  The Matchups, Workload and Game views are built from these in the browser. */
export async function getTeamPas(season: number, teamId: number): Promise<PaRow[] | null> {
  const pool = getGcpSqlPool()
  if (!pool) return null
  const key = `pas:${season}:${teamId}`
  const hit = cached<PaRow[]>(key)
  if (hit) return hit
  try {
    const { rows } = await pool.query(
      `SELECT game_pk, ab, pitcher, batter, inning, outs_before, bases, margin, spot, stand, event, runs
         FROM bullpen_pas WHERE season = $1 AND team_id = $2 ORDER BY game_pk, ab LIMIT 9000`, [season, teamId])
    const v: PaRow[] = rows.map(r => [Number(r.game_pk), Number(r.ab), Number(r.pitcher), Number(r.batter), Number(r.inning), Number(r.outs_before),
      Number(r.bases), Number(r.margin), r.spot == null ? 0 : Number(r.spot), r.stand === 'L' || r.stand === 'R' ? r.stand : '', String(r.event ?? ''), Number(r.runs)])
    cache.set(key, { at: Date.now(), v })
    return v
  } catch (e) {
    console.error('[getTeamPas] DB error:', (e as Error).message)
    return null
  }
}

/** [game_pk, pitcher, inning, pitch_type, speed mph, zone (17-zone code: z1-z9 in the zone, z5 the heart; d/u/t/f and pairs outside), res, plate_z ft] */
export type PitchRow = [number, number, number, string, number | null, string, string, number | null]

/** Every relief pitch the club threw that league_pitch_seq holds (Savant pitch rows, joined to bullpen_pas for the inning and to bullpen_apps to
 *  drop starters). Served by /api/mlb/bullpen/pitches, Pro only. league_pitch_seq does not cover every date: callers show its coverage. */
export async function getTeamReliefPitches(season: number, teamId: number): Promise<{ rows: PitchRow[]; from: string | null; to: string | null } | null> {
  const pool = getGcpSqlPool()
  if (!pool) return null
  const key = `pitches:${season}:${teamId}`
  const hit = cached<{ rows: PitchRow[]; from: string | null; to: string | null }>(key)
  if (hit) return hit
  try {
    const [{ rows }, cov] = await Promise.all([
      pool.query(
        `SELECT s.game_pk, s.pitcher, p.inning, s.pitch_type, s.speed, s.zone, s.res, s.plate_z
           FROM bullpen_pas p
           JOIN league_pitch_seq s ON s.season = p.season AND s.game_pk = p.game_pk AND s.ab = p.ab
           JOIN bullpen_apps a ON a.season = p.season AND a.game_pk = p.game_pk AND a.team_id = p.team_id AND a.player_id = s.pitcher
          WHERE p.season = $1 AND p.team_id = $2 AND NOT a.is_start
          ORDER BY s.game_pk, s.ab, s.pn LIMIT 30000`, [season, teamId]),
      pool.query(`SELECT min(game_date)::text AS f, max(game_date)::text AS t FROM league_seq_days WHERE season = $1`, [season]),
    ])
    const v = {
      rows: rows.map(r => [Number(r.game_pk), Number(r.pitcher), Number(r.inning), String(r.pitch_type ?? ''),
        r.speed == null ? null : Math.round(Number(r.speed) * 10) / 10, String(r.zone ?? ''), String(r.res ?? ''),
        r.plate_z == null ? null : Math.round(Number(r.plate_z) * 100) / 100] as PitchRow),
      from: cov.rows[0]?.f ?? null, to: cov.rows[0]?.t ?? null,
    }
    cache.set(key, { at: Date.now(), v })
    return v
  } catch (e) {
    console.error('[getTeamReliefPitches] DB error:', (e as Error).message)
    return null
  }
}

export type LeagueReliever = {
  id: number; name: string; hand: 'L' | 'R'; teamId: number; team: string
  apps: number; outs: number; bf: number; k: number; bb: number; r: number; ir: number; irs: number; hp: number; late: number
}

/** Every pitcher with 10+ relief entries in the season, all clubs (from bullpen_apps; his club = the one he pitched for most recently).
 *  hp = high-pressure entries (the lab's plain rule), late = entries in the 7th inning or later. */
export async function getLeagueRelievers(season: number): Promise<LeagueReliever[]> {
  const pool = getGcpSqlPool()
  if (!pool) return []
  const key = `relievers:${season}`
  const hit = cached<LeagueReliever[]>(key)
  if (hit) return hit
  try {
    const { rows } = await pool.query(
      `WITH r AS (SELECT * FROM bullpen_apps WHERE season = $1 AND NOT is_start),
            last AS (SELECT DISTINCT ON (player_id) player_id, team_id, team FROM r ORDER BY player_id, game_date DESC, game_pk DESC)
       SELECT r.player_id, max(pp.name) AS name, max(r.hand) AS hand, last.team_id, last.team,
              count(*) AS apps, sum(r.outs) AS outs, sum(r.bf) AS bf, sum(r.k) AS k, sum(r.bb) AS bb, sum(r.r) AS runs,
              sum(r.ir) AS ir, sum(r.irs) AS irs,
              count(*) FILTER (WHERE r.inn >= 7 AND r.margin >= -1 AND r.margin <= r.ir + 1) AS hp,
              count(*) FILTER (WHERE r.inn >= 7) AS late
         FROM r JOIN last USING (player_id)
         LEFT JOIN bullpen_people pp ON pp.season = $1 AND pp.player_id = r.player_id
        WHERE coalesce(pp.primary_pos, 'P') IN ('P', 'TWP')
        GROUP BY r.player_id, last.team_id, last.team
       HAVING count(*) >= 10
        ORDER BY count(*) DESC LIMIT 1500`, [season])
    const v: LeagueReliever[] = rows.map(r => ({
      id: Number(r.player_id), name: String(r.name ?? r.player_id), hand: r.hand === 'L' ? 'L' : 'R', teamId: Number(r.team_id), team: String(r.team),
      apps: Number(r.apps), outs: Number(r.outs), bf: Number(r.bf), k: Number(r.k), bb: Number(r.bb), r: Number(r.runs),
      ir: Number(r.ir), irs: Number(r.irs), hp: Number(r.hp), late: Number(r.late),
    }))
    cache.set(key, { at: Date.now(), v })
    return v
  } catch (e) {
    console.error('[getLeagueRelievers] DB error:', (e as Error).message)
    return []
  }
}

export type ClubRelief = {
  teamId: number; team: string; apps: number; outs: number; r: number; bf: number; k: number; bb: number
  ir: number; irs: number; sv: number; bs: number; hp: number
}

/** One row per club: its whole relief line for the season (every non-starting appearance, by the club he pitched for that day), and
 *  high-pressure entries by the lab's plain rule. Used to rank a club's bullpen among the 30 on the Overview and the MLB view. */
export async function getLeagueClubRelief(season: number): Promise<ClubRelief[]> {
  const pool = getGcpSqlPool()
  if (!pool) return []
  const key = `clubrelief:${season}`
  const hit = cached<ClubRelief[]>(key)
  if (hit) return hit
  try {
    const { rows } = await pool.query(
      `SELECT team_id, max(team) AS team, count(*) AS apps, sum(outs) AS outs, sum(r) AS runs, sum(bf) AS bf, sum(k) AS k, sum(bb) AS bb,
              sum(ir) AS ir, sum(irs) AS irs, sum(sv) AS sv, sum(bs) AS bs,
              count(*) FILTER (WHERE inn >= 7 AND margin >= -1 AND margin <= ir + 1) AS hp
         FROM bullpen_apps WHERE season = $1 AND NOT is_start
        GROUP BY team_id ORDER BY team_id LIMIT 40`, [season])
    const v: ClubRelief[] = rows.map(r => ({
      teamId: Number(r.team_id), team: String(r.team), apps: Number(r.apps), outs: Number(r.outs), r: Number(r.runs), bf: Number(r.bf),
      k: Number(r.k), bb: Number(r.bb), ir: Number(r.ir), irs: Number(r.irs), sv: Number(r.sv), bs: Number(r.bs), hp: Number(r.hp),
    }))
    cache.set(key, { at: Date.now(), v })
    return v
  } catch (e) {
    console.error('[getLeagueClubRelief] DB error:', (e as Error).message)
    return []
  }
}
