// src/app/mlb/lab/pitching-lab/[playerId]/layout.tsx
//
// SERVER layout for every /mlb/lab/pitching-lab/[playerId]/* page: 404s unknown ids, sets the title, wraps the lab shell.
// Overview, Arsenal, Career and Location Lab are free for everyone, signed in or not. Every other tab lives in the (pro) route group (Shape beside it):
// signed-out visitors get a sign-in card there, and a free account opens one full look a day, per player. The data APIs enforce the same split.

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
  const p = person.seasonPitching
  const statLine =
    p?.era && p?.whip
      ? ` — ${p.era} ERA, ${p.whip} WHIP${p.strikeOuts != null ? `, ${p.strikeOuts} K` : ''}.`
      : '.'
  return pageMeta({
    title: `${person.fullName} Stats, Pitch Shape, Arsenal & Statcast (${year})`,
    description: fitDescription(
      `${person.fullName}${team ? ` (${team.name})` : ''}${statLine} Live Statcast pitch shape, IVB/HB movement, strike-zone locations, and sequencing with sample sizes.`,
      ['Free account.'],
    ),
    path: labPath('pitching', Number(playerId), person.fullName),
    image: { path: `/mlb/lab/pitching-lab/${playerId}/opengraph-image`, alt: `${person.fullName}, Pitching Lab on x9Lab` },
  })
}

export default async function PitchingLabGate({ children, params }: { children: React.ReactNode; params: Promise<{ playerId: string }> }) {
  const { playerId } = await params
  if (!/^\d{5,7}$/.test(playerId)) notFound()
  const person = await getMlbPerson(Number(playerId))
  if (!person) notFound()
  const scope = await getLabScope(Number(playerId))
  const headline = !scope.minorsOnly ? await getHeadline('pitching', Number(playerId)) : null
  const team = MLB_TEAMS.find(t => t.id === person.teamId)
  const canonicalPath = labPath('pitching', Number(playerId), person.fullName)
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
      <PersonSchema name={person.fullName} path={canonicalPath} teamName={team?.name ?? null} position={person.position ?? 'P'} mlbId={person.id} />
      <BreadcrumbSchema items={crumbs} />
      <RecordView kind="lab" refId={`pitching-${playerId}`} label={`${person.fullName} · Pitching Lab`} href={canonicalPath} />
      <LabShell crumbsSlot={<Breadcrumbs items={crumbs} />} playerName={person.fullName} initialPerson={person} followSlot={follow} minorsOnly={scope.minorsOnly} hasMilbShape={scope.hasMilbShape} headline={headline}>{children}</LabShell>
    </>
  )
}
