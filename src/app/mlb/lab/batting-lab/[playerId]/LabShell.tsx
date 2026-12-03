'use client'

// src/app/mlb/lab/batting-lab/[playerId]/LabShell.tsx (was layout.tsx; the server layout.tsx now gates it)
//
// Batter shell — header (name/team/headshot) + sub-tab nav, wrapping
// every /mlb/lab/batting-lab/[playerId]/* tab page. Fetches the batter's
// real data ONCE here (BattingLabProvider) so switching tabs doesn't
// re-fetch. Mirrors the Pitching Lab's own layout.tsx exactly.

import Link from 'next/link'
import { Suspense } from 'react'
import Tabs from '@/components/ui/Tabs'
import { usePathname, useParams } from 'next/navigation'
import { playerIdFromParam } from '@/lib/player-slug'
import SiteHeader from '@/components/SiteHeader'
import MLBSubNav from '@/components/MLBSubNav'
import LabPlayerHeader from '@/components/labs/LabPlayerHeader'
import { MLB_TEAMS } from '@/lib/teams'
import { BattingLabProvider, useBattingLabData } from '@/lib/batting-lab-context'
import LabLevelBar from '@/components/pitching-lab/LabLevelBar'
import LabGroupedTabs, { BATTING_LAB_TABS } from '@/components/labs/LabGroupedTabs'

/** The tabs that read his pitch log at a level: they show the level selector, and are the ones a minor-league-only hitter keeps. */
const MINOR_TABS = ['location', 'sequencing']

// A minor leaguer with no MLB games only gets the tabs that have data: Overview, plus Location Lab and Sequencing when he has Triple-A or Florida State League pitch tracking (those read his per-pitch log at a
// level). Every other tab reads MLB-only tables, or needs a named pitcher, so it stays hidden.
function ShellHeader({ playerId, playerName, followSlot, minorsOnly, hasMilbLog }: { playerId: number; playerName: string; followSlot?: React.ReactNode; minorsOnly: boolean; hasMilbLog: boolean }) {
  const shown = minorsOnly
    ? BATTING_LAB_TABS.filter(t => t.seg === '' || (hasMilbLog && MINOR_TABS.includes(t.seg)))
    : BATTING_LAB_TABS
  const { data } = useBattingLabData()
  const pathname = usePathname()
  // the address may be the named one (/mlb/lab/batting-lab/<name>-<id>): take the base from the address itself so the tab links and the active tab always agree with it
  const base = pathname.split('/').slice(0, 5).join('/') || `/mlb/lab/batting-lab/${playerId}`
  const activeSeg = BATTING_LAB_TABS.find(t => (t.seg ? `${base}/${t.seg}` : base) === pathname)?.seg ?? ''

  const team = MLB_TEAMS.find(t => t.abbrev === data?.abbr)
  return (
    <div className="border-b border-[#E8E4DC]">
      <LabPlayerHeader id={playerId} name={data?.name ?? playerName} teamId={team?.id} teamAbbr={data?.abbr} teamName={team?.name}
        facts={[data?.bio.position, data?.bio.bats ? `Bats ${data.bio.bats}` : null].filter(Boolean).join(' · ')}
        followSlot={followSlot} changeHref="/mlb/lab/batting-lab" changeLabel="Change batter" />

      <div className="x9-wrap">
        <LabGroupedTabs label="Batter lab sections" base={base} tabs={shown} activeSeg={activeSeg} />
      </div>
    </div>
  )
}

export default function BatterLabLayout({ children, playerName, followSlot, minorsOnly, hasMilbLog }: { children: React.ReactNode; playerName: string; followSlot?: React.ReactNode; minorsOnly: boolean; hasMilbLog: boolean }) {
  const params = useParams()
  const pathname = usePathname()
  const playerId = playerIdFromParam(params.playerId)

  return (
    <main className="min-h-screen bg-[#FAF8F3]">
      <SiteHeader variant="page" />
      <MLBSubNav />
      <BattingLabProvider key={playerId} batterId={playerId}>
        <ShellHeader playerId={playerId} playerName={playerName} followSlot={followSlot} minorsOnly={minorsOnly} hasMilbLog={hasMilbLog} />
        <div className="x9-wrap py-6 sm:py-8">
          {MINOR_TABS.some(t => pathname.endsWith(`/${t}`)) && <LabLevelBar playerId={playerId} role="batter" />}
          {children}
        </div>
      </BattingLabProvider>
    </main>
  )
}
