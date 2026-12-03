'use client'
// src/components/mlb-hub/FollowCards.tsx
//
// The follow cards shared by the free and Pro bands: a card for each follow (headshot or club logo, club and position, what they do today or their last game with a link to it, and the form tag), the first four,
// then "+N more" to My x9Lab. Props are plain data from /api/me/hub.
import Link from 'next/link'
import { Headshot, TeamBadge } from '@/components/front-office/pitching/Avatar'
import { link } from './style'
import type { FollowCard } from '@/lib/mlb-hub/types'

const MUTE = '#8a8275'
export const SHOWN = 4
const LEVEL: Record<string, string> = { AAA: 'Triple-A', AA: 'Double-A', 'A+': 'High-A', A: 'Single-A' }
const tag: React.CSSProperties = { display: 'inline-block', fontSize: 10.5, fontWeight: 800, letterSpacing: '.1em', textTransform: 'uppercase', background: '#EDEAE2', color: '#3a352c', padding: '3px 8px', borderRadius: 6 }

function Card({ c }: { c: FollowCard }) {
  const label = c.level ? LEVEL[c.level] : c.form ? `Form · ${c.form}` : null
  return (
    <div style={{ display: 'grid', gap: 6, alignContent: 'start', background: '#fff', border: '1px solid #e7e2d8', borderRadius: 6, padding: '12px 14px', color: '#1A1A1A', minWidth: 0 }}>
      <Link href={c.href} style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0, color: '#1A1A1A', textDecoration: 'none' }}>
        {c.kind === 'player' ? <Headshot id={c.id} size={36} /> : <TeamBadge id={c.id} size={36} disc={false} />}
        <span style={{ minWidth: 0 }}>
          <b style={{ display: 'block', fontSize: 16, lineHeight: 1.2 }}>{c.name}</b>
          <span style={{ display: 'block', fontSize: 12, color: MUTE }}>{c.kind === 'team' ? 'Team' : [c.team, c.pos].filter(Boolean).join(' · ')}</span>
        </span>
      </Link>
      {c.today && <span style={{ fontSize: 13.5, lineHeight: 1.35, color: '#3a352c' }}>{c.today}</span>}
      {c.gameHref && <Link href={c.gameHref} style={{ ...link, fontSize: 13, justifySelf: 'start' }}>{c.gameHref.endsWith('/postgame') ? 'Post-game report →' : 'Pre-game read →'}</Link>}
      {label && <span style={{ ...tag, justifySelf: 'start' }}>{label}</span>}
    </div>
  )
}


export default function FollowCards({ follows, followsTotal }: { follows: FollowCard[]; followsTotal: number }) {
  const cards = follows.slice(0, SHOWN)
  const more = Math.max(0, followsTotal - cards.length)
  if (cards.length === 0) return null
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
      {cards.map(c => <Card key={`${c.kind}-${c.id}`} c={c} />)}
      {more > 0 && <Link href="/me" style={{ display: 'grid', placeItems: 'center', border: '1px dashed #cfc8b8', borderRadius: 6, padding: 12, color: '#1A1A1A', fontWeight: 800, fontSize: 15, textDecoration: 'none' }}>+{more} more</Link>}
    </div>
  )
}
