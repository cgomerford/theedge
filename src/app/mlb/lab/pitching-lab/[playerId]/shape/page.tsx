// src/app/mlb/lab/pitching-lab/[playerId]/shape/page.tsx
//
// Pitching Lab → Shape tab. SERVER page with its own ProGate: feature 'pitch_shape', the SAME look Pitch Shape Lab uses for this
// pitcher, so opening this tab and opening the pitcher in Pitch Shape Lab cost one look between them. It lives outside the (pro)
// route group so it does not also claim 'pitching_lab'. Shape data is only read once the gate allows it. Locked-out visitors see
// the same tab on a sample pitcher, labelled as an example.

import ProGate from '@/components/pro/ProGate'
import DemoFrame from '@/components/pro/DemoFrame'
import { getShapeLabData } from '@/lib/pitch-shape/data'
import ShapeLab from '@/components/pitch-shape/ShapeLab'
import { Card, Empty } from '@/components/team/ui'
import { getMlbPerson } from '@/lib/mlb-person.server-fetch-allowed'
import { isSignedIn } from '@/lib/require-signup'
import LockedTab from '@/components/pro/LockedTab'
import { demoSnapshot } from '@/lib/lab-demo-server'
import PitchShapeContent, { type SP } from '@/components/pitch-shape/PitchShapeContent'
import { getPitcherRepertoire } from '@/lib/pitch-shape/data'
import { seasonFor } from '@/lib/pitch-shape/cells-for'
import { isProViewer } from '@/lib/require-pro'
import { LEVELS, parseLevel, type Level } from '@/lib/milb-shape/levels'
import { redirect } from 'next/navigation'
import { PRERELEASE_HIDDEN } from '@/lib/release-flags'

async function sampleShape() {
  const data = demoSnapshot<Awaited<ReturnType<typeof getShapeLabData>>>('shape')   // stored sample, never a live read
  return data ? <ShapeLab data={data} isPro /> : <Card title="Pitch Shape"><Empty>No example available right now.</Empty></Card>
}

export default async function ShapeTab({ params, searchParams }: { params: Promise<{ playerId: string }>; searchParams: Promise<SP> }) {
  const { playerId } = await params
  if (PRERELEASE_HIDDEN) redirect(`/mlb/lab/pitching-lab/${playerId}`)   // tab held back from the live site (src/lib/release-flags.ts)
  const sp = await searchParams
  const person = await getMlbPerson(Number(playerId))
  const name = person?.fullName ?? 'this player'
  // Signed out: this tab needs an account; nothing is read or rendered.
  if (!(await isSignedIn())) return <LockedTab name={name} />
  return (
    <div style={{ margin: '0 auto' }}>
      <ProGate
        feature="pitch_shape" entityId={playerId} source="pitch_shape" claim who={{ lab: 'pitching', name }}
        shell={async () => <DemoFrame lab="pitching" realName={name}>{await sampleShape()}</DemoFrame>}
        full={async () => {
          // The same view as the Pitch Shape Lab page for this pitcher: his story tabs, his shape on the league map, who else throws it, why the results. The level is the one in the address, else the first level
          // (MLB first, then the minor levels) where we hold shape for him; with none at all the lab view says so.
          const pro = await isProViewer()
          let level: Level = parseLevel(sp.level)
          if (!sp.level) {
            for (const l of LEVELS) { const r = await getPitcherRepertoire(Number(playerId), await seasonFor(l), pro, l); if (r && r.rows.length + r.lockedTypes > 0) { level = l; break } }
          }
          return <PitchShapeContent sp={{ ...sp, pitcher: playerId, level }} base={`/mlb/lab/pitching-lab/${playerId}/shape`} />
        }}
      />
    </div>
  )
}
