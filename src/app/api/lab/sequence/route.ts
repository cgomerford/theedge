// How plate appearances with a built sequence turned out, for the Sequencing tab. GET ?seq=FF.5.1,SL.14.2&stand&throws&pitcher&from.
// Signed-in users. Situations and the pitcher's own matches are only read for Pro.
import { NextResponse } from 'next/server'
import { MAX_PITCHES, TYPES, ZONES, countAfter, type Step } from '@/components/lab-profile/seqCodes'
import { getSequence } from '@/lib/lab-profile/sequence'
import { isProViewer } from '@/lib/require-pro'
import { isSignedIn } from '@/lib/require-signup'

const bad = (error: string, status = 400) => NextResponse.json({ error }, { status })

export async function GET(req: Request) {
  if (!(await isSignedIn())) return bad('Sign up to use the sequencing tool', 401)
  const u = new URL(req.url).searchParams
  const steps: Step[] = (u.get('seq') ?? '').split(',').filter(Boolean).map(s => { const [t, z, r] = s.split('.'); return { t, z: Number(z), r: Number(r) } })
  const stand = u.get('stand'), throws = u.get('throws'), pitcher = Number(u.get('pitcher')), from = Number(u.get('from'))
  if (!steps.length || steps.length > MAX_PITCHES || !steps.every(s => TYPES.includes(s.t) && ZONES.includes(s.z) && Number.isInteger(s.r) && s.r >= 0 && s.r <= 5)) return bad('seq is not a sequence of pitches')
  if (steps.some((_, i) => i > 0 && countAfter(steps.slice(0, i)).end)) return bad('the at-bat was already over')
  if ((stand !== 'L' && stand !== 'R') || (throws !== 'L' && throws !== 'R') || !Number.isInteger(pitcher) || pitcher <= 0 || ![2024, 2025, 2026].includes(from)) return bad('stand, throws, pitcher and from are required')
  const data = await getSequence({ steps, stand, throws, pitcher, seasons: [2024, 2025, 2026].filter(s => s >= from), isPro: await isProViewer() })
  return data ? NextResponse.json(data, { headers: { 'Cache-Control': 'private, max-age=3600' } }) : bad('Could not read the at-bats', 500)
}
