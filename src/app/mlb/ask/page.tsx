// /mlb/ask: Pitch-level Natural-Language-to-SQL MLB Statcast engine ("Ask the Stats").
import { Suspense } from 'react'
import SiteHeader from '@/components/SiteHeader'
import Breadcrumbs from '@/components/Breadcrumbs'
import AskTheStats from '@/components/ask/AskTheStats'
import { pageMeta } from '@/lib/seo'
import { BreadcrumbSchema } from '@/components/StructuredData'

export const metadata = pageMeta({
  title: 'Ask the Stats — Pitch-Level MLB Statcast Engine',
  description:
    'Ask standard MLB matchups or hyper-specific pitch-level situational questions in plain English — powered by verified Statcast SQL with sample sizes and transparent filters.',
  path: '/mlb/ask',
})

export default async function AskTheStatsPage() {
  return (
    <main style={{ minHeight: '100vh', background: 'var(--x9-cream, #FFFFFF)', color: '#1A1A1A' }}>
      <BreadcrumbSchema
        items={[
          { name: 'Home', path: '/' },
          { name: 'MLB', path: '/mlb' },
          { name: 'Ask the Stats', path: '/mlb/ask' },
        ]}
      />
      <SiteHeader variant="page" />
      <Breadcrumbs
        items={[
          { name: 'Home', path: '/' },
          { name: 'MLB', path: '/mlb' },
          { name: 'Ask the Stats', path: '/mlb/ask' },
        ]}
      />
      <Suspense fallback={null}>
        <AskTheStats />
      </Suspense>
    </main>
  )
}
