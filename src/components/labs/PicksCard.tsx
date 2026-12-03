import Link from 'next/link'
import { Headshot } from '@/components/home/Logo'
import { latestSeason, type PickedPlayer } from '@/lib/labs/player-picks'

// The "ten to explore" card on the Pitching Lab and Batting Lab homes: ten random players (see lib/labs/player-picks.ts), each a headshot card that opens
// that player's lab. Server component, no client code. Renders nothing when there are no picks (a failed lookup is logged there, never faked here).

const LINE = '#e7e2d8', MUTE = '#8a8275'

export default function PicksCard({ players, noun, hrefBase }: { players: PickedPlayer[]; noun: 'pitchers' | 'hitters'; hrefBase: string }) {
  if (players.length === 0) return null
  return (
    <section style={{ background: '#fff', border: `1px solid ${LINE}`, borderRadius: 14, padding: 18, minWidth: 0, marginBottom: 14 }} aria-label={`${noun} to explore`}>
      <p style={{ fontSize: 12, fontWeight: 800, letterSpacing: '.12em', textTransform: 'uppercase', color: MUTE, margin: '0 0 10px' }}>Ten {noun} to explore · {latestSeason()} season</p>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 10 }}>
        {players.map(p => (
          <Link key={p.id} href={`${hrefBase}/${p.id}`} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 12px', border: `1px solid ${LINE}`, borderRadius: 10, color: '#1A1A1A', textDecoration: 'none', background: '#FAF8F3', minWidth: 0 }}>
            <Headshot id={p.id} name={p.name} size={52} />
            <span style={{ minWidth: 0 }}>
              <b style={{ display: 'block', fontSize: 16, lineHeight: 1.2 }}>{p.name}</b>
              <span style={{ display: 'block', fontSize: 12, color: MUTE }}>{[p.team, p.detail].filter(Boolean).join(' · ')}</span>
            </span>
          </Link>
        ))}
      </div>
      <p style={{ margin: '10px 0 0', fontSize: 12, color: MUTE }}>A new ten about every half hour. Search above for anyone else.</p>
    </section>
  )
}
