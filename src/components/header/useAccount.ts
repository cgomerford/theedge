'use client'

// One small client hook for the header, the MLB strips and the mobile menu: who is looking, resolved from the uncached
// /api/auth/status route so the pages around it stay static/ISR. Fetched once per page load and shared in memory.
// While loading, callers render the signed-out footprint with controls invisible (no layout shift, no wrong-state flash).
import { useEffect, useState } from 'react'
import type { HeaderNotice } from '@/app/api/me/notifications/route'

export type Account =
  | { state: 'loading' }
  | { state: 'signed-out' }
  | { state: 'free' | 'pro'; initials: string; label: string }

const ACCT_STORAGE_KEY = 'x9.account.v1'
const ACCT_TTL_MS = 10 * 60_000

let cached: Account | null = null
let inflight: Promise<Account> | null = null

function readSessionAccount(): Account | null {
  try {
    const raw = sessionStorage.getItem(ACCT_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as { at?: number; acct?: Account }
    if (typeof parsed.at === 'number' && Date.now() - parsed.at < ACCT_TTL_MS && parsed.acct && parsed.acct.state !== 'loading') {
      return parsed.acct
    }
  } catch { /* private browsing */ }
  return null
}

function writeSessionAccount(acct: Account) {
  if (acct.state === 'loading') return
  try {
    sessionStorage.setItem(ACCT_STORAGE_KEY, JSON.stringify({ at: Date.now(), acct }))
  } catch { /* private browsing */ }
}

function load(): Promise<Account> {
  if (cached) return Promise.resolve(cached)
  // Automated headless browsers/crawlers have no user session — never invoke /api/auth/status for them.
  if (typeof navigator !== 'undefined' && navigator.webdriver) {
    cached = { state: 'signed-out' }
    return Promise.resolve(cached)
  }
  const fromSession = readSessionAccount()
  if (fromSession) {
    cached = fromSession
    return Promise.resolve(fromSession)
  }
  inflight ??= fetch('/api/auth/status', { cache: 'no-store' })
    .then(r => r.json() as Promise<{ authenticated?: boolean; is_pro?: boolean; initials?: string; label?: string }>)
    .then((j): Account => (j.authenticated
      ? { state: j.is_pro ? 'pro' : 'free', initials: j.initials ?? '?', label: j.label ?? '' }
      : { state: 'signed-out' }))
    .catch((): Account => ({ state: 'signed-out' }))
    .then(a => {
      cached = a
      writeSessionAccount(a)
      inflight = null
      return a
    })
  return inflight
}

const NOTIF_STORAGE_KEY = 'x9.header.notifications.v1'
const NOTIF_TTL_MS = 5 * 60_000
let notifMem: { key: string; at: number; items: HeaderNotice[] } | null = null
let notifInflight: Promise<HeaderNotice[]> | null = null

function readSessionNotifs(key: string): HeaderNotice[] | null {
  try {
    const raw = sessionStorage.getItem(NOTIF_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as { key?: string; at?: number; items?: HeaderNotice[] }
    if (parsed.key === key && typeof parsed.at === 'number' && Date.now() - parsed.at < NOTIF_TTL_MS && Array.isArray(parsed.items)) {
      return parsed.items
    }
  } catch { /* private browsing */ }
  return null
}

function writeSessionNotifs(key: string, items: HeaderNotice[]) {
  try {
    sessionStorage.setItem(NOTIF_STORAGE_KEY, JSON.stringify({ key, at: Date.now(), items }))
  } catch { /* private browsing */ }
}

function loadNotifications(key: string): Promise<HeaderNotice[]> {
  if (notifMem && notifMem.key === key && Date.now() - notifMem.at < NOTIF_TTL_MS) {
    return Promise.resolve(notifMem.items)
  }
  const fromSession = readSessionNotifs(key)
  if (fromSession) {
    notifMem = { key, at: Date.now(), items: fromSession }
    return Promise.resolve(fromSession)
  }
  notifInflight ??= fetch('/api/me/notifications', { cache: 'no-store' })
    .then(r => (r.ok ? (r.json() as Promise<{ items?: HeaderNotice[] }>) : { items: [] }))
    .then(j => (Array.isArray(j.items) ? j.items : []))
    .catch(() => [] as HeaderNotice[])
    .then(items => {
      notifMem = { key, at: Date.now(), items }
      writeSessionNotifs(key, items)
      notifInflight = null
      return items
    })
  return notifInflight
}

/** Forget cached account and notifications (after sign in or sign out). */
export function resetAccount() {
  cached = null
  inflight = null
  notifMem = null
  notifInflight = null
  try {
    sessionStorage.removeItem(ACCT_STORAGE_KEY)
    sessionStorage.removeItem(NOTIF_STORAGE_KEY)
  } catch { /* ignore */ }
}

export function useAccount(): Account {
  const [acct, setAcct] = useState<Account>(cached ?? { state: 'loading' })
  useEffect(() => {
    let off = false
    load().then(a => { if (!off) setAcct(a) })
    return () => { off = true }
  }, [])
  return acct
}

/** Lightweight cached notifications for logged-in users in SiteHeader. Never fetches when signed out. */
export function useHeaderNotifications(acct: Account): { items: HeaderNotice[]; loading: boolean } {
  const signedIn = acct.state === 'free' || acct.state === 'pro'
  const key = signedIn ? `${acct.state}:${acct.label}` : ''
  const [items, setItems] = useState<HeaderNotice[]>(() => (signedIn && notifMem?.key === key ? notifMem.items : []))
  const [loading, setLoading] = useState(signedIn && (!notifMem || notifMem.key !== key))

  useEffect(() => {
    if (!signedIn) {
      setItems([])
      setLoading(false)
      return
    }
    let off = false
    loadNotifications(key).then(next => {
      if (!off) {
        setItems(next)
        setLoading(false)
      }
    })
    return () => { off = true }
  }, [signedIn, key])

  return { items, loading }
}
