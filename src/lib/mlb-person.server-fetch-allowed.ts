import { log } from '@/lib/log'
// Allowed render-path fetch (see scripts/checks/guard.sh check 5): one small cached lookup per player id,
// used to title lab pages, 404 unknown ids, and populate the SSR command header (team backdrop + season KPIs).

export type MlbPersonPitching = {
  era: string | null
  whip: string | null
  inningsPitched: string | null
  strikeOuts: number | null
  kPer9: string | null
  bbPer9: string | null
}

export type MlbPersonHitting = {
  ops: string | null
  avg: string | null
  obp: string | null
  slg: string | null
  homeRuns: number | null
  rbi: number | null
  plateAppearances: number | null
}

export type MlbPerson = {
  id: number
  fullName: string
  isPitcher: boolean
  teamId?: number | null
  position?: string | null
  bats?: string | null
  throws?: string | null
  age?: number | null
  height?: string | null
  weight?: number | null
  number?: string | null
  draft?: { year: number; round: string; pick: number } | null
  seasonPitching?: MlbPersonPitching | null
  seasonHitting?: MlbPersonHitting | null
}

export async function getMlbPerson(id: number): Promise<MlbPerson | null> {
  if (!Number.isInteger(id) || id <= 0) return null
  try {
    const url = `https://statsapi.mlb.com/api/v1/people/${id}?hydrate=currentTeam,draft,stats(group=[hitting,pitching],type=season)`
    const res = await fetch(url, { next: { revalidate: 3600 }, signal: AbortSignal.timeout(8000) })
    if (res.status === 404) return null
    if (!res.ok) {
      log.error('getMlbPerson', 'MLB API status', [res.status, 'for', id].join(' '))
      return null
    }
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const json = (await res.json()) as { people?: any[] }
    const p = json.people?.[0]
    if (!p) return null

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const statsList: any[] = Array.isArray(p.stats) ? p.stats : []
    const pitchGroup = statsList.find(s => s?.group?.displayName === 'pitching')
    const hitGroup = statsList.find(s => s?.group?.displayName === 'hitting')
    const pStat = pitchGroup?.splits?.[pitchGroup.splits.length - 1]?.stat ?? null
    const hStat = hitGroup?.splits?.[hitGroup.splits.length - 1]?.stat ?? null

    const seasonPitching: MlbPersonPitching | null = pStat
      ? {
          era: pStat.era ?? null,
          whip: pStat.whip ?? null,
          inningsPitched: pStat.inningsPitched ?? null,
          strikeOuts: pStat.strikeOuts != null ? Number(pStat.strikeOuts) : null,
          kPer9: pStat.strikeoutsPer9Inn ?? null,
          bbPer9: pStat.walksPer9Inn ?? null,
        }
      : null

    const seasonHitting: MlbPersonHitting | null = hStat
      ? {
          ops: hStat.ops ?? null,
          avg: hStat.avg ?? null,
          obp: hStat.obp ?? null,
          slg: hStat.slg ?? null,
          homeRuns: hStat.homeRuns != null ? Number(hStat.homeRuns) : null,
          rbi: hStat.rbi != null ? Number(hStat.rbi) : null,
          plateAppearances: hStat.plateAppearances != null ? Number(hStat.plateAppearances) : null,
        }
      : null

    return {
      id: p.id,
      fullName: p.fullName,
      isPitcher: p.primaryPosition?.code === '1',
      teamId: p.currentTeam?.id != null ? Number(p.currentTeam.id) : null,
      position: p.primaryPosition?.abbreviation ?? null,
      bats: p.batSide?.code ?? null,
      throws: p.pitchHand?.code ?? null,
      age: p.currentAge != null ? Number(p.currentAge) : null,
      height: p.height ?? null,
      weight: p.weight != null ? Number(p.weight) : null,
      number: p.primaryNumber ?? null,
      draft: p.drafts?.length ? { year: Number(p.drafts[p.drafts.length - 1].year ?? p.draftYear), round: String(p.drafts[p.drafts.length - 1].pickRound), pick: Number(p.drafts[p.drafts.length - 1].pickNumber) } : null,
      seasonPitching,
      seasonHitting,
    }
  } catch (e) {
    log.error('getMlbPerson', 'fetch failed', e instanceof Error ? e.message : e)
    return null
  }
}
