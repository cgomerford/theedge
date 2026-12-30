// src/components/lab/LabComingSoon.tsx
//
// The "Coming soon" page for a lab that is built but held back from the live site (src/lib/release-flags.ts). Name, one-sentence blurb from
// LABS_MENU and placeholder art; no numbers (empty state over fabricated data).
import Link from 'next/link'
import SiteHeader from '@/components/SiteHeader'
import MLBSubNav from '@/components/MLBSubNav'
import LabArt from '@/components/lab/LabArt'
import { LABS_MENU } from '@/lib/nav/labsMenu'
import { C, SANS } from '@/components/team/ui'

export default function LabComingSoon({ href }: { href: string }) {
  const item = LABS_MENU.find(i => i.href === href)
  return (
    <main style={{ minHeight: '100vh', background: C.cream, fontFamily: SANS }}>
      <SiteHeader variant="page" />
      <MLBSubNav />
      <div style={{ maxWidth: 720, margin: '0 auto', padding: '64px 24px' }}>
        <span style={{ fontSize: 10, letterSpacing: '.14em', textTransform: 'uppercase', background: C.orangeTint, color: C.orangeText, border: `1px solid ${C.orangeBorder}`, padding: '4px 8px', borderRadius: 6, fontWeight: 800 }}>
          Coming soon
        </span>
        <h1 style={{ fontWeight: 800, fontSize: 40, letterSpacing: '-0.02em', margin: '16px 0 12px', color: C.ink }}>{item?.label ?? 'This lab'}</h1>
        <p style={{ fontSize: 16, lineHeight: 1.5, color: C.body, margin: '0 0 32px' }}>
          {item?.blurb ?? item?.opener ?? 'We are finishing this lab. Nothing is shown here until it is ready.'}
        </p>
        <div style={{ margin: '0 0 32px' }}><LabArt art={item?.art} /></div>
        <Link href="/mlb/lab/pitching-lab" style={{ fontSize: 13, fontWeight: 800, color: C.orangeText, textDecoration: 'none' }}>
          Open the Pitching Lab →
        </Link>
      </div>
    </main>
  )
}
