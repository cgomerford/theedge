// src/app/me/fantasy/page.tsx
//
// Dedicated Fantasy Baseball HQ inside the unified Pitching-Lab-style My x9Lab Deep Labs shell.
// Reuses the shared single-key SWR `loadMeBundle` so navigating from /me -> /me/fantasy hits
// the already-warm bundle instantaneously.
import { Suspense } from 'react'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import SiteHeader from '@/components/SiteHeader'
import MeDeepLabShell from '@/components/me/nerve/MeDeepLabShell'
import MeFantasyPageWorkspace from '@/components/me/nerve/MeFantasyPageWorkspace'
import type { NerveHeaderKpi } from '@/components/me/nerve/MeNerveHeader'
import { C, SANS } from '@/components/me/ui'
import { getCurrentSubscriber, type AuthSubscriber } from '@/lib/auth'
import { loadMeBundle } from '@/lib/follows/me-bundle'
import { getTwoStartPitchers } from '@/lib/fantasy-two-start'
import { resolvePrimaryClub } from '@/lib/me-primary-club'
import { withStaleWhileRevalidate } from '@/lib/savant-cache'
import { isProViewer } from '@/lib/require-pro'
import { noindex } from '@/lib/seo'
import { signupHref } from '@/lib/site'

export const metadata = { title: 'Fantasy HQ · My x9Lab', ...noindex() }
export const dynamic = 'force-dynamic'
export const revalidate = 0

const todayIso = () => new Date().toISOString().slice(0, 10)

async function FantasyBody({ sub }: { sub: AuthSubscriber }) {
  const isPro = await isProViewer()
  const [bundle, twoStarts] = await Promise.all([
    loadMeBundle(sub, isPro),
    withStaleWhileRevalidate(
      `me:two-start:${todayIso()}`,
      60 * 60,
      24 * 60 * 60,
      () => getTwoStartPitchers().catch(() => []),
    ),
  ])

  const { inSeason, statsSeason, players, cockpit, playerTrends, regressionWatch } = bundle
  const milbCount = players.filter(p => (p.level ?? 'MLB') !== 'MLB').length
  const followedTwoStarts = twoStarts.filter(sp => players.some(p => p.id === sp.playerId)).length
  const primaryClub = resolvePrimaryClub(sub)

  const kpis: NerveHeaderKpi[] = [
    {
      key: 'roster',
      group: 0,
      label: 'Tracked roster',
      value: String(players.length),
      sub: `${players.length - milbCount} MLB · ${milbCount} MiLB`,
      what: 'Followed MLB and minor league players scored and evaluated inside your Fantasy HQ.',
    },
    {
      key: 'pace',
      group: 0,
      label: 'Heating up',
      value: String(cockpit.gauges.heating),
      sub: `${cockpit.gauges.cooling} cooling`,
      tone: cockpit.gauges.heating > 0 ? 'good' : 'ink',
      what: 'Followed players showing positive recent form moves on file.',
    },
    {
      key: 'twostart',
      group: 1,
      label: '2-start arms',
      value: String(twoStarts.length),
      sub: followedTwoStarts > 0 ? `${followedTwoStarts} on your roster` : '7-day MLB slate',
      tone: followedTwoStarts > 0 ? 'orange' : 'ink',
      what: 'Probable pitchers scheduled twice in the next 7 days, ranked by FIP, K/9, and opposing wRC+.',
    },
    {
      key: 'reg',
      group: 1,
      label: 'Process gaps',
      value: String((regressionWatch?.batters.rise.length ?? 0) + (regressionWatch?.pitchers.rise.length ?? 0)),
      sub: 'wOBA / ERA vs expected',
      what: 'Qualified MLB hitters and pitchers whose underlying contact quality leads their surface box-score results.',
    },
  ]

  return (
    <MeDeepLabShell
      active="fantasy"
      kicker={`My x9Lab · Deep Lab · ${statsSeason}`}
      title="Fantasy HQ"
      subtitle="Scoring-format points pace, underlying Statcast process vs. results, 7-day two-start rotation planning, and MiLB prospect tracking."
      isPro={isPro}
      primaryClub={primaryClub}
      groupLabels={['Your fantasy roster', 'Weekly slate and process']}
      kpis={kpis}
      actions={
        <>
          <Link href="/me/trends" className="mn-btn">
            Player trends
          </Link>
          <Link href="/me/compare" className="mn-btn">
            Compare follows
          </Link>
        </>
      }
    >
      <MeFantasyPageWorkspace
        players={players}
        members={cockpit.members}
        trends={playerTrends}
        twoStarts={twoStarts}
        regressionWatch={regressionWatch}
        inSeason={inSeason}
        isPro={isPro}
      />
    </MeDeepLabShell>
  )
}

function FantasyFallback() {
  return (
    <div style={{ width: '100%', boxSizing: 'border-box', margin: '0 auto', padding: '24px 16px 80px', fontFamily: SANS }}>
      <div style={{ background: C.card, border: `1px solid ${C.line}`, borderTop: `5px solid ${C.orange}`, borderRadius: 6, padding: '20px 24px' }}>
        <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '.14em', textTransform: 'uppercase', color: C.orangeText }}>My x9Lab · Deep Lab</div>
        <h1 style={{ margin: '4px 0 0', fontSize: 28, fontWeight: 800, color: C.ink }}>Fantasy HQ</h1>
        <div style={{ fontSize: 13, color: C.mute, marginTop: 4 }}>Loading points pace, two-start rotations, and process gaps…</div>
      </div>
    </div>
  )
}

export default async function MeFantasyPage() {
  const sub = await getCurrentSubscriber()
  if (!sub) redirect(signupHref('me'))

  return (
    <main style={{ minHeight: '100vh', background: C.cream, color: C.ink, fontFamily: SANS }}>
      <SiteHeader variant="page" />
      <Suspense fallback={<FantasyFallback />}>
        <FantasyBody sub={sub} />
      </Suspense>
    </main>
  )
}
