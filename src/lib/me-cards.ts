// src/lib/me-cards.ts
//
// Card PC Vault ledger for My x9Lab V2 (/me): stores a member's baseball card holdings
// (Bowman 1st, Topps Chrome RC, Autos, graded slabs) tied to MLB/MiLB player IDs on GCP Cloud SQL.
// Table: public.me_card_vault. SOLE WRITER: src/app/api/me/cards/route.ts. Server only.
import { getGcpSqlPool, noteGcpSqlFailure, noteGcpSqlSuccess } from '@/lib/gcp-sql'

export const MAX_CARDS = 120

export type CardHolding = {
  id: string
  playerId: number
  playerName: string
  cardSet: string
  grade: string
  qty: number
  costBasis: number | null
  catalyst: string
  notes: string
  createdAt: string
}

const CARDS_TTL_MS = 10 * 60_000
const gCards = globalThis as typeof globalThis & {
  __x9CardsEnsured?: boolean
  __x9CardsCache?: Map<string, { rows: CardHolding[]; until: number }>
}
const CARDS_CACHE = (gCards.__x9CardsCache ??= new Map())

export function invalidateCardsCache(subscriberId: string): void {
  CARDS_CACHE.delete(subscriberId)
}

export async function ensureCardVaultTable(): Promise<boolean> {
  if (gCards.__x9CardsEnsured) return true
  const pool = getGcpSqlPool()
  if (!pool) return false
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS public.me_card_vault (
        id BIGSERIAL PRIMARY KEY,
        subscriber_id TEXT NOT NULL,
        player_id INTEGER NOT NULL,
        player_name TEXT NOT NULL,
        card_set TEXT NOT NULL,
        grade TEXT NOT NULL DEFAULT 'Raw',
        qty INTEGER NOT NULL DEFAULT 1,
        cost_basis NUMERIC(10, 2),
        catalyst TEXT NOT NULL DEFAULT 'Long-term hold',
        notes TEXT NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS idx_me_card_vault_sub
        ON public.me_card_vault (subscriber_id, created_at DESC);
    `)
    noteGcpSqlSuccess()
    gCards.__x9CardsEnsured = true
    return true
  } catch (error) {
    noteGcpSqlFailure(error)
    console.error('[ensureCardVaultTable] DB error:', error instanceof Error ? error.message : error)
    return false
  }
}

export async function listCardHoldings(subscriberId: string): Promise<CardHolding[]> {
  const hit = CARDS_CACHE.get(subscriberId)
  if (hit && Date.now() < hit.until) return hit.rows
  const pool = getGcpSqlPool()
  if (!pool) return []
  const selectSql = `SELECT id, player_id, player_name, card_set, grade, qty, cost_basis, catalyst, notes, created_at
         FROM public.me_card_vault
        WHERE subscriber_id = $1
        ORDER BY created_at DESC
        LIMIT $2`
  try {
    let rows: {
      id: string | number
      player_id: number | string
      player_name: string
      card_set: string
      grade: string
      qty: number | string
      cost_basis: number | string | null
      catalyst: string
      notes: string
      created_at: Date | string
    }[]
    try {
      const res = await pool.query(selectSql, [subscriberId, MAX_CARDS])
      rows = res.rows
    } catch (e) {
      if ((e as { code?: string })?.code === '42P01') {
        await ensureCardVaultTable()
        rows = (await pool.query(selectSql, [subscriberId, MAX_CARDS])).rows
      } else {
        throw e
      }
    }
    noteGcpSqlSuccess()
    const mapped = rows.map(r => ({
      id: String(r.id),
      playerId: Number(r.player_id),
      playerName: r.player_name,
      cardSet: r.card_set,
      grade: r.grade,
      qty: Math.max(1, Number(r.qty) || 1),
      costBasis: r.cost_basis == null ? null : Number(r.cost_basis),
      catalyst: r.catalyst,
      notes: r.notes ?? '',
      createdAt: new Date(r.created_at).toISOString(),
    }))
    CARDS_CACHE.set(subscriberId, { rows: mapped, until: Date.now() + CARDS_TTL_MS })
    return mapped
  } catch (error) {
    noteGcpSqlFailure(error)
    console.error('[listCardHoldings] DB error:', error instanceof Error ? error.message : error)
    return []
  }
}
