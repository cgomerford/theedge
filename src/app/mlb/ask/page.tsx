// /mlb/ask: "Ask the stats", being rebuilt from the question outward. For now the page is ONLY the question box (components/ask/AskBox.tsx): a phrase in plain words is read
// into a structured question (src/lib/ask/parse.ts), answered from the MLB Stats API (src/lib/ask/execute.ts), and the person can bring more stats into the answer.
// The old league query lab and Player Explorer (StatsHub, StatsQueryLab, StatsExplorer) are hidden on purpose, not deleted: they come back piece by piece as each
// one is rebuilt on top of the question box. Everything on this page is free except the picture export inside the expanded view, which takes isPro from the server.
import SiteHeader from '@/components/SiteHeader'
import MLBSubNav from '@/components/MLBSubNav'
import AskBox from '@/components/ask/AskBox'
import { getViewerTier } from '@/lib/require-pro'
import { pageMeta } from '@/lib/seo'
import { BreadcrumbSchema } from '@/components/StructuredData'

export const metadata = pageMeta({
  title: 'Ask the stats',
  description: 'Ask about any MLB player in your own words, like “Bryce Harper vs Washington” or “Gerrit Cole with runners in scoring position since 2022”, and get more stats on the answer. The sample size is shown beside every number.',
  path: '/mlb/ask',
})

export default async function AskTheStatsPage() {
  // Decided on the server from the real session and passed down as a required prop: it only switches on the picture export (never numbers, which are free).
  const isPro = (await getViewerTier()) === 'pro'
  return (
    <main style={{ minHeight: '100vh', background: '#FAF8F3', color: '#1A1A1A' }}>
      <BreadcrumbSchema items={[{ name: 'Home', path: '/' }, { name: 'MLB', path: '/mlb' }, { name: 'Ask the stats', path: '/mlb/ask' }]} />
      <SiteHeader variant="page" />
      <MLBSubNav />
      <AskBox isPro={isPro} />
    </main>
  )
}
