// Follows. Teams live on subscribers.teams (the same list the preferences page edits); players live in player_follows
// (supabase/migrations/20261026100000_player_follows.sql). Free accounts: 10 players, 3 teams. Pro has no limit.
// Single writer for player_follows: this file. Every function returns null / [] on failure and logs with its name.

import { createAdminClient } from '@/lib/supabase'
import type { AuthSubscriber } from '@/lib/auth'
import { FREE_LIMITS } from '@/lib/follows/config'
import { getDevView } from '@/lib/dev-view'
import { invalidateSavantCachePrefix } from '@/lib/savant-cache'
import { log } from '@/lib/log'

export const FOLLOW_LIMITS = FREE_LIMITS
export type FollowKind = 'player' | 'team'

export type PlayerFollow = { player_id: number; player_name: string }

// Local "view as Pro" only (next dev, never a deployed build): when that view is on and the list is empty, these seven players (five MLB, two Phillies minor leaguers) are shown as followed, so the follows row, /me and
// the Follow buttons can be seen filled in. Read-only: nothing is written to player_follows. Ids checked against the MLB people search.
const DEV_PRO_DEMO_FOLLOWS: PlayerFollow[] = [
  { player_id: 547180, player_name: 'Bryce Harper' },
  { player_id: 681082, player_name: 'Bryson Stott' },
  { player_id: 664761, player_name: 'Alec Bohm' },
  { player_id: 554430, player_name: 'Zack Wheeler' },   // a pitcher, so the Pitching Lab's "Your pitchers" row has someone to show
  { player_id: 650911, player_name: 'Cristopher Sánchez' }, // a pitcher with stored pitch data and clip links, so Last game vs season and the Trend explorer have real rows
  { player_id: 804858, player_name: 'Bryan Rincon' },   // minor leaguer: Reading Fightin Phils (Double-A) SS, 2026 .927 OPS, 26 HR in 534 PA; id from the MLB Stats API affiliate roster
  { player_id: 694372, player_name: 'Adam Seminaris' },  // minor leaguer: Reading Fightin Phils (Double-A) LHP, 2026 4.03 ERA, 162 K in 138.1 IP; id from the MLB Stats API affiliate roster
]

// Local "view as Signed in" (free) only: three players (a hitter, a two-way player, a pitcher) so the free hub band has follows to show. Read-only, never written, never on a deployed build.
const DEV_MEMBER_DEMO_FOLLOWS: PlayerFollow[] = [
  { player_id: 592450, player_name: 'Aaron Judge' },
  { player_id: 660271, player_name: 'Shohei Ohtani' },
  { player_id: 694973, player_name: 'Paul Skenes' },
]

// In-process follows cache (5 min, persisted on globalThis, invalidated on toggleFollow)
// so /me -> /me/fantasy -> /me/compare navigation skips redundant remote DB round-trips.
const FOLLOWS_CACHE_MS = 5 * 60_000
const gFollows = globalThis as typeof globalThis & {
  __x9FollowsCache?: Map<string, { rows: PlayerFollow[]; until: number }>
}
const FOLLOWS_CACHE = (gFollows.__x9FollowsCache ??= new Map<string, { rows: PlayerFollow[]; until: number }>())

export async function getPlayerFollows(subscriberId: string): Promise<PlayerFollow[]> {
  const hit = FOLLOWS_CACHE.get(subscriberId)
  if (hit && Date.now() < hit.until) return hit.rows

  const { data, error } = await createAdminClient()
    .from('player_follows')
    .select('player_id, player_name')
    .eq('subscriber_id', subscriberId)
    .order('created_at', { ascending: false })
    .range(0, 999)
  if (error) {
    log.error('getPlayerFollows', 'Supabase error', error.message)
    return []
  }
  const rows = ((data ?? []) as { player_id: number | string; player_name: string }[]).map(r => ({
    player_id: Number(r.player_id),
    player_name: r.player_name,
  }))
  if (rows.length === 0) {
    const view = await getDevView()
    if (view === 'pro') return DEV_PRO_DEMO_FOLLOWS
    if (view === 'member') return DEV_MEMBER_DEMO_FOLLOWS
  }
  if (FOLLOWS_CACHE.size > 200) {
    const oldest = FOLLOWS_CACHE.keys().next().value
    if (oldest) FOLLOWS_CACHE.delete(oldest)
  }
  FOLLOWS_CACHE.set(subscriberId, { rows, until: Date.now() + FOLLOWS_CACHE_MS })
  return rows
}

export type FollowState = { following: boolean; atLimit: boolean }

export async function getFollowState(sub: AuthSubscriber, kind: FollowKind, ref: string): Promise<FollowState> {
  if (kind === 'team') {
    const following = sub.teams.includes(ref)
    return { following, atLimit: !sub.is_pro && !following && sub.teams.length >= FOLLOW_LIMITS.team }
  }
  const follows = await getPlayerFollows(sub.id)
  const following = follows.some(f => f.player_id === Number(ref))
  return { following, atLimit: !sub.is_pro && !following && follows.length >= FOLLOW_LIMITS.player }
}

export type ToggleResult = { ok: true; following: boolean } | { ok: false; error: 'limit' | 'unavailable' | 'invalid' }

export async function toggleFollow(sub: AuthSubscriber, kind: FollowKind, ref: string, name: string): Promise<ToggleResult> {
  FOLLOWS_CACHE.delete(sub.id)
  invalidateSavantCachePrefix(`me:bundle:v5:${sub.id}:`)
  const supa = createAdminClient()

  if (kind === 'team') {
    const has = sub.teams.includes(ref)
    if (!has && !sub.is_pro && sub.teams.length >= FOLLOW_LIMITS.team) return { ok: false, error: 'limit' }
    const teams = has ? sub.teams.filter(t => t !== ref) : [...sub.teams, ref]
    const { error } = await supa.from('subscribers').update({ teams }).eq('id', sub.id)
    if (error) {
      log.error('toggleFollow', 'team update error', error.message)
      return { ok: false, error: 'unavailable' }
    }
    return { ok: true, following: !has }
  }

  const playerId = Number(ref)
  if (!Number.isInteger(playerId) || playerId <= 0) return { ok: false, error: 'invalid' }

  const { data: existing, error: readError } = await supa
    .from('player_follows')
    .select('player_id')
    .eq('subscriber_id', sub.id)
    .eq('player_id', playerId)
    .maybeSingle()
  if (readError) {
    log.error('toggleFollow', 'read error', readError.message)
    return { ok: false, error: 'unavailable' }
  }

  if (existing) {
    const { error } = await supa.from('player_follows').delete().eq('subscriber_id', sub.id).eq('player_id', playerId)
    if (error) {
      log.error('toggleFollow', 'delete error', error.message)
      return { ok: false, error: 'unavailable' }
    }
    return { ok: true, following: false }
  }

  if (!sub.is_pro) {
    const { count, error } = await supa.from('player_follows').select('player_id', { count: 'exact', head: true }).eq('subscriber_id', sub.id)
    if (error) {
      log.error('toggleFollow', 'count error', error.message)
      return { ok: false, error: 'unavailable' }
    }
    if ((count ?? 0) >= FOLLOW_LIMITS.player) return { ok: false, error: 'limit' }
  }

  const { error } = await supa.from('player_follows').insert({ subscriber_id: sub.id, player_id: playerId, player_name: name.slice(0, 120) })
  if (error) {
    log.error('toggleFollow', 'insert error', error.message)
    return { ok: false, error: 'unavailable' }
  }
  return { ok: true, following: true }
}
