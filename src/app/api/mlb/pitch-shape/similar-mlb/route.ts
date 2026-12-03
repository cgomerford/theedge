// src/app/api/mlb/pitch-shape/similar-mlb/route.ts
//
// For a pitch thrown at any level: which MLB pitchers' average shape of the same pitch type and hand is closest to it (ride, run, speed, and arm angle when both have one), and how far apart they are.
// Reads the MLB Shape Score board (one cached read), so nothing is fetched live. Same gate as the board: free for four-seam and sweeper, Pro for every other type. Describes shape only; it is not a
// comparison of results across levels.
//   ?type=FF&hand=R&hb=7.5&ivb=16&velo=94.2[&slot=40]

import { NextRequest, NextResponse } from 'next/server'
import { isProViewer } from '@/lib/require-pro'
import { getShapeBoard } from '@/lib/pitch-shape/results'
import { FREE_SANDBOX_TYPES, PITCH_NAMES, type Hand } from '@/lib/pitch-shape/model'
import { publicJsonIf } from '@/lib/cache-headers'

const num = (v: string | null) => { if (v == null || v === '') return null; const x = Number(v); return Number.isFinite(x) ? x : null }

export async function GET(req: NextRequest) {
  const sp = new URL(req.url).searchParams
  const type = sp.get('type') ?? '', hand = sp.get('hand')
  const exclude = num(sp.get('exclude'))   // his own id, so an MLB pitcher is never matched with himself
  const hb = num(sp.get('hb')), ivb = num(sp.get('ivb')), velo = num(sp.get('velo')), slot = num(sp.get('slot'))
  if (!(type in PITCH_NAMES) || (hand !== 'R' && hand !== 'L') || hb == null || ivb == null || velo == null) return NextResponse.json({ error: 'Bad request' }, { status: 400 })
  if (!(FREE_SANDBOX_TYPES as readonly string[]).includes(type) && !(await isProViewer())) return NextResponse.json({ error: 'Pro required', upgrade: '/pricing' }, { status: 403 })
  const board = await getShapeBoard(type, hand as Hand)
  if (!board || board.rows.length === 0) return NextResponse.json({ matches: [], sample: 0 })
  // one distance: 2 inches of ride or run, 2 mph, or 8 degrees of arm angle each count as 1
  const scored = board.rows.filter(r => r.velo != null && r.pitcherId !== exclude).map(r => {
    const dI = r.ivb - ivb, dH = r.hb - hb, dV = (r.velo as number) - velo
    const dS = slot != null && r.slot != null ? r.slot - slot : null
    const dist = Math.sqrt((dI / 2) ** 2 + (dH / 2) ** 2 + (dV / 2) ** 2 + (dS != null ? (dS / 8) ** 2 : 0))
    return { pitcherId: r.pitcherId, name: r.name, teamAbbr: r.teamAbbr, pitches: r.pitches, ivb: r.ivb, hb: r.hb, velo: r.velo as number, slot: r.slot, dIvb: dI, dHb: dH, dVelo: dV, dSlot: dS, dist }
  }).sort((a, b) => a.dist - b.dist).slice(0, 3)
  return publicJsonIf((FREE_SANDBOX_TYPES as readonly string[]).includes(type), { matches: scored, sample: board.rows.length, season: board.season }, 21600)
}
