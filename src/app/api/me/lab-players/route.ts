import { NextRequest, NextResponse } from 'next/server'
import { getCurrentSubscriber } from '@/lib/auth'
import { getPlayerFollows } from '@/lib/follows'
import { findTeamBySlug, MLB_TEAMS } from '@/lib/teams'
import { latestSeason } from '@/lib/labs/player-picks'
import { log } from '@/lib/log'

// Private: the "Your pitchers" / "Your hitters" section at the top of the Pitching Lab and Batting Lab homes (?kind=pitching | batting, default pitching).
// First the players the signed-in person follows who fit the lab, then the top five of each club they follow (pitchers by innings, hitters by plate
// appearances). Loaded by a client island so the lab home HTML stays cacheable for everyone.
// Position codes come from the live MLB people response: '1' = pitcher, 'Y' = two-way player (in both labs), anything else = hitter. A followed player whose
// position can't be read is left out. Club lists come from the MLB stats endpoint (stats=season&group=pitching|hitting&teamId=...&sortStat=..., verified against the
// live response) for the latest season with games, so they still work in the offseason. Reads only; signed out -> 401 { signedIn: false }.

export const dynamic = 'force-dynamic'
const NO_STORE = { 'Cache-Control': 'private, no-store' }
const MLB = 'https://statsapi.mlb.com/api/v1'

type Kind = 'pitching' | 'batting'
type Player = { id: number; name: string; team: string | null; detail: string | null }
type Split = { player: { id: number; fullName: string }; stat: { inningsPitched?: string; gamesStarted?: number; gamesPlayed?: number; plateAppearances?: number | string; ops?: string } }

async function positions(ids: number[]): Promise<Map<number, { team: string | null; code: string }>> {
  const out = new Map<number, { team: string | null; code: string }>()
  if (ids.length === 0) return out
  try {
    const res = await fetch(`${MLB}/people?personIds=${ids.join(',')}&hydrate=currentTeam`, { next: { revalidate: 86400 } })
    if (!res.ok) { log.error('api/me/lab-players', 'people MLB status', res.status); return out }
    const json = (await res.json()) as { people?: { id: number; primaryPosition?: { code?: string }; currentTeam?: { id?: number } }[] }
    for (const p of json.people ?? []) {
      const code = p.primaryPosition?.code
      if (code) out.set(Number(p.id), { code, team: MLB_TEAMS.find(t => t.id === p.currentTeam?.id)?.abbrev ?? null })
    }
  } catch (e) {
    log.error('api/me/lab-players', 'positions failed', e instanceof Error ? e.message : e)
  }
  return out
}

async function clubTop(kind: Kind, teamId: number, season: number): Promise<Player[]> {
  const group = kind === 'pitching' ? 'pitching' : 'hitting'
  const sort = kind === 'pitching' ? 'inningsPitched' : 'plateAppearances'
  try {
    const res = await fetch(`${MLB}/stats?stats=season&group=${group}&season=${season}&teamId=${teamId}&playerPool=ALL&sortStat=${sort}&order=desc&limit=5&gameType=R`, { next: { revalidate: 3600 } })
    if (!res.ok) { log.error('api/me/lab-players', 'club stats MLB status', res.status); return [] }
    const json = (await res.json()) as { stats?: { splits?: Split[] }[] }
    return (json.stats?.[0]?.splits ?? []).map(s => ({
      id: Number(s.player.id), name: s.player.fullName, team: null,
      detail: kind === 'pitching'
        ? (s.stat.inningsPitched ? `${s.stat.inningsPitched} IP${s.stat.gamesStarted != null && s.stat.gamesPlayed ? ` · ${s.stat.gamesStarted} of ${s.stat.gamesPlayed} games started` : ''}` : null)
        : (s.stat.plateAppearances != null ? `${s.stat.plateAppearances} PA${s.stat.ops ? ` · ${s.stat.ops} OPS` : ''}` : null),
    }))
  } catch (e) {
    log.error('api/me/lab-players', 'clubTop failed', e instanceof Error ? e.message : e)
    return []
  }
}

export async function GET(req: NextRequest) {
  const kind: Kind = req.nextUrl.searchParams.get('kind') === 'batting' ? 'batting' : 'pitching'
  const sub = await getCurrentSubscriber()
  if (!sub) return NextResponse.json({ signedIn: false }, { status: 401, headers: NO_STORE })

  const follows = (await getPlayerFollows(sub.id)).slice(0, 10)
  const info = await positions(follows.map(p => p.player_id))
  const fits = (code: string | undefined) => (kind === 'pitching' ? code === '1' || code === 'Y' : !!code && code !== '1')
  const followed: Player[] = follows
    .filter(p => fits(info.get(p.player_id)?.code))
    .map(p => ({ id: p.player_id, name: p.player_name, team: info.get(p.player_id)?.team ?? null, detail: null }))

  const followedIds = new Set(followed.map(p => p.id))
  const season = latestSeason()
  const teams = sub.teams.map(findTeamBySlug).filter((t): t is NonNullable<typeof t> => !!t).slice(0, 3)
  const clubs = await Promise.all(teams.map(async t => ({
    team: t.short, abbr: t.abbrev, id: t.id,
    players: (await clubTop(kind, t.id, season)).filter(p => !followedIds.has(p.id)),   // a followed player is already listed first
  })))
  return NextResponse.json({ signedIn: true, kind, followed, clubs, season }, { headers: NO_STORE })
}
