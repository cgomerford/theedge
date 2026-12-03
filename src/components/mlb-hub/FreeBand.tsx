'use client'
// src/components/mlb-hub/FreeBand.tsx
//
// The personal band for a signed-in person, top of the hub (mockup hub-free): "Your follows today" with a card for each follow (what they do today and the form tag), up to three roster and form updates,
// and, only when there is something hidden, a Pro teaser with no numbers and no names. Props are the viewer's own data from /api/me/hub (src/lib/mlb-hub/types.ts); nothing here is fetched.
// Zero follows: a plain invitation with the search, and a link to their team's page if they set one. Never asks a signed-in person to create an account.
import Link from 'next/link'
import PlayerSearch from '@/components/PlayerSearch'
import FollowCards from './FollowCards'
import UpdateRow from './UpdateRow'
import { PEACH, PEACH_LINE, RUST, h2, head, kicker, link } from './style'
import type { HubViewerFree, HubViewerPro } from '@/lib/mlb-hub/types'

export default function FreeBand({ viewer }: { viewer: HubViewerFree | HubViewerPro }) {
  const players = viewer.follows.filter(f => f.kind === 'player')
  const updates = viewer.updates.slice(0, 3)
  const date = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'America/New_York' })
  const teaser = viewer.tier === 'free' && viewer.hasProUpdates
  return (
    <section aria-labelledby="hub-band-h">
      <div style={head}>
        <div><p style={kicker}>Your MLB · {date}</p><h2 id="hub-band-h" style={h2}>Your follows today</h2></div>
        <Link href="/me" style={link}>My x9Lab · {viewer.followsTotal} follow{viewer.followsTotal === 1 ? '' : 's'} →</Link>
      </div>
      {players.length === 0 && (
        <div style={{ background: '#fff', border: '1px solid #e7e2d8', borderRadius: 6, padding: '14px 16px', marginBottom: 12, display: 'grid', gap: 10 }}>
          <p style={{ margin: 0, fontSize: 15, color: '#3a352c' }}>Follow a few players and they show up here, with their games and form.</p>
          <div style={{ maxWidth: 420 }}><PlayerSearch sport="MLB" placeholder="Search a player to follow…" /></div>
          {viewer.team && <Link href={`/mlb/teams/${viewer.team.slug}`} style={{ ...link, justifySelf: 'start' }}>{viewer.team.name} →</Link>}
        </div>
      )}
      <FollowCards follows={viewer.follows} followsTotal={viewer.followsTotal} />
      {updates.length > 0 && <div style={{ marginTop: 14 }}>{updates.map(u => <UpdateRow key={u.id} u={u} />)}</div>}
      {teaser && (
        <div style={{ marginTop: 14, background: PEACH, border: `1px solid ${PEACH_LINE}`, borderRadius: 6, padding: '14px 18px', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '10px 18px' }}>
          <div style={{ flex: '1 1 360px', minWidth: 0 }}>
            <span style={{ fontSize: 10, fontWeight: 800, letterSpacing: '.12em', background: '#FDE047', color: '#1A1A1A', padding: '2px 7px', borderRadius: 6 }}>PRO</span>
            <p style={{ margin: '8px 0 2px', fontSize: 17, fontWeight: 800, lineHeight: 1.3 }}>One of your pitchers&apos; pitches moved off its usual shape in his last outing.</p>
            <p style={{ margin: 0, fontSize: 13.5, color: '#5b5347' }}>Pro shows which pitch, by how much, where it landed and the clip.</p>
          </div>
          <Link href="/pricing" style={{ background: RUST, color: '#fff', fontWeight: 800, fontSize: 15, padding: '12px 20px', borderRadius: 6, textDecoration: 'none', whiteSpace: 'nowrap' }}>See what Pro adds</Link>
        </div>
      )}
    </section>
  )
}
