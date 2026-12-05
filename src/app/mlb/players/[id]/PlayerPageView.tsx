// src/app/mlb/players/[id]/PlayerPageView.tsx
//
// The player page body, shared by page.tsx (MLB, the default) and at/[level]/page.tsx (a level chosen with ?level=, rewritten to that path in next.config.ts).
// Server component. Fetches identity + bio in one shot (single MLB API
// hydrate call), passes it to the client shell. Statcast, splits, game
// log all fetch client-side per-tab so the initial render isn't blocked
// by Savant CSVs.
//
// This is the BASIC stats page — advanced views live in the Batting /
// Pitching Lab. Old deep links (?tab=lab, used by MlbDeepDives cards) land on
// this page's Lab tab, which is either the lab hand-off (Pro) or the locked card.

import { notFound, permanentRedirect } from 'next/navigation'
import { getPlayerPageData } from '@/lib/player-page'
import SiteHeader from '@/components/SiteHeader'
import MLBSubNav from '@/components/MLBSubNav'
import { getPlayerOverview } from '@/lib/player-overview'
import { PlayerHeader, LatestGame, GoDeeper, OverviewBody, ZonesShell, Section, LevelSwitcher, NotTracked } from '@/components/player-page/PlayerOverviewView'

import { PersonSchema, BreadcrumbSchema } from '@/components/StructuredData'
import { parsePlayerParam, playerPath } from '@/lib/player-slug'
import FollowIsland from '@/components/signup/FollowIsland'
import ZonesGateIsland from '@/components/player-page/ZonesGateIsland'
import RecordView from '@/components/mlb-hub/RecordView'

// No cookies, headers or search params are read here, so the page can be cached (revalidate in the page files). Who is looking is answered by two client islands: FollowIsland (/api/me/follow-state)
// and ZonesGateIsland (/api/me/player-zones). `level` comes from the path (at/[level]), never from ?level= directly.
export default async function PlayerPageView({ param, level }: { param: string; level?: string }) {
  // The address is /mlb/players/<name>-<id> (src/lib/player-slug.ts); a bare id or a wrong or old name is accepted and sent, permanently, to the right one so search engines keep one address per player.
  const parsed = parsePlayerParam(param)
  if (!parsed || parsed.id < 100000 || parsed.id > 9999999) notFound()
  const playerId = parsed.id

  const data = await getPlayerPageData(playerId, { strict: true })   // throws PlayerDataUnavailable (a server error) when MLB's API cannot be reached; null is a real 404
  if (!data) notFound()
  const canonicalPath = playerPath(playerId, data.identity.fullName)
  if (decodeURIComponent(param) !== canonicalPath.split('/').pop()) {
    permanentRedirect(level ? `${canonicalPath}?level=${level}` : canonicalPath)
  }

  const overview = await getPlayerOverview(data, level)

  return (
    <main style={{ minHeight: '100vh', background: '#FAF8F3', color: '#1A1A1A' }}>
      <RecordView kind="player" refId={String(playerId)} label={data.identity.fullName} href={canonicalPath} />
      <PersonSchema name={data.identity.fullName} path={canonicalPath} teamName={data.identity.currentTeam?.name ?? null} />
      <BreadcrumbSchema items={[{ name: 'Home', path: '/' }, { name: 'MLB', path: '/mlb' }, { name: data.identity.fullName, path: canonicalPath }]} />
      <SiteHeader variant="page" />
      <MLBSubNav />
      <div className="x9-wrap" style={{ paddingTop: 16, paddingBottom: 72 }}>
        <PlayerHeader data={data} follow={<FollowIsland kind="player" refId={String(playerId)} name={data.identity.fullName} />} />
        {overview.seasonNote ? <p style={{ margin: '0 0 8px', fontSize: 14, color: '#8a8275' }}>{overview.seasonNote}</p> : null}
        <GoDeeper data={data} current="player" />
        <LevelSwitcher o={overview} basePath={canonicalPath} />
        <LatestGame o={overview} />
        <OverviewBody o={overview} data={data} />

        <Section title="Zones">
          {!overview.isMlb ? <NotTracked what="Statcast zone data" level={overview.level.name} /> : (
            <ZonesGateIsland playerId={playerId} subject={data.identity.isPitcher ? 'pitcher' : 'batter'} teamId={data.identity.currentTeam?.id ?? null} color={data.identity.currentTeam?.primaryColor ?? '#1A1A1A'} season={overview.season} shell={<ZonesShell />} />
          )}
        </Section>
      </div>
    </main>
  )
}
