// src/app/mlb/lab/pitching-lab/[playerId]/at/[level]/page.tsx
//
// The Pitching Lab overview at one level (aaa, aa, higha, a, rk, winter). Visitors never see this address: next.config.ts rewrites <lab address>?level=<key> to it, so the level is a path segment and the page can be cached.
// An unknown level goes to the lab's own overview (and never caches one page per made-up value).
import { permanentRedirect } from 'next/navigation'
import { LEVELS } from '@/lib/levels'
import { getPlayerPageData } from '@/lib/player-page'
import { labPath } from '@/lib/player-slug'
import PitchingLabOverviewView from '../../OverviewView'

export const revalidate = 3600
export async function generateStaticParams() { return [] }

export default async function PitchingLabLevelPage({ params }: { params: Promise<{ playerId: string; level: string }> }) {
  const { playerId, level } = await params
  if (!LEVELS.some(l => l.key === level)) {
    const data = Number(playerId) ? await getPlayerPageData(Number(playerId)) : null
    permanentRedirect(data ? labPath('pitching', Number(playerId), data.identity.fullName) : '/mlb/lab/pitching-lab')
  }
  return <PitchingLabOverviewView playerId={playerId} level={level} />
}
