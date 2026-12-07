// Data for /mlb/scores: one day's games with full linescores (innings, R/H/E, live bases/outs/count),
// decisions, probable pitchers, and links, plus the "next game" chip.
// Source: MLB Stats API schedule (team + linescore + decisions + probablePitcher hydrated), cached 60 seconds.
import { mlb } from '@/lib/mlb-cockpit.server-fetch-allowed'
import { slugifyGame, type MLBGame } from '@/lib/mlb'
import { MLB_TEAMS } from '@/lib/teams'

type RawPerson = { id?: number; fullName?: string }
type RawInning = { num?: number; away?: { runs?: number }; home?: { runs?: number } }
type RawLinescore = {
  currentInning?: number
  currentInningOrdinal?: string
  inningState?: string
  isTopInning?: boolean
  balls?: number
  strikes?: number
  outs?: number
  innings?: RawInning[]
  teams?: {
    away?: { runs?: number; hits?: number; errors?: number }
    home?: { runs?: number; hits?: number; errors?: number }
  }
  offense?: { first?: RawPerson; second?: RawPerson; third?: RawPerson; batter?: RawPerson }
  defense?: { pitcher?: RawPerson }
}
type RawSide = {
  team: { id: number; name: string; abbreviation?: string }
  score?: number
  leagueRecord?: { wins?: number; losses?: number }
  probablePitcher?: RawPerson
}
type Raw = MLBGame & {
  gameType?: string
  seriesDescription?: string
  seriesGameNumber?: number
  ifNecessary?: string
  venue?: { name?: string }
  status: { abstractGameState: string; detailedState: string }
  teams: { away: RawSide; home: RawSide }
  linescore?: RawLinescore
  decisions?: { winner?: RawPerson; loser?: RawPerson; save?: RawPerson }
}
type Sched = { dates?: { date: string; games: Raw[] }[] }

const HYDRATE = 'team,linescore,decisions,probablePitcher'
const ROUND: Record<string, string> = {
  'World Series': 'WS',
  'League Championship Series': 'LCS',
  'Division Series': 'DS',
  'Wild Card Series': 'WC',
}

export type ScoreTeamSide = {
  id: number
  abbr: string
  slug: string | null
  name: string
  league: 'AL' | 'NL' | null
  record: string | null
  score: number | null
  hits: number | null
  errors: number | null
  probable: { id: number; name: string } | null
}

export type ScoreLiveState = {
  inning: number
  isTop: boolean
  ordinal: string
  outs: number
  balls: number
  strikes: number
  onFirst: boolean
  onSecond: boolean
  onThird: boolean
  batter: { id: number; name: string } | null
  pitcher: { id: number; name: string } | null
  lastPitchNote?: string | null
}

export type ScoreRow = {
  gamePk: number
  slug: string
  label: string | null
  status: string
  final: boolean
  live: boolean
  startUtc: string
  venue: string | null
  away: ScoreTeamSide
  home: ScoreTeamSide
  innings: { num: number; away: number | null; home: number | null }[]
  liveState: ScoreLiveState | null
  decisions: string | null
  highlightNote?: string | null
}

export const iso = (d: Date) => d.toISOString().slice(0, 10)
export const shiftDay = (d: string, by: number) => {
  const x = new Date(`${d}T12:00:00Z`)
  x.setUTCDate(x.getUTCDate() + by)
  return iso(x)
}
export const todayET = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' })
const last = (n?: string) => (n ? n.trim().split(/\s+/).slice(-1)[0] : '')

function mapSide(side: RawSide, ls?: { runs?: number; hits?: number; errors?: number }): ScoreTeamSide {
  const meta = MLB_TEAMS.find(t => t.id === side.team.id)
  const w = side.leagueRecord?.wins
  const l = side.leagueRecord?.losses
  return {
    id: side.team.id,
    abbr: side.team.abbreviation ?? meta?.abbrev ?? '',
    slug: meta?.slug ?? null,
    name: side.team.name,
    league: meta?.league ?? null,
    record: typeof w === 'number' && typeof l === 'number' ? `${w}-${l}` : null,
    score: side.score ?? ls?.runs ?? null,
    hits: ls?.hits ?? null,
    errors: ls?.errors ?? null,
    probable:
      side.probablePitcher?.id && side.probablePitcher?.fullName
        ? { id: side.probablePitcher.id, name: side.probablePitcher.fullName }
        : null,
  }
}

function toRow(g: Raw): ScoreRow {
  const abs = g.status.abstractGameState
  const final = abs === 'Final'
  const live = abs === 'Live'
  const series =
    g.seriesDescription && g.seriesDescription !== 'Regular Season'
      ? (ROUND[g.seriesDescription] ?? g.seriesDescription)
      : null
  const d = g.decisions
  const ls = g.linescore
  const innings = (ls?.innings ?? []).map((inn, idx) => ({
    num: inn.num ?? idx + 1,
    away: typeof inn.away?.runs === 'number' ? inn.away.runs : null,
    home: typeof inn.home?.runs === 'number' ? inn.home.runs : null,
  }))

  const liveState: ScoreLiveState | null = live
    ? {
        inning: ls?.currentInning ?? 1,
        isTop: ls?.isTopInning ?? true,
        ordinal: ls?.currentInningOrdinal ?? '1st',
        outs: ls?.outs ?? 0,
        balls: ls?.balls ?? 0,
        strikes: ls?.strikes ?? 0,
        onFirst: Boolean(ls?.offense?.first?.id),
        onSecond: Boolean(ls?.offense?.second?.id),
        onThird: Boolean(ls?.offense?.third?.id),
        batter:
          ls?.offense?.batter?.id && ls?.offense?.batter?.fullName
            ? { id: ls.offense.batter.id, name: ls.offense.batter.fullName }
            : null,
        pitcher:
          ls?.defense?.pitcher?.id && ls?.defense?.pitcher?.fullName
            ? { id: ls.defense.pitcher.id, name: ls.defense.pitcher.fullName }
            : null,
      }
    : null

  const extra = final && ls?.currentInning && ls.currentInning > 9 ? `/${ls.currentInning}` : ''
  const status = final
    ? g.status.detailedState === 'Final'
      ? `Final${extra}`
      : g.status.detailedState
    : live
      ? [ls?.inningState, ls?.currentInningOrdinal].filter(Boolean).join(' ') || 'Live'
      : /postponed|cancelled|suspended/i.test(g.status.detailedState)
        ? g.status.detailedState
        : ''

  return {
    gamePk: g.gamePk,
    slug: slugifyGame(g),
    final,
    live,
    startUtc: g.gameDate,
    venue: g.venue?.name ?? null,
    label: series && g.seriesGameNumber ? `${series} G${g.seriesGameNumber}${g.ifNecessary === 'Y' ? '*' : ''}` : null,
    status,
    away: mapSide(g.teams.away, ls?.teams?.away),
    home: mapSide(g.teams.home, ls?.teams?.home),
    innings,
    liveState,
    decisions:
      final && d
        ? [
            d.winner?.fullName && `W: ${last(d.winner.fullName)}`,
            d.loser?.fullName && `L: ${last(d.loser.fullName)}`,
            d.save?.fullName && `SV: ${last(d.save.fullName)}`,
          ]
            .filter(Boolean)
            .join(' · ')
        : null,
  }
}

export async function getGamesOn(date: string): Promise<ScoreRow[]> {
  const r = await mlb<Sched>(`/schedule?sportId=1&date=${date}&hydrate=${HYDRATE}`, 60)
  const games = r?.dates?.[0]?.games ?? []
  const order = (g: ScoreRow) => (g.live ? 0 : g.final ? 2 : 1)
  return games.map(toRow).sort((a, b) => order(a) - order(b) || a.startUtc.localeCompare(b.startUtc))
}

/** The most recent day before `date` (within 60 days) that had games. */
export async function lastDayWithGames(date: string): Promise<string | null> {
  const r = await mlb<Sched>(`/schedule?sportId=1&startDate=${shiftDay(date, -60)}&endDate=${shiftDay(date, -1)}`, 600)
  const days = (r?.dates ?? []).filter(d => d.games.length > 0).map(d => d.date).sort()
  return days.length ? days[days.length - 1] : null
}

/** The next scheduled game after `date` within 21 days, for the "Next:" chip. */
export async function nextGameAfter(date: string): Promise<{ date: string; label: string | null; matchup: string } | null> {
  const r = await mlb<Sched>(`/schedule?sportId=1&startDate=${date}&endDate=${shiftDay(date, 21)}&hydrate=team`, 600)
  for (const d of r?.dates ?? []) {
    if (d.date <= date) continue
    const g = d.games.find(x => x.status.abstractGameState !== 'Final')
    if (g) {
      const row = toRow(g)
      return { date: d.date, label: row.label, matchup: `${row.away.abbr} at ${row.home.abbr}` }
    }
  }
  return null
}

// ─── Scores strip (the horizontal row of day labels and small score cards above the list) ───

export type StripGame = {
  gamePk: number
  status: string
  live: boolean
  final: boolean
  away: { id: number; abbr: string; score: number | null }
  home: { id: number; abbr: string; score: number | null }
  series: string | null
}
export type StripDay = { date: string; games: StripGame[] }
type StripRaw = Raw & {
  seriesStatus?: { result?: string; abbreviation?: string; gameNumber?: number }
  gameType?: string
}

export async function getStrip(date: string, span = 6): Promise<StripDay[]> {
  const r = await mlb<{ dates?: { date: string; games: StripRaw[] }[] }>(
    `/schedule?sportId=1&gameType=R,F,D,L,W&startDate=${shiftDay(date, -span)}&endDate=${shiftDay(date, span)}&hydrate=seriesStatus,linescore`,
    120,
  )
  const abbr = (t: { id: number; abbreviation?: string }) =>
    t.abbreviation ?? MLB_TEAMS.find(x => x.id === t.id)?.abbrev ?? ''
  return (r?.dates ?? [])
    .filter(d => d.games.length > 0)
    .map(d => ({
      date: d.date,
      games: d.games.map((g): StripGame => {
        const abs = g.status.abstractGameState
        const final = abs === 'Final'
        const live = abs === 'Live'
        const extra = final && g.linescore?.currentInning && g.linescore.currentInning > 9 ? `/${g.linescore.currentInning}` : ''
        const status = final
          ? g.status.detailedState === 'Final'
            ? `FINAL${extra}`
            : g.status.detailedState.toUpperCase()
          : live
            ? [g.linescore?.inningState, g.linescore?.currentInningOrdinal].filter(Boolean).join(' ').toUpperCase() || 'LIVE'
            : /postponed|cancelle|suspended/i.test(g.status.detailedState)
              ? g.status.detailedState.toUpperCase()
              : new Date(g.gameDate).toLocaleTimeString('en-US', {
                  hour: 'numeric',
                  minute: '2-digit',
                  timeZone: 'America/New_York',
                }).toUpperCase() + ' ET'
        const ss = g.seriesStatus
        const series = ss?.result
          ? g.gameType !== 'R' && ss.abbreviation && ss.gameNumber
            ? `${ss.abbreviation} G${ss.gameNumber} | ${ss.result}`
            : ss.result
          : null
        return {
          gamePk: g.gamePk,
          status,
          live,
          final,
          series,
          away: { id: g.teams.away.team.id, abbr: abbr(g.teams.away.team), score: g.teams.away.score ?? null },
          home: { id: g.teams.home.team.id, abbr: abbr(g.teams.home.team), score: g.teams.home.score ?? null },
        }
      }),
    }))
}
