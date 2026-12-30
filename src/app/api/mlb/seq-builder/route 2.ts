// src/app/api/mlb/seq-builder/route.ts
//
// The Sequencing Lab's at-bat builder (src/lib/sequencing-lab/builder.ts): GET ?season&throws&stand&chain[&pitcher][&batter][&group], where chain is
// 0 to 8 steps (0 = what the first pitch of every at-bat was) "TYPE.ZONE.RES" joined by "," and ZONE / RES may be "-" for any (e.g. FF.z5.C,SL.d.W). Signed-in users, like the lab.
// Reads one precomputed Cloud SQL table; nothing is fetched from Savant here.
import { NextResponse } from 'next/server'
import { isSignedIn } from '@/lib/require-signup'
import { HITTER_GROUPS, MAX_CHAIN, runBuilder, type HitterGroup, type Res, type Step } from '@/lib/sequencing-lab/builder'
import { ZONES17 } from '@/lib/pitching-lab/zones17'

const RES = new Set(['B', 'C', 'W', 'F', 'XH', 'XO'])

export async function GET(req: Request) {
  if (!(await isSignedIn())) return NextResponse.json({ error: 'Sign up to use the at-bat builder' }, { status: 401 })
  const u = new URL(req.url).searchParams
  const season = Number(u.get('season')), throws = u.get('throws'), stand = u.get('stand')
  if (!Number.isInteger(season) || season < 2015 || season > 2100 || (throws !== 'L' && throws !== 'R') || (stand !== 'L' && stand !== 'R')) return NextResponse.json({ error: 'season, throws and stand are required' }, { status: 400 })
  const parts = (u.get('chain') ?? '').split(',').filter(Boolean)
  if (parts.length > MAX_CHAIN) return NextResponse.json({ error: `chain has at most ${MAX_CHAIN} pitches` }, { status: 400 })   // empty = the first pitch
  const chain: Step[] = []
  for (const p of parts) {
    const [type, zone, res] = p.split('.')
    if (!/^[A-Z]{2}$/.test(type ?? '')) return NextResponse.json({ error: 'bad pitch type' }, { status: 400 })
    if (zone && zone !== '-' && !(ZONES17 as readonly string[]).includes(zone)) return NextResponse.json({ error: 'bad zone' }, { status: 400 })
    if (res && res !== '-' && !RES.has(res)) return NextResponse.json({ error: 'bad result' }, { status: 400 })
    chain.push({ type, zone: zone && zone !== '-' ? zone : null, res: res && res !== '-' ? (res as Res) : null })
  }
  const num = (k: string) => { const v = Number(u.get(k)); return Number.isInteger(v) && v > 0 ? v : null }
  const g = u.get('group')
  if (g && !HITTER_GROUPS.includes(g as HitterGroup)) return NextResponse.json({ error: 'bad hitter group' }, { status: 400 })
  const data = await runBuilder({ season, throws, stand, chain, pitcher: num('pitcher'), batter: num('batter'), group: (g as HitterGroup) || null })
  if (!data) return NextResponse.json({ error: 'The at-bat table is not loaded for this season yet' }, { status: 404 })
  return NextResponse.json(data, { headers: { 'Cache-Control': 'private, max-age=600' } })
}
