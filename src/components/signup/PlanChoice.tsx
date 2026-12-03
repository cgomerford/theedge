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
    padding: '12px 14px',
    background: on ? '#F4F1EA' : '#FFFFFF',
    color: '#1A1A1A',
    border: on ? '1.5px solid #1A1A1A' : '1px solid #E7E2D8',
    borderRadius: 6,
    cursor: 'pointer',
    fontSize: 15,
    fontWeight: 800,
  })
  const sub = (on: boolean): React.CSSProperties => ({
    display: 'block',
    marginTop: 2,
    fontSize: 12.5,
    fontWeight: 600,
    color: on ? '#4A4339' : '#78716C',
  })

  return (
    <div>
      {proAvailable && (
        <div role="radiogroup" aria-label="Choose your account" style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 10, marginBottom: 14 }}>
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
        <div style={{ marginBottom: 14 }}>
          <div role="radiogroup" aria-label="Billing period" style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {offer.year && (
              <button type="button" role="radio" aria-checked={interval === 'year'} onClick={() => setIntervalState('year')} style={{ ...card(interval === 'year'), fontSize: 14, padding: '9px 13px' }}>
                Yearly, {offer.year}
              </button>
            )}
            {offer.month && (
              <button type="button" role="radio" aria-checked={interval === 'month'} onClick={() => setIntervalState('month')} style={{ ...card(interval === 'month'), fontSize: 14, padding: '9px 13px' }}>
                Monthly, {offer.month}
              </button>
            )}
          </div>
          <p style={{ margin: '8px 0 0', fontSize: 12.5, color: '#78716C', lineHeight: 1.45 }}>
            We email you a sign-in link; opening it launches secure checkout. Leave checkout anytime and you still keep a free account.
          </p>
        </div>
      )}
      <EmailSignupForm source={source} returnTo={plan === 'pro' ? proStartPath(interval, refCode) : returnTo} extra={extra} buttonLabel={plan === 'pro' ? 'Email me my Pro sign-in link' : undefined} />
    </div>
  )
}
