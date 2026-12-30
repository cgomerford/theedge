'use client'

// src/components/lab-profile/ViewSlider.tsx
//
// The Old / New switch for the lab Profile tabs. The choice is remembered in this browser, so opening another tab and coming back keeps the same set of tabs.
import Link from 'next/link'
import { useSyncExternalStore } from 'react'
import { C, SANS } from '@/components/team/ui'

const KEY = 'x9-lab-profile-view', EV = 'x9-lab-profile-view'
const read = () => { try { return localStorage.getItem(KEY) === 'new' } catch { return false } }
const subscribe = (f: () => void) => { window.addEventListener(EV, f); window.addEventListener('storage', f); return () => { window.removeEventListener(EV, f); window.removeEventListener('storage', f) } }
const save = (v: 'old' | 'new') => { try { localStorage.setItem(KEY, v) } catch { /* private window: the switch still works for this page */ } window.dispatchEvent(new Event(EV)) }

/** True on the new tabs, or when the reader last chose New. */
export function useNewProfile(onNewTab: boolean, available: boolean): boolean {
  const stored = useSyncExternalStore(subscribe, read, () => false)
  return available && (onNewTab || stored)
}

export default function ViewSlider({ base, isNew, compact }: { base: string; isNew: boolean; compact?: boolean /* no caption or margin: it is one of the header's buttons */ }) {
  const seg = (on: boolean): React.CSSProperties => ({ minHeight: 44, minWidth: compact ? 48 : 72, padding: compact ? '0 10px' : '0 16px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', borderRadius: 6, fontSize: 13, fontWeight: 800, textDecoration: 'none', background: on ? C.orangeTint : 'transparent', color: on ? C.orangeText : C.mute })
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: compact ? 0 : 16, fontFamily: SANS, fontSize: 13, fontWeight: 700, color: C.mute }}>
      {!compact && <span>Profile layout</span>}
      <div role="group" aria-label="Profile layout" style={{ display: 'inline-flex', gap: 2, padding: 2, border: `1px solid ${C.lineStrong}`, borderRadius: 6, background: C.card }}>
        <Link href={base} scroll={false} onClick={() => save('old')} aria-current={!isNew ? 'true' : undefined} style={seg(!isNew)}>Old</Link>
        <Link href={`${base}/profile`} scroll={false} onClick={() => save('new')} aria-current={isNew ? 'true' : undefined} style={seg(isNew)}>New</Link>
      </div>
    </div>
  )
}
