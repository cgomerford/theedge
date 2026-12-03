import { NextResponse } from 'next/server'
import { getCurrentSubscriber } from '@/lib/auth'
import { recordRecent } from '@/lib/mlb-hub/recent'

// Remember that a signed-in person opened a lab or a player page (feeds "Jump back in" on /mlb). Called by RecordView after the page has rendered, fire and forget. Always answers 204 with no body, also for
// signed-out visitors, so a visit never leaves a red error in the console; whether it was stored is not reported.
export const dynamic = 'force-dynamic'

export async function POST(req: Request) {
  const sub = await getCurrentSubscriber()
  if (sub) {
    try {
      const b = await req.json() as { kind?: unknown; refId?: unknown; label?: unknown; href?: unknown }
      if (typeof b.kind === 'string' && typeof b.refId === 'string' && typeof b.label === 'string' && typeof b.href === 'string') await recordRecent(sub.id, b.kind, b.refId, b.label, b.href)
    } catch { /* a malformed body is just not stored */ }
  }
  return new NextResponse(null, { status: 204, headers: { 'Cache-Control': 'private, no-store' } })
}
