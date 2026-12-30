import 'server-only'
// src/lib/lab-profile/data.ts
//
// Server reads for the lab Profile tabs. Cloud SQL only: no Savant, MLB Stats API or VM database call is made here, so a page never waits on an outside service.
//   league_player_season  season lines and the league pool        (writer: scripts/sync_league_players.py)
//   savant_cache_gcp      his season of pitches, stored whole     (writer: src/lib/savant-cache.ts, warmed by scripts/warm_player_logs_gcp.ts)
//   bullpen_apps          innings and earned runs, game by game   (writer: scripts/build_bullpen.py)
//   league_zone17         league results by pitch type            (writer: scripts/build_league_zone17.py)
//   pitch_shape_pitcher   league movement and speed by pitch type (writer: scripts/build_pitch_shape_pitcher.py)
//   savant_cache_gcp      Savant's league leaderboards            (writer: scripts/warm_savant_cache_gcp.mjs, nightly)
//   games                 opponent for a hitter's games
// Every reader answers null for "no data" and throws on a database error, so an outage is shown as an outage and never cached as an empty player.

import { cache } from 'react'
import { getGcpSqlPool, isGcpSqlBackedOff } from '@/lib/gcp-sql'
import { readStoredCache } from '@/lib/savant-cache'
import { calendarSeason } from '@/lib/pitch-shape/season'
import { PITCH_ORDER, pitchLabel } from '@/lib/lab/pitch-meta'
import type { PitcherPitchLog } from '@/lib/pitcher-pitch-log'
import type { BatterPitchLog } from '@/lib/batter-pitch-log'
import { agg, COUNTS, countKey, direction, fromBatterLog, fromPitcherLog, groupBy, INNINGS, inningKey, MONTH, monthOf, RUNNERS, type Agg, type Group, type P, type Role } from './stats'
import { METRICS, POOL_MIN } from './metrics'
import { summarizeLog, type LeagueShape, type LogSummary, type ShapePool } from '@/lib/pitching-lab/dashboard'

export const num = (v: unknown): number | null => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v))
const db = () => {
  const p = getGcpSqlPool()
  if (!p) throw new Error(isGcpSqlBackedOff() ? '[lab-profile] Cloud SQL proxy unreachable (backoff active)' : '[lab-profile] Cloud SQL is not configured')
  return p
}

/* ------------------------------------------------------------------ small in-process cache: league-wide reads are the same for every visitor */
const HOUR = 3600_000
const mem = new Map<string, { at: number; p: Promise<unknown> }>()
export function hourly<T>(key: string, load: () => Promise<T>): Promise<T> {
  const hit = mem.get(key)
  if (hit && Date.now() - hit.at < HOUR) return hit.p as Promise<T>
  const p = load().catch(e => { mem.delete(key); throw e })   // a failure is never kept
  mem.set(key, { at: Date.now(), p })
  return p
}

/* ------------------------------------------------------------------ stats kept only in Savant's stored leaderboards */
type Row = Record<string, string>
/** The leaderboards were stored by different readers in three shapes; this reads any of them as one object per player. A missing one is an empty list, so its stats show as not measured. */
export async function board(key: string): Promise<Row[]> {
  const v = (await readStoredCache<unknown>(key))?.value as Row[] | { headers: string[]; rows?: string[][]; lines?: string[] } | undefined
  if (!v) return []
  if (Array.isArray(v)) return v
  const split = (l: string) => [...l.matchAll(/("([^"]*)"|[^,]*)(,|$)/g)].map(m => m[2] ?? m[1])
  const rows = v.rows ?? (v.lines ?? []).slice(1).map(split)
  return rows.map(r => Object.fromEntries(v.headers.map((h, i) => [h, r[i] ?? ''])))
}
/** [stat name here, column there, divide by] */
type Take = [string, string, number?]
async function leagueExtras(role: Role, season: number): Promise<Map<number, Record<string, number>>> {
  const savant = 'https://baseballsavant.mlb.com/leaderboard'
  const contact: Take[] = [['sweet', 'anglesweetspotpercent', 100], ['maxEv', 'max_hit_speed'], ['angle', 'avg_hit_angle']]
  const from: [string, Take[]][] = role === 'pitching' ? [
    [`statcast-full:pitcher-statcast:${season}`, contact],
    [`statcast-full:pitcher-custom:${season}`, [['gb', 'groundballs_percent', 100], ['fb', 'flyballs_percent', 100]]],
    [`stats-search-csv:v1:savant-expected-pitcher:${season}`, [['woba', 'woba'], ['slg', 'slg']]],
  ] : [
    [`statcast-full:batter-statcast:${season}`, contact],
    [`statcast-full:batter-custom:${season}`, [['gb', 'groundballs_percent', 100], ['fb', 'flyballs_percent', 100], ['ld', 'linedrives_percent', 100], ['pull', 'pull_percent', 100], ['oppo', 'opposite_percent', 100]]],
    [`stats-data-csv:v1:${savant}/expected_statistics?type=batter&year=${season}&position=&team=&min=1&csv=true`, [['woba', 'woba']]],
    [`stats-search-csv:v1:savant-bat-tracking:${season}`, [['batSpeed', 'avg_bat_speed'], ['squared', 'squared_up_per_swing']]],
    [`stats-search-csv:v1:savant-oaa:${season}`, [['oaa', 'outs_above_average']]],
  ]
  const out = new Map<number, Record<string, number>>()
  const boards = await Promise.all(from.map(f => board(f[0])))
  boards.forEach((rows, i) => rows.forEach(r => {
    const id = Number(r.player_id ?? r.id)
    if (!id) return
    const o = out.get(id) ?? {}
    for (const [k, col, by] of from[i][1]) { const v = num(r[col]); if (v != null) o[k] = v / (by ?? 1) }
    out.set(id, o)
  }))
  return out
}

/* ------------------------------------------------------------------ league pool */
type SeasonRow = { id: number; name: string; position: string | null; teamId: number | null; stats: Record<string, unknown> }
const seasonRows = (role: Role, season: number) => hourly(`rows:${role}:${season}`, async () => {
  const [r, extra] = await Promise.all([
    db().query(`SELECT player_id, name, position, team_id, stats FROM public.league_player_season WHERE league_key = 'mlb' AND grp = $1 AND season = $2 LIMIT 3000`, [role, season]),
    leagueExtras(role, season),
  ])
  return r.rows.map((x): SeasonRow => ({ id: Number(x.player_id), name: String(x.name ?? ''), position: x.position ?? null, teamId: num(x.team_id), stats: { ...extra.get(Number(x.player_id)), ...x.stats } }))
})
const latestSeason = (role: Role) => hourly(`latest:${role}`, async () => {
  const r = await db().query(`SELECT max(season) AS s FROM public.league_player_season WHERE league_key = 'mlb' AND grp = $1`, [role])
  return Number(r.rows[0]?.s) || calendarSeason()
})

/** `vals` lines up with SeasonProfile.pool. `share` = (players he beats + half the ties + 0.5) / pool, for the 20-80 grade. */
export type SwarmMetric = { key: string; value: number | null; pct: number | null; share: number | null; median: number; vals: (number | null)[] }
export type SeasonProfile = { season: number; name: string; position: string | null; teamId: number | null; stats: Record<string, number | null>; sample: number; inPool: boolean; poolN: number; pool: string[] /* names, him left out */; swarms: SwarmMetric[] }

/** Once per request: the page, its header and the career table all ask. */
export const getSeasonProfile = cache(async (role: Role, id: number): Promise<SeasonProfile | null> => {
  const season = await latestSeason(role)
  const rows = await seasonRows(role, season)
  const me = rows.find(r => r.id === id)
  if (!me) return null
  // xISO is worked out here so it exists for everyone.
  const val = (r: SeasonRow, k: string) => { if (k !== 'xiso') return num(r.stats[k]); const s = num(r.stats.xslg), a = num(r.stats.xba); return s == null || a == null ? null : Math.round((s - a) * 1000) / 1000 }
  const size = (r: SeasonRow) => num(r.stats[role === 'pitching' ? 'ip' : 'pa']) ?? 0
  const inPool = size(me) >= POOL_MIN[role].n
  const others = rows.filter(r => r.id !== id && size(r) >= POOL_MIN[role].n)
  const swarms = METRICS[role].map((m): SwarmMetric => {
    const vals = others.map(r => val(r, m.key)), value = val(me, m.key)
    const sorted = vals.filter((v): v is number => v != null).sort((a, b) => a - b)
    const n = sorted.length, ok = value != null && n >= 30   // under 30 players there is no percentile
    const beaten = ok ? sorted.filter(v => (m.lowerBetter ? v > value : v < value)).length + sorted.filter(v => v === value).length / 2 : 0
    return { key: m.key, value, vals, median: n ? sorted[Math.floor(n / 2)] : 0, pct: ok ? Math.min(99, Math.round((100 * beaten) / n)) : null, share: ok ? (beaten + 0.5) / (n + 1) : null }
  })
  return {
    season, name: me.name, position: me.position, teamId: me.teamId, sample: size(me), inPool, poolN: others.length + (inPool ? 1 : 0), pool: others.map(r => r.name), swarms,
    stats: { ...Object.fromEntries(Object.entries(me.stats).map(([k, v]) => [k, num(v)])), xiso: val(me, 'xiso') },
  }
})

/* ------------------------------------------------------------------ league movement by pitch type */
const SHAPE_MIN = 100
/** The same shape /api/mlb/pitch-shape-league answers with, from Cloud SQL instead of a live Savant download: a 1-SD ellipse and sorted speed, rise and sweep for each hand and pitch. */
export const getLeagueShape = (season: number) => hourly(`shape:${season}`, async (): Promise<LeagueShape> => {
  const r = await db().query('SELECT pitch_type, p_throws, velo, ivb, hb FROM public.pitch_shape_pitcher WHERE season = $1 AND n_pitches >= $2 AND velo IS NOT NULL AND ivb IS NOT NULL AND hb IS NOT NULL LIMIT 8000', [season, SHAPE_MIN])
  const by = new Map<string, { velo: number; ivb: number; hb: number }[]>()
  for (const x of r.rows) { const k = `${String(x.p_throws).trim()}|${x.pitch_type}`; const v = { velo: Number(x.velo), ivb: Number(x.ivb), hb: Number(x.hb) }; const a = by.get(k); if (a) a.push(v); else by.set(k, [v]) }
  const hands: LeagueShape['hands'] = { L: {}, R: {} }
  for (const [k, ps] of by) {
    const [hand, type] = k.split('|'), n = ps.length
    if ((hand !== 'L' && hand !== 'R') || n < 15) continue
    const mx = ps.reduce((s, p) => s + p.hb, 0) / n, my = ps.reduce((s, p) => s + p.ivb, 0) / n
    const cov = (f: (p: { ivb: number; hb: number }) => number) => ps.reduce((s, p) => s + f(p), 0) / (n - 1)
    const xx = cov(p => (p.hb - mx) ** 2), yy = cov(p => (p.ivb - my) ** 2), xy = cov(p => (p.hb - mx) * (p.ivb - my))
    const mid = (xx + yy) / 2, d = Math.sqrt(Math.max(mid * mid - (xx * yy - xy * xy), 0))
    const ang = Math.abs(xy) > 1e-9 ? (Math.atan2(mid + d - xx, xy) * 180) / Math.PI : xx >= yy ? 0 : 90
    const col = (f: (p: { velo: number; ivb: number; hb: number }) => number) => ps.map(f).sort((a, b) => a - b)
    const pool: ShapePool = { range: { n, mx: +mx.toFixed(2), my: +my.toFixed(2), a: +Math.sqrt(mid + d).toFixed(2), b: +Math.sqrt(Math.max(mid - d, 0)).toFixed(2), ang: +ang.toFixed(1) }, velo: col(p => p.velo), ivb: col(p => p.ivb), hb: col(p => Math.abs(p.hb)) }
    hands[hand][type] = pool
  }
  return { season, minPitches: SHAPE_MIN, hands }
})

/** What each of his pitches allowed beside what the contact usually brings, with Savant's runs saved per 100. */
export type PitchResult = { code: string; pa: number; rv100: number | null; putAway: number | null; k: number | null; ba: number | null; xba: number | null; slg: number | null; xslg: number | null; woba: number | null; xwoba: number | null }
const arsenalBoard = (season: number) => hourly(`arsenal:${season}`, () => board(`statcast-full:pitcher-arsenal:${season}`))
async function pitchResults(id: number, season: number): Promise<PitchResult[]> {
  const share = (v: string) => { const x = num(v); return x == null ? null : x / 100 }
  return (await arsenalBoard(season)).filter(r => Number(r.player_id) === id).map(r => ({
    code: r.pitch_type, pa: num(r.pa) ?? 0, rv100: num(r.run_value_per_100), putAway: share(r.put_away), k: share(r.k_percent),
    ba: num(r.ba), xba: num(r.est_ba), slg: num(r.slg), xslg: num(r.est_slg), woba: num(r.woba), xwoba: num(r.est_woba),
  })).sort((a, b) => b.pa - a.pa)
}

/* ------------------------------------------------------------------ his pitches */
export type StoredLog = { season: number; raw: PitcherPitchLog | null /* pitchers only */; rawBat: BatterPitchLog | null /* hitters only */; pitches: P[]; names: Record<number, string>; through: string }
export async function getStoredPitches(role: Role, id: number): Promise<StoredLog | null> {
  const now = calendarSeason()
  // In March the new season has no games yet, so last season is shown until the first one is stored.
  for (const season of [now, now - 1]) {
    const key = role === 'pitching' ? `pitch-log:v2:mlb:season:${season}:${id}` : `pitch-log:v4:${id}:${season}`
    const row = await readStoredCache<PitcherPitchLog | BatterPitchLog>(key)
    if (!row?.value?.pitches?.length) continue
    const pitches = role === 'pitching' ? fromPitcherLog(row.value as PitcherPitchLog) : fromBatterLog(row.value as BatterPitchLog)
    const names = role === 'pitching' ? (row.value as PitcherPitchLog).batterNames : (row.value as BatterPitchLog).pitcherNames
    return { season, raw: role === 'pitching' ? (row.value as PitcherPitchLog) : null, rawBat: role === 'hitting' ? (row.value as BatterPitchLog) : null, pitches, names, through: pitches.reduce((m, p) => (p.date > m ? p.date : m), '') }
  }
  return null
}

/* ------------------------------------------------------------------ box lines */
export type BoxLine = { g: number; gs: number; outs: number; er: number; h: number; bb: number; k: number; bf: number; np: number }
type BoxGame = BoxLine & { gamePk: number; date: string; opp: string; note: string /* win, loss, save or hold */ }
async function pitcherGames(id: number, season: number): Promise<BoxGame[]> {
  const r = await db().query(
    `SELECT game_pk, to_char(game_date, 'YYYY-MM-DD') AS d, opp, is_start, outs, er, h, bb, k, bf, pitches, w, l, sv, hld FROM public.bullpen_apps WHERE player_id = $1 AND season = $2 ORDER BY game_date LIMIT 200`, [id, season])
  return r.rows.map(x => ({ gamePk: Number(x.game_pk), date: x.d, opp: x.opp ?? '', g: 1, gs: x.is_start ? 1 : 0, outs: Number(x.outs), er: Number(x.er), h: Number(x.h), bb: Number(x.bb), k: Number(x.k), bf: Number(x.bf), np: Number(x.pitches), note: x.w ? 'Win' : x.l ? 'Loss' : x.sv ? 'Save' : x.hld ? 'Hold' : '' }))
}
const sumBox = (gs: BoxLine[]): BoxLine => gs.reduce((t, g) => ({ g: t.g + g.g, gs: t.gs + g.gs, outs: t.outs + g.outs, er: t.er + g.er, h: t.h + g.h, bb: t.bb + g.bb, k: t.k + g.k, bf: t.bf + g.bf, np: t.np + g.np }), { g: 0, gs: 0, outs: 0, er: 0, h: 0, bb: 0, k: 0, bf: 0, np: 0 })

async function hitterOpponents(ps: P[]): Promise<Record<number, string>> {
  const side = new Map<number, 'T' | 'B' | null>()
  for (const p of ps) if (p.g != null && !side.has(p.g)) side.set(p.g, p.topBot)
  if (!side.size) return {}
  const r = await db().query('SELECT game_pk, home_team, away_team FROM public.games WHERE game_pk = ANY($1::int[]) LIMIT 400', [[...side.keys()]])
  return Object.fromEntries(r.rows.map(x => { const t = side.get(Number(x.game_pk)); return [Number(x.game_pk), t === 'T' ? `at ${x.home_team}` : t === 'B' ? `vs ${x.away_team}` : ''] }))
}

/* ------------------------------------------------------------------ payloads */
const byPitch = (ps: P[]) => groupBy(ps, p => p.pt, undefined, pitchLabel)
const byZone = (ps: P[]): Record<string, Agg> => Object.fromEntries(groupBy(ps, p => p.zone).map(g => [g.key, g.a]))

export type MonthGame = { g: number; date: string; opp: string; a: Agg; box: BoxLine | null }
export type MonthData = { key: number; label: string; a: Agg; box: BoxLine | null; pitches: Group[]; zones: Record<string, Agg>; games: MonthGame[] | null; nGames: number }
export type MonthsPayload = { role: Role; season: number; through: string; a: Agg; box: BoxLine | null; pitches: Group[]; zones: Record<string, Agg>; months: MonthData[] }

/** `full`: Pro, or today's free look at this player. Without it `games` is null: the game lines are never built or sent. */
export async function getMonths(role: Role, id: number, full: boolean): Promise<MonthsPayload | null> {
  const log = await getStoredPitches(role, id)
  if (!log) return null
  const [box, opps] = await Promise.all([
    role === 'pitching' ? pitcherGames(id, log.season) : Promise.resolve([] as BoxGame[]),
    role === 'hitting' && full ? hitterOpponents(log.pitches) : Promise.resolve({} as Record<number, string>),
  ])
  const keys = [...new Set(log.pitches.map(p => monthOf(p.date)))].sort((a, b) => a - b)
  const months = keys.map((key): MonthData => {
    const ps = log.pitches.filter(p => monthOf(p.date) === key)
    const bs = box.filter(b => monthOf(b.date) === key)
    const pks = [...new Set(ps.map(p => p.g).filter((g): g is number => g != null))]
    const games = !full ? null : pks.map((g): MonthGame => {
      const gp = ps.filter(p => p.g === g), b = bs.find(x => x.gamePk === g) ?? null
      return { g, date: gp[0].date, opp: b ? `${gp[0].topBot === 'T' ? 'vs' : 'at'} ${b.opp}` : opps[g] ?? '', a: agg(gp), box: b }
    }).sort((x, y) => x.date.localeCompare(y.date) || x.g - y.g)
    return { key, label: MONTH[key], a: agg(ps), box: bs.length ? sumBox(bs) : null, pitches: byPitch(ps), zones: byZone(ps), games, nGames: pks.length }
  })
  return { role, season: log.season, through: log.through, a: agg(log.pitches), box: box.length ? sumBox(box) : null, pitches: byPitch(log.pitches), zones: byZone(log.pitches), months }
}

export type PitchData = { code: string; label: string; a: Agg; share: number; spin: number | null; ivb: number | null; hb: number | null; sides: Group[]; counts: Group[]; months: Group[]; zones: Record<string, Agg>; sideZones: { key: string; label: string; n: number; zones: Record<string, Agg> }[]; runners: Group[] | null; innings: Group[] | null; tto: Group[] | null; league: { xwoba: number | null; hard: number | null; brl: number | null } | null }
export type ContactData = { types: Group[]; directions: Group[] }
/** What the movement, count and speed panels draw from. */
export type ShapeData = { L: LogSummary; league: LeagueShape; results: PitchResult[] }
export type PitchesPayload = { role: Role; shape: ShapeData | null; season: number; through: string; pitches: PitchData[]; contact: ContactData | null }

const leagueByPitch = (season: number) => hourly(`zone17:${season}`, async () => {
  const r = await db().query(
    `SELECT pitch_type, p_throws, sum(xwoba) / nullif(sum(den), 0) AS xw, sum(xwoba) AS xs, sum(den) AS den, sum(hard) AS hard, sum(barrels) AS brl, sum(bbe) AS bbe FROM public.league_zone17 WHERE season = $1 GROUP BY 1, 2 LIMIT 200`, [season])
  return r.rows.map(x => ({ pt: String(x.pitch_type), hand: String(x.p_throws), xs: Number(x.xs), den: Number(x.den), hard: Number(x.hard), brl: Number(x.brl), bbe: Number(x.bbe) }))
})
const mean = (xs: (number | null)[]) => { const v = xs.filter((x): x is number => x != null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null }
const TTO = [{ key: '1', label: 'First time facing a hitter' }, { key: '2', label: 'Second time' }, { key: '3', label: 'Third time or more' }]
const TYPES = [{ key: 'ground_ball', label: 'Ground balls' }, { key: 'line_drive', label: 'Line drives' }, { key: 'fly_ball', label: 'Fly balls' }, { key: 'popup', label: 'Pop-ups' }]
const DIRS = [{ key: 'pull', label: 'Pulled' }, { key: 'center', label: 'Up the middle' }, { key: 'oppo', label: 'Opposite field' }]

export async function getPitches(role: Role, id: number, full: boolean): Promise<PitchesPayload | null> {
  const log = await getStoredPitches(role, id)
  if (!log) return null
  const [lg, shape17, results] = await Promise.all([leagueByPitch(log.season), role === 'pitching' ? getLeagueShape(log.season) : null, role === 'pitching' ? pitchResults(id, log.season) : []])
  const ps = log.pitches
  const league = (code: string): PitchData['league'] => {
    // A pitch type is compared with the same pitch across MLB; "All pitches" with every pitch.
    const rs = lg.filter(r => code === 'ALL' || r.pt === code)
    const t = rs.reduce((s, r) => ({ xs: s.xs + r.xs, den: s.den + r.den, hard: s.hard + r.hard, brl: s.brl + r.brl, bbe: s.bbe + r.bbe }), { xs: 0, den: 0, hard: 0, brl: 0, bbe: 0 })
    return t.den < 100 || t.bbe < 100 ? null : { xwoba: t.xs / t.den, hard: t.hard / t.bbe, brl: t.brl / t.bbe }
  }
  const sideOrder = role === 'pitching' ? [{ key: 'L', label: 'Left-handed hitters' }, { key: 'R', label: 'Right-handed hitters' }] : [{ key: 'L', label: 'Left-handed pitchers' }, { key: 'R', label: 'Right-handed pitchers' }]
  const one = (code: string, label: string, sub: P[]): PitchData => ({
    code, label, a: agg(sub), share: sub.length / ps.length,
    spin: code === 'ALL' ? null : mean(sub.map(p => p.spin)), ivb: code === 'ALL' ? null : mean(sub.map(p => p.ivb)), hb: code === 'ALL' ? null : mean(sub.map(p => p.hb)),
    sides: groupBy(sub, p => p.side, sideOrder), counts: groupBy(sub, countKey, COUNTS), zones: byZone(sub),
    sideZones: sideOrder.map(o => { const xs = sub.filter(p => p.side === o.key); return { ...o, n: xs.length, zones: byZone(xs) } }).filter(o => o.n > 0),
    months: groupBy(sub, p => String(monthOf(p.date)), [4, 5, 6, 7, 8, 9].map(m => ({ key: String(m), label: MONTH[m] }))),
    runners: full ? groupBy(sub, p => p.on, RUNNERS) : null, innings: full ? groupBy(sub, inningKey, INNINGS) : null,
    tto: full && role === 'pitching' ? groupBy(sub, p => (p.tto == null ? null : String(Math.min(3, p.tto))), TTO) : null,
    league: league(code),
  })
  const rank = (c: string) => { const i = PITCH_ORDER.indexOf(c); return i < 0 ? 99 : i }
  const codes = byPitch(ps).sort((x, y) => y.a.n - x.a.n || rank(x.key) - rank(y.key))
  return {
    role, season: log.season, through: log.through, shape: log.raw && shape17 ? { L: summarizeLog(log.raw), league: shape17, results } : null,
    pitches: [one('ALL', 'All pitches', ps), ...codes.map(c => one(c.key, c.label, ps.filter(p => p.pt === c.key)))],
    contact: role === 'hitting' ? { types: groupBy(ps.filter(p => p.desc === 'hit_into_play'), p => p.bb, TYPES), directions: groupBy(ps, direction, DIRS) } : null,
  }
}

/** One ball in play: feet right of and out from home plate, how it ended, exit speed, xwOBA, pitch and direction. */
export type Ball = { x: number; y: number; end: 'hr' | 'hit' | 'out'; ev: number | null; xw: number; pt: string; dir: 'pull' | 'center' | 'oppo' }
export type RecentGame = { g: number; date: string; opp: string; a: Agg; box: BoxLine | null; note: string; hardest: number | null }
export type SnapshotLog = {
  season: number; shape: ShapeData | null; through: string; pitches: Group[]; speeds: Record<string, number | null>; a: Agg; box: BoxLine | null; sides: Group[]
  recent: RecentGame[]
  months: { label: string; era: number; xw: number }[]                     // pitchers
  speedBy: Record<string, { label: string; mph: number; n: number }[]>     // pitchers: each pitch's speed by month
  balls: Ball[]                                                            // hitters
  roll: number[]                                                           // hitters: xwOBA over the last 50 plate appearances, from the 50th on
  gap: { pa: number; from: string; to: string } | null                     // hitters: his longest break, if over 20 days
}
const ROLL = 50
const HITS = ['single', 'double', 'triple', 'home_run']
function ballsInPlay(ps: P[]): Ball[] {
  return ps.flatMap((p): Ball[] => {
    const dir = direction(p)
    if (!dir) return []
    return [{ x: Math.round(2.5 * (p.hcX! - 125.42)), y: Math.round(2.5 * (198.27 - p.hcY!)), end: p.ev === 'home_run' ? 'hr' : HITS.includes(p.ev ?? '') ? 'hit' : 'out', ev: p.exit, xw: p.xwoba ?? p.woba ?? 0, pt: p.pt, dir }]
  })
}
function rollingXwoba(ps: P[], gamesPlayed: number | null): Pick<SnapshotLog, 'roll' | 'gap'> {
  const pas = ps.filter(p => p.den === 1).sort((a, b) => a.date.localeCompare(b.date) || (a.g ?? 0) - (b.g ?? 0) || (a.ab ?? 0) - (b.ab ?? 0))
  const v = pas.map(p => p.xwoba ?? p.woba ?? 0), roll: number[] = []
  let t = 0
  v.forEach((x, i) => { t += x; if (i >= ROLL) t -= v[i - ROLL]; if (i >= ROLL - 1) roll.push(Math.round((t / ROLL) * 1000) / 1000) })
  // His longest break, only where the log covers (nearly) every game he played, so a hole in the log is never shown as time out.
  const days = [...new Set(ps.map(p => p.date))].sort(), logged = new Set(ps.map(p => p.g)).size
  let gap: SnapshotLog['gap'] = null, most = 20
  for (let i = 1; i < days.length; i++) { const d = (Date.parse(days[i]) - Date.parse(days[i - 1])) / 86400_000; if (d > most) { most = d; gap = { pa: pas.filter(p => p.date < days[i]).length, from: days[i - 1], to: days[i] } } }
  return { roll, gap: gamesPlayed != null && logged >= gamesPlayed - 2 ? gap : null }
}

export async function getSnapshotLog(role: Role, id: number): Promise<SnapshotLog | null> {
  const log = await getStoredPitches(role, id)
  if (!log) return null
  const ps = log.pitches, pitching = role === 'pitching'
  const last = new Map<number, P[]>()
  for (const p of ps) if (p.g != null) { const a = last.get(p.g); if (a) a.push(p); else last.set(p.g, [p]) }
  const lastFive = [...last].sort((a, b) => b[1][0].date.localeCompare(a[1][0].date) || b[0] - a[0]).slice(0, 5)
  const [box, league, results, opps, me] = await Promise.all([
    pitching ? pitcherGames(id, log.season) : [], pitching ? getLeagueShape(log.season) : null, pitching ? pitchResults(id, log.season) : [],
    pitching ? {} as Record<number, string> : hitterOpponents(lastFive.flatMap(g => g[1])), pitching ? null : getSeasonProfile(role, id),
  ])
  const pitches = byPitch(ps), keys = [...new Set(ps.map(p => monthOf(p.date)))].sort((a, b) => a - b)
  const recent = lastFive.map(([g, gp]): RecentGame => {
    const b = box.find(x => x.gamePk === g) ?? null
    return { g, date: gp[0].date, opp: b ? `${gp[0].topBot === 'T' ? 'vs' : 'at'} ${b.opp}` : opps[g] ?? '', a: agg(gp), box: b, note: b?.note ?? '', hardest: gp.reduce((m: number | null, p) => (p.desc === 'hit_into_play' && p.exit != null && (m == null || p.exit > m) ? p.exit : m), null) }
  })
  return {
    season: log.season, through: log.through, shape: log.raw && league ? { L: summarizeLog(log.raw), league, results } : null, pitches, a: agg(ps), box: box.length ? sumBox(box) : null,
    speeds: Object.fromEntries(pitches.map(g => [g.key, g.a.vn ? g.a.v / g.a.vn : null])),
    sides: groupBy(ps, p => p.side, [{ key: 'L', label: 'Left' }, { key: 'R', label: 'Right' }]),
    recent,
    months: !pitching ? [] : keys.flatMap(m => { const a = agg(ps.filter(p => monthOf(p.date) === m)), bs = box.filter(b => monthOf(b.date) === m), t = bs.length ? sumBox(bs) : null; return t?.outs && a.den ? [{ label: MONTH[m], era: (27 * t.er) / t.outs, xw: a.xw / a.den }] : [] }),
    speedBy: !pitching ? {} : Object.fromEntries(pitches.map(g => [g.key, keys.flatMap(m => { const a = agg(ps.filter(p => p.pt === g.key && monthOf(p.date) === m)); return a.vn ? [{ label: MONTH[m], mph: Math.round((10 * a.v) / a.vn) / 10, n: a.vn }] : [] })])),
    balls: pitching ? [] : ballsInPlay(ps),
    ...(pitching ? { roll: [], gap: null } : rollingXwoba(ps, me?.stats.g ?? null)),
  }
}

/* ------------------------------------------------------------------ one game, at-bat by at-bat (Pro or today's look; the route checks) */
export type GamePitch = { pt: string; velo: number | null; call: string; count: string; x: string | null }
export type GameAb = { ab: number; inning: number | null; opp: string; result: string; exit: number | null; la: number | null; xwoba: number | null; pitches: GamePitch[] }
export async function getGame(role: Role, id: number, gamePk: number): Promise<GameAb[] | null> {
  const log = await getStoredPitches(role, id)
  const ps = log?.pitches.filter(p => p.g === gamePk && p.ab != null) ?? []
  if (!log || !ps.length) return null
  const m = new Map<number, P[]>()
  for (const p of ps) { const a = m.get(p.ab!); if (a) a.push(p); else m.set(p.ab!, [p]) }
  return [...m].sort((a, b) => a[0] - b[0]).map(([ab, xs]) => {
    xs.sort((a, b) => (a.pn ?? 0) - (b.pn ?? 0))
    const last = xs[xs.length - 1]
    return {
      ab, inning: last.inning, opp: last.opp != null ? log.names[last.opp] ?? `#${last.opp}` : '', result: last.ev ?? 'incomplete',
      exit: last.exit, la: last.la, xwoba: last.den === 1 ? last.xwoba ?? last.woba : null,
      pitches: xs.map(p => ({ pt: p.pt, velo: p.velo, call: p.desc, count: `${p.balls ?? '-'}-${p.strikes ?? '-'}`, x: p.zone })),
    }
  })
}
