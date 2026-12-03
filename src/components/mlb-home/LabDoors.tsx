import Link from 'next/link'
import XMark from '@/components/XMark'
import { LABS_MENU, type LabsMenuItem } from '@/lib/nav/labsMenu'

// Live labs only, drawn from LABS_MENU. Blurbs come from that menu. A lab with no blurb
// shows its real tab names. "Soon" labs stay off this row until the page exists as a tool.

const LINE = '#e7e2d8'

function doorLine(item: LabsMenuItem): string {
  if (item.blurb) return item.blurb
  const tabs = (item.tabs ?? []).filter(t => t !== 'Overview' && t !== 'H2H')
  return tabs.slice(0, 4).join(' · ')
}

export default function LabDoors() {
  const doors = LABS_MENU.filter(l => l.status !== 'soon')
  if (doors.length === 0) return null
  return (
    <section aria-labelledby="lab-doors-h" style={{ marginTop: 28 }}>
      <style>{`
        .lab-doors{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
        .lab-door{display:block;background:#fff;border:1px solid ${LINE};border-radius:6px;padding:12px 14px;color:#1A1A1A;text-decoration:none;min-width:0}
        .lab-door:hover{border-color:#1A1A1A}
        @media (max-width:700px){.lab-doors{grid-template-columns:minmax(0,1fr)}}
      `}</style>
      <p style={{ margin: '0 0 6px', fontSize: 11, fontWeight: 800, letterSpacing: '.14em', textTransform: 'uppercase', color: '#FF5722' }}>The labs</p>
      <h2 id="lab-doors-h" style={{ margin: '0 0 4px', fontSize: 24, fontWeight: 800, letterSpacing: '-0.01em' }}>
        <span style={{ color: '#FF5722', display: 'inline-flex' }}><XMark /></span>
        Open a lab
      </h2>
      <p style={{ margin: '0 0 12px', fontSize: 15, color: '#5b5347' }}>
        One page for a pitcher, a hitter, or a single question. Every number keeps its sample.
      </p>
      <div className="lab-doors">
        {doors.map(l => (
          <Link key={l.href} href={l.href} className="lab-door">
            <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ fontSize: 16, fontWeight: 800 }}>{l.label}</span>
              {l.status === 'new' && <span style={{ background: '#FDE047', fontSize: 10, fontWeight: 800, letterSpacing: '.12em', padding: '2px 7px', borderRadius: 6 }}>NEW</span>}
            </span>
            {doorLine(l) && <span style={{ display: 'block', marginTop: 4, fontSize: 13, lineHeight: 1.4, color: '#5b5347' }}>{doorLine(l)}</span>}
            <span style={{ display: 'block', marginTop: 6, fontSize: 13, fontWeight: 800 }}>Open <span style={{ color: '#FF5722' }}>→</span></span>
          </Link>
        ))}
      </div>
    </section>
  )
}
