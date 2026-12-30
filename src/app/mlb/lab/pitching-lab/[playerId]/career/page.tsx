// src/app/mlb/lab/pitching-lab/[playerId]/career/page.tsx
//
// Canonical Pitching Lab Career tab: bio, MLB actual vs expected seasons, every-level career table,
// last 5 games, current season readout, splits, and MLB journey timeline inside ShapeFrame.

import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import ShapeFrame from '@/components/lab-profile/ShapeFrame'
import CareerBio from '@/components/lab-profile/CareerBio'
import CareerJourney from '@/components/lab-profile/CareerJourney'
import CareerSeasons from '@/components/lab-profile/CareerSeasons'
import { CareerTable, LastFive, SeasonReadout, Section, Splits, WhatChanged } from '@/components/player-page/PlayerOverviewView'
import { C, Empty } from '@/components/team/ui'
import { getCareer } from '@/lib/lab-profile/career'
import { getJourney } from '@/lib/lab-profile/journey'
import { log } from '@/lib/log'
import { getPlayerOverview } from '@/lib/player-overview'
import { getPlayerPageData } from '@/lib/player-page'
import { labPath, playerIdFromParam } from '@/lib/player-slug'
import { pitchingSubPageMeta } from '../seo'

export const revalidate = 86400
export async function generateStaticParams() { return [] }

export async function generateMetadata({ params }: { params: Promise<{ playerId: string }> }): Promise<Metadata> {
  const { playerId } = await params
  return pitchingSubPageMeta(playerId, {
    seg: 'career',
    title: (name, year) => `${name} Career Pitching Stats, Splits & MLB Journey (${year})`,
    description: (name, team) =>
      `${name}${team ? ` (${team})` : ''} career pitching stats across MLB and MiLB levels: actual vs expected numbers, recent form, splits, and team timeline.`,
  })
}

export default async function PitchingLabCareer({ params }: { params: Promise<{ playerId: string }> }) {
  const { playerId } = await params
  const id = playerIdFromParam(playerId)
  if (!Number.isInteger(id) || id <= 0) notFound()
  const data = await getPlayerPageData(id)
  if (!data) notFound()
  const [o, career, journey] = await Promise.all([
    getPlayerOverview(data),
    getCareer('pitching', id).catch(e => { log.error('LabCareer', 'expected columns failed', e); return null }),
    getJourney(id).catch(e => { log.error('LabCareer', 'journey failed', e); return null }),
  ])
  const base = labPath('pitching', id, data.identity.fullName)
  const last = <Section title="Last 5 games" flush><LastFive o={o} /></Section>

  return (
    <ShapeFrame base={base} active="career">
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr)', gap: 24 }}>
        {journey && <CareerBio bio={journey.bio} />}
        <div className={`pc-layout${career ? ' pc-stack' : ''}`}>
          <style>{`
            .pc-layout{display:grid;grid-template-columns:minmax(0,1fr);gap:24px;align-items:start}
            .pc-main,.pc-rail{display:grid;gap:24px;min-width:0}
            .pc-wide{min-width:0}
            @media (min-width:1120px){.pc-layout{grid-template-columns:minmax(0,1fr) 370px}}
            .pc-stack{grid-template-columns:minmax(0,1fr)}.pc-stack .pc-main{order:2}.pc-stack .pc-rail{order:1}
            @media (min-width:1120px){.pc-stack .pc-rail{grid-template-columns:repeat(2,minmax(0,1fr));grid-template-rows:auto 1fr}.pc-stack .pc-rail>:first-child{grid-row:1/3}}
          `}</style>
          {career && career.seasons.length > 0 && (
            <div className="pc-wide">
              <Section title="MLB seasons, actual and expected">
                <CareerSeasons career={career} standalone />
              </Section>
            </div>
          )}
          <div className="pc-main">
            <Section title={career?.seasons.length ? 'Every level' : 'Career'} sub={o.isMlb ? 'Every MLB and MiLB season on record' : 'Every level he has played at'}>
              <CareerTable o={o} data={data} />
            </Section>
            {last}
          </div>
          <aside className="pc-rail" aria-label="Season summary">
            <Section title={`${o.season} season${o.isMlb ? '' : ` · ${o.level.label}`}`}>
              <SeasonReadout o={o} />
            </Section>
            <Section title="What changed" sub="Last 30 days against the season" flush={Boolean(o.last30 && o.line)}>
              <WhatChanged o={o} />
            </Section>
            <Section title="Splits" flush>
              <Splits o={o} />
            </Section>
          </aside>
        </div>
        <section>
          <h2 style={{ margin: '0 0 12px', fontSize: 30, fontWeight: 800, letterSpacing: '-0.01em' }}>The story so far</h2>
          {journey?.chapters.length ? <CareerJourney chapters={journey.chapters} /> : <Empty>No career record available right now.</Empty>}
          <p style={{ margin: '8px 0 0', fontSize: 10, color: C.faint }}>Source: MLB Stats API. A club is shown when he has a game on record for it, at its ground for that season. Injured-list spells come from the transaction log.</p>
        </section>
      </div>
    </ShapeFrame>
  )
}
