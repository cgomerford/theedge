import { cache } from 'react'
import { getDevView } from '@/lib/dev-view'
import { createAdminClient } from '@/lib/supabase'
import { cookies } from 'next/headers'
import crypto from 'crypto'
import type { Attribution } from '@/lib/attribution'
import { log } from '@/lib/log'

const SESSION_COOKIE_NAME = 'edge_session'
const SESSION_DURATION_DAYS = 30
const LOGIN_LINK_DURATION_MIN = 30

export type AuthSubscriber = {
  id: string
  email: string
  teams: string[]
  primary_team: string | null
  preferences_token: string
  is_pro: boolean
  role: 'user' | 'admin'
}

// Create a one-time login token for a verified email
// `createIfMissing` is true only for /signup: a new address gets a subscriber row (source saved on it) and
// may use the link even though it is not verified yet. Clicking the link is what verifies it (see consumeLoginLink).
// /login passes false, so it only ever signs in people who already have a verified account.
export async function createLoginLink(
  email: string,
  attribution: Attribution = {},
  opts: { createIfMissing?: boolean } = {},
): Promise<string | null> {
  const supa = createAdminClient()
  const address = email.toLowerCase().trim()

  const { data: sub } = await supa
    .from('subscribers')
    .select('id, email_verified, source')
    .eq('email', address)
    .maybeSingle()

  if (!sub && opts.createIfMissing) {
    const { error: insertError } = await supa.from('subscribers').insert({
      email: address,
      source: attribution.source ?? 'signup',
      fan_type: 'casual',
      email_verified: false,
      preferences_token: crypto.randomUUID().replace(/-/g, ''),
    })
    if (insertError) {
      log.error('createLoginLink', 'subscriber insert error', insertError.message)
      return null
    }
  } else if (!sub || (!sub.email_verified && !opts.createIfMissing)) {
    return null
  }

  // Generate token
  const token = crypto.randomBytes(32).toString('hex')
  const expiresAt = new Date(Date.now() + LOGIN_LINK_DURATION_MIN * 60 * 1000)

  const base = {
    email: email.toLowerCase().trim(),
    token,
    expires_at: expiresAt.toISOString(),
  }

  let { error } = await supa.from('login_links').insert({ ...base, ...attribution })

  // If the attribution migration isn't applied yet, don't lock everyone out of signing in: log it and retry plain.
  if (error && Object.keys(attribution).length > 0) {
    log.error('createLoginLink', 'attribution insert failed, retrying without it', error.message)
    ;({ error } = await supa.from('login_links').insert(base))
  }

  if (error) {
    log.error('createLoginLink', 'Supabase error', error.message)
    return null
  }

  return token
}

// Consume a login link token, return subscriber if valid
export async function consumeLoginLink(
  token: string,
): Promise<(AuthSubscriber & { return_to: string | null }) | null> {
  const supa = createAdminClient()

  const { data: link } = await supa
    .from('login_links')
    .select('*')
    .eq('token', token)
    .single()

  if (!link) return null

  // Already used?
  if (link.used_at) return null

  // Expired?
  if (new Date(link.expires_at) < new Date()) return null

  // Run the three DB calls in parallel instead of three sequential round-trips
  const [, verifyRes, subRes] = await Promise.all([
    supa.from('login_links').update({ used_at: new Date().toISOString() }).eq('id', link.id),
    supa.from('subscribers').update({ email_verified: true }).eq('email', link.email),
    supa.from('subscribers').select('id, email, teams, primary_team, preferences_token, is_pro, role').eq('email', link.email).single(),
  ])
  if (verifyRes.error) log.error('consumeLoginLink', 'verify update error', verifyRes.error.message)
  const sub = subRes.data

  if (!sub) return null

  return {
    id: sub.id,
    email: sub.email,
    teams: (sub.teams ?? []) as string[],
    primary_team: sub.primary_team ?? null,
    preferences_token: sub.preferences_token ?? '',
    is_pro: sub.is_pro ?? false,
    role: (sub.role ?? 'user') as 'user' | 'admin',
    return_to: (link.return_to as string | null) ?? null,
  }
}

// Create a session for a subscriber, set cookie
export async function createSession(subscriberId: string): Promise<string> {
  const supa = createAdminClient()
  const token = crypto.randomBytes(32).toString('hex')
  const expiresAt = new Date(Date.now() + SESSION_DURATION_DAYS * 24 * 60 * 60 * 1000)

  await supa.from('sessions').insert({
    subscriber_id: subscriberId,
    token,
    expires_at: expiresAt.toISOString(),
  })

  // Set cookie
  const cookieStore = await cookies()
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: SESSION_DURATION_DAYS * 24 * 60 * 60,
    path: '/',
  })

  return token
}

// Get current session's subscriber, or null. Wrapped in React cache() so repeated
// calls within the same server render or route handler only hit Supabase once.
// Under `next dev` only, the DevViewSwitcher cookie can force the signed out / signed in / Pro view (lib/dev-view.ts).
export const getCurrentSubscriber = cache(async (): Promise<AuthSubscriber | null> => {
  const real = await readSession()
  const view = await getDevView()
  if (!view) return real
  if (view === 'out') return null
  const base: AuthSubscriber = real ?? (await devViewerRow()) ?? { id: '00000000-0000-0000-0000-000000000000', email: 'dev@localhost', teams: [], primary_team: null, preferences_token: '', is_pro: false, role: 'user' }
  // Local "view as" only: a demo follow of the Phillies when the account follows no team, so the team panels on My x9Lab and the /mlb hub have something to show (same idea as the demo player follows in src/lib/follows.ts).
  const teams = base.teams.length === 0 ? ['phillies'] : base.teams
  return { ...base, teams, is_pro: view === 'pro' }
})

// LOCAL DEV ONLY (reached only when the DevViewSwitcher has set a "view as" cookie, which exists only under `next dev`): with DEV_VIEWER_EMAIL=<an email already in subscribers> in .env.local, the signed in / Pro
// views act as that real subscriber row instead of the fake one, so what you do locally (views for "Jump back in", follows) is stored in Supabase under that account and can be seen working. Pro / free still
// follows the toolbar, and the role is kept at 'user' so admin pages do not open. No row for that email: the fake viewer is used and nothing is stored. Never read on a deployed build.
let devViewerCache: Promise<AuthSubscriber | null> | null = null
function devViewerRow(): Promise<AuthSubscriber | null> {
  const email = process.env.DEV_VIEWER_EMAIL?.trim().toLowerCase()
  if (!email) return Promise.resolve(null)
  devViewerCache ??= (async () => {
    const { data, error } = await createAdminClient().from('subscribers').select('id, email, teams, primary_team, preferences_token, is_pro').eq('email', email).limit(1)
    const r = (data ?? [])[0] as { id: string; email: string; teams: string[] | null; primary_team: string | null; preferences_token: string | null; is_pro: boolean } | undefined
    if (error || !r) { console.error('[devViewerRow] no subscriber row for DEV_VIEWER_EMAIL; using the fake dev viewer', error?.message ?? ''); return null }
    return { id: r.id, email: r.email, teams: r.teams ?? [], primary_team: r.primary_team, preferences_token: r.preferences_token ?? '', is_pro: false, role: 'user' as const }
  })()
  return devViewerCache
}

// In-process session cache (5 min, persisted on globalThis across HMR/chunks)
// so navigating between /me and /me/* Deep Labs does not incur a remote DB round-trip
// on every click. Cleared immediately on logout().
const SESSION_CACHE_MS = 5 * 60_000
const gAuth = globalThis as typeof globalThis & {
  __x9SessionCache?: Map<string, { sub: AuthSubscriber; until: number }>
}
const SESSION_CACHE = (gAuth.__x9SessionCache ??= new Map<string, { sub: AuthSubscriber; until: number }>())

async function readSession(): Promise<AuthSubscriber | null> {
  const cookieStore = await cookies()
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value

  if (!token) return null

  const cached = SESSION_CACHE.get(token)
  if (cached && Date.now() < cached.until) return cached.sub

  const supa = createAdminClient()

  const { data: session } = await supa
    .from('sessions')
    .select('id, expires_at, last_used_at, subscribers(id, email, teams, primary_team, preferences_token, is_pro, role)')
    .eq('token', token)
    .single()

  if (!session) {
    SESSION_CACHE.delete(token)
    return null
  }

  // Expired?
  if (new Date(session.expires_at) < new Date()) {
    SESSION_CACHE.delete(token)
    return null
  }

  // Update last_used at most once per hour — avoids a DB write on every single request
  const lastUsedMs = session.last_used_at ? new Date(session.last_used_at).getTime() : 0
  if (!Number.isFinite(lastUsedMs) || Date.now() - lastUsedMs > 60 * 60 * 1000) {
    supa
      .from('sessions')
      .update({ last_used_at: new Date().toISOString() })
      .eq('id', session.id)
      .then(() => {}, () => {})
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const sub = (session.subscribers as any)
  if (!sub) return null

  const resolved: AuthSubscriber = {
    id: sub.id,
    email: sub.email,
    teams: (sub.teams ?? []) as string[],
    primary_team: sub.primary_team ?? null,
    preferences_token: sub.preferences_token ?? '',
    is_pro: sub.is_pro ?? false,
    role: (sub.role ?? 'user') as 'user' | 'admin',
  }
  if (SESSION_CACHE.size > 200) {
    const oldest = SESSION_CACHE.keys().next().value
    if (oldest) SESSION_CACHE.delete(oldest)
  }
  SESSION_CACHE.set(token, { sub: resolved, until: Date.now() + SESSION_CACHE_MS })
  return resolved
}

// Destroy current session
export async function logout(): Promise<void> {
  const cookieStore = await cookies()
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value

  if (token) {
    SESSION_CACHE.delete(token)
    const supa = createAdminClient()
    await supa.from('sessions').delete().eq('token', token)
  }

  cookieStore.delete(SESSION_COOKIE_NAME)
}