// src/app/mlb/lab/batting-lab/[playerId]/profile/setup/page.tsx
//
// Rebuilt Batting Lab AB Setup tab: pitch-by-pitch at-bat replay (free signed-in)
// and pitch-to-pitch setup patterns + transitions (Pro). Cloud SQL only.

import HitterSetupBoard from '@/components/lab-profile/HitterSetupBoard'
import LockedTab from '@/components/pro/LockedTab'
import { getHitterSetup } from '@/lib/lab-profile/hitter-setup'
import { getMlbPerson } from '@/lib/mlb-person.server-fetch-allowed'
import { playerIdFromParam } from '@/lib/player-slug'
import { isProViewer } from '@/lib/require-pro'
import { isSignedIn } from '@/lib/require-signup'

export const dynamic = 'force-dynamic'

export default async function Page({ params }: { params: Promise<{ playerId: string }> }) {
  const id = playerIdFromParam((await params).playerId)
  const person = await getMlbPerson(id)
  const name = person?.fullName ?? 'this hitter'
  if (!(await isSignedIn())) return <LockedTab name={name} />
  const isPro = await isProViewer()
  const data = await getHitterSetup(id, isPro)
  return <HitterSetupBoard data={data} name={name} isPro={isPro} />
}
