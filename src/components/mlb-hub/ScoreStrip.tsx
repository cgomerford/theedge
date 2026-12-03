// src/components/mlb-hub/ScoreStrip.tsx
//
// The slim strip across the top of the hub, like a ballpark scoreboard: tonight's games in a row (clubs and first-pitch time, each opening its pre-game read). Games only: the key dates have their own
// section (KeyDates), so they are never shown twice. Server component, no viewer. It scrolls sideways when the row is longer than the screen. No games: renders nothing.
import Link from 'next/link'
import { kicker } from './style'
import type { HubGame } from '@/lib/mlb-hub/types'

export default function ScoreStrip({ games: all }: { games: HubGame[] }) {
  const games = all.filter(g => !g.final)   // the offseason look-back games are finished games, not "tonight"
  if (games.length === 0) return null
  const cell: React.CSSProperties = { flex: 'none', padding: '8px 14px', borderLeft: '1px solid #e7e2d8', color: '#1A1A1A', textDecoration: 'none', display: 'grid', gap: 1, minWidth: 120 }
  return (
    <section aria-label="Tonight" style={{ background: '#fff', border: '1px solid #e7e2d8', borderRadius: 6, display: 'flex', alignItems: 'stretch', overflow: 'hidden' }}>
      <div style={{ flex: 'none', padding: '8px 14px', display: 'flex', alignItems: 'center' }}><span style={kicker}>Tonight</span></div>
      <div style={{ display: 'flex', overflowX: 'auto', minWidth: 0 }}>
        {games.map(g => (
          <Link key={g.gamePk} href={`/mlb/${g.slug}`} style={cell}>
            <b style={{ fontSize: 14 }}>{g.away.abbr} <span style={{ fontWeight: 500 }}>at</span> {g.home.abbr}</b>
            <span style={{ fontSize: 12, color: '#8a8275', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>{g.timeLabel.split(' · ')[0]}</span>
          </Link>
        ))}
      </div>
    </section>
  )
}
