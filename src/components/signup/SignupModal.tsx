'use client'

import Link from 'next/link'
import { useCallback, useEffect, useRef, useState } from 'react'
import EmailSignupForm from './EmailSignupForm'
import { OPEN_SIGNUP_EVENT } from './openSignup'
import { SIGNUP_BENEFITS, SIGNUP_HEADLINE, SIGNUP_KICKER, SIGNUP_SUBHEAD } from './copy'

// Centred dialog on desktop, sheet from the bottom on phones. Esc and the close button close it, Tab stays inside it,
// and focus goes back to whatever opened it. Mounted once in the root layout; open it with openSignup(source).

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select, textarea, [tabindex]:not([tabindex="-1"])'

export default function SignupModal() {
  const [source, setSource] = useState<string | null>(null)
  const dialogRef = useRef<HTMLDivElement>(null)
  const openerRef = useRef<HTMLElement | null>(null)

  const close = useCallback(() => {
    setSource(null)
    openerRef.current?.focus?.()
    openerRef.current = null
  }, [])

  useEffect(() => {
    const onOpen = (e: Event) => {
      openerRef.current = document.activeElement as HTMLElement | null
      setSource((e as CustomEvent<{ source: string }>).detail?.source ?? 'popup')
    }
    window.addEventListener(OPEN_SIGNUP_EVENT, onOpen)
    return () => window.removeEventListener(OPEN_SIGNUP_EVENT, onOpen)
  }, [])

  useEffect(() => {
    if (!source) return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    dialogRef.current?.querySelector<HTMLElement>('input[name="email"]')?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        close()
        return
      }
      if (e.key !== 'Tab' || !dialogRef.current) return
      const items = Array.from(dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE))
      if (items.length === 0) return
      const first = items[0]
      const last = items[items.length - 1]
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prevOverflow
      document.removeEventListener('keydown', onKey)
    }
  }, [source, close])

  if (!source) return null

  return (
    <div
      onMouseDown={e => { if (e.target === e.currentTarget) close() }}
      style={{ position: 'fixed', inset: 0, zIndex: 1000, background: 'rgba(35,31,27,0.48)' }}
      className="x9-modal-backdrop"
    >
      <style>{`
        .x9-modal-backdrop{display:flex;align-items:center;justify-content:center;padding:16px}
        .x9-modal{width:100%;max-width:460px;background:#FFFFFF;border:1px solid #ECE8E0;border-radius:6px;box-sizing:border-box;max-height:92vh;overflow-y:auto}
        .x9-modal-head{background:#FAF8F3;border-bottom:1px solid #ECE8E0;padding:20px 24px}
        .x9-modal-body{padding:20px 24px 24px}
        @media (max-width:767px){
          .x9-modal-backdrop{align-items:flex-end;padding:0}
          .x9-modal{max-width:none;border-radius:6px 6px 0 0;border-left:0;border-right:0;border-bottom:0}
          .x9-modal-head{padding:20px 16px}
          .x9-modal-body{padding:16px 16px 28px}
        }
      `}</style>
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="x9-signup-title" className="x9-modal">
        <div className="x9-modal-head">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
            <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.14em', textTransform: 'uppercase', color: '#FF5722' }}>{SIGNUP_KICKER}</div>
            <button
              type="button"
              onClick={close}
              aria-label="Close"
              style={{
                minWidth: 44,
                minHeight: 36,
                background: '#FFFFFF',
                border: '1px solid #ECE8E0',
                borderRadius: 6,
                padding: '6px 10px',
                fontSize: 12,
                fontWeight: 700,
                color: '#5B5347',
                cursor: 'pointer',
              }}
            >
              Close
            </button>
          </div>
          <h2 id="x9-signup-title" style={{ margin: '10px 0 6px', fontSize: 24, fontWeight: 800, lineHeight: 1.12, letterSpacing: '-0.02em', color: '#231F1B' }}>
            {SIGNUP_HEADLINE}
          </h2>
          <p style={{ margin: 0, fontSize: 14, color: '#5B5347', lineHeight: 1.5 }}>{SIGNUP_SUBHEAD}</p>
        </div>

        <div className="x9-modal-body">
          <ul style={{ margin: '0 0 16px', padding: 0, listStyle: 'none' }}>
            {SIGNUP_BENEFITS.slice(0, 3).map((b, i) => (
              <li
                key={b}
                style={{
                  padding: '8px 0',
                  borderTop: i === 0 ? 0 : '1px solid #ECE8E0',
                  fontSize: 13,
                  color: '#231F1B',
                  lineHeight: 1.45,
                }}
              >
                {b}
              </li>
            ))}
          </ul>

          <EmailSignupForm source={source} returnTo={typeof window !== 'undefined' ? window.location.pathname + window.location.search : undefined} />

          <div style={{ marginTop: 16, paddingTop: 12, borderTop: '1px solid #ECE8E0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap', fontSize: 12, color: '#7B7266' }}>
            <span>Already have an account?</span>
            <Link href="/login" onClick={close} style={{ color: '#231F1B', fontWeight: 800, textDecoration: 'underline', textUnderlineOffset: 3 }}>
              Sign in →
            </Link>
          </div>
        </div>
      </div>
    </div>
  )
}
