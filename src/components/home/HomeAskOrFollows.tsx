'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { useAccount } from '@/components/header/useAccount'

// Client island. Everyone's HTML contains the email ask (passed in as children, so the page stays cacheable). If this
// browser turns out to be signed in (via shared useAccount()), it loads /api/me/follows and swaps in "Your follows".
// Signed-out visitors make zero calls to /api/me/follows.

type Item = { kind: 'team' | 'player'; name: string; chip: string; img: string; href: string; next: string | null }

export const NO_FOLLOWS_LINE = 'Follow a player from his page to see him here.'

const SHOWN = 6
const RULES: React.CSSProperties = { borderTop: '1px solid #e7e2d8', borderBottom: '1px solid #e7e2d8', padding: '16px 0', margin: '24px 0' }

export default function HomeAskOrFollows({ children }: { children: React.ReactNode }) {
  const acct = useAccount()
  const signedIn = acct.state === 'free' || acct.state === 'pro'
  const [items, setItems] = useState<Item[] | null>(null)
  const [total, setTotal] = useState(0)

  useEffect(() => {
    if (!signedIn) return
    let cancelled = false
    fetch('/api/me/follows', { credentials: 'same-origin' })
      .then(r => (r.ok ? r.json() : null))
      .then(j => { if (!cancelled && j?.signedIn) { setItems(j.items as Item[]); setTotal(Number(j.followsTotal) || (j.items as Item[]).length) } })
      .catch(() => {})
    return () => { cancelled = true }
  }, [signedIn])

  if (items === null) return <>{children}</>

  return (
    <section aria-labelledby="follows-h" style={RULES}>
      <h2 id="follows-h" style={{ margin: '0 0 8px', fontSize: 13, fontWeight: 800, letterSpacing: '.12em', color: '#FF5722', textTransform: 'uppercase' }}>Your follows</h2>
      {items.length === 0 ? (
        <p style={{ margin: 0, fontSize: 15, color: '#5b5347' }}>{NO_FOLLOWS_LINE}</p>
      ) : (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px 28px' }}>
          {items.slice(0, SHOWN).map(it => (
            <Link key={it.href} href={it.href} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, color: '#1A1A1A', textDecoration: 'none', fontSize: 15 }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={it.img} alt="" width={36} height={36} style={{ width: 36, height: 36, objectFit: 'contain', objectPosition: 'center bottom' }} />
              {it.kind === 'team' && <span style={{ fontSize: 12, fontWeight: 800 }}>{it.chip}</span>}
              <b>{it.name}</b>
              {it.next && <span style={{ fontSize: 13, color: '#8a8275' }}>{it.next}</span>}
            </Link>
          ))}
          {total > SHOWN && <Link href="/me" style={{ display: 'inline-flex', alignItems: 'center', color: '#1A1A1A', fontSize: 14, fontWeight: 800, textDecoration: 'underline', textUnderlineOffset: 3 }}>+{total - SHOWN} more · My x9Lab</Link>}
        </div>
      )}
    </section>
  )
}
