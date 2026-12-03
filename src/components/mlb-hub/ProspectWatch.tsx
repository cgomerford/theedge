'use client'
// src/components/mlb-hub/ProspectWatch.tsx
//
// "Your minor leaguers" (Pro): the minor leaguers a person follows. Where his level's pitches are in our shape tables (Triple-A, the Florida State League) the card says TRACKED and shows his most-thrown pitches with
// speed and the pitches behind them; otherwise it shows his latest box-score line and says shapes appear when he pitches somewhere tracked. Hidden for everyone but Pro, and when there are none.
// There is no isPro prop to default to true: the card reads the viewer's tier from the same /api/me/hub answer, and the prospects only exist in a Pro viewer's response.
import Link from 'next/link'
import { Headshot } from '@/components/front-office/pitching/Avatar'
import { FARM_HREF } from './FarmStrip'
import { h2, head, kicker, link } from './style'
import { useHubViewer } from './HubViewerProvider'

const LEVEL = { AAA: 'Triple-A', AA: 'Double-A', 'A+': 'High-A', A: 'Single-A' } as const
const tag: React.CSSProperties = { fontSize: 10.5, fontWeight: 800, letterSpacing: '.1em', textTransform: 'uppercase', background: '#EDEAE2', color: '#3a352c', padding: '3px 8px', borderRadius: 6, whiteSpace: 'nowrap' }

export default function ProspectWatch() {
  const { viewer } = useHubViewer()
  if (viewer?.tier !== 'pro' || viewer.prospects.length === 0) return null
  return (
    <section aria-labelledby="hub-prospects-h">
      <div style={head}><div><p style={kicker}>Prospect watch</p><h2 id="hub-prospects-h" style={h2}>Your minor leaguers</h2></div><Link href={FARM_HREF} style={link}>The Farm →</Link></div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 12 }}>
        {viewer.prospects.map(p => (
          <Link key={p.id} href={p.href} style={{ display: 'grid', gap: 6, alignContent: 'start', background: '#fff', border: '1px solid #e7e2d8', borderRadius: 6, padding: '12px 16px', color: '#1A1A1A', textDecoration: 'none', minWidth: 0 }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <Headshot id={p.id} size={32} />
              <b style={{ fontSize: 16 }}>{p.name}</b>
              <span style={{ ...tag, marginLeft: 'auto' }}>{LEVEL[p.level]}{p.tracked ? ' · Tracked' : ''}</span>
            </span>
            <span style={{ fontSize: 14, lineHeight: 1.4, color: '#3a352c' }}>{p.line}{p.sample ? <span style={{ color: '#8a8275' }}> · {p.sample}</span> : null}</span>
            {p.note && <span style={{ fontSize: 12.5, color: '#8a8275' }}>{p.note}</span>}
          </Link>
        ))}
      </div>
    </section>
  )
}
