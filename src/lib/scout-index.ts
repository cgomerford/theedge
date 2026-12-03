// Data for /mlb/scout-reports: every game of a season, each of which has a scout report at /mlb/[slug]/scout-report.
// Source: MLB Stats API schedule (no hydrate: team ids and names are enough, abbreviations come from MLB_TEAMS), fetched one month at a time
// so each response stays well under the Next.js 2 MB fetch-cache ceiling, cached 10 minutes. Regular season and postseason only (game types R, F, D, L, W).
// Read-only: writes nothing. Returns [] on failure (logged by mlb()), never made-up games.
import { mlb } from '@/lib/mlb-cockpit.server-fetch-allowed'
import { slugifyGame, type MLBGame } from '@/lib/mlb'
import { MLB_TEAMS } from '@/lib/teams'

type Raw = MLBGame & {
  gameType?: string
  status: { abstractGameState: string; detailedState: string }
  teams: { away: { team: { id: number; name: string }; score?: number }; home: { team: { id: number; name: string }; score?: number } }
}
type Sched = { dates?: { date: string; games: Raw[] }[] }

export type SeasonGame = {
  gamePk: number; slug: string; date: string; startUtc: string
  postseason: boolean; series: string | null
  final: boolean; status: string
  away: { id: number; abbr: string; name: string; score: number | null }
  home: { id: number; abbr: string; name: string; score: number | null }
}

const KEEP = new Set(['R', 'F', 'D', 'L', 'W'])
const ROUND: Record<string, string> = { 'World Series': 'WS', 'League Championship Series': 'LCS', 'Division Series': 'DS', 'Wild Card Series': 'WC' }
const abbrOf = (id: number) => MLB_TEAMS.find(t => t.id === id)?.abbrev ?? ''

function toGame(g: Raw): SeasonGame {
  const final = g.status.abstractGameState === 'Final'
  const post = g.gameType !== 'R'
  return {
    gamePk: g.gamePk, slug: slugifyGame(g), date: g.officialDate ?? g.gameDate.slice(0, 10), startUtc: g.gameDate,
    postseason: post, series: post && g.seriesDescription ? (ROUND[g.seriesDescription] ?? g.seriesDescription) : null,
    final, status: g.status.detailedState,
    away: { id: g.teams.away.team.id, abbr: abbrOf(g.teams.away.team.id), name: g.teams.away.team.name, score: g.teams.away.score ?? null },
    home: { id: g.teams.home.team.id, abbr: abbrOf(g.teams.home.team.id), name: g.teams.home.team.name, score: g.teams.home.score ?? null },
  }
}

/** Every regular-season and postseason game of `year`, oldest first. March to November, one request per month, three at a time. */
export async function getSeasonGames(year: number): Promise<SeasonGame[]> {
  const months = [3, 4, 5, 6, 7, 8, 9, 10, 11]
  const pad = (n: number) => String(n).padStart(2, '0')
  const out: SeasonGame[] = []
  for (let i = 0; i < months.length; i += 3) {
    const batch = await Promise.all(months.slice(i, i + 3).map(m => {
      const last = new Date(Date.UTC(year, m, 0)).getUTCDate()
      return mlb<Sched>(`/schedule?sportId=1&startDate=${year}-${pad(m)}-01&endDate=${year}-${pad(m)}-${last}`, 600)
    }))
    for (const r of batch) for (const d of r?.dates ?? []) for (const g of d.games) if (KEEP.has(g.gameType ?? '')) out.push(toGame(g))
  }
  return out.sort((a, b) => a.startUtc.localeCompare(b.startUtc))
}

export type TeamRecord = { w: number; l: number }
/** Regular-season record per team id from final games. A team with no final games has no entry (shown as empty, not 0-0). */
export function recordsOf(games: SeasonGame[]): Map<number, TeamRecord> {
  const m = new Map<number, TeamRecord>()
  for (const g of games) {
    if (g.postseason || !g.final || g.away.score == null || g.home.score == null || g.away.score === g.home.score) continue
    const [win, lose] = g.away.score > g.home.score ? [g.away.id, g.home.id] : [g.home.id, g.away.id]
    const w = m.get(win) ?? { w: 0, l: 0 }, l = m.get(lose) ?? { w: 0, l: 0 }
    w.w += 1; l.l += 1
    m.set(win, w); m.set(lose, l)
  }
  return m
}
