// src/app/mlb/lab/batting-lab/[playerId]/profile/snapshot/page.tsx: the first version of the new Overview, kept for its recent games, rolling form and league map. Free.
import SnapshotView from '@/components/lab-profile/SnapshotView'

export const dynamic = 'force-dynamic'   // never cached as a page, so a database outage is not kept for a day; the league rows are cached in memory for an hour

export default async function Page({ params }: { params: Promise<{ playerId: string }> }) {
  const { playerId } = await params
  return <SnapshotView role="hitting" playerId={Number(playerId)} base={`/mlb/lab/batting-lab/${playerId}`} />
}
