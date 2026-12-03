import Link from 'next/link'
import { signupHref } from '@/lib/site'

// Signed-out account CTA: routes straight to the dedicated /signup page.
export default function CreateAccountButton({
  source,
  label = 'Create a free account',
  accent = false,
  plan,
}: {
  source: string
  label?: string
  accent?: boolean
  plan?: 'free' | 'pro'
}) {
  const base = signupHref(source)
  const href = plan === 'pro' ? `${base}&plan=pro` : base
  return (
    <Link
      href={href}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '11px 18px',
        background: accent ? '#FF5722' : '#FFFFFF',
        color: accent ? '#FFFFFF' : '#1A1A1A',
        border: accent ? '1px solid #FF5722' : '1px solid #D6CFC2',
        borderRadius: 6,
        fontSize: 14.5,
        fontWeight: 800,
        textDecoration: 'none',
        whiteSpace: 'nowrap',
      }}
    >
      {label}
    </Link>
  )
}
