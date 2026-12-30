// Outs and run value pitch by pitch, for the Arsenal tab's situations. Game fields, so Pro (or today's deep look) only, like the pitch log.
import { NextResponse } from 'next/server'
import { requireDeepLook } from '@/lib/deep-look'
import { getStoredPitches } from '@/lib/lab-profile/data'
import { getPitchContext } from '@/lib/lab-profile/arsenal-context'

export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  const id = Number(new URL(req.url).searchParams.get('playerId'))
  if (!Number.isInteger(id) || id <= 0) return NextResponse.json({ error: 'bad request' }, { status: 400 })
  const locked = await requireDeepLook('pitching_lab', id)
  if (locked) return locked
  const log = await getStoredPitches('pitching', id)
  const rows = log?.raw ? await getPitchContext(id, [...new Set(log.raw.pitches.flatMap(p => (p.gamePk == null ? [] : [p.gamePk])))]) : null
  if (!rows) return NextResponse.json({ error: 'unavailable' }, { status: 503 })
  return NextResponse.json({ rows: rows.map(r => [r.key, r.outs, r.rv]) }, { headers: { 'Cache-Control': 'private, max-age=600' } })
}
