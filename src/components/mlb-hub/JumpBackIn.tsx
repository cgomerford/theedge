'use client'
// src/components/mlb-hub/JumpBackIn.tsx
//
// "Where you left off": up to three of the last things the signed-in person opened (labs, players, saved questions), from viewer_recent via /api/me/hub. Hidden when there are none, and for everyone else.
import Link from 'next/link'
import { h2, head, kicker } from './style'
import { useHubViewer } from './HubViewerProvider'
import type { JumpBackKind } from '@/lib/mlb-hub/types'

const KIND: Record<JumpBackKind, string> = { player: 'Player', lab: 'Lab', game: 'Game', ask: 'Ask the stats', saved_view: 'Saved view', farm_board: 'The Farm' }
function ago(iso: string): string {
  const m = Math.floor((Date.now() - new Date(iso).getTime()) / 60_000)
  if (!Number.isFinite(m) || m < 0) return ''
  if (m < 60) return 'Viewed just now'
  if (m < 1440) return `Viewed ${Math.floor(m / 60)}h ago`
  const d = Math.floor(m / 1440)
  return d === 1 ? 'Viewed yesterday' : `Viewed ${d} days ago`
}

export default function JumpBackIn() {
  const { viewer } = useHubViewer()
  const items = viewer?.jumpBack.slice(0, 3) ?? []
  if (items.length === 0) return null
  return (
    <section aria-labelledby="hub-jump-h">
      <div style={head}><div><p style={kicker}>Jump back in</p><h2 id="hub-jump-h" style={h2}>Where you left off</h2></div></div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 12 }}>
        {items.map(i => (
          <Link key={`${i.kind}-${i.refId}`} href={i.href} style={{ display: 'grid', gap: 4, background: '#fff', border: '1px solid #e7e2d8', borderRadius: 6, padding: '12px 14px', color: '#1A1A1A', textDecoration: 'none', minWidth: 0 }}>
            <span style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '.1em', textTransform: 'uppercase', color: '#8a8275' }}>{KIND[i.kind]}</span>
            <b style={{ fontSize: 16, lineHeight: 1.25 }}>{i.label}</b>
            <span style={{ fontSize: 13, color: '#8a8275' }}>{ago(i.viewedAt)}</span>
          </Link>
        ))}
      </div>
    </section>
  )
}
