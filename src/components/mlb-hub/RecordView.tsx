'use client'
// src/components/mlb-hub/RecordView.tsx
//
// Remembers that this page was opened for "Where you left off" on My x9Lab and /mlb.
// Writes immediately to localStorage (for instant feedback on /me) AND posts fire-and-forget to /api/me/recent
// for signed-in accounts so recent visits also sync across devices.
import { useEffect } from 'react'
import { useAccount } from '@/components/header/useAccount'
import { pushLocalRecent } from '@/lib/recent-local'

export default function RecordView({ kind, refId, label, href }: { kind: 'player' | 'lab' | 'game' | 'ask' | 'saved_view' | 'farm_board'; refId: string; label: string; href: string }) {
  const acct = useAccount()
  const signedIn = acct.state === 'free' || acct.state === 'pro'
  useEffect(() => {
    if (!signedIn) return
    pushLocalRecent({ kind, refId, label, href })
    const key = `x9.recent.${kind}.${refId}`
    try {
      const at = Number(sessionStorage.getItem(key))
      if (at && Date.now() - at < 30 * 60_000) return
      sessionStorage.setItem(key, String(Date.now()))
    } catch { /* no storage: just send */ }
    const t = setTimeout(() => {
      fetch('/api/me/recent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind, refId, label, href }),
        keepalive: true,
        credentials: 'same-origin',
      }).catch(() => {})
    }, 1500)
    return () => clearTimeout(t)
  }, [kind, refId, label, href, signedIn])
  return null
}
