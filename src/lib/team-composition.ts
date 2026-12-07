// src/lib/team-composition.ts
//
// Real 40-man roster composition data — age distribution, birth country mix,
// L/R/S handedness splits (hitters vs pitchers), and per-player 40-man details
// (bats, throws, age, birth country, debut year, status).
//
// Excludes 60-day IL (D60 / DL60) since those players do not occupy a 40-man spot.

import { log } from '@/lib/log'
import { mlb } from '@/lib/mlb-cockpit.server-fetch-allowed'

export type CompositionSlice = { label: string; count: number; color: string }

export type RosterMember40 = {
  id: number
  name: string
  pos: string
  isPitcher: boolean
  statusCode: string
  statusDesc: string
  bats: 'L' | 'R' | 'S' | null
  throws: 'L' | 'R' | null
  age: number | null
  birthCountry: string
  debutYear: number | null
}

export type TeamComposition = {
  ageGroups: CompositionSlice[]
  nationality: CompositionSlice[]
  rosterSize: number
  players: RosterMember40[]
  handedness: {
    hitters: { L: number; R: number; S: number; total: number }
    pitchers: { L: number; R: number; total: number }
  }
  avgAge: number | null
  avgHitterAge: number | null
  avgPitcherAge: number | null
  intlPct: number | null
}

const AGE_COLORS = ['#3F7CC4', '#0D3B66', '#FF5722', '#B5AC9D']
const NATION_COLORS = ['#0D3B66', '#FF5722', '#3F7CC4', '#2E7D5B', '#B5AC9D', '#C83B0E']

const SIXTY_DAY_IL_CODES = new Set(['D60', 'DL60'])

export function ageFromBirthDate(birthDate: string): number {
  const birth = new Date(birthDate)
  const now = new Date()
  let age = now.getFullYear() - birth.getFullYear()
  const m = now.getMonth() - birth.getMonth()
  if (m < 0 || (m === 0 && now.getDate() < birth.getDate())) age--
  return age
}

function bucketAge(age: number): string {
  if (age < 25) return 'Under 25'
  if (age < 29) return '25–28'
  if (age < 33) return '29–32'
  return '33+'
}

function mean1(xs: number[]): number | null {
  if (xs.length === 0) return null
  return Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10
}

export async function getTeamComposition(mlbTeamId: number): Promise<TeamComposition | null> {
  try {
    const rosterJson = await mlb<{
      roster?: {
        person?: { id?: number; fullName?: string }
        position?: { abbreviation?: string; type?: string }
        status?: { code?: string; description?: string }
      }[]
    }>(`/teams/${mlbTeamId}/roster?rosterType=40Man`, 3600)
    if (!rosterJson) return null

    const rosterEntries = rosterJson.roster ?? []

    const eligible = rosterEntries.filter(r => !SIXTY_DAY_IL_CODES.has(r.status?.code ?? ''))
    const entryById = new Map<number, (typeof eligible)[number]>()
    for (const r of eligible) {
      if (r.person?.id) entryById.set(r.person.id, r)
    }

    const personIds = [...entryById.keys()]
    if (personIds.length === 0) return null

    const peopleJson = await mlb<{
      people?: {
        id?: number
        fullName?: string
        birthDate?: string
        birthCountry?: string
        mlbDebutDate?: string
        batSide?: { code?: string }
        pitchHand?: { code?: string }
        primaryPosition?: { abbreviation?: string; type?: string }
      }[]
    }>(`/people?personIds=${personIds.join(',')}`, 3600)
    if (!peopleJson) return null

    const seen = new Set<number>()
    const people = (peopleJson.people ?? []).filter((p: { id?: number }) => {
      if (!p.id || seen.has(p.id)) return false
      seen.add(p.id)
      return true
    })

    const ageCounts: Record<string, number> = { 'Under 25': 0, '25–28': 0, '29–32': 0, '33+': 0 }
    const nationCounts: Record<string, number> = {}
    const players: RosterMember40[] = []

    const hHand = { L: 0, R: 0, S: 0, total: 0 }
    const pHand = { L: 0, R: 0, total: 0 }
    const allAges: number[] = []
    const hAges: number[] = []
    const pAges: number[] = []
    let intlCount = 0

    for (const p of people) {
      if (!p.id) continue
      const entry = entryById.get(p.id)
      const pos = entry?.position?.abbreviation ?? p.primaryPosition?.abbreviation ?? '—'
      const posType = entry?.position?.type ?? p.primaryPosition?.type ?? ''
      const isPitcher = pos === 'P' || pos === 'TWP' || posType === 'Pitcher'
      const age = p.birthDate ? ageFromBirthDate(p.birthDate) : null
      const country = p.birthCountry ?? 'Unknown'
      const batCode = p.batSide?.code === 'L' || p.batSide?.code === 'R' || p.batSide?.code === 'S' ? p.batSide.code : null
      const throwCode = p.pitchHand?.code === 'L' || p.pitchHand?.code === 'R' ? p.pitchHand.code : null
      const debutYear = p.mlbDebutDate ? Number(p.mlbDebutDate.slice(0, 4)) || null : null

      if (age != null) {
        const bucket = bucketAge(age)
        ageCounts[bucket] = (ageCounts[bucket] ?? 0) + 1
        allAges.push(age)
        if (isPitcher) pAges.push(age)
        else hAges.push(age)
      }

      nationCounts[country] = (nationCounts[country] ?? 0) + 1
      if (country !== 'USA' && country !== 'Unknown') intlCount += 1

      if (isPitcher) {
        pHand.total += 1
        if (throwCode === 'L') pHand.L += 1
        else if (throwCode === 'R') pHand.R += 1
      } else {
        hHand.total += 1
        if (batCode === 'L') hHand.L += 1
        else if (batCode === 'R') hHand.R += 1
        else if (batCode === 'S') hHand.S += 1
      }

      players.push({
        id: p.id,
        name: p.fullName ?? entry?.person?.fullName ?? 'Unknown',
        pos,
        isPitcher,
        statusCode: entry?.status?.code ?? 'A',
        statusDesc: entry?.status?.description ?? 'Active',
        bats: batCode,
        throws: throwCode,
        age,
        birthCountry: country,
        debutYear,
      })
    }

    players.sort((a, b) => Number(a.isPitcher) - Number(b.isPitcher) || (b.age ?? 0) - (a.age ?? 0))

    const ageGroups: CompositionSlice[] = Object.entries(ageCounts)
      .filter(([, count]) => count > 0)
      .map(([label, count], i) => ({ label, count, color: AGE_COLORS[i % AGE_COLORS.length] }))

    const sortedNations = Object.entries(nationCounts).sort((a, b) => b[1] - a[1])
    const top = sortedNations.slice(0, 5)
    const otherCount = sortedNations.slice(5).reduce((sum, [, c]) => sum + c, 0)
    const nationality: CompositionSlice[] = top.map(([label, count], i) => ({
      label,
      count,
      color: NATION_COLORS[i % NATION_COLORS.length],
    }))
    if (otherCount > 0) nationality.push({ label: 'Other', count: otherCount, color: NATION_COLORS[5] })

    return {
      ageGroups,
      nationality,
      rosterSize: players.length,
      players,
      handedness: { hitters: hHand, pitchers: pHand },
      avgAge: mean1(allAges),
      avgHitterAge: mean1(hAges),
      avgPitcherAge: mean1(pAges),
      intlPct: players.length > 0 ? Math.round((intlCount / players.length) * 100) : null,
    }
  } catch (e) {
    log.error('team-composition', 'getTeamComposition error', e)
    return null
  }
}
