// src/lib/follows/me-data.ts
//
// What /me shows for each followed player and team, from the MLB Stats API (free, no auth), read on the server per request. Nothing is stored and nothing is invented:
//   Player   his team, the line from his last game, "what changed" (the last 30 days against the season, with the plate appearances or batters faced behind each), and his team's next game
//   Team     its record, its last result and its next game
// A window with fewer than MIN_SAMPLE.whatChangedPA plate appearances (hitters) or whatChangedBF batters faced (pitchers) is reported as a small sample, never as a rate.
// Every function returns null / [] on failure and logs with its name.

import { throttledMlbFetch } from '@/lib/mlb-fetch-limiter'
import { withStaleWhileRevalidate } from '@/lib/savant-cache'
import { MIN_SAMPLE } from '@/lib/min-sample'
import { slugifyGame } from '@/lib/mlb'
import { parseInningsPitched, scoreHitting, scorePitching, singlesFromHits } from '@/lib/fantasy-scoring'
import type { MLBGame } from '@/lib/mlb'
import { MLB_TEAMS, type Team } from '@/lib/teams'
import { log } from '@/lib/log'

const MLB = 'https://statsapi.mlb.com/api/v1'
const iso = (d: Date) => d.toISOString().slice(0, 10)
const shift = (days: number) => new Date(Date.now() + days * 86400000)

async function get<T>(path: string, name: string): Promise<T | null> {
  try {
    const res = await throttledMlbFetch(`${MLB}${path}`, { next: { revalidate: 300 }, signal: AbortSignal.timeout(3500) })
    if (!res.ok) { log.error(`${name}`, `MLB API HTTP`, [res.status, path].join(' ')); return null }
    return (await res.json()) as T
  } catch (err) {
    log.error(`${name}`, `failed`, err instanceof Error ? err.message : err)
    return null
  }
}

// ─── Games around today, per team (shared by the team rows and the players' next game) ───

export type GameRef = { slug: string; date: string; label: string; final: boolean; result: string | null }
type SchedGame = MLBGame & { status?: { abstractGameState?: string } }

const ME_TTL_SEC = 15 * 60
const ME_STALE_SEC = 24 * 60 * 60

async function gamesAround(teamId: number): Promise<GameRef[]> {
  const key = `me:games-around:${iso(new Date())}:${teamId}`
  return withStaleWhileRevalidate(key, ME_TTL_SEC, ME_STALE_SEC, async () => {
    const j = await get<{ dates?: { games?: SchedGame[] }[] }>(`/schedule?sportId=1&teamId=${teamId}&startDate=${iso(shift(-14))}&endDate=${iso(shift(21))}&gameType=R,F,D,L,W`, 'gamesAround')
    const out: GameRef[] = []
    for (const g of (j?.dates ?? []).flatMap(d => d.games ?? [])) {
      const home = g.teams.home.team.id === teamId, me = home ? g.teams.home : g.teams.away, opp = home ? g.teams.away : g.teams.home
      const oppAbbr = MLB_TEAMS.find(t => t.id === opp.team.id)?.abbrev ?? opp.team.abbreviation ?? opp.team.name
      const date = g.officialDate ?? g.gameDate.split('T')[0]
      const final = g.status?.abstractGameState === 'Final'
      const ms = (me as { score?: number }).score, os = (opp as { score?: number }).score
      out.push({ slug: slugifyGame(g), date, label: `${home ? 'vs' : 'at'} ${oppAbbr}`, final, result: final && ms != null && os != null ? `${ms > os ? 'W' : 'L'} ${ms}–${os} ${home ? 'vs' : 'at'} ${oppAbbr}` : null })
    }
    return out.sort((a, b) => a.date.localeCompare(b.date))
  })
}
const nextOf = (g: GameRef[]) => g.find(x => !x.final) ?? null

// The offseason has no games in the 14 days either side of today, so a club's last game would be missing. This reads the club's whole season so far (cached in memory + Cloud SQL)
// and is only asked when the 14-day window holds no finished game.
async function seasonGames(teamId: number, year: number): Promise<GameRef[]> {
  const key = `me:season-games:${year}:${teamId}`
  return withStaleWhileRevalidate(key, 60 * 60, ME_STALE_SEC, async () => {
    const j = await get<{ dates?: { games?: SchedGame[] }[] }>(`/schedule?sportId=1&teamId=${teamId}&startDate=${year}-02-15&endDate=${iso(new Date())}&gameType=R,F,D,L,W`, 'seasonGames')
    const out: GameRef[] = []
    for (const g of (j?.dates ?? []).flatMap(d => d.games ?? [])) {
      if (g.status?.abstractGameState !== 'Final') continue
      const home = g.teams.home.team.id === teamId, me = home ? g.teams.home : g.teams.away, opp = home ? g.teams.away : g.teams.home
      const oppAbbr = MLB_TEAMS.find(t => t.id === opp.team.id)?.abbrev ?? opp.team.abbreviation ?? opp.team.name
      const ms = (me as { score?: number }).score, os = (opp as { score?: number }).score
      out.push({ slug: slugifyGame(g), date: g.officialDate ?? g.gameDate.split('T')[0], label: `${home ? 'vs' : 'at'} ${oppAbbr}`, final: true, result: ms != null && os != null ? `${ms > os ? 'W' : 'L'} ${ms}–${os} ${home ? 'vs' : 'at'} ${oppAbbr}` : null })
    }
    return out.sort((a, b) => a.date.localeCompare(b.date))
  })
}
const lastOf = (g: GameRef[]) => [...g].reverse().find(x => x.final) ?? null

// ─── Teams ───────────────────────────────────────────────────────────────

export type FollowedTeam = { slug: string; name: string; abbrev: string; id: number; record: string | null; last: GameRef | null; next: GameRef | null }

export async function getFollowedTeams(slugs: string[]): Promise<FollowedTeam[]> {
  const teams = slugs.map(s => MLB_TEAMS.find(t => t.slug === s)).filter((t): t is Team => !!t)
  if (teams.length === 0) return []
  const season = new Date().getFullYear()
  const recEntries = await withStaleWhileRevalidate<[number, string][]>(
    `me:standings:${season}`,
    ME_TTL_SEC,
    ME_STALE_SEC,
    async () => {
      const st = await get<{ records?: { teamRecords?: { team: { id: number }; wins: number; losses: number }[] }[] }>(`/standings?leagueId=103,104&season=${season}`, 'getFollowedTeams')
      const entries: [number, string][] = []
      for (const r of st?.records ?? []) for (const t of r.teamRecords ?? []) entries.push([t.team.id, `${Number(t.wins)}–${Number(t.losses)}`])
      return entries
    },
  )
  const rec = new Map<number, string>(recEntries)
  return Promise.all(teams.map(async t => {
    const g = await gamesAround(t.id)
    const last = lastOf(g) ?? (await seasonGames(t.id, season)).slice(-1)[0] ?? null
    return { slug: t.slug, name: t.name, abbrev: t.abbrev, id: t.id, record: rec.get(t.id) ?? null, last, next: nextOf(g) }
  }))
}

// ─── Players ─────────────────────────────────────────────────────────────

export type ChangeRow = { label: string; last30: string; season: string }
export type StatTile = { v: string; l: string }
export type FollowedPlayer = {
  id: number; name: string; teamId: number | null; teamAbbrev: string | null; isPitcher: boolean; pos: string | null
  level?: 'MLB' | 'AAA' | 'AA' | 'A+' | 'A'
  /** the season the tiles come from (the last season played when the new one has not started) */
  statsSeason: number
  /** eight stat tiles for the card (hitters G PA AVG OBP SLG OPS HR + one more; pitchers G IP ERA WHIP K BB K/9 + W or SV); empty when there is no season line */
  stats: StatTile[]
  /** formatted season figures, for the best-skill line */
  raw: Record<string, string>
  /** n = plate appearances (hitters) or batters faced (pitchers) over the whole season, for the percentile minimums */
  seasonN: number
  /** fantasy = ESPN-scoring points for that one game (src/lib/fantasy-scoring.ts); null when the game line is missing a field */
  lastGame: { slug: string | null; date: string; line: string; opp: string; kind: 'Postseason' | 'Regular season'; fantasy: number | null } | null
  /** n = plate appearances (hitters) or batters faced (pitchers) in the last 30 days; rows is null when n is under the minimum */
  change: { n: number; seasonN: number; need: number; unit: string; rows: ChangeRow[] | null }
  next: GameRef | null
}

type Stat = Record<string, string | number>
type StatsResp = { stats?: { splits?: { date?: string; opponent?: { name?: string; id?: number }; isHome?: boolean; stat?: Stat }[] }[] }
const rate = (v: string | number | undefined) => (v == null || v === '' ? '—' : String(v))

function gameLine(s: Stat, pitcher: boolean, opp: string): string {
  if (pitcher) return `${rate(s.inningsPitched)} IP, ${Number(s.earnedRuns ?? 0)} ER, ${Number(s.strikeOuts ?? 0)} K, ${Number(s.baseOnBalls ?? 0)} BB ${opp}`
  const bits = [Number(s.homeRuns) > 0 ? (Number(s.homeRuns) > 1 ? `${s.homeRuns} HR` : 'HR') : null, Number(s.rbi) > 0 ? `${s.rbi} RBI` : null, Number(s.stolenBases) > 0 ? `${s.stolenBases} SB` : null].filter(Boolean)
  return `${Number(s.hits ?? 0)}-for-${Number(s.atBats ?? 0)}${bits.length ? `, ${bits.join(', ')}` : ''} ${opp}`
}

/** ESPN-scoring fantasy points for one game line; null when a counting stat is missing rather than a guess. */
function fantasyOf(s: Stat, pitcher: boolean): number | null {
  const n = (k: string) => (s[k] == null || s[k] === '' ? 0 : Number(s[k]))
  if (pitcher) {
    const ip = parseInningsPitched(s.inningsPitched)
    if (!Number.isFinite(ip)) return null
    return scorePitching('ESPN', { ip, k: n('strikeOuts'), er: n('earnedRuns'), bb: n('baseOnBalls'), h: n('hits'), w: n('wins'), sv: n('saves'), hld: n('holds') }).points
  }
  if (s.atBats == null) return null
  return scoreHitting('ESPN', { singles: singlesFromHits(n('hits'), n('doubles'), n('triples'), n('homeRuns')), doubles: n('doubles'), triples: n('triples'), hr: n('homeRuns'), r: n('runs'), rbi: n('rbi'), bb: n('baseOnBalls'), k: n('strikeOuts'), sb: n('stolenBases'), hbp: n('hitByPitch'), cs: n('caughtStealing') }).points
}

const num = (v: string | number | undefined) => (v == null || v === '' ? null : Number(v))
const show = (v: string | number | undefined) => (v == null || v === '' ? 'pending' : String(v))

function tilesOf(s: Stat | null, pitcher: boolean): { stats: StatTile[]; raw: Record<string, string> } {
  if (!s) return { stats: [], raw: {} }
  if (pitcher) {
    const saves = Number(s.saves ?? 0), wins = Number(s.wins ?? 0)
    const last = saves > 0 && saves >= wins ? { v: show(s.saves), l: 'SV' } : { v: show(s.wins), l: 'W' }
    return {
      stats: [{ v: show(s.gamesPlayed), l: 'G' }, { v: show(s.inningsPitched), l: 'IP' }, { v: show(s.era), l: 'ERA' }, { v: show(s.whip), l: 'WHIP' }, { v: show(s.strikeOuts), l: 'K' }, { v: show(s.baseOnBalls), l: 'BB' }, { v: show(s.strikeoutsPer9Inn), l: 'K/9' }, last],
      raw: { k: show(s.strikeOuts), bb: show(s.baseOnBalls), era: show(s.era), ip: show(s.inningsPitched), whip: show(s.whip) },
    }
  }
  // the eighth tile is whichever of BB, SB and RBI is highest
  const cands = [{ v: num(s.baseOnBalls), l: 'BB', raw: s.baseOnBalls }, { v: num(s.stolenBases), l: 'SB', raw: s.stolenBases }, { v: num(s.rbi), l: 'RBI', raw: s.rbi }].filter(c => c.v != null)
  const top = cands.sort((a, b) => (b.v as number) - (a.v as number))[0]
  return {
    stats: [{ v: show(s.gamesPlayed), l: 'G' }, { v: show(s.plateAppearances), l: 'PA' }, { v: show(s.avg), l: 'AVG' }, { v: show(s.obp), l: 'OBP' }, { v: show(s.slg), l: 'SLG' }, { v: show(s.ops), l: 'OPS' }, { v: show(s.homeRuns), l: 'HR' }, top ? { v: show(top.raw), l: top.l } : { v: 'pending', l: 'BB' }],
    raw: { bb: show(s.baseOnBalls), hr: show(s.homeRuns), avg: show(s.avg), sb: show(s.stolenBases), ops: show(s.ops), rbi: show(s.rbi) },
  }
}

type PersonMeta = { teamId: number | null; pos: string | null }

/** Resolve currentTeam + primaryPosition for all followed players in ONE MLB Stats API call. */
async function batchPeopleMeta(ids: number[]): Promise<Map<number, PersonMeta>> {
  const out = new Map<number, PersonMeta>()
  if (ids.length === 0) return out
  const unique = Array.from(new Set(ids)).slice(0, 60)
  const key = `me:people-meta:${unique.slice().sort((a, b) => a - b).join(',')}`
  const entries = await withStaleWhileRevalidate<[number, PersonMeta][]>(
    key,
    30 * 60,
    24 * 60 * 60,
    async () => {
      const resp = await get<{ people?: { id: number; currentTeam?: { id?: number }; primaryPosition?: { abbreviation?: string } }[] }>(
        `/people?personIds=${unique.join(',')}&hydrate=currentTeam`,
        'batchPeopleMeta',
      )
      return (resp?.people ?? []).map(p => [
        p.id,
        { teamId: p.currentTeam?.id ?? null, pos: p.primaryPosition?.abbreviation ?? null },
      ])
    },
  )
  for (const [id, meta] of entries) out.set(id, meta)
  return out
}

async function onePlayer(id: number, name: string, statsSeason: number, preloaded?: PersonMeta): Promise<FollowedPlayer> {
  const now = new Date()
  const season = now.getFullYear()
  const checkPostseason = statsSeason < season || now.getUTCMonth() >= 9
  let meta = preloaded
  if (!meta) {
    const person = await get<{ people?: { currentTeam?: { id?: number }; primaryPosition?: { abbreviation?: string } }[] }>(`/people/${id}?hydrate=currentTeam`, 'getFollowedPlayers')
    const p = person?.people?.[0]
    meta = { teamId: p?.currentTeam?.id ?? null, pos: p?.primaryPosition?.abbreviation ?? null }
  }
  const pos = meta.pos
  const pitcher = pos === 'P'
  const group = pitcher ? 'pitching' : 'hitting'
  const teamId = meta.teamId

  // Fire MLB season, last-30, gameLog, optional postseason, and club schedule in ONE parallel wave
  let [seasonR, last30R, logR, postR, games] = await Promise.all([
    get<StatsResp>(`/people/${id}/stats?stats=season&group=${group}&season=${statsSeason}`, 'getFollowedPlayers'),
    get<StatsResp>(`/people/${id}/stats?stats=byDateRange&group=${group}&startDate=${iso(shift(-30))}&endDate=${iso(now)}&season=${season}`, 'getFollowedPlayers'),
    get<StatsResp>(`/people/${id}/stats?stats=gameLog&group=${group}&season=${statsSeason}&gameType=R`, 'getFollowedPlayers'),
    checkPostseason
      ? get<StatsResp>(`/people/${id}/stats?stats=gameLog&group=${group}&season=${statsSeason}&gameType=P`, 'getFollowedPlayers')
      : Promise.resolve(null),
    teamId ? gamesAround(teamId) : Promise.resolve([] as GameRef[]),
  ])

  // Minor league fallback: check AAA/AA/A+/A in parallel instead of 4 sequential round-trips
  let sid = 1
  if (!seasonR?.stats?.[0]?.splits?.[0]) {
    const milbLevels = [11, 12, 13, 14] as const
    const milbSeasons = await Promise.all(
      milbLevels.map(lv =>
        get<StatsResp>(`/people/${id}/stats?stats=season&group=${group}&season=${statsSeason}&sportId=${lv}`, 'getFollowedPlayers'),
      ),
    )
    const foundIdx = milbSeasons.findIndex(r => Boolean(r?.stats?.[0]?.splits?.[0]))
    if (foundIdx >= 0) {
      sid = milbLevels[foundIdx]
      seasonR = milbSeasons[foundIdx]
      const sp = `&sportId=${sid}`
      ;[last30R, logR] = await Promise.all([
        get<StatsResp>(`/people/${id}/stats?stats=byDateRange&group=${group}&startDate=${iso(shift(-30))}&endDate=${iso(now)}&season=${season}${sp}`, 'getFollowedPlayers'),
        get<StatsResp>(`/people/${id}/stats?stats=gameLog&group=${group}&season=${statsSeason}&gameType=R${sp}`, 'getFollowedPlayers'),
      ])
      postR = null
    }
  }
  const sStat = seasonR?.stats?.[0]?.splits?.[0]?.stat ?? null
  const lStat = last30R?.stats?.[0]?.splits?.[0]?.stat ?? null
  const unit = pitcher ? 'batters faced' : 'plate appearances'
  const need = pitcher ? MIN_SAMPLE.whatChangedBF : MIN_SAMPLE.whatChangedPA
  const n = lStat ? Number(pitcher ? lStat.battersFaced : lStat.plateAppearances) || 0 : 0
  const seasonN = sStat ? Number(pitcher ? sStat.battersFaced : sStat.plateAppearances) || 0 : 0
  const cols: [string, string][] = pitcher ? [['ERA', 'era'], ['WHIP', 'whip'], ['K/9', 'strikeoutsPer9Inn']] : [['AVG', 'avg'], ['OPS', 'ops'], ['HR', 'homeRuns']]
  // the most recent game of any type: regular season and postseason game logs, newest date last
  type Split = NonNullable<NonNullable<StatsResp['stats']>[number]['splits']>[number] & { gameType?: string }
  const all = [...(logR?.stats?.[0]?.splits ?? []), ...(postR?.stats?.[0]?.splits ?? [])].filter(x => x.date && x.stat) as Split[]
  const lastSplit = all.sort((a, b) => String(a.date).localeCompare(String(b.date))).pop()
  const oppAbbr = MLB_TEAMS.find(t => t.id === lastSplit?.opponent?.id)?.abbrev ?? lastSplit?.opponent?.name ?? ''
  // the page of that game (its post-game report): from the 14-day window, else from the club's season so far when he last played longer ago than that
  // teamId is the big-league club: a minor leaguer was not in that club's game, so no report and no next game are borrowed from it
  const lastRef = lastSplit?.date && teamId && sid === 1 ? (games.find(x => x.final && x.date === lastSplit.date) ?? (await seasonGames(teamId, statsSeason)).find(x => x.date === lastSplit.date)) : undefined
  const { stats, raw } = tilesOf(sStat, pitcher)
  const levelMap: Record<number, 'MLB' | 'AAA' | 'AA' | 'A+' | 'A'> = { 1: 'MLB', 11: 'AAA', 12: 'AA', 13: 'A+', 14: 'A' }
  const level = levelMap[sid] ?? 'MLB'
  return {
    id, name, teamId, teamAbbrev: MLB_TEAMS.find(t => t.id === teamId)?.abbrev ?? ({ 11: 'AAA', 12: 'AA', 13: 'A+', 14: 'A' } as Record<number, string>)[sid] ?? null, isPitcher: pitcher, pos, level, statsSeason, stats, raw, seasonN,
    lastGame: lastSplit?.stat && lastSplit.date ? { slug: lastRef?.slug ?? null, date: lastSplit.date, line: gameLine(lastSplit.stat, pitcher, '').trim(), opp: oppAbbr, kind: lastSplit.gameType === 'R' ? 'Regular season' : 'Postseason', fantasy: lastSplit.stat ? fantasyOf(lastSplit.stat, pitcher) : null } : null,
    change: { n, seasonN, need, unit, rows: lStat && sStat && n >= need ? cols.map(([label, k]) => ({ label, last30: rate(lStat[k]), season: rate(sStat[k]) })) : null },
    next: sid === 1 ? nextOf(games) : null,
  }
}

export async function getFollowedPlayers(follows: { player_id: number; player_name: string }[], statsSeason = new Date().getFullYear()): Promise<FollowedPlayer[]> {
  if (follows.length === 0) return []
  const metaById = await batchPeopleMeta(follows.map(f => f.player_id))
  return Promise.all(
    follows.map(f =>
      withStaleWhileRevalidate(
        // bump the version when a stored row's meaning changes (v2: `level` added; v3: minor leaguers no longer carry the big-league club's games)
        `me:player:v3:${f.player_id}:${statsSeason}`,
        ME_TTL_SEC,
        ME_STALE_SEC,
        () => onePlayer(f.player_id, f.player_name, statsSeason, metaById.get(f.player_id)),
      ),
    ),
  )
}

/** The same throttled, logged MLB Stats API read, for other follow loaders (src/lib/follows/trend-data.ts). */
export { get as mlbGet }
