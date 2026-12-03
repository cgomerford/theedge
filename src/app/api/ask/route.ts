import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { parseQuestion } from '@/lib/ask/parse'
import { answer } from '@/lib/ask/execute'
import { AskSpecSchema } from '@/lib/ask/spec'
import { log } from '@/lib/log'

// POST /api/ask: the "Ask the stats" page. Body is { question } (typed words, read by Claude into a spec) or { spec } (an edited spec: a stat added, a reading chosen,
// a filter dropped; no model call). Returns the Answer from src/lib/ask/execute.ts, or { ok: false, kind: 'unavailable' } when the question reader is down.
// Only the question path spends model money, so only that path is rate limited: RATE questions per IP per WINDOW_MS, in memory (resets on deploy, which is fine
// for a guard against a runaway loop; the per-account daily allowance in ask-lookups.ts is not applied to this page yet). Read-only; nothing is stored.

export const dynamic = 'force-dynamic'
export const maxDuration = 60

const RATE = 20, WINDOW_MS = 10 * 60_000
const hits = new Map<string, number[]>()
function allowed(ip: string): boolean {
  const now = Date.now()
  const recent = (hits.get(ip) ?? []).filter(t => now - t < WINDOW_MS)
  if (recent.length >= RATE) { hits.set(ip, recent); return false }
  hits.set(ip, [...recent, now])
  if (hits.size > 5000) for (const [k, v] of hits) if (v.every(t => now - t >= WINDOW_MS)) hits.delete(k)
  return true
}

const Body = z.object({ question: z.string().trim().min(2).max(400).optional(), spec: AskSpecSchema.optional() }).refine(b => b.question || b.spec, 'question or spec')

export async function POST(req: NextRequest) {
  let parsed: z.infer<typeof Body>
  try { parsed = Body.parse(await req.json()) }
  catch { return NextResponse.json({ ok: false, kind: 'clarify', message: 'Type a question to get started, for example “Bryce Harper vs Washington”.', howToAsk: [], suggestions: [] }, { status: 400 }) }

  let spec = parsed.spec ?? null
  if (!spec) {
    const ip = (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || 'unknown'
    if (!allowed(ip)) return NextResponse.json({ ok: false, kind: 'unavailable', message: 'That is a lot of questions in a short time. Give it a few minutes and ask again.', howToAsk: [], suggestions: [] }, { status: 429 })
    const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' })
    spec = await parseQuestion(parsed.question!, today)
    if (!spec) return NextResponse.json({ ok: false, kind: 'unavailable', message: 'The question reader is not available right now. Try again in a moment.', howToAsk: [], suggestions: [] }, { status: 503 })
  }
  try {
    return NextResponse.json(await answer(spec), { headers: { 'Cache-Control': 'private, no-store' } })
  } catch (e) {
    log.error('api/ask', 'answer failed', e instanceof Error ? e.message : e)
    return NextResponse.json({ ok: false, kind: 'unavailable', message: 'Something went wrong answering that. Try again, or rephrase it.', howToAsk: [], suggestions: [], spec }, { status: 500 })
  }
}
