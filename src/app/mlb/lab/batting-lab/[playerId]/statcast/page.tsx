// src/app/mlb/lab/batting-lab/[playerId]/statcast/page.tsx
//
// Canonical Batting Lab Statcast tab. Cloud SQL only, free like Overview.

import HitterStatcast from '@/components/lab-profile/HitterStatcast'
import { playerIdFromParam } from '@/lib/player-slug'

export const dynamic = 'force-dynamic'

export default async function BatterStatcastPage({ params }: { params: Promise<{ playerId: string }> }) {
  const id = playerIdFromParam((await params).playerId)
  return <HitterStatcast playerId={id} />
}
