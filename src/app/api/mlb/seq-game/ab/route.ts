// src/app/api/mlb/seq-game/ab/route.ts
//
// One random real at-bat for the Sequencing Lab's Guess the pitch (src/lib/sequencing-lab/game.ts): GET ?season[&throws][&stand][&batter][&group][&pitcher].
// Never cached: each call is a new at-bat. Signed-in users, like the lab.
import { NextResponse } from 'next/server'
import { isSignedIn } from '@/lib/require-signup'
import { getRandomAb } from '@/lib/sequencing-lab/game'
import { HITTER_GROUPS, type HitterGroup } from '@/lib/sequencing-lab/builder'

export async function GET(req: Request) {
  if (!(await isSignedIn())) return NextResponse.json({ error: 'Sign up to play' }, { status: 401 })
  const u = new URL(req.url).searchParams
  const season = Number(u.get('season'))
  if (!Number.isInteger(season) || season < 2015 || season > 2100) return NextResponse.json({ error: 'season is required' }, { status: 400 })
  const hand = (k: string) => { const v = u.get(k); return v === 'L' || v === 'R' ? v : null }
  const id = (k: string) => { const v = Number(u.get(k)); return Number.isInteger(v) && v > 0 ? v : null }
  const g = u.get('group')
  if (g && !HITTER_GROUPS.includes(g as HitterGroup)) return NextResponse.json({ error: 'bad hitter group' }, { status: 400 })
  const ab = await getRandomAb(season, hand('throws'), hand('stand'), { batter: id('batter'), group: (g as HitterGroup) || null }, id('pitcher'))
  if (!ab) return NextResponse.json({ error: 'No at-bat matched' }, { status: 404 })
  return NextResponse.json(ab, { headers: { 'Cache-Control': 'no-store' } })
}
