// GET ?key=today|week|average|streak|perfect&pc=1  one leaderboard, with the viewer's own place on it. pc=1: the board for rounds played with PitchCom
import { NextResponse, type NextRequest } from 'next/server'
import { dayOf } from '@/lib/called-shot/day'
import { boardOf, findRun, nameOf, type BoardKey } from '@/lib/called-shot/store'
import { getVisitor } from '@/lib/called-shot/visitor'

export const dynamic = 'force-dynamic'
const KEYS: BoardKey[] = ['today', 'week', 'average', 'streak', 'perfect']
export async function GET(req: NextRequest) {
  const key = (req.nextUrl.searchParams.get('key') ?? 'today') as BoardKey
  if (!KEYS.includes(key)) return NextResponse.json({ error: 'No such board' }, { status: 400 })
  const who = await getVisitor()
  if (who.id && who.run) await findRun(dayOf(), who.run, who.id) // a round played before signing in becomes theirs
  const [board, name] = await Promise.all([boardOf(key, who.id, req.nextUrl.searchParams.get('pc') === '1'), who.id ? nameOf(who.id) : null])
  return NextResponse.json({ board, name, tier: who.tier }, { status: board ? 200 : 503, headers: { 'Cache-Control': 'private, no-store' } })
}
