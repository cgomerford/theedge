// src/lib/savant-cache.ts
//
// Cache-aside layer for expensive per-player/per-team Savant Statcast CSV
// pulls that exceed Next's fetch Data Cache 2MB-per-item ceiling.
// Stores gzip-compressed parsed JSON in GCP Cloud SQL (`public.savant_cache_gcp`,
// see scripts/sql/create_savant_cache_gcp.sql) with a 200-entry in-process LRU
// cache and inflight promise deduplication. Falls back to legacy Supabase only
// when no GCP Cloud SQL connection string is configured.

import { gunzipSync, gzipSync } from 'node:zlib'
import { getGcpSqlPool, noteGcpSqlFailure, noteGcpSqlSuccess } from '@/lib/gcp-sql'
import { createAdminClient } from '@/lib/supabase'
import { log } from '@/lib/log'

const MEM_MAX = 300
type MemEntry = { payload: unknown; freshUntil: number; staleUntil: number }
const g = globalThis as typeof globalThis & {
  __x9SavantMem?: Map<string, MemEntry>
  __x9SavantInflight?: Map<string, Promise<unknown>>
  __x9SavantBgRefresh?: Set<string>
}
const MEM_CACHE = (g.__x9SavantMem ??= new Map<string, MemEntry>())
const INFLIGHT = (g.__x9SavantInflight ??= new Map<string, Promise<unknown>>())
const BG_REFRESH = (g.__x9SavantBgRefresh ??= new Set<string>())

function memGet<T>(key: string): { state: 'fresh' | 'stale'; value: T } | { state: 'miss' } {
  const entry = MEM_CACHE.get(key)
  if (!entry) return { state: 'miss' }
  const now = Date.now()
  if (now >= entry.staleUntil) {
    MEM_CACHE.delete(key)
    return { state: 'miss' }
  }
  MEM_CACHE.delete(key)
  MEM_CACHE.set(key, entry)
  return { state: now < entry.freshUntil ? 'fresh' : 'stale', value: entry.payload as T }
}

function memSet(key: string, payload: unknown, freshMs: number, staleMs = freshMs) {
  if (MEM_CACHE.has(key)) MEM_CACHE.delete(key)
  else if (MEM_CACHE.size >= MEM_MAX) {
    const oldest = MEM_CACHE.keys().next().value
    if (oldest !== undefined) MEM_CACHE.delete(oldest)
  }
  const now = Date.now()
  MEM_CACHE.set(key, { payload, freshUntil: now + freshMs, staleUntil: now + Math.max(freshMs, staleMs) })
}

async function readDbCache<T>(
  cacheKey: string,
  freshSeconds: number,
  staleSeconds = freshSeconds,
): Promise<{ hit: true; stale: boolean; value: T; remainingFreshMs: number; remainingStaleMs: number } | { hit: false }> {
  const freshMs = freshSeconds * 1000
  const staleMs = Math.max(freshMs, staleSeconds * 1000)
  const pool = getGcpSqlPool()
  if (pool) {
    try {
      const res = await pool.query<{ payload_gz: Buffer; fetched_at: Date | string }>(
        `SELECT payload_gz, fetched_at FROM public.savant_cache_gcp WHERE cache_key = $1 LIMIT 1`,
        [cacheKey],
      )
      noteGcpSqlSuccess()
      const row = res.rows[0]
      if (row) {
        const ageMs = Date.now() - new Date(row.fetched_at).getTime()
        if (ageMs < staleMs) {
          const parsed = JSON.parse(gunzipSync(row.payload_gz).toString('utf8')) as T
          return {
            hit: true,
            stale: ageMs >= freshMs,
            value: parsed,
            remainingFreshMs: Math.max(0, freshMs - ageMs),
            remainingStaleMs: Math.max(10_000, staleMs - ageMs),
          }
        }
      }
      return { hit: false }
    } catch (e) {
      noteGcpSqlFailure(e)
      log.error('savant-cache', `GCP read failed (${cacheKey})`, e instanceof Error ? e.message : String(e))
      return { hit: false }
    }
  }

  // Fallback when running without GCP_DATABASE_URL configured
  const supa = createAdminClient()
  const { data, error: readError } = await supa
    .from('savant_fetch_cache')
    .select('payload, fetched_at')
    .eq('cache_key', cacheKey)
    .maybeSingle()

  if (readError) log.error('savant-cache', `Supabase read failed (${cacheKey})`, readError.message)
  if (data) {
    const ageMs = Date.now() - new Date(data.fetched_at).getTime()
    if (ageMs < staleMs) {
      return {
        hit: true,
        stale: ageMs >= freshMs,
        value: data.payload as T,
        remainingFreshMs: Math.max(0, freshMs - ageMs),
        remainingStaleMs: Math.max(10_000, staleMs - ageMs),
      }
    }
  }
  return { hit: false }
}

async function writeDbCache<T>(cacheKey: string, payload: T): Promise<void> {
  const pool = getGcpSqlPool()
  if (pool) {
    try {
      const gz = gzipSync(Buffer.from(JSON.stringify(payload), 'utf8'))
      await pool.query(
        `INSERT INTO public.savant_cache_gcp (cache_key, payload_gz, fetched_at)
         VALUES ($1, $2, now())
         ON CONFLICT (cache_key) DO UPDATE SET payload_gz = EXCLUDED.payload_gz, fetched_at = now()`,
        [cacheKey, gz],
      )
      noteGcpSqlSuccess()
    } catch (e) {
      noteGcpSqlFailure(e)
      log.error('savant-cache', `GCP write failed (${cacheKey})`, e instanceof Error ? e.message : String(e))
    }
    return
  }

  const supa = createAdminClient()
  const { error: writeError } = await supa.from('savant_fetch_cache').upsert({
    cache_key: cacheKey,
    payload: payload as unknown as Record<string, unknown>,
    fetched_at: new Date().toISOString(),
  })
  if (writeError) log.error('savant-cache', `Supabase write failed (${cacheKey})`, writeError.message)
}

function scheduleBgRefresh<T>(
  cacheKey: string,
  freshSeconds: number,
  staleSeconds: number,
  fetchFn: () => Promise<T>,
) {
  if (BG_REFRESH.has(cacheKey) || INFLIGHT.has(cacheKey)) return
  BG_REFRESH.add(cacheKey)
  void (async () => {
    try {
      const fresh = await fetchFn()
      const isEmpty = fresh == null || (Array.isArray(fresh) && fresh.length === 0)
      if (!isEmpty) {
        memSet(cacheKey, fresh, freshSeconds * 1000, staleSeconds * 1000)
        await writeDbCache(cacheKey, fresh)
      }
    } catch (e) {
      log.error('savant-cache', `Background refresh failed (${cacheKey})`, e instanceof Error ? e.message : String(e))
    } finally {
      BG_REFRESH.delete(cacheKey)
    }
  })()
}

export async function withSavantCache<T>(
  cacheKey: string,
  ttlSeconds: number,
  fetchFn: () => Promise<T>,
): Promise<T> {
  const cached = memGet<T>(cacheKey)
  if (cached.state === 'fresh') return cached.value

  const existing = INFLIGHT.get(cacheKey)
  if (existing) return existing as Promise<T>

  const work = (async (): Promise<T> => {
    const dbHit = await readDbCache<T>(cacheKey, ttlSeconds, ttlSeconds)
    if (dbHit.hit && !dbHit.stale) {
      memSet(cacheKey, dbHit.value, dbHit.remainingFreshMs, dbHit.remainingStaleMs)
      return dbHit.value
    }

    const fresh = await fetchFn()

    // Never cache a null/empty miss — a transient Savant failure shouldn't
    // get pinned as the answer for the whole TTL window.
    const isEmpty = fresh == null || (Array.isArray(fresh) && fresh.length === 0)
    if (!isEmpty) {
      memSet(cacheKey, fresh, ttlSeconds * 1000, ttlSeconds * 1000)
      void writeDbCache(cacheKey, fresh)
    }

    return fresh
  })()

  INFLIGHT.set(cacheKey, work)
  try {
    return await work
  } finally {
    INFLIGHT.delete(cacheKey)
  }
}

/**
 * Stale-while-revalidate cache for interactive dashboards like /me.
 * Returns immediately from memory or Cloud SQL when within staleSeconds,
 * refreshing in the background if older than freshSeconds so signed-in renders
 * never block on external MLB Stats API bursts.
 */
export async function withStaleWhileRevalidate<T>(
  cacheKey: string,
  freshSeconds: number,
  staleSeconds: number,
  fetchFn: () => Promise<T>,
): Promise<T> {
  const cached = memGet<T>(cacheKey)
  if (cached.state === 'fresh') return cached.value
  if (cached.state === 'stale') {
    scheduleBgRefresh(cacheKey, freshSeconds, staleSeconds, fetchFn)
    return cached.value
  }

  const existing = INFLIGHT.get(cacheKey)
  if (existing) return existing as Promise<T>

  const work = (async (): Promise<T> => {
    const dbHit = await Promise.race([
      readDbCache<T>(cacheKey, freshSeconds, staleSeconds),
      new Promise<{ hit: false }>(resolve => setTimeout(() => resolve({ hit: false }), 1200)),
    ])
    if (dbHit.hit) {
      memSet(cacheKey, dbHit.value, dbHit.remainingFreshMs, dbHit.remainingStaleMs)
      if (dbHit.stale) scheduleBgRefresh(cacheKey, freshSeconds, staleSeconds, fetchFn)
      return dbHit.value
    }

    const fresh = await fetchFn()
    const isEmpty = fresh == null || (Array.isArray(fresh) && fresh.length === 0)
    if (!isEmpty) {
      memSet(cacheKey, fresh, freshSeconds * 1000, staleSeconds * 1000)
      void writeDbCache(cacheKey, fresh)
    }
    return fresh
  })()

  INFLIGHT.set(cacheKey, work)
  try {
    return await work
  } finally {
    INFLIGHT.delete(cacheKey)
  }
}

/** Evicts a key (or key prefix) from in-process RAM and best-effort deletes it from Cloud SQL cache. */
export function invalidateSavantCachePrefix(prefix: string): void {
  for (const k of MEM_CACHE.keys()) {
    if (k.startsWith(prefix)) MEM_CACHE.delete(k)
  }
  const pool = getGcpSqlPool()
  if (pool) {
    void pool
      .query(`DELETE FROM public.savant_cache_gcp WHERE cache_key LIKE $1`, [`${prefix}%`])
      .catch(e => log.error('savant-cache', `GCP invalidate failed (${prefix})`, e instanceof Error ? e.message : String(e)))
  }
}

/** Reads a stored row whatever its age and never fetches upstream: for pages that must only ever read Cloud SQL. The caller shows how recent the data is.
 *  null = no such row. Throws on a database error, so an outage is never mistaken for "no data". */
export async function readStoredCache<T>(cacheKey: string): Promise<{ value: T; fetchedAt: Date } | null> {
  const pool = getGcpSqlPool()
  if (!pool) throw new Error('[readStoredCache] Cloud SQL is not configured')
  const res = await pool.query<{ payload_gz: Buffer; fetched_at: Date | string }>(
    'SELECT payload_gz, fetched_at FROM public.savant_cache_gcp WHERE cache_key = $1 LIMIT 1', [cacheKey])
  const row = res.rows[0]
  return row ? { value: JSON.parse(gunzipSync(row.payload_gz).toString('utf8')) as T, fetchedAt: new Date(row.fetched_at) } : null
}
