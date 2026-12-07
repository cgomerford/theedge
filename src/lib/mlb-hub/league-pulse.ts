// src/lib/mlb-hub/league-pulse.ts
//
// League-wide 30-club analytical dataset for /mlb (MLB Hub).
// Combines:
//   1. getLeagueTables(season) — all 30 clubs' standings, hitting, pitching, SP/BP splits
//   2. getPrecomputed(season)  — all 30 clubs' Statcast OAA & Sprint Speed
//   3. x9lab-db Cloud SQL      — all 30 clubs' verified guaranteed payroll totals

import { MLB_TEAMS } from '@/lib/teams'
import { getLeagueTables } from '@/lib/team-profile/league'
import { getPrecomputed } from '@/lib/team-profile/precomputed'
import { getGcpSqlPool } from '@/lib/gcp-sql'
import { log } from '@/lib/log'

export const CBT_THRESHOLD_USD = 244_000_000

export type LeagueClubRow = {
  id: number
  slug: string
  abbrev: string
  name: string
  short: string
  division: string
  league: 'AL' | 'NL'
  w: number
  l: number
  pct: number
  gb: string
  games: number
  rsPerG: number | null
  raPerG: number | null
  runDiff: number
  ops: number | null
  hr: number
  sb: number
  cs: number
  sbPct: number | null
  era: number | null
  whip: number | null
  spEra: number | null
  bpEra: number | null
  fip: number | null
  k9: number | null
  oaa: number | null
  sprintSpeed: number | null
  payrollUsd: number | null
  payrollM: number | null
}

export type LeaguePulseData = {
  season: number
  avgRsPerG: number | null
  avgOps: number | null
  avgEra: number | null
  avgSpEra: number | null
  avgBpEra: number | null
  avgSb: number | null
  avgPayrollM: number | null
  cbtOverCount: number
  clubs: LeagueClubRow[]
}

function mean(xs: (number | null)[]): number | null {
  const v = xs.filter((x): x is number => x != null && Number.isFinite(x))
  return v.length > 0 ? v.reduce((a, b) => a + b, 0) / v.length : null
}

async function getLeaguePayrolls(season: number): Promise<Map<string, number>> {
  const out = new Map<string, number>()
  const pool = getGcpSqlPool()
  if (!pool) return out
  try {
    const { rows } = await pool.query(
      `SELECT substring(source_url FROM '/payroll/([^?]+)') AS fg_slug,
              SUM(salary_usd)::bigint AS payroll_usd
       FROM player_contract_seasons
       WHERE season = $1 AND guaranteed = TRUE
       GROUP BY fg_slug`,
      [season],
    )
    for (const r of rows as { fg_slug: string | null; payroll_usd: string | number | null }[]) {
      if (!r.fg_slug) continue
      const usd = Number(r.payroll_usd)
      if (Number.isFinite(usd) && usd > 0) out.set(r.fg_slug.toLowerCase(), usd)
    }
  } catch (err) {
    log.error('getLeaguePayrolls', 'Cloud SQL error', err instanceof Error ? err.message : err)
  }
  return out
}

export async function getLeaguePulse(season: number = new Date().getFullYear()): Promise<LeaguePulseData | null> {
  const [tables, pre, payrolls] = await Promise.all([
    getLeagueTables(season).catch(() => null),
    getPrecomputed(season).catch(() => ({ stats: [], defense: [], pull: [] })),
    getLeaguePayrolls(season),
  ])

  if (!tables || tables.rows.length === 0) return null

  const teamMeta = new Map(MLB_TEAMS.map(t => [t.id, t]))
  const defById = new Map(pre.defense.map(d => [d.id, d]))
  const statById = new Map(pre.stats.map(s => [s.id, s]))

  const clubs: LeagueClubRow[] = []
  for (const row of tables.rows) {
    const meta = teamMeta.get(row.id)
    if (!meta) continue
    const def = defById.get(row.id)
    const st = statById.get(row.id)
    const gp = row.st.gp
    const rsPerG = gp > 0 ? Math.round((row.st.rs / gp) * 100) / 100 : row.hit?.rPerG != null ? Math.round(row.hit.rPerG * 100) / 100 : null
    const raPerG = gp > 0 ? Math.round((row.st.ra / gp) * 100) / 100 : null
    const sb = row.hit?.sb ?? 0
    const cs = row.hit?.cs ?? 0
    const payrollUsd = payrolls.get(meta.slug) ?? null

    clubs.push({
      id: meta.id,
      slug: meta.slug,
      abbrev: meta.abbrev,
      name: meta.name,
      short: meta.short,
      division: `${meta.league} ${meta.division}`,
      league: meta.league,
      w: row.st.w,
      l: row.st.l,
      pct: row.st.pct,
      gb: row.st.gb || '—',
      games: gp,
      rsPerG,
      raPerG,
      runDiff: row.st.diff,
      ops: row.hit?.ops != null ? Math.round(row.hit.ops * 1000) / 1000 : null,
      hr: row.hit?.hr ?? 0,
      sb,
      cs,
      sbPct: sb + cs > 0 ? Math.round((sb / (sb + cs)) * 1000) / 10 : null,
      era: row.pit?.era != null ? Math.round(row.pit.era * 100) / 100 : null,
      whip: row.pit?.whip != null ? Math.round(row.pit.whip * 100) / 100 : null,
      spEra: row.sp?.era != null ? Math.round(row.sp.era * 100) / 100 : null,
      bpEra: row.rp?.era != null ? Math.round(row.rp.era * 100) / 100 : null,
      fip: row.pit?.fip != null ? Math.round(row.pit.fip * 100) / 100 : null,
      k9: row.pit?.k9 != null ? Math.round(row.pit.k9 * 10) / 10 : null,
      oaa: def?.oaa != null ? Math.round(def.oaa) : null,
      sprintSpeed: st?.sprintSpeed != null ? Math.round(st.sprintSpeed * 10) / 10 : null,
      payrollUsd,
      payrollM: payrollUsd != null ? Math.round((payrollUsd / 1_000_000) * 10) / 10 : null,
    })
  }

  clubs.sort((a, b) => b.pct - a.pct || b.runDiff - a.runDiff)

  const avgRsPerG = mean(clubs.map(c => c.rsPerG))
  const avgOps = mean(clubs.map(c => c.ops))
  const avgEra = mean(clubs.map(c => c.era))
  const avgSpEra = mean(clubs.map(c => c.spEra))
  const avgBpEra = mean(clubs.map(c => c.bpEra))
  const avgSb = mean(clubs.map(c => c.sb))
  const avgPayrollM = mean(clubs.map(c => c.payrollM))
  const cbtOverCount = clubs.filter(c => c.payrollUsd != null && c.payrollUsd > CBT_THRESHOLD_USD).length

  return {
    season,
    avgRsPerG: avgRsPerG != null ? Math.round(avgRsPerG * 100) / 100 : null,
    avgOps: avgOps != null ? Math.round(avgOps * 1000) / 1000 : null,
    avgEra: avgEra != null ? Math.round(avgEra * 100) / 100 : null,
    avgSpEra: avgSpEra != null ? Math.round(avgSpEra * 100) / 100 : null,
    avgBpEra: avgBpEra != null ? Math.round(avgBpEra * 100) / 100 : null,
    avgSb: avgSb != null ? Math.round(avgSb) : null,
    avgPayrollM: avgPayrollM != null ? Math.round(avgPayrollM * 10) / 10 : null,
    cbtOverCount,
    clubs,
  }
}
