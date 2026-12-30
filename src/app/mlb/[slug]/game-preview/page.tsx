// src/app/mlb/[slug]/game-preview/page.tsx
// Standalone 8-section Editorial Game Preview page.

import { Suspense } from 'react'
import { notFound } from 'next/navigation'
import type { Metadata } from 'next'
import SiteHeader from '@/components/SiteHeader'
import MLBSubNav from '@/components/MLBSubNav'
import LiveTicker from '@/components/LiveTicker'
import ContextStrip from '@/components/nav/ContextStrip'
import BaseTrot from '@/components/BaseTrot'
import { PreviewTab } from '@/components/game-cockpit/PreviewTab'
import type { CockpitCtx } from '@/components/game-cockpit/GameTabs'
import { SportsEventSchema, BreadcrumbSchema } from '@/components/StructuredData'
import { getScheduleForDate, slugifyGame, type MLBGame } from '@/lib/mlb'
import { createAdminClient } from '@/lib/supabase'
import { getVenueInfo } from '@/lib/venues'
import { pageMeta, noindex } from '@/lib/seo'
import { parseGameSlug, gameTitle, fitDescription } from '@/lib/game-slug'

export const revalidate = 60
export const maxDuration = 15

type Props = { params: Promise<{ slug: string }> }

const MAX_W = 1760
const centered: React.CSSProperties = { maxWidth: MAX_W, width: '100%', marginInline: 'auto' }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params
  const p = parseGameSlug(slug)
  if (!p) return { title: 'Game Preview', ...noindex() }
  const title = gameTitle(p, ' game preview')
  const description = fitDescription(
    `${p.awayName} at ${p.homeName} on ${p.dateLabel}: three matchup keys, probable pitcher breakdowns, 12-count sequencing cards, lineup trends, bullpen availability, and park factors.`,
    ['Free on x9Lab.'],
  )
  return pageMeta({ title, description, path: `/mlb/${slug}/game-preview`, type: 'article' })
}

const ROUND_SHORT: Record<string, string> = {
  'World Series': 'WS',
  'League Championship Series': 'LCS',
  'Division Series': 'DS',
  'Wild Card Game': 'WC',
  'Wild Card Series': 'WC',
}

export default async function GamePreviewPage({ params }: Props) {
  const { slug } = await params
  const dateMatch = slug.match(/(\d{4}-\d{2}-\d{2})(?:-game\d+)?$/)
  if (!dateMatch) notFound()

  const supa = createAdminClient()
  const [freshGames, { data: cached }] = await Promise.all([
    getScheduleForDate(dateMatch[1]).catch(() => [] as MLBGame[]),
    supa.from('game_previews').select('raw_data').eq('slug', slug).single(),
  ])

  let game: MLBGame | null = freshGames.find(g => slugifyGame(g) === slug) ?? null
  if (!game && cached?.raw_data) game = cached.raw_data as MLBGame
  if (!game) notFound()

  const awayTeam = game.teams.away.team
  const homeTeam = game.teams.home.team
  const awayAbbr = awayTeam.abbreviation ?? 'AWAY'
  const homeAbbr = homeTeam.abbreviation ?? 'HOME'
  const venueName = game.venue?.name ?? ''
  const venueInfo = getVenueInfo(venueName)
  const isFinal = game.status?.abstractGameState === 'Final'
  const season = Number(dateMatch[1].slice(0, 4)) || new Date().getFullYear()

  const gameTimeFormatted =
    new Date(game.gameDate).toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
      timeZone: 'America/New_York',
    }) + ' ET'

  const dateLabel = new Date(`${dateMatch[1]}T12:00:00`).toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  })

  const shortDay = new Date(`${dateMatch[1]}T12:00:00`).toLocaleDateString('en-US', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  })

  const series = game.seriesDescription && game.seriesDescription !== 'Regular Season' ? game.seriesDescription : null
  const gameNo = series && game.seriesGameNumber ? game.seriesGameNumber : null
  const seriesContext = series && gameNo ? `${series} · Game ${gameNo}` : series

  const cockpitCtx: CockpitCtx = {
    gamePk: game.gamePk,
    season,
    gameDate: dateMatch[1],
    venueId: game.venue?.id ?? null,
    venueName,
    home: {
      id: homeTeam.id,
      name: homeTeam.name,
      abbr: homeAbbr,
      pitcherId: game.teams.home.probablePitcher?.id,
      pitcherName: game.teams.home.probablePitcher?.fullName,
    },
    away: {
      id: awayTeam.id,
      name: awayTeam.name,
      abbr: awayAbbr,
      pitcherId: game.teams.away.probablePitcher?.id,
      pitcherName: game.teams.away.probablePitcher?.fullName,
    },
  }

  const awayRec = game.teams.away.leagueRecord
    ? `${game.teams.away.leagueRecord.wins}-${game.teams.away.leagueRecord.losses}`
    : null
  const homeRec = game.teams.home.leagueRecord
    ? `${game.teams.home.leagueRecord.wins}-${game.teams.home.leagueRecord.losses}`
    : null
  const roofNote = venueInfo ? (venueInfo.indoor ? 'Dome / Retractable Roof' : `Open air · ${venueInfo.city}`) : null

  return (
    <>
      <SportsEventSchema
        awayTeam={awayTeam.name}
        homeTeam={homeTeam.name}
        gameDate={game.gameDate}
        venue={venueName || null}
        path={`/mlb/${slug}/game-preview`}
      />
      <BreadcrumbSchema
        items={[
          { name: 'Home', path: '/' },
          { name: 'MLB', path: '/mlb' },
          { name: `${awayTeam.name} at ${homeTeam.name}`, path: `/mlb/${slug}` },
          { name: 'Game Preview', path: `/mlb/${slug}/game-preview` },
        ]}
      />
      <SiteHeader variant="page" />
      <MLBSubNav />
      <LiveTicker />
      <ContextStrip
        left={
          <>
            <span className="x9-strip-d">
              MLB / {series ?? 'Regular season'} / {gameNo ? `Game ${gameNo} / ` : ''}
              <b>Game Preview</b> <span style={{ color: '#B5AFA2' }}>·</span> {awayAbbr} at {homeAbbr}, {shortDay}, {gameTimeFormatted}
              {venueName ? `, ${venueName}` : ''}
            </span>
            <span className="x9-strip-m">
              <b>{awayAbbr} at {homeAbbr}</b> <span style={{ color: '#B5AFA2' }}>·</span>{' '}
              {series ? `${ROUND_SHORT[series] ?? series}${gameNo ? ` G${gameNo}` : ''} · ` : ''}
              {shortDay}, {gameTimeFormatted}
            </span>
          </>
        }
        right={
          <span className="x9-strip-d">
            Also: <a href={`/mlb/${slug}/scout-report`}>Scout Report</a> · <a href={`/mlb/${slug}`}>Matchup Hub</a>
            {isFinal ? (
              <>
                {' '}
                · <a href={`/mlb/${slug}/postgame`}>Postgame</a>
              </>
            ) : null}
          </span>
        }
      />

      <div className="min-h-screen" style={{ background: 'var(--x9-cream, #FFFFFF)' }}>
        <div className="px-4 py-6" style={centered}>
          <Suspense fallback={<BaseTrot what="game preview" />}>
            <PreviewTab
              ctx={cockpitCtx}
              slug={slug}
              seriesLabel={seriesContext}
              timeLabel={gameTimeFormatted}
              dateLabel={dateLabel}
              awayRecord={awayRec}
              homeRecord={homeRec}
              roofNote={roofNote}
            />
          </Suspense>
        </div>
      </div>
    </>
  )
}
