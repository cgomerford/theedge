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
  invalid: 'Please enter a valid email.',
  'verify-failed': 'Browser check failed. Reload the page and try again.',
}

const PRO_HIGHLIGHTS = [
  'Unlimited player & club follows',
  'Post-game pitch-shape drift, location & 75+ prospect alerts',
  'All 8 pitch types, 3D Plate View & Pitcher Compare across 5 levels',
  'Full Scout Reports, Hot Zone Overlays, Spray charts & unlimited Ask',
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
    <main style={{ minHeight: '100vh', background: '#FAF8F3', color: '#1A1A1A' }}>
      <style>{`
        .su-wrap { max-width: 1060px; margin: 0 auto; padding: 40px 16px 72px; }
        .su-grid { display: grid; grid-template-columns: minmax(0, 1.15fr) minmax(0, 420px); gap: 36px 48px; align-items: start; }
        .su-panel { background: #FFFFFF; border: 1px solid #E7E2D8; border-radius: 6px; padding: 24px 26px; }
        @media (max-width: 860px) {
          .su-wrap { padding: 24px 16px 56px; }
          .su-grid { grid-template-columns: minmax(0, 1fr); gap: 24px; }
          .su-panel { padding: 20px; }
        }
      `}</style>
      <SiteHeader variant="page" />

      <div className="su-wrap">
        <div className="su-grid">
          <div>
            <div style={{ fontSize: 11.5, fontWeight: 800, letterSpacing: '.14em', color: '#FF5722', textTransform: 'uppercase' }}>
              {SIGNUP_KICKER}
            </div>
            <h1 style={{ margin: '8px 0 10px', fontSize: 'clamp(30px, 4.4vw, 44px)', fontWeight: 800, lineHeight: 1.05, letterSpacing: '-0.025em', color: '#1A1A1A' }}>
              {SIGNUP_HEADLINE}
            </h1>
            <p style={{ margin: '0 0 22px', fontSize: 16, color: '#4A4339', lineHeight: 1.5 }}>
              {SIGNUP_SUBHEAD}
            </p>

            <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '.14em', textTransform: 'uppercase', color: '#78716C', marginBottom: 8 }}>
              Why create a free account
            </div>
            <ul style={{ margin: 0, padding: 0, listStyle: 'none' }}>
              {SIGNUP_BENEFITS.map(b => (
                <li key={b} style={{ padding: '10px 0', borderTop: '1px solid #E7E2D8', fontSize: 15, color: '#1A1A1A', lineHeight: 1.45 }}>
                  {b}
                </li>
              ))}
            </ul>

            <div style={{ marginTop: 22, paddingTop: 18, borderTop: '1px solid #E7E2D8' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 10, flexWrap: 'wrap', marginBottom: 8 }}>
                <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: '.14em', textTransform: 'uppercase', color: '#FF5722' }}>
                  Want the full GM desk right away?
                </span>
                <Link href="/pricing" style={{ fontSize: 13, fontWeight: 800, color: '#FF5722', textDecoration: 'none' }}>
                  Compare Free &amp; Pro →
                </Link>
              </div>
              <ul style={{ margin: 0, paddingLeft: 18, display: 'grid', gap: 5, fontSize: 14, color: '#4A4339', lineHeight: 1.45 }}>
                {PRO_HIGHLIGHTS.map(item => <li key={item}>{item}</li>)}
              </ul>
            </div>
          </div>

          <div className="su-panel">
            {sent ? (
              <div role="status">
                <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '.14em', textTransform: 'uppercase', color: '#FF5722', marginBottom: 6 }}>
                  Link sent
                </div>
                <div style={{ fontSize: 22, fontWeight: 800, color: '#1A1A1A' }}>{SIGNUP_SENT}</div>
              </div>
            ) : (
              <>
                <div style={{ marginBottom: 16 }}>
                  <div style={{ fontSize: 18, fontWeight: 800, color: '#1A1A1A' }}>
                    {wantsPro ? 'Open your Pro account' : 'Sign up with email'}
                  </div>
                  <p style={{ margin: '4px 0 0', fontSize: 13.5, color: '#78716C' }}>
                    Choose Free or go straight into Pro below.
                  </p>
                </div>
                <PlanChoice source={source} returnTo={returnTo} extra={extra} initialPlan={wantsPro ? 'pro' : 'free'} initialInterval={interval} offer={offer} refCode={ref} />
                {error && ERRORS[error] && <p role="alert" style={{ margin: '12px 0 0', fontSize: 14, color: '#b42318' }}>{ERRORS[error]}</p>}
              </>
            )}
            <p style={{ margin: '18px 0 0', paddingTop: 14, borderTop: '1px solid #E7E2D8', fontSize: 13.5, color: '#78716C' }}>
              Already have an account?{' '}
              <Link href="/login" style={{ color: '#1A1A1A', fontWeight: 800, textDecoration: 'underline', textUnderlineOffset: 3 }}>
                Sign in
              </Link>
            </p>
          </div>
        </div>
      </div>
    </main>
  )
}
