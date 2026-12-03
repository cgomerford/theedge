// src/app/api/player/statcast-history/[id]/route.ts

import { NextRequest, NextResponse } from 'next/server'
import { getPlayerStatcastHistory } from '@/lib/player-statcast-history'
import { requireAnyDeepLook } from '@/lib/deep-look'
import { log } from '@/lib/log'
import { publicJson } from '@/lib/cache-headers'

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  // Pro-only data (Statcast trends tab). Enforced server-side — the UI lock is not the gate.
  const { id } = await params
  const denied = await requireAnyDeepLook([['player_trends', id], ['batting_lab', id], ['pitching_lab', id]])
  if (denied) return denied
  const subject = req.nextUrl.searchParams.get('subject') === 'pitcher' ? 'pitcher' : 'batter'
  const playerId = Number(id)

  if (!playerId) return NextResponse.json({ error: 'invalid player id' }, { status: 400 })

  try {
    const seasons = await getPlayerStatcastHistory(playerId, subject)
    return publicJson({ seasons }, 3600)
  } catch (err) {
    log.error('[id]', 'statcast-history route failed', err)
    return NextResponse.json({ seasons: [] }, { status: 200 })
  }
}