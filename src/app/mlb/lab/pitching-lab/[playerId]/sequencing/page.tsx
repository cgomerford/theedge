// src/app/mlb/lab/pitching-lab/[playerId]/sequencing/page.tsx
//
// Canonical Pitching Lab Sequencing tab:
//   - Call an At-Bat league simulator (free signed-in)
//   - Count & Zone Ambush, Pitch Clusters, Per-Pitch "Thrown Off" reports,
//     Game-by-Game Log, and Season + Single-Game PDF Dossiers (Pro).

import type { Metadata } from 'next'
import PitcherSequenceStudio from '@/components/lab-profile/PitcherSequenceStudio'
import ShapeFrame from '@/components/lab-profile/ShapeFrame'
import LockedTab from '@/components/pro/LockedTab'
import { getPitcherSequencing } from '@/lib/lab-profile/pitcher-sequencing'
import { getMlbPerson } from '@/lib/mlb-person.server-fetch-allowed'
import { labPath, playerIdFromParam } from '@/lib/player-slug'
import { isProViewer } from '@/lib/require-pro'
import { isSignedIn } from '@/lib/require-signup'
import { noindex } from '@/lib/seo'

export const metadata: Metadata = noindex()

export default async function SequencingPage({ params }: { params: Promise<{ playerId: string }> }) {
  const { playerId } = await params
  const id = playerIdFromParam(playerId)
  const person = await getMlbPerson(id)
  const name = person?.fullName ?? 'this player'
  const base = labPath('pitching', id, person?.fullName)
  if (!(await isSignedIn())) {
    return (
      <ShapeFrame base={base} active="sequencing">
        <LockedTab name={name} />
      </ShapeFrame>
    )
  }
  const isPro = await isProViewer()
  const data = await getPitcherSequencing(id, isPro).catch(e => {
    console.error('[sequencing page] loader failed:', e)
    return null
  })
  return (
    <ShapeFrame base={base} active="sequencing">
      <PitcherSequenceStudio pitcherId={id} name={name} data={data} isPro={isPro} />
    </ShapeFrame>
  )
}
