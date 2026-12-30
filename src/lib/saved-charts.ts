// src/lib/saved-charts.ts: trend charts a member saved to My x9Lab.
// Table public.saved_trend_charts on GCP Cloud SQL; SOLE WRITER: src/app/api/me/saved-charts/route.ts. Server only.
import { getGcpSqlPool, noteGcpSqlFailure, noteGcpSqlSuccess } from '@/lib/gcp-sql'

export const MAX_SAVED = 30
export type SavedChart = {
  id: string
  playerId: number
  playerName: string
  title: string
  href: string
  summary?: string | null
  createdAt?: string
}

const CHARTS_TTL_MS = 10 * 60_000
const gCharts = globalThis as typeof globalThis & {
  __x9SavedChartsEnsured?: boolean
  __x9SavedChartsCache?: Map<string, { rows: SavedChart[]; until: number }>
}
const CHARTS_CACHE = (gCharts.__x9SavedChartsCache ??= new Map())

export function invalidateSavedChartsCache(subscriberId: string): void {
  CHARTS_CACHE.delete(subscriberId)
}

export async function ensureSavedChartsTable(): Promise<boolean> {
  if (gCharts.__x9SavedChartsEnsured) return true
  const pool = getGcpSqlPool()
  if (!pool) return false
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS public.saved_trend_charts (
        id            BIGSERIAL PRIMARY KEY,
        subscriber_id TEXT    NOT NULL,
        player_id     INTEGER NOT NULL,
        player_name   TEXT    NOT NULL,
        title         TEXT    NOT NULL,
        config        JSONB   NOT NULL DEFAULT '{}'::jsonb,
        created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS saved_trend_charts_owner
        ON public.saved_trend_charts (subscriber_id, created_at DESC);
    `)
    noteGcpSqlSuccess()
    gCharts.__x9SavedChartsEnsured = true
    return true
  } catch (error) {
    noteGcpSqlFailure(error)
    console.error('[ensureSavedChartsTable] DB error:', error instanceof Error ? error.message : error)
    return false
  }
}

export async function listSavedCharts(subscriberId: string): Promise<SavedChart[] | null> {
  const hit = CHARTS_CACHE.get(subscriberId)
  if (hit && Date.now() < hit.until) return hit.rows
  const pool = getGcpSqlPool()
  if (!pool) return null
  const sql = `SELECT id, player_id, player_name, title, config, created_at
                 FROM public.saved_trend_charts
                WHERE subscriber_id = $1
                ORDER BY created_at DESC
                LIMIT $2`
  try {
    let rows: {
      id: string | number
      player_id: number
      player_name: string
      title: string
      config: { query?: string; path?: string; summary?: string } | null
      created_at?: Date | string
    }[]
    try {
      rows = (await pool.query(sql, [subscriberId, MAX_SAVED])).rows
    } catch (e) {
      if ((e as { code?: string })?.code === '42P01') {
        await ensureSavedChartsTable()
        rows = (await pool.query(sql, [subscriberId, MAX_SAVED])).rows
      } else {
        throw e
      }
    }
    noteGcpSqlSuccess()
    const mapped: SavedChart[] = rows.map(r => {
      const cfg = r.config ?? {}
      const basePath =
        typeof cfg.path === 'string' && cfg.path.startsWith('/mlb/lab/')
          ? cfg.path
          : `/mlb/lab/pitching-lab/${r.player_id}/trends`
      const qs = typeof cfg.query === 'string' && cfg.query ? `?${cfg.query}` : ''
      return {
        id: String(r.id),
        playerId: Number(r.player_id),
        playerName: r.player_name,
        title: r.title,
        href: `${basePath}${qs}`,
        summary: typeof cfg.summary === 'string' ? cfg.summary : null,
        createdAt: r.created_at ? new Date(r.created_at).toISOString().slice(0, 10) : undefined,
      }
    })
    CHARTS_CACHE.set(subscriberId, { rows: mapped, until: Date.now() + CHARTS_TTL_MS })
    return mapped
  } catch (error) {
    noteGcpSqlFailure(error)
    console.error('[listSavedCharts] DB error:', error instanceof Error ? error.message : error)
    return null
  }
}
