// src/app/api/mlb/pitch-shape/lineup-matchup/route.ts
//
// Instant Team Lineup & Hitter-Archetype Matchup lookup for the Pitch Shape Lab Pitcher Dossier.
// Reads cached Cloud SQL batter_pitch_type_splits, batter_contact_profile, and batter_zone17.
//   ?team=NYY&type=FF&hand=R&season=2026

import { NextRequest, NextResponse } from 'next/server'
import { isProViewer } from '@/lib/require-pro'
import { FREE_SANDBOX_TYPES, PITCH_NAMES, type Hand } from '@/lib/pitch-shape/model'
import { getLineupMatchup } from '@/lib/pitch-shape/matchups'
import type { ShapeTolKey } from '@/lib/pitch-shape/shape-pool'
import { latestMlbSeason } from '@/lib/pitch-shape/season'
import { publicJsonIf } from '@/lib/cache-headers'

export async function GET(req: NextRequest) {
  const sp = new URL(req.url).searchParams
  const team = (sp.get('team') ?? '').trim().toUpperCase()
  const type = (sp.get('type') ?? '').trim().toUpperCase()
  const hand = sp.get('hand') === 'L' ? 'L' : 'R'
  if (!/^[A-Z]{2,3}$/.test(team) || !(type in PITCH_NAMES)) {
    return NextResponse.json({ error: 'Bad team or pitch type' }, { status: 400 })
  }
  const free = (FREE_SANDBOX_TYPES as readonly string[]).includes(type)
  if (!free && !(await isProViewer())) {
    return NextResponse.json({ error: 'Pro required', upgrade: '/pricing' }, { status: 403 })
  }
  const season = Number(sp.get('season')) || (await latestMlbSeason())
  const ivbRaw = sp.get('ivb')
  const hbRaw = sp.get('hb')
  const tolRaw = sp.get('tol')
  const tol: ShapeTolKey = tolRaw === '1.0' || tolRaw === '2.0' ? tolRaw : '1.5'
  const shapeCtx =
    ivbRaw != null && hbRaw != null && Number.isFinite(Number(ivbRaw)) && Number.isFinite(Number(hbRaw))
      ? { ivb: Number(ivbRaw), hb: Number(hbRaw), tol }
      : undefined
  const data = await getLineupMatchup(team, type, hand as Hand, season, shapeCtx)
  return publicJsonIf(free, { matchup: data }, 3600)
}
