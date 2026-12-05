import { createBrowserClient } from '@supabase/ssr'
import { createClient as createBaseClient } from '@supabase/supabase-js'

// Used in the browser (signup forms, client components)
// Uses the public anon key — safe to expose
export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  )
}

// Used in server-side code only (API routes, server components)
// Uses the secret service-role key — NEVER use in browser code.
// During secret-less container builds (`next build` without runtime secrets), fall back to a
// non-functional placeholder key so prerendered ISR pages fall back cleanly to empty states and
// populate on first live request instead of crashing `docker build`.
export function createAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || (
    process.env.NEXT_PHASE === 'phase-production-build' ? 'https://placeholder.invalid' : ''
  )
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || (
    process.env.NEXT_PHASE === 'phase-production-build' ? 'build-time-placeholder' : ''
  )
  return createBaseClient(url, key, { auth: { persistSession: false } })
}