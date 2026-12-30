// Called Shot has its own look: its own header, a bottom menu on phones and its own footer. The x9Lab footer is hidden here (SiteFooter).
import Link from 'next/link'
import type { ReactNode } from 'react'
import { BottomTabs, TopNav } from '@/components/called-shot/Nav'
import './called-shot.css'

const MORE = [['/called-shot/guide', 'How to play'], ['/called-shot/leaderboard', 'Leaderboard'], ['/', 'x9Lab'], ['/mlb', 'MLB'], ['/mlb/lab', 'The labs'], ['/mlb/glossary', 'Baseball glossary'], ['/pricing', 'x9Lab Pro'], ['/login', 'Sign in'], ['/contact', 'Contact'], ['/privacy', 'Privacy'], ['/terms', 'Terms']]
export default function Layout({ children }: { children: ReactNode }) {
  return (
    <div className="cs">
      <header className="cs-top"><div className="cs-w"><Link href="/called-shot" className="cs-logo">Called Shot</Link><TopNav /><Link href="/" className="cs-by">An x9Lab game</Link></div></header>
      <main>{children}</main>
      <footer className="cs-foot"><div className="cs-w">
        <nav aria-label="Footer">{MORE.map(([h, l]) => <Link key={h} href={h}>{l}</Link>)}</nav>
        <p>Real pitches from public Statcast data. Our own 3D ballpark and players. Independent, not affiliated with MLB.</p>
      </div></footer>
      <BottomTabs />
    </div>
  )
}
