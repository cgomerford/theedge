// src/app/mlb/lab/pitching-lab/[playerId]/arsenal/page.tsx — Pitching Lab Arsenal
//
// 2026-12-08: the Arsenal tab is a dashboard in the Overview's frame (ArsenalDashboard): pitch picker, location heatmaps, release point,
// flight, selection over the season / by situation / against each club, and a Pro 9:16 story card. Rendered on the server with no cookies,
// headers or search params, so it is cached per player like the Overview; Pro is asked of the server in the browser, and Pro-only game
// fields are gated in /api/mlb/pitch-log.
// A pitcher with no MLB season line (minor leaguers) keeps the earlier Arsenal view (ArsenalLegacy.tsx).
import { notFound } from 'next/navigation'
import { getPlayerPageData } from '@/lib/player-page'
import { getPitcherKpis } from '@/lib/pitching-lab/kpis'
import { labPath } from '@/lib/player-slug'
import { MLB_TEAMS } from '@/lib/teams'
import ArsenalDashboard from '@/components/pitching-lab/dashboard/ArsenalDashboard'
import ArsenalLegacy from './ArsenalLegacy'

export const revalidate = 86400
export async function generateStaticParams() { return [] }

export default async function PitchingLabArsenal({ params }: { params: Promise<{ playerId: string }> }) {
  const rawId = (await params).playerId
  if (!/^\d{5,7}$/.test(rawId)) notFound()
  const playerId = Number(rawId)
  const data = await getPlayerPageData(playerId)
  if (!data) notFound()
  const kpis = await getPitcherKpis(playerId)
  if (!kpis) return <ArsenalLegacy />
  const club = MLB_TEAMS.find(t => t.id === data.identity.currentTeam?.id)
  const subject = { id: playerId, name: data.identity.fullName ?? '', age: data.identity.currentAge ?? null, teamId: club?.id ?? null, teamName: club?.name ?? null, teamColor: club?.primary_color ?? null, teamText: club?.text_on_primary ?? null }
  return <ArsenalDashboard playerId={playerId} season={kpis.season} base={labPath('pitching', playerId, data.identity.fullName)} subject={subject} />
}
