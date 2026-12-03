import Link from 'next/link'
import { Headshot } from '@/components/home/Logo'
import XMark from '@/components/XMark'

// Four real numbers from boards the site already publishes. The name is the door into a
// player (his lab, or his page on the farm). The number is the door into the full board.
// Empty categories are left out. Nothing here is filled in when a fetch comes back empty.

export type SeasonDoor = {
  label: string
  value: string
  name: string
  team: string
  personId: number
  personHref: string
  boardHref: string
}

export default function SeasonDoors({ year, doors }: { year: number; doors: SeasonDoor[] }) {
  if (doors.length === 0) return null
  return (
    <section aria-labelledby="sd-h" style={{ margin: 0 }}>
      <style>{`
        .sd-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
        @media (max-width:640px){.sd-grid{grid-template-columns:minmax(0,1fr)}}
      `}</style>
      <p style={{ margin: '0 0 6px', fontSize: 11, fontWeight: 800, letterSpacing: '.14em', textTransform: 'uppercase', color: '#FF5722' }}>{year} numbers</p>
      <h2 id="sd-h" style={{ margin: '0 0 4px', fontSize: 24, fontWeight: 800, letterSpacing: '-0.01em' }}>
        <span style={{ color: '#FF5722', display: 'inline-flex' }}><XMark /></span>
        From the {year} boards
      </h2>
      <p style={{ margin: '0 0 12px', fontSize: 15, color: '#5b5347' }}>
        The name opens the lab. The farm name opens the player page. The number opens the full board.
      </p>
      <div className="sd-grid">
        {doors.map(d => (
          <article key={d.label} style={{ background: '#fff', border: '1px solid #e7e2d8', borderRadius: 6, padding: '12px 14px', minWidth: 0 }}>
            <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '.12em', color: '#8a8275' }}>{d.label}</div>
            <Link href={d.boardHref} aria-label={`${d.value} ${d.label}, full board`} style={{ display: 'block', margin: '2px 0 8px', fontSize: 40, fontWeight: 800, lineHeight: 1, letterSpacing: '-0.03em', color: '#1A1A1A', textDecoration: 'none', fontVariantNumeric: 'tabular-nums' }}>
              {d.value}
            </Link>
            <Link href={d.personHref} style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#1A1A1A', textDecoration: 'none', minWidth: 0 }}>
              <Headshot id={d.personId} name={d.name} size={32} />
              <span style={{ minWidth: 0 }}>
                <span style={{ display: 'block', fontWeight: 800, fontSize: 14 }}>{d.name}</span>
                <span style={{ display: 'block', fontSize: 12, color: '#8a8275' }}>{d.team}</span>
              </span>
            </Link>
          </article>
        ))}
      </div>
      <p style={{ margin: '10px 0 0', fontSize: 14 }}>
        <Link href="/mlb" style={{ color: '#1A1A1A', fontWeight: 800 }}>MLB dashboard →</Link>
        {' · '}
        <Link href="/mlb#farm" style={{ color: '#1A1A1A', fontWeight: 800 }}>AAA and AA →</Link>
        {' · '}
        <Link href="/mlb/stats" style={{ color: '#FF5722', fontWeight: 800 }}>Full leaderboards →</Link>
      </p>
    </section>
  )
}
