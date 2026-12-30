// src/app/mlb/lab/pitching-lab/[playerId]/(pro)/layout.tsx
//
// ProGate layout for Pitching Lab H2H, wrapped inside ShapeFrame so the left LabRail stays present.

import type { Metadata } from 'next'
import ShapeFrame from '@/components/lab-profile/ShapeFrame'
import DemoFrame from '@/components/pro/DemoFrame'
import LockedTab from '@/components/pro/LockedTab'
import ProGate from '@/components/pro/ProGate'
import { getMlbPerson } from '@/lib/mlb-person.server-fetch-allowed'
import { labPath, playerIdFromParam } from '@/lib/player-slug'
import { isSignedIn } from '@/lib/require-signup'
import { noindex } from '@/lib/seo'

export const metadata: Metadata = noindex()

export default async function ProPitchingTabs({ children, params }: { children: React.ReactNode; params: Promise<{ playerId: string }> }) {
  const { playerId } = await params
  const id = playerIdFromParam(playerId)
  const person = await getMlbPerson(id)
  const name = person?.fullName ?? 'this player'
  const base = labPath('pitching', id, person?.fullName)
  if (!(await isSignedIn())) return <ShapeFrame base={base} active="h2h"><LockedTab name={name} /></ShapeFrame>
  return (
    <ShapeFrame base={base} active="h2h">
      <div style={{ margin: '0 auto' }}>
        <ProGate
          feature="pitching_lab"
          entityId={String(id)}
          source="pitching_lab"
          claim
          shell={<DemoFrame lab="pitching" realName={name}>{children}</DemoFrame>}
          who={{ lab: 'pitching', name }}
          full={async () => children}
        />
      </div>
    </ShapeFrame>
  )
}
