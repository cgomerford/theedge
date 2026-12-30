// src/app/mlb/lab/the-race/page.tsx
//
// Standalone page for "The Race" (V11): runner and ball on one clock.
// Localhost review highlighted via OvernightHighlight.

import SiteHeader from '@/components/SiteHeader'
import OvernightHighlight from '@/components/dev/OvernightHighlight'
import TheRaceClient from '@/components/field-running/TheRaceClient'
import { loadFieldRunningData } from '@/lib/field-running/data'
import { SANS } from '@/components/team/ui'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'The Race · Runner & Ball on One Clock · x9Lab' }

export default async function TheRacePage() {
  const data = await loadFieldRunningData(2026)
  return (
    <main style={{ minHeight: '100vh', background: '#FFFFFF', fontFamily: SANS }}>
      <SiteHeader variant="page" />
      <div style={{ width: '100%', boxSizing: 'border-box', padding: '24px 24px 80px' }}>
        <OvernightHighlight
          tone="new"
          title="The Race (V11) — Verified on Trea Turner Aug 6, 2026 (+0.09s)"
          summary="Single-play clip clock (fielded 1.83, thrown 2.47, foot down 4.14, ball there 4.23 -> ahead by 0.09s) + Season-Average Steal Race mode."
        >
          <TheRaceClient runners={data.runners} catchers={data.catchers} sourceNote={data.sourceNote} />
        </OvernightHighlight>
      </div>
    </main>
  )
}
