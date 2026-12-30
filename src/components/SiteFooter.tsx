import Link from 'next/link'
import { signupHref } from '@/lib/site'
import HideOnPaths from '@/components/HideOnPaths'

const LINKS: { href: string; label: string }[] = [
  { href: '/how-it-works', label: 'How it works' },
  { href: '/why-edge', label: 'Why x9Lab' },
  { href: '/about', label: 'About' },
  { href: '/faq', label: 'FAQ' },
  { href: '/mlb/glossary', label: 'Glossary' },
  { href: '/called-shot', label: 'Called Shot, the daily game' },
  { href: '/privacy', label: 'Privacy' },
  { href: '/terms', label: 'Terms' },
  { href: signupHref('footer_signup'), label: 'Create a free account' },
]

// Rendered once from the root layout. Server component; HideOnPaths only decides visibility.
export default function SiteFooter() {
  return (
    <HideOnPaths prefixes={['/admin', '/dev', '/maintenance', '/called-shot']}>
      <footer style={{ borderTop: '1px solid var(--x9-dk-line2, #e7e2d8)', padding: '28px 16px 40px', textAlign: 'center' }}>
        <nav aria-label="Footer" style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: '4px 16px' }}>
          {LINKS.map(l => (
            <Link key={l.label} href={l.href} style={{ display: 'inline-flex', alignItems: 'center', minHeight: 40, padding: '6px 4px', fontSize: 13.5, fontWeight: 700, color: 'var(--x9-dk-ink3, #1A1A1A)', textDecoration: 'none' }}>
              {l.label}
            </Link>
          ))}
        </nav>
        <p style={{ margin: '14px 0 0', fontSize: 12, color: 'var(--x9-dk-mute2, #8a8275)' }}>
          Built on public game data. Independent, not affiliated with MLB.
        </p>
      </footer>
    </HideOnPaths>
  )
}
