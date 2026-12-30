// src/app/me/rules/page.tsx
//
// Watchlist Rules Deep Lab inside the unified Pitching-Lab-style My x9Lab Nerve Centre shell:
// recent fired alert log (14 days) + full automated rule builder and email cadence controls.
import { Suspense } from 'react'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import SiteHeader from '@/components/SiteHeader'
import WatchRulesBoard from '@/components/me/rules/WatchRulesBoard'
import MeDeepLabShell from '@/components/me/nerve/MeDeepLabShell'
import type { NerveHeaderKpi } from '@/components/me/nerve/MeNerveHeader'
import { C, SANS } from '@/components/me/ui'
import { getCurrentSubscriber, type AuthSubscriber } from '@/lib/auth'
import { getPlayerFollows } from '@/lib/follows'
import { resolvePrimaryClub } from '@/lib/me-primary-club'
import { isProViewer } from '@/lib/require-pro'
import { createAdminClient } from '@/lib/supabase'
import { SIGNAL_BY_ID, type WatchSignal } from '@/lib/watch-catalog'
import { listRules, getEmailFrequency } from '@/lib/watch-rules'
import { PITCH_NAMES } from '@/lib/pitch-shape/model'
import { labPath, playerPath } from '@/lib/player-slug'
import { logOnce } from '@/lib/log'
import { noindex } from '@/lib/seo'
import { signupHref } from '@/lib/site'

export const metadata = { title: 'Watchlist rules · My x9Lab', ...noindex() }
export const dynamic = 'force-dynamic'
export const revalidate = 0

type RecentAlert = {
  id: string
  date: string
  title: string
  detail: string
  href: string
}

type RawAlertRow = {
  id: string
  player_id: number
  computed_date: string
  pitch_type: string | null
  signal: string
  recent_value: number | string | null
  baseline_value: number | string | null
  n_recent: number | null
  detail: string | null
}

async function fetchRecentAlertRows(subscriberId: string): Promise<RawAlertRow[]> {
  const since = new Date(Date.now() - 14 * 86_400_000).toISOString().slice(0, 10)
  const { data, error } = await createAdminClient()
    .from('watch_alerts')
    .select('id, player_id, computed_date, pitch_type, signal, recent_value, baseline_value, n_recent, detail')
    .eq('subscriber_id', subscriberId)
    .eq('state', 'fired')
    .gte('computed_date', since)
    .order('computed_date', { ascending: false })
    .limit(8)
  if (error) {
    logOnce('rules:alerts', 'watch_alerts not readable', error.message)
    return []
  }
  return (data ?? []) as unknown as RawAlertRow[]
}

function formatRecentAlerts(rows: RawAlertRow[], isPro: boolean, nameById: Map<number, string>): RecentAlert[] {
  const out: RecentAlert[] = []
  for (const r of rows) {
    const def = SIGNAL_BY_ID[r.signal as WatchSignal]
    if (def?.pro && !isPro) continue
    const who = nameById.get(r.player_id) ?? 'Followed player'
    const pitch = r.pitch_type ? `${PITCH_NAMES[r.pitch_type] ?? r.pitch_type} ` : ''
    const title =
      r.signal === 'roster_move' && r.detail
        ? `${who}: ${r.detail}`
        : `${who}: ${pitch}${(def?.label ?? r.signal).toLowerCase()}`
    const detail =
      r.signal === 'roster_move'
        ? 'MLB transactions'
        : r.n_recent != null
          ? `${r.n_recent} pitches tracked`
          : 'Post-game pitch monitor'
    const href =
      r.signal === 'roster_move'
        ? playerPath(r.player_id, who)
        : `${labPath('pitching', r.player_id, who)}/shape`
    out.push({ id: String(r.id), date: r.computed_date, title, detail, href })
  }
  return out
}

async function RulesBody({ sub }: { sub: AuthSubscriber }) {
  const [isPro, rules, email, follows, rawAlertRows] = await Promise.all([
    isProViewer(),
    listRules(sub.id),
    getEmailFrequency(sub.id),
    getPlayerFollows(sub.id),
    fetchRecentAlertRows(sub.id),
  ])
  const nameById = new Map(follows.map(f => [f.player_id, f.player_name]))
  const recentAlerts = formatRecentAlerts(rawAlertRows, isPro, nameById)
  const activeCount = (rules ?? []).filter(r => r.active).length
  const totalFired30 = (rules ?? []).reduce((sum, r) => sum + (r.firedLast30 ?? 0), 0)
  const primaryClub = resolvePrimaryClub(sub)
  const emailLabel = email === 'daily' ? 'Daily' : email === 'weekly' ? 'Weekly' : 'Off'

  const kpis: NerveHeaderKpi[] = [
    {
      key: 'active',
      group: 0,
      label: 'Active rules',
      value: String(activeCount),
      sub: `${(rules ?? []).length} configured`,
      tone: activeCount > 0 ? 'orange' : 'ink',
      what: 'Automated rules running after each slate across your followed players and prospects.',
    },
    {
      key: 'watched',
      group: 0,
      label: 'Follows covered',
      value: String(follows.length),
      sub: 'MLB and MiLB',
      what: 'Players on your My x9Lab watchlist automatically scanned by any-follow rules.',
    },
    {
      key: 'fired',
      group: 1,
      label: 'Fired (30d)',
      value: String(totalFired30),
      sub: `${recentAlerts.length} in last 14d`,
      tone: recentAlerts.length > 0 ? 'good' : 'ink',
      what: 'Alerts triggered when a player crossed a velocity, pitch-shape, or transaction threshold with minimum sample support.',
    },
    {
      key: 'email',
      group: 1,
      label: 'Email cadence',
      value: emailLabel,
      sub: 'Bell always active',
      what: 'Delivery schedule for alert digests in addition to the My x9Lab in-app feed.',
    },
  ]

  return (
    <MeDeepLabShell
      active="rules"
      kicker="My x9Lab · Deep Lab · Automation"
      title="Watchlist rules"
      subtitle="Set automated post-game monitors for fastball velocity dips, pitch-shape drift, new pitches, and MLB transactions."
      isPro={isPro}
      primaryClub={primaryClub}
      groupLabels={['Rule coverage', 'Alert activity']}
      kpis={kpis}
      actions={
        <Link href="/me#alerts-wire" className="mn-btn">
          View alerts feed
        </Link>
      }
    >
      {recentAlerts.length > 0 && (
        <section className="mn-card" aria-label="Recently fired alerts">
          <div className="mn-card-head">
            <div>
              <p className="mn-kick">Last 14 days</p>
              <h2>Recently fired alerts ({recentAlerts.length})</h2>
            </div>
          </div>
          <div style={{ display: 'grid', gap: 8 }}>
            {recentAlerts.map(a => (
              <Link
                key={a.id}
                href={a.href}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                  padding: '10px 12px',
                  borderRadius: 6,
                  border: `1px solid ${C.orangeBorder}`,
                  background: C.orangeTint,
                  textDecoration: 'none',
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <b style={{ display: 'block', fontSize: 13.5, color: C.ink }}>{a.title}</b>
                  <span style={{ fontSize: 12, color: C.body }}>{a.detail}</span>
                </div>
                <span style={{ fontSize: 11.5, fontWeight: 700, color: C.mute, flexShrink: 0 }}>{a.date}</span>
              </Link>
            ))}
          </div>
        </section>
      )}

      <section className="mn-card" aria-label="Watch rules manager">
        <WatchRulesBoard isPro={isPro} initialRules={rules} initialEmail={email ?? 'off'} loadFailed={rules === null} />
      </section>
    </MeDeepLabShell>
  )
}

function RulesFallback() {
  return (
    <div style={{ width: '100%', boxSizing: 'border-box', margin: '0 auto', padding: '24px 16px 80px', fontFamily: SANS }}>
      <div style={{ background: C.card, border: `1px solid ${C.line}`, borderTop: `5px solid ${C.orange}`, borderRadius: 6, padding: '20px 24px' }}>
        <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '.14em', textTransform: 'uppercase', color: C.orangeText }}>My x9Lab · Deep Lab</div>
        <h1 style={{ margin: '4px 0 0', fontSize: 28, fontWeight: 800, color: C.ink }}>Watchlist rules</h1>
        <div style={{ fontSize: 13, color: C.mute, marginTop: 4 }}>Loading automated rules and recent alerts…</div>
      </div>
    </div>
  )
}

export default async function WatchRulesPage() {
  const sub = await getCurrentSubscriber()
  if (!sub) redirect(signupHref('me'))

  return (
    <main style={{ minHeight: '100vh', background: C.cream, color: C.ink, fontFamily: SANS }}>
      <SiteHeader variant="page" />
      <Suspense fallback={<RulesFallback />}>
        <RulesBody sub={sub} />
      </Suspense>
    </main>
  )
}
