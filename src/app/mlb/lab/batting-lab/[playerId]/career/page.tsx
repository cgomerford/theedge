// src/app/mlb/lab/batting-lab/[playerId]/career/page.tsx
//
// Canonical Batting Lab Career tab: bio, cross-level MiLB -> MLB progression + wRC+/WAR,
// MLB + MiLB career seasons, and the journey map.

import { notFound } from 'next/navigation'
import CareerBio from '@/components/lab-profile/CareerBio'
import CareerJourney from '@/components/lab-profile/CareerJourney'
import HitterProgressionCard, { type LevelStep } from '@/components/lab-profile/HitterProgressionCard'
import { C, Empty } from '@/components/team/ui'
import { getJourney } from '@/lib/lab-profile/journey'
import { getHitterWrcPlus } from '@/lib/lab-profile/wrc-plus'
import { getPlayerPageData, type YearByYearRow } from '@/lib/player-page'
import { playerIdFromParam } from '@/lib/player-slug'
import CareerStats from './CareerStats'

export const dynamic = 'force-dynamic'

const LEVEL_ORDER: Record<string, { label: string; rank: number }> = {
  rk: { label: 'Rookie', rank: 1 },
  a: { label: 'Single-A', rank: 2 },
  fsl: { label: 'Single-A', rank: 2 },
  'a+': { label: 'High-A', rank: 3 },
  higha: { label: 'High-A', rank: 3 },
  aa: { label: 'Double-A', rank: 4 },
  aaa: { label: 'Triple-A', rank: 5 },
  mlb: { label: 'MLB', rank: 6 },
}

function aggregateByLevel(minors: YearByYearRow[], mlb: YearByYearRow[]): LevelStep[] {
  type Acc = {
    label: string
    rank: number
    years: Set<string>
    pa: number
    ab: number
    h: number
    bb: number
    hbp: number
    sf: number
    k: number
    hr: number
    tb: number
  }
  const map = new Map<string, Acc>()
  const addRows = (rows: YearByYearRow[], forceMlb: boolean) => {
    // Deduplicate traded-year splits by preferring combined (teamId == null) rows when multiple exist for same season+level
    const bySeasonLvl = new Map<string, YearByYearRow[]>()
    for (const r of rows) {
      const rawKey = forceMlb ? 'mlb' : String(r.level ?? 'rk').toLowerCase()
      const meta = LEVEL_ORDER[rawKey]
      if (!meta) continue
      const k = `${meta.label}:${r.season}`
      const arr = bySeasonLvl.get(k) ?? []
      arr.push(r)
      bySeasonLvl.set(k, arr)
    }
    for (const [k, group] of bySeasonLvl.entries()) {
      const label = k.split(':')[0]
      const meta = Object.values(LEVEL_ORDER).find(m => m.label === label)!
      const chosen = group.length > 1 ? (group.find(x => !x.teamId) ? [group.find(x => !x.teamId)!] : group) : group
      const acc = map.get(label) ?? {
        label,
        rank: meta.rank,
        years: new Set<string>(),
        pa: 0,
        ab: 0,
        h: 0,
        bb: 0,
        hbp: 0,
        sf: 0,
        k: 0,
        hr: 0,
        tb: 0,
      }
      for (const r of chosen) {
        const s = r.stat
        const pa = Number(s.plateAppearances ?? 0)
        const ab = Number(s.atBats ?? 0)
        const h = Number(s.hits ?? 0)
        const bb = Number(s.baseOnBalls ?? 0)
        const hbp = Number(s.hitByPitch ?? 0)
        const sf = Number(s.sacFlies ?? 0)
        const kCnt = Number(s.strikeOuts ?? 0)
        const hr = Number(s.homeRuns ?? 0)
        const tb = Number(s.totalBases ?? 0)
        if (pa <= 0 && ab <= 0) continue
        acc.years.add(r.season)
        acc.pa += pa || ab + bb + hbp + sf
        acc.ab += ab
        acc.h += h
        acc.bb += bb
        acc.hbp += hbp
        acc.sf += sf
        acc.k += kCnt
        acc.hr += hr
        acc.tb += tb
      }
      if (acc.pa > 0) map.set(label, acc)
    }
  }
  addRows(minors, false)
  addRows(mlb, true)

  const fmt3 = (v: number | null) => (v == null ? '-' : v.toFixed(3).replace(/^0/, ''))
  return [...map.values()]
    .sort((a, b) => a.rank - b.rank)
    .map(a => {
      const yrs = [...a.years].sort()
      const seasons = yrs.length <= 1 ? (yrs[0] ?? '') : `${yrs[0]}-${yrs[yrs.length - 1]}`
      const avg = a.ab > 0 ? a.h / a.ab : null
      const obpDen = a.ab + a.bb + a.hbp + a.sf
      const obp = obpDen > 0 ? (a.h + a.bb + a.hbp) / obpDen : null
      const slg = a.ab > 0 ? a.tb / a.ab : null
      const ops = obp != null && slg != null ? obp + slg : null
      const iso = slg != null && avg != null ? slg - avg : null
      return {
        level: a.label,
        seasons,
        pa: a.pa,
        avg: fmt3(avg),
        obp: fmt3(obp),
        slg: fmt3(slg),
        ops,
        iso,
        kPct: a.pa > 0 ? a.k / a.pa : null,
        bbPct: a.pa > 0 ? a.bb / a.pa : null,
        hr: a.hr,
      }
    })
}

export default async function BattingLabCareer({ params }: { params: Promise<{ playerId: string }> }) {
  const id = playerIdFromParam((await params).playerId)
  if (!Number.isInteger(id) || id <= 0) notFound()
  const season = new Date().getUTCFullYear()
  const [journey, pageData, wrc] = await Promise.all([
    getJourney(id, 'hitting'),
    getPlayerPageData(id).catch(() => null),
    getHitterWrcPlus(id, season).catch(() => null),
  ])
  const steps = pageData ? aggregateByLevel(pageData.minorsHitting, pageData.yearByYearHitting) : []

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr)', gap: 24 }}>
      {journey && <CareerBio bio={journey.bio} />}
      {steps.length > 0 && (
        <HitterProgressionCard
          steps={steps}
          wrcPlus={wrc?.value ?? null}
          war={wrc?.war ?? null}
          wRaa={wrc?.wRaa ?? null}
          season={season}
        />
      )}
      <CareerStats params={params} />
      <section>
        <h2 style={{ margin: '0 0 12px', fontSize: 30, fontWeight: 800, letterSpacing: '-0.01em' }}>The story so far</h2>
        {journey?.chapters.length ? <CareerJourney chapters={journey.chapters} /> : <Empty>No career record available right now.</Empty>}
        <p style={{ margin: '8px 0 0', fontSize: 10, color: C.faint }}>Source: MLB Stats API. A club is shown when he has a game on record for it, at its ground for that season. Injured-list spells come from the transaction log.</p>
      </section>
    </div>
  )
}
