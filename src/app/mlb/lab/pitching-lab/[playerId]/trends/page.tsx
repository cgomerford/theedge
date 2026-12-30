// src/app/mlb/lab/pitching-lab/[playerId]/trends/page.tsx
//
// Canonical Pitching Lab Trends tab: eight everyday rolling trends (free signed-in)
// and weather/park conditions + deeper layers (Pro).

import type { Metadata } from 'next'
import ShapeFrame from '@/components/lab-profile/ShapeFrame'
import TrendsBoard from '@/components/lab-profile/TrendsBoard'
import type { Event } from '@/components/lab-profile/trendsData'
import LockedTab from '@/components/pro/LockedTab'
import { getConditions } from '@/lib/lab-profile/conditions'
import { getJourney } from '@/lib/lab-profile/journey'
import { getMlbPerson } from '@/lib/mlb-person.server-fetch-allowed'
import { labPath, playerIdFromParam } from '@/lib/player-slug'
import { isProViewer } from '@/lib/require-pro'
import { isSignedIn } from '@/lib/require-signup'
import { noindex } from '@/lib/seo'

export const metadata: Metadata = noindex()

export default async function TrendsPage({ params }: { params: Promise<{ playerId: string }> }) {
  const { playerId } = await params
  const id = playerIdFromParam(playerId)
  const person = await getMlbPerson(id)
  const name = person?.fullName ?? 'this player'
  const base = labPath('pitching', id, person?.fullName)
  if (!(await isSignedIn())) return <ShapeFrame base={base} active="trends"><LockedTab name={name} /></ShapeFrame>
  const [isPro, journey] = await Promise.all([
    isProViewer(),
    getJourney(id).catch(e => { console.error('[trends] journey failed:', e); return null }),
  ])
  const conditions = isPro ? await getConditions(id) : null
  const events = (journey?.chapters ?? []).flatMap<Event>(c => {
    if (c.kind === 'trade' && c.date) return [{ kind: 'trade', date: c.date, end: null, text: c.detail }]
    if (c.kind !== 'injury' || !c.date) return []
    const back = c.log?.filter(e => /activated|reinstated|returned/i.test(e.text)).at(-1)?.date ?? null
    return [{ kind: 'il', date: c.date, end: back, text: c.log?.[0]?.text ?? c.detail }]
  })
  return (
    <ShapeFrame base={base} active="trends">
      <TrendsBoard id={id} name={name} isPro={isPro} events={events} conditions={conditions} />
    </ShapeFrame>
  )
}
