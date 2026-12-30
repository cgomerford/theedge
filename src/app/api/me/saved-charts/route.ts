// src/app/api/me/saved-charts/route.ts: the signed-in person's saved trend charts (list, save, remove).
// Private, never cached. Signed out -> 401. SOLE WRITER of public.saved_trend_charts (Cloud SQL).
import { NextResponse } from 'next/server'
import { getCurrentSubscriber } from '@/lib/auth'
import { getGcpSqlPool } from '@/lib/gcp-sql'
import { invalidateSavantCachePrefix } from '@/lib/savant-cache'
import { MAX_SAVED, ensureSavedChartsTable, invalidateSavedChartsCache, listSavedCharts } from '@/lib/saved-charts'

export const dynamic = 'force-dynamic'
const NO_STORE = { 'Cache-Control': 'private, no-store' }
const reply = (body: object, status = 200) => NextResponse.json(body, { status, headers: NO_STORE })

export async function GET() {
  const sub = await getCurrentSubscriber()
  if (!sub) return reply({ signedIn: false, error: 'Please sign in to view saved charts.' }, 401)
  const charts = await listSavedCharts(sub.id)
  return charts ? reply({ charts }) : reply({ error: 'Could not read your saved charts' }, 500)
}

export async function POST(req: Request) {
  const sub = await getCurrentSubscriber()
  if (!sub) return reply({ signedIn: false, error: 'Please sign in to save charts to My x9Lab.' }, 401)
  const b = (await req.json().catch(() => null)) as {
    playerId?: unknown
    playerName?: unknown
    title?: unknown
    query?: unknown
    path?: unknown
    summary?: unknown
  } | null
  const playerId = Number(b?.playerId)
  const { playerName, title, query, path, summary } = b ?? {}
  if (
    !Number.isInteger(playerId) ||
    playerId <= 0 ||
    typeof playerName !== 'string' ||
    typeof title !== 'string' ||
    typeof query !== 'string' ||
    !playerName.trim() ||
    !title.trim() ||
    playerName.length > 80 ||
    title.length > 180 ||
    query.length > 400 ||
    !/^[\w=&%.,+-]*$/.test(query)
  ) {
    return reply({ error: 'Missing or invalid chart' }, 400)
  }

  const safePath =
    typeof path === 'string' && path.startsWith('/mlb/lab/') && path.length <= 160 ? path : undefined
  const safeSummary =
    typeof summary === 'string' && summary.trim() ? summary.trim().slice(0, 160) : undefined

  const pool = getGcpSqlPool()
  if (!pool) return reply({ error: 'Saving is not available right now' }, 503)

  const runSave = async () => {
    // Deduplicate identical chart saves for the same user
    const existing = await pool.query(
      `SELECT id FROM public.saved_trend_charts
        WHERE subscriber_id = $1 AND player_id = $2 AND title = $3 AND config->>'query' = $4
        LIMIT 1`,
      [sub.id, playerId, title.trim(), query],
    )
    if (existing.rows.length > 0) {
      return reply({ id: String(existing.rows[0].id), existing: true }, 200)
    }

    const { rows } = await pool.query(
      'SELECT count(*)::int AS n FROM public.saved_trend_charts WHERE subscriber_id = $1',
      [sub.id],
    )
    if (rows[0].n >= MAX_SAVED) {
      return reply({ error: `You have ${MAX_SAVED} saved charts. Remove one on My x9Lab first.` }, 409)
    }
    const config = { query, ...(safePath ? { path: safePath } : {}), ...(safeSummary ? { summary: safeSummary } : {}) }
    const ins = await pool.query(
      `INSERT INTO public.saved_trend_charts (subscriber_id, player_id, player_name, title, config)
       VALUES ($1, $2, $3, $4, $5::jsonb) RETURNING id`,
      [sub.id, playerId, playerName.trim(), title.trim(), JSON.stringify(config)],
    )
    invalidateSavedChartsCache(sub.id)
    invalidateSavantCachePrefix(`me:bundle:v5:${sub.id}:`)
    return reply({ id: String(ins.rows[0].id) }, 201)
  }

  try {
    return await runSave()
  } catch (error) {
    if ((error as { code?: string })?.code === '42P01') {
      const ok = await ensureSavedChartsTable()
      if (ok) {
        try {
          return await runSave()
        } catch (retryErr) {
          console.error('[saved-charts POST retry] DB error:', retryErr instanceof Error ? retryErr.message : retryErr)
        }
      }
    }
    console.error('[saved-charts POST] DB error:', error instanceof Error ? error.message : error)
    return reply({ error: 'Could not save this chart' }, 500)
  }
}

export async function DELETE(req: Request) {
  const sub = await getCurrentSubscriber()
  if (!sub) return reply({ signedIn: false, error: 'Please sign in first.' }, 401)
  const id = Number(new URL(req.url).searchParams.get('id'))
  const pool = getGcpSqlPool()
  if (!Number.isInteger(id) || id <= 0 || !pool) return reply({ error: 'Missing chart' }, 400)
  try {
    await pool.query('DELETE FROM public.saved_trend_charts WHERE id = $1 AND subscriber_id = $2', [id, sub.id])
    invalidateSavedChartsCache(sub.id)
    invalidateSavantCachePrefix(`me:bundle:v5:${sub.id}:`)
    return reply({ ok: true })
  } catch (error) {
    console.error('[saved-charts DELETE] DB error:', error instanceof Error ? error.message : error)
    return reply({ error: 'Could not remove it' }, 500)
  }
}
