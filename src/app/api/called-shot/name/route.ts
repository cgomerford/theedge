// POST { name }  sets the name a signed-in player has on the leaderboards. Any round they finished today is on the board from then on.
import { NextResponse, type NextRequest } from 'next/server'
import { checkName } from '@/lib/called-shot/name'
import { dayOf } from '@/lib/called-shot/day'
import { boardOf, findRun, helped, setName } from '@/lib/called-shot/store'
import { fromHere, getVisitor, tooMany } from '@/lib/called-shot/visitor'

export const dynamic = 'force-dynamic'
export async function POST(req: NextRequest) {
  const no = (error: string, status: number) => NextResponse.json({ error }, { status })
  if (!fromHere(req)) return no('Not allowed', 403)
  const who = await getVisitor(); if (!who.id) return no('Sign in first.', 401)
  if (tooMany('name' + who.id, 10)) return no('Too many changes. Wait a minute.', 429)
  const c = checkName((await req.json().catch(() => null))?.name); if (!c.ok) return no(c.error, 400)
  const r = await setName(who.id, c.name, c.key)
  if (r === 'taken') return no('That name is taken. Try another.', 409)
  if (!r) return no('Could not save it. Try again in a minute.', 503)
  const { run } = await findRun(dayOf(), who.run, who.id)
  return NextResponse.json({ name: c.name, board: await boardOf('today', who.id, helped(run)) })
}
