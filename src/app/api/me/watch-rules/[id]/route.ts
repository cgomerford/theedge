// src/app/api/me/watch-rules/[id]/route.ts: change or remove one of the signed-in person's rules (on/off, delivery, pitch, number). Only the owner's rule is ever touched.
import { NextResponse } from 'next/server'
import { getCurrentSubscriber } from '@/lib/auth'
import { isProViewer } from '@/lib/require-pro'
import { deleteRule, updateRule } from '@/lib/watch-rules'

export const dynamic = 'force-dynamic'
const NO_STORE = { 'Cache-Control': 'private, no-store' }
type Ctx = { params: Promise<{ id: string }> }

export async function PATCH(req: Request, ctx: Ctx) {
  const sub = await getCurrentSubscriber()
  if (!sub) return NextResponse.json({ signedIn: false }, { status: 401, headers: NO_STORE })
  const { id } = await ctx.params
  const body = await req.json().catch(() => null) as { active?: boolean; delivery?: 'bell' | 'bell_email'; pitchType?: string | null; param?: number | null } | null
  if (!body) return NextResponse.json({ error: 'Missing change' }, { status: 400, headers: NO_STORE })
  const res = await updateRule(sub.id, await isProViewer(), id, { active: body.active, delivery: body.delivery, pitchType: body.pitchType, param: body.param })
  if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.status, headers: NO_STORE })
  return NextResponse.json({ rule: res.rule }, { headers: NO_STORE })
}

export async function DELETE(_req: Request, ctx: Ctx) {
  const sub = await getCurrentSubscriber()
  if (!sub) return NextResponse.json({ signedIn: false }, { status: 401, headers: NO_STORE })
  const { id } = await ctx.params
  const ok = await deleteRule(sub.id, id)
  return ok ? NextResponse.json({ ok: true }, { headers: NO_STORE }) : NextResponse.json({ error: 'Could not remove the rule' }, { status: 500, headers: NO_STORE })
}
