import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { AskSpecSchema } from '@/lib/ask/spec'
import { instancesFor } from '@/lib/ask/instances'
import { log } from '@/lib/log'

// POST /api/ask/instances { spec, playerId, season }: every ball in play or game behind one season row of an answer (src/lib/ask/instances.ts). Read-only public
// stats, no model call, so it is not Pro-gated and needs no rate limit beyond the upstream throttle.

export const dynamic = 'force-dynamic'
export const maxDuration = 60

const Body = z.object({ spec: AskSpecSchema, playerId: z.number().int().positive(), season: z.number().int().min(1901).max(2100) })

export async function POST(req: NextRequest) {
  let body: z.infer<typeof Body>
  try { body = Body.parse(await req.json()) } catch { return NextResponse.json({ error: 'bad request' }, { status: 400 }) }
  try {
    return NextResponse.json(await instancesFor(body.spec, body.playerId, body.season), { headers: { 'Cache-Control': 'private, no-store' } })
  } catch (e) {
    log.error('api/ask/instances', 'failed', e instanceof Error ? e.message : e)
    return NextResponse.json({ error: 'unavailable' }, { status: 500 })
  }
}
