'use client'
// Client-side recent-visit memory for "Where you left off" on My x9Lab.
// Complements server viewer_recent (Supabase) so every player, lab, team, scout report,
// game, Ask query, or article a logged-in user opens appears immediately on /me.

import type { JumpBackItem } from '@/lib/mlb-hub/types'

export type RecentVisit = {
  kind: JumpBackItem['kind'] | 'team' | 'article' | 'scout'
  refId: string
  label: string
  href: string
  viewedAt: string
}

const KEY = 'x9.recent.history.v1'
const MAX = 14

export function readLocalRecent(): RecentVisit[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    if (!Array.isArray(raw)) return []
    return raw.filter(
      (x): x is RecentVisit =>
        x &&
        typeof x.href === 'string' &&
        typeof x.label === 'string' &&
        typeof x.viewedAt === 'string' &&
        typeof x.kind === 'string' &&
        typeof x.refId === 'string'
    )
  } catch {
    return []
  }
}

export function pushLocalRecent(item: Omit<RecentVisit, 'viewedAt'> & { viewedAt?: string }) {
  if (!item.href || !item.label) return
  const next: RecentVisit = {
    ...item,
    viewedAt: item.viewedAt ?? new Date().toISOString(),
  }
  try {
    const existing = readLocalRecent().filter(r => r.href !== next.href)
    const merged = [next, ...existing].slice(0, MAX)
    localStorage.setItem(KEY, JSON.stringify(merged))
  } catch {
    /* private window */
  }
}

export function clearLocalRecent() {
  try {
    localStorage.removeItem(KEY)
  } catch {
    /* ignore */
  }
}

export function mergeRecent(serverItems: JumpBackItem[], localItems: RecentVisit[], limit = 6): RecentVisit[] {
  const byHref = new Map<string, RecentVisit>()
  for (const s of serverItems) {
    byHref.set(s.href, s)
  }
  for (const l of localItems) {
    const prev = byHref.get(l.href)
    if (!prev || l.viewedAt > prev.viewedAt) {
      byHref.set(l.href, l)
    }
  }
  return Array.from(byHref.values())
    .sort((a, b) => b.viewedAt.localeCompare(a.viewedAt))
    .slice(0, limit)
}

/** Infer a clean visit entry from a pathname + document.title for logged-in navigation. Returns null for shell/auth pages. */
export function inferVisit(pathname: string, title: string): Omit<RecentVisit, 'viewedAt'> | null {
  if (!pathname || pathname === '/' || pathname === '/mlb' || pathname.startsWith('/me') || pathname.startsWith('/login') || pathname.startsWith('/signup') || pathname.startsWith('/pricing') || pathname.startsWith('/admin') || pathname.startsWith('/dev')) {
    return null
  }
  const cleanTitle = title
    .replace(/\s*[|·—-]\s*x9Lab.*$/i, '')
    .replace(/^x9Lab:\s*/i, '')
    .trim()
  if (!cleanTitle) return null

  if (pathname.startsWith('/mlb/players/') || pathname.startsWith('/mlb/player/')) {
    return { kind: 'player', refId: pathname, label: cleanTitle, href: pathname }
  }
  if (pathname.startsWith('/mlb/teams/')) {
    return { kind: 'team', refId: pathname, label: cleanTitle, href: pathname }
  }
  if (pathname.startsWith('/mlb/lab/')) {
    return { kind: 'lab', refId: pathname, label: cleanTitle, href: pathname }
  }
  if (pathname.startsWith('/mlb/scout-reports') || pathname.endsWith('/scout-report')) {
    return { kind: 'scout', refId: pathname, label: cleanTitle, href: pathname }
  }
  if (pathname.startsWith('/mlb/ask')) {
    return { kind: 'ask', refId: pathname, label: cleanTitle, href: pathname }
  }
  if (pathname.startsWith('/articles/')) {
    return { kind: 'article', refId: pathname, label: cleanTitle, href: pathname }
  }
  if (pathname.startsWith('/mlb/') && (pathname.endsWith('/postgame') || /-\d{4}-\d{2}-\d{2}/.test(pathname))) {
    return { kind: 'game', refId: pathname, label: cleanTitle, href: pathname }
  }
  return null
}
