// src/lib/watch-rules.ts
//
// Watchlist rules for My x9Lab ("Tell me when something changes"). Table ownership: this file is the ONLY writer of watch_rules and watch_settings (supabase/migrations/20261124100000_watch_rules_alerts.sql).
// watch_alerts is written only by scripts/compute_watch_alerts.py; here it is read, to count what each rule fired in the last 30 days.
// Server-only. Every function returns null / [] on failure and logs with its name; nothing is invented. The tier rule is enforced HERE (a non-Pro account cannot save a Pro signal), not just in the form.

import { createAdminClient } from '@/lib/supabase'
import { log } from '@/lib/log'
import { playerRole } from '@/lib/watch-player-role.server-fetch-allowed'
import {
  PITCH_OPTIONS, SIGNAL_BY_ID, ruleSentence,
  type EmailFrequency, type WatchDelivery, type WatchRuleInput, type WatchScope, type WatchSignal,
} from '@/lib/watch-catalog'

export const MAX_RULES = 50

export type WatchRule = {
  id: string
  scope: WatchScope
  playerId: number | null
  playerName: string | null
  signal: WatchSignal
  pitchType: string | null
  param: number | null
  delivery: WatchDelivery
  source: 'user' | 'starter'
  active: boolean
  createdAt: string
  firedLast30: number
}

type RuleRow = {
  id: string; scope: WatchScope; player_id: number | null; player_name: string | null; signal: WatchSignal; pitch_type: string | null
  param: number | string | null; delivery: WatchDelivery; source: 'user' | 'starter'; active: boolean; created_at: string
}
const COLS = 'id, scope, player_id, player_name, signal, pitch_type, param, delivery, source, active, created_at'

const SCOPES: WatchScope[] = ['any_follow', 'prospects', 'everyone', 'player']
const DELIVERIES: WatchDelivery[] = ['bell', 'bell_email']
const FREQUENCIES: EmailFrequency[] = ['off', 'daily', 'weekly']

export type RuleResult = { ok: true; rule: WatchRule } | { ok: false; status: number; error: string }

/** Checks a rule the way the form promises it works. Returns the cleaned row to store, or the reason it is refused. */
function clean(input: WatchRuleInput, isPro: boolean): { ok: true; row: Record<string, unknown> } | { ok: false; status: number; error: string } {
  const def = SIGNAL_BY_ID[input.signal]
  if (!def) return { ok: false, status: 400, error: 'Unknown signal' }
  if (!SCOPES.includes(input.scope)) return { ok: false, status: 400, error: 'Unknown scope' }
  if (!DELIVERIES.includes(input.delivery)) return { ok: false, status: 400, error: 'Unknown delivery' }
  if (!def.scopes.includes(input.scope)) return { ok: false, status: 400, error: 'That signal does not apply to this group' }
  if (def.pro && !isPro) return { ok: false, status: 403, error: 'Pro required' }
  let pitch: string | null = null
  if (input.pitchType) {
    if (!def.pitchable) return { ok: false, status: 400, error: 'That signal is not about one pitch' }
    if (!PITCH_OPTIONS.some(p => p.code === input.pitchType)) return { ok: false, status: 400, error: 'Unknown pitch' }
    pitch = input.pitchType
  }
  let param: number | null = null
  if (def.param) {
    const n = input.param == null ? def.param.def : Number(input.param)
    if (!Number.isFinite(n) || n < def.param.min || n > def.param.max) return { ok: false, status: 400, error: `${def.param.label} must be between ${def.param.min} and ${def.param.max}` }
    param = n
  }
  let playerId: number | null = null
  let playerName: string | null = null
  if (input.scope === 'player') {
    playerId = Number(input.playerId)
    if (!Number.isInteger(playerId) || playerId <= 0) return { ok: false, status: 400, error: 'A player rule needs a player' }
    playerName = (input.playerName ?? '').toString().trim().slice(0, 80) || null
  }
  return { ok: true, row: { scope: input.scope, player_id: playerId, player_name: playerName, signal: input.signal, pitch_type: pitch, param, delivery: input.delivery } }
}

function toRule(r: RuleRow, fired: Map<string, number>): WatchRule {
  return {
    id: r.id, scope: r.scope, playerId: r.player_id, playerName: r.player_name, signal: r.signal, pitchType: r.pitch_type,
    param: r.param == null ? null : Number(r.param), delivery: r.delivery, source: r.source, active: r.active, createdAt: r.created_at,
    firedLast30: fired.get(r.id) ?? 0,
  }
}

/** Fired alerts per rule over the last 30 days (computed_date). Paged: PostgREST caps a response at 1,000 rows. */
async function firedLast30(subscriberId: string): Promise<Map<string, number>> {
  const out = new Map<string, number>()
  const since = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10)
  const db = createAdminClient()
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db.from('watch_alerts').select('rule_id').eq('subscriber_id', subscriberId).eq('state', 'fired').gte('computed_date', since).range(from, from + 999)
    if (error) { log.error('watch-rules', 'firedLast30 Supabase error', error.message); return out }
    for (const r of (data ?? []) as { rule_id: string }[]) out.set(r.rule_id, (out.get(r.rule_id) ?? 0) + 1)
    if ((data ?? []).length < 1000) break
  }
  return out
}

/** The person's rules, oldest first, each with how many times it fired in the last 30 days. `null` = could not be read (the page says so instead of showing an empty list). */
export async function listRules(subscriberId: string): Promise<WatchRule[] | null> {
  const { data, error } = await createAdminClient().from('watch_rules').select(COLS).eq('subscriber_id', subscriberId).order('created_at', { ascending: true }).limit(MAX_RULES + 10)
  if (error) { log.error('watch-rules', 'listRules Supabase error', error.message); return null }
  const fired = await firedLast30(subscriberId)
  return ((data ?? []) as unknown as RuleRow[]).map(r => toRule(r, fired))
}

export async function createRule(subscriberId: string, isPro: boolean, input: WatchRuleInput, source: 'user' | 'starter' = 'user'): Promise<RuleResult> {
  const c = clean(input, isPro)
  if (!c.ok) return c
  // A rule about one named player must fit his role: a hitter gets hitter rules, a pitcher pitcher rules (roster moves fit both). If his position cannot be read, only the both-roles signals go through.
  const def = SIGNAL_BY_ID[input.signal]
  if (input.scope === 'player' && def.role !== 'both') {
    const role = await playerRole(Number(input.playerId))
    if (role === null) return { ok: false, status: 400, error: 'We could not read his position just now, so only roster moves can be set. Try again shortly.' }
    if (role !== 'two-way' && role !== def.role) return { ok: false, status: 400, error: role === 'pitcher' ? 'He is a pitcher. Choose a pitcher rule, or roster moves.' : 'He is a hitter. Choose a hitter rule, or roster moves.' }
  }
  const db = createAdminClient()
  const { count, error: cErr } = await db.from('watch_rules').select('id', { count: 'exact', head: true }).eq('subscriber_id', subscriberId)
  if (cErr) { log.error('watch-rules', 'createRule count Supabase error', cErr.message); return { ok: false, status: 500, error: 'Could not save the rule' } }
  if ((count ?? 0) >= MAX_RULES) return { ok: false, status: 400, error: `You can keep up to ${MAX_RULES} rules` }
  // The same sentence twice is one rule: asking again (a second tap, the Follow dialog after a starter rule) returns the one he already has, turned on.
  let dup = db.from('watch_rules').select(COLS).eq('subscriber_id', subscriberId).eq('scope', c.row.scope as string).eq('signal', c.row.signal as string)
  dup = c.row.player_id == null ? dup.is('player_id', null) : dup.eq('player_id', c.row.player_id as number)
  dup = c.row.pitch_type == null ? dup.is('pitch_type', null) : dup.eq('pitch_type', c.row.pitch_type as string)
  const { data: same } = await dup.limit(1)
  if (same && same.length > 0) {
    const ex = same[0] as unknown as RuleRow
    const { data: on, error: onErr } = await db.from('watch_rules').update({ active: true, delivery: c.row.delivery, param: c.row.param }).eq('id', ex.id).select(COLS).single()
    if (onErr || !on) { log.error('watch-rules', 'createRule reuse Supabase error', onErr?.message); return { ok: false, status: 500, error: 'Could not save the rule' } }
    return { ok: true, rule: toRule(on as unknown as RuleRow, new Map()) }
  }
  const { data, error } = await db.from('watch_rules').insert({ ...c.row, subscriber_id: subscriberId, source }).select(COLS).single()
  if (error || !data) { log.error('watch-rules', 'createRule Supabase error', error?.message); return { ok: false, status: 500, error: 'Could not save the rule' } }
  return { ok: true, rule: toRule(data as unknown as RuleRow, new Map()) }
}

/** Turn a rule on or off, change where it goes, or change its pitch/number. Only the owner's rule is touched. */
export async function updateRule(subscriberId: string, isPro: boolean, id: string, patch: { active?: boolean; delivery?: WatchDelivery; pitchType?: string | null; param?: number | null }): Promise<RuleResult> {
  const db = createAdminClient()
  const { data: cur, error: gErr } = await db.from('watch_rules').select(COLS).eq('id', id).eq('subscriber_id', subscriberId).maybeSingle()
  if (gErr) { log.error('watch-rules', 'updateRule read Supabase error', gErr.message); return { ok: false, status: 500, error: 'Could not save the rule' } }
  if (!cur) return { ok: false, status: 404, error: 'Rule not found' }
  const r = cur as unknown as RuleRow
  // Re-validate the whole rule as it will be stored, so an edit can never create something the form would have refused. Turning a rule off is always allowed (a lapsed Pro keeps the right to quiet it).
  const turningOffOnly = patch.active === false && patch.delivery === undefined && patch.pitchType === undefined && patch.param === undefined
  const next: WatchRuleInput = {
    scope: r.scope, signal: r.signal, playerId: r.player_id, playerName: r.player_name,
    pitchType: patch.pitchType !== undefined ? patch.pitchType : r.pitch_type,
    param: patch.param !== undefined ? patch.param : (r.param == null ? null : Number(r.param)),
    delivery: patch.delivery ?? r.delivery,
  }
  if (!turningOffOnly) {
    const c = clean(next, isPro)
    if (!c.ok) return c
    const update: Record<string, unknown> = { pitch_type: c.row.pitch_type, param: c.row.param, delivery: c.row.delivery }
    if (patch.active !== undefined) update.active = patch.active
    const { data, error } = await db.from('watch_rules').update(update).eq('id', id).eq('subscriber_id', subscriberId).select(COLS).single()
    if (error || !data) { log.error('watch-rules', 'updateRule Supabase error', error?.message); return { ok: false, status: 500, error: 'Could not save the rule' } }
    return { ok: true, rule: toRule(data as unknown as RuleRow, new Map()) }
  }
  const { data, error } = await db.from('watch_rules').update({ active: false }).eq('id', id).eq('subscriber_id', subscriberId).select(COLS).single()
  if (error || !data) { log.error('watch-rules', 'updateRule off Supabase error', error?.message); return { ok: false, status: 500, error: 'Could not save the rule' } }
  return { ok: true, rule: toRule(data as unknown as RuleRow, new Map()) }
}

export async function deleteRule(subscriberId: string, id: string): Promise<boolean> {
  const { error } = await createAdminClient().from('watch_rules').delete().eq('id', id).eq('subscriber_id', subscriberId)
  if (error) { log.error('watch-rules', 'deleteRule Supabase error', error.message); return false }
  return true
}

/** The email schedule. A person who never chose has no row: that reads as 'off'. `null` = could not be read. */
export async function getEmailFrequency(subscriberId: string): Promise<EmailFrequency | null> {
  const { data, error } = await createAdminClient().from('watch_settings').select('email_frequency').eq('subscriber_id', subscriberId).maybeSingle()
  if (error) { log.error('watch-rules', 'getEmailFrequency Supabase error', error.message); return null }
  const f = (data as { email_frequency?: string } | null)?.email_frequency
  return FREQUENCIES.includes(f as EmailFrequency) ? (f as EmailFrequency) : 'off'
}

export async function setEmailFrequency(subscriberId: string, freq: EmailFrequency): Promise<boolean> {
  if (!FREQUENCIES.includes(freq)) return false
  const { error } = await createAdminClient().from('watch_settings').upsert({ subscriber_id: subscriberId, email_frequency: freq, updated_at: new Date().toISOString() }, { onConflict: 'subscriber_id' })
  if (error) { log.error('watch-rules', 'setEmailFrequency Supabase error', error.message); return false }
  return true
}

export type RulesDigest = { count: number; email: EmailFrequency | null; items: string[] }   // email null = could not be read

/** For the cards on the homepage and My x9Lab: how many rules are on, the email schedule, and the first `limit` active rules as short sentences ("Any follow: a pitch drifts off its shape, past his noise line"). `null` = rules could not be read. */
export async function rulesDigest(subscriberId: string, limit = 5): Promise<RulesDigest | null> {
  const db = createAdminClient()
  const { data, error, count } = await db.from('watch_rules').select(COLS, { count: 'exact' }).eq('subscriber_id', subscriberId).eq('active', true).order('created_at', { ascending: true }).limit(limit)
  if (error) { log.error('watch-rules', 'rulesDigest Supabase error', error.message); return null }
  const items = ((data ?? []) as unknown as RuleRow[]).map(r => {
    const { who, what } = ruleSentence({ scope: r.scope, playerName: r.player_name, signal: r.signal, pitchType: r.pitch_type, param: r.param == null ? null : Number(r.param) })
    return `${who}: ${what}`
  })
  return { count: count ?? items.length, email: await getEmailFrequency(subscriberId), items }
}
