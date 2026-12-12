// src/app/api/mlb/seq-game/deck/route.ts
//
// The Sequencing Lab game's deck (src/lib/sequencing-lab/game.ts): GET ?season&throws&stand[&batter][&group]. Every real pitch for that hand and side, counted by
// count, pitch type and 17-zone with what happened, read once per game. For a hitter, his side against that hand replaces stand. Signed-in users, like the lab.
import { NextResponse } from 'next/server'
import { isSignedIn } from '@/lib/require-signup'
import { getGameDeck } from '@/lib/sequencing-lab/game'
import { HITTER_GROUPS, type HitterGroup } from '@/lib/sequencing-lab/builder'

export async function GET(req: Request) {
  if (!(await isSignedIn())) return NextResponse.json({ error: 'Sign up to play' }, { status: 401 })
  const u = new URL(req.url).searchParams
  const season = Number(u.get('season')), throws = u.get('throws'), stand = u.get('stand')
  if (!Number.isInteger(season) || season < 2015 || season > 2100 || (throws !== 'L' && throws !== 'R') || (stand !== 'L' && stand !== 'R')) return NextResponse.json({ error: 'season, throws and stand are required' }, { status: 400 })
  const b = Number(u.get('batter')), batter = Number.isInteger(b) && b > 0 ? b : null
  const g = u.get('group')
  if (g && !HITTER_GROUPS.includes(g as HitterGroup)) return NextResponse.json({ error: 'bad hitter group' }, { status: 400 })
  const deck = await getGameDeck(season, throws, stand, { batter, group: (g as HitterGroup) || null })
  if (!deck) return NextResponse.json({ error: 'The pitch table is not loaded for this season yet' }, { status: 404 })
  return NextResponse.json(deck, { headers: { 'Cache-Control': 'private, max-age=1800' } })
}
