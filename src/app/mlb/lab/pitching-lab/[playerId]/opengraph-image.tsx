// Share card for a player's Pitching Lab page: name, club and the season line the page itself shows. Missing numbers are left off the card.
import { notFound } from 'next/navigation'
import { getMlbPerson } from '@/lib/mlb-person.server-fetch-allowed'
import { MLB_TEAMS } from '@/lib/teams'
import { renderOgCard, OG_SIZE } from '@/lib/seo/og-card'

export const alt = 'Pitching Lab on x9Lab'
export const size = OG_SIZE
export const contentType = 'image/png'
export const revalidate = 3600

export default async function Image({ params }: { params: Promise<{ playerId: string }> }) {
  const { playerId } = await params
  if (!/^\d{5,7}$/.test(playerId)) notFound()
  const p = await getMlbPerson(Number(playerId))
  if (!p) notFound()
  const team = MLB_TEAMS.find(t => t.id === p.teamId)
  const s = p.seasonPitching
  const stats = [
    s?.era ? { label: 'ERA', value: s.era } : null,
    s?.whip ? { label: 'WHIP', value: s.whip } : null,
    s?.strikeOuts != null ? { label: 'K', value: String(s.strikeOuts) } : null,
    s?.inningsPitched ? { label: 'IP', value: s.inningsPitched } : null,
  ].filter((x): x is { label: string; value: string } => x != null)
  return renderOgCard({ kicker: 'Pitching Lab', title: p.fullName, sub: [team?.name, p.position].filter(Boolean).join(' · '), stats, accent: team?.primary_color })
}
