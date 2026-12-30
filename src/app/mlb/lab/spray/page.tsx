// src/app/mlb/lab/spray/page.tsx
//
// The Spray Lab: "Where xwOBA is wrong". Reads the precomputed tables only (mlb_hitter_spray_season, mlb_sxwoba_model; the Pro spray chart reads mlb_batted_balls through a Pro-only server action (actions.ts)). No Savant or MLB fetch in the render path.
// The leaderboard, beeswarm and park chart are free; the per-hitter wall-scraper card and spray chart are Pro. Pro data is gated on the server in loadSprayData(isPro), so a free reader never receives it.
// Until the newest model row is published (it beat xwOBA out of sample) sxwOBA and the spray gap are withheld by the loader. A static route, so it wins over the /mlb/lab/[slug] "coming soon" stub.

import SiteHeader from '@/components/SiteHeader'
import MLBSubNav from '@/components/MLBSubNav'
import SprayLab from '@/components/spray-lab/SprayLab'
import { Empty } from '@/components/team/ui'
import { BreadcrumbSchema } from '@/components/StructuredData'
import { isProViewer } from '@/lib/require-pro'
import { loadSprayData, loadSprayHex } from '@/lib/spray-lab/data'
import { pageMeta } from '@/lib/seo'
import RecordView from '@/components/mlb-hub/RecordView'
import LabComingSoon from '@/components/lab/LabComingSoon'
import { PRERELEASE_HIDDEN } from '@/lib/release-flags'

export const metadata = pageMeta({
  title: 'Spray Lab: what xwOBA leaves out',
  description: 'Statcast’s xwOBA ignores which way a ball was hit, but a closer wall changes what a pulled fly ball produces. See how often each hitter pulls the air and how that lines up with Statcast, with the balls behind every number.',
  path: '/mlb/lab/spray',
})
export const dynamic = 'force-dynamic'

export default async function SprayLabPage({ searchParams }: { searchParams: Promise<{ p?: string; season?: string; tab?: string }> }) {
  if (PRERELEASE_HIDDEN) return <LabComingSoon href="/mlb/lab/spray" />   // held back from the live site (src/lib/release-flags.ts)
  const sp = await searchParams
  const isPro = await isProViewer()
  const [data, hex] = await Promise.all([loadSprayData(isPro), loadSprayHex()])
  const season = Number(sp.season)
  const initialSeason = data && data.seasons.includes(season) ? season : data?.seasons[0] ?? new Date().getFullYear()
  const pid = Number(sp.p)
  const initialId = data && Number.isInteger(pid) && data.rows.some(r => r.batterId === pid) ? pid : null
  return (
    <main style={{ minHeight: '100vh', background: 'var(--x9-cream, #FFFFFF)' }}>
      <RecordView kind="lab" refId="spray" label="Spray Lab" href="/mlb/lab/spray" />
      <BreadcrumbSchema items={[{ name: 'Home', path: '/' }, { name: 'MLB', path: '/mlb' }, { name: 'Spray Lab', path: '/mlb/lab/spray' }]} />
      <SiteHeader variant="page" />
      <MLBSubNav />
      <style>{'.spl-page{width: 100%; box-sizing: border-box;margin:0 auto;padding:22px 32px 100px}@media(max-width:640px){.spl-page{padding:16px 16px 80px}}'}</style>
      <div className="spl-page">
        {!data ? <Empty>The Spray Lab could not load its numbers just now. Try again shortly.</Empty>
          : data.rows.length === 0 ? <Empty>Spray numbers load with the next data refresh.</Empty>
          : <SprayLab rows={data.rows} seasons={data.seasons} model={data.model} hex={hex} isPro={isPro} initialSeason={initialSeason} initialId={initialId} initialTab={sp.tab ?? 'where'} />}
      </div>
    </main>
  )
}
