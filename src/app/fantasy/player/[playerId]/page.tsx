// src/app/fantasy/player/[playerId]/page.tsx
//
// The Player Deep-Dive page. Every fantasy board (Cooling Off, Heating Up,
// Waiver Targets, Prospects, Sell/Buy Low) routes into this. One canonical
// place to answer "what's going on with this guy" — trend chart, radar,
// splits, plate discipline, and a plain-English "why".

import { Suspense } from 'react'
import { notFound } from 'next/navigation'
import { getPlayerSignalContext } from '@/lib/fantasy-player'
import { buildPlayerNarrative } from '@/lib/fantasy-narrative'
import { getOwnershipByMlbIds, getOwnershipTrend } from '@/lib/fantasy-ownership'
import SiteHeader from '@/components/SiteHeader'
import FantasySubNav from '@/components/fantasy/FantasySubNav'
import FantasyPlayerNav from './FantasyPlayerNav'
import PlayerDeepDive from './PlayerDeepDive'

export const revalidate = 86400
export async function generateStaticParams() { return [] }

export async function generateMetadata({ params }: { params: Promise<{ playerId: string }> }) {
  const { playerId } = await params
  if (!/^\d{5,7}$/.test(playerId)) return { title: 'Player · x9Lab Fantasy Desk' }
  const ctx = await getPlayerSignalContext(Number(playerId))
  if (!ctx) return { title: 'Player · x9Lab Fantasy Desk' }
  return {
    title: `${ctx.meta.fullName} · x9Lab Fantasy Desk`,
    description: `Recent form, Statcast signals, and the read on ${ctx.meta.fullName}.`,
  }
}

export default async function PlayerPage({
  params,
}: {
  params: Promise<{ playerId: string }>
}) {
  const { playerId: rawId } = await params
  if (!/^\d{5,7}$/.test(rawId)) notFound()
  const playerId = Number(rawId)
  if (!Number.isFinite(playerId)) notFound()

  const ctx = await getPlayerSignalContext(playerId)
  if (!ctx) notFound()

  const narrative = buildPlayerNarrative(ctx)

  const [ownershipMap, ownershipTrend] = await Promise.all([
    getOwnershipByMlbIds([playerId]),
    getOwnershipTrend({ daysAgo: 7, minDelta: 0, limit: 200 }),
  ])
  const ownership = ownershipMap.get(playerId)
  // Ownership trend query returns all significant movers — we filter to
  // this specific player. If ownership history is thin, this is null and
  // the UI degrades to just showing current %.
  const ownershipMove =
    ownershipTrend.risers.find(r => r.mlb_player_id === playerId)
    ?? ownershipTrend.fallers.find(f => f.mlb_player_id === playerId)
    ?? null

  return (
    <main className="min-h-screen bg-[#FAF8F3] text-[#1A1A1A]">
      <SiteHeader variant="page" />
      <Suspense fallback={<FantasySubNav active={undefined} isPro={true} />}>
        <FantasyPlayerNav />
      </Suspense>

      <PlayerDeepDive
        ctx={ctx}
        narrative={narrative}
        ownership={ownership?.percent_owned ?? null}
        ownershipMove={ownershipMove}
      />
    </main>
  )
}
