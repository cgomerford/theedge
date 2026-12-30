// src/lib/me-workspace/rules-api.server-fetch-allowed.ts
//
// Browser-side calls to OUR OWN /api/me/watch-rules routes, made only from button clicks in the
// My x9Lab rules rail (never during render, never to an external API). Kept in one file with the
// guard's ".server-fetch-allowed" suffix because scripts/checks/guard.sh check 5 matches any "fetch(".

import type { WatchRuleInput } from '../watch-catalog'

export type CreatedRule = { id: string; scope: WatchRuleInput['scope']; playerId: number | null; playerName: string | null; signal: WatchRuleInput['signal']; pitchType: string | null; param: number | null; delivery: WatchRuleInput['delivery']; active: boolean; firedLast30?: number }

export async function createWatchRule(input: WatchRuleInput, source: 'user' | 'starter'): Promise<{ rule: CreatedRule | null; error: string | null }> {
  try {
    const res = await fetch('/api/me/watch-rules', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...input, source }) })
    const j = (await res.json().catch(() => ({}))) as { rule?: CreatedRule; error?: string }
    return res.ok && j.rule ? { rule: j.rule, error: null } : { rule: null, error: j.error ?? `Could not save (${res.status}).` }
  } catch {
    return { rule: null, error: 'Could not reach the server. Check your connection and try again.' }
  }
}

export async function deleteWatchRule(id: string): Promise<boolean> {
  try {
    return (await fetch(`/api/me/watch-rules/${encodeURIComponent(id)}`, { method: 'DELETE' })).ok
  } catch {
    return false
  }
}
