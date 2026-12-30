// src/app/mlb/lab/pitching-lab/[playerId]/(pro)/overlay/page.tsx — Pitching Lab Hot Zone Overlay
//
// 2026-12-08: the overlay is a dashboard on the Location tab's premise (OverlayDashboard): his 17-zone locations laid over the hot zones of
// lefties, righties (the precomputed league table) or one hitter (his pitch log), zone by zone "who wins", by pitch and by count.
// Gated by the (pro) layout. A pitcher with no MLB season line (minor leaguers) keeps the earlier overlay (OverlayLegacy.tsx).
import { notFound } from 'next/navigation'
import { getPlayerPageData } from '@/lib/player-page'
import { getPitcherKpis } from '@/lib/pitching-lab/kpis'
import OverlayDashboard from '@/components/pitching-lab/dashboard/OverlayDashboard'
import OverlayLegacy from './OverlayLegacy'

export default async function PitchingLabOverlay({ params }: { params: Promise<{ playerId: string }> }) {
  const rawId = (await params).playerId
  if (!/^\d{5,7}$/.test(rawId)) notFound()
  const playerId = Number(rawId)
  const data = await getPlayerPageData(playerId)
  if (!data) notFound()
  const kpis = await getPitcherKpis(playerId)
  if (!kpis) return <OverlayLegacy />
  return <OverlayDashboard playerId={playerId} season={kpis.season} />
}
