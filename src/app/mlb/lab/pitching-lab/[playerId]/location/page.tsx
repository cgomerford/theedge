// src/app/mlb/lab/pitching-lab/[playerId]/location/page.tsx
//
// Canonical Pitching Lab Location tab: command scorecard, miss map, zone areas (free signed-in),
// and release-to-location / fatigue tracking (Pro). Pro fields are never read or sent to non-Pro viewers.

import type { Metadata } from 'next'
import LocationBoard from '@/components/lab-profile/LocationBoard'
import ShapeFrame from '@/components/lab-profile/ShapeFrame'
import LockedTab from '@/components/pro/LockedTab'
import { getLocation } from '@/lib/lab-profile/location'
import { getMlbPerson } from '@/lib/mlb-person.server-fetch-allowed'
import { labPath, playerIdFromParam } from '@/lib/player-slug'
import { isProViewer } from '@/lib/require-pro'
import { isSignedIn } from '@/lib/require-signup'
import { noindex } from '@/lib/seo'

export const metadata: Metadata = noindex()

export default async function PitchingLabLocation({ params }: { params: Promise<{ playerId: string }> }) {
  const { playerId } = await params
  const id = playerIdFromParam(playerId)
  const person = await getMlbPerson(id)
  const name = person?.fullName ?? 'this player'
  const base = labPath('pitching', id, person?.fullName)
  if (!(await isSignedIn())) return <ShapeFrame base={base} active="location"><LockedTab name={name} /></ShapeFrame>
  const isPro = await isProViewer()
  const data = await getLocation(id, isPro)
  return <ShapeFrame base={base} active="location"><LocationBoard data={data} isPro={isPro} /></ShapeFrame>
}
