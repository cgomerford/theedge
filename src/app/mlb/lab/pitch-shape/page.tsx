// src/app/mlb/lab/pitch-shape/page.tsx
//
// Pitch Shape Lab page: the site header, the title row and the lab's body (PitchShapeContent, shared with the Pitching Lab's Shape tab). See PitchShapeContent for what the views are.
import Link from 'next/link'
import type { Metadata } from 'next'
import SiteHeader from '@/components/SiteHeader'
import MLBSubNav from '@/components/MLBSubNav'
import PitchShapeContent, { type SP } from '@/components/pitch-shape/PitchShapeContent'
import { C } from '@/components/team/ui'
import { pageMeta } from '@/lib/seo'
import RecordView from '@/components/mlb-hub/RecordView'
import PitchShapeDashboard from '@/components/pitch-shape/dash/PitchShapeDashboard'
import { isProViewer } from '@/lib/require-pro'

export const metadata: Metadata = pageMeta({ title: 'Pitch Movement & Shape Leaderboard: IVB, HB, Whiff%', description: 'MLB and minor league pitch movement by pitch type: induced vertical break, horizontal break, velocity and whiff rate, with the sample behind each number.', path: '/mlb/lab/pitch-shape' })
export const dynamic = 'force-dynamic'

export default async function PitchShapePage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams
  // v4 dashboard is the default page (George, 2026-12-11), live site included. The classic page below is unchanged and opens at ?ui=classic;
  // old ?ui=v4 links still land on the dashboard. To roll back, change this test to `sp.ui === 'v4'`.
  if (sp.ui !== 'classic') {
    const isPro = await isProViewer()
    return (
      <div style={{ minHeight: '100vh', background: 'var(--x9-cream, #FFFFFF)' }}>
        <RecordView kind="lab" refId="pitch-shape" label="Pitch Shape Lab" href="/mlb/lab/pitch-shape" />
        <SiteHeader variant="page" />
        <PitchShapeDashboard sp={sp} isPro={isPro} />
      </div>
    )
  }
  return (
    <main style={{ minHeight: '100vh', background: 'var(--x9-cream, #FFFFFF)' }}>
      <RecordView kind="lab" refId="pitch-shape" label="Pitch Shape Lab" href="/mlb/lab/pitch-shape" />
      <SiteHeader variant="page" />
      <MLBSubNav />
      <div className="x9-wrap" style={{ paddingTop: 20, paddingBottom: 80 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: '6px 22px', margin: '0 0 14px' }}>
          <h1 style={{ margin: 0, fontSize: 30, fontWeight: 800, letterSpacing: '-0.01em' }}>Pitch shape maps</h1>
          <Link href="/mlb/lab/pitch-shape/guide" style={{ color: C.orange, fontWeight: 800, fontSize: 14 }}>How to read this page →</Link>
          <Link href="/mlb/lab/pitch-shape/how-shape-is-built" style={{ color: C.orange, fontWeight: 800, fontSize: 14 }}>How shape is built →</Link>
        </div>
        <PitchShapeContent sp={sp} />
      </div>
    </main>
  )
}
