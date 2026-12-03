// src/app/api/me/player-zones/route.ts: the Pro "Zones" (Statcast trends) module on /mlb/players/[id], loaded by ZonesGateIsland so the player page itself stays cacheable.
// GET ?playerId=&subject=batter|pitcher&teamId=&season=  ->  { state, data? }
//   state is the deep-look state for this viewer and this player (pro | this_look | look_left | used | signed_out | unavailable), worked out here from the session, never from the page.
//   data is sent ONLY when state is pro or this_look: for everyone else the trends queries never run and no numbers leave the server (the gate stays server-side).
// Visiting never spends a look (that is POST /api/me/deep-look, from the Open button). Private, never cached.
import { NextResponse } from 'next/server'
import { getDeepLookState } from '@/lib/deep-look'
import { getBatterTrendsData, getPitcherTrendsData } from '@/lib/player-trends/data'

export const dynamic = 'force-dynamic'
const NO_STORE = { 'Cache-Control': 'private, no-store' }

export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams
  const playerId = Number(sp.get('playerId'))
  const season = Number(sp.get('season'))
  const subject = sp.get('subject')
  const teamRaw = sp.get('teamId')
  const teamId = teamRaw ? Number(teamRaw) : null
  if (!Number.isInteger(playerId) || playerId <= 0 || !Number.isInteger(season) || season < 2015 || season > 2100 || (subject !== 'batter' && subject !== 'pitcher') || (teamId !== null && !Number.isInteger(teamId))) {
    return NextResponse.json({ error: 'Bad request' }, { status: 400, headers: NO_STORE })
  }
  const state = await getDeepLookState('player_trends', String(playerId))
  if (state !== 'pro' && state !== 'this_look') return NextResponse.json({ state }, { headers: NO_STORE })
  const data = subject === 'batter' ? await getBatterTrendsData(playerId, teamId, season) : await getPitcherTrendsData(playerId, season)
  return NextResponse.json({ state, data }, { headers: NO_STORE })
}
