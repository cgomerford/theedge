// src/lib/me-workspace/season-mode.ts
//
// Picks the My x9Lab desk mode from the MLB calendar state that getSeasonState() already returns
// (MLB Stats API /seasons + /schedule). Pure and dependency-free so it is unit-tested.
//
//   regular season, July  → trade_deadline (MLB's deadline falls in late July / early Aug; the API has no deadline field)
//   regular / postseason  → in_season
//   offseason / preseason → offseason_lockout (labelled plain "Offseason desk")

import type { SeasonalMode } from './types'

export type CalendarState = 'offseason' | 'preseason' | 'regular' | 'postseason'

export function detectSeasonalMode(state: CalendarState, isoDate: string): SeasonalMode {
  if (state === 'regular') return isoDate.slice(5, 7) === '07' ? 'trade_deadline' : 'in_season'
  if (state === 'postseason') return 'in_season'
  return 'offseason_lockout'
}

/** Whole days from `from` to `to` (ISO dates); negative when `to` is past. */
export function daysUntil(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000)
}
