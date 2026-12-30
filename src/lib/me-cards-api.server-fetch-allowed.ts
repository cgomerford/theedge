// src/lib/me-cards-api.server-fetch-allowed.ts
//
// Client helper for /api/me/cards mutations (log and remove baseball card holdings).
import type { CardHolding } from '@/lib/me-cards'

export async function createCardHolding(payload: {
  playerId: number
  playerName: string
  cardSet: string
  grade: string
  qty: number
  costBasis: number | null
  catalyst: string
  notes: string
}): Promise<{ card?: CardHolding; error?: string }> {
  try {
    const res = await fetch('/api/me/cards', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
    const json = (await res.json().catch(() => null)) as { card?: CardHolding; error?: string } | null
    if (!res.ok || !json?.card) return { error: json?.error ?? 'Could not save card holding.' }
    return { card: json.card }
  } catch {
    return { error: 'Network error while saving card.' }
  }
}

export async function removeCardHolding(id: string): Promise<boolean> {
  const res = await fetch(`/api/me/cards?id=${encodeURIComponent(id)}`, { method: 'DELETE' }).catch(() => null)
  return Boolean(res?.ok)
}
