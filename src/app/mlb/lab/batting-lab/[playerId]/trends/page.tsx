// src/app/mlb/lab/batting-lab/[playerId]/profile/trends/page.tsx
//
// Rebuilt Batting Lab Trends tab: PA-weighted rolling trends + monthly breakdown (free signed-in)
// and rolling Attack Angle / Swing Length mechanics (Pro). Cloud SQL only.

import HitterTrendsBoard from '@/components/lab-profile/HitterTrendsBoard'
import type { Event } from '@/components/lab-profile/trendsData'
import LockedTab from '@/components/pro/LockedTab'
import { getSeasonProfile, getStoredPitches } from '@/lib/lab-profile/data'
import { getHitterGameTrends } from '@/lib/lab-profile/hitter-data'
import { getJourney } from '@/lib/lab-profile/journey'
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

  const [isPro, stored, seasonProfile, journey] = await Promise.all([
    isProViewer(),
    getStoredPitches('hitting', id),
    getSeasonProfile('hitting', id),
    getJourney(id, 'hitting').catch(() => null),
  ])

  const season = stored?.season ?? seasonProfile?.season ?? new Date().getUTCFullYear()
  const rows = await getHitterGameTrends(id, season, isPro)

  const medians: Record<string, number | null> = {}
  for (const sw of seasonProfile?.swarms ?? []) {
    medians[sw.key] = sw.median
  }

  const events = (journey?.chapters ?? []).flatMap<Event>(c => {
    if (c.kind === 'trade' && c.date) return [{ kind: 'trade', date: c.date, end: null, text: c.detail }]
    if (c.kind !== 'injury' || !c.date) return []
    const back = c.log?.filter(e => /activated|reinstated|returned/i.test(e.text)).at(-1)?.date ?? null
    return [{ kind: 'il', date: c.date, end: back, text: c.log?.[0]?.text ?? c.detail }]
  })

  return (
    <HitterTrendsBoard
      rows={rows}
      name={name}
      season={season}
      isPro={isPro}
      events={events}
      medians={medians}
    />
  )
}
