// src/app/me/graphs/page.tsx
//
// League & graphs: the customisable Statcast board under My x9Lab (PA/IP/Team slicers, league leaders,
// Top-5 bars, SLG vs OBP & wOBA vs xwOBA scatter plots highlighting followed players, and saved widgets).
import { redirect } from 'next/navigation'
import SiteHeader from '@/components/SiteHeader'
import Dashboard from '@/components/me/dashboard/Dashboard'
import { MeSubpageShell } from '@/components/me/v2/MeSidebar'
import { C, SANS, dateShort } from '@/components/me/ui'
import { getCurrentSubscriber } from '@/lib/auth'
import { getPlayerFollows } from '@/lib/follows'
import { getFollowedPlayers, getFollowedTeams } from '@/lib/follows/me-data'
import { getSeasonState } from '@/lib/mlb-home-dashboard'
import { isProViewer } from '@/lib/require-pro'
import { noindex } from '@/lib/seo'
import { signupHref } from '@/lib/site'

export const metadata = { title: 'League & graphs · My x9Lab', ...noindex() }
export const dynamic = 'force-dynamic'
export const revalidate = 0

export default async function MeGraphsPage() {
  const sub = await getCurrentSubscriber()
  if (!sub) redirect(signupHref('me'))

  const [seasonState, follows, isPro] = await Promise.all([
    getSeasonState(),
    getPlayerFollows(sub.id),
    isProViewer(),
  ])
  const inSeason = seasonState.state === 'regular' || seasonState.state === 'postseason'
  const statsSeason = !inSeason && seasonState.nextStart && seasonState.nextStart.slice(0, 4) === String(seasonState.year)
    ? seasonState.year - 1
    : seasonState.year

  const [players, teams] = await Promise.all([
    getFollowedPlayers(follows, statsSeason),
    getFollowedTeams(sub.teams),
  ])

  return (
    <main style={{ minHeight: '100vh', background: C.cream, color: C.ink, fontFamily: SANS }}>
      <SiteHeader variant="page" />
      <MeSubpageShell active="graphs" isPro={isPro}>
        <div style={{ marginBottom: 16 }}>
          <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '.13em', textTransform: 'uppercase', color: '#8a8275' }}>
            My x9Lab · {statsSeason}{inSeason ? '' : ' (last season)'}
          </div>
          <h1 style={{ margin: '4px 0 6px', fontSize: 'clamp(28px, 3.6vw, 40px)', fontWeight: 800, letterSpacing: '-0.025em', lineHeight: 1.05 }}>
            League &amp; graphs
          </h1>
          <p style={{ margin: 0, fontSize: 14.5, color: '#5b5347', maxWidth: 680 }}>
            Filter league leaderboards, Top-5 bars, and Statcast scatter charts — orange dots mark players you follow. Use Edit dashboard to customise widgets and axes.
          </p>
        </div>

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
      </MeSubpageShell>
    </main>
  )
}
