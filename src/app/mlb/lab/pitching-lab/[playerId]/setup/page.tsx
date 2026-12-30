// src/app/mlb/lab/pitching-lab/[playerId]/setup/page.tsx
//
// Canonical Pitching Lab AB Setup tab: replay any at-bat on the hitter's zones (free signed-in),
// and follow-up tendencies / contact maps (Pro). Swing data is never read or sent to non-Pro viewers.

import type { Metadata } from 'next'
import SetupBoard from '@/components/lab-profile/SetupBoard'
import ShapeFrame from '@/components/lab-profile/ShapeFrame'
import LockedTab from '@/components/pro/LockedTab'
import { getSetup } from '@/lib/lab-profile/setup'
import { getMlbPerson } from '@/lib/mlb-person.server-fetch-allowed'
import { labPath, playerIdFromParam } from '@/lib/player-slug'
import { isProViewer } from '@/lib/require-pro'
import { isSignedIn } from '@/lib/require-signup'
import { noindex } from '@/lib/seo'

export const metadata: Metadata = noindex()

export default async function PitcherSetupPage({ params }: { params: Promise<{ playerId: string }> }) {
  const { playerId } = await params
  const id = playerIdFromParam(playerId)
  const person = await getMlbPerson(id)
  const name = person?.fullName ?? 'this player'
  const base = labPath('pitching', id, person?.fullName)
  if (!(await isSignedIn())) return <ShapeFrame base={base} active="setup"><LockedTab name={name} /></ShapeFrame>
  const isPro = await isProViewer()
  const data = await getSetup(id, isPro)
  return <ShapeFrame base={base} active="setup"><SetupBoard data={data} isPro={isPro} /></ShapeFrame>
}
