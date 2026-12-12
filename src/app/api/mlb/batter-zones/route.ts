// src/app/api/mlb/batter-zones/route.ts
//
// One hitter's pitches in the 17 Location zones against pitchers of one hand, by the side he batted from and pitch type, for one or more
// seasons (src/lib/pitching-lab/league-zones.ts getBatterZones). Read by the Hot Zone Overlay so choosing a hitter is one small Cloud SQL
// read instead of a live Savant pull. Counts of pitch type, location and result only: the same free fields as the batter pitch log.
import { NextResponse } from 'next/server'
import { getBatterZones } from '@/lib/pitching-lab/league-zones'
import { COUNT_STATES, type CountState } from '@/lib/pitching-lab/zones17'

export async function GET(req: Request) {
  const u = new URL(req.url).searchParams
  const batter = Number(u.get('batter'))
  const throws = u.get('throws')
  const seasons = (u.get('seasons') ?? '').split(',').map(Number).filter(y => Number.isInteger(y) && y >= 2015 && y <= 2100).slice(0, 3)
  const count = u.get('count')
  if (!Number.isInteger(batter) || batter <= 0 || (throws !== 'L' && throws !== 'R') || !seasons.length) return NextResponse.json({ error: 'batter, throws (L or R) and seasons are required' }, { status: 400 })
  if (count && !COUNT_STATES.some(c => c.id === count)) return NextResponse.json({ error: 'bad count' }, { status: 400 })
  const data = await getBatterZones({ batter, seasons, throws, count: (count as CountState) || null })
  if (!data) return NextResponse.json({ error: 'No zone data for this hitter yet' }, { status: 404, headers: { 'Cache-Control': 'public, s-maxage=600' } })
  return NextResponse.json(data, { headers: { 'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400' } })
}
