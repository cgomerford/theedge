// src/app/milb/teams/[slug]/page.tsx
//
// Minor League club slug route (/milb/teams/tacoma-rainiers, /milb/teams/durham-bulls, etc.).
// Mirrors /mlb/teams/[slug] in width (1800px), elevated ballpark command header,
// sliding orange tabs, directional tab cross-slide, and circular player headshots.

import { notFound } from 'next/navigation'
import type { Metadata } from 'next'
import SiteHeader from '@/components/SiteHeader'
import MilbTeamWorkspace from '@/components/milb/MilbTeamWorkspace'
import { BreadcrumbSchema, SportsTeamSchema } from '@/components/StructuredData'
import { affiliatesForOrg, findMilbTeamBySlug } from '@/lib/milb-teams'
import { MLB_TEAMS } from '@/lib/teams'
import {
  getMinorLeagueRoster,
  getMinorLeagueRecentOps,
  getMinorLeagueSeasonRecord,
  getMinorLeagueTeam,
  getMinorLeagueTeamStats,
} from '@/lib/fantasy-minors'
import { getTeamComposition } from '@/lib/team-composition'
import { getContracts } from '@/lib/front-office/team'
import { noindex, pageMeta } from '@/lib/seo'
import { fitDescription } from '@/lib/game-slug'

export const revalidate = 3600

type Props = { params: Promise<{ slug: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params
  const team = findMilbTeamBySlug(slug)
  if (!team) return { title: 'Minor League Team not found', ...noindex() }
  const parent = MLB_TEAMS.find(t => t.id === team.parentOrgId) ?? null
  const description = fitDescription(
    `${team.name} (${team.level}, ${team.league}) 2026 roster, batting and pitching leaders, last-14-day form, and ${parent ? `${parent.name} farm` : 'MiLB'} links.`,
    ['Free account.'],
  )
  return pageMeta({
    title: `${team.name} (${team.level}) 2026`,
    description,
    path: `/milb/teams/${team.slug}`,
  })
}

export default async function MilbTeamSlugPage({ params }: Props) {
  const { slug } = await params
  const team = findMilbTeamBySlug(slug)
  if (!team) notFound()

  const season = new Date().getFullYear()
  const parentTeam = MLB_TEAMS.find(t => t.id === team.parentOrgId) ?? null
  const siblings = affiliatesForOrg(team.parentOrgId)

  const [liveMeta, roster, seasonRecord, parentComp] = await Promise.all([
    getMinorLeagueTeam(team.id).catch(() => null),
    getMinorLeagueRoster(team.id, season).catch(() => []),
    getMinorLeagueSeasonRecord(team.id, team.sportId, season).catch(() => null),
    getTeamComposition(team.parentOrgId).catch(() => null),
  ])

  const rosterIds = roster.map(r => r.playerId)
  const parent40ManIds = (parentComp?.players ?? []).map(p => p.id)

  const [statsMap, recentMap, contracts] = await Promise.all([
    getMinorLeagueTeamStats(roster, team.sportId).catch(() => new Map()),
    getMinorLeagueRecentOps(roster, team.sportId).catch(() => new Map()),
    getContracts(rosterIds, season).catch(() => []),
  ])

  const seasonStats = Object.fromEntries(statsMap.entries())
  const recentOps = Object.fromEntries(recentMap.entries())

  return (
    <div style={{ minHeight: '100vh', background: 'var(--x9-cream, #FFFFFF)', color: '#231F1B' }}>
      <SportsTeamSchema name={team.name} path={`/milb/teams/${team.slug}`} />
      <BreadcrumbSchema
        items={[
          { name: 'Home', path: '/' },
          ...(parentTeam ? [{ name: parentTeam.name, path: `/mlb/teams/${parentTeam.slug}` }] : []),
          { name: team.name, path: `/milb/teams/${team.slug}` },
        ]}
      />
      <SiteHeader variant="page" />
      <MilbTeamWorkspace
        team={team}
        parentTeam={parentTeam}
        siblings={siblings}
        venue={liveMeta?.venue ?? null}
        season={season}
        roster={roster}
        seasonStats={seasonStats}
        recentOps={recentOps}
        seasonRecord={seasonRecord}
        parent40ManIds={parent40ManIds}
        contracts={contracts}
      />
    </div>
  )
}
