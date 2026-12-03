import { NextResponse } from 'next/server'
import { getCurrentSubscriber } from '@/lib/auth'
import { isProViewer } from '@/lib/require-pro'
import { buildHubViewer } from '@/lib/mlb-hub/viewer'
import { log } from '@/lib/log'

// Private: the signed-in person's own band for the /mlb hub (follows with today's games and form, roster and form updates, jump back in, their team). The hub page itself stays one cached page for
// everyone; this loads after it, the same way /api/me/follows does. Signed out: 401 { tier: 'out' } straight away, before any other work. Free viewers never receive Pro updates: only hasProUpdates.
export const dynamic = 'force-dynamic'
const NO_STORE = { 'Cache-Control': 'private, no-store' }

export async function GET(req: Request) {
  const sub = await getCurrentSubscriber()
  if (!sub) return NextResponse.json({ tier: 'out' }, { status: 401, headers: NO_STORE })
  try {
    // under `next dev` only, ?pro=0 previews the free view for a Pro account (the same override as the other Pro pages); a deployed build ignores it
    const forceFree = process.env.NODE_ENV === 'development' && new URL(req.url).searchParams.get('pro') === '0'
    const isPro = !forceFree && (await isProViewer())
    return NextResponse.json(await buildHubViewer(sub, isPro), { headers: NO_STORE })
  } catch (e) {
    log.error('api/me/hub', 'failed', e instanceof Error ? e.message : String(e))
    return NextResponse.json({ error: 'unavailable' }, { status: 500, headers: NO_STORE })
  }
}
