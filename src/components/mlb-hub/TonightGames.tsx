// src/components/mlb-hub/TonightGames.tsx
//
// The hub's game cards: one card per game from the snapshot (HubSnapshot.games). Server component, no data of its own, no cookies: whether the viewer is Pro and what they follow arrive as props.
// Each card: "ATL at PHI", the first-pitch line the snapshot job already formatted (ET and PT), the probable pitchers once posted, and a link to the pre-game read.
// The cards sit four to a row on wide screens and the last row stretches to fill, so a night with 9 or 11 games leaves no empty slot. Games for followed clubs come first. A game whose probable pitcher is followed carries a small tag with his name (only probables are known at snapshot time, not the lineup, so hitters are not tagged).
// A finished game (HubGame.final, used for the offseason "look back" cards) shows the score and links to its post-game report instead of the pre-game read.
// matchup_line shows only for Pro and only when the snapshot has one. No games (off-season, an off day): renders nothing, and the page decides what goes there.
import Link from 'next/link'
import type { HubGame } from '@/lib/mlb-hub/types'

const MUTE = '#8a8275'

export default function TonightGames({ games, isPro, followedTeamIds = [], followedPlayerIds = [] }: {
  games: HubGame[]
  isPro: boolean                    // required: never defaulted (CLAUDE.md §4)
  followedTeamIds?: number[]
  followedPlayerIds?: number[]
}) {
  if (games.length === 0) return null

  const teams = new Set(followedTeamIds), players = new Set(followedPlayerIds)
  const followedClub = (g: HubGame) => teams.has(g.away.id) || teams.has(g.home.id)
  // followed clubs first; within each group the snapshot's own order (first pitch) is kept
  const ordered = [...games].sort((a, b) => Number(followedClub(b)) - Number(followedClub(a)) || a.firstPitch.localeCompare(b.firstPitch))

  return (
    <div className="hub-games" role="list">
      <style>{`.hub-games{display:flex;flex-wrap:wrap;gap:12px}.hub-games>article{flex:1 1 calc(25% - 9px);min-width:230px}`}</style>
      {ordered.map(g => {
        const followedPitchers = [g.probables.away, g.probables.home].filter((p): p is NonNullable<typeof p> => !!p && players.has(p.id))
        const line = isPro && g.matchup_line ? g.matchup_line : null
        return (
          <article key={g.gamePk} role="listitem" style={{ background: '#fff', border: '1px solid #e7e2d8', borderRadius: 6, padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 }}>
            <div style={{ fontSize: 20, fontWeight: 800, letterSpacing: '-.01em' }}>{g.away.abbr} <span style={{ fontWeight: 500 }}>at</span> {g.home.abbr}</div>
            <div style={{ fontSize: 13.5, color: '#5b5347', fontVariantNumeric: 'tabular-nums' }}>{g.timeLabel}</div>
            {g.final && <div style={{ fontSize: 15, fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}>{g.away.abbr} {g.final.awayScore}, {g.home.abbr} {g.final.homeScore}</div>}
            {(g.probables.away || g.probables.home) && (
              <div style={{ fontSize: 13.5, display: 'grid', gap: 2 }}>
                {g.probables.away && <div><span style={{ color: MUTE }}>{g.away.abbr}</span> {g.probables.away.name}</div>}
                {g.probables.home && <div><span style={{ color: MUTE }}>{g.home.abbr}</span> {g.probables.home.name}</div>}
              </div>
            )}
            {followedPitchers.map(p => (
              <span key={p.id} style={{ alignSelf: 'flex-start', fontSize: 11.5, fontWeight: 800, background: '#FDE047', color: '#1A1A1A', borderRadius: 6, padding: '2px 8px' }}>You follow {p.name}</span>
            ))}
            {line && <p style={{ margin: '2px 0 0', fontSize: 13.5, lineHeight: 1.45, color: '#3a352c' }}>{line}</p>}
            <Link href={g.final ? `/mlb/${g.slug}/postgame` : `/mlb/${g.slug}`} style={{ marginTop: 'auto', paddingTop: 6, fontSize: 14, fontWeight: 800, color: '#B83A0E', textDecoration: 'none' }}>{g.final ? 'Post-game report →' : 'Pre-game read →'}</Link>
          </article>
        )
      })}
    </div>
  )
}
