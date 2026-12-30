// src/app/api/me/cards/route.ts
//
// Signed-in member's Card PC Vault (list, log holding, remove holding).
// Private, never cached. SOLE WRITER of public.me_card_vault on GCP Cloud SQL.
import { NextResponse } from 'next/server'
import { getCurrentSubscriber } from '@/lib/auth'
import { getGcpSqlPool } from '@/lib/gcp-sql'
import { ensureCardVaultTable, invalidateCardsCache, listCardHoldings, MAX_CARDS } from '@/lib/me-cards'

export const dynamic = 'force-dynamic'
const NO_STORE = { 'Cache-Control': 'private, no-store' }
const reply = (body: object, status = 200) => NextResponse.json(body, { status, headers: NO_STORE })

export async function GET() {
  const sub = await getCurrentSubscriber()
  if (!sub) return reply({ signedIn: false }, 401)
  const cards = await listCardHoldings(sub.id)
  return reply({ cards })
}

export async function POST(req: Request) {
  const sub = await getCurrentSubscriber()
  if (!sub) return reply({ signedIn: false }, 401)
  const b = (await req.json().catch(() => null)) as {
    playerId?: unknown
    playerName?: unknown
    cardSet?: unknown
    grade?: unknown
    qty?: unknown
    costBasis?: unknown
    catalyst?: unknown
    notes?: unknown
  } | null

  const playerId = Number(b?.playerId)
  const playerName = typeof b?.playerName === 'string' ? b.playerName.trim().slice(0, 80) : ''
  const cardSet = typeof b?.cardSet === 'string' ? b.cardSet.trim().slice(0, 100) : ''
  const grade = typeof b?.grade === 'string' && b.grade.trim() ? b.grade.trim().slice(0, 40) : 'Raw'
  const qty = Math.max(1, Math.min(999, Math.round(Number(b?.qty) || 1)))
  const rawCost = b?.costBasis === '' || b?.costBasis == null ? null : Number(b.costBasis)
  const costBasis = rawCost != null && Number.isFinite(rawCost) && rawCost >= 0 && rawCost <= 999999 ? Math.round(rawCost * 100) / 100 : null
  const catalyst = typeof b?.catalyst === 'string' && b.catalyst.trim() ? b.catalyst.trim().slice(0, 60) : 'Long-term hold'
  const notes = typeof b?.notes === 'string' ? b.notes.trim().slice(0, 300) : ''

  if (!Number.isInteger(playerId) || playerId <= 0 || !playerName || !cardSet) {
    return reply({ error: 'Choose a player and card set first.' }, 400)
  }

  const pool = getGcpSqlPool()
  if (!pool) return reply({ error: 'Cloud SQL is not available right now.' }, 503)

  try {
    await ensureCardVaultTable()
    const { rows } = await pool.query<{ n: number }>('SELECT count(*)::int AS n FROM public.me_card_vault WHERE subscriber_id = $1', [sub.id])
    if ((rows[0]?.n ?? 0) >= MAX_CARDS) {
      return reply({ error: `Vault limit reached (${MAX_CARDS} entries). Remove an old card first.` }, 409)
    }
    const ins = await pool.query<{ id: string | number; created_at: Date | string }>(
      `INSERT INTO public.me_card_vault (subscriber_id, player_id, player_name, card_set, grade, qty, cost_basis, catalyst, notes)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING id, created_at`,
      [sub.id, playerId, playerName, cardSet, grade, qty, costBasis, catalyst, notes],
    )
    invalidateCardsCache(sub.id)
    return reply(
      {
        card: {
          id: String(ins.rows[0].id),
          playerId,
          playerName,
          cardSet,
          grade,
          qty,
          costBasis,
          catalyst,
          notes,
          createdAt: new Date(ins.rows[0].created_at).toISOString(),
        },
      },
      201,
    )
  } catch (error) {
    console.error('[me-cards POST] DB error:', error instanceof Error ? error.message : error)
    return reply({ error: 'Could not save card holding.' }, 500)
  }
}

export async function DELETE(req: Request) {
  const sub = await getCurrentSubscriber()
  if (!sub) return reply({ signedIn: false }, 401)
  const id = Number(new URL(req.url).searchParams.get('id'))
  const pool = getGcpSqlPool()
  if (!Number.isInteger(id) || id <= 0 || !pool) return reply({ error: 'Missing card id' }, 400)
  try {
    await pool.query('DELETE FROM public.me_card_vault WHERE id = $1 AND subscriber_id = $2', [id, sub.id])
    invalidateCardsCache(sub.id)
    return reply({ ok: true })
  } catch (error) {
    console.error('[me-cards DELETE] DB error:', error instanceof Error ? error.message : error)
    return reply({ error: 'Could not remove card holding.' }, 500)
  }
}
