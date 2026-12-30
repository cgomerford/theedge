// src/app/mlb/lab/batting-lab/[playerId]/(member)/spray/page.tsx
//
// Rebuilt Batting Lab Spray, Defense Hit Into, Gap Hitting, Infield Setup & 30-Park 3D Ballpark tab.
// Migrated off legacy Supabase batter_spray onto Cloud SQL (mlb_batted_ball_field + savant_cache_gcp).

import HitterDefenseAndParkBoard from '@/components/lab-profile/HitterDefenseAndParkBoard'
import { getHitterBatted } from '@/lib/lab-profile/hitter-batted'
import { labBatterId } from '@/lib/lab-player'
import { getMlbPerson } from '@/lib/mlb-person.server-fetch-allowed'

export const dynamic = 'force-dynamic'

export default async function BattingSprayPage({ params }: { params: Promise<{ playerId: string }> }) {
  const { playerId: requested } = await params
  const id = await labBatterId(Number(requested))
  const person = await getMlbPerson(id)
  const name = person?.fullName ?? 'this hitter'
  const data = await getHitterBatted(id, person?.teamId ?? null)

  if (!data) {
    return <p style={{ fontSize: 14, color: '#6E6E73' }}>No batted-ball defense or spray coordinates stored for {name} yet.</p>
  }

  return (
    <HitterDefenseAndParkBoard data={data} name={name} />
  )
}
