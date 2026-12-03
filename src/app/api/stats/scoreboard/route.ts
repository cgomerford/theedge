// src/app/api/stats/scoreboard/route.ts
//
// GET /api/stats/scoreboard?date=YYYY-MM-DD — every game on a date (ET), for the Games scoreboard to refresh itself.

import { NextRequest, NextResponse } from 'next/server'
import { getScoreboard } from '@/lib/game-explorer'

export async function GET(req: NextRequest) {
  const date = new URL(req.url).searchParams.get('date') ?? ''
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return NextResponse.json({ error: 'Use ?date=YYYY-MM-DD.' }, { status: 400 })
  const todayEt = new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' })
  const cacheHeader = date < todayEt
    ? 'public, s-maxage=3600, stale-while-revalidate=86400'
    : 'public, s-maxage=15, stale-while-revalidate=30'
  return NextResponse.json({ date, games: await getScoreboard(date) }, { headers: { 'Cache-Control': cacheHeader } })
}
