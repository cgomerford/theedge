// src/app/mlb/page.tsx
//
// /mlb: Holistic MLB League Command Center mirroring /mlb/teams/[slug].
// Cached 5 minutes (ISR): nothing in this file reads cookies, headers, or viewer state.
// Viewer-scoped panels hydrate client-side via HubViewerProvider (/api/me/hub) only for signed-in accounts.
import { Suspense } from 'react'
import SiteHeader from '@/components/SiteHeader'
import { BreadcrumbSchema } from '@/components/StructuredData'
import HubViewerProvider from '@/components/mlb-hub/HubViewerProvider'
import MlbLeagueCommandCenter from '@/components/mlb-hub/MlbLeagueCommandCenter'
import { getHubSnapshot } from '@/lib/mlb-hub/snapshot'
import { getLeaguePulse } from '@/lib/mlb-hub/league-pulse'
import { pageMeta } from '@/lib/seo'

export const metadata = pageMeta({
  title: 'MLB League Command Desk — All 30 Clubs',
  description:
    'Holistic MLB league analytics across all 30 clubs: run creation vs prevention, SP vs bullpen, OAA and speed, verified CBT payrolls, standings, farm leaders, and tonight’s slate.',
  path: '/mlb',
})

export const revalidate = 300

export default async function MLBPage() {
  const season = new Date().getFullYear()
  const [snap, leaguePulse] = await Promise.all([
    getHubSnapshot(),
    getLeaguePulse(season).catch(() => null),
  ])

  return (
    <main style={{ minHeight: '100vh', background: '#FAF8F3', color: '#231F1B', overflowX: 'clip' }}>
      <BreadcrumbSchema items={[{ name: 'Home', path: '/' }, { name: 'MLB', path: '/mlb' }]} />
      <SiteHeader variant="page" />
      <HubViewerProvider>
        <Suspense fallback={null}>
          <MlbLeagueCommandCenter snap={snap} leaguePulse={leaguePulse} />
        </Suspense>
      </HubViewerProvider>
    </main>
  )
}
