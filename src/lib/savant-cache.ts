// src/lib/savant-cache.ts
//
// Cache-aside layer for expensive per-player/per-team Savant Statcast CSV
// pulls that exceed Next's fetch Data Cache 2MB-per-item ceiling.
// Stores gzip-compressed parsed JSON in GCP Cloud SQL (`public.savant_cache_gcp`,
// see scripts/sql/create_savant_cache_gcp.sql) with a 200-entry in-process LRU
// cache and inflight promise deduplication. Falls back to legacy Supabase only
// when no GCP Cloud SQL connection string is configured.

import { gunzipSync, gzipSync } from 'node:zlib'
import { getGcpSqlPool } from '@/lib/gcp-sql'
import { createAdminClient } from '@/lib/supabase'
import { log } from '@/lib/log'

const MEM_MAX = 200
const MEM_CACHE = new Map<string, { payload: unknown; expiresAt: number }>()
const INFLIGHT = new Map<string, Promise<unknown>>()

function memGet<T>(key: string): { hit: true; value: T } | { hit: false } {
  const entry = MEM_CACHE.get(key)
  if (!entry) return { hit: false }
  if (Date.now() >= entry.expiresAt) {
    MEM_CACHE.delete(key)
    return { hit: false }
  }
  MEM_CACHE.delete(key)
  MEM_CACHE.set(key, entry)
  return { hit: true, value: entry.payload as T }
}

function memSet(key: string, payload: unknown, ttlMs: number) {
  if (MEM_CACHE.has(key)) MEM_CACHE.delete(key)
  else if (MEM_CACHE.size >= MEM_MAX) {
    const oldest = MEM_CACHE.keys().next().value
    if (oldest !== undefined) MEM_CACHE.delete(oldest)
  }
  MEM_CACHE.set(key, { payload, expiresAt: Date.now() + ttlMs })
}

async function readDbCache<T>(cacheKey: string, ttlSeconds: number): Promise<{ hit: true; value: T; remainingMs: number } | { hit: false }> {
  const ttlMs = ttlSeconds * 1000
  const pool = getGcpSqlPool()
  if (pool) {
    try {
      const res = await pool.query<{ payload_gz: Buffer; fetched_at: Date | string }>(
        `SELECT payload_gz, fetched_at FROM public.savant_cache_gcp WHERE cache_key = $1 LIMIT 1`,
        [cacheKey],
      )
      const row = res.rows[0]
      if (row) {
        const ageMs = Date.now() - new Date(row.fetched_at).getTime()
        if (ageMs < ttlMs) {
          const parsed = JSON.parse(gunzipSync(row.payload_gz).toString('utf8')) as T
          return { hit: true, value: parsed, remainingMs: Math.max(10_000, ttlMs - ageMs) }
        }
      }
      return { hit: false }
    } catch (e) {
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
    if (ageMs < ttlMs) {
      return { hit: true, value: data.payload as T, remainingMs: Math.max(10_000, ttlMs - ageMs) }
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
    } catch (e) {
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

export async function withSavantCache<T>(
  cacheKey: string,
  ttlSeconds: number,
  fetchFn: () => Promise<T>,
): Promise<T> {
  const cached = memGet<T>(cacheKey)
  if (cached.hit) return cached.value

  const existing = INFLIGHT.get(cacheKey)
  if (existing) return existing as Promise<T>

  const work = (async (): Promise<T> => {
    const dbHit = await readDbCache<T>(cacheKey, ttlSeconds)
    if (dbHit.hit) {
      memSet(cacheKey, dbHit.value, dbHit.remainingMs)
      return dbHit.value
    }

    const fresh = await fetchFn()

    // Never cache a null/empty miss — a transient Savant failure shouldn't
    // get pinned as the answer for the whole TTL window.
    const isEmpty = fresh == null || (Array.isArray(fresh) && fresh.length === 0)
    if (!isEmpty) {
      memSet(cacheKey, fresh, ttlSeconds * 1000)
      await writeDbCache(cacheKey, fresh)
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
