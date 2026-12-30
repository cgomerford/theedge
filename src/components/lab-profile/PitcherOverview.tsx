// src/components/lab-profile/PitcherOverview.tsx  (server component)
//
// The pitcher Overview George approved from mockups/overview-three-column.html (2026-12-22). Reads Cloud SQL only, then hands plain data to OverviewBoard.
import type { ReactNode } from 'react'
import { getSeasonProfile, getPitches, getStoredPitches } from '@/lib/lab-profile/data'
import { leagueGaps, sidePlans } from '@/lib/lab-profile/overview'
import { shortDate } from '@/lib/lab-profile/stats'
import { labPath } from '@/lib/player-slug'
import { realPitches, releaseSpots } from '@/lib/pitching-lab/arsenal'
import { getPitcherKpis } from '@/lib/pitching-lab/kpis'
import { isProViewer } from '@/lib/require-pro'
import { MLB_TEAMS } from '@/lib/teams'
import { StoryCard } from './OldPanels'
import { ProfileStyles } from './parts'
import OverviewBoard from './OverviewBoard'

export default async function PitcherOverview({ playerId, fallback }: { playerId: number; fallback?: ReactNode }) {
  const isPro = await isProViewer()
  const [s, log, payload, kpis] = await Promise.all([
    getSeasonProfile('pitching', playerId), getStoredPitches('pitching', playerId),
    getPitches('pitching', playerId, false), isPro ? getPitcherKpis(playerId) : null,
  ])
  if (!s) return fallback ? <>{fallback}</> : <div className="lp"><ProfileStyles /><div className="lp-empty">No MLB season line for him yet.</div></div>
  const shape = payload?.shape ?? null
  const raw = log?.raw ? realPitches(log.raw.pitches) : []
  const codes = (shape?.L.types ?? []).map(t => t.code)
  const plans = sidePlans(log?.pitches ?? [], raw, codes)
  const gaps = log && shape ? leagueGaps(raw, codes, log.season, shape.L.throws) : null
  const club = MLB_TEAMS.find(t => t.id === s.teamId)
  const subject = { id: playerId, name: s.name, age: s.stats.age ?? null, teamId: club?.id ?? null, teamName: club?.name ?? null, teamColor: club?.primary_color ?? null, teamText: club?.text_on_primary ?? null }
  const base = labPath('pitching', playerId, s.name)
  return (
    <>
      <OverviewBoard key={playerId} s={s} shape={shape} spots={releaseSpots(raw)} plans={plans} gaps={gaps} base={base} />
      {/* Opened by "Share him" in the header. */}
      <div id="story" popover="auto" className="ov-pop lp">
        <ProfileStyles />
        <button type="button" className="x" aria-label="Close" popoverTarget="story" popoverTargetAction="hide">×</button>
        <StoryCard isPro={isPro} shape={isPro ? shape : null} kpis={kpis} season={s.season} subject={subject} />
      </div>
      <div className="lp" style={{ marginTop: 32 }}>
        <ProfileStyles />
        <p className="lp-src">{s.season} MLB regular season{log ? ` through ${shortDate(log.through)}` : ''}. Season lines: MLB Stats API. Expected results, contact, whiff, speed and run values: Baseball Savant. Percentiles are worked out here against {s.poolN} pitchers with 50+ innings, a tie counting half.</p>
      </div>
    </>
  )
}
