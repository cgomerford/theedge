import Link from 'next/link'
import { Headshot } from '@/components/home/Logo'
import XMark from '@/components/XMark'
import type { MilbOpsLeader } from '@/lib/fantasy-minors'
import { playerPath } from '@/lib/player-slug'

// AAA and AA names from the league OPS leaderboard (MLB Stats API). This is that board,
// in the league's order. It is not a scouting list, and the page says so by labeling the source.

const MUTED = '#8a8275'
const INK = '#1A1A1A'

export function formatOps(n: number): string {
  if (!Number.isFinite(n)) return '—'
  const s = n.toFixed(3)
  return s.startsWith('0') ? s.slice(1) : s
}

function Column({ title, rows, href, year }: { title: string; rows: MilbOpsLeader[]; href: string; year: number }) {
  return (
    <div style={{ minWidth: 0 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'baseline', borderTop: '1px solid #e7e2d8', paddingTop: 8 }}>
        <h3 style={{ margin: 0, fontSize: 13, fontWeight: 800, letterSpacing: '.1em', color: MUTED }}>{title}</h3>
        <Link href={href} style={{ color: '#FF5722', fontWeight: 800, fontSize: 13, textDecoration: 'none' }}>Full board →</Link>
      </div>
      {rows.length === 0 && <p style={{ margin: '8px 0 0', fontSize: 14, color: MUTED }}>{year} {title} OPS is not available right now.</p>}
      <ol style={{ listStyle: 'none', margin: 0, padding: 0 }}>
        {rows.slice(0, 4).map((r, i) => (
          <li key={r.playerId} style={{ borderTop: '1px solid #e7e2d8' }}>
            <Link href={playerPath(r.playerId, r.name)} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '7px 0', color: INK, textDecoration: 'none', minWidth: 0 }}>
              <span style={{ width: 16, color: MUTED, fontSize: 12, fontVariantNumeric: 'tabular-nums' }}>{i + 1}</span>
              <Headshot id={r.playerId} name={r.name} size={32} />
              <span style={{ minWidth: 0, flex: 1 }}>
                <span style={{ display: 'block', fontWeight: 800, fontSize: 14 }}>{r.name}</span>
                <span style={{ display: 'block', fontSize: 12, color: MUTED }}>{r.team}</span>
              </span>
              <b style={{ fontVariantNumeric: 'tabular-nums', fontSize: 16 }}>{formatOps(r.ops)}</b>
            </Link>
          </li>
        ))}
      </ol>
    </div>
  )
}

export default function FarmBoard({ aaa, aa }: { aaa: MilbOpsLeader[]; aa: MilbOpsLeader[] }) {
  const year = new Date().getFullYear()
  const aaaHref = `/mlb/stats?tab=batting&level=11&season=${year}`
  const aaHref = `/mlb/stats?tab=batting&level=12&season=${year}`
  return (
    <section id="farm" aria-labelledby="farm-h" style={{ marginTop: 8, scrollMarginTop: 72 }}>
      <style>{`
        .farm-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px 28px}
        @media (max-width:700px){.farm-grid{grid-template-columns:minmax(0,1fr)}}
      `}</style>
      <p style={{ margin: '0 0 6px', fontSize: 11, fontWeight: 800, letterSpacing: '.14em', textTransform: 'uppercase', color: '#FF5722' }}>The farm</p>
      <h2 id="farm-h" style={{ margin: '0 0 4px', fontSize: 24, fontWeight: 800, letterSpacing: '-0.01em' }}>
        <span style={{ color: '#FF5722', display: 'inline-flex' }}><XMark /></span>
        AAA and AA, by OPS
      </h2>
      <p style={{ margin: '0 0 12px', fontSize: 15, color: '#5b5347', maxWidth: 640 }}>
        {year} regular season, in the order of the league OPS board. A name opens his page.
      </p>
      {aaa.length === 0 && aa.length === 0 ? (
        <p style={{ margin: 0, fontSize: 14, color: MUTED }}>
          The AAA and AA OPS boards are not available right now.{' '}
          <Link href={aaaHref} style={{ color: '#FF5722', fontWeight: 800 }}>AAA board</Link>
          {' · '}
          <Link href={aaHref} style={{ color: '#FF5722', fontWeight: 800 }}>AA board</Link>
        </p>
      ) : (
        <div className="farm-grid">
          <Column title="AAA" rows={aaa} href={aaaHref} year={year} />
          <Column title="AA" rows={aa} href={aaHref} year={year} />
        </div>
      )}
    </section>
  )
}
