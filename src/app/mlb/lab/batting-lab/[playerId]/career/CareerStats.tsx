// src/app/mlb/lab/batting-lab/[playerId]/career/CareerStats.tsx
//
// Season-by-season MLB + MiLB stats, splits, and last-5 breakdown rendered inside the canonical Career tab.

import { notFound } from 'next/navigation'
import { getPlayerPageData } from '@/lib/player-page'
import { getPlayerOverview } from '@/lib/player-overview'
import { getCareer } from '@/lib/lab-profile/career'
import { log } from '@/lib/log'
import CareerSeasons from '@/components/lab-profile/CareerSeasons'
import { playerIdFromParam } from '@/lib/player-slug'
import { CareerTable, LastFive, SeasonReadout, Section, Splits, WhatChanged } from '@/components/player-page/PlayerOverviewView'

export default async function CareerStats({ params }: { params: Promise<{ playerId: string }> }) {
  const playerId = playerIdFromParam((await params).playerId)
  if (!Number.isInteger(playerId) || playerId <= 0) notFound()
  const data = await getPlayerPageData(playerId)
  if (!data) notFound()
  const [o, career] = await Promise.all([
    getPlayerOverview(data),
    getCareer('hitting', playerId).catch(e => { log.error('LabCareer', 'expected columns failed', e); return null }),
  ])
  const last = <Section title="Last 5 games" flush><LastFive o={o} /></Section>
  return (
    <div className={`pc-layout${career ? ' pc-stack' : ''}`}>
      <style>{`
        .pc-layout{display:grid;grid-template-columns:minmax(0,1fr);gap:24px;align-items:start}
        .pc-main,.pc-rail{display:grid;gap:24px;min-width:0}
        .pc-wide{min-width:0}
        @media (min-width:1120px){.pc-layout{grid-template-columns:minmax(0,1fr) 370px}}
        .pc-stack{grid-template-columns:minmax(0,1fr)}.pc-stack .pc-main{order:2}.pc-stack .pc-rail{order:1}
        @media (min-width:1120px){.pc-stack .pc-rail{grid-template-columns:repeat(2,minmax(0,1fr));grid-template-rows:auto 1fr}.pc-stack .pc-rail>:first-child{grid-row:1/3}}
      `}</style>
      {career && career.seasons.length > 0 && <div className="pc-wide"><Section title="MLB seasons, actual and expected"><CareerSeasons career={career} standalone /></Section></div>}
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
  )
}
