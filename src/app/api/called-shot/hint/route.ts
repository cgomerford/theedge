// POST { day, i }  PitchCom's help for the next pitch of today's ten: two pitches, one of which he really threw, and where to look.
// It leans on the answer, so it is only given for the pitch about to be called, and asking for it marks that call as a PitchCom call.
import { NextResponse, type NextRequest } from 'next/server'
import { getClientIp } from '@/lib/ratelimit'
import { dayOf, isDay, shift } from '@/lib/called-shot/day'
import { hintFor } from '@/lib/called-shot/daily'
import { TEN } from '@/lib/called-shot/rules'
import { findRun } from '@/lib/called-shot/store'
import { fromHere, getVisitor, hintCookie, tooMany } from '@/lib/called-shot/visitor'

export const dynamic = 'force-dynamic'
const no = (error: string, status: number) => NextResponse.json({ error }, { status, headers: { 'Cache-Control': 'no-store' } })

export async function POST(req: NextRequest) {
  if (!fromHere(req)) return no('Not allowed', 403)
  if (tooMany('hint' + getClientIp(req), 90)) return no('Wait a minute.', 429)
  const b = await req.json().catch(() => null) as { day?: unknown; i?: unknown } | null, i = b?.i, day = b?.day, today = dayOf()
  if (!isDay(day) || typeof i !== 'number' || !Number.isInteger(i) || i < 0 || i >= TEN) return no('Bad request', 400)
  if (day !== today && day !== shift(today, -1)) return no('That day is over.', 410)
  const who = await getVisitor(), { ok, run } = await findRun(day, who.run, who.id)
  // with the database down no score is being kept, so play goes on with its help
  if (ok && i !== (run?.calls.length ?? 0)) return no('Out of order', 409)
  const res = NextResponse.json(hintFor(day, i), { headers: { 'Cache-Control': 'no-store' } })
  res.cookies.set(hintCookie(day, i)); return res
}
