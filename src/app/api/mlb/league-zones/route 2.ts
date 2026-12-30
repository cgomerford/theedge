// src/app/api/mlb/league-zones/route.ts
//
// The league side of the Location tab's "Against the league" panel: every MLB pitcher's pitches in the 17 zones for one season and hand,
// optionally one pitch type, hitter side and count state; split=pitch also returns each pitch type's zones (src/lib/pitching-lab/league-zones.ts). Free, like the Location tab. Reads one
// precomputed Cloud SQL table; nothing is fetched from Savant here. 404 with { error } when the table has no rows for the request.
import { NextResponse } from 'next/server'
import { getLeagueZones } from '@/lib/pitching-lab/league-zones'
import { COUNT_STATES, type CountState } from '@/lib/pitching-lab/zones17'

export async function GET(req: Request) {
  const u = new URL(req.url).searchParams
  const season = Number(u.get('season'))
  const throws = u.get('throws')
  const pitch = u.get('pitch')
  const stand = u.get('stand')
  const count = u.get('count')
  const split = u.get('split') === 'pitch' ? 'pitch' as const : undefined
  if (!Number.isInteger(season) || season < 2015 || season > 2100 || (throws !== 'L' && throws !== 'R')) return NextResponse.json({ error: 'season and throws (L or R) are required' }, { status: 400 })
  if (pitch && !/^[A-Z]{2}$/.test(pitch)) return NextResponse.json({ error: 'bad pitch type' }, { status: 400 })
  if (stand && stand !== 'L' && stand !== 'R') return NextResponse.json({ error: 'bad stand' }, { status: 400 })
  if (count && !COUNT_STATES.some(c => c.id === count)) return NextResponse.json({ error: 'bad count' }, { status: 400 })
  const data = await getLeagueZones({ season, throws, pitchType: pitch || null, stand: (stand as 'L' | 'R') || null, count: (count as CountState) || null, split })
  if (!data) return NextResponse.json({ error: 'No league zone data for this season yet' }, { status: 404, headers: { 'Cache-Control': 'public, s-maxage=600' } })
  return NextResponse.json(data, { headers: { 'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400' } })
}
