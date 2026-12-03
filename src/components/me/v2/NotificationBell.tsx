'use client'
// src/components/me/v2/NotificationBell.tsx: the bell in the My x9Lab v2 top bar. It lists the same real items as "Since you were last here" (form signals, results-vs-contact gaps, roster moves) and
// shows how many you have not opened yet. "Seen" comes from ./seen (this browser only, shared with the Since-you-were-last-here feed so the two agree); it does not follow you across devices until visit tracking exists. Props are plain data; nothing is invented, an empty list says so.
import { useEffect, useRef, useState } from 'react'
import { SANS } from '../ui'
import { useSeen } from './seen'

export type Notice = { id: string; tone: 'good' | 'warn' | 'info'; title: string; detail: string; date: string | null }
const TONE = { good: '#1D9E75', warn: '#3F7CC4', info: '#E0A800' } as const
const short = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })

export default function NotificationBell({ items }: { items: Notice[] }) {
  const [open, setOpen] = useState(false)
  const { seen, markSeen } = useSeen()
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const off = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false) }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', off); document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('mousedown', off); document.removeEventListener('keydown', esc) }
  }, [open])
  const unread = seen == null ? 0 : items.filter(i => !seen.includes(i.id)).length
  const toggle = () => {
    if (!open) return setOpen(true)
    markSeen(items.map(i => i.id)); setOpen(false)
  }
  const markAll = () => markSeen(items.map(i => i.id))
  return (
    <div ref={box} style={{ position: 'relative' }}>
      <button type="button" onClick={toggle} aria-label={`Notifications${unread ? `, ${unread} new` : ''}`} aria-expanded={open}
        style={{ position: 'relative', width: 42, height: 42, borderRadius: 6, border: '1px solid #e7e2d8', background: '#fff', color: '#1A1A1A', cursor: 'pointer', display: 'grid', placeItems: 'center' }}>
        <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0" /></svg>
        {unread > 0 && <span style={{ position: 'absolute', top: -6, right: -6, minWidth: 19, height: 19, padding: '0 5px', borderRadius: 10, background: '#FF5722', color: '#fff', fontSize: 11, fontWeight: 800, display: 'grid', placeItems: 'center', fontVariantNumeric: 'tabular-nums', fontFamily: SANS }}>{unread}</span>}
      </button>
      {open && (
        <div role="dialog" aria-label="Notifications" style={{ position: 'absolute', right: 0, top: 50, width: 'min(380px, 86vw)', maxHeight: 460, overflowY: 'auto', zIndex: 30, background: '#fff', border: '1px solid #e7e2d8', borderRadius: 6, boxShadow: '0 18px 50px rgba(26,26,26,.18)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 14px', borderBottom: '1px solid #e7e2d8' }}>
            <b style={{ fontSize: 14, color: '#1A1A1A', fontFamily: SANS }}>Notifications</b>
            <button type="button" onClick={markAll} style={{ background: 'none', border: 'none', color: '#FF5722', fontSize: 12.5, fontWeight: 800, cursor: 'pointer', fontFamily: SANS }}>Mark all seen</button>
          </div>
          {items.length === 0 ? <p style={{ margin: 0, padding: 14, fontSize: 13.5, color: '#8a8275' }}>Nothing new for your follows in the last 30 days.</p> : items.map(i => {
            const fresh = seen != null && !seen.includes(i.id)
            return (
              <div key={i.id} style={{ display: 'grid', gridTemplateColumns: '10px minmax(0,1fr) auto', gap: 10, padding: '11px 14px', borderTop: '1px solid #f1eee6', background: fresh ? 'rgba(255,87,34,.07)' : 'transparent' }}>
                <span style={{ width: 8, height: 8, borderRadius: 4, background: TONE[i.tone], marginTop: 6 }} />
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 13.5, fontWeight: 700, color: '#1A1A1A', lineHeight: 1.35 }}>{i.title}</div>
                  <div style={{ fontSize: 12, color: '#8a8275', lineHeight: 1.4, marginTop: 2 }}>{i.detail}</div>
                </div>
                <span style={{ fontSize: 11.5, color: '#a89e8c', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>{i.date ? short(i.date) : ''}</span>
              </div>
            )
          })}
          <p style={{ margin: 0, padding: '10px 14px', fontSize: 11, color: '#a89e8c', borderTop: '1px solid #e7e2d8' }}>Seen is remembered on this device only.</p>
        </div>
      )}
    </div>
  )
}
