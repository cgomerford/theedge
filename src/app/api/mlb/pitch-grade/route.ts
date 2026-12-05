import { NextRequest, NextResponse } from 'next/server'
import { getPitchTypePercentiles } from '@/lib/pitch-type-percentiles'

export const revalidate = 3600

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url)
  const playerId = Number(searchParams.get('playerId'))
  const pitchType = searchParams.get('pitchType')
  const season = Number(searchParams.get('season') ?? new Date().getFullYear())
  if (!playerId || !pitchType) return NextResponse.json({ error: 'playerId and pitchType required' }, { status: 400 })

  const result = await getPitchTypePercentiles(playerId, pitchType, season)
  return NextResponse.json(result, {
    headers: { 'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400' },
  })
}
