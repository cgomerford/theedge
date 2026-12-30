// src/app/mlb/lab/situational-craft/page.tsx
//
// Situational Craft (xSit+ v2): with runners on, how much of a club's and a hitter's production was the hitter, and how much was the environment (runner speed, outfield arms and range, ballpark).
// Reads the precomputed tables only: situational_craft_v2_team / _player / _meta (pipeline/export_v2.py, nightly) and, for the runner conversions in the profile, the v1 tables (pipeline/export.py).
// The simulator and the tag-up chart load static lookup grids in the browser (src/lib/situational-craft/*.json). No Savant or MLB fetch and no model run in the render path.
// The page is free: nothing on it is Pro. A static route, so it wins over the /mlb/lab/[slug] "coming soon" stub. xSit+ v2 is shown as a description, with the benchmark that says it is not a forecast.

import SiteHeader from '@/components/SiteHeader'
import MLBSubNav from '@/components/MLBSubNav'
import SituationalCraft from '@/components/situational-craft/SituationalCraft'
import { Empty } from '@/components/team/ui'
import { BreadcrumbSchema } from '@/components/StructuredData'
import { loadMetaV2, loadPlayersV2, loadTeamsV2 } from '@/lib/situational-craft/data-v2'
import { loadPlayers, loadTeams } from '@/lib/situational-craft/data'
import { pageMeta } from '@/lib/seo'
import RecordView from '@/components/mlb-hub/RecordView'
import LabComingSoon from '@/components/lab/LabComingSoon'
import { PRERELEASE_HIDDEN } from '@/lib/release-flags'

export const metadata = pageMeta({
  title: 'Situational Craft (xSit+ v2): the hitter’s part with runners on',
  description: 'Every runners-on batted ball replayed with league-average runners, outfield arms, range and ballpark: what the environment moved, the tag-up danger zone, and each club’s and hitter’s situational pillars with the sample behind them.',
  path: '/mlb/lab/situational-craft',
})
export const dynamic = 'force-dynamic'

export default async function SituationalCraftPage({ searchParams }: { searchParams: Promise<{ season?: string }> }) {
  if (PRERELEASE_HIDDEN) return <LabComingSoon href="/mlb/lab/situational-craft" />   // held back from the live site (src/lib/release-flags.ts)
  const sp = await searchParams
  const meta = await loadMetaV2()
  const seasons = (meta ?? []).map(m => m.season)
  const asked = Number(sp.season)
  const season = seasons.includes(asked) ? asked : seasons[0]
  const [teams, players] = season ? await Promise.all([loadTeamsV2(season), loadPlayersV2(season)]) : [null, null]
  // v1 runner conversions for the profile; a separate Promise.all so the v2 reads above never shift
  const [v1Teams, v1Players] = season ? await Promise.all([loadTeams(season), loadPlayers(season)]) : [null, null]
  const ok = meta && meta.length > 0 && teams && teams.length > 0 && players
  return (
    <main style={{ minHeight: '100vh', background: 'var(--x9-cream, #FFFFFF)' }}>
      <RecordView kind="lab" refId="situational-craft" label="Situational Craft" href="/mlb/lab/situational-craft" />
      <BreadcrumbSchema items={[{ name: 'Home', path: '/' }, { name: 'MLB', path: '/mlb' }, { name: 'Situational Craft', path: '/mlb/lab/situational-craft' }]} />
      <SiteHeader variant="page" />
      <MLBSubNav />
      <style>{'.sc-page{width: 100%; box-sizing: border-box;margin:0 auto;padding:22px 32px 100px}@media(max-width:640px){.sc-page{padding:16px 16px 80px}}'}</style>
      <div className="sc-page">
        {!meta ? <Empty>Situational Craft could not load its numbers just now. Try again shortly.</Empty>
          : !ok ? <Empty>Situational Craft numbers load with the next data refresh.</Empty>
          : <SituationalCraft season={season} seasons={seasons} teams={teams} players={players} meta={meta.find(m => m.season === season) ?? null} v1Teams={v1Teams} v1Players={v1Players} />}
      </div>
    </main>
  )
}
