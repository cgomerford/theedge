import { playerPath } from '@/lib/player-slug'
import { NextResponse } from 'next/server'
import { getCurrentSubscriber } from '@/lib/auth'
import { getPlayerFollows } from '@/lib/follows'
import { findTeamBySlug } from '@/lib/teams'
import { getMLBTeamNextGame } from '@/lib/mlb-homepage'
import { initialsOf } from '@/components/ui/InitialsChip'
import { headshotCutoutUrl } from '@/lib/mlb-assets'
import { teamLogoUrl } from '@/lib/mlb'
import { log } from '@/lib/log'

// Private: who the signed-in person follows, every player (players first) then every team, with `followsTotal`. The "Your follows" island shows the first six and links to /me for the rest.
// Next game is looked up only for the first six shown, one MLB schedule read per distinct team. Players' teams come from ONE batched MLB people call (the same currentTeam /me reads), not one call per player.
// Loaded by the homepage's "Your follows" island so the homepage HTML itself stays cacheable for everyone.
// Signed out -> 401 { signedIn: false }.

export const dynamic = 'force-dynamic'
const NO_STORE = { 'Cache-Control': 'private, no-store' }

type Item = { kind: 'team' | 'player'; name: string; chip: string; img: string; href: string; next: string | null }

// One request for all followed players: { playerId -> current team id }. Cached a day by Next's fetch cache. A failure returns an empty map (no next-game line), never a guess.
async function playerTeamIds(ids: number[]): Promise<Map<number, number>> {
  const out = new Map<number, number>()
  if (ids.length === 0) return out
  try {
    for (let i = 0; i < ids.length; i += 100) {
      const res = await fetch(`https://statsapi.mlb.com/api/v1/people?personIds=${ids.slice(i, i + 100).join(',')}&hydrate=currentTeam`, { next: { revalidate: 86400 }, signal: AbortSignal.timeout(8000) })
      if (!res.ok) { log.error('api/me/follows', 'playerTeamIds HTTP', String(res.status)); continue }
      const json = await res.json() as { people?: { id: number; currentTeam?: { id?: number } }[] }
      for (const p of json.people ?? []) { const t = Number(p.currentTeam?.id); if (Number.isFinite(t) && t > 0) out.set(p.id, t) }
    }
  } catch (e) {
    log.error('api/me/follows', 'playerTeamIds failed', e instanceof Error ? e.message : e)
  }
  return out
}

async function nextText(teamId: number | null): Promise<string | null> {
  if (!teamId) return null
  const g = await getMLBTeamNextGame(teamId)
  if (!g) return null
  const d = new Date(`${g.gameDate}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
  return `next: ${g.isHome ? 'vs' : 'at'} ${g.opponent}, ${d}`
}

export async function GET() {
  const sub = await getCurrentSubscriber()
  if (!sub) return NextResponse.json({ signedIn: false }, { status: 401, headers: NO_STORE })

  const players = await getPlayerFollows(sub.id)
  const teams = sub.teams.map(findTeamBySlug).filter((t): t is NonNullable<typeof t> => !!t)

  const SHOWN = 6
  const teamOf = await playerTeamIds(players.slice(0, SHOWN).map(p => p.player_id))
  const nextByTeam = new Map<number, Promise<string | null>>()   // one schedule read per distinct team, even when several followed players share it
  const next = (teamId: number | null | undefined) => {
    if (!teamId) return Promise.resolve(null)
    if (!nextByTeam.has(teamId)) nextByTeam.set(teamId, nextText(teamId))
    return nextByTeam.get(teamId)!
  }
  const playerItems: Promise<Item>[] = players.map(async (p, i) => ({
    kind: 'player' as const, name: p.player_name, chip: initialsOf(p.player_name), img: headshotCutoutUrl(p.player_id, 160), href: playerPath(p.player_id, p.player_name), next: i < SHOWN ? await next(teamOf.get(p.player_id)) : null,
  }))
  const teamItems: Promise<Item>[] = teams.map(async (t, i) => ({
    kind: 'team' as const, name: t.short, chip: t.abbrev, img: teamLogoUrl(t.id), href: `/mlb/teams/${t.slug}`, next: players.length + i < SHOWN ? await next(t.id) : null,
  }))
  const items = await Promise.all([...playerItems, ...teamItems])
  return NextResponse.json({ signedIn: true, items, followsTotal: items.length }, { headers: NO_STORE })
}
