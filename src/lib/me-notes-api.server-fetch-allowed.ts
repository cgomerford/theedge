// src/lib/me-notes-api.server-fetch-allowed.ts
//
// Client-side helper for /api/me/notes mutations (create and delete analysis memos).
// Kept in a dedicated API helper module matching rules-api.server-fetch-allowed.ts.
import type { AnalysisNote, QuotedTool } from '@/lib/me-notes'

export async function createAnalysisNote(payload: {
  title: string
  body: string
  playerName: string | null
  playerId: number | null
  quotes: QuotedTool[]
}): Promise<{ note?: AnalysisNote; error?: string }> {
  try {
    const res = await fetch('/api/me/notes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
    const json = (await res.json().catch(() => null)) as { note?: AnalysisNote; error?: string } | null
    if (!res.ok || !json?.note) return { error: json?.error ?? 'Could not save right now.' }
    return { note: json.note }
  } catch {
    return { error: 'Network error while saving note.' }
  }
}

export async function removeAnalysisNote(id: string): Promise<boolean> {
  const res = await fetch(`/api/me/notes?id=${encodeURIComponent(id)}`, { method: 'DELETE' }).catch(() => null)
  return Boolean(res?.ok)
}
