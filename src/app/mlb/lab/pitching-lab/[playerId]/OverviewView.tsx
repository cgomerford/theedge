// src/app/mlb/lab/pitching-lab/[playerId]/OverviewView.tsx
//
// The Pitching Lab overview body, shared by page.tsx (MLB, the default) and at/[level]/page.tsx (a level chosen with ?level=, rewritten to that path in next.config.ts).
// Same layout as the player page (wide main column + right rail), rendered on the server. Nothing here reads cookies, headers or search params, so the overview can be cached.

import { labPath } from '@/lib/player-slug'
import { notFound } from 'next/navigation'
import { getPlayerPageData } from '@/lib/player-page'
import { getPlayerOverview } from '@/lib/player-overview'
import { LatestGame, OverviewBody, LevelSwitcher } from '@/components/player-page/PlayerOverviewView'
import { getPitcherKpis } from '@/lib/pitching-lab/kpis'
import PitchingDashboard from '@/components/pitching-lab/dashboard/PitchingDashboard'
import SimilarSnippet from '@/components/similar-pitchers/SimilarSnippet'
import { MLB_TEAMS } from '@/lib/teams'

export default async function PitchingLabOverviewView({ playerId: rawId, level }: { playerId: string; level?: string }) {
  if (!/^\d{5,7}$/.test(rawId)) notFound()
  const playerId = Number(rawId)
  const data = await getPlayerPageData(playerId)
  if (!data) notFound()
  const [o, kpis] = await Promise.all([
    getPlayerOverview(data, level),
    // The dashboard (approved mockup 2026-12-08) is MLB only: it needs an MLB season line. A chosen minor-league level keeps the old view.
    level ? Promise.resolve(null) : getPitcherKpis(playerId),
  ])

  const base = labPath('pitching', playerId, data.identity.fullName)
  const club = MLB_TEAMS.find(t => t.id === data.identity.currentTeam?.id)
  const subject = { id: playerId, name: data.identity.fullName ?? '', age: data.identity.currentAge ?? null, teamId: club?.id ?? null, teamName: club?.name ?? null, teamColor: club?.primary_color ?? null, teamText: club?.text_on_primary ?? null }

  // MLB: the dashboard is the whole Overview (George, 2026-12-08: "the overview is too long"). The career table, last five games, splits and
  // the last 30 days moved to the Career tab; "Who he throws like" and "Arsenal & spin" became small cards in the right column that link to their tabs.
  if (kpis) return (
    <div>
      {o.seasonNote ? <p style={{ margin: '0 0 8px', fontSize: 14, color: '#8a8275' }}>{o.seasonNote}</p> : null}
      <LevelSwitcher o={o} basePath={base} />
      <LatestGame o={o} />
      <PitchingDashboard playerId={playerId} season={kpis.season} kpis={kpis} base={base} subject={subject}
        more={<div className="pd-card"><h3>Who he throws like</h3><SimilarSnippet playerId={playerId} name={data.identity.fullName ?? 'He'} levelKey={o.level.key} compact /></div>} />
    </div>
  )

  return (
    <div>
      {o.seasonNote ? <p style={{ margin: '0 0 8px', fontSize: 14, color: '#8a8275' }}>{o.seasonNote}</p> : null}
      <LevelSwitcher o={o} basePath={base} />
      <LatestGame o={o} />
      <OverviewBody o={o} data={data} showShape={false} />
    </div>
  )
}
