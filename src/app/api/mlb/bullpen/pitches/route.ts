// src/app/api/mlb/bullpen/pitches/route.ts
//
// Bullpen Lab, Pro only: one club's relief pitches for the season (velocity by inning, location by rest). Loaded on demand by the
// "Velocity & location" tab so the page itself stays light. Reads Cloud SQL (getTeamReliefPitches); nothing live from Savant.

import { requirePro } from '@/lib/require-pro'
import { getTeamReliefPitches } from '@/lib/bullpen/data'

export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  const denied = await requirePro()
  if (denied) return denied
  const u = new URL(req.url)
  const season = Number(u.searchParams.get('season')), team = Number(u.searchParams.get('team'))
  if (!Number.isInteger(season) || !Number.isInteger(team) || season < 2015 || team <= 0) return Response.json({ error: 'season and team are required' }, { status: 400 })
  const data = await getTeamReliefPitches(season, team)
  if (!data) return Response.json({ error: 'Not available' }, { status: 503 })
  return Response.json(data, { headers: { 'Cache-Control': 'private, max-age=1800' } })
}
