'use client'
// src/components/mlb-hub/ViewerGames.tsx
//
// TonightGames for a signed-in person: the same game list (it comes from the cached page, no refetch) with their clubs first and their pitchers tagged. For a signed-out visitor and while the call is out it
// renders exactly what the server rendered, because the followed lists are empty until the viewer arrives. Free viewers never get the matchup line (isPro stays false here).
import TonightGames from './TonightGames'
import { useHubViewer } from './HubViewerProvider'
import type { HubGame } from '@/lib/mlb-hub/types'

export default function ViewerGames({ games }: { games: HubGame[] }) {
  const { viewer } = useHubViewer()
  const follows = viewer?.follows ?? []
  return <TonightGames games={games} isPro={viewer?.tier === 'pro'} followedTeamIds={follows.filter(f => f.kind === 'team').map(f => f.id).concat(viewer?.team ? [viewer.team.id] : [])} followedPlayerIds={follows.filter(f => f.kind === 'player').map(f => f.id)} />
}
