// src/lib/savant-cache.ts
//
// Cache-aside layer for expensive per-player/per-team Savant Statcast CSV
// pulls that exceed Next's fetch Data Cache 2MB-per-item ceiling
// (confirmed via repeated "Failed to set Next.js data cache... items
// over 2MB can not be cached" warnings — `next: { revalidate }` on these
// fetches was always a silent no-op, so every call re-downloaded the
// full raw CSV live, with zero caching between repeat hits on the same
// player). This caches the PARSED/aggregated result instead — far
// smaller than the raw CSV — in Supabase, which is the thing Next's
// built-in cache can't hold. See scripts/sql/create_savant_fetch_cache.sql.

import { createAdminClient } from '@/lib/supabase'
import { log } from '@/lib/log'

// In-process LRU/TTL memory cache + inflight promise deduplication so warm Vercel instances
// and concurrent sections on the same request never re-read ~65 KB JSONB rows from Supabase.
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
  // Refresh LRU recency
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
    const supa = createAdminClient()

    const { data, error: readError } = await supa
      .from('savant_fetch_cache')
      .select('payload, fetched_at')
      .eq('cache_key', cacheKey)
      .maybeSingle()

    if (readError) log.error('savant-cache', `savant-cache read failed (${cacheKey})`, readError.message)

    if (data) {
      const ageMs = Date.now() - new Date(data.fetched_at).getTime()
      const ttlMs = ttlSeconds * 1000
      if (ageMs < ttlMs) {
        memSet(cacheKey, data.payload, Math.max(10_000, ttlMs - ageMs))
        return data.payload as T
      }
    }

    const fresh = await fetchFn()

    // Never cache a null/empty miss — a transient Savant failure shouldn't
    // get pinned as the answer for the whole TTL window.
    const isEmpty = fresh == null || (Array.isArray(fresh) && fresh.length === 0)
    if (!isEmpty) {
      memSet(cacheKey, fresh, ttlSeconds * 1000)
      const { error: writeError } = await supa.from('savant_fetch_cache').upsert({
        cache_key: cacheKey,
        payload: fresh as unknown as Record<string, unknown>,
        fetched_at: new Date().toISOString(),
      })
      if (writeError) log.error('savant-cache', `savant-cache write failed (${cacheKey})`, writeError.message)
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
