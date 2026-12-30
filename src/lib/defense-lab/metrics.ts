// src/lib/defense-lab/metrics.ts
//
// Pure analytical types, CSV parser, MLB percentile rankers (0-99),
// sample-size guardrails, and 30-team defensive run-prevention aggregators.
// Safe to import in both server modules, client components, and Vitest.

import { MLB_TEAMS } from '@/lib/teams'

export type FielderPosition = 'C' | '1B' | '2B' | '3B' | 'SS' | 'LF' | 'CF' | 'RF'

export type DefenseFielder = {
  playerId: number
  name: string
  teamAbbrev: string
  teamName: string
  position: FielderPosition
  oaa: number | null
  frp: number | null // Fielding Runs Prevented (Statcast)
  oaaInFront: number | null
  oaaBehind: number | null
  oaaToward3B: number | null
  oaaToward1B: number | null
  oaaVsRHH: number | null
  oaaVsLHH: number | null
  actualSuccessPct: number | null
  estSuccessPct: number | null
  diffSuccessPct: number | null
  drs: number | null
  innings: number | null
  ofArmRuns: number | null
  gfp: number | null // Good Fielding Plays
  gdp: number | null
  armMph: number | null
  maxArmMph: number | null
  totalThrows: number | null
  sprintFps: number | null
  // Anchored MLB percentiles (0-99)
  oaaPct: number | null
  drsPct: number | null
  armPct: number | null
  sprintPct: number | null
  sampleNote: string | null
}

export type ShadowZoneCell = {
  zone: 11 | 12 | 13 | 14 | 16 | 17 | 18 | 19
  label: string
  rv: number
  pct: number // 0..100 called strike rate in shadow border cell
}

export type DefenseCatcher = {
  playerId: number
  name: string
  teamAbbrev: string
  teamName: string
  // Framing (Savant Catcher Framing)
  framingPitches: number | null
  framingRuns: number | null
  shadowStrikePct: number | null
  shadowCells: ShadowZoneCell[]
  // Pop time & throwing (Savant Pop Time)
  pop2bSec: number | null
  pop2bCsSec: number | null
  pop2bSbSec: number | null
  pop2bCount: number | null
  pop3bSec: number | null
  pop3bCount?: number | null
  pop3bCsSec?: number | null
  pop3bSbSec?: number | null
  exchangeSec: number | null
  armMph: number | null
  // Fielding Bible context
  drs: number | null
  innings: number | null
  sbRuns: number | null
  strikeZoneRuns: number | null
  // Anchored MLB percentiles (0-99, inverted for Pop Time & Exchange so lower = higher pct)
  framingPct: number | null
  popPct: number | null
  exchangePct: number | null
  armPct: number | null
  sampleNote: string | null
}

export type PitcherHoldProfile = {
  pitcherId: number
  name: string
  teamAbbrev: string
  chances: number
  sbAllowed: number
  cs: number
  pickoffs: number
  balks: number
  runsPrevented: number
  primaryLeadFt: number
  secondaryLeadFt: number
  holdPct: number | null
}

export type TeamDefenseSummary = {
  teamId: number
  teamAbbrev: string
  teamName: string
  totalOaa: number
  totalFrp: number
  totalDrs: number
  ofArmRuns: number
  catcherFramingRuns: number
  avgPop2bSec: number | null
  avgOfArmMph: number | null
  avgOfSprintFps: number | null
  fielderCount: number
  starters: Partial<Record<FielderPosition, DefenseFielder>>
  topCatcher: DefenseCatcher | null
}

export type DefenseLabPayload = {
  season: number
  fielders: DefenseFielder[]
  catchers: DefenseCatcher[]
  pitcherHolds: PitcherHoldProfile[]
  teams: TeamDefenseSummary[]
  leagueBaselines: {
    avgOfArmMph: number
    avgInfArmMph: number
    avgPop2bSec: number
    avgExchangeSec: number
    avgShadowStrikePct: number
    avgPrimaryLeadFt: number
    avgSecondaryLeadFt: number
    avgSprintFps: number
  }
  dataFreshness: string
}

/** Parse RFC-4180 CSV text in a single pass (handles quoted fields containing commas like "Realmuto, J.T."). */
export function parseCsvRows(csvText: string): Record<string, string>[] {
  const clean = csvText.replace(/^\uFEFF/, '').trim()
  if (!clean) return []

  const grid: string[][] = []
  let row: string[] = []
  let cell = ''
  let inQuotes = false

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i]
    if (ch === '"') {
      if (inQuotes && clean[i + 1] === '"') {
        cell += '"'
        i++
      } else {
        inQuotes = !inQuotes
      }
    } else if (ch === ',' && !inQuotes) {
      row.push(cell.trim())
      cell = ''
    } else if ((ch === '\n' || ch === '\r') && !inQuotes) {
      if (ch === '\r' && clean[i + 1] === '\n') i++
      row.push(cell.trim())
      if (row.some(v => v.length > 0)) grid.push(row)
      row = []
      cell = ''
    } else {
      cell += ch
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell.trim())
    if (row.some(v => v.length > 0)) grid.push(row)
  }
  if (grid.length < 2) return []

  const headers = grid[0].map(h => h.trim())
  const rows: Record<string, string>[] = []
  for (let i = 1; i < grid.length; i++) {
    const vals = grid[i]
    if (vals.length < 2) continue
    const obj: Record<string, string> = {}
    for (let j = 0; j < headers.length; j++) {
      obj[headers[j]] = (vals[j] ?? '').trim()
    }
    rows.push(obj)
  }
  return rows
}

/** Normalize Savant "Last, First" into "First Last". */
export function normalizePlayerName(raw: string): string {
  const t = raw.trim()
  if (!t) return ''
  if (t.includes(',')) {
    const parts = t.split(',').map(p => p.trim()).filter(Boolean)
    if (parts.length >= 2) return `${parts[1]} ${parts[0]}`
  }
  return t
}

/** Accent-stripped lowercase key for joining Savant & Fielding Bible records by name. */
export function nameMatchKey(raw: string): string {
  return normalizePlayerName(raw)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\b(jr|sr|ii|iii|iv)\b\.?/gi, '')
    .replace(/[^a-z0-9]/gi, '')
    .toLowerCase()
}

/** Resolve any team identifier (teamId, abbreviation, nickname like "Phillies", or full name) to MLB_TEAMS entry. */
export function resolveTeam(input: string | number | null | undefined): { id: number; abbrev: string; name: string } | null {
  if (input == null || input === '' || input === 'NA') return null
  if (typeof input === 'number' || /^\d+$/.test(String(input).trim())) {
    const id = Number(input)
    const hit = MLB_TEAMS.find(t => t.id === id)
    return hit ? { id: hit.id, abbrev: hit.abbrev, name: hit.name } : null
  }
  const s = String(input).trim().toLowerCase()
  const hit = MLB_TEAMS.find(
    t =>
      t.abbrev.toLowerCase() === s ||
      t.name.toLowerCase() === s ||
      t.slug.toLowerCase() === s ||
      t.name.toLowerCase().endsWith(` ${s}`),
  )
  if (hit) return { id: hit.id, abbrev: hit.abbrev, name: hit.name }
  if (s === 'athletics' || s === 'ath' || s === 'oak') {
    const a = MLB_TEAMS.find(t => t.id === 133)
    return a ? { id: a.id, abbrev: a.abbrev, name: a.name } : null
  }
  if (s === 'd-backs' || s === 'diamondbacks' || s === 'ari' || s === 'az') {
    const az = MLB_TEAMS.find(t => t.id === 109)
    return az ? { id: az.id, abbrev: az.abbrev, name: az.name } : null
  }
  return null
}

/** Map raw position string or MLB numeric code ("6", "SS", "Shortstop") to canonical FielderPosition. */
export function normalizePosition(raw: string | null | undefined): FielderPosition | null {
  if (!raw) return null
  const s = raw.trim().toUpperCase()
  if (s === '2' || s === 'C' || s === 'CATCHER') return 'C'
  if (s === '3' || s === '1B' || s === 'FIRST BASEMAN') return '1B'
  if (s === '4' || s === '2B' || s === 'SECOND BASEMAN') return '2B'
  if (s === '5' || s === '3B' || s === 'THIRD BASEMAN') return '3B'
  if (s === '6' || s === 'SS' || s === 'SHORTSTOP') return 'SS'
  if (s === '7' || s === 'LF' || s === 'LEFT FIELDER') return 'LF'
  if (s === '8' || s === 'CF' || s === 'CENTER FIELDER') return 'CF'
  if (s === '9' || s === 'RF' || s === 'RIGHT FIELDER') return 'RF'
  return null
}

/** Compute 0-99 MLB percentile rank for a value within a numeric population.
 *  When lowerIsBetter = true (e.g., Catcher Pop Time or Exchange), lower numbers rank toward 99. */
export function percentileRank(value: number | null, population: number[], lowerIsBetter = false): number | null {
  if (value == null || !Number.isFinite(value) || population.length < 3) return null
  let betterOrEqual = 0
  for (const v of population) {
    if (lowerIsBetter ? v >= value : v <= value) betterOrEqual++
  }
  const pct = Math.round(((betterOrEqual - 1) / Math.max(1, population.length - 1)) * 99)
  return Math.max(0, Math.min(99, pct))
}

/** Build 30-team defensive run-prevention summary cards & position starters. */
export function aggregateTeamDefense(fielders: DefenseFielder[], catchers: DefenseCatcher[]): TeamDefenseSummary[] {
  const positions: FielderPosition[] = ['1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF']

  return MLB_TEAMS.map(t => {
    const teamFielders = fielders.filter(f => f.teamAbbrev === t.abbrev)
    const teamCatchers = catchers.filter(c => c.teamAbbrev === t.abbrev)

    const totalOaa = Math.round(teamFielders.reduce((s, f) => s + (f.oaa ?? 0), 0))
    const totalFrp = Math.round(teamFielders.reduce((s, f) => s + (f.frp ?? 0), 0))
    const totalDrs = Math.round(
      teamFielders.reduce((s, f) => s + (f.drs ?? 0), 0) +
        teamCatchers.reduce((s, c) => s + (c.drs ?? 0), 0),
    )
    const ofArmRuns = Math.round(teamFielders.reduce((s, f) => s + (f.ofArmRuns ?? 0), 0))
    const catcherFramingRuns = Math.round(teamCatchers.reduce((s, c) => s + (c.framingRuns ?? 0), 0) * 10) / 10

    const starters: Partial<Record<FielderPosition, DefenseFielder>> = {}
    for (const pos of positions) {
      const cands = teamFielders
        .filter(f => f.position === pos)
        .sort((a, b) => (b.innings ?? 0) - (a.innings ?? 0) || (b.totalThrows ?? 0) - (a.totalThrows ?? 0) || Math.abs(b.oaa ?? 0) - Math.abs(a.oaa ?? 0))
      if (cands[0]) starters[pos] = cands[0]
    }

    const topCatcher =
      [...teamCatchers].sort(
        (a, b) => (b.framingPitches ?? 0) - (a.framingPitches ?? 0) || (b.pop2bCount ?? 0) - (a.pop2bCount ?? 0),
      )[0] ?? null

    const ofStarters = (['LF', 'CF', 'RF'] as const).map(p => starters[p]).filter((x): x is DefenseFielder => x != null)
    const ofArms = ofStarters.map(f => f.armMph).filter((x): x is number => x != null)
    const ofSpeeds = ofStarters.map(f => f.sprintFps).filter((x): x is number => x != null)
    const pops = teamCatchers.filter(c => c.pop2bSec != null && (c.pop2bCount ?? 0) >= 3).map(c => c.pop2bSec!)

    return {
      teamId: t.id,
      teamAbbrev: t.abbrev,
      teamName: t.name,
      totalOaa,
      totalFrp,
      totalDrs,
      ofArmRuns,
      catcherFramingRuns,
      avgPop2bSec: pops.length > 0 ? Math.round((pops.reduce((a, b) => a + b, 0) / pops.length) * 100) / 100 : topCatcher?.pop2bSec ?? null,
      avgOfArmMph: ofArms.length > 0 ? Math.round((ofArms.reduce((a, b) => a + b, 0) / ofArms.length) * 10) / 10 : null,
      avgOfSprintFps: ofSpeeds.length > 0 ? Math.round((ofSpeeds.reduce((a, b) => a + b, 0) / ofSpeeds.length) * 10) / 10 : null,
      fielderCount: teamFielders.length,
      starters,
      topCatcher,
    }
  }).sort((a, b) => b.totalFrp + b.catcherFramingRuns - (a.totalFrp + a.catcherFramingRuns))
}
