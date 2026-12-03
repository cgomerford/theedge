'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import PlayerSearch from '@/components/PlayerSearch'
import { useAccount } from '@/components/header/useAccount'

// The "Try it now" panel in the homepage labs band. Everyone's HTML has the search box and the hand-picked player links
// (so the page stays cacheable). If this browser turns out to be signed in (private /api/me/labs), the player links are replaced by
// "Your labs": the players the person follows, each opening in the lab that fits him, plus their club's Rotation Lab.

type LabLink = { label: string; href: string }
type Card = { name: string; img: string; links: LabLink[] }
type Mine = { cards: Card[]; team: { short: string; href: string } | null }

// Ids checked against the live MLB people endpoint (name, position, team).
const POPULAR: { name: string; href: string }[] = [
  { name: 'Tarik Skubal', href: '/mlb/lab/pitching-lab/669373' },
  { name: 'Paul Skenes', href: '/mlb/lab/pitching-lab/694973' },
  { name: 'Aaron Judge', href: '/mlb/lab/batting-lab/592450' },
  { name: 'Shohei Ohtani', href: '/mlb/lab/batting-lab/660271' },
]

const PANEL: React.CSSProperties = { background: '#fff', color: '#1A1A1A', border: '1px solid #e7e2d8', borderTop: '5px solid #FF5722', borderRadius: 6, padding: '16px 20px 18px', marginBottom: 16 }
const KICK: React.CSSProperties = { fontSize: 11, fontWeight: 800, letterSpacing: '.14em', textTransform: 'uppercase', color: '#FF5722', margin: '0 0 8px' }
const PILL: React.CSSProperties = { color: '#1A1A1A', fontWeight: 700, fontSize: 13, textDecoration: 'underline', textUnderlineOffset: 3 }

export default function LabsTry() {
  const acct = useAccount()
  const signedIn = acct.state === 'free' || acct.state === 'pro'
  const [mine, setMine] = useState<Mine | null>(null)

  useEffect(() => {
    if (!signedIn) return
    let cancelled = false
    fetch('/api/me/labs', { credentials: 'same-origin' })
      .then(r => (r.ok ? r.json() : null))
      .then(j => { if (!cancelled && j?.signedIn) setMine({ cards: j.cards ?? [], team: j.team ?? null }) })
      .catch(() => {})
    return () => { cancelled = true }
  }, [signedIn])

  const hasMine = mine && (mine.cards.length > 0 || mine.team)

  return (
    <div style={PANEL}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px 20px', alignItems: 'center' }}>
        <b style={{ fontSize: 18, fontWeight: 800 }}>Try it now</b>
        <div style={{ flex: '1 1 320px', maxWidth: 640, minWidth: 0 }}>
          <PlayerSearch header sport="MLB" labLinks placeholder="Search any MLB player" />
        </div>
      </div>

      {hasMine ? (
        <div style={{ marginTop: 16 }}>
          <p style={KICK}>Your labs</p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px 32px' }}>
            {mine.cards.map(c => (
              <div key={c.name} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={c.img} alt="" width={40} height={40} style={{ width: 40, height: 40, objectFit: 'contain', objectPosition: 'center bottom' }} />
                <span style={{ display: 'flex', flexDirection: 'column', lineHeight: 1.25 }}>
                  <b style={{ fontSize: 15 }}>{c.name}</b>
                  <span style={{ display: 'flex', gap: 12 }}>{c.links.map(l => <Link key={l.href} href={l.href} style={PILL}>Open in {l.label}</Link>)}</span>
                </span>
              </div>
            ))}
            {mine.team && (
              <div style={{ display: 'flex', flexDirection: 'column', lineHeight: 1.25 }}>
                <b style={{ fontSize: 15 }}>{mine.team.short} rotation</b>
                <Link href={mine.team.href} style={PILL}>Open in Rotation Lab</Link>
              </div>
            )}
          </div>
        </div>
      ) : (
        <p style={{ margin: '12px 0 0', fontSize: 13, color: '#5b5347' }}>
          {mine ? 'Follow a player from his page and his labs show up here. Popular right now:' : 'Popular this week: '}
          {POPULAR.map((p, i) => (
            <span key={p.href}>{i > 0 && ' · '}<Link href={p.href} style={PILL}>{p.name}</Link></span>
          ))}
        </p>
      )}
    </div>
  )
}
