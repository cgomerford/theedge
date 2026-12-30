// src/app/mlb/lab/pitching-lab/[playerId]/statcast/page.tsx
//
// Canonical Pitching Lab Statcast tab. Free for everyone, indexable with dedicated canonical metadata.

import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import PitcherStatcast from '@/components/lab-profile/PitcherStatcast'
import { playerIdFromParam } from '@/lib/player-slug'
import { pitchingSubPageMeta } from '../seo'

export const dynamic = 'force-dynamic'

export async function generateMetadata({ params }: { params: Promise<{ playerId: string }> }): Promise<Metadata> {
  const { playerId } = await params
  return pitchingSubPageMeta(playerId, {
    seg: 'statcast',
    title: (name, year) => `${name} Statcast, Exit Velocity, Barrels & Expected Stats (${year})`,
    description: (name, team, year) =>
      `${name}${team ? ` (${team})` : ''} ${year} Statcast pitching profile: xERA, xwOBA, exit velocity, barrel rate, batted-ball spray map, and percentile rankings.`,
  })
}

export default async function PitcherStatcastPage({ params }: { params: Promise<{ playerId: string }> }) {
  const id = playerIdFromParam((await params).playerId)
  if (!Number.isInteger(id) || id < 100000 || id > 9999999) notFound()
  return <PitcherStatcast playerId={id} />
}
