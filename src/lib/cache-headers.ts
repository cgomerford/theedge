// src/lib/cache-headers.ts
//
// CDN caching for PUBLIC API responses only: data that is identical for every visitor at a given URL.
// Never use these on a route that reads the session, a cookie, a Pro gate or anything user-specific: a CDN keys on the URL, so a cached
// Pro or signed-in answer would be served to everyone. Only 200 responses get the header (errors are never cached).
import { NextResponse } from 'next/server'

export function PUBLIC_CACHE(seconds: number): Record<string, string> {
  return { 'Cache-Control': `public, s-maxage=${seconds}, stale-while-revalidate=${seconds * 2}` }
}

/** True when the body carries nothing: null, an empty list, or an object whose every value is empty. A soft-failed answer must not be pinned in the CDN. */
function isEmptyBody(v: unknown): boolean {
  if (v == null) return true
  if (Array.isArray(v)) return v.length === 0
  if (typeof v === 'object') {
    const vals = Object.values(v as Record<string, unknown>)
    return vals.length === 0 || vals.every(x => x == null || (Array.isArray(x) && x.length === 0) || (typeof x === 'object' && !Array.isArray(x) && Object.keys(x as object).length === 0))
  }
  return false
}

/** NextResponse.json for a public 200: cached at the CDN unless the body is empty or reports an error. */
export function publicJson(body: unknown, seconds: number): NextResponse {
  const failed = isEmptyBody(body) || (typeof body === 'object' && body !== null && 'error' in (body as object))
  return NextResponse.json(body, failed ? undefined : { headers: PUBLIC_CACHE(seconds) })
}

/** Same as publicJson, but only caches when `cacheable` is true. For routes that are free for some inputs and Pro for others: pass true only on the free branch,
 *  so a Pro answer is never stored where a free visitor could be handed it. */
export function publicJsonIf(cacheable: boolean, body: unknown, seconds: number): NextResponse {
  return cacheable ? publicJson(body, seconds) : NextResponse.json(body)
}
