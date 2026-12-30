// src/app/mlb/lab/pitching-lab/[playerId]/page.tsx
//
// Canonical Pitching Lab Overview: renders the new PitcherOverview for MLB pitchers
// and falls back cleanly to the level overview inside ShapeFrame for minor-league-only pitchers.

import { notFound } from 'next/navigation'
import PitcherOverview from '@/components/lab-profile/PitcherOverview'
import PitchingLabOverviewView from './OverviewView'
import { playerIdFromParam } from '@/lib/player-slug'

export const dynamic = 'force-dynamic'

export default async function PitchingLabOverview({ params }: { params: Promise<{ playerId: string }> }) {
  const { playerId } = await params
  const id = playerIdFromParam(playerId)
  if (!Number.isInteger(id) || id < 100000 || id > 9999999) notFound()
  return <PitcherOverview playerId={id} fallback={<PitchingLabOverviewView playerId={String(id)} />} />
}
