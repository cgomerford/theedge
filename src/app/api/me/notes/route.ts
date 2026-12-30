// src/app/api/me/notes/route.ts
//
// Signed-in member's My x9Lab analysis notebook (list, create, update, delete).
// Private, never cached. SOLE WRITER of public.me_analysis_notes on Cloud SQL.
import { NextResponse } from 'next/server'
import { getCurrentSubscriber } from '@/lib/auth'
import { getGcpSqlPool } from '@/lib/gcp-sql'
import { ensureNotesTable, invalidateNotesCache, listAnalysisNotes, MAX_NOTES, type QuotedTool } from '@/lib/me-notes'

export const dynamic = 'force-dynamic'
const NO_STORE = { 'Cache-Control': 'private, no-store' }
const reply = (body: object, status = 200) => NextResponse.json(body, { status, headers: NO_STORE })

function sanitizeHref(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  const trimmed = raw.trim()
  if (!trimmed || trimmed.length > 400) return null
  if (trimmed.startsWith('/')) return trimmed
  try {
    const u = new URL(trimmed)
    if (u.protocol === 'https:' || u.protocol === 'http:') return u.toString()
  } catch {
    return null
  }
  return null
}

function sanitizeQuotes(raw: unknown): QuotedTool[] {
  if (!Array.isArray(raw)) return []
  const out: QuotedTool[] = []
  for (const item of raw.slice(0, 8)) {
    if (!item || typeof item !== 'object') continue
    const rec = item as Record<string, unknown>
    const href = sanitizeHref(rec.href)
    const label = typeof rec.label === 'string' ? rec.label.trim().slice(0, 120) : ''
    const sub = typeof rec.sub === 'string' ? rec.sub.trim().slice(0, 160) : ''
    const kind = rec.kind === 'external' ? 'external' : 'x9lab'
    const playerId = rec.playerId != null && Number.isInteger(Number(rec.playerId)) ? Number(rec.playerId) : null
    if (!href || !label) continue
    out.push({ kind, label, sub, href, playerId })
  }
  return out
}

export async function GET() {
  const sub = await getCurrentSubscriber()
  if (!sub) return reply({ signedIn: false }, 401)
  const notes = await listAnalysisNotes(sub.id)
  return reply({ notes })
}

export async function POST(req: Request) {
  const sub = await getCurrentSubscriber()
  if (!sub) return reply({ signedIn: false }, 401)
  const b = (await req.json().catch(() => null)) as {
    title?: unknown
    body?: unknown
    playerName?: unknown
    playerId?: unknown
    quotes?: unknown
  } | null
  const title = typeof b?.title === 'string' ? b.title.trim().slice(0, 140) : ''
  const body = typeof b?.body === 'string' ? b.body.trim().slice(0, 6000) : ''
  const playerName = typeof b?.playerName === 'string' && b.playerName.trim() ? b.playerName.trim().slice(0, 80) : null
  const playerId = b?.playerId != null && Number.isInteger(Number(b.playerId)) && Number(b.playerId) > 0 ? Number(b.playerId) : null
  const quotes = sanitizeQuotes(b?.quotes)

  if (!title && !body) return reply({ error: 'Enter a headline or analysis note first.' }, 400)
  const pool = getGcpSqlPool()
  if (!pool) return reply({ error: 'Cloud SQL is not available right now.' }, 503)

  try {
    await ensureNotesTable()
    const { rows } = await pool.query<{ n: number }>('SELECT count(*)::int AS n FROM public.me_analysis_notes WHERE subscriber_id = $1', [sub.id])
    if ((rows[0]?.n ?? 0) >= MAX_NOTES) {
      return reply({ error: `You have ${MAX_NOTES} saved memos. Remove one before adding another.` }, 409)
    }
    const ins = await pool.query<{ id: string | number; updated_at: Date | string }>(
      `INSERT INTO public.me_analysis_notes (subscriber_id, title, body, player_name, player_id, quotes)
       VALUES ($1, $2, $3, $4, $5, $6::jsonb)
       RETURNING id, updated_at`,
      [sub.id, title || 'Untitled scouting note', body, playerName, playerId, JSON.stringify(quotes)],
    )
    invalidateNotesCache(sub.id)
    return reply(
      {
        note: {
          id: String(ins.rows[0].id),
          title: title || 'Untitled scouting note',
          body,
          playerName,
          playerId,
          quotes,
          updatedAt: new Date(ins.rows[0].updated_at).toISOString(),
        },
      },
      201,
    )
  } catch (error) {
    console.error('[me-notes POST] DB error:', error instanceof Error ? error.message : error)
    return reply({ error: 'Could not save your analysis note.' }, 500)
  }
}

export async function DELETE(req: Request) {
  const sub = await getCurrentSubscriber()
  if (!sub) return reply({ signedIn: false }, 401)
  const id = Number(new URL(req.url).searchParams.get('id'))
  const pool = getGcpSqlPool()
  if (!Number.isInteger(id) || id <= 0 || !pool) return reply({ error: 'Missing note id' }, 400)
  try {
    await pool.query('DELETE FROM public.me_analysis_notes WHERE id = $1 AND subscriber_id = $2', [id, sub.id])
    invalidateNotesCache(sub.id)
    return reply({ ok: true })
  } catch (error) {
    console.error('[me-notes DELETE] DB error:', error instanceof Error ? error.message : error)
    return reply({ error: 'Could not remove note.' }, 500)
  }
}
