// src/app/me/trends/page.tsx
//
// Player Trends Deep Lab inside the unified Pitching-Lab-style My x9Lab Nerve Centre shell.
// Streams immediately via React <Suspense> and reads SWR-cached game logs + Cloud SQL monthly pitch shape.
import { Suspense } from 'react'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import SiteHeader from '@/components/SiteHeader'
import MeDeepLabShell from '@/components/me/nerve/MeDeepLabShell'
import MeTrendsWorkspace from '@/components/me/nerve/MeTrendsWorkspace'
import SavedCharts from '@/components/me/SavedCharts'
import type { NerveHeaderKpi } from '@/components/me/nerve/MeNerveHeader'
import { C, SANS } from '@/components/me/ui'
import { getCurrentSubscriber, type AuthSubscriber } from '@/lib/auth'
import { getPlayerFollows } from '@/lib/follows'
import { getTrendData } from '@/lib/follows/trend-data'
import { getSeasonState } from '@/lib/mlb-home-dashboard'
import { resolvePrimaryClub } from '@/lib/me-primary-club'
import { isProViewer } from '@/lib/require-pro'
import { listSavedCharts } from '@/lib/saved-charts'
import { noindex } from '@/lib/seo'
import { signupHref } from '@/lib/site'

export const metadata = { title: 'Player trends · My x9Lab', ...noindex() }
export const dynamic = 'force-dynamic'
export const revalidate = 0

async function TrendsBody({ sub, selectedParam }: { sub: AuthSubscriber; selectedParam?: string }) {
  const [isPro, follows, seasonState, savedCharts] = await Promise.all([
    isProViewer(),
    getPlayerFollows(sub.id),
    getSeasonState(),
    listSavedCharts(sub.id),
  ])
  const inSeason = seasonState.state === 'regular' || seasonState.state === 'postseason'
  const statsSeason = !inSeason && seasonState.nextStart && seasonState.nextStart.slice(0, 4) === String(seasonState.year)
    ? seasonState.year - 1
    : seasonState.year

  const picked = follows.find(f => String(f.player_id) === selectedParam) ?? follows[0] ?? null
  const data = isPro && picked ? await getTrendData(picked.player_id, picked.player_name, statsSeason) : null
  const primaryClub = resolvePrimaryClub(sub)

  const kpis: NerveHeaderKpi[] = [
    {
      key: 'follows',
      group: 0,
      label: 'Tracked players',
      value: String(follows.length),
      sub: 'MLB and MiLB',
      what: 'Total players on your My x9Lab watchlist available in the Trend Explorer switcher.',
    },
    {
      key: 'selected',
      group: 0,
      label: 'Active level',
      value: data ? data.level : '–',
      sub: picked ? picked.player_name : 'No player selected',
      tone: data && data.level !== 'MLB' ? 'orange' : 'ink',
      what: 'Highest level with logged appearances for the selected player in this season.',
    },
    {
      key: 'games',
      group: 1,
      label: 'Games logged',
      value: data ? String(data.games.length) : '–',
      sub: `${statsSeason} season`,
      what: 'Regular and postseason appearances backing the 5, 10, and 20-game rolling curves.',
    },
    {
      key: 'shape',
      group: 1,
      label: 'Shape months',
      value: data ? String(new Set(data.shape.map(s => s.month)).size) : '–',
      sub: data?.isPitcher ? 'Pitching Lab monthly' : 'Pitchers only',
      what: 'Months with 50+ tracked pitches in Cloud SQL pitch_shape_monthly for velocity, IVB, HB, and extension.',
    },
  ]

  return (
    <MeDeepLabShell
      active="trends"
      kicker={`My x9Lab · Deep Lab · ${statsSeason}`}
      title="Player trends"
      subtitle="Rolling 5, 10, and 20-game performance against season baselines, plus monthly pitch-shape movement."
      isPro={isPro}
      primaryClub={primaryClub}
      groupLabels={['Roster selection', 'Trend sample']}
      kpis={kpis}
      actions={
        <>
          <Link href="/me/compare" className="mn-btn">
            Compare follows
          </Link>
          <Link href="/me#notebook" className="mn-btn">
            Analysis notebook
          </Link>
        </>
      }
    >
      {savedCharts && savedCharts.length > 0 && (
        <div style={{ marginBottom: 16 }}>
          <SavedCharts initial={savedCharts} />
        </div>
      )}
      <MeTrendsWorkspace
        follows={follows}
        picked={picked}
        data={data}
        statsSeason={statsSeason}
        isPro={isPro}
      />
    </MeDeepLabShell>
  )
}

function DeepLabFallback({ title }: { title: string }) {
  return (
    <div style={{ width: '100%', boxSizing: 'border-box', margin: '0 auto', padding: '24px 16px 80px', fontFamily: SANS }}>
      <div style={{ background: C.card, border: `1px solid ${C.line}`, borderTop: `5px solid ${C.orange}`, borderRadius: 6, padding: '20px 24px' }}>
        <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '.14em', textTransform: 'uppercase', color: C.orangeText }}>My x9Lab · Deep Lab</div>
        <h1 style={{ margin: '4px 0 0', fontSize: 28, fontWeight: 800, color: C.ink }}>{title}</h1>
        <div style={{ fontSize: 13, color: C.mute, marginTop: 4 }}>Loading player trajectories and pitch shape data…</div>
      </div>
    </div>
  )
}

export default async function TrendsPage({ searchParams }: { searchParams: Promise<{ p?: string }> }) {
  const [sub, sp] = await Promise.all([getCurrentSubscriber(), searchParams])
  if (!sub) redirect(signupHref('me'))

  return (
    <main style={{ minHeight: '100vh', background: C.cream, color: C.ink, fontFamily: SANS }}>
      <SiteHeader variant="page" />
      <Suspense fallback={<DeepLabFallback title="Player trends" />}>
        <TrendsBody sub={sub} selectedParam={sp.p} />
      </Suspense>
    </main>
  )
}
