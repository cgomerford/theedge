// src/components/mlb-hub/LabsGrid.tsx
//
// The labs on the hub. The list is LABS_MENU (src/lib/nav/labsMenu.ts), the same array the header's Labs menu reads: nothing is copied here, so a new lab or a retired one shows up in both.
//   'featured': four cards (Pitching, Batting, Pitch Shape, Sequencing, found by label), each with the question the lab answers and a plain opener (LABS_MENU question / opener) so a visitor knows what is inside before opening it, and an "All N labs" link; N is counted from LABS_MENU (labs that are built, not "soon"). Pass allHref to show the link.
//   'compact':  one line per lab.
// Server component, no data, no viewer.
import Link from 'next/link'
import { LABS_MENU, type LabsMenuItem } from '@/lib/nav/labsMenu'
import { h2, head, kicker, link } from './style'

const FEATURED = ['Pitching Lab', 'Batting Lab', 'Pitch Shape Lab', 'Sequencing Lab']
const MUTE = '#8a8275'

function oneLine(l: LabsMenuItem): string {
  if (l.blurb) return l.blurb
  return (l.tabs ?? []).filter(t => t !== 'Overview' && t !== 'H2H').slice(0, 4).join(' · ')
}

export default function LabsGrid({ variant, allHref, cols = 4 }: { variant: 'featured' | 'compact'; allHref?: string; /** featured only: how many cards across on a wide screen (2 when it sits in a half-width column) */ cols?: 2 | 4 }) {
  const built = LABS_MENU.filter(l => l.status !== 'soon')
  if (built.length === 0) return null
  if (variant === 'compact') {
    return (
      <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
        {built.map(l => (
          <li key={l.href} style={{ borderTop: '1px solid #e7e2d8' }}>
            <Link href={l.href} style={{ display: 'flex', gap: 8, alignItems: 'baseline', padding: '8px 0', color: '#1A1A1A', textDecoration: 'none', minWidth: 0 }}>
              <b style={{ fontSize: 14, whiteSpace: 'nowrap' }}>{l.label}</b>
              <span style={{ fontSize: 13, color: MUTE, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 }}>{oneLine(l)}</span>
            </Link>
          </li>
        ))}
      </ul>
    )
  }
  const cards = FEATURED.map(name => built.find(l => l.label === name)).filter((l): l is LabsMenuItem => !!l)
  return (
    <section aria-labelledby="hub-labs-h">
      <style>{`
        .hub-labs{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
        @media (min-width:700px){.hub-labs{grid-template-columns:repeat(${cols},minmax(0,1fr))}}
        .hub-lab{display:block;background:#fff;border:1px solid #e7e2d8;border-radius:6px;padding:14px 16px;color:#1A1A1A;text-decoration:none;min-width:0}
        .hub-lab:hover{border-color:#1A1A1A}
      `}</style>
      <div style={head}>
        <div><p style={kicker}>The labs</p><h2 id="hub-labs-h" style={h2}>Open a lab</h2></div>
      </div>
      <div className="hub-labs">
        {cards.map(l => (
          <Link key={l.href} href={l.href} className="hub-lab">
            <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ fontSize: 16, fontWeight: 800 }}>{l.label}</span>
              {l.status === 'new' && <span style={{ background: '#FDE047', fontSize: 10, fontWeight: 800, letterSpacing: '.12em', padding: '2px 7px', borderRadius: 6 }}>NEW</span>}
            </span>
            {l.question && <span style={{ display: 'block', marginTop: 6, fontSize: 14.5, fontWeight: 800, lineHeight: 1.3 }}>{l.question}</span>}
            <span style={{ display: 'block', marginTop: 4, fontSize: 13, lineHeight: 1.45, color: '#5b5347' }}>{l.opener ?? oneLine(l)}</span>
            <span style={{ display: 'block', marginTop: 8, fontSize: 13.5, fontWeight: 800 }}>Open the lab <span style={{ color: '#FF5722' }}>→</span></span>
          </Link>
        ))}
      </div>
      {allHref && <Link href={allHref} style={{ ...link, display: 'inline-block', marginTop: 10 }}>All {built.length} labs →</Link>}
    </section>
  )
}
