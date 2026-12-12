// src/app/api/mlb/pitch-video/route.ts
//
// GET ?gamePk&ab&pn → a redirect to Baseball Savant's clip of that pitch. The clip id (playId) is on the MLB Stats API game feed, not in
// Savant's CSV: Savant's at_bat_number N is the feed's allPlays[N - 1] and pitch_number matches the feed's pitchNumber (curl-verified
// 2026-12-08 on game 822678, at-bat 60). Fetched only when someone clicks, one game at a time, cached a day.
import { NextResponse } from 'next/server'

type Feed = { liveData?: { plays?: { allPlays?: { playEvents?: { isPitch?: boolean; pitchNumber?: number; playId?: string }[] }[] } } }

export async function GET(req: Request) {
  const u = new URL(req.url).searchParams
  const gamePk = Number(u.get('gamePk')), ab = Number(u.get('ab')), pn = Number(u.get('pn'))
  if (![gamePk, ab, pn].every(v => Number.isInteger(v) && v > 0)) return NextResponse.json({ error: 'gamePk, ab and pn are required' }, { status: 400 })
  try {
    const r = await fetch(`https://statsapi.mlb.com/api/v1.1/game/${gamePk}/feed/live?fields=liveData,plays,allPlays,playEvents,isPitch,pitchNumber,playId`, { next: { revalidate: 86400 } })
    if (!r.ok) return NextResponse.json({ error: `MLB feed ${r.status}` }, { status: 502 })
    const j = (await r.json()) as Feed
    const ev = j.liveData?.plays?.allPlays?.[ab - 1]?.playEvents?.find(e => e.isPitch && e.pitchNumber === pn)
    if (!ev?.playId) return NextResponse.json({ error: 'No video id for this pitch' }, { status: 404 })
    return NextResponse.redirect(`https://baseballsavant.mlb.com/sporty-videos?playId=${encodeURIComponent(ev.playId)}`, 302)
  } catch (e) {
    console.error('[pitch-video] fetch error:', (e as Error).message)
    return NextResponse.json({ error: 'Could not reach the MLB feed' }, { status: 502 })
  }
}
