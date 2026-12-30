// src/app/mlb/lab/pitching-lab/[playerId]/location/page.tsx — Pitching Lab Location
//
// 2026-12-08: the Location tab is a dashboard in the Arsenal tab's frame (LocationDashboard): 17 zones (the strike zone as 3 x 3 plus a ring of
// 8 outside), every metric group (usage, swing decisions, results, contact quality), and why: which pitches, the count, the hitter's side.
// Rendered on the server with no cookies, headers or search params, so it is cached per player like the Arsenal.
// A pitcher with no MLB season line (minor leaguers) keeps the earlier Location view (LocationLegacy.tsx).
import { notFound } from 'next/navigation'
import { getPlayerPageData } from '@/lib/player-page'
import { getPitcherKpis } from '@/lib/pitching-lab/kpis'
import { labPath } from '@/lib/player-slug'
import LocationDashboard from '@/components/pitching-lab/dashboard/LocationDashboard'
import LocationLegacy from './LocationLegacy'

export const revalidate = 86400
export async function generateStaticParams() { return [] }

export default async function PitchingLabLocation({ params }: { params: Promise<{ playerId: string }> }) {
  const rawId = (await params).playerId
  if (!/^\d{5,7}$/.test(rawId)) notFound()
  const playerId = Number(rawId)
  const data = await getPlayerPageData(playerId)
  if (!data) notFound()
  const kpis = await getPitcherKpis(playerId)
  if (!kpis) return <LocationLegacy />
  return <LocationDashboard playerId={playerId} season={kpis.season} base={labPath('pitching', playerId, data.identity.fullName)} />
}
