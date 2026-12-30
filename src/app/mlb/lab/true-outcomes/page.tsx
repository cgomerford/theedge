// src/app/mlb/lab/true-outcomes/page.tsx
//
// The Three True Outcomes Lab: the strikeout / walk / home run triangle as a hexagon heat map that can be repainted with wOBA, barrel rate, exit velocity, air pull and more,
// plus the comparisons that say how much the three outcomes explain. SIGN-UP gate only (no Pro), like the Contact and Sequencing labs. Reads tto_lab_hitters only
// (scripts/build_tto_lab.py): no Savant or MLB fetch in the render path. Until the table is built the page shows an empty state. A static route, so it wins over /mlb/lab/[slug].

import SiteHeader from '@/components/SiteHeader'
import MLBSubNav from '@/components/MLBSubNav'
import SignUpGate from '@/components/SignUpGate'
import { ChartFramePreview } from '@/components/pro/previews'
import TtoLab from '@/components/tto-lab/TtoLab'
import { Empty } from '@/components/team/ui'
import { isSignedIn } from '@/lib/require-signup'
import { loadTtoLab } from '@/lib/tto-lab/data'
import { pageMeta } from '@/lib/seo'
import { BreadcrumbSchema } from '@/components/StructuredData'
import RecordView from '@/components/mlb-hub/RecordView'
import LabComingSoon from '@/components/lab/LabComingSoon'
import { PRERELEASE_HIDDEN } from '@/lib/release-flags'

export const metadata = pageMeta({
  title: 'Three True Outcomes Lab',
  description: 'Every hitter placed between strikeouts, walks and home runs, repainted with wOBA, barrel rate, exit velocity and air pull to show how much the three outcomes explain, with the sample behind every number.',
  path: '/mlb/lab/true-outcomes',
})
export const dynamic = 'force-dynamic'

export default async function TrueOutcomesLabPage() {
  if (PRERELEASE_HIDDEN) return <LabComingSoon href="/mlb/lab/true-outcomes" />   // held back from the live site (src/lib/release-flags.ts)
  if (!(await isSignedIn())) {
    return <SignUpGate
      title="Sign up to open the Three True Outcomes Lab"
      blurb="See where every hitter sits between strikeouts, walks and home runs, and how much that mix explains about his production."
      preview={<ChartFramePreview title="Strikeouts, walks and home runs" x="Walks" y="Strikeouts" />}
      features={['A heat map of every hitter between strikeouts, walks and home runs', 'Repaint it with wOBA, barrel rate, exit velocity, air pull and ground-ball share', 'How much the three outcomes explain, and whether they last from year to year']}
    />
  }
  const data = await loadTtoLab()
  return (
    <main style={{ minHeight: '100vh', background: 'var(--x9-cream, #FFFFFF)' }}>
      <RecordView kind="lab" refId="true-outcomes" label="Three True Outcomes Lab" href="/mlb/lab/true-outcomes" />
      <BreadcrumbSchema items={[{ name: 'Home', path: '/' }, { name: 'MLB', path: '/mlb' }, { name: 'Three True Outcomes Lab', path: '/mlb/lab/true-outcomes' }]} />
      <SiteHeader variant="page" />
      <MLBSubNav />
      <div style={{ width: '100%', boxSizing: 'border-box', margin: '0 auto', padding: '22px 32px 100px' }}>
        <div style={{ fontSize: 12, fontWeight: 800, letterSpacing: '.14em', textTransform: 'uppercase', color: '#FF5722' }}>Three True Outcomes Lab</div>
        <h1 style={{ margin: '4px 0 6px', fontSize: 'clamp(30px, 5vw, 46px)', fontWeight: 800, letterSpacing: '-0.02em' }}>How much do the three true outcomes matter?</h1>
        <p style={{ margin: '0 0 18px', fontSize: 15, color: '#5b5347', maxWidth: 820 }}>Every hitter sits somewhere between strikeouts, walks and home runs. Paint that triangle with anything we measure and see which things follow it, and which ignore it.</p>
        {!data ? <Empty>The Three True Outcomes Lab data is not loaded yet.</Empty> : <TtoLab rows={data.rows} seasons={data.seasons} />}
      </div>
    </main>
  )
}
