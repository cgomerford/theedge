// src/app/page.tsx
import type { Metadata } from 'next'
import SiteHeader from '@/components/SiteHeader'
import type { SeasonDoor } from '@/components/home/SeasonDoors'
import { formatOps } from '@/components/mlb-home/FarmBoard'
import { BreadcrumbSchema } from '@/components/StructuredData'
import type { PreviewPlayer } from '@/components/home/LabPreviews'
import HomeRedesign from '@/components/home/HomeRedesign'
import HomeDiscovery from '@/components/home/HomeDiscovery'
import { getLatestArticles } from '@/lib/articles'
import { getHubSnapshot } from '@/lib/mlb-hub/snapshot'
import {
  getHomeSlate,
  getHomeStrip,
  getMLBStatLeaders,
  postgameWindowClosed,
  type MLBStatLeader,
} from '@/lib/mlb-homepage'
import { getMilbOpsLeaders } from '@/lib/fantasy-minors'
import { playerPath } from '@/lib/player-slug'
import { canonical } from '@/lib/seo'

export const revalidate = 600

const TITLE = 'x9Lab: Baseball Analytics, MLB Statcast & Pitch Shape Labs'
const DESCRIPTION =
  'MLB and minor league analytics: pitch shape, 9-zone xwOBA, strike-zone maps, all 30 clubs and Statcast leaderboards, with the sample beside every number.'

function leaderDoor(
  label: string,
  rows: MLBStatLeader[],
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
    personHref: playerPath(r.personId, r.name),
    boardHref,
  }
}

export const metadata: Metadata = {
  title: { absolute: TITLE },
  description: DESCRIPTION,
  alternates: { canonical: canonical('/') },
  openGraph: { title: TITLE, description: DESCRIPTION, url: canonical('/'), type: 'website' },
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
  const latestArticles = await getLatestArticles(6)   // its own await, so a new fetch never shifts the destructuring above; returns [] on a database error (the section then shows only the clubs)
  const offseason = postgameWindowClosed(slate)
  const strip = offseason ? null : await getHomeStrip(slate)
  const [hr, avg, so, aaa] = await numbersP
  const farm = aaa[0]
  const kLeader: PreviewPlayer | null = so[0]?.personId
    ? { id: so[0].personId, name: so[0].name, team: so[0].teamAbbr }
    : null
  const hrLeader: PreviewPlayer | null = hr[0]?.personId
    ? { id: hr[0].personId, name: hr[0].name, team: hr[0].teamAbbr }
    : null

  const doors = [
    leaderDoor('HOME RUNS', hr, `/mlb/stats?tab=batting&season=${year}`),
    leaderDoor('BATTING AVERAGE', avg, `/mlb/stats?tab=batting&season=${year}`),
    leaderDoor('STRIKEOUTS', so, `/mlb/stats?tab=pitching&season=${year}`),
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

  return (
    <div style={{ minHeight: '100vh', background: 'var(--x9-cream, #FFFFFF)', color: 'var(--x9-ink, #1D1D1F)' }}>
      <BreadcrumbSchema items={[{ name: 'Home', path: '/' }]} />
      <SiteHeader variant="home" />
      <main id="main-content">
        <HomeRedesign
          year={year}
          doors={doors}
          strip={strip}
          hubSnap={hubSnap}
          kLeader={kLeader}
          hrLeader={hrLeader}
        />
        <HomeDiscovery articles={latestArticles} />
      </main>
    </div>
  )
}
