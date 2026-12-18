// src/app/api/team/pitch-quality/route.ts
//
// Pro-only: the "Pitch quality by type" table on the team page (xwOBA against, hard-hit %, put-away %, K %, BA against, break), staff vs MLB average.
// The team page is cached for everyone and never reads the session (revalidate = 300), so this table cannot be built on the page.
// A client island (TeamPitchQuality) asks /api/me/pro-status, and only for a Pro viewer calls this route (GET ?ids=…&season=…). requirePro() runs first,
// so a non-Pro request gets a 403 and no numbers. Reads pitch_arsenals through getTeamArsenal (same source as the free mix card).
import { NextResponse } from 'next/server'
import { requirePro } from '@/lib/require-pro'
import { getTeamArsenal } from '@/lib/team-profile'

export const dynamic = 'force-dynamic'

const NO_STORE = { 'Cache-Control': 'private, no-store' }

export async function GET(req: Request) {
  const denied = await requirePro()
  if (denied) return denied

  // ?ids=1,2,3&season=2026 — a staff is at most ~60 pitchers; anything else is rejected so the route cannot pull the whole league
  const q = new URL(req.url).searchParams
  const ids = (q.get('ids') ?? '').split(',').map(Number)
  const season = Number(q.get('season'))
  if (ids.length === 0 || ids.length > 80 || !ids.every(n => Number.isInteger(n) && n > 0)) {
    return NextResponse.json({ error: 'bad request' }, { status: 400, headers: NO_STORE })
  }
  if (!Number.isInteger(season) || season < 2015 || season > 2100) {
    return NextResponse.json({ error: 'bad request' }, { status: 400, headers: NO_STORE })
  }

  const a = await getTeamArsenal(ids, season)
  if (!a) return NextResponse.json({ error: 'unavailable' }, { status: 503, headers: NO_STORE })

  const rows = a.types
    .filter(t => t.teamPct >= 1)
    .map(t => ({ type: t.type, name: t.name, pitches: t.pitches, quality: t.quality, leagueQuality: t.leagueQuality }))
  return NextResponse.json({ rows, pitchesSampled: a.pitchesSampled }, { headers: NO_STORE })
}
