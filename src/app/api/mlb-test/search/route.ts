import { NextRequest, NextResponse } from 'next/server'
import { searchPlayers } from '@/lib/mlb-test/data'

// GET /api/mlb-test/search?q=name: players The MLB test has plate appearances for (Triple-A and the Florida State League), by name. Reads player_mlb_outcome only; no outside call.
export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  const q = new URL(req.url).searchParams.get('q') ?? ''
  return NextResponse.json({ players: await searchPlayers(q) }, { headers: { 'Cache-Control': 'private, max-age=30' } })
}
