'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { useSeen } from '@/components/me/v2/seen'
import { useHeaderNotifications, type Account } from './useAccount'

const FONT = 'var(--font-redhat), system-ui, sans-serif'
const TONE = { good: 'var(--x9-good, #1D9E75)', warn: 'var(--x9-blue, #3F7CC4)', info: 'var(--x9-dk-mute2, #8A8275)' } as const
const shortDate = (d: string) =>
  new Date(`${d}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })

export default function HeaderNotificationBell({ acct }: { acct: Account }) {
  const { items, loading } = useHeaderNotifications(acct)
  const { seen, markSeen } = useSeen()
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const off = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false)
    }
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', off)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('mousedown', off)
      document.removeEventListener('keydown', esc)
    }
  }, [open])

  const unread = seen == null ? 0 : items.filter(i => !seen.includes(i.id)).length

  const toggle = () => {
    if (!open) {
      setOpen(true)
      return
    }
    if (items.length > 0) markSeen(items.map(i => i.id))
    setOpen(false)
  }

  const markAll = () => {
    if (items.length > 0) markSeen(items.map(i => i.id))
  }

  return (
    <div ref={box} style={{ position: 'relative', flexShrink: 0 }}>
      <style>{`
        .x9-bell-btn {
          position: relative;
          width: 40px;
          height: 40px;
          border-radius: 6px;
          border: 1px solid var(--x9-dk-line2, #E7E2D8);
          background: var(--x9-card, #FFFFFF);
          color: var(--x9-dk-ink3, #1A1A1A);
          cursor: pointer;
          display: grid;
          place-items: center;
          padding: 0;
        }
        @media (min-width: 1024px) {
          .x9-bell-btn { width: 36px; height: 36px; }
        }
        .x9-bell-pop {
          position: absolute;
          right: 0;
          top: 44px;
          width: 370px;
          max-height: min(440px, calc(100dvh - 80px));
          overflow-y: auto;
          z-index: 70;
          background: var(--x9-card, #FFFFFF);
          border: 1px solid var(--x9-dk-line2, #E7E2D8);
          border-radius: 6px;
          box-shadow: 0 14px 40px rgba(26, 26, 26, 0.14);
          font-family: ${FONT};
        }
        @media (max-width: 639px) {
          .x9-bell-pop {
            position: fixed;
            left: 12px;
            right: 12px;
            top: 62px;
            width: auto;
          }
        }
      `}</style>
      <button
        type="button"
        onClick={toggle}
        aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`}
        aria-expanded={open}
        aria-haspopup="dialog"
        className="x9-bell-btn"
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0" />
        </svg>
        {unread > 0 && (
          <span
            style={{
              position: 'absolute',
              top: -5,
              right: -5,
              minWidth: 17,
              height: 17,
              padding: '0 4px',
              borderRadius: 9,
              background: 'var(--x9-orange, #FF5722)',
              color: 'var(--x9-card, #FFFFFF)',
              fontSize: 10.5,
              fontWeight: 800,
              display: 'grid',
              placeItems: 'center',
              fontVariantNumeric: 'tabular-nums',
              fontFamily: FONT,
              lineHeight: 1,
            }}
          >
            {unread > 99 ? '99+' : unread}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Notifications"
          className="x9-bell-pop"
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '11px 14px', borderBottom: '1px solid var(--x9-dk-line2, #E7E2D8)' }}>
            <b style={{ fontSize: 13.5, color: 'var(--x9-dk-ink3, #1A1A1A)' }}>Notifications</b>
            {items.length > 0 && (
              <button
                type="button"
                onClick={markAll}
                style={{ background: 'none', border: 0, color: 'var(--x9-orange, #FF5722)', fontSize: 12, fontWeight: 800, cursor: 'pointer', fontFamily: FONT, padding: 0 }}
              >
                Mark all seen
              </button>
            )}
          </div>

          {loading ? (
            <p style={{ margin: 0, padding: 14, fontSize: 13, color: 'var(--x9-dk-mute2, #8A8275)' }}>Checking your follows…</p>
          ) : items.length === 0 ? (
            <div style={{ padding: '14px 14px 16px' }}>
              <p style={{ margin: 0, fontSize: 13.5, color: 'var(--x9-body, #5B5347)', lineHeight: 1.45 }}>
                Nothing new for your follows in the last 30 days.
              </p>
              <Link
                href="/me/rules"
                onClick={() => setOpen(false)}
                style={{ display: 'inline-block', marginTop: 8, fontSize: 13, fontWeight: 800, color: 'var(--x9-orange, #FF5722)', textDecoration: 'none' }}
              >
                Set up Watch Rules →
              </Link>
            </div>
          ) : (
            <div>
              {items.map(item => {
                const fresh = seen != null && !seen.includes(item.id)
                return (
                  <Link
                    key={item.id}
                    href={item.href}
                    onClick={() => {
                      markSeen([item.id])
                      setOpen(false)
                    }}
                    style={{
                      display: 'grid',
                      gridTemplateColumns: '8px minmax(0, 1fr) auto',
                      gap: 10,
                      padding: '10px 14px',
                      borderTop: '1px solid var(--x9-dk-soft2, #F1EEE6)',
                      background: fresh ? 'var(--x9-cream, #FAF8F3)' : 'transparent',
                      textDecoration: 'none',
                      color: 'var(--x9-dk-ink3, #1A1A1A)',
                    }}
                  >
                    <span style={{ width: 7, height: 7, borderRadius: 4, background: TONE[item.tone], marginTop: 6 }} />
                    <span style={{ minWidth: 0 }}>
                      <span style={{ display: 'block', fontSize: 13, fontWeight: 700, color: 'var(--x9-dk-ink3, #1A1A1A)', lineHeight: 1.35 }}>{item.title}</span>
                      <span style={{ display: 'block', fontSize: 11.5, color: 'var(--x9-dk-mute2, #8A8275)', lineHeight: 1.38, marginTop: 2 }}>{item.detail}</span>
                    </span>
                    <span style={{ fontSize: 11, color: 'var(--x9-dk-faint2, #A89E8C)', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
                      {item.date ? shortDate(item.date) : ''}
                    </span>
                  </Link>
                )
              })}
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 14px', borderTop: '1px solid var(--x9-dk-line2, #E7E2D8)', background: 'var(--x9-cream, #FAF8F3)' }}>
            <Link href="/me" onClick={() => setOpen(false)} style={{ fontSize: 12.5, fontWeight: 800, color: 'var(--x9-dk-ink3, #1A1A1A)', textDecoration: 'none' }}>
              My x9Lab →
            </Link>
            <Link href="/me/rules" onClick={() => setOpen(false)} style={{ fontSize: 12.5, fontWeight: 800, color: 'var(--x9-orange, #FF5722)', textDecoration: 'none' }}>
              Watch Rules →
            </Link>
          </div>
        </div>
      )}
    </div>
  )
}
