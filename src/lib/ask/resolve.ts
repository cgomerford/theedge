// src/lib/ask/resolve.ts
//
// Turns names as typed into real things: a player (MLB people search), a team (the site's team list, plus city, nickname and ballpark spellings).
// Deterministic and read-only. A name that fits more than one thing returns all of them so the page can ask, never picks silently when it is truly ambiguous.
// Player search is the live MLB endpoint (/people/search, checked against the live response: id, fullName, primaryPosition, mlbDebutDate, active), cached through memo().

import { MLB_TEAMS, type Team } from '@/lib/teams'
import { memo } from '@/lib/stats-query'
import { throttledMlbFetch } from '@/lib/mlb-fetch-limiter'
import { log } from '@/lib/log'

const MLB = 'https://statsapi.mlb.com/api/v1'

export type Subject = { id: number; name: string; position: string; debut: number | null; last: number | null; active: boolean }

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim()

/** The players matching a typed name, best first (exact name, then active, then most recent). Empty on no match; throws when the MLB search is down. */
export async function findPlayers(typed: string, anyLevel = false): Promise<Subject[]> {
  const name = typed.trim()
  if (name.length < 2) return []
  // A failed search must never be remembered as "no such player": the error leaves memo() uncached and goes to the caller, who says the lookup is unavailable.
  // One retry, because the MLB search occasionally drops a single request.
  const people = await memo(`ask-player|${anyLevel ? 'any|' : ''}${norm(name)}`, new Date().getFullYear(), async () => {
    let last: unknown
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const res = await throttledMlbFetch(`${MLB}/people/search?names=${encodeURIComponent(name)}${anyLevel ? '' : '&sportId=1'}`, { cache: 'no-store', signal: AbortSignal.timeout(15_000) })
        if (!res.ok) throw new Error(`MLB people search ${res.status}`)
        const j = (await res.json()) as { people?: { id: number; fullName: string; primaryPosition?: { abbreviation?: string }; mlbDebutDate?: string; lastPlayedDate?: string; active?: boolean }[] }
        return j.people ?? []
      } catch (e) { last = e }
    }
    log.error('findPlayers', 'failed', last instanceof Error ? last.message : last)
    throw last instanceof Error ? last : new Error('player search failed')
  })
  const q = norm(name)
  return people
    .filter(p => anyLevel || p.mlbDebutDate)
    .map(p => ({
      id: p.id, name: p.fullName, position: p.primaryPosition?.abbreviation ?? '', active: !!p.active,
      debut: p.mlbDebutDate ? Number(p.mlbDebutDate.slice(0, 4)) : null, last: p.lastPlayedDate ? Number(p.lastPlayedDate.slice(0, 4)) : null,
    }))
    .sort((a, b) => Number(norm(b.name) === q) - Number(norm(a.name) === q) || Number(b.active) - Number(a.active) || (b.last ?? 9999) - (a.last ?? 9999))
}

// Ballpark names (current and recent) to the club that calls it home. "At <ballpark>" means games where that club was the home team.
const PARKS: Record<string, string> = {
  'nationals park': 'WSH', 'yankee stadium': 'NYY', 'fenway park': 'BOS', 'fenway': 'BOS', 'wrigley field': 'CHC', 'wrigley': 'CHC', 'dodger stadium': 'LAD',
  'oracle park': 'SF', 'att park': 'SF', 'citi field': 'NYM', 'citizens bank park': 'PHI', 'busch stadium': 'STL', 'coors field': 'COL', 'petco park': 'SD',
  't mobile park': 'SEA', 'safeco field': 'SEA', 'minute maid park': 'HOU', 'daikin park': 'HOU', 'globe life field': 'TEX', 'angel stadium': 'LAA',
  'sutter health park': 'ATH', 'oakland coliseum': 'ATH', 'kauffman stadium': 'KC', 'target field': 'MIN', 'comerica park': 'DET', 'progressive field': 'CLE',
  'guaranteed rate field': 'CWS', 'rate field': 'CWS', 'camden yards': 'BAL', 'oriole park': 'BAL', 'tropicana field': 'TB', 'rogers centre': 'TOR',
  'truist park': 'ATL', 'turner field': 'ATL', 'loandepot park': 'MIA', 'marlins park': 'MIA', 'american family field': 'MIL', 'miller park': 'MIL',
  'pnc park': 'PIT', 'great american ball park': 'CIN', 'chase field': 'ARI',
}
const NICKNAMES: Record<string, string> = { nats: 'WSH', phils: 'PHI', jays: 'TOR', dbacks: 'ARI', 'd backs': 'ARI', diamondbacks: 'ARI', cards: 'STL', bucs: 'PIT', brewers: 'MIL', halos: 'LAA', 'o s': 'BAL', stros: 'HOU', yanks: 'NYY', mets: 'NYM', sox: '' }

export type PlaceMatch = { teams: Team[]; ballpark: boolean }

/** The club(s) a typed place could be. A ballpark names exactly one club; a bare city or "Sox" can name several. */
export function findPlace(typed: string): PlaceMatch {
  const q = norm(typed).replace(/^the /, '')
  if (!q) return { teams: [], ballpark: false }
  const park = PARKS[q]
  if (park) return { teams: MLB_TEAMS.filter(t => t.abbrev === park), ballpark: true }
  if (q === 'sox') return { teams: MLB_TEAMS.filter(t => t.abbrev === 'BOS' || t.abbrev === 'CWS'), ballpark: false }
  const nick = NICKNAMES[q]
  if (nick) return { teams: MLB_TEAMS.filter(t => t.abbrev === nick), ballpark: false }
  const exact = MLB_TEAMS.filter(t => [t.slug, t.name, t.short, t.abbrev].some(v => norm(v) === q || norm(v).replace(/ /g, '') === q.replace(/ /g, '')))
  if (exact.length) return { teams: exact, ballpark: false }
  const city = MLB_TEAMS.filter(t => norm(t.name.replace(t.short, '')) === q)
  if (city.length) return { teams: city, ballpark: false }
  return { teams: MLB_TEAMS.filter(t => norm(t.name).includes(q) || norm(t.short).includes(q)), ballpark: false }
}
