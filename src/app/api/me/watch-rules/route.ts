// src/app/api/me/watch-rules/route.ts: the signed-in person's watchlist rules (list, create). Private, never cached. Signed out -> 401.
// Pro signals are refused for non-Pro accounts inside createRule (server-side gate); the form only mirrors that.
import { NextResponse } from 'next/server'
import { getCurrentSubscriber } from '@/lib/auth'
import { isProViewer } from '@/lib/require-pro'
import { createRule, getEmailFrequency, listRules } from '@/lib/watch-rules'
import type { WatchRuleInput } from '@/lib/watch-catalog'

export const dynamic = 'force-dynamic'
const NO_STORE = { 'Cache-Control': 'private, no-store' }

export async function GET() {
  const sub = await getCurrentSubscriber()
  if (!sub) return NextResponse.json({ signedIn: false }, { status: 401, headers: NO_STORE })
  const [rules, email] = await Promise.all([listRules(sub.id), getEmailFrequency(sub.id)])
  if (rules === null) return NextResponse.json({ error: 'Could not read your rules' }, { status: 500, headers: NO_STORE })
  return NextResponse.json({ rules, email }, { headers: NO_STORE })
}

export async function POST(req: Request) {
  const sub = await getCurrentSubscriber()
  if (!sub) return NextResponse.json({ signedIn: false }, { status: 401, headers: NO_STORE })
  const body = await req.json().catch(() => null) as (Partial<WatchRuleInput> & { source?: string }) | null
  if (!body || !body.scope || !body.signal) return NextResponse.json({ error: 'Missing rule' }, { status: 400, headers: NO_STORE })
  const input: WatchRuleInput = {
    scope: body.scope, signal: body.signal, pitchType: body.pitchType ?? null, param: body.param ?? null, delivery: body.delivery ?? 'bell',
    playerId: body.playerId ?? null, playerName: body.playerName ?? null,
  }
  const res = await createRule(sub.id, await isProViewer(), input, body.source === 'starter' ? 'starter' : 'user')
  if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.status, headers: NO_STORE })
  return NextResponse.json({ rule: res.rule }, { status: 201, headers: NO_STORE })
}
