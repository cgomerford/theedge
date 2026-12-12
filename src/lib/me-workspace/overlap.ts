// src/lib/me-workspace/overlap.ts
//
// Scope Overlap Detector for watchlist rules. Two active rules overlap when the broader one already
// covers everything the narrower one watches, so the same outing would fire twice:
//   - same signal
//   - broader scope covers the narrower: everyone ⊃ any_follow ⊃ (a followed player); everyone ⊃ prospects
//   - broader pitch filter covers the narrower: "any pitch" ⊃ one pitch type
// When the numbers differ (e.g. 1.5 mph broad vs 1.0 mph for one player) it is still an overlap, but
// "Override" (keep the narrower one's number for that player) is the meaningful action, not "Deduplicate".
// Pure, unit-tested.

import type { WatchScope, WatchSignal } from '../watch-catalog'

export type RuleLite = {
  id: string
  scope: WatchScope
  playerId: number | null
  playerName: string | null
  signal: WatchSignal
  pitchType: string | null
  param: number | null
  active: boolean
}

export type Overlap = {
  /** the broad rule that already covers it */
  broadId: string
  /** the narrower rule that is fully covered */
  narrowId: string
  /** same numbers: removing the narrow rule loses nothing */
  identical: boolean
  reason: string
}

const covers = (broad: RuleLite, narrow: RuleLite, followIds: Set<number>): boolean => {
  if (broad.id === narrow.id || broad.signal !== narrow.signal) return false
  if (broad.pitchType != null && broad.pitchType !== narrow.pitchType) return false
  if (broad.scope === narrow.scope) {
    // two rules on the same player, or two identical broad rules: the one with a pitch filter is narrower
    if (broad.scope === 'player' && broad.playerId !== narrow.playerId) return false
    return broad.pitchType == null && narrow.pitchType != null
  }
  if (narrow.scope === 'player') {
    if (broad.scope === 'everyone') return true
    if (broad.scope === 'any_follow') return narrow.playerId != null && followIds.has(narrow.playerId)
    return false // prospects: we cannot tell from here whether he is one
  }
  if (broad.scope === 'everyone') return narrow.scope === 'any_follow' || narrow.scope === 'prospects'
  return false
}

const SCOPE_WORD: Record<WatchScope, string> = { everyone: 'Everyone', any_follow: 'Any follow', prospects: 'Prospects', player: 'One player' }

export function findOverlaps(rules: RuleLite[], followIds: Iterable<number>): Overlap[] {
  const follows = new Set(followIds)
  const active = rules.filter(r => r.active)
  const out: Overlap[] = []
  for (const narrow of active) {
    const broad = active.find(b => covers(b, narrow, follows))
    if (!broad) continue
    const who = narrow.scope === 'player' ? narrow.playerName ?? 'This player' : SCOPE_WORD[narrow.scope]
    out.push({
      broadId: broad.id,
      narrowId: narrow.id,
      identical: broad.param === narrow.param,
      reason: `${SCOPE_WORD[broad.scope]}${broad.pitchType ? ` (${broad.pitchType})` : ''} already covers ${who}${narrow.pitchType ? ` (${narrow.pitchType})` : ''}`,
    })
  }
  return out
}
