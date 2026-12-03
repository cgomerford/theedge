import { labPath } from '@/lib/player-slug'
import { NextResponse } from 'next/server'
import { getCurrentSubscriber } from '@/lib/auth'
import { getPlayerFollows } from '@/lib/follows'
import { findTeamBySlug } from '@/lib/teams'
import { headshotCutoutUrl } from '@/lib/mlb-assets'
import { log } from '@/lib/log'

// Private: the homepage "Your labs" row. Turns what the signed-in person follows into lab links: each followed player opens in
// the lab that fits him (pitchers: Pitching Lab, hitters: Batting Lab, two-way players: both), and the first followed club opens
// in the Rotation Lab. Loaded by a client island so the homepage HTML stays cacheable for everyone.
// Position codes come from the live MLB people response: '1' = pitcher, 'Y' = two-way player, anything else = hitter.
// Signed out -> 401 { signedIn: false }. Reads only; writes nothing.

export const dynamic = 'force-dynamic'
const NO_STORE = { 'Cache-Control': 'private, no-store' }

type LabLink = { label: string; href: string }
type Card = { name: string; img: string; links: LabLink[] }

async function positionCodes(ids: number[]): Promise<Map<number, string>> {
  const out = new Map<number, string>()
  if (ids.length === 0) return out
  try {
    const res = await fetch(`https://statsapi.mlb.com/api/v1/people?personIds=${ids.join(',')}`, { next: { revalidate: 86400 } })
    if (!res.ok) {
      log.error('api/me/labs', 'positionCodes MLB status', res.status)
      return out
    }
    const json = (await res.json()) as { people?: { id: number; primaryPosition?: { code?: string } }[] }
    for (const p of json.people ?? []) if (p.primaryPosition?.code) out.set(Number(p.id), p.primaryPosition.code)
  } catch (e) {
    log.error('api/me/labs', 'positionCodes failed', e instanceof Error ? e.message : e)
  }
  return out
}

export async function GET() {
  const sub = await getCurrentSubscriber()
  if (!sub) return NextResponse.json({ signedIn: false }, { status: 401, headers: NO_STORE })

  const players = (await getPlayerFollows(sub.id)).slice(0, 4)
  const codes = await positionCodes(players.map(p => p.player_id))

  // A player whose position we could not read is left out rather than guessed at (empty state over fabricated data).
  const cards: Card[] = []
  for (const p of players) {
    const code = codes.get(p.player_id)
    if (!code) continue
    const pitching: LabLink = { label: 'Pitching Lab', href: labPath('pitching', p.player_id, p.player_name) }
    const batting: LabLink = { label: 'Batting Lab', href: labPath('batting', p.player_id, p.player_name) }
    cards.push({ name: p.player_name, img: headshotCutoutUrl(p.player_id, 160), links: code === 'Y' ? [pitching, batting] : code === '1' ? [pitching] : [batting] })
  }

  const team = sub.teams.map(findTeamBySlug).find((t): t is NonNullable<typeof t> => !!t) ?? null
  return NextResponse.json(
    {
      signedIn: true,
      cards,
      team: team ? { short: team.short, href: `/mlb/lab/rotation?team=${team.abbrev}` } : null,
    },
    { headers: NO_STORE },
  )
}
