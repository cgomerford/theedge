// src/lib/me-notes.ts
//
// Saved analysis memos for My x9Lab (/me). Table me_analysis_notes on GCP Cloud SQL;
// SOLE WRITER: src/app/api/me/notes/route.ts. Server only.
import { getGcpSqlPool, noteGcpSqlFailure, noteGcpSqlSuccess } from '@/lib/gcp-sql'

export const MAX_NOTES = 50

export type QuotedTool = {
  kind: 'x9lab' | 'external'
  label: string
  sub: string
  href: string
  playerId?: number | null
}

export type AnalysisNote = {
  id: string
  title: string
  body: string
  playerName: string | null
  playerId: number | null
  quotes: QuotedTool[]
  updatedAt: string
}

const NOTES_TTL_MS = 10 * 60_000
const gNotes = globalThis as typeof globalThis & {
  __x9NotesEnsured?: boolean
  __x9NotesCache?: Map<string, { rows: AnalysisNote[]; until: number }>
}
const NOTES_CACHE = (gNotes.__x9NotesCache ??= new Map())

export function invalidateNotesCache(subscriberId: string): void {
  NOTES_CACHE.delete(subscriberId)
}

export async function ensureNotesTable(): Promise<boolean> {
  if (gNotes.__x9NotesEnsured) return true
  const pool = getGcpSqlPool()
  if (!pool) return false
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS public.me_analysis_notes (
        id BIGSERIAL PRIMARY KEY,
        subscriber_id TEXT NOT NULL,
        title TEXT NOT NULL,
        body TEXT NOT NULL,
        player_name TEXT,
        player_id INTEGER,
        quotes JSONB NOT NULL DEFAULT '[]'::jsonb,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS idx_me_analysis_notes_sub
        ON public.me_analysis_notes (subscriber_id, updated_at DESC);
    `)
    noteGcpSqlSuccess()
    gNotes.__x9NotesEnsured = true
    return true
  } catch (error) {
    noteGcpSqlFailure(error)
    console.error('[ensureNotesTable] DB error:', error instanceof Error ? error.message : error)
    return false
  }
}

export async function listAnalysisNotes(subscriberId: string): Promise<AnalysisNote[]> {
  const hit = NOTES_CACHE.get(subscriberId)
  if (hit && Date.now() < hit.until) return hit.rows
  const pool = getGcpSqlPool()
  if (!pool) return []
  const selectSql = `SELECT id, title, body, player_name, player_id, quotes, updated_at
         FROM public.me_analysis_notes
        WHERE subscriber_id = $1
        ORDER BY updated_at DESC
        LIMIT $2`
  try {
    let rows: {
      id: string | number
      title: string
      body: string
      player_name: string | null
      player_id: number | null
      quotes: QuotedTool[] | null
      updated_at: Date | string
    }[]
    try {
      const res = await pool.query(selectSql, [subscriberId, MAX_NOTES])
      rows = res.rows
    } catch (e) {
      // Only run CREATE TABLE DDL lazily if the table does not exist yet (42P01)
      if ((e as { code?: string })?.code === '42P01') {
        await ensureNotesTable()
        rows = (await pool.query(selectSql, [subscriberId, MAX_NOTES])).rows
      } else {
        throw e
      }
    }
    noteGcpSqlSuccess()
    const mapped = rows.map(r => ({
      id: String(r.id),
      title: r.title,
      body: r.body,
      playerName: r.player_name ?? null,
      playerId: r.player_id == null ? null : Number(r.player_id),
      quotes: Array.isArray(r.quotes) ? r.quotes : [],
      updatedAt: new Date(r.updated_at).toISOString(),
    }))
    NOTES_CACHE.set(subscriberId, { rows: mapped, until: Date.now() + NOTES_TTL_MS })
    return mapped
  } catch (error) {
    noteGcpSqlFailure(error)
    console.error('[listAnalysisNotes] DB error:', error instanceof Error ? error.message : error)
    return []
  }
}
