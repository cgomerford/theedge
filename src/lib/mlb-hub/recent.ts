import 'server-only'
// src/lib/mlb-hub/recent.ts
//
// "Jump back in": the last things a signed-in person opened (viewer_recent, written ONLY by the record_viewer_recent() function, which recordRecent() below calls with the service role). The table and
// function come from supabase/migrations/20261125100000_mlb_hub.sql. Until that is applied both calls log once and give back [] / false: the hub hides the section, and nothing breaks.
import { createAdminClient } from '@/lib/supabase'
import { logOnce } from '@/lib/log'
import { labPath, playerPath } from '@/lib/player-slug'
import type { JumpBackItem, JumpBackKind } from './types'

export const RECENT_KINDS: readonly JumpBackKind[] = ['player', 'lab', 'game', 'ask', 'saved_view', 'farm_board']
const FAKE_DEV_ID = '00000000-0000-0000-0000-000000000000'   // the local "view as Signed in" subscriber has no row to point at

// LOCAL DEV ONLY (`next dev`): the "view as" toolbar's fake viewer has no row in subscribers, so nothing can be stored for it. It is shown these sample items instead, so "Where you left off" can be seen and styled.
// A real signed-in account, locally or deployed, only ever gets its own stored rows. Newest first; Pro's list includes a saved lab view and a saved Farm board.
const hoursAgo = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString()
function devSample(): JumpBackItem[] {
  return [
    { kind: 'lab', refId: 'pitching-694973', label: 'Paul Skenes · Pitching Lab', href: labPath('pitching', 694973, 'Paul Skenes'), viewedAt: hoursAgo(20) },
    { kind: 'saved_view', refId: 'dev-saved-1', label: 'Skenes four-seam · ahead in the count', href: '/mlb/lab/pitch-shape', viewedAt: hoursAgo(46) },
    { kind: 'farm_board', refId: 'dev-board-1', label: 'Triple-A sweepers, 24 and under', href: '/mlb/farm', viewedAt: hoursAgo(70) },
    { kind: 'player', refId: '592450', label: 'Aaron Judge', href: playerPath(592450, 'Aaron Judge'), viewedAt: hoursAgo(75) },
    { kind: 'lab', refId: 'pitch-shape', label: 'Pitch Shape Lab', href: '/mlb/lab/pitch-shape', viewedAt: hoursAgo(98) },
  ]
}

/** kinds: which kinds to read (free viewers do not get saved views or Farm boards) */
export async function getJumpBack(subscriberId: string, limit = 3, kinds: readonly JumpBackKind[] = RECENT_KINDS): Promise<JumpBackItem[]> {
  if (subscriberId === FAKE_DEV_ID) return process.env.NODE_ENV === 'development' ? devSample().filter(i => kinds.includes(i.kind)).slice(0, limit) : []
  const { data, error } = await createAdminClient().from('viewer_recent').select('kind, ref_id, label, href, viewed_at').eq('subscriber_id', subscriberId).in('kind', [...kinds]).order('viewed_at', { ascending: false }).limit(limit)
  if (error) { logOnce('mlb-hub:recent-read', 'getJumpBack', 'viewer_recent not readable (apply the mlb_hub migration)', error.message); return [] }
  return ((data ?? []) as unknown as { kind: JumpBackKind; ref_id: string; label: string; href: string; viewed_at: string }[]).map(r => ({ kind: r.kind, refId: r.ref_id, label: r.label, href: r.href, viewedAt: r.viewed_at }))
}

/** Remember one view. Returns false when it was not stored (bad input, the dev viewer, or the migration not applied yet); never throws. */
export async function recordRecent(subscriberId: string, kind: string, refId: string, label: string, href: string): Promise<boolean> {
  if (subscriberId === FAKE_DEV_ID) return false
  if (!RECENT_KINDS.includes(kind as JumpBackKind) || !refId || refId.length > 80 || !label || !/^\/(?!\/)/.test(href) || href.length > 300) return false
  const { error } = await createAdminClient().rpc('record_viewer_recent', { p_subscriber: subscriberId, p_kind: kind, p_ref: refId, p_label: label.slice(0, 120), p_href: href })
  if (error) { logOnce('mlb-hub:recent-write', 'recordRecent', 'record_viewer_recent failed (apply the mlb_hub migration)', error.message); return false }
  return true
}
