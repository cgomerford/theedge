// POST { day, i, t, x, z, pc }  one call for one of today's ten. The server scores it, stores it, and only then says what was really thrown.
import { NextResponse, type NextRequest } from 'next/server'
import { getClientIp } from '@/lib/ratelimit'
import { dayOf, isDay, shift } from '@/lib/called-shot/day'
import { openAfter, scoreCall, tenOf, veil } from '@/lib/called-shot/daily'
import { TEN } from '@/lib/called-shot/rules'
import { addCall, findRun } from '@/lib/called-shot/store'
import { fromHere, getVisitor, hintKey, newRunId, runCookie, tooMany } from '@/lib/called-shot/visitor'

export const dynamic = 'force-dynamic'
const no = (error: string, status: number) => NextResponse.json({ error }, { status, headers: { 'Cache-Control': 'no-store' } })

export async function POST(req: NextRequest) {
  if (!fromHere(req)) return no('Not allowed', 403)
  if (tooMany('call' + getClientIp(req), 90)) return no('That was a lot of calls. Wait a minute.', 429)
  const b = await req.json().catch(() => null) as { day?: unknown; i?: unknown; t?: unknown; x?: unknown; z?: unknown; kept?: unknown; pc?: unknown } | null
  const i = b?.i, x = b?.x, z = b?.z, day = b?.day
  if (!isDay(day) || typeof i !== 'number' || !Number.isInteger(i) || i < 0 || i >= TEN || typeof x !== 'number' || typeof z !== 'number' || Math.abs(x) > 3 || z < -1 || z > 7) return no('Bad call', 400)
  const today = dayOf(); if (day !== today && day !== shift(today, -1)) return no('That day is over.', 410)
  const ten = tenOf(day); if (typeof b?.t !== 'string' || !ten.game.types.includes(b.t)) return no('Bad pitch', 400)
  const call = { t: b.t, x: Math.round(x * 1000) / 1000, z: Math.round(z * 1000) / 1000 }

  const who = await getVisitor(), pc = b.pc === true || who.hinted === hintKey(day, i), { ok, run } = await findRun(day, who.run, who.id)
  // yesterday's round can be finished after midnight, never begun
  if (day !== today && ok && !run) return no('That day is over.', 410)
  const id = who.run && !run && ok ? who.run : newRunId()
  let kept = ok ? await addCall(day, i, call, run, id, who.id, pc) : null
  if (kept === 'order') return no('Out of order', 409)
  // The cookie belonged to another day or another player's round: begin a new one
  let used = run?.id ?? id
  if (!kept && ok && !run && who.run) { used = newRunId(); const again = await addCall(day, i, call, null, used, who.id, pc); kept = again === 'order' ? null : again }
  // The database is down. A round it already holds waits for it; one it never held plays on, and says plainly that the score is not being kept
  if (!kept && i > 0 && b?.kept !== false) return no('Try again', 503)
  const e = kept ? kept.entry : { ...scoreCall(day, i, call), ...(pc ? { pc: true } : {}) }
  const open = openAfter(ten, i + 1), a = ten.q[i][0], next = ten.q[i + 1]
  const res = NextResponse.json({ entry: e, kept: !!kept, done: !!kept?.done, abs: [...new Set([a, ...(next ? [next[0]] : [])])].map(k => [k, veil(ten.game.abs[k], open[k])]) }, { headers: { 'Cache-Control': 'no-store' } })
  if (kept) res.cookies.set(runCookie(used))
  return res
}
