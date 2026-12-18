// src/lib/public-url.ts
//
// Build an absolute URL for a redirect from an API route. On Cloud Run the Next server listens on 0.0.0.0:8080 (Dockerfile HOSTNAME), so `new URL(path, req.url)`
// points the browser at that internal address. The public host arrives in the Host / X-Forwarded-Host header; fall back to SITE_URL if neither is usable.
import type { NextRequest } from 'next/server'
import { SITE_URL } from '@/lib/site'

export function publicUrl(req: NextRequest, path: string): URL {
  const host = (req.headers.get('x-forwarded-host') ?? req.headers.get('host') ?? '').split(',')[0].trim()
  const internal = !host || /^(0\.0\.0\.0|127\.0\.0\.1|\[::\]|\[::1\])(:\d+)?$/.test(host)
  if (internal && !/^localhost(:\d+)?$/.test(host)) return new URL(path, SITE_URL)
  const local = /^localhost(:\d+)?$/.test(host)
  const proto = local ? 'http' : (req.headers.get('x-forwarded-proto') ?? 'https').split(',')[0].trim()
  return new URL(path, `${proto}://${host}`)
}
