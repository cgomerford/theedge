import Link from 'next/link'
import SiteHeader from '@/components/SiteHeader'
import TurnstileWidget from '@/components/TurnstileWidget'
import { noindex } from '@/lib/seo'

type Props = {
  searchParams: Promise<{ sent?: string; error?: string }>
}

export const metadata = { title: 'Sign in', ...noindex() }

const ERRORS: Record<string, string> = {
  'rate-limit': 'Too many attempts. Try again in a minute.',
  invalid: 'Please enter a valid email address.',
  'invalid-or-expired': 'That sign-in link has expired or was already used. Request a fresh one below.',
  missing: 'Invalid sign-in link. Request a new one below.',
  'verify-failed': 'Browser check failed. Reload the page and try again.',
}

export default async function LoginPage({ searchParams }: Props) {
  const sp = await searchParams
  const sent = sp.sent === '1'
  const error = sp.error

  return (
    <main style={{ minHeight: '100vh', background: 'var(--x9-cream, #FFFFFF)', color: '#231F1B' }}>
      <style>{`
        .li-wrap { max-width: 480px; margin: 0 auto; padding: 56px 24px 80px; }
        .li-card { background: #FFFFFF; border: 1px solid #ECE8E0; border-radius: 6px; padding: 32px; }
        @media (max-width: 640px) {
          .li-wrap { padding: 28px 16px 64px; }
          .li-card { padding: 22px 20px; }
        }
      `}</style>
      <SiteHeader variant="page" />

      <div className="li-wrap">
        <div className="li-card">
          <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.14em', textTransform: 'uppercase', color: '#FF5722', marginBottom: 8 }}>
            Sign in
          </div>

          <h1 style={{ margin: '0 0 8px', fontSize: 32, fontWeight: 800, lineHeight: 1.08, letterSpacing: '-0.02em', color: '#231F1B' }}>
            Welcome back.
          </h1>

          <p style={{ margin: '0 0 24px', fontSize: 14, color: '#5B5347', lineHeight: 1.5 }}>
            Enter your email and we will send a one-click sign-in link. No password needed.
          </p>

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
                Check your inbox
              </div>
              <div style={{ fontSize: 18, fontWeight: 800, color: '#231F1B', lineHeight: 1.2 }}>
                Your sign-in link is on the way.
              </div>
              <p style={{ margin: '8px 0 0', fontSize: 14, color: '#5B5347', lineHeight: 1.5 }}>
                Tap the button in your email to open your MLB desk. The link works once and expires in 30 minutes.
              </p>
              <p style={{ margin: '14px 0 0', fontSize: 12, color: '#7B7266' }}>
                Don&apos;t see it? Check spam, or{' '}
                <Link href="/login" style={{ color: '#C83B0E', fontWeight: 700, textDecoration: 'underline', textUnderlineOffset: 3 }}>
                  send another link
                </Link>.
              </p>
            </div>
          ) : (
            <form action="/api/auth/login" method="POST" style={{ display: 'grid', gap: 12 }}>
              <label
                htmlFor="login-email"
                style={{ fontSize: 12, fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', color: '#7B7266' }}
              >
                Email address
              </label>
              <input
                id="login-email"
                name="email"
                type="email"
                required
                autoComplete="email"
                placeholder="you@example.com"
                style={{
                  width: '100%',
                  minHeight: 48,
                  boxSizing: 'border-box',
                  padding: '12px 14px',
                  background: 'var(--x9-cream, #FFFFFF)',
                  border: '1px solid #E2DDD3',
                  borderRadius: 6,
                  fontSize: 15,
                  fontWeight: 500,
                  color: '#231F1B',
                  outline: 'none',
                }}
              />

              <TurnstileWidget theme="light" className="my-2" />

              <button
                type="submit"
                style={{
                  width: '100%',
                  minHeight: 48,
                  padding: '12px 20px',
                  background: '#FF5722',
                  color: '#FFFFFF',
                  border: 0,
                  borderRadius: 6,
                  fontSize: 15,
                  fontWeight: 800,
                  cursor: 'pointer',
                }}
              >
                Send sign-in link →
              </button>

              {error && ERRORS[error] && (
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
                  {ERRORS[error]}
                </div>
              )}
            </form>
          )}

          <div
            style={{
              marginTop: 24,
              paddingTop: 16,
              borderTop: '1px solid #ECE8E0',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 12,
              flexWrap: 'wrap',
              fontSize: 13,
              color: '#7B7266',
            }}
          >
            <span>New to x9Lab?</span>
            <Link href="/signup?source=login" style={{ color: '#C83B0E', fontWeight: 800, textDecoration: 'underline', textUnderlineOffset: 3 }}>
              Create a free account →
            </Link>
          </div>
        </div>
      </div>
    </main>
  )
}
