// src/app/api/me/watch-rules/role/route.ts: GET ?playerId=NNN -> { role: 'pitcher' | 'hitter' | 'two-way' | null }. The Follow dialog uses it to show the rules that fit him. Signed out -> 401.
import { NextResponse } from 'next/server'
import { getCurrentSubscriber } from '@/lib/auth'
import { playerRole } from '@/lib/watch-player-role.server-fetch-allowed'

export const dynamic = 'force-dynamic'
const NO_STORE = { 'Cache-Control': 'private, no-store' }

export async function GET(req: Request) {
  const sub = await getCurrentSubscriber()
  if (!sub) return NextResponse.json({ signedIn: false }, { status: 401, headers: NO_STORE })
  const id = Number(new URL(req.url).searchParams.get('playerId'))
  return NextResponse.json({ role: await playerRole(id) }, { headers: NO_STORE })
}
