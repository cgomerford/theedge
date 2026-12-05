import { NextRequest, NextResponse } from 'next/server'
import { getBatterStatcastFull, getPitcherStatcastFull } from '@/lib/player-statcast-full'
import { publicJson } from '@/lib/cache-headers'

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!/^\d{5,7}$/.test(id)) return NextResponse.json({ error: 'invalid id' }, { status: 400 })
  const playerId = Number(id)
  const { searchParams } = new URL(_req.url)
  const isPitcher = searchParams.get('type') === 'pitcher'

  const data = isPitcher
    ? await getPitcherStatcastFull(playerId)
    : await getBatterStatcastFull(playerId)
  return publicJson(data, 3600)
}