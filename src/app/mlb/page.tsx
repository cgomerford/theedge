// src/app/mlb/page.tsx
//
// /mlb: the MLB hub. Cached 5 minutes (ISR): nothing in this file reads cookies, headers, or viewer state.
// Viewer-scoped panels hydrate client-side via HubViewerProvider (/api/me/hub) only for signed-in accounts.
import SiteHeader from '@/components/SiteHeader'
import MLBSubNav from '@/components/MLBSubNav'
import { BreadcrumbSchema } from '@/components/StructuredData'
import HubViewerProvider from '@/components/mlb-hub/HubViewerProvider'
import MlbHubV2 from '@/components/mlb-hub/MlbHubV2'
import { getHubSnapshot } from '@/lib/mlb-hub/snapshot'
import { pageMeta } from '@/lib/seo'

export const metadata = pageMeta({
  title: 'MLB analytics in plain numbers',
  description:
    'Every pitcher and hitter in plain numbers, with the sample behind every figure. Tonight\'s games with a free pre-game read, the leaders, the farm and the labs.',
  path: '/mlb',
})

export const revalidate = 300

export default async function MLBPage() {
  const snap = await getHubSnapshot()

  return (
    <main style={{ minHeight: '100vh', background: '#FAF8F3', color: '#1A1A1A' }}>
      <BreadcrumbSchema items={[{ name: 'Home', path: '/' }, { name: 'MLB', path: '/mlb' }]} />
      <SiteHeader variant="page" />
      <MLBSubNav />
      <HubViewerProvider>
        <MlbHubV2 snap={snap} />
      </HubViewerProvider>
    </main>
  )
}
