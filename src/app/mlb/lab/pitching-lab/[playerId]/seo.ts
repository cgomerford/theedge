// src/app/mlb/lab/pitching-lab/[playerId]/seo.ts
//
// Shared SEO metadata helper for public Pitching Lab sub-pages (Statcast, Arsenal, Career, Similar)
// so each indexable tab declares its own canonical URL, title, and description.

import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getMlbPerson } from '@/lib/mlb-person.server-fetch-allowed'
import { latestMlbSeason } from '@/lib/pitch-shape/season'
import { fitDescription } from '@/lib/game-slug'
import { labPath, playerIdFromParam } from '@/lib/player-slug'
import { pageMeta } from '@/lib/seo'
import { MLB_TEAMS } from '@/lib/teams'

export async function pitchingSubPageMeta(
  rawId: string,
  opts: { seg: string; title: (name: string, year: number) => string; description: (name: string, team: string | null, year: number) => string },
): Promise<Metadata> {
  const id = playerIdFromParam(rawId)
  if (!Number.isInteger(id) || id < 100000 || id > 9999999) notFound()
  const [person, year] = await Promise.all([getMlbPerson(id), latestMlbSeason()])
  if (!person) notFound()
  const team = MLB_TEAMS.find(t => t.id === person.teamId)?.name ?? null
  const path = `${labPath('pitching', id, person.fullName)}/${opts.seg}`
  return pageMeta({
    title: opts.title(person.fullName, year),
    description: fitDescription(opts.description(person.fullName, team, year), ['Free account.']),
    path,
    image: { path: `/mlb/lab/pitching-lab/${id}/opengraph-image`, alt: `${person.fullName}, Pitching Lab on x9Lab` },
  })
}
