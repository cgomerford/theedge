'use client'

// src/app/mlb/lab/pitching-lab/[playerId]/LabShell.tsx (was layout.tsx; the server layout.tsx now Pro-gates it)
//
// Pitcher shell — header (name/team/headshot) + sub-tab nav, wrapping
// every /mlb/lab/pitching-lab/[playerId]/* tab page. Fetches the pitcher's
// real data ONCE here (PitchingLabProvider) so switching tabs doesn't
// re-fetch. Only Overview and Location Lab have real content today —
// the rest are honest "coming soon" placeholders (see each tab's page.tsx)
// rather than fabricated data, matching the site's real-data-only rule.

import Link from 'next/link'
import { Suspense } from 'react'
import Tabs from '@/components/ui/Tabs'
import { usePathname, useParams } from 'next/navigation'
import { playerIdFromParam } from '@/lib/player-slug'
import SiteHeader from '@/components/SiteHeader'
import MLBSubNav from '@/components/MLBSubNav'
import LabPlayerHeader from '@/components/labs/LabPlayerHeader'
import { MLB_TEAMS } from '@/lib/teams'
import { PitchingLabProvider, usePitchingLabData } from '@/lib/pitching-lab-context'
import LabLevelBar from '@/components/pitching-lab/LabLevelBar'
import LabGroupedTabs, { PITCHING_LAB_TABS } from '@/components/labs/LabGroupedTabs'

/** The tabs that read a level: they show the Pitching Lab's level selector. */
const LEVEL_TABS = ['location', 'sequencing', 'levels']

// A minor leaguer with no MLB games only gets the tabs that have data: Overview, plus the tabs that read his per-pitch log at a minor level (Location Lab, Sequencing, Levels) when the
// minor-league pitch-shape tables hold rows for him. Shape is shown for everyone (below MLB it lists his shape at each level with the closest MLB shapes). Arsenal, Stuff, Hot Zone Overlay, H2H and Trends read MLB-only tables, so they stay hidden.
function ShellHeader({ playerId, playerName, followSlot, minorsOnly, hasMilbShape }: { playerId: number; playerName: string; followSlot?: React.ReactNode; minorsOnly: boolean; hasMilbShape: boolean }) {
  const { data } = usePitchingLabData()
  const pathname = usePathname()
  // the address may be the named one (/mlb/lab/pitching-lab/<name>-<id>): take the base from the address itself so the tab links and the active tab always agree with it
  const base = pathname.split('/').slice(0, 5).join('/') || `/mlb/lab/pitching-lab/${playerId}`
  const name = data?.name ?? playerName
  const shown = minorsOnly
    ? PITCHING_LAB_TABS.filter(t => t.seg === '' || t.seg === 'shape' || (hasMilbShape && (LEVEL_TABS.includes(t.seg) || t.seg === 'similar')))
    : PITCHING_LAB_TABS
  const activeSeg = PITCHING_LAB_TABS.find(t => (t.seg ? `${base}/${t.seg}` : base) === pathname)?.seg ?? ''

  const team = MLB_TEAMS.find(t => t.abbrev === data?.abbr)
  return (
    <div className="border-b border-[#E8E4DC]">
      <LabPlayerHeader id={playerId} name={name} teamId={team?.id} teamAbbr={data?.abbr} teamName={team?.name}
        facts={[data?.fullStats?.era != null ? `${data.fullStats.era.toFixed(2)} ERA` : null].filter(Boolean).join(' · ')}
        followSlot={followSlot} changeHref="/mlb/lab/pitching-lab" changeLabel="Change pitcher" />

      <div className="x9-wrap">
        <LabGroupedTabs label="Pitcher lab sections" base={base} tabs={shown} activeSeg={activeSeg} />
      </div>
    </div>
  )
}

export default function PitcherLabLayout({ children, playerName, followSlot, minorsOnly, hasMilbShape }: { children: React.ReactNode; playerName: string; followSlot?: React.ReactNode; minorsOnly: boolean; hasMilbShape: boolean }) {
  const params = useParams()
  const pathname = usePathname()
  const playerId = playerIdFromParam(params.playerId)

  return (
    <main className="min-h-screen bg-[#FAF8F3]">
      <SiteHeader variant="page" />
      <MLBSubNav />
      <PitchingLabProvider key={playerId} pitcherId={playerId}>
        <ShellHeader playerId={playerId} playerName={playerName} followSlot={followSlot} minorsOnly={minorsOnly} hasMilbShape={hasMilbShape} />
        <div className="x9-wrap py-6 sm:py-8">
          {LEVEL_TABS.some(t => pathname.endsWith(`/${t}`)) && <LabLevelBar playerId={playerId} />}
          {children}
        </div>
      </PitchingLabProvider>
    </main>
  )
}
