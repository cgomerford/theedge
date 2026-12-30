// src/app/mlb/lab/batting-lab/[playerId]/contact/page.tsx
//
// Batting Lab Contact tab: his last three seasons as pictures, read from one nightly row per season and side (hitter_visual_season), then the Barrel Map.
// Signed-in free.

import HitterContactBoard from '@/components/lab-profile/HitterContactBoard'
import ContactVisual from '@/components/lab-profile/visual/ContactVisual'
import LockedTab from '@/components/pro/LockedTab'
import { getStoredPitches } from '@/lib/lab-profile/data'
import { getHitterContact } from '@/lib/lab-profile/hitter-contact'
import { getHitterVisual } from '@/lib/lab-profile/hitter-visual'
import { getMlbPerson } from '@/lib/mlb-person.server-fetch-allowed'
import { playerIdFromParam } from '@/lib/player-slug'
import { isSignedIn } from '@/lib/require-signup'

export const dynamic = 'force-dynamic'

export default async function Page({ params }: { params: Promise<{ playerId: string }> }) {
  const id = playerIdFromParam((await params).playerId)
  const person = await getMlbPerson(id)
  const name = person?.fullName ?? 'this hitter'
  if (!(await isSignedIn())) return <LockedTab name={name} />

  const [visual, data] = await Promise.all([
    getHitterVisual(id, 'contact'),
    getStoredPitches('hitting', id).then(s => getHitterContact(id, s?.season ?? new Date().getUTCFullYear())),
  ])
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 20 }}>
      <ContactVisual data={visual} name={name} />
      <HitterContactBoard data={data} playerId={id} name={name} mapOnly />
    </div>
  )
}
