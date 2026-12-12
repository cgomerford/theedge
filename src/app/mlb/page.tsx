// src/app/mlb/page.tsx
//
// /mlb: the league dashboard (team-page shape: header + ?tab= tabs + sticky rail). The same LeagueLandscape body
// will serve the AAA / AA / High-A / FSL / AFL pages. Canonical is /mlb (query stripped), so the Overview tab is
// what Google indexes: it carries the H1, the three takeaways and the standings rail.
//
// Two layers (George, 2026-12-08):
//   1. The season picture, for Google and first-time readers: read from the Cloud SQL league landscape tables
//      (scripts/sync_league_landscape.py writes them nightly). No live API calls for this layer.
//   2. Today, for regulars: games, our articles and news, from the existing hub snapshot (getHubSnapshot).
// Reading ?tab= renders per request; getLeagueLandscapeCached holds the league numbers for 5 minutes per instance.
// Nothing here reads cookies or viewer state, so no Pro data can reach this HTML.

import { cache } from 'react'
import type { Metadata } from 'next'
import SiteHeader from '@/components/SiteHeader'
import { BreadcrumbSchema, DatasetSchema } from '@/components/StructuredData'
import LeagueLandscape, { availableTabs, type TabId } from '@/components/league-landscape/LeagueLandscape'
import TonightGames from '@/components/mlb-hub/TonightGames'
import XLabArticles from '@/components/mlb-hub/XLabArticles'
import LeagueNews from '@/components/mlb-hub/LeagueNews'
import KeyDates from '@/components/mlb-hub/KeyDates'
import GameCalendar, { type TeamLabel } from '@/components/league-landscape/GameCalendar'
import { getAgeView, getGameDays, getGamesOn, getLeaders, getOverlooked } from '@/lib/league-landscape/extras'
import { MLB_TEAMS } from '@/lib/teams'
import { Empty } from '@/components/team/ui'
import { getLeagueLandscapeCached } from '@/lib/league-landscape/data'
import { getHubSnapshot } from '@/lib/mlb-hub/snapshot'
import { pageMeta } from '@/lib/seo'

export const revalidate = 300

// In the winter the new calendar year has no games yet: show the last season that has data.
const loadLandscape = cache(async () => {
  const year = new Date().getFullYear()
  const now = await getLeagueLandscapeCached('mlb', year)
  if (now && now.games > 0) return now
  return getLeagueLandscapeCached('mlb', year - 1)
})

export async function generateMetadata(): Promise<Metadata> {
  const data = await loadLandscape()
  const season = data?.season ?? new Date().getFullYear()
  return pageMeta({
    title: `MLB Stats & Standings ${season}: Scoring, ABS Challenges, Velocity`,
    description:
      `The ${season} MLB season on one page: standings against run differential, runs per game since 2005, ` +
      'who wins ABS challenges and on which counts, four-seam velocity, pitch mix and a league-wide spray map. Updated daily.',
    path: '/mlb',
  })
}

type Props = { searchParams: Promise<{ tab?: string; date?: string }> }

export default async function MLBPage({ searchParams }: Props) {
  const { tab: asked, date: askedDate } = await searchParams
  const data = await loadLandscape()
  const tab: TabId = (data && availableTabs(data).some((t) => t.id === asked) ? asked : 'overview') as TabId
  const snap = await getHubSnapshot().catch((e) => {
    console.error('[MLBPage] hub snapshot failed:', e instanceof Error ? e.message : e)
    return null
  })

  // Off-season: no stale "latest games" (October results in December). Key Dates lead the rail instead.
  const offseason = snap?.season_phase === 'offseason'
  const rail = snap ? (
    <>
      {offseason && snap.key_dates.length > 0 && (
        <section className="ld-panel" aria-label="Key dates"><KeyDates items={snap.key_dates} today={snap.snapshot_date} placement="rail" /></section>
      )}
      <section className="ld-panel" aria-label="Latest articles"><XLabArticles articles={snap.articles} count={3} /></section>
      <section className="ld-panel" aria-label="Around the league"><LeagueNews news={snap.news} count={4} /></section>
    </>
  ) : null

  // Games calendar (Overview). Default day: today in season, else the last day with games.
  let calendar: React.ReactNode | null = null
  let tiles: Awaited<ReturnType<typeof getOverlooked>> = []
  let leaders: Awaited<ReturnType<typeof getLeaders>> = null
  let age: Awaited<ReturnType<typeof getAgeView>> = null
  if (data) {
    if (tab === 'overview') {
      const todayIso = snap?.snapshot_date ?? new Date().toISOString().slice(0, 10)
      const [days, t] = await Promise.all([getGameDays('mlb', data.season), getOverlooked('mlb', data.season)])
      tiles = t
      age = await getAgeView('mlb', data.season)
      const valid = (d?: string) => !!d && /^\d{4}-\d{2}-\d{2}$/.test(d)
      const live = !offseason && todayIso.startsWith(String(data.season))
      const selected = valid(askedDate) ? askedDate! : live ? todayIso : (days[days.length - 1]?.date ?? data.lastGameDate ?? todayIso)
      const finals = await getGamesOn('mlb', selected)
      const teams: Record<number, TeamLabel> = Object.fromEntries(MLB_TEAMS.map((t) => [t.id, { name: t.name, short: t.short }]))
      calendar = days.length ? (
        <GameCalendar days={days} selected={selected} games={finals} teams={teams} basePath="/mlb" linkGames
          todayIso={todayIso} today={live && snap ? <TonightGames games={snap.games} isPro={false} /> : null} />
      ) : <Empty>No games stored for {data.season} yet.</Empty>
    } else if (tab === 'leaders') {
      leaders = await getLeaders('mlb', data.season)
    }
  }

  return (
    <main style={{ minHeight: '100vh', background: '#FAF8F3', color: '#231F1B', overflowX: 'clip' }}>
      <BreadcrumbSchema items={[{ name: 'Home', path: '/' }, { name: 'MLB', path: '/mlb' }]} />
      {data && (
        <DatasetSchema
          name={`MLB ${data.season} league statistics`}
          description={`Standings, run environment, ABS challenge outcomes, pitch velocity and mix, and batted-ball locations for the ${data.season} MLB regular season.`}
          path="/mlb"
          dateModified={data.updatedAt}
          temporalCoverage={`${data.season}`}
          keywords={['MLB stats', 'MLB standings', `MLB ${data.season}`, 'ABS challenges', 'runs per game', 'pitch velocity']}
        />
      )}
      <SiteHeader variant="page" />
      {data ? (
        <LeagueLandscape data={data} tab={tab} calendar={calendar} tiles={tiles} leaders={leaders} age={age} rail={rail} heroImage="/images/sports/mlb-hero-1600.jpg" />
      ) : (
        <div style={{ maxWidth: 1800, margin: '0 auto', padding: '32px' }}>
          <h1 style={{ fontSize: 34, fontWeight: 800, margin: '0 0 12px' }}>MLB stats and standings</h1>
          <Empty>The league numbers could not be loaded right now.</Empty>
        </div>
      )}
    </main>
  )
}
