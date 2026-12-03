// Ten random players for the Pitching Lab and Batting Lab homes ("to explore"), so a lab home is never just the last game's players in the offseason.
// Pitchers: pitchers in stuff_lab_pitcher_grades with at least MIN_PITCHES pitches in the latest season (real samples, starters and regular relievers).
// Hitters: the MLB stats endpoint's qualified hitters for that season (stats=season&group=hitting&playerPool=Qualified, checked against the live response:
// player, team id, plateAppearances, ops), through the sanctioned mlb() wrapper (cached an hour, null on failure).
// Every card therefore opens a lab with data behind it. The draw is random per render; each lab home is cached for 30 minutes, so the ten change about
// every half hour. A pitcher's club comes from one MLB people lookup (cached a day); one that can't be read is shown without a club, never with a guess.
// Read-only. Returns [] on failure with a prefixed log line (no made-up players).
import { createAdminClient } from '@/lib/supabase'
import { mlb } from '@/lib/mlb-cockpit.server-fetch-allowed'
import { MLB_TEAMS } from '@/lib/teams'
import { log } from '@/lib/log'

const MIN_PITCHES = 1000
export type PickedPlayer = { id: number; name: string; team: string | null; detail: string }

/** The latest season with games: before March it is last year's. */
export const latestSeason = (now = new Date()) => now.getFullYear() - (now.getMonth() < 2 ? 1 : 0)
const abbrOf = (teamId?: number) => MLB_TEAMS.find(t => t.id === teamId)?.abbrev ?? null

/** Fisher-Yates, then the first `count`. */
function draw<T>(pool: T[], count: number): T[] {
  const a = [...pool]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a.slice(0, count)
}

export async function getRandomPitchers(count = 10): Promise<PickedPlayer[]> {
  const { data, error } = await createAdminClient()
    .from('stuff_lab_pitcher_grades')
    .select('pitcher_id, player_name, pitches')
    .eq('season', latestSeason())
    .gte('pitches', MIN_PITCHES)
    .order('pitcher_id')
    .range(0, 999)
  if (error) {
    log.error('getRandomPitchers', 'Supabase error', error.message)
    return []
  }
  const pool = ((data ?? []) as { pitcher_id: number | string; player_name: string | null; pitches: number | string }[])
    .filter(r => r.player_name)
    .map(r => ({ id: Number(r.pitcher_id), name: String(r.player_name), pitches: Number(r.pitches) }))
  const picked = draw(pool, count)
  const teams = new Map<number, string>()
  const res = await mlb<{ people?: { id: number; currentTeam?: { id?: number } }[] }>(`/people?personIds=${picked.map(p => p.id).join(',')}&hydrate=currentTeam`, 86400)
  for (const p of res?.people ?? []) {
    const abbr = abbrOf(p.currentTeam?.id)
    if (abbr) teams.set(Number(p.id), abbr)
  }
  return picked.map(p => ({ id: p.id, name: p.name, team: teams.get(p.id) ?? null, detail: `${p.pitches.toLocaleString('en-US')} pitches` }))
}

export async function getRandomHitters(count = 10): Promise<PickedPlayer[]> {
  const res = await mlb<{ stats?: { splits?: { player: { id: number; fullName: string }; team?: { id?: number }; stat: { plateAppearances?: number | string; ops?: string } }[] }[] }>(
    `/stats?stats=season&group=hitting&season=${latestSeason()}&playerPool=Qualified&sortStat=plateAppearances&order=desc&limit=200&gameType=R`, 3600)
  const pool = (res?.stats?.[0]?.splits ?? []).filter(s => s.player?.id && s.player.fullName)
  if (pool.length === 0) {
    log.error('getRandomHitters', 'no qualified hitters returned')
    return []
  }
  return draw(pool, count).map(s => ({
    id: Number(s.player.id), name: s.player.fullName, team: abbrOf(s.team?.id),
    detail: `${Number(s.stat.plateAppearances ?? 0).toLocaleString('en-US')} PA${s.stat.ops ? ` · ${s.stat.ops} OPS` : ''}`,
  }))
}
