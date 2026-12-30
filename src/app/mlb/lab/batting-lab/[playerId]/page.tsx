// src/app/mlb/lab/batting-lab/[playerId]/page.tsx
//
// Canonical Batting Lab Overview: renders the rebuilt HitterOverview for MLB hitters
// and falls back cleanly to BattingLabOverviewView for minor-league-only hitters.

import { notFound } from 'next/navigation'
import HitterOverview from '@/components/lab-profile/HitterOverview'
import BattingLabOverviewView from './OverviewView'
import { playerIdFromParam } from '@/lib/player-slug'

export const dynamic = 'force-dynamic'

export default async function BattingLabOverview({ params }: { params: Promise<{ playerId: string }> }) {
  const { playerId } = await params
  const id = playerIdFromParam(playerId)
  if (!Number.isInteger(id) || id < 100000 || id > 9999999) notFound()
  return <HitterOverview playerId={id} fallback={<BattingLabOverviewView playerId={String(id)} />} />
}
