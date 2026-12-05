// src/app/mlb/lab/batting-lab/[playerId]/OverviewView.tsx
//
// The Batting Lab overview body, shared by page.tsx (MLB, the default) and at/[level]/page.tsx (a level chosen with ?level=, rewritten to that path in next.config.ts).
// Same layout as the player page (wide main column + right rail), rendered on the server. Nothing here reads cookies, headers or search params, so the overview can be cached.
// Bat speed & contact quality stays here (Pro / the viewer's deep look), read from the lab data on the client.

import { labPath } from '@/lib/player-slug'
import { notFound } from 'next/navigation'
import { getPlayerPageData } from '@/lib/player-page'
import { getPlayerOverview } from '@/lib/player-overview'
import BatSpeedPanel from '@/components/batting-lab/BatSpeedPanel'
import { LatestGame, OverviewBody, LevelSwitcher } from '@/components/player-page/PlayerOverviewView'

export default async function BattingLabOverviewView({ playerId: rawId, level }: { playerId: string; level?: string }) {
  if (!/^\d{5,7}$/.test(rawId)) notFound()
  const playerId = Number(rawId)
  const data = await getPlayerPageData(playerId)
  if (!data) notFound()
  const o = await getPlayerOverview(data, level)

  return (
    <div>
      {o.seasonNote ? <p style={{ margin: '0 0 8px', fontSize: 14, color: '#8a8275' }}>{o.seasonNote}</p> : null}
      <LevelSwitcher o={o} basePath={labPath('batting', playerId, data.identity.fullName)} />
      <LatestGame o={o} />
      <OverviewBody o={o} data={data} />
      <div style={{ marginTop: 36 }}><BatSpeedPanel /></div>
    </div>
  )
}
