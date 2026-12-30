// src/app/mlb/lab/batting-lab/[playerId]/profile/similar/page.tsx
//
// Rebuilt Batting Lab Similar Hitters tab: 4-pillar MLB hitter similarity (Swing DNA, Contact Quality,
// Plate Discipline, Batted-Ball Shape) computed live from Cloud SQL with hourly caching.

import HitterSimilarBoard from '@/components/lab-profile/HitterSimilarBoard'
import { getSimilarHitters } from '@/lib/lab-profile/hitter-similar'
import { playerIdFromParam } from '@/lib/player-slug'
import { isProViewer } from '@/lib/require-pro'

export const dynamic = 'force-dynamic'

export default async function Page({ params }: { params: Promise<{ playerId: string }> }) {
  const id = playerIdFromParam((await params).playerId)
  const [data, isPro] = await Promise.all([getSimilarHitters(id), isProViewer()])
  return <HitterSimilarBoard data={data} isPro={isPro} />
}
