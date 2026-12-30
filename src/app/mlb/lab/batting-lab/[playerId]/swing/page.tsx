// src/app/mlb/lab/batting-lab/[playerId]/swing/page.tsx
//
// Batting Lab Swing tab: his last three seasons as pictures, read from one nightly row per season and side (hitter_visual_season),
// then his results by the pitcher's release point and extension.

import HitterReleaseSplitsCard from '@/components/lab-profile/HitterReleaseSplitsCard'
import SwingVisual from '@/components/lab-profile/visual/SwingVisual'
import LockedTab from '@/components/pro/LockedTab'
import { getStoredPitches } from '@/lib/lab-profile/data'
import { getHitterReleaseSplits } from '@/lib/lab-profile/hitter-release-splits'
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

  const [data, releaseSplits] = await Promise.all([
    getHitterVisual(id, 'swing'),
    getStoredPitches('hitting', id).then(s => getHitterReleaseSplits(id, s?.season ?? new Date().getUTCFullYear())).catch(() => null),
  ])

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 20 }}>
      <SwingVisual data={data} name={name} />
      {releaseSplits && <HitterReleaseSplitsCard splits={releaseSplits} name={name} />}
    </div>
  )
}
