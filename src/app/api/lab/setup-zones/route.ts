// One hitter's zones against this pitcher's hand, for the AB Setup replay: GET ?batter&season&throws. Signed-in users, like the lab.
// Reads the precomputed batter_zone17 table only.
import { NextResponse } from 'next/server'
import { getBatterZones } from '@/lib/pitching-lab/league-zones'
import { isSignedIn } from '@/lib/require-signup'

export async function GET(req: Request) {
  if (!(await isSignedIn())) return NextResponse.json({ error: 'Sign up to see hitter zones' }, { status: 401 })
  const u = new URL(req.url).searchParams
  const batter = Number(u.get('batter')), season = Number(u.get('season')), throws = u.get('throws')
  if (!Number.isInteger(batter) || batter <= 0 || !Number.isInteger(season) || season < 2015 || season > 2100 || (throws !== 'L' && throws !== 'R')) return NextResponse.json({ error: 'batter, season and throws are required' }, { status: 400 })
  const zones = await getBatterZones({ batter, seasons: [season], throws, count: null })
  return NextResponse.json({ zones }, { headers: { 'Cache-Control': 'private, max-age=3600' } })
}
