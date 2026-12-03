import { log } from '@/lib/log'
// src/lib/player-draft.ts
//
// Draft round/pick/school/club come from the player's own record: /people/{id}?hydrate=draft returns a `drafts` list on the person
// (re-confirmed with curl 2026-12-03; the old note that only draftYear was available is out of date).
// The old code downloaded the whole draft class (/draft/{year}, about 2.3 MB) on every page load just to find one row, and that body is
// over Next's 2 MB data-cache limit, so it was refetched every time. This reads the row already in the player fetch: no extra request at all.

export interface DraftPickDetail {
  year: number
  round: string
  pickNumber: number
  overallPick: number
  school: string | null
  team: string | null
}

/** The shape of one entry of a person's `drafts` list, as the live response gives it. */
export interface PersonDraftEntry {
  year?: string | number
  pickRound?: string
  pickNumber?: number
  roundPickNumber?: number
  displayPickNumber?: number
  school?: { name?: string }
  team?: { name?: string }
}

/** A draft year must be a whole year (logs once showed values like "2018.2"); anything else is rejected before it is used. */
export function parseDraftYear(v: unknown): number | null {
  const n = typeof v === 'number' ? v : typeof v === 'string' && /^\d{4}$/.test(v.trim()) ? Number(v) : NaN
  return Number.isInteger(n) && n >= 1965 && n <= new Date().getFullYear() + 1 ? n : null
}

export function getDraftPickDetail(draftYear: number | null, drafts: PersonDraftEntry[] | null | undefined): DraftPickDetail | null {
  const year = parseDraftYear(draftYear)
  if (year == null) return null
  if (!Array.isArray(drafts)) {
    log.error('getDraftPickDetail', 'no drafts list on the player record', year)
    return null
  }
  // a player can have several entries (a pick he did not sign, then a later one): use the one for the year his record names
  const pick = drafts.find(d => Number(d.year) === year)
  if (!pick) return null
  return {
    year,
    round: pick.pickRound ?? '—',
    pickNumber: pick.pickNumber ?? pick.roundPickNumber ?? 0,
    overallPick: pick.displayPickNumber ?? pick.pickNumber ?? 0,
    school: pick.school?.name ?? null,
    team: pick.team?.name ?? null,
  }
}
