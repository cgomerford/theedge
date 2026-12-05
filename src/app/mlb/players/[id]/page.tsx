// src/app/mlb/players/[id]/page.tsx
//
// The MLB player page. The body lives in PlayerPageView.tsx (shared with at/[level]/page.tsx).
// Cached: nothing here reads cookies, headers or search params, so the HTML is built once an hour per player instead of on every bot hit
// (Vercel Active CPU). Who is looking (follow state, the Pro Zones gate) is loaded by client islands from /api/me/* after the page arrives.
// Old deep links (?tab=lab, ?pro=1) are no longer read; ?level=<key> is rewritten to /mlb/players/<id>/at/<key> in next.config.ts.

import type { Metadata } from 'next'
import { getPlayerPageData } from '@/lib/player-page'
import { pageMeta, noindex } from '@/lib/seo'
import { fitDescription } from '@/lib/game-slug'
import { parsePlayerParam, playerPath } from '@/lib/player-slug'
import PlayerPageView from './PlayerPageView'

export const revalidate = 86400
// Empty list = build none up front; each player's page is generated on its first request, then cached (this is what lets a [id] page be cached at all).
export async function generateStaticParams() { return [] }

interface Props {
  params: Promise<{ id: string }>
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id: param } = await params
  const parsed = parsePlayerParam(param)
  if (!parsed || parsed.id < 100000 || parsed.id > 9999999) return { title: 'Player not found', ...noindex() }
  let data
  try { data = await getPlayerPageData(parsed.id, { strict: true }) }
  catch { return { title: 'Player page' } }   // MLB's data is unreachable: a plain title, and never "not found" or noindex for a page that exists
  if (!data) return { title: 'Player not found', ...noindex() }
  const { identity } = data
  const team = identity.currentTeam?.name ? ` (${identity.currentTeam.name})` : ''
  const description = fitDescription(
    `${identity.fullName}${team}: season stats, recent form, career history and game log, with pitch-level views in the ${identity.isPitcher ? 'Pitching' : 'Batting'} Lab. Sample size beside every number.`,
    ['Free account.'],
  )
  return pageMeta({ title: `${identity.fullName} stats and pitch data`, description, path: playerPath(parsed.id, identity.fullName), type: 'website' })
}

export default async function PlayerPage({ params }: Props) {
  const { id: param } = await params
  return <PlayerPageView param={param} />
}
