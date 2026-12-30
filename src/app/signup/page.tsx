import Link from 'next/link'
import { cookies, headers } from 'next/headers'
import { redirect } from 'next/navigation'
import SiteHeader from '@/components/SiteHeader'
import PlanChoice from '@/components/signup/PlanChoice'
import { SIGNUP_BENEFITS, SIGNUP_HEADLINE, SIGNUP_KICKER, SIGNUP_SENT, SIGNUP_SUBHEAD } from '@/components/signup/copy'
import { getCurrentSubscriber } from '@/lib/auth'
import { ATTRIBUTION_KEYS, readAttribution, safeReturnPath } from '@/lib/attribution'
import { noindex } from '@/lib/seo'
import { getOffer } from '@/lib/pro-offer-server'
import { FOUNDING, FOUNDING_MONTHLY, STANDARD, STANDARD_MONTHLY, formatPrice } from '@/lib/pricing'
import { REF_COOKIE, linkRef, proStartPath } from '@/lib/referral'

type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

export const metadata = { title: 'Create account', ...noindex() }

async function refererPath(): Promise<string | undefined> {
  const h = await headers()
  const ref = h.get('referer')
  const host = h.get('host')
  if (!ref || !host) return undefined
  try {
    const u = new URL(ref)
    if (u.host !== host) return undefined
    return safeReturnPath(u.pathname + u.search)
  } catch {
    return undefined
  }
}

const ERRORS: Record<string, string> = {
  'rate-limit': 'Too many attempts. Try again in a minute.',
  invalid: 'Please enter a valid email address.',
  'verify-failed': 'Browser check failed. Reload the page and try again.',
}

const PRO_HIGHLIGHTS = [
  'Unlimited player and club follows',
  'Post-game pitch-shape drift, location and 75+ prospect alerts',
  'All 8 pitch types, 3D Plate View and Pitcher Compare across 5 levels',
  'Full Scout Reports, Hot Zone Overlays, Spray charts and unlimited Ask',
]

const STEPS = [
  { num: '01', label: 'Enter email' },
  { num: '02', label: 'Tap one-click link' },
  { num: '03', label: 'Open your MLB desk' },
]

export default async function SignupPage({ searchParams }: Props) {
  const sp = await searchParams
  const first = (k: string) => (Array.isArray(sp[k]) ? sp[k]![0] : sp[k])

  const attribution = readAttribution(first)
  const returnTo = attribution.return_to ?? (await refererPath())

  const wantsPro = first('plan') === 'pro'
  const interval = first('interval') === 'month' ? 'month' : 'year'
  const ref = linkRef(first('ref')) ?? linkRef((await cookies()).get(REF_COOKIE)?.value)
  const viewer = await getCurrentSubscriber()
  if (viewer) redirect(wantsPro && !viewer.is_pro ? proStartPath(interval, ref) : returnTo ?? '/me')
  const offers = await getOffer()
  const offer = {
    year: offers.annual.plan ? formatPrice(offers.annual.plan === 'founding' ? FOUNDING : STANDARD) : null,
    month: offers.monthly.plan ? formatPrice(offers.monthly.plan === 'founding' ? FOUNDING_MONTHLY : STANDARD_MONTHLY) : null,
  }

  const source = attribution.source ?? 'signup_page'
  const extra = Object.fromEntries(ATTRIBUTION_KEYS.filter(k => k !== 'source').map(k => [k, attribution[k]]))
  const error = first('error')
  const sent = first('sent') === '1'

  return (
    <main style={{ minHeight: '100vh', background: 'var(--x9-cream, #FFFFFF)', color: '#231F1B' }}>
      <style>{`
        .su-wrap { max-width: 1080px; margin: 0 auto; padding: 48px 24px 72px; }
        .su-grid { display: grid; grid-template-columns: minmax(0, 1.15fr) minmax(0, 440px); gap: 32px 48px; align-items: start; }
        .su-panel { background: #FFFFFF; border: 1px solid #ECE8E0; border-radius: 6px; padding: 28px; }
        .su-steps { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; margin: 24px 0 28px; padding: 14px 16px; background: #FFFFFF; border: 1px solid #ECE8E0; border-radius: 6px; }
        @media (max-width: 860px) {
          .su-wrap { padding: 24px 16px 56px; }
          .su-grid { grid-template-columns: minmax(0, 1fr); gap: 24px; }
          .su-panel { padding: 20px; }
          .su-steps { grid-template-columns: minmax(0, 1fr); gap: 8px; }
        }
      `}</style>
      <SiteHeader variant="page" />

      <div className="su-wrap">
        <div className="su-grid">
          <div>
            <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.14em', color: '#FF5722', textTransform: 'uppercase' }}>
              {SIGNUP_KICKER}
            </div>
            <h1 style={{ margin: '8px 0 12px', fontSize: 'clamp(32px, 4.4vw, 46px)', fontWeight: 800, lineHeight: 1.04, letterSpacing: '-0.025em', color: '#231F1B' }}>
              {SIGNUP_HEADLINE}
            </h1>
            <p style={{ margin: 0, fontSize: 16, color: '#5B5347', lineHeight: 1.5, maxWidth: 520 }}>
              {SIGNUP_SUBHEAD}
            </p>

            <div className="su-steps">
              {STEPS.map(step => (
                <div key={step.num} style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
                  <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.1em', color: '#FF5722', fontVariantNumeric: 'tabular-nums' }}>
                    {step.num}
                  </span>
                  <span style={{ fontSize: 13, fontWeight: 700, color: '#231F1B' }}>
                    {step.label}
                  </span>
                </div>
              ))}
            </div>

            <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.14em', textTransform: 'uppercase', color: '#7B7266', marginBottom: 8 }}>
              Included in every free account
            </div>
            <ul style={{ margin: 0, padding: 0, listStyle: 'none' }}>
              {SIGNUP_BENEFITS.map(b => (
                <li key={b} style={{ padding: '12px 0', borderTop: '1px solid #ECE8E0', fontSize: 14, color: '#231F1B', lineHeight: 1.5 }}>
                  {b}
                </li>
              ))}
            </ul>

            <div style={{ marginTop: 24, padding: 20, background: '#FFFFFF', border: '1px solid #ECE8E0', borderRadius: 6 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12, flexWrap: 'wrap', marginBottom: 12 }}>
                <span style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.14em', textTransform: 'uppercase', color: '#FF5722' }}>
                  Want the full Pro desk right away?
                </span>
                <Link href="/pricing" style={{ fontSize: 12, fontWeight: 800, color: '#C83B0E', textDecoration: 'none' }}>
                  Compare Free &amp; Pro →
                </Link>
              </div>
              <ul style={{ margin: 0, paddingLeft: 18, display: 'grid', gap: 6, fontSize: 13, color: '#5B5347', lineHeight: 1.5 }}>
                {PRO_HIGHLIGHTS.map(item => <li key={item}>{item}</li>)}
              </ul>
            </div>
          </div>

          <div className="su-panel">
            {sent ? (
              <div
                role="status"
                style={{
                  background: '#FFF4EF',
                  border: '1px solid #F2D8CC',
                  borderRadius: 6,
                  padding: 20,
                }}
              >
                <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.14em', textTransform: 'uppercase', color: '#C83B0E', marginBottom: 6 }}>
                  Sign-in link sent
                </div>
                <div style={{ fontSize: 22, fontWeight: 800, color: '#231F1B', lineHeight: 1.15 }}>{SIGNUP_SENT}</div>
                <p style={{ margin: '10px 0 0', fontSize: 14, color: '#5B5347', lineHeight: 1.5 }}>
                  Open your inbox and tap the button. Your one-time link expires in 30 minutes.
                </p>
              </div>
            ) : (
              <>
                <div style={{ marginBottom: 16 }}>
                  <div style={{ fontSize: 18, fontWeight: 800, color: '#231F1B', letterSpacing: '-0.01em' }}>
                    {wantsPro ? 'Open your Pro account' : 'Sign up with email'}
                  </div>
                  <p style={{ margin: '4px 0 0', fontSize: 13, color: '#7B7266', lineHeight: 1.5 }}>
                    Choose Free or go straight into Pro below.
                  </p>
                </div>
                <PlanChoice source={source} returnTo={returnTo} extra={extra} initialPlan={wantsPro ? 'pro' : 'free'} initialInterval={interval} offer={offer} refCode={ref} />
                {error && ERRORS[error] && (
                  <div role="alert" style={{ marginTop: 12, padding: '10px 12px', background: '#FBEAE4', border: '1px solid #F2D8CC', borderRadius: 6, fontSize: 13, fontWeight: 600, color: '#9E3119' }}>
                    {ERRORS[error]}
                  </div>
                )}
              </>
            )}
            <div style={{ marginTop: 20, paddingTop: 16, borderTop: '1px solid #ECE8E0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap', fontSize: 13, color: '#7B7266' }}>
              <span>Already have an account?</span>
              <Link href="/login" style={{ color: '#231F1B', fontWeight: 800, textDecoration: 'underline', textUnderlineOffset: 3 }}>
                Sign in →
              </Link>
            </div>
          </div>
        </div>
      </div>
    </main>
  )
}
