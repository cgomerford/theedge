// Share card for a player's Batting Lab page: name, club and the season line the page itself shows. Missing numbers are left off the card.
import { notFound } from 'next/navigation'
import { getMlbPerson } from '@/lib/mlb-person.server-fetch-allowed'
import { MLB_TEAMS } from '@/lib/teams'
import { renderOgCard, OG_SIZE } from '@/lib/seo/og-card'

export const alt = 'Batting Lab on x9Lab'
export const size = OG_SIZE
export const contentType = 'image/png'
export const revalidate = 3600

export default async function Image({ params }: { params: Promise<{ playerId: string }> }) {
  const { playerId } = await params
  if (!/^\d{5,7}$/.test(playerId)) notFound()
  const p = await getMlbPerson(Number(playerId))
  if (!p) notFound()
  const team = MLB_TEAMS.find(t => t.id === p.teamId)
  const h = p.seasonHitting
  const stats = [
    h?.avg ? { label: 'AVG', value: h.avg } : null,
    h?.ops ? { label: 'OPS', value: h.ops } : null,
    h?.homeRuns != null ? { label: 'HR', value: String(h.homeRuns) } : null,
    h?.rbi != null ? { label: 'RBI', value: String(h.rbi) } : null,
  ].filter((x): x is { label: string; value: string } => x != null)
  return renderOgCard({ kicker: 'Batting Lab', title: p.fullName, sub: [team?.name, p.position].filter(Boolean).join(' · '), stats, accent: team?.primary_color })
}
