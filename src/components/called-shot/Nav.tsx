'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'

// The game is its own document (/called-shot/play), so links to it are plain <a> tags: a full page load, not a client-side hop.
const PAGES = [['/called-shot', 'Home'], ['/called-shot/leaderboard', 'Leaderboard'], ['/called-shot/guide', 'How to play']] as const

export function TopNav() {
  const at = usePathname()
  return (
    <nav className="cs-nav" aria-label="Called Shot">
      {PAGES.map(([href, label]) => <Link key={href} href={href} aria-current={at === href ? 'page' : undefined}>{label}</Link>)}
    </nav>
  )
}
export function BottomTabs() {
  const at = usePathname(), here = (h: string) => (at === h ? 'page' as const : undefined)
  return (
    <nav className="cs-tabs" aria-label="Called Shot menu">
      <Link href="/called-shot" aria-current={here('/called-shot')}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21l-8-6V4h16v11z" /></svg>Home</Link>
      <a href="/called-shot/play" className="play"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4v16l13-8z" fill="currentColor" /></svg>Play</a>
      <Link href="/called-shot/leaderboard" aria-current={here('/called-shot/leaderboard')}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 20v-7M12 20V4M19 20v-11" /></svg>Leaderboard</Link>
      <Link href="/called-shot/guide" aria-current={here('/called-shot/guide')}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h6a2 2 0 0 1 2 2v13a2 2 0 0 0-2-2H4zM20 5h-6a2 2 0 0 0-2 2v13a2 2 0 0 1 2-2h6z" /></svg>How to play</Link>
    </nav>
  )
}
