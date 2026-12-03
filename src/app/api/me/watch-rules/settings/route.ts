// src/app/api/me/watch-rules/settings/route.ts: the email schedule for watchlist rules (off | daily | weekly), one value per account.
import { NextResponse } from 'next/server'
import { getCurrentSubscriber } from '@/lib/auth'
import { setEmailFrequency } from '@/lib/watch-rules'

export const dynamic = 'force-dynamic'
const NO_STORE = { 'Cache-Control': 'private, no-store' }

export async function PATCH(req: Request) {
  const sub = await getCurrentSubscriber()
  if (!sub) return NextResponse.json({ signedIn: false }, { status: 401, headers: NO_STORE })
  const body = await req.json().catch(() => null) as { email?: string } | null
  if (body?.email !== 'off' && body?.email !== 'daily' && body?.email !== 'weekly') return NextResponse.json({ error: 'Choose off, daily or weekly' }, { status: 400, headers: NO_STORE })
  const ok = await setEmailFrequency(sub.id, body.email)
  return ok ? NextResponse.json({ email: body.email }, { headers: NO_STORE }) : NextResponse.json({ error: 'Could not save' }, { status: 500, headers: NO_STORE })
}
