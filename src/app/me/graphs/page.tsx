// src/app/me/graphs/page.tsx
//
// League & Graphs Deep Lab inside the unified Pitching-Lab-style My x9Lab Nerve Centre shell:
// PA/IP/Team slicers, league leaders, Top-5 bars, SLG vs OBP & wOBA vs xwOBA scatter charts
// highlighting followed players in orange, plus saved widgets.
import { Suspense } from 'react'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import SiteHeader from '@/components/SiteHeader'
import Dashboard from '@/components/me/dashboard/Dashboard'
import MeDeepLabShell from '@/components/me/nerve/MeDeepLabShell'
import type { NerveHeaderKpi } from '@/components/me/nerve/MeNerveHeader'
import { C, SANS, dateShort } from '@/components/me/ui'
import { getCurrentSubscriber, type AuthSubscriber } from '@/lib/auth'
import { loadMeBundle } from '@/lib/follows/me-bundle'
import { resolvePrimaryClub } from '@/lib/me-primary-club'
import { isProViewer } from '@/lib/require-pro'
import { noindex } from '@/lib/seo'
import { signupHref } from '@/lib/site'

export const metadata = { title: 'League & graphs · My x9Lab', ...noindex() }
export const dynamic = 'force-dynamic'
export const revalidate = 0

async function GraphsBody({ sub }: { sub: AuthSubscriber }) {
  const isPro = await isProViewer()
  const bundle = await loadMeBundle(sub, isPro)
  const { inSeason, statsSeason, players, teams } = bundle

  const primaryClub = resolvePrimaryClub(sub)
  const pitchers = players.filter(p => p.isPitcher).length

  const kpis: NerveHeaderKpi[] = [
    {
      key: 'highlighted',
      group: 0,
      label: 'Highlighted follows',
      value: String(players.length),
      sub: `${pitchers} P · ${Math.max(0, players.length - pitchers)} H`,
      tone: players.length > 0 ? 'orange' : 'ink',
      what: 'Followed players automatically pinned in orange across league scatter plots and leaderboards.',
    },
    {
      key: 'clubs',
      group: 0,
      label: 'Clubs tracked',
      value: String(teams.length),
      sub: teams.length > 0 ? teams.slice(0, 3).map(t => t.abbrev).join(', ') : 'All 30 MLB clubs',
      what: 'Your followed clubs available for one-tap filtering across custom scatter charts.',
    },
    {
      key: 'season',
      group: 1,
      label: 'Active dataset',
      value: String(statsSeason),
      sub: inSeason ? 'Live MLB season' : 'Completed season',
      what: 'MLB Statcast and play-by-play season feeding the custom scatter axes and Top-5 bars.',
    },
    {
      key: 'custom',
      group: 1,
      label: 'Custom axes',
      value: isPro ? 'Unlocked' : 'Starter',
      sub: isPro ? 'Full widget builder' : 'Core scatter views',
      tone: isPro ? 'good' : 'ink',
      what: 'Use Edit dashboard below to change x/y axes, minimum PA/IP thresholds, and save custom views.',
    },
  ]

  return (
    <MeDeepLabShell
      active="graphs"
      kicker={`My x9Lab · Deep Lab · ${statsSeason}`}
      title="League and graphs"
      subtitle="Slice MLB leaderboards, Top-5 bars, and Statcast scatter charts with your followed players marked in orange."
      isPro={isPro}
      primaryClub={primaryClub}
      groupLabels={['Your highlights', 'Graph controls']}
      kpis={kpis}
      actions={
        <>
          <Link href="/mlb/lab/pitch-shape" className="mn-btn">
            Pitch Shape Lab
          </Link>
          <Link href="/mlb/stats" className="mn-btn">
            MLB Leaderboards
          </Link>
        </>
      }
    >
      <section className="mn-card" aria-label="Custom Statcast dashboard">
        <Dashboard
          isPro={isPro}
          players={players.map(p => ({
            id: p.id,
            name: p.name,
            team: p.teamAbbrev,
            isPitcher: p.isPitcher,
            stats: p.stats.slice(0, 4),
            lastGame: p.lastGame ? `${dateShort(p.lastGame.date)} · ${p.lastGame.line}` : null,
            next: p.next ? `${dateShort(p.next.date)} ${p.next.label}` : null,
          }))}
          teams={teams.map(t => ({
            slug: t.slug,
            name: t.name,
            abbrev: t.abbrev,
            id: t.id,
            record: t.record,
            last: t.last?.result ?? null,
            next: t.next ? `${dateShort(t.next.date)} ${t.next.label}` : null,
          }))}
        />
      </section>
    </MeDeepLabShell>
  )
}

function GraphsFallback() {
  return (
    <div style={{ width: '100%', boxSizing: 'border-box', margin: '0 auto', padding: '24px 16px 80px', fontFamily: SANS }}>
      <div style={{ background: C.card, border: `1px solid ${C.line}`, borderTop: `5px solid ${C.orange}`, borderRadius: 6, padding: '20px 24px' }}>
        <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '.14em', textTransform: 'uppercase', color: C.orangeText }}>My x9Lab · Deep Lab</div>
        <h1 style={{ margin: '4px 0 0', fontSize: 28, fontWeight: 800, color: C.ink }}>League and graphs</h1>
        <div style={{ fontSize: 13, color: C.mute, marginTop: 4 }}>Loading Statcast leaderboards and scatter plots…</div>
      </div>
    </div>
  )
}

export default async function MeGraphsPage() {
  const sub = await getCurrentSubscriber()
  if (!sub) redirect(signupHref('me'))

  return (
    <main style={{ minHeight: '100vh', background: C.cream, color: C.ink, fontFamily: SANS }}>
      <SiteHeader variant="page" />
      <Suspense fallback={<GraphsFallback />}>
        <GraphsBody sub={sub} />
      </Suspense>
    </main>
  )
}
