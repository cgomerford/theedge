'use client'

import { useRef, useState } from 'react'
import TurnstileWidget from '@/components/TurnstileWidget'
import { SIGNUP_BUTTON, SIGNUP_NOTE, SIGNUP_SENT } from './copy'

// Email-only signup. Posts to /api/auth/login (the existing magic-link route) and asks for JSON so the form can swap to
// "Check your email" in place. Without JavaScript the same form still works as a normal POST (the route redirects).
// The source (and utm_* / return_to when present) travels as hidden fields and is saved on the subscriber.

type Props = {
  source: string
  returnTo?: string
  extra?: Record<string, string | undefined>
  autoFocus?: boolean
  /** one row: field and button side by side, no note under it */
  compact?: boolean
  buttonLabel?: string
  placeholder?: string
}

const ERRORS: Record<string, string> = {
  'rate-limit': 'Too many attempts. Try again in a minute.',
  invalid: 'Please enter a valid email address.',
  'verify-failed': 'Browser check failed. Reload the page and try again.',
}

export default function EmailSignupForm({ source, returnTo, extra, autoFocus, compact, buttonLabel, placeholder }: Props) {
  const formRef = useRef<HTMLFormElement>(null)
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle')
  const [sentTo, setSentTo] = useState('')
  const [error, setError] = useState<string | null>(null)

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = formRef.current
    if (!form) return
    const data = new FormData(form)
    const email = String(data.get('email') ?? '').trim()
    setState('sending')
    setError(null)
    try {
      const res = await fetch('/api/auth/login', { method: 'POST', body: data, headers: { Accept: 'application/json' } })
      const json = (await res.json()) as { ok: boolean; error?: string }
      if (json.ok) {
        setSentTo(email)
        setState('sent')
      } else {
        setError(ERRORS[json.error ?? ''] ?? ERRORS.invalid)
        setState('idle')
        window.turnstile?.reset()
      }
    } catch {
      setError(ERRORS['verify-failed'])
      setState('idle')
    }
  }

  if (state === 'sent') {
    return (
      <div
        role="status"
        aria-live="polite"
        style={{
          background: '#FFF4EF',
          border: '1px solid #F2D8CC',
          borderRadius: 6,
          padding: 16,
        }}
      >
        <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.14em', textTransform: 'uppercase', color: '#C83B0E', marginBottom: 4 }}>
          Sign-in link sent
        </div>
        <div style={{ fontSize: 18, fontWeight: 800, color: '#231F1B', lineHeight: 1.2 }}>{SIGNUP_SENT}</div>
        <div style={{ marginTop: 8, fontSize: 14, fontWeight: 700, color: '#231F1B', wordBreak: 'break-all' }}>{sentTo}</div>
        <p style={{ margin: '8px 0 0', fontSize: 13, color: '#5B5347', lineHeight: 1.5 }}>
          Tap the link in your inbox to open your account. It works once and expires in 30 minutes.
        </p>
        <button
          type="button"
          onClick={() => { setState('idle'); setError(null) }}
          style={{
            marginTop: 12,
            padding: 0,
            background: 'none',
            border: 0,
            fontSize: 12,
            fontWeight: 700,
            color: '#C83B0E',
            textDecoration: 'underline',
            textUnderlineOffset: 3,
            cursor: 'pointer',
          }}
        >
          Use a different email
        </button>
      </div>
    )
  }

  return (
    <form
      ref={formRef}
      action="/api/auth/login"
      method="POST"
      onSubmit={onSubmit}
      style={compact ? { display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' } : { display: 'grid', gap: 12 }}
    >
      <input type="hidden" name="from" value="signup" />
      <input type="hidden" name="source" value={source} />
      {returnTo && <input type="hidden" name="return_to" value={returnTo} />}
      {Object.entries(extra ?? {}).map(([k, v]) => (v ? <input key={k} type="hidden" name={k} value={v} /> : null))}

      <label
        htmlFor={`email-${source}`}
        style={
          compact
            ? { position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)' }
            : { fontSize: 12, fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', color: '#7B7266' }
        }
      >
        Email address
      </label>
      <input
        id={`email-${source}`}
        name="email"
        type="email"
        required
        autoComplete="email"
        placeholder={placeholder ?? 'you@example.com'}
        autoFocus={autoFocus}
        style={{
          width: compact ? undefined : '100%',
          flex: compact ? '1 1 220px' : undefined,
          minWidth: 0,
          minHeight: 46,
          boxSizing: 'border-box',
          padding: '12px 14px',
          background: '#FAF8F3',
          border: '1px solid #E2DDD3',
          borderRadius: 6,
          fontSize: 15,
          fontWeight: 500,
          color: '#231F1B',
          outline: 'none',
        }}
      />

      <div style={compact ? { order: 3, flexBasis: '100%' } : undefined}>
        <TurnstileWidget theme="light" appearance={compact ? 'interaction-only' : 'always'} className={compact ? 'my-0' : 'my-2'} />
      </div>

      <button
        type="submit"
        disabled={state === 'sending'}
        style={{
          minHeight: 48,
          padding: '12px 20px',
          background: '#FF5722',
          color: '#FFFFFF',
          border: 0,
          borderRadius: 6,
          fontSize: 15,
          fontWeight: 800,
          letterSpacing: '0.01em',
          cursor: state === 'sending' ? 'default' : 'pointer',
          opacity: state === 'sending' ? 0.72 : 1,
        }}
      >
        {state === 'sending' ? 'Sending link...' : (buttonLabel ?? SIGNUP_BUTTON)}
      </button>

      {error && (
        <div
          role="alert"
          style={{
            padding: '10px 12px',
            background: '#FBEAE4',
            border: '1px solid #F2D8CC',
            borderRadius: 6,
            fontSize: 13,
            fontWeight: 600,
            color: '#9E3119',
          }}
        >
          {error}
        </div>
      )}
      {!compact && <p style={{ margin: 0, fontSize: 12, color: '#9A9083', lineHeight: 1.5 }}>{SIGNUP_NOTE}</p>}
    </form>
  )
}
