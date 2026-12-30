// src/app/mlb/lab/batting-lab/[playerId]/location/page.tsx
//
// Canonical Batting Lab Location Lab tab:
//   - 17-zone strike-zone map + Swing Studio (Pro) + ABS Challenges
//   - Umpire Audit & Walks He Should Have Got (3-ball outside calls, robbed 2-strike ring-ups, gifted balls)

import HitterLocationBoard from '@/components/lab-profile/HitterLocationBoard'
import HitterUmpireAuditPanel from '@/components/lab-profile/HitterUmpireAuditPanel'
import LocationExplorer from '@/components/pitching-lab/LocationExplorer'
import LockedTab from '@/components/pro/LockedTab'
import { getStoredPitches } from '@/lib/lab-profile/data'
import { getHitterLocation } from '@/lib/lab-profile/hitter-data'
import { getHitterUmpireAudit } from '@/lib/lab-profile/hitter-umpires'
import { getLabScope } from '@/lib/lab-scope'
import { getMlbPerson } from '@/lib/mlb-person.server-fetch-allowed'
import { playerIdFromParam } from '@/lib/player-slug'
import { isProViewer } from '@/lib/require-pro'
import { isSignedIn } from '@/lib/require-signup'

export const dynamic = 'force-dynamic'

export default async function BattingLocationPage({ params }: { params: Promise<{ playerId: string }> }) {
  const id = playerIdFromParam((await params).playerId)
  const scope = await getLabScope(id)
  if (scope.minorsOnly) return <LocationExplorer id={id} role="batter" />

  const person = await getMlbPerson(id)
  const name = person?.fullName ?? 'this hitter'
  if (!(await isSignedIn())) return <LockedTab name={name} />
  const [isPro, stored] = await Promise.all([isProViewer(), getStoredPitches('hitting', id)])
  const season = stored?.season ?? new Date().getUTCFullYear()
  const [data, umpires] = await Promise.all([
    getHitterLocation(id, season, isPro),
    getHitterUmpireAudit(id).catch(() => null),
  ])

  return (
    <div style={{ display: 'grid', gap: 20 }}>
      {umpires && (
        <HitterUmpireAuditPanel audit={umpires} name={name} />
      )}
      <HitterLocationBoard data={data} name={name} isPro={isPro} />
    </div>
  )
}
