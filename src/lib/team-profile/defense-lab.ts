// src/lib/team-profile/defense-lab.ts
//
// Server data loader for the compact 4-tab RunningVisualLab on the Team
// Defense & Running tab. Reuses existing cached/precomputed pipelines:
//   1. getRunBoards(season)   — Statcast basestealing-run-value (primary/secondary
//                               lead at 1B, SB/CS/PK, runs), pitcher-running-game
//                               (lead allowed), baserunning-run-value (XB runs),
//                               and 90ft home-to-1st splits (12h savant cache)
//   2. getSprintMap(season)   — Statcast sprint speed (ft/s) per player
//   3. getSbSituations(id)    — Precomputed Supabase sb_attempt_log &
//                               sb_opportunity_log (exact 12-count matrix 0-0..3-2,
//                               outs, inning, score margin, base stolen, for & against)

import { getRunBoards } from '@/lib/scout/run-lab'
import { getSprintMap } from '@/lib/scout/run-game'
import { getSbSituations, type MarginKey, type Tally } from '@/lib/scout/situations'
import type { HitterLine, PitcherLine } from './roster'

export type RunnerLeadRow = {
  id: number
  name: string
  pos: string
  chances: number
  sb: number
  cs: number
  sbPct: number | null
  attPer100: number | null
  primaryLead: number | null
  secondaryLead: number | null
  sprintSpeed: number | null
  split90: number | null
  xbRuns: number | null
  xbTaken: number
  sbRuns: number | null
}

export type CountStealCell = {
  count: string
  balls: number
  strikes: number
  attempts: number
  successes: number
  caught: number
  rate: number | null
  sharePct: number
  mlbSharePct: number
  diffSharePct: number
}

export type StealContextSide = {
  totalAttempts: number
  totalSuccesses: number
  totalCaught: number
  successRate: number | null
  mlbSuccessRate: number | null
  byCount: CountStealCell[]
  byOuts: { label: string; n: number; ok: number; rate: number | null; sharePct: number; mlbSharePct: number }[]
  byMargin: { key: MarginKey; label: string; n: number; ok: number; rate: number | null; sharePct: number }[]
  byBase: { base: string; n: number; ok: number; rate: number | null; mlbRate: number | null }[]
}

export type TeamDefenseLabData = {
  coveredThrough: string | null
  teamAvgPrimaryLead: number | null
  teamAvgSecondaryLead: number | null
  mlbAvgPrimaryLead: number | null
  mlbAvgSecondaryLead: number | null
  staffAvgPrimaryAllowed: number | null
  staffAvgSecondaryAllowed: number | null
  mlbStaffPrimaryAllowed: number | null
  mlbStaffSecondaryAllowed: number | null
  mlbSplit90: number | null
  clubOppRate2b: number | null
  clubOpps: number
  runners: RunnerLeadRow[]
  running: StealContextSide | null
  against: StealContextSide | null
}

const MARGIN_META: { key: MarginKey; label: string }[] = [
  { key: 'trail3', label: 'Down 3+' },
  { key: 'trail12', label: 'Down 1–2' },
  { key: 'tied', label: 'Tied' },
  { key: 'lead12', label: 'Up 1–2' },
  { key: 'lead3', label: 'Up 3+' },
]

function buildSide(
  side: {
    total: Tally
    withSituation: number
    byCount: Record<string, Tally>
    byOuts: Tally[]
    byMargin: Record<MarginKey, Tally>
    byKind: Record<string, Tally>
  },
  league: {
    total: Tally
    withSituation: number
    byCount: Record<string, Tally>
    byOuts: Tally[]
    byKind: Record<string, Tally>
  },
): StealContextSide {
  const denom = Math.max(1, side.withSituation)
  const mlbDenom = Math.max(1, league.withSituation)

  const byCount: CountStealCell[] = []
  for (let b = 0; b <= 3; b++) {
    for (let s = 0; s <= 2; s++) {
      const key = `${b}-${s}`
      const cell = side.byCount[key] ?? { n: 0, ok: 0 }
      const mlbCell = league.byCount[key] ?? { n: 0, ok: 0 }
      const sharePct = (cell.n / denom) * 100
      const mlbSharePct = (mlbCell.n / mlbDenom) * 100
      byCount.push({
        count: key,
        balls: b,
        strikes: s,
        attempts: cell.n,
        successes: cell.ok,
        caught: cell.n - cell.ok,
        rate: cell.n > 0 ? (cell.ok / cell.n) * 100 : null,
        sharePct: Math.round(sharePct * 10) / 10,
        mlbSharePct: Math.round(mlbSharePct * 10) / 10,
        diffSharePct: Math.round((sharePct - mlbSharePct) * 10) / 10,
      })
    }
  }

  const byOuts = [0, 1, 2].map(o => {
    const t = side.byOuts[o] ?? { n: 0, ok: 0 }
    const mt = league.byOuts[o] ?? { n: 0, ok: 0 }
    return {
      label: o === 1 ? '1 out' : `${o} outs`,
      n: t.n,
      ok: t.ok,
      rate: t.n > 0 ? (t.ok / t.n) * 100 : null,
      sharePct: Math.round((t.n / denom) * 1000) / 10,
      mlbSharePct: Math.round((mt.n / mlbDenom) * 1000) / 10,
    }
  })

  const byMargin = MARGIN_META.map(({ key, label }) => {
    const t = side.byMargin[key] ?? { n: 0, ok: 0 }
    return {
      key,
      label,
      n: t.n,
      ok: t.ok,
      rate: t.n > 0 ? (t.ok / t.n) * 100 : null,
      sharePct: Math.round((t.n / denom) * 1000) / 10,
    }
  })

  const byBase = ['2B', '3B', 'HOME'].map(base => {
    const t = side.byKind[base] ?? { n: 0, ok: 0 }
    const mt = league.byKind[base] ?? { n: 0, ok: 0 }
    return {
      base,
      n: t.n,
      ok: t.ok,
      rate: t.n > 0 ? (t.ok / t.n) * 100 : null,
      mlbRate: mt.n > 0 ? (mt.ok / mt.n) * 100 : null,
    }
  })

  return {
    totalAttempts: side.total.n,
    totalSuccesses: side.total.ok,
    totalCaught: side.total.n - side.total.ok,
    successRate: side.total.n > 0 ? (side.total.ok / side.total.n) * 100 : null,
    mlbSuccessRate: league.total.n > 0 ? (league.total.ok / league.total.n) * 100 : null,
    byCount,
    byOuts,
    byMargin,
    byBase,
  }
}

function weightedAvg(rows: { val: number | null; w: number }[]): number | null {
  let sum = 0
  let wSum = 0
  for (const r of rows) {
    if (r.val == null || r.w <= 0) continue
    sum += r.val * r.w
    wSum += r.w
  }
  return wSum > 0 ? Math.round((sum / wSum) * 10) / 10 : null
}

export async function getTeamDefenseLab(
  teamId: number,
  season: number,
  rosterHitters: HitterLine[],
  rosterPitchers: PitcherLine[],
): Promise<TeamDefenseLabData> {
  const seasonStr = String(season)
  const [boards, sprintMap, sbData] = await Promise.all([
    getRunBoards(seasonStr).catch(() => null),
    getSprintMap(seasonStr).catch(() => ({} as Record<string, number>)),
    getSbSituations(teamId).catch(() => null),
  ])

  const runners: RunnerLeadRow[] = []
  for (const h of rosterHitters) {
    const key = String(h.id)
    const rb = boards?.runner[key]
    const xb = boards?.xb[key]
    const sprint = sprintMap[key] ?? null
    const split90 = boards?.split90[key] ?? null
    const sb = rb ? rb.sb : h.sb
    const cs = rb ? rb.cs : 0
    const att = sb + cs
    const chances = rb?.chances ?? 0

    // Include hitters with meaningful baserunning sample (lead data, steals, or 80+ PA)
    if (chances < 15 && att === 0 && h.pa < 80) continue

    runners.push({
      id: h.id,
      name: h.name,
      pos: h.pos,
      chances,
      sb,
      cs,
      sbPct: att > 0 ? Math.round((sb / att) * 1000) / 10 : null,
      attPer100: chances >= 25 ? Math.round((att / chances) * 1000) / 10 : null,
      primaryLead: rb?.primary ?? null,
      secondaryLead: rb?.secondary ?? null,
      sprintSpeed: sprint != null ? Math.round(sprint * 10) / 10 : null,
      split90: split90 != null ? Math.round(split90 * 100) / 100 : null,
      xbRuns: xb?.runs != null ? Math.round(xb.runs * 10) / 10 : null,
      xbTaken: xb?.taken ?? 0,
      sbRuns: rb?.runs != null ? Math.round(rb.runs * 10) / 10 : null,
    })
  }

  runners.sort((a, b) => (b.sb + b.cs) - (a.sb + a.cs) || b.chances - a.chances)

  const teamAvgPrimaryLead = weightedAvg(runners.map(r => ({ val: r.primaryLead, w: r.chances })))
  const teamAvgSecondaryLead = weightedAvg(runners.map(r => ({ val: r.secondaryLead, w: r.chances })))

  const staffRows = rosterPitchers.map(p => boards?.pitcher[String(p.id)]).filter((x): x is NonNullable<typeof x> => x != null)
  const staffAvgPrimaryAllowed = weightedAvg(staffRows.map(p => ({ val: p.primary, w: p.chances })))
  const staffAvgSecondaryAllowed = weightedAvg(staffRows.map(p => ({ val: p.secondary, w: p.chances })))

  return {
    coveredThrough: sbData?.coveredThrough || null,
    teamAvgPrimaryLead,
    teamAvgSecondaryLead,
    mlbAvgPrimaryLead: boards?.league.primary ?? null,
    mlbAvgSecondaryLead: boards?.league.secondary ?? null,
    staffAvgPrimaryAllowed,
    staffAvgSecondaryAllowed,
    mlbStaffPrimaryAllowed: boards?.league.pPrimary ?? null,
    mlbStaffSecondaryAllowed: boards?.league.pSecondary ?? null,
    mlbSplit90: boards?.league.split90 ?? null,
    clubOppRate2b: sbData?.atBat?.clubRate2b != null ? Math.round(sbData.atBat.clubRate2b * 10) / 10 : null,
    clubOpps: sbData?.atBat?.clubOpps ?? 0,
    runners,
    running: sbData ? buildSide(sbData.running, sbData.league) : null,
    against: sbData ? buildSide(sbData.against, sbData.league) : null,
  }
}
