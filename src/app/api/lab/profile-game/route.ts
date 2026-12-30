// src/app/api/lab/profile-game/route.ts
//
// One game of a lab player, at-bat by at-bat, for the Month by month tab. Reads the stored pitch log in Cloud SQL. Pro, or the viewer's free look at this player today:
// the same split /api/mlb/pitch-log makes (which game, which at-bat and which opponent are not free fields).
import { NextRequest, NextResponse } from 'next/server'
import { requireDeepLook } from '@/lib/deep-look'
import { getGame } from '@/lib/lab-profile/data'

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams
  const role = q.get('role') === 'hitting' ? 'hitting' : 'pitching'
  const id = Number(q.get('id')), game = Number(q.get('game'))
  if (!Number.isInteger(id) || id <= 0 || !Number.isInteger(game) || game <= 0) return NextResponse.json({ error: 'id and game are required' }, { status: 400 })
  const denied = await requireDeepLook(role === 'hitting' ? 'batting_lab' : 'pitching_lab', id)
  if (denied) return denied
  try {
    const abs = await getGame(role, id, game)
    if (!abs) return NextResponse.json({ error: 'no data' }, { status: 404 })
    return NextResponse.json({ abs }, { headers: { 'Cache-Control': 'private, max-age=600' } })
  } catch (e) {
    console.error('[profile-game] DB error:', e instanceof Error ? e.message : e)
    return NextResponse.json({ error: 'The database did not answer.' }, { status: 503 })
  }
}
