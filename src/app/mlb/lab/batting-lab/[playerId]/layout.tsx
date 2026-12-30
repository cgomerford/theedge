// src/app/mlb/lab/batting-lab/[playerId]/layout.tsx
//
// SERVER layout for every /mlb/lab/batting-lab/[playerId]/* page. Overview, vs pitch type and Location Lab are open to everyone, signed in or
// not. The rest need an account: the tabs in the (pro) group (hot zone overlay, sequencing, H2H, trends) spend a free account's one full look
// a day on this player, and the tabs in the (member) group (spray, swing, contact, outcomes, platoon, approach) read stored tables and
// are open to any signed-in member. Signed-out visitors get a sign-in card on those (their layouts), never the data. The data APIs enforce the
// same split (lib/deep-look.ts), so bypassing a page does not reach it.

import LabShell from './LabShell'
import { getLabScope } from '@/lib/lab-scope'
import { getHeadline } from '@/lib/lab-profile/career'
import FollowIsland from '@/components/signup/FollowIsland'
import { latestMlbSeason } from '@/lib/pitch-shape/season'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getMlbPerson } from '@/lib/mlb-person.server-fetch-allowed'
import { pageMeta } from '@/lib/seo'
import { fitDescription } from '@/lib/game-slug'
import { labPath } from '@/lib/player-slug'
import { MLB_TEAMS } from '@/lib/teams'
import { BreadcrumbSchema, PersonSchema } from '@/components/StructuredData'
import Breadcrumbs from '@/components/Breadcrumbs'
import RecordView from '@/components/mlb-hub/RecordView'

// This layout reads no session (the Follow button is a client island), so it does not make the cached overview dynamic. It deliberately sets NO revalidate / generateStaticParams: the gated tabs under it read
// the session at request time and must stay per-viewer, and a route marked cacheable that then reads cookies fails with a 500 (seen 2026-11-24). Caching is set on the overview pages themselves.

export async function generateMetadata({ params }: { params: Promise<{ playerId: string }> }): Promise<Metadata> {
  const { playerId } = await params
  if (!/^\d{5,7}$/.test(playerId)) notFound()
  const person = await getMlbPerson(Number(playerId))
  if (!person) notFound()
  const year = await latestMlbSeason()   // the active data season, not the calendar year
  const team = MLB_TEAMS.find(t => t.id === person.teamId)
  const h = person.seasonHitting
  const statLine =
    h?.avg && h?.ops
      ? ` — ${h.avg} AVG, ${h.ops} OPS${h.homeRuns != null ? `, ${h.homeRuns} HR` : ''}.`
      : '.'
  return pageMeta({
    title: `${person.fullName} Stats, Statcast, xwOBA & Hot Zones (${year})`,
    description: fitDescription(
      `${person.fullName}${team ? ` (${team.name})` : ''}${statLine} Live Statcast 9-zone xwOBA, contact quality, spray direction, and pitch-type splits with sample sizes.`,
      ['Free account.'],
    ),
    path: labPath('batting', Number(playerId), person.fullName),
    image: { path: `/mlb/lab/batting-lab/${playerId}/opengraph-image`, alt: `${person.fullName}, Batting Lab on x9Lab` },
  })
}

export default async function BattingLabGate({ children, params }: { children: React.ReactNode; params: Promise<{ playerId: string }> }) {
  const { playerId } = await params
  if (!/^\d{5,7}$/.test(playerId)) notFound()
  const person = await getMlbPerson(Number(playerId))
  if (!person) notFound()
  const scope = await getLabScope(Number(playerId))
  const headline = !scope.minorsOnly ? await getHeadline('hitting', Number(playerId)) : null
  const team = MLB_TEAMS.find(t => t.id === person.teamId)
  const canonicalPath = labPath('batting', Number(playerId), person.fullName)
  // one list feeds both the BreadcrumbList JSON-LD and the visible trail, so they cannot disagree
  const crumbs = [
    { name: 'Home', path: '/' },
    { name: 'MLB', path: '/mlb' },
    ...(team ? [{ name: team.name, path: `/mlb/teams/${team.slug}` }] : []),
    { name: person.fullName, path: canonicalPath },
  ]
  const follow = <FollowIsland kind="player" refId={playerId} name={person.fullName} />
  return (
    <>
      <PersonSchema name={person.fullName} path={canonicalPath} teamName={team?.name ?? null} position={person.position ?? null} mlbId={person.id} />
      <BreadcrumbSchema items={crumbs} />
      <RecordView kind="lab" refId={`batting-${playerId}`} label={`${person.fullName} · Batting Lab`} href={canonicalPath} />
      <LabShell crumbsSlot={<Breadcrumbs items={crumbs} />} playerName={person.fullName} initialPerson={person} followSlot={follow} minorsOnly={scope.minorsOnly} hasMilbLog={scope.hasMilbLog} headline={headline}>{children}</LabShell>
    </>
  )
}
