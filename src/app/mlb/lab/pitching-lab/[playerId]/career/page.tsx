// src/app/mlb/lab/pitching-lab/[playerId]/career/page.tsx — Pitching Lab → Career
//
// Moved off the Overview (George, 2026-12-08) so the Overview is the dashboard alone: every season on record, his last five games, the current
// season line, the last 30 days against the season, and splits. Free for everyone, like the Overview. The same server pieces as the player
// page (PlayerOverviewView), so the numbers match it. Reads no cookies, headers or search params, so it is cached like the Overview.

import { notFound } from 'next/navigation'
import { getPlayerPageData } from '@/lib/player-page'
import { getPlayerOverview } from '@/lib/player-overview'
import { playerIdFromParam } from '@/lib/player-slug'
import { CareerTable, LastFive, SeasonReadout, Section, Splits, WhatChanged } from '@/components/player-page/PlayerOverviewView'

export const revalidate = 86400
export async function generateStaticParams() { return [] }

export default async function PitchingLabCareer({ params }: { params: Promise<{ playerId: string }> }) {
  const playerId = playerIdFromParam((await params).playerId)
  if (!Number.isInteger(playerId) || playerId <= 0) notFound()
  const data = await getPlayerPageData(playerId)
  if (!data) notFound()
  const o = await getPlayerOverview(data)
  return (
    <div className="pc-layout">
      <style>{`
        .pc-layout{display:grid;grid-template-columns:minmax(0,1fr);gap:24px;align-items:start}
        .pc-main,.pc-rail{display:grid;gap:24px;min-width:0}
        @media (min-width:1120px){.pc-layout{grid-template-columns:minmax(0,1fr) 370px}}
      `}</style>
      <div className="pc-main">
        <Section title="Career" sub={o.isMlb ? 'Every MLB and MiLB season on record' : 'Every level he has played at'}>
          <CareerTable o={o} data={data} />
        </Section>
        <Section title="Last 5 games" flush>
          <LastFive o={o} />
        </Section>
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
