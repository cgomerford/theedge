// src/lib/team-profile/identity.ts
//
// Analytical helpers for the Team Identity tab:
//   - Workload-weighted hitter age (by PA) and pitcher age (by IP)
//   - Playing-time age tiers (<=25, 26-30, 31+)
//   - Real contract/payroll commitments from player_contract_seasons (via
//     lib/front-office/team.ts). Never fabricates missing salaries.

import type { TeamProfile } from './index'
import type { ContractYear } from '@/lib/front-office/team'

export const MLB_CBT_2026_USD = 244_000_000

export type AgeTierShare = {
  label: string
  hitterPct: number
  pitcherPct: number
  combinedPct: number
  count: number
}

export type ClubAgeProfile = {
  weightedHitterAge: number | null
  weightedPitcherAge: number | null
  weightedOverallAge: number | null
  vet31SharePct: number | null
  young25SharePct: number | null
  tiers: AgeTierShare[]
  ageLabel: 'Young core' | 'Prime window' | 'Aging roster' | 'Mixed roster'
}

export type ContractLeaderRow = {
  playerId: number
  name: string
  pos: string
  age: number | null
  salaryUsd: number
  deferredUsd: number
  yearsLeft: number
  option: string | null
}

export type YearlyPayrollRow = {
  season: number
  guaranteedUsd: number
  optionUsd: number
  deferredUsd: number
  totalUsd: number
}

export type ClubPayrollSummary = {
  season: number
  hasData: boolean
  playersWithContracts: number
  currentPayrollUsd: number
  currentDeferredUsd: number
  cbtDeltaUsd: number
  top5SharePct: number | null
  aging31PayrollPct: number | null
  topContracts: ContractLeaderRow[]
  byYear: YearlyPayrollRow[]
  spendLabel: 'High payroll' | 'Mid-tier payroll' | 'Low payroll' | null
}

export function buildClubAgeProfile(p: TeamProfile): ClubAgeProfile {
  const hitters = (p.roster?.hitters ?? []).filter(h => h.age != null && h.pa > 0)
  const pitchers = (p.roster?.pitchers ?? []).filter(x => x.age != null && x.ip > 0)

  const totalPa = hitters.reduce((a, h) => a + h.pa, 0)
  const totalIp = pitchers.reduce((a, x) => a + x.ip, 0)

  const weightedHitterAge =
    totalPa > 0 ? hitters.reduce((a, h) => a + (h.age as number) * h.pa, 0) / totalPa : null
  const weightedPitcherAge =
    totalIp > 0 ? pitchers.reduce((a, x) => a + (x.age as number) * x.ip, 0) / totalIp : null

  const weightedOverallAge =
    weightedHitterAge != null && weightedPitcherAge != null
      ? (weightedHitterAge + weightedPitcherAge) / 2
      : weightedHitterAge ?? weightedPitcherAge

  const buckets = [
    { label: '25 & under', match: (age: number) => age <= 25 },
    { label: '26–30 (prime)', match: (age: number) => age >= 26 && age <= 30 },
    { label: '31+ (veterans)', match: (age: number) => age >= 31 },
  ]

  const tiers: AgeTierShare[] = buckets.map(b => {
    const hRows = hitters.filter(h => b.match(h.age as number))
    const pRows = pitchers.filter(x => b.match(x.age as number))
    const hPct = totalPa > 0 ? (hRows.reduce((a, h) => a + h.pa, 0) / totalPa) * 100 : 0
    const pPct = totalIp > 0 ? (pRows.reduce((a, x) => a + x.ip, 0) / totalIp) * 100 : 0
    const combinedPct = totalPa > 0 && totalIp > 0 ? (hPct + pPct) / 2 : totalPa > 0 ? hPct : pPct
    return {
      label: b.label,
      hitterPct: hPct,
      pitcherPct: pPct,
      combinedPct,
      count: hRows.length + pRows.length,
    }
  })

  const young25SharePct = totalPa > 0 || totalIp > 0 ? tiers[0].combinedPct : null
  const vet31SharePct = totalPa > 0 || totalIp > 0 ? tiers[2].combinedPct : null

  const ageLabel: ClubAgeProfile['ageLabel'] =
    weightedOverallAge == null
      ? 'Mixed roster'
      : weightedOverallAge <= 27.3
        ? 'Young core'
        : weightedOverallAge >= 29.4
          ? 'Aging roster'
          : 'Prime window'

  return {
    weightedHitterAge,
    weightedPitcherAge,
    weightedOverallAge,
    vet31SharePct,
    young25SharePct,
    tiers,
    ageLabel,
  }
}

export function buildClubPayrollSummary(
  p: TeamProfile,
  contracts: ContractYear[],
  season: number,
): ClubPayrollSummary {
  const playerMap = new Map<number, { name: string; pos: string; age: number | null }>()
  for (const h of p.roster?.hitters ?? []) {
    playerMap.set(h.id, { name: h.name, pos: h.pos, age: h.age })
  }
  for (const pit of p.roster?.pitchers ?? []) {
    playerMap.set(pit.id, { name: pit.name, pos: pit.role, age: pit.age })
  }

  const currentRows = contracts.filter(c => c.season === season && c.salary > 0)
  if (currentRows.length === 0) {
    return {
      season,
      hasData: false,
      playersWithContracts: 0,
      currentPayrollUsd: 0,
      currentDeferredUsd: 0,
      cbtDeltaUsd: -MLB_CBT_2026_USD,
      top5SharePct: null,
      aging31PayrollPct: null,
      topContracts: [],
      byYear: [],
      spendLabel: null,
    }
  }

  const currentPayrollUsd = currentRows.reduce((a, r) => a + r.salary, 0)
  const currentDeferredUsd = currentRows.reduce((a, r) => a + r.deferred, 0)

  const yearsByPlayer = new Map<number, number>()
  for (const c of contracts) {
    if (c.season >= season && c.salary > 0) {
      yearsByPlayer.set(c.playerId, (yearsByPlayer.get(c.playerId) ?? 0) + 1)
    }
  }

  const sortedCurrent = [...currentRows].sort((a, b) => b.salary - a.salary)
  const top5Usd = sortedCurrent.slice(0, 5).reduce((a, r) => a + r.salary, 0)
  const top5SharePct = currentPayrollUsd > 0 ? (top5Usd / currentPayrollUsd) * 100 : null

  const aging31Usd = currentRows.reduce((a, r) => {
    const info = playerMap.get(r.playerId)
    return info?.age != null && info.age >= 31 ? a + r.salary : a
  }, 0)
  const aging31PayrollPct = currentPayrollUsd > 0 ? (aging31Usd / currentPayrollUsd) * 100 : null

  const topContracts: ContractLeaderRow[] = sortedCurrent.slice(0, 6).map(r => {
    const info = playerMap.get(r.playerId)
    return {
      playerId: r.playerId,
      name: info?.name ?? `Player #${r.playerId}`,
      pos: info?.pos ?? '',
      age: info?.age ?? null,
      salaryUsd: r.salary,
      deferredUsd: r.deferred,
      yearsLeft: yearsByPlayer.get(r.playerId) ?? 1,
      option: r.option,
    }
  })

  const yearBuckets = [season, season + 1, season + 2, season + 3]
  const byYear: YearlyPayrollRow[] = yearBuckets.map(yr => {
    const rows = contracts.filter(c => c.season === yr && c.salary > 0)
    const guaranteedUsd = rows.filter(r => r.guaranteed).reduce((a, r) => a + r.salary, 0)
    const optionUsd = rows.filter(r => !r.guaranteed).reduce((a, r) => a + r.salary, 0)
    const deferredUsd = rows.reduce((a, r) => a + r.deferred, 0)
    return {
      season: yr,
      guaranteedUsd,
      optionUsd,
      deferredUsd,
      totalUsd: guaranteedUsd + optionUsd,
    }
  })

  const spendLabel: ClubPayrollSummary['spendLabel'] =
    currentPayrollUsd >= 200_000_000
      ? 'High payroll'
      : currentPayrollUsd >= 125_000_000
        ? 'Mid-tier payroll'
        : 'Low payroll'

  return {
    season,
    hasData: true,
    playersWithContracts: currentRows.length,
    currentPayrollUsd,
    currentDeferredUsd,
    cbtDeltaUsd: currentPayrollUsd - MLB_CBT_2026_USD,
    top5SharePct,
    aging31PayrollPct,
    topContracts,
    byYear,
    spendLabel,
  }
}

export function fmtUsdM(usd: number): string {
  const m = usd / 1_000_000
  return m >= 100 ? `$${m.toFixed(0)}M` : `$${m.toFixed(1)}M`
}
