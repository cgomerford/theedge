// src/app/mlb/lab/pitching-lab/[playerId]/arsenal/page.tsx
//
// Canonical Pitching Lab Arsenal tab. Free for everyone, indexable with dedicated canonical metadata;
// Pro game fields stay gated server-side inside /api/mlb/pitch-log.

import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import ArsenalBoard from '@/components/lab-profile/ArsenalBoard'
import ShapeFrame from '@/components/lab-profile/ShapeFrame'
import { getSeasonProfile, getStoredPitches } from '@/lib/lab-profile/data'
import { getPitchContext, runValues } from '@/lib/lab-profile/arsenal-context'
import { getPitcherReport } from '@/lib/pitch-shape/report'
import { getMlbPerson } from '@/lib/mlb-person.server-fetch-allowed'
import { labPath, playerIdFromParam } from '@/lib/player-slug'
import { pitchingSubPageMeta } from '../seo'

export const dynamic = 'force-dynamic'

export async function generateMetadata({ params }: { params: Promise<{ playerId: string }> }): Promise<Metadata> {
  const { playerId } = await params
  return pitchingSubPageMeta(playerId, {
    seg: 'arsenal',
    title: (name, year) => `${name} Pitch Arsenal, Movement, Velocity & Spin (${year})`,
    description: (name, team, year) =>
      `${name}${team ? ` (${team})` : ''} ${year} pitch arsenal breakdown: velocity, IVB/HB movement, spin, whiff rate, run values, and count usage by pitch type.`,
  })
}

export default async function PitchingLabArsenal({ params }: { params: Promise<{ playerId: string }> }) {
  const id = playerIdFromParam((await params).playerId)
  if (!Number.isInteger(id) || id < 100000 || id > 9999999) notFound()
  const [person, log] = await Promise.all([getMlbPerson(id), getStoredPitches('pitching', id)])
  const base = labPath('pitching', id, person?.fullName)
  if (!log) {
    return (
      <ShapeFrame base={base} active="arsenal">
        <p style={{ fontSize: 14, color: '#7B7266' }}>No tracked MLB pitches stored for him yet.</p>
      </ShapeFrame>
    )
  }
  const [context, report, line] = await Promise.all([
    log.raw ? getPitchContext(id, [...new Set(log.raw.pitches.flatMap(p => (p.gamePk == null ? [] : [p.gamePk])))]) : null,
    getPitcherReport(id, log.season),
    getSeasonProfile('pitching', id),
  ])
  // Ride and run against what his arm angle and speed usually bring: the same stored figures the Shape tab shows.
  const vsSlot = Object.fromEntries((report?.pitches ?? []).map(p => [p.type, { ride: p.ivbVsExp, run: p.hbVsExp }]))
  return <ArsenalBoard vsSlot={vsSlot} line={line?.season === log.season ? line.stats : null} rv={context ? runValues(context) : null} playerId={id} season={log.season} base={base} />
}
