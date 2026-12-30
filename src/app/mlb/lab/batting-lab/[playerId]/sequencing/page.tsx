// src/app/mlb/lab/batting-lab/[playerId]/sequencing/page.tsx
//
// Rebuilt Batting Lab Sequencing, Situational & Scouting Dossier Studio:
//   - All 12 counts vs MLB baselines, 8 base-runner states + RISP, Outs (0/1/2), Score Leverage
//   - Linked Catcher's-View Zone & Pitch Mix + Bat Tracking Mechanics -> Results
//   - Full Game-by-Game Log + 2-Pitch Sequence Finder
//   - 1-click Season PDF Dossier, Executive Summary PDF & Single-Game Deep PDF exports
// Cloud SQL only.

import HitterSequenceStudio from '@/components/lab-profile/HitterSequenceStudio'
import LockedTab from '@/components/pro/LockedTab'
import { getHitterBatted } from '@/lib/lab-profile/hitter-batted'
import { getHitterSequencing } from '@/lib/lab-profile/hitter-sequencing'
import { getHitterUmpireAudit } from '@/lib/lab-profile/hitter-umpires'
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
  const [data, batted, umpires] = await Promise.all([
    getHitterSequencing(id),
    getHitterBatted(id, person?.teamId ?? null).catch(() => null),
    getHitterUmpireAudit(id).catch(() => null),
  ])
  if (!data) {
    return <p style={{ fontSize: 14, color: '#6E6E73' }}>No stored pitch-by-pitch sequencing data on file for {name} yet.</p>
  }
  return <HitterSequenceStudio data={data} batted={batted} umpires={umpires} isPro={isPro} />
}
