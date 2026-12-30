import { NextResponse } from 'next/server'
import { getCurrentSubscriber } from '@/lib/auth'
import { isProViewer } from '@/lib/require-pro'
import { getPlayerFollows } from '@/lib/follows'
import { getFollowFeed } from '@/lib/follows/feed'
import { createAdminClient } from '@/lib/supabase'
import { MLB_TEAMS } from '@/lib/teams'
import { SIGNAL_BY_ID, type WatchSignal } from '@/lib/watch-catalog'
import { PITCH_NAMES } from '@/lib/pitch-shape/model'
import { labPath, playerPath } from '@/lib/player-slug'
import { log, logOnce } from '@/lib/log'

export const dynamic = 'force-dynamic'

export type HeaderNotice = {
  id: string
  tone: 'good' | 'warn' | 'info'
  tag: string
  title: string
  detail: string
  date: string | null
  href: string
}

const hash = (t: string) => {
  let h = 5381
  for (let i = 0; i < t.length; i++) h = ((h * 33) ^ t.charCodeAt(i)) >>> 0
  return h.toString(36)
}

const sgn = (n: number, d = 1) => `${n >= 0 ? '+' : '−'}${Math.abs(n).toFixed(d)}`

const NOTIF_CACHE_MS = 2 * 60_000
const gNotif = globalThis as typeof globalThis & {
  __x9NotifCache?: Map<string, { items: HeaderNotice[]; until: number }>
}
const NOTIF_CACHE = (gNotif.__x9NotifCache ??= new Map())

export async function GET() {
  const sub = await getCurrentSubscriber()
  if (!sub) {
    return NextResponse.json({ items: [] }, { status: 401, headers: { 'Cache-Control': 'private, no-store' } })
  }

  try {
    const isPro = await isProViewer()
    const cacheKey = `${sub.id}:${isPro ? 'p' : 'f'}:${sub.teams.join(',')}`
    const hit = NOTIF_CACHE.get(cacheKey)
    if (hit && Date.now() < hit.until) {
      return NextResponse.json({ items: hit.items }, { headers: { 'Cache-Control': 'private, max-age=60' } })
    }

    const sinceAlerts = new Date(Date.now() - 14 * 86_400_000).toISOString().slice(0, 10)
    const db = createAdminClient()

    const [follows, alertRes] = await Promise.all([
      getPlayerFollows(sub.id),
      db
        .from('watch_alerts')
        .select('id, player_id, computed_date, pitch_type, signal, baseline_value, recent_value, delta, n_recent, n_baseline, detail')
        .eq('subscriber_id', sub.id)
        .eq('state', 'fired')
        .gte('computed_date', sinceAlerts)
        .order('computed_date', { ascending: false })
        .limit(15),
    ])

    const teamMeta = sub.teams
      .map(slug => MLB_TEAMS.find(t => t.slug === slug))
      .filter((t): t is (typeof MLB_TEAMS)[number] => Boolean(t))
      .map(t => ({ id: t.id, short: t.short, slug: t.slug }))

    const playerMeta = follows.map(f => ({ id: f.player_id, name: f.player_name }))
    const feed = await getFollowFeed(
      teamMeta.map(t => ({ id: t.id, short: t.short })),
      playerMeta,
      10
    )

    const items: HeaderNotice[] = []

    if (alertRes.error) {
      logOnce('api/me/notifications:alerts', 'watch_alerts not readable', alertRes.error.message)
    } else {
      const nameOf = new Map(playerMeta.map(p => [p.id, p.name]))
      type AlertRow = {
        id: string
        player_id: number
        computed_date: string
        pitch_type: string | null
        signal: string
        baseline_value: number | string | null
        recent_value: number | string | null
        delta: number | string | null
        n_recent: number
        n_baseline: number
        detail: string | null
      }
      for (const r of (alertRes.data ?? []) as unknown as AlertRow[]) {
        const def = SIGNAL_BY_ID[r.signal as WatchSignal]
        if (def?.pro && !isPro) continue
        const name = nameOf.get(r.player_id) ?? 'Followed player'
        const pitch = r.pitch_type ? `${PITCH_NAMES[r.pitch_type] ?? r.pitch_type} ` : ''
        const title =
          r.signal === 'roster_move' && r.detail
            ? `${name}: ${r.detail}`
            : r.signal === 'speed_drop' && r.recent_value != null && r.baseline_value != null
              ? `${name}: fastball ${Number(r.recent_value)} mph vs ${Number(r.baseline_value)} season (${sgn(Number(r.delta))} mph)`
              : `${name}: ${pitch}${(def?.label ?? r.signal).toLowerCase()}`
        const detail =
          r.signal === 'roster_move'
            ? 'Watch rule · MLB transactions'
            : `Watch rule · ${r.n_recent} thrown (${r.n_baseline} baseline)`
        const href =
          r.signal === 'roster_move'
            ? playerPath(r.player_id, name)
            : `${labPath('pitching', r.player_id, name)}/shape`
        items.push({
          id: `alert-${r.id}`,
          tone: r.signal === 'speed_drop' ? 'warn' : 'good',
          tag: 'Watch rule',
          title,
          detail,
          date: r.computed_date,
          href,
        })
      }
    }

    for (const r of feed) {
      const team = r.kind === 'team' ? teamMeta.find(t => t.short === r.who) : undefined
      const player = r.kind === 'player' ? playerMeta.find(p => p.name === r.who) : undefined
      items.push({
        id: `feed-${r.date}-${r.who}-${hash(r.text)}`,
        tone: 'info',
        tag: 'Roster move',
        title: r.text,
        detail: r.kind === 'team' ? `${r.who} · MLB transactions` : 'MLB transactions',
        date: r.date,
        href: player ? playerPath(player.id, player.name) : team ? `/mlb/teams/${team.slug}` : '/me',
      })
    }

    items.sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''))
    const trimmed = items.slice(0, 20)
    if (NOTIF_CACHE.size > 200) {
      const oldest = NOTIF_CACHE.keys().next().value
      if (oldest) NOTIF_CACHE.delete(oldest)
    }
    NOTIF_CACHE.set(cacheKey, { items: trimmed, until: Date.now() + NOTIF_CACHE_MS })

    return NextResponse.json(
      { items: trimmed },
      { headers: { 'Cache-Control': 'private, max-age=60' } }
    )
  } catch (e) {
    log.error('api/me/notifications', 'failed', e instanceof Error ? e.message : String(e))
    return NextResponse.json({ items: [] }, { status: 500, headers: { 'Cache-Control': 'private, no-store' } })
  }
}
