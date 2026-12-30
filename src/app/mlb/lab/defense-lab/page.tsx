// src/app/mlb/lab/defense-lab/page.tsx
//
// Full Defense Lab Pillar (/mlb/lab/defense-lab):
//   Unites Team Defense (OAA / DRS), Spatial Range Compass, Catcher Defense,
//   and Physics-Driven Satellite Send or Hold.

import type { Metadata } from 'next'
import SiteHeader from '@/components/SiteHeader'
import LabComingSoon from '@/components/lab/LabComingSoon'
import DefenseLabShell, { type DefenseTab } from '@/components/defense-lab/DefenseLabShell'
import { loadDefenseLabData } from '@/lib/defense-lab/data'
import { loadFieldRunningData } from '@/lib/field-running/data'
import { PRERELEASE_HIDDEN } from '@/lib/release-flags'
import { SANS } from '@/components/team/ui'

export const metadata: Metadata = {
  title: 'Defense Lab | x9Lab',
  description:
    'MLB Defense & Run-Prevention Lab: 30-club OAA and DRS rankings, spatial directional range compass, catcher framing, pop time and exchange, and satellite Send or Hold.',
}

export const dynamic = 'force-dynamic'

const VALID_TABS = new Set<DefenseTab>(['team', 'range', 'catcher', 'send-or-hold'])

export default async function DefenseLabPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>
}) {
  if (PRERELEASE_HIDDEN) return <LabComingSoon href="/mlb/lab/defense-lab" />

  const sp = await searchParams
  const initialTab: DefenseTab = sp.tab && VALID_TABS.has(sp.tab as DefenseTab) ? (sp.tab as DefenseTab) : 'team'

  const [defense, fieldRunning] = await Promise.all([loadDefenseLabData(2026), loadFieldRunningData(2026)])

  return (
    <div style={{ minHeight: '100vh', background: 'var(--x9-cream, #FFFFFF)', color: 'var(--x9-ink, #1D1D1F)', fontFamily: SANS }}>
      <SiteHeader variant="page" />
      <main id="main-content">
        <DefenseLabShell
          defense={defense}
          runners={fieldRunning.runners}
          outfields={fieldRunning.outfields}
          initialTab={initialTab}
        />
      </main>
    </div>
  )
}
