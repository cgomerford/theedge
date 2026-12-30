// src/app/me/compare/page.tsx
//
// Compare Follows Deep Lab inside the unified Pitching-Lab-style My x9Lab Nerve Centre shell:
// Reuses the shared single-key SWR `loadMeBundle` so navigating from /me -> /me/compare is instant.
import { Suspense } from 'react'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import SiteHeader from '@/components/SiteHeader'
import MeDeepLabShell from '@/components/me/nerve/MeDeepLabShell'
import MeCompareWorkspace from '@/components/me/nerve/MeCompareWorkspace'
import type { NerveHeaderKpi } from '@/components/me/nerve/MeNerveHeader'
import type { ToolMember } from '@/components/me/v2/ProTools'
import { C, SANS } from '@/components/me/ui'
import { getCurrentSubscriber, type AuthSubscriber } from '@/lib/auth'
import { loadMeBundle } from '@/lib/follows/me-bundle'
import { resolvePrimaryClub } from '@/lib/me-primary-club'
import { isProViewer } from '@/lib/require-pro'
import { noindex } from '@/lib/seo'
import { signupHref } from '@/lib/site'

export const metadata = { title: 'Compare follows · My x9Lab', ...noindex() }
export const dynamic = 'force-dynamic'
export const revalidate = 0

async function CompareBody({ sub }: { sub: AuthSubscriber }) {
  const isPro = await isProViewer()
  const { inSeason, statsSeason, players, cockpit, shapes } = await loadMeBundle(sub, isPro)

  const pitchers = players.filter(p => p.isPitcher)
  const tools: ToolMember[] = isPro
    ? cockpit.members.map(m => ({
        id: m.id,
        name: m.name,
        pct: m.pct.map(r => ({ label: r.label, pct: r.pct })),
        signal: m.signal
          ? { metric: m.signal.metric, direction: m.signal.signal, trend: m.signal.trend, games: m.signal.games, date: m.signal.date }
          : null,
      }))
    : []

  const qualified30 = players.filter(p => p.change.n > 0 && p.change.rows).length
  const primaryClub = resolvePrimaryClub(sub)

  const kpis: NerveHeaderKpi[] = [
    {
      key: 'pool',
      group: 0,
      label: 'Followed pool',
      value: String(players.length),
      sub: `${pitchers.length} P · ${Math.max(0, players.length - pitchers.length)} H`,
      what: 'Followed MLB and minor league players loaded into the side-by-side comparison workspace.',
    },
    {
      key: 'pct',
      group: 0,
      label: 'Percentile ready',
      value: isPro ? String(tools.filter(t => t.pct.length > 0).length) : 'Pro',
      sub: isPro ? 'Qualified MLB' : 'Unlock full tracks',
      tone: isPro ? 'ink' : 'orange',
      what: 'Followed players meeting minimum PA/BF sample thresholds for MLB Savant percentile comparison.',
    },
    {
      key: 'shapes',
      group: 1,
      label: 'Shape profiles',
      value: String(shapes.length),
      sub: 'Pitchers tracked',
      what: 'Followed pitchers with last-outing velocity, IVB, HB, arm angle, and release extension available to compare.',
    },
    {
      key: 'window',
      group: 1,
      label: '30-day splits',
      value: String(qualified30),
      sub: inSeason ? 'Qualified windows' : `${statsSeason} season`,
      what: 'Players meeting minimum plate appearances or batters faced in the last 30 days to compare against full-season rates.',
    },
  ]

  return (
    <MeDeepLabShell
      active="compare"
      kicker={`My x9Lab · Deep Lab · ${statsSeason}`}
      title="Compare follows"
      subtitle="Line up two to four followed players across MLB percentiles, season stat ledgers, pitch shape, and 30-day deltas."
      isPro={isPro}
      primaryClub={primaryClub}
      groupLabels={['Comparison pool', 'Available lenses']}
      kpis={kpis}
      actions={
        <>
          <Link href="/me/fantasy" className="mn-btn">
            Fantasy HQ
          </Link>
          <Link href="/me/trends" className="mn-btn">
            Player trends
          </Link>
        </>
      }
    >
      <MeCompareWorkspace
        players={players}
        tools={tools}
        shapes={shapes}
        statsSeason={statsSeason}
        inSeason={inSeason}
        isPro={isPro}
      />
    </MeDeepLabShell>
  )
}

function CompareFallback() {
  return (
    <div style={{ width: '100%', boxSizing: 'border-box', margin: '0 auto', padding: '24px 16px 80px', fontFamily: SANS }}>
      <div style={{ background: C.card, border: `1px solid ${C.line}`, borderTop: `5px solid ${C.orange}`, borderRadius: 6, padding: '20px 24px' }}>
        <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '.14em', textTransform: 'uppercase', color: C.orangeText }}>My x9Lab · Deep Lab</div>
        <h1 style={{ margin: '4px 0 0', fontSize: 28, fontWeight: 800, color: C.ink }}>Compare follows</h1>
        <div style={{ fontSize: 13, color: C.mute, marginTop: 4 }}>Loading percentile tracks, season lines, and pitch-shape baselines…</div>
      </div>
    </div>
  )
}

export default async function MeComparePage() {
  const sub = await getCurrentSubscriber()
  if (!sub) redirect(signupHref('me'))

  return (
    <main style={{ minHeight: '100vh', background: C.cream, color: C.ink, fontFamily: SANS }}>
      <SiteHeader variant="page" />
      <Suspense fallback={<CompareFallback />}>
        <CompareBody sub={sub} />
      </Suspense>
    </main>
  )
}
