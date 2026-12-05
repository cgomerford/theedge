// src/app/page.tsx
import type { Metadata } from 'next'
import SiteHeader from '@/components/SiteHeader'
import RecentPostgames from '@/components/home/RecentPostgames'
import GamesStrip from '@/components/home/GamesStrip'
import HomeRail from '@/components/home/HomeRail'
import type { SeasonDoor } from '@/components/home/SeasonDoors'
import { formatOps } from '@/components/mlb-home/FarmBoard'
import { BreadcrumbSchema } from '@/components/StructuredData'
import { HomeLead, type PreviewPlayer } from '@/components/home/LabPreviews'
import HomeV2 from '@/components/home/HomeV2'
import HomeRedesign from '@/components/home/HomeRedesign'
import HomeVersionToggle from '@/components/home/HomeVersionToggle'
import HubViewerProvider from '@/components/mlb-hub/HubViewerProvider'
import { getHubSnapshot } from '@/lib/mlb-hub/snapshot'
import {
  getHomeSlate,
  getHomeStrip,
  getRecentFinals,
  getMLBStatLeaders,
  postgameWindowClosed,
  type MLBStatLeader,
} from '@/lib/mlb-homepage'
import { getMilbOpsLeaders } from '@/lib/fantasy-minors'
import { labPath, playerPath } from '@/lib/player-slug'
import { canonical } from '@/lib/seo'

export const revalidate = 600

const TITLE = 'x9Lab: MLB game previews in plain numbers'
const DESCRIPTION =
  'Season leaders, the labs, and MLB game previews in plain numbers, with the sample size beside each stat. Free account.'

function leaderDoor(
  label: string,
  rows: MLBStatLeader[],
  kind: 'batting' | 'pitching',
  boardHref: string
): SeasonDoor | null {
  const r = rows[0]
  if (!r?.personId) return null
  return {
    label,
    value: r.statValue,
    name: r.name,
    team: r.teamAbbr,
    personId: r.personId,
    personHref: labPath(kind, r.personId, r.name),
    boardHref,
  }
}

export const metadata: Metadata = {
  title: { absolute: TITLE },
  description: DESCRIPTION,
  alternates: { canonical: canonical('/') },
  openGraph: { title: TITLE, description: DESCRIPTION, url: canonical('/') },
}

export default async function HomePage() {
  const year = new Date().getFullYear()
  const slateP = getHomeSlate()
  const hubSnapP = getHubSnapshot().catch(() => null)
  const numbersP = Promise.all([
    getMLBStatLeaders('homeRuns', 1, 'batting'),
    getMLBStatLeaders('battingAverage', 1, 'batting'),
    getMLBStatLeaders('strikeOuts', 1, 'pitching'),
    getMilbOpsLeaders(11, 1),
  ])
  const [slate, hubSnap] = await Promise.all([slateP, hubSnapP])
  const offseason = postgameWindowClosed(slate)
  const [strip, finals] = offseason ? [null, []] : await Promise.all([getHomeStrip(slate), getRecentFinals(8)])
  const liveOrUpcoming = strip && strip.games.some((g) => g.state !== 'final')
  const [hr, avg, so, aaa] = await numbersP
  const farm = aaa[0]
  const kLeader: PreviewPlayer | null = so[0]?.personId
    ? { id: so[0].personId, name: so[0].name, team: so[0].teamAbbr }
    : null
  const hrLeader: PreviewPlayer | null = hr[0]?.personId
    ? { id: hr[0].personId, name: hr[0].name, team: hr[0].teamAbbr }
    : null

  const doors = [
    leaderDoor('HOME RUNS', hr, 'batting', `/mlb/stats?tab=batting&season=${year}`),
    leaderDoor('BATTING AVERAGE', avg, 'batting', `/mlb/stats?tab=batting&season=${year}`),
    leaderDoor('STRIKEOUTS', so, 'pitching', `/mlb/stats?tab=pitching&season=${year}`),
    farm?.playerId
      ? {
          label: 'AAA OPS',
          value: formatOps(farm.ops),
          name: farm.name,
          team: farm.team,
          personId: farm.playerId,
          personHref: playerPath(farm.playerId, farm.name),
          boardHref: `/mlb/stats?tab=batting&level=11&season=${year}`,
        }
      : null,
  ].filter((d): d is SeasonDoor => d != null)

  const reportHref = offseason || !finals[0] ? '/articles' : `/mlb/${finals[0].slug}/postgame`
  const reportLabel = offseason || !finals[0] ? 'Read the latest articles' : 'Read the latest postgame report'

  const gamesBand = strip && liveOrUpcoming ? <GamesStrip strip={strip} /> : null
  const finalsBand = finals.length > 0 ? <RecentPostgames games={finals} layout="grid" /> : null
  const leadSlot = await HomeLead({ year, pitcher: kLeader })

  return (
    <main style={{ minHeight: '100vh', background: '#FAF8F3', color: '#1A1A1A' }}>
      <BreadcrumbSchema items={[{ name: 'Home', path: '/' }]} />
      <HubViewerProvider>
        <HomeVersionToggle
          defaultVersion="v2"
          v1={
            <>
              <SiteHeader variant="home" />
              <HomeV2
                year={year}
                reportHref={reportHref}
                reportLabel={reportLabel}
                kLeader={kLeader}
                doors={doors}
                shapeSpotlight={hubSnap?.featured?.shapeSpotlight ?? null}
                gamesBand={gamesBand}
                finalsBand={finalsBand}
                leadSlot={leadSlot}
                railFeedSlot={<HomeRail articleCount={4} />}
              />
            </>
          }
          v2={
            <>
              <SiteHeader variant="home" theme="editorial" />
              <HomeRedesign
                year={year}
                doors={doors}
                strip={strip}
                hubSnap={hubSnap}
                kLeader={kLeader}
                hrLeader={hrLeader}
              />
            </>
          }
        />
      </HubViewerProvider>
    </main>
  )
}
