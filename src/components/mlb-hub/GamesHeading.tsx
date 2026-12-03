'use client'
// src/components/mlb-hub/GamesHeading.tsx
//
// The games heading ("Tonight's games", or in the offseason "Games from the season" over the look-back cards): the signed-out wording for everyone until the viewer arrives, then "your team first" for a signed-in person (their clubs are moved to the front of the list).
import { h2 } from './style'
import { useHubViewer } from './HubViewerProvider'

export default function GamesHeading({ lookBack = false }: { lookBack?: boolean }) {
  const { state } = useHubViewer()
  const text = lookBack ? (state === 'in' ? 'Games from the season · your teams first' : 'Games from the season, open any of them') : state === 'in' ? 'Tonight’s games · your team first' : 'Tonight’s games, read before first pitch'
  return <h2 id="hub-games-h" style={h2}>{text}</h2>
}
