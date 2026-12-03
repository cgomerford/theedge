// src/app/mlb/players/[id]/at/[level]/page.tsx
//
// The player page at one level (aaa, aa, higha, a, rk, winter). Visitors never see this address: next.config.ts rewrites /mlb/players/<id>?level=<key> to it, so the level is a path segment and the page can be cached
// (reading ?level= directly would make every request dynamic). An unknown level goes to the player's own page. Same metadata and body as page.tsx.
import { permanentRedirect } from 'next/navigation'
import { LEVELS } from '@/lib/levels'
import { getPlayerPageData } from '@/lib/player-page'
import { parsePlayerParam, playerPath } from '@/lib/player-slug'
import PlayerPageView from '../../PlayerPageView'

export { generateMetadata } from '../../page'

export const revalidate = 3600
// Empty list = build none up front; each player's page is generated on its first request, then cached (this is what lets a [id] page be cached at all).
export async function generateStaticParams() { return [] }

export default async function PlayerLevelPage({ params }: { params: Promise<{ id: string; level: string }> }) {
  const { id: param, level } = await params
  if (!LEVELS.some(l => l.key === level)) {
    // not one of our levels: send them to the player's own page (and never cache one page per made-up value)
    const parsed = parsePlayerParam(param)
    const data = parsed ? await getPlayerPageData(parsed.id, { strict: true }) : null
    permanentRedirect(parsed && data ? playerPath(parsed.id, data.identity.fullName) : '/mlb')
  }
  return <PlayerPageView param={param} level={level} />
}
