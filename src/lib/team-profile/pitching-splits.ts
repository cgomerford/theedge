// src/lib/team-profile/pitching-splits.ts
//
// Single cached MLB Stats API call for team pitching leverage, platoon, and
// inning-by-inning OPS allowed splits (curl-verified: sitCodes vl,vr,r0,risp,
// lc,i01..i09), plus real opponent RA/G aggregation from SeasonStory.calendar.

import type { CalendarGame } from './season'
import { log } from '@/lib/log'

const MLB = 'https://statsapi.mlb.com/api/v1'

export type PitchSplitRow = {
  code: string
  label: string
  bf: number
  ops: number | null
  avg: number | null
}

export type TeamPitchingSplits = {
  leverage: PitchSplitRow[]   // Bases Empty, RISP, Late & Close
  platoon: PitchSplitRow[]    // vs LHB, vs RHB
  innings: PitchSplitRow[]    // 1st through 9th
}

export type OpponentPitchRow = {
  oppId: number
  oppAbbr: string
  oppName: string
  games: number
  w: number
  l: number
  ra: number
  raPerG: number
}

const num = (v: unknown): number | null => {
  if (v == null || v === '') return null
  const x = Number(v)
  return Number.isFinite(x) ? x : null
}

const INNING_CODES = ['i01', 'i02', 'i03', 'i04', 'i05', 'i06', 'i07', 'i08', 'i09'] as const
const INNING_LABELS: Record<string, string> = {
  i01: '1st',
  i02: '2nd',
  i03: '3rd',
  i04: '4th',
  i05: '5th',
  i06: '6th',
  i07: '7th',
  i08: '8th',
  i09: '9th',
}

export async function getTeamPitchingSplits(teamId: number, season: number): Promise<TeamPitchingSplits | null> {
  try {
    const codes = ['vl', 'vr', 'r0', 'risp', 'lc', ...INNING_CODES].join(',')
    const res = await fetch(
      `${MLB}/teams/${teamId}/stats?stats=statSplits&group=pitching&season=${season}&sitCodes=${codes}`,
      { next: { revalidate: 3600 }, signal: AbortSignal.timeout(10000) },
    )
    if (!res.ok) {
      log.error('getTeamPitchingSplits', 'MLB API error', res.status)
      return null
    }
    const json = await res.json()
    const rawSplits: { split?: { code?: string }; stat?: Record<string, unknown> }[] =
      json.stats?.[0]?.splits ?? []

    const byCode = new Map<string, { bf: number; ops: number | null; avg: number | null }>()
    for (const s of rawSplits) {
      const code = s.split?.code
      if (!code || !s.stat) continue
      byCode.set(code, {
        bf: Number(s.stat.battersFaced ?? 0),
        ops: num(s.stat.ops),
        avg: num(s.stat.avg),
      })
    }

    const pick = (code: string, label: string): PitchSplitRow | null => {
      const row = byCode.get(code)
      if (!row || row.bf === 0) return null
      return { code, label, bf: row.bf, ops: row.ops, avg: row.avg }
    }

    const leverage = [
      pick('r0', 'Bases empty'),
      pick('risp', 'With RISP'),
      pick('lc', 'Late & close'),
    ].filter((x): x is PitchSplitRow => x != null)

    const platoon = [
      pick('vl', 'vs LHB'),
      pick('vr', 'vs RHB'),
    ].filter((x): x is PitchSplitRow => x != null)

    const innings = INNING_CODES.map(code => pick(code, INNING_LABELS[code])).filter(
      (x): x is PitchSplitRow => x != null,
    )

    if (leverage.length === 0 && platoon.length === 0 && innings.length === 0) return null
    return { leverage, platoon, innings }
  } catch (err) {
    log.error('getTeamPitchingSplits', 'failed', err instanceof Error ? err.message : err)
    return null
  }
}

export function summarizePitchingOpponents(calendar: CalendarGame[]): {
  mostFaced: OpponentPitchRow[]
  toughest: OpponentPitchRow[]
} {
  const map = new Map<number, { oppId: number; oppAbbr: string; oppName: string; games: number; w: number; l: number; ra: number }>()
  for (const g of calendar) {
    if (g.status !== 'final' || g.ra == null) continue
    const cur = map.get(g.oppId) ?? {
      oppId: g.oppId,
      oppAbbr: g.oppAbbr,
      oppName: g.oppName,
      games: 0,
      w: 0,
      l: 0,
      ra: 0,
    }
    cur.games++
    cur.ra += g.ra
    if (g.win) cur.w++
    else cur.l++
    map.set(g.oppId, cur)
  }

  const rows: OpponentPitchRow[] = [...map.values()].map(r => ({
    ...r,
    raPerG: r.games > 0 ? r.ra / r.games : 0,
  }))

  const mostFaced = [...rows]
    .sort((a, b) => b.games - a.games || b.raPerG - a.raPerG)
    .slice(0, 5)

  const minSample = rows.some(r => r.games >= 3) ? 3 : 1
  const toughest = [...rows]
    .filter(r => r.games >= minSample)
    .sort((a, b) => b.raPerG - a.raPerG || b.games - a.games)
    .slice(0, 5)

  return { mostFaced, toughest }
}
