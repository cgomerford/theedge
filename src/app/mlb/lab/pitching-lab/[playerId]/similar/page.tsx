// src/app/mlb/lab/pitching-lab/[playerId]/similar/page.tsx
//
// Canonical Pitching Lab Similar Pitchers tab inside ShapeFrame.
// Open to everyone (PNG export is Pro / dev); dedicated SEO metadata when visible.

import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import ShapeFrame from '@/components/lab-profile/ShapeFrame'
import SimilarBoard from '@/components/lab-profile/SimilarBoard'
import { C, SANS } from '@/components/team/ui'
import { LEVEL_LABEL, type Level } from '@/lib/milb-shape/levels'
import { getMlbPerson } from '@/lib/mlb-person.server-fetch-allowed'
import { labPath, playerIdFromParam } from '@/lib/player-slug'
import { HIDDEN_PITCHING_TABS, PRERELEASE_HIDDEN } from '@/lib/release-flags'
import { isProViewer } from '@/lib/require-pro'
import { compLevels, listFeaturedMilbComps, loadPitcherComps } from '@/lib/similar-pitchers/data'
import { loadSimilarProfiles } from '@/lib/similar-pitchers/profiles'
import { pitchingSubPageMeta } from '../seo'

export const dynamic = 'force-dynamic'

export async function generateMetadata({ params }: { params: Promise<{ playerId: string }> }): Promise<Metadata> {
  const { playerId } = await params
  return pitchingSubPageMeta(playerId, {
    seg: 'similar',
    title: (name, year) => `Pitchers Similar to ${name} (${year})`,
    description: (name, team, year) =>
      `MLB and MiLB pitchers with similar pitch shape, arm slot, movement, and outcomes to ${name}${team ? ` (${team})` : ''} in ${year}.`,
  })
}

export default async function SimilarPitchersPage({
  params,
  searchParams,
}: {
  params: Promise<{ playerId: string }>
  searchParams: Promise<{ season?: string; level?: string }>
}) {
  const [{ playerId }, sp] = await Promise.all([params, searchParams])
  if (PRERELEASE_HIDDEN && HIDDEN_PITCHING_TABS.includes('similar')) redirect(`/mlb/lab/pitching-lab/${playerId}`)
  const id = playerIdFromParam(playerId)
  const season = Number(sp.season)

  const [person, levels, isPro, featuredMilb] = await Promise.all([
    getMlbPerson(id),
    compLevels(id),
    isProViewer(),
    listFeaturedMilbComps(6),
  ])

  const base = labPath('pitching', id, person?.fullName)
  const want = sp.level && levels.includes(sp.level) ? sp.level : levels[0] ?? 'mlb'
  const data = await loadPitcherComps(id, Number.isInteger(season) && season > 2000 ? season : undefined, want, isPro)
  const profiles = data ? await loadSimilarProfiles(data, isPro) : { target: null, byId: {}, outcomeComps: [] }
  const canExport = isPro || process.env.NODE_ENV === 'development'

  return (
    <ShapeFrame base={base} active="similar">
      {data ? (
        <SimilarBoard data={data} profiles={profiles} isPro={isPro} canExport={canExport} featuredMilb={featuredMilb} />
      ) : (
        <div
          style={{
            background: C.card,
            border: `1px solid ${C.line}`,
            borderRadius: 6,
            padding: 18,
            fontFamily: SANS,
          }}
        >
          <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: C.ink }}>Similar pitchers</h2>
          <p style={{ margin: '6px 0 0', fontSize: 13, color: C.mute }}>
            Requires 300+ tracked pitches in a season (MLB, Triple-A, or Florida State League).
          </p>
          {featuredMilb.length > 0 && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))', gap: 8, marginTop: 14 }}>
              {featuredMilb.map(p => (
                <Link
                  key={`${p.level}-${p.id}`}
                  href={`${labPath('pitching', p.id, p.name)}/similar?level=${p.level}`}
                  style={{
                    display: 'block',
                    padding: '10px 12px',
                    background: C.cream,
                    border: `1px solid ${C.line}`,
                    borderRadius: 6,
                    textDecoration: 'none',
                    color: C.ink,
                  }}
                >
                  <b style={{ display: 'block', fontSize: 13.5 }}>{p.name}</b>
                  <span style={{ fontSize: 12, color: C.mute }}>
                    {LEVEL_LABEL[p.level as Level] ?? p.level.toUpperCase()}
                    {p.topCompName ? ` · ${p.topCompName}` : ''}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </div>
      )}
    </ShapeFrame>
  )
}
