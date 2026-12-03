'use client'
// src/components/me/v2/seen.ts: which updates this browser has already opened, shared by the bell and the "Since you were last here" feed so they never disagree. Kept in localStorage (a per-viewer
// convenience, wrapped in try/catch) and announced to the other component through a window event. Until visit tracking exists on the account, "seen" does not follow you across devices.
import { useCallback, useEffect, useState } from 'react'

const KEY = 'x9.me.seen', EVT = 'x9-seen-changed'
const read = (): string[] => { try { const v = JSON.parse(localStorage.getItem(KEY) ?? '[]'); return Array.isArray(v) ? v.map(String) : [] } catch { return [] } }

export function useSeen(): { seen: string[] | null; markSeen: (ids: string[]) => void } {
  const [seen, setSeen] = useState<string[] | null>(null)
  useEffect(() => {
    setSeen(read())
    const on = () => setSeen(read())
    window.addEventListener(EVT, on); window.addEventListener('storage', on)
    return () => { window.removeEventListener(EVT, on); window.removeEventListener('storage', on) }
  }, [])
  const markSeen = useCallback((ids: string[]) => {
    const all = Array.from(new Set([...read(), ...ids])).slice(-300)
    try { localStorage.setItem(KEY, JSON.stringify(all)) } catch { /* private window: it works until the page closes */ }
    setSeen(all); window.dispatchEvent(new Event(EVT))
  }, [])
  return { seen, markSeen }
}
