'use client'

import { useState } from 'react'
import EmailSignupForm from './EmailSignupForm'
import { proStartPath } from '@/lib/referral'

// "Free account" or "Pro account" in front of the normal email form. Both use the SAME magic-link signup. Choosing Pro only changes where
// the emailed link lands afterwards (/pricing/start, which opens Stripe checkout). Prices come from the server (what checkout charges now).
type Offer = { year: string | null; month: string | null }

export default function PlanChoice({ source, returnTo, extra, initialPlan, initialInterval, offer, refCode }: {
  source: string; returnTo?: string; extra?: Record<string, string | undefined>
  initialPlan: 'free' | 'pro'; initialInterval: 'year' | 'month'; offer: Offer
  /** a referral code to carry inside the emailed link, so it survives the link being opened in another browser */
  refCode?: string | null
}) {
  const proAvailable = !!(offer.year || offer.month)
  const [plan, setPlan] = useState<'free' | 'pro'>(proAvailable ? initialPlan : 'free')
  const [interval, setIntervalState] = useState<'year' | 'month'>(initialInterval === 'month' && offer.month ? 'month' : offer.year ? 'year' : 'month')

  const card = (on: boolean): React.CSSProperties => ({
    textAlign: 'left',
    minHeight: 56,
    padding: '12px 14px',
    background: on ? '#FFF4EF' : '#FFFFFF',
    color: '#231F1B',
    border: on ? '1px solid #FF5722' : '1px solid #ECE8E0',
    borderRadius: 6,
    cursor: 'pointer',
    fontSize: 14,
    fontWeight: 800,
  })
  const sub = (on: boolean): React.CSSProperties => ({
    display: 'block',
    marginTop: 2,
    fontSize: 12,
    fontWeight: 600,
    color: on ? '#C83B0E' : '#7B7266',
  })

  return (
    <div>
      {proAvailable && (
        <div role="radiogroup" aria-label="Choose your account" style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8, marginBottom: 16 }}>
          <button type="button" role="radio" aria-checked={plan === 'free'} onClick={() => setPlan('free')} style={card(plan === 'free')}>
            Free account
            <span style={sub(plan === 'free')}>No card needed</span>
          </button>
          <button type="button" role="radio" aria-checked={plan === 'pro'} onClick={() => setPlan('pro')} style={card(plan === 'pro')}>
            Pro account
            <span style={sub(plan === 'pro')}>Straight to checkout</span>
          </button>
        </div>
      )}
      {plan === 'pro' && (
        <div style={{ marginBottom: 16, padding: 12, background: '#FAF8F3', border: '1px solid #ECE8E0', borderRadius: 6 }}>
          <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.14em', textTransform: 'uppercase', color: '#7B7266', marginBottom: 8 }}>
            Billing period
          </div>
          <div role="radiogroup" aria-label="Billing period" style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8 }}>
            {offer.year && (
              <button type="button" role="radio" aria-checked={interval === 'year'} onClick={() => setIntervalState('year')} style={{ ...card(interval === 'year'), minHeight: 44, padding: '10px 12px' }}>
                Yearly · {offer.year}
              </button>
            )}
            {offer.month && (
              <button type="button" role="radio" aria-checked={interval === 'month'} onClick={() => setIntervalState('month')} style={{ ...card(interval === 'month'), minHeight: 44, padding: '10px 12px' }}>
                Monthly · {offer.month}
              </button>
            )}
          </div>
          <p style={{ margin: '8px 0 0', fontSize: 12, color: '#7B7266', lineHeight: 1.5 }}>
            Opening your emailed sign-in link launches secure Stripe checkout. Leave checkout anytime and you still keep a free account.
          </p>
        </div>
      )}
      <EmailSignupForm source={source} returnTo={plan === 'pro' ? proStartPath(interval, refCode) : returnTo} extra={extra} buttonLabel={plan === 'pro' ? 'Email my Pro sign-in link' : undefined} />
    </div>
  )
}
