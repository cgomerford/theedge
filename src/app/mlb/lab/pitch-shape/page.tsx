// src/app/mlb/lab/pitch-shape/page.tsx
//
// Pitch Shape Lab page: the site header, the title row and the lab's body (PitchShapeContent, shared with the Pitching Lab's Shape tab). See PitchShapeContent for what the views are.
import Link from 'next/link'
import type { Metadata } from 'next'
import SiteHeader from '@/components/SiteHeader'
import MLBSubNav from '@/components/MLBSubNav'
import PitchShapeContent, { type SP } from '@/components/pitch-shape/PitchShapeContent'
import { C } from '@/components/team/ui'
import { pageMeta, noindex } from '@/lib/seo'
import RecordView from '@/components/mlb-hub/RecordView'

export const metadata: Metadata = { ...pageMeta({ title: 'Pitch Shape Lab', description: 'League movement maps by pitch type: where pitches move and how often hitters miss them.', path: '/mlb/lab/pitch-shape' }), ...noindex() }
export const dynamic = 'force-dynamic'

export default async function PitchShapePage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams
  return (
    <main style={{ minHeight: '100vh', background: '#FAF8F3' }}>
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
