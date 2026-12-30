// src/components/lab-profile/HitterOverview.tsx  (server component)
//
// The hitter Overview, panel for panel with PitcherOverview (George, 2026-12-26). Reads Cloud SQL only, then hands plain data to HitterOverviewBoard.
import type { ReactNode } from 'react'
import { getSeasonProfile, getSnapshotLog, getStoredPitches } from '@/lib/lab-profile/data'
import { getHitterPitchSplits } from '@/lib/lab-profile/hitter-data'
import { getSwingPath, getSwingZones } from '@/lib/lab-profile/hitter-overview'
import { sidePlans } from '@/lib/lab-profile/overview'
import { shortDate } from '@/lib/lab-profile/stats'
import { log as logger } from '@/lib/log'
import { isProViewer } from '@/lib/require-pro'
import { MLB_TEAMS } from '@/lib/teams'
import HitterOverviewBoard from './HitterOverviewBoard'
import HitterStoryExport from './HitterStoryExport'
import { ProfileStyles } from './parts'

/** An extra panel that fails is logged and shown as not available; it never takes the page down with it. */
const soft = <T,>(what: string, p: Promise<T>) => p.catch((e): null => { logger.error('HitterOverview', `${what} failed`, e); return null })

export default async function HitterOverview({ playerId, fallback }: { playerId: number; fallback?: ReactNode }) {
  const [isPro, s, stored, log] = await Promise.all([
    isProViewer(),
    getSeasonProfile('hitting', playerId),
    getStoredPitches('hitting', playerId),
    getSnapshotLog('hitting', playerId),
  ])
  if (!s) return fallback ? <>{fallback}</> : <p style={{ fontSize: 14 }}>No MLB season line for him yet.</p>
  // The pitches he sees at least 1% of the time, most seen first.
  const seen = (log?.pitches ?? []).filter(p => p.a.n / log!.a.n >= 0.01).slice(0, 8), codes = seen.map(p => p.key)
  const [zones, path, splits] = stored
    ? await Promise.all([
        soft('swing zones', getSwingZones(playerId, stored.season, codes)),
        soft('swing path', getSwingPath(playerId, stored.season)),
        soft('pitch splits', getHitterPitchSplits(playerId, stored.season)),
      ])
    : [null, null, []]
  const rvByPitch: Record<string, number | null> = Object.fromEntries((splits ?? []).map(r => [r.pitchType, r.rv100]))
  // Savant lists some balls in play twice: each pitch is mapped once. `stand` becomes the pitcher's hand, which is the side that matters here.
  const once = new Map((stored?.rawBat?.pitches ?? []).filter(p => p.pitcherThrows).map((p, i) => [p.gamePk == null ? `row${i}` : `${p.gamePk}:${p.atBatNumber}:${p.pitchNumber}`, { pitchType: p.pitchType, plateX: p.plateX, plateZ: p.plateZ, stand: p.pitcherThrows }]))
  const plans = stored ? sidePlans(stored.pitches, [...once.values()], codes) : []
  const club = MLB_TEAMS.find(t => t.id === s.teamId)
  const bats: 'L' | 'R' = zones?.[0]?.stand ?? (stored?.pitches.find(p => p.stand)?.stand === 'L' ? 'L' : 'R')
  const subject = {
    id: playerId,
    name: s.name,
    age: s.stats.age ?? null,
    bats,
    position: s.position ?? null,
    teamId: club?.id ?? null,
    teamName: club?.name ?? null,
    teamColor: club?.primary_color ?? null,
    teamText: club?.text_on_primary ?? null,
  }
  const through = log ? shortDate(log.through) : null
  return (
    <>
      <HitterOverviewBoard key={playerId} s={s} seen={seen} total={log?.a.n ?? 0} balls={log?.balls ?? []} plans={plans} zones={zones} path={path} rvByPitch={rvByPitch} />
      {/* Opened by "Share him" in the header. */}
      <div id="story" popover="auto" className="ov-pop lp" style={{ width: 'min(820px, 94vw)' }}>
        <ProfileStyles />
        <button type="button" className="x" aria-label="Close" popoverTarget="story" popoverTargetAction="hide">×</button>
        <HitterStoryExport
          isPro={isPro}
          s={s}
          seen={seen}
          total={log?.a.n ?? 0}
          balls={log?.balls ?? []}
          path={path}
          rvByPitch={rvByPitch}
          through={through}
          subject={subject}
        />
      </div>
      <p style={{ marginTop: 32, fontSize: 11, color: '#9A9083', lineHeight: 1.5 }}>{s.season} MLB regular season{through ? ` through ${through}` : ''}. Season lines: MLB Stats API. Expected results, contact, whiff, speed and swing tracking: Baseball Savant. Percentiles are worked out here against {s.poolN} hitters with 200+ plate appearances, a tie counting half.</p>
    </>
  )
}
