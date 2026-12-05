// src/app/mlb/lab/batting-lab/[playerId]/at/[level]/page.tsx
//
// The Batting Lab overview at one level (aaa, aa, higha, a, rk, winter). Visitors never see this address: next.config.ts rewrites <lab address>?level=<key> to it, so the level is a path segment and the page can be cached.
// An unknown level goes to the lab's own overview (and never caches one page per made-up value).
import { notFound } from 'next/navigation'
import { LEVELS } from '@/lib/levels'
import BattingLabOverviewView from '../../OverviewView'

export const revalidate = 86400
export async function generateStaticParams() { return [] }

export default async function BattingLabLevelPage({ params }: { params: Promise<{ playerId: string; level: string }> }) {
  const { playerId, level } = await params
  if (!/^\d{5,7}$/.test(playerId) || !LEVELS.some(l => l.key === level)) {
    notFound()
  }
  return <BattingLabOverviewView playerId={playerId} level={level} />
}
