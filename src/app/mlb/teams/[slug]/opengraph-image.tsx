// Share card for a club page: the club's name, league and division. No numbers on it, so nothing here can be stale.
import { notFound } from 'next/navigation'
import { findTeamBySlug } from '@/lib/teams'
import { renderOgCard, OG_SIZE } from '@/lib/seo/og-card'

export const alt = 'MLB club page on x9Lab'
export const size = OG_SIZE
export const contentType = 'image/png'

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const team = findTeamBySlug(slug)
  if (!team) notFound()
  return renderOgCard({ kicker: 'MLB club desk', title: team.name, sub: `${team.league} ${team.division}`, stats: [], accent: team.primary_color })
}
