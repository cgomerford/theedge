// src/app/mlb/lab/pitching-lab/[playerId]/shape/page.tsx
//
// Canonical Pitching Lab Shape tab inside ShapeFrame. Uses ProGate feature 'pitch_shape' (shared with Pitch Shape Lab).

import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import ShapeFrame from '@/components/lab-profile/ShapeFrame'
import ShapeSection, { type ShapeSectionSP } from '@/components/lab-profile/ShapeSection'
import { getMlbPerson } from '@/lib/mlb-person.server-fetch-allowed'
import { labPath, playerIdFromParam } from '@/lib/player-slug'
import { HIDDEN_PITCHING_TABS, PRERELEASE_HIDDEN } from '@/lib/release-flags'
import { noindex } from '@/lib/seo'

export const metadata: Metadata = noindex()

export default async function ShapeTab({ params, searchParams }: { params: Promise<{ playerId: string }>; searchParams: Promise<ShapeSectionSP> }) {
  const { playerId } = await params
  if (PRERELEASE_HIDDEN && HIDDEN_PITCHING_TABS.includes('shape')) redirect(`/mlb/lab/pitching-lab/${playerId}`)
  const id = playerIdFromParam(playerId)
  const person = await getMlbPerson(id)
  const base = labPath('pitching', id, person?.fullName)
  return (
    <ShapeFrame base={base} active="shape">
      <ShapeSection playerId={String(id)} sp={await searchParams} base={`${base}/shape`} />
    </ShapeFrame>
  )
}
