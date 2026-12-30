// src/app/mlb/lab/pitching-lab/[playerId]/similar/page.tsx
//
// Pitching Lab -> Similar pitchers. SERVER page: reads the precomputed comps (pitcher_comps) and hands plain data to the client tab. The tab is open to everyone; the PNG export is Pro (isPro is passed as a REQUIRED prop,
// and the export's headshots come from a Pro-only server action). Empty state when he has no comps (under 300 pitches, no release data, or the table is not built yet): nothing is made up.

import SimilarTab from '@/components/similar-pitchers/SimilarTab'
import { Card, Empty } from '@/components/team/ui'
import { compLevels, loadPitcherComps } from '@/lib/similar-pitchers/data'
import { isProViewer } from '@/lib/require-pro'
import { redirect } from 'next/navigation'
import { PRERELEASE_HIDDEN } from '@/lib/release-flags'

export default async function SimilarPitchersPage({ params, searchParams }: { params: Promise<{ playerId: string }>; searchParams: Promise<{ season?: string; level?: string }> }) {
  const { playerId } = await params
  if (PRERELEASE_HIDDEN) redirect(`/mlb/lab/pitching-lab/${playerId}`)   // tab held back from the live site (src/lib/release-flags.ts)
  const sp = await searchParams
  const id = Number(String(playerId).split('-').pop())
  const season = Number(sp.season)
  const levels = await compLevels(id)
  const want = sp.level && levels.includes(sp.level) ? sp.level : levels[0] ?? 'mlb'   // MLB first when he has it; a minor leaguer opens on his own level
  const isPro = await isProViewer()
  const data = await loadPitcherComps(id, Number.isInteger(season) ? season : undefined, want, isPro)
  return (
    <div style={{ paddingBottom: 72 }}>
      {!data
        ? <Card title="Similar pitchers"><Empty>Similar pitchers appear once a pitcher has thrown 300 pitches in a season at a level with pitch tracking (MLB, Triple-A or the Florida State League today) and the comps have been built. Nothing is estimated in the meantime.</Empty></Card>
        : <SimilarTab data={data} isPro={isPro} />}
    </div>
  )
}
