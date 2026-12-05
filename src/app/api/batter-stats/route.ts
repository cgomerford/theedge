import { NextRequest, NextResponse } from 'next/server'
import {
  getBatterSeasonStats,
  getBatterSplits,
  getBatterStatcast,
  getBatterVsPitcher,
} from '@/lib/batter-stats'
import { publicJson } from '@/lib/cache-headers'

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url)
  const rawPlayerId = searchParams.get('playerId') ?? ''
  const playerId  = /^\d{5,7}$/.test(rawPlayerId) ? Number(rawPlayerId) : 0
  const type      = searchParams.get('type')
  const rawPitcherId = searchParams.get('pitcherId') ?? ''
  const pitcherId = /^\d{5,7}$/.test(rawPitcherId) ? Number(rawPitcherId) : 0

  if (!playerId) return NextResponse.json(null, { status: 400 })

  switch (type) {
    case 'season':
      return publicJson(await getBatterSeasonStats(playerId), 3600)
    case 'splits':
      return publicJson(await getBatterSplits(playerId), 3600)
    case 'statcast':
      return publicJson(await getBatterStatcast(playerId), 3600)
    case 'vs':
      if (!pitcherId) return NextResponse.json(null)
      return publicJson(await getBatterVsPitcher(playerId, pitcherId), 3600)
    default:
      return NextResponse.json(null, { status: 400 })
  }
}