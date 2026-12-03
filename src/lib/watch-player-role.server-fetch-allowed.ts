// src/lib/watch-player-role.server-fetch-allowed.ts: is this player a pitcher, a hitter or a two-way player? One MLB Stats API people call (primaryPosition verified against the live response 2026-11-24:
// Zack Wheeler {code '1', abbreviation 'P'}, Aaron Judge {code '9', 'RF'}, Shohei Ohtani {code 'Y', 'TWP'}). Cached a day. Server-only, never in a page render: only the rules API and the role route call it.
// Returns null when the position cannot be read (logged); callers then offer roster moves only and never guess.
import { roleOfPosition } from '@/lib/watch-catalog'
import { log } from '@/lib/log'

export async function playerRole(playerId: number): Promise<'pitcher' | 'hitter' | 'two-way' | null> {
  if (!Number.isInteger(playerId) || playerId <= 0) return null
  try {
    const res = await fetch(`https://statsapi.mlb.com/api/v1/people/${playerId}`, { next: { revalidate: 86400 }, signal: AbortSignal.timeout(8000) })
    if (!res.ok) { log.error('watch-player-role', 'playerRole HTTP', String(res.status)); return null }
    const json = await res.json() as { people?: { primaryPosition?: { code?: string; abbreviation?: string } }[] }
    return roleOfPosition(json.people?.[0]?.primaryPosition)
  } catch (e) {
    log.error('watch-player-role', 'playerRole failed', e instanceof Error ? e.message : e)
    return null
  }
}
