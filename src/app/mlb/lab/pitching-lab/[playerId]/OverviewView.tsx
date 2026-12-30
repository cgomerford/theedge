// src/app/mlb/lab/pitching-lab/[playerId]/OverviewView.tsx
//
// Minor-league / level-specific Pitching Lab overview inside the new ShapeFrame + LabRail.
// Used by /at/[level]/page.tsx (?level=aaa, aa, higha, a, rk, winter) and as the Overview fallback
// for minor-league-only pitchers who do not have an MLB season profile yet.

import { notFound } from 'next/navigation'
import { labPath, playerIdFromParam } from '@/lib/player-slug'
import { getPlayerPageData } from '@/lib/player-page'
import { getPlayerOverview } from '@/lib/player-overview'
import { LatestGame, LevelSwitcher, OverviewBody } from '@/components/player-page/PlayerOverviewView'
import ShapeFrame from '@/components/lab-profile/ShapeFrame'

export default async function PitchingLabOverviewView({ playerId: rawId, level }: { playerId: string; level?: string }) {
  const playerId = playerIdFromParam(rawId)
  if (!Number.isInteger(playerId) || playerId < 100000 || playerId > 9999999) notFound()
  const data = await getPlayerPageData(playerId)
  if (!data) notFound()
  const o = await getPlayerOverview(data, level)
  const base = labPath('pitching', playerId, data.identity.fullName)

  return (
    <ShapeFrame base={base} active="">
      <div>
        {o.seasonNote ? <p style={{ margin: '0 0 8px', fontSize: 14, color: '#8a8275' }}>{o.seasonNote}</p> : null}
        <LevelSwitcher o={o} basePath={base} />
        <LatestGame o={o} />
        <OverviewBody o={o} data={data} showShape={false} />
      </div>
    </ShapeFrame>
  )
}
