// src/app/mlb/teams/[slug]/page.tsx
//
// Original x9Lab club page layout (1800px wide, matching SiteHeader and MLBSubNav):
// full-width Club Command Header with real ballpark backdrop + integrated 9-tab rail
// above a 2-column asymmetric workspace (leaders, circular-dot unit percentiles,
// transactions, MiLB affiliates on left; My x9Lab CTA, staff pitch mix, next game,
// and club articles on right). Server-rendered with NO session read (static/ISR).
import { labPath, playerPath } from '@/lib/player-slug'
import { Suspense } from 'react'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import type { Metadata } from 'next'
import SiteHeader from '@/components/SiteHeader'
import Tabs from '@/components/ui/Tabs'
import FollowIsland from '@/components/signup/FollowIsland'
import TeamArticles from '@/components/TeamArticles'
import SeasonSection from '@/components/team/SeasonSection'
import IdentitySection from '@/components/team/IdentitySection'
import StaffSection from '@/components/team/StaffSection'
import OffenseSection from '@/components/team/OffenseSection'
import DefenseRunningSection from '@/components/team/DefenseRunningSection'
import RosterSection from '@/components/team/RosterSection'
import ContractsSection from '@/components/team/ContractsSection'
import { ScheduleSection, NewsSection } from '@/components/team/ScheduleNewsSection'
import { TEAM_CSS } from '@/components/team/TeamPage'
import {
  AffiliateLogo,
  TeamBottomConversionCard,
  TeamRailConversionCard,
  TeamSwitcher,
} from '@/components/team/TeamSaasIslands'
import StaffPitchMixCard from '@/components/team/StaffPitchMixCard'
import TeamTabStage from '@/components/team/TeamTabStage'
import TeamXExportCard from '@/components/team/TeamXExportCard'
import { getTeamProfile, type RadarAxis } from '@/lib/team-profile'
import { getTeamPitchingSplits } from '@/lib/team-profile/pitching-splits'
import { getTeamOffenseLab } from '@/lib/team-profile/offense-lab'
import { getTeamDefenseLab } from '@/lib/team-profile/defense-lab'
import { getContracts } from '@/lib/front-office/team'
import { getMLBTeamNextGame, getMLBTeamNews } from '@/lib/mlb-homepage'
import { getTeamComposition } from '@/lib/team-composition'
import { getTeamTransactions, type TeamTransaction } from '@/lib/team-transactions'
import { getTeamUpcomingSchedule } from '@/lib/team-schedule'
import { getAffiliateStandouts } from '@/lib/team-minors'
import { affiliatesForOrg } from '@/lib/milb-teams'
import PendingBlock from '@/components/data/PendingBlock'
import { Headshot } from '@/components/home/Logo'
import { findTeamBySlug, teamIdBySlug } from '@/lib/teams'
import { getTeamBits } from '@/lib/team-page'
import { mlb } from '@/lib/mlb-cockpit.server-fetch-allowed'
import { teamLogoUrl } from '@/lib/mlb'
import { pageMeta, noindex } from '@/lib/seo'
import { fitDescription } from '@/lib/game-slug'
import { latestMlbSeason } from '@/lib/pitch-shape/season'
import Breadcrumbs from '@/components/Breadcrumbs'
import { SportsTeamSchema, BreadcrumbSchema } from '@/components/StructuredData'

export const revalidate = 300

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ tab?: string }> }

const TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'season', label: 'Season' },
  { id: 'identity', label: 'Identity' },
  { id: 'pitching', label: 'Pitching' },
  { id: 'offense', label: 'Offense' },
  { id: 'defense', label: 'Defense & running' },
  { id: 'roster', label: 'Roster' },
  { id: 'contracts', label: 'Contracts' },
  { id: 'schedule', label: "What's next" },
  { id: 'news', label: 'News' },
]
const TAB_IDS = TABS.map(t => t.id)

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params
  const team = findTeamBySlug(slug)
  if (!team) return { title: 'Team not found', ...noindex() }
  const season = await latestMlbSeason()   // the active data season (a calendar year would say the new year in January, before any of its data exists)
  const description = fitDescription(
    `${team.name} ${season}: MLB percentile rankings, record, run differential, batting and pitching leaders, transactions, MiLB affiliates, park index, and staff pitch mix.`,
    ['Free account.'],
  )
  return pageMeta({ title: `${team.name} ${season}`, description, path: `/mlb/teams/${slug}`, image: { path: `/mlb/teams/${slug}/opengraph-image`, alt: `${team.name} on x9Lab` } })
}

const CREAM = '#FAF8F3'
const SURFACE = '#FFFFFF'
const SAND = '#F3EFE6'
const LINE = '#E7E2D8'
const INK = '#231F1B'
const BODY = '#5B5347'
const MUTE = '#7B7266'
const ORANGE = '#FF5722'
const ORANGE_TEXT = '#C83B0E'
const ORANGE_TINT = '#FFF2EC'
const ORANGE_BORDER = '#FFD4C2'
const COOL_BLUE = '#3F7CC4'
const MID_STONE = '#B5AC9D'

const num: React.CSSProperties = { fontVariantNumeric: 'tabular-nums' }
const ord = (n: number) => {
  const s = ['th', 'st', 'nd', 'rd']
  const v = n % 100
  return `${n}${s[(v - 20) % 10] || s[v] || s[0]}`
}
const ops3 = (v: number) => v.toFixed(3).replace(/^0/, '')
const barTone = (pct: number) => (pct >= 67 ? ORANGE : pct >= 34 ? MID_STONE : COOL_BLUE)

function txBadgeStyle(cat: TeamTransaction['category']): { bg: string; fg: string; label: string } {
  if (cat === 'IL') return { bg: '#FBEAE4', fg: '#9E3119', label: 'IL' }
  if (cat === 'CALLUP' || cat === 'ACTIVATION' || cat === 'SIGNING') return { bg: '#E3F4EC', fg: '#137959', label: cat === 'CALLUP' ? 'Call-up' : cat === 'ACTIVATION' ? 'Active' : 'Signed' }
  if (cat === 'TRADE') return { bg: ORANGE_TINT, fg: ORANGE_TEXT, label: 'Trade' }
  if (cat === 'OPTION') return { bg: SAND, fg: BODY, label: 'Option' }
  return { bg: SAND, fg: BODY, label: cat }
}

async function TeamTab({
  tab,
  team,
  mlbId,
  slug,
  season,
}: {
  tab: string
  team: NonNullable<ReturnType<typeof findTeamBySlug>>
  mlbId: number
  slug: string
  season: number
}) {
  const todayET = new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' })
  // No session on this page: Pro-only expand panels render nothing, and the pitch-quality gate shows the signed-out row.
  const isPro = false
  if (tab === 'schedule') {
    const [nextGame, schedule] = await Promise.all([getMLBTeamNextGame(mlbId), getTeamUpcomingSchedule(mlbId)])
    return <ScheduleSection nextGame={nextGame} schedule={schedule} />
  }
  if (tab === 'news') {
    const news = await getMLBTeamNews(slug, team.name)
    return <NewsSection team={team} news={news} articlesSlot={<TeamArticles teamCode={team.abbrev} />} />
  }
  const profile = await getTeamProfile(mlbId, season, todayET)
  if (!profile) return <PendingBlock label="Team profile (the league tables did not load)" />
  if (tab === 'season') {
    const nextGame = await getMLBTeamNextGame(mlbId)
    return <SeasonSection team={team} profile={profile} isPro={isPro} nextGame={nextGame} />
  }
  if (tab === 'identity') {
    const rosterIds = [
      ...(profile.roster?.hitters ?? []).map(h => h.id),
      ...(profile.roster?.pitchers ?? []).map(x => x.id),
    ]
    const contracts = await getContracts(rosterIds, season).catch(() => [])
    return <IdentitySection team={team} profile={profile} isPro={isPro} contracts={contracts} />
  }
  if (tab === 'pitching') {
    const pitchingSplits = await getTeamPitchingSplits(mlbId, season)
    return <StaffSection team={team} profile={profile} season={season} isPro={isPro} viewerTier="anon" pitchingSplits={pitchingSplits} />
  }
  if (tab === 'offense') {
    const offenseLab = await getTeamOffenseLab(mlbId, season, profile.roster?.hitters ?? [])
    return <OffenseSection team={team} profile={profile} isPro={isPro} season={season} offenseLab={offenseLab} />
  }
  if (tab === 'defense') {
    const defenseLab = await getTeamDefenseLab(
      mlbId,
      season,
      profile.roster?.hitters ?? [],
      profile.roster?.pitchers ?? [],
    )
    return (
      <DefenseRunningSection
        team={team}
        profile={profile}
        todayET={todayET}
        isPro={isPro}
        season={season}
        defenseLab={defenseLab}
      />
    )
  }
  if (tab === 'contracts') {
    const rosterIds = [
      ...(profile.roster?.hitters ?? []).map(h => h.id),
      ...(profile.roster?.pitchers ?? []).map(x => x.id),
    ]
    const contracts = await getContracts(rosterIds, season).catch(() => [])
    return <ContractsSection team={team} profile={profile} season={season} contracts={contracts} />
  }
  if (tab === 'roster') {
    const [composition, transactions, minors] = await Promise.all([
      getTeamComposition(mlbId),
      getTeamTransactions(mlbId, 30),
      getAffiliateStandouts(mlbId, season),
    ])
    const roster40Ids = (composition?.players ?? []).map(x => x.id)
    const fallbackIds = [
      ...(profile.roster?.hitters ?? []).map(h => h.id),
      ...(profile.roster?.pitchers ?? []).map(x => x.id),
    ]
    const contractIds = Array.from(new Set([...roster40Ids, ...fallbackIds]))
    const contracts = await getContracts(contractIds, season).catch(() => [])
    return (
      <RosterSection
        team={team}
        profile={profile}
        isPro={isPro}
        composition={composition}
        ilList={transactions.filter(t => t.category === 'IL')}
        moves={transactions.filter(t => t.category !== 'IL')}
        minors={minors}
        contracts={contracts}
        season={season}
      />
    )
  }
  return null
}

function UnitPercentileCard({
  title,
  axes,
  href,
  linkLabel,
}: {
  title: string
  axes: RadarAxis[]
  href: string
  linkLabel: string
}) {
  return (
    <div className="tm-unit-card">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 14 }}>
        <h3 style={{ margin: 0, fontSize: 15, fontWeight: 800, color: INK }}>{title}</h3>
        <Link href={href} style={{ fontSize: 12.5, fontWeight: 800, color: ORANGE_TEXT, textDecoration: 'none' }}>
          {linkLabel} →
        </Link>
      </div>
      <div style={{ display: 'grid', gap: 11 }}>
        {axes.map(axis => {
          const pct = Math.max(8, Math.min(100, axis.pct))
          const tone = barTone(axis.pct)
          return (
            <div key={axis.label} className="tm-pct-row" style={num}>
              <span
                style={{
                  fontSize: 12.5,
                  fontWeight: 700,
                  color: BODY,
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {axis.label}
              </span>
              <div className="tm-pct-track">
                <div className="tm-pct-fill" style={{ width: `${pct}%`, background: tone }}>
                  <span className="tm-pct-dot" style={{ background: tone }}>
                    {axis.pct}
                  </span>
                </div>
              </div>
              <span style={{ fontSize: 12.5, fontWeight: 800, color: INK, textAlign: 'right' }}>
                {axis.display}
              </span>
            </div>
          )
        })}
      </div>
    </div>
  )
}

export default async function TeamRoute({ params, searchParams }: Props) {
  const { slug } = await params
  const { tab: asked } = await searchParams
  const tab = TABS.some(t => t.id === asked) ? (asked as string) : 'overview'
  const team = findTeamBySlug(slug)
  if (!team) notFound()
  const mlbId = teamIdBySlug(slug)
  if (!mlbId) notFound()
  const season = new Date().getFullYear()

  const venueId = (await mlb<{ teams?: { venue?: { id?: number } }[] }>(`/teams/${mlbId}`, 86400))?.teams?.[0]?.venue?.id ?? null
  const todayET = new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' })
  const [b, profile, recentMoves] = await Promise.all([
    getTeamBits(mlbId, season, venueId),
    getTeamProfile(mlbId, season, todayET),
    getTeamTransactions(mlbId, 90).catch(() => [] as TeamTransaction[]),
  ])
  const r = b.record
  const diff = r ? `${r.diff > 0 ? '+' : r.diff < 0 ? '−' : ''}${Math.abs(r.diff)}` : ''
  const divText = r ? `${ord(r.divRank)} in the ${r.division}` : ''
  const affiliates = affiliatesForOrg(mlbId)

  // Three plain sentences from this season's numbers, only once the club has played 10 games.
  const sentences: string[] = r && r.games >= 10
    ? [
        `The ${team.short} are ${r.w}-${r.l}, ${divText}${r.divRank > 1 && r.gb && r.gb !== '-' ? `, ${r.gb} games back` : ''}.`,
        `They have scored ${(r.rs / r.games).toFixed(2)} runs a game and allowed ${(r.ra / r.games).toFixed(2)}, a run differential of ${diff} (n = ${r.games} games).`,
        r.lastTen ? `They are ${r.lastTen} over their last 10${r.home && r.road ? `, ${r.home} at home and ${r.road} on the road` : ''}.` : '',
      ].filter(Boolean)
    : []

  const when = b.next
    ? new Date(b.next.whenUtc).toLocaleString('en-US', {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        hour: 'numeric',
        minute: '2-digit',
        timeZone: 'America/New_York',
      }) + ' ET'
    : ''

  const oaaMetric = profile?.ranks.defense.find(m => m.key === 'oaa') ?? null
  const radarAxes = profile?.radar ?? []
  const offenseAxes = radarAxes.filter(a => a.group === 'Offense')
  const pitchingAxes = radarAxes.filter(a => a.group === 'Pitching')
  const defenseAxes = radarAxes.filter(a => a.group === 'Defense')

  const th: React.CSSProperties = {
    padding: '10px 10px',
    textAlign: 'right',
    fontSize: 11.5,
    fontWeight: 800,
    letterSpacing: '0.06em',
    textTransform: 'uppercase',
    color: MUTE,
    whiteSpace: 'nowrap',
  }

  // one list feeds both the BreadcrumbList JSON-LD and the visible trail, so they cannot disagree
  const crumbs = [{ name: 'Home', path: '/' }, { name: 'MLB', path: '/mlb' }, { name: team.name, path: `/mlb/teams/${slug}` }]
  return (
    <div style={{ minHeight: '100vh', background: CREAM, color: INK, overflowX: 'clip' }}>
      <SportsTeamSchema name={team.name} path={`/mlb/teams/${slug}`} />
      <BreadcrumbSchema items={crumbs} />
      <SiteHeader variant="page" />
      <Breadcrumbs items={crumbs} />

      <main className="tm-shell" id="main-content">
        <style>{`
          .tm-shell {
            max-width: 1800px;
            width: 100%;
            box-sizing: border-box;
            margin: 0 auto;
            padding: 20px 16px 88px;
            overflow-x: clip;
            font-family: var(--font-redhat), system-ui, sans-serif;
            font-variant-numeric: tabular-nums;
          }
          .tm-header-card {
            background: ${SURFACE};
            border: 1px solid ${LINE};
            border-radius: 12px;
            box-shadow: 0 8px 28px rgba(92, 68, 42, 0.06);
            overflow: hidden;
          }
          .tm-header-stage {
            position: relative;
            overflow: hidden;
          }
          .tm-ballpark-bg {
            position: absolute;
            inset: 0;
            width: 100%;
            height: 100%;
            object-fit: cover;
            object-position: center 48%;
            pointer-events: none;
          }
          .tm-ballpark-wash {
            position: absolute;
            inset: 0;
            background: linear-gradient(
              95deg,
              rgba(250, 248, 243, 0.94) 0%,
              rgba(250, 248, 243, 0.84) 46%,
              rgba(250, 248, 243, 0.66) 100%
            );
            pointer-events: none;
          }
          .tm-header-top {
            position: relative;
            z-index: 1;
            padding: 24px 20px 22px;
            display: flex;
            flex-direction: column;
            gap: 20px;
          }
          .tm-id-row {
            display: flex;
            flex-wrap: wrap;
            align-items: center;
            justify-content: space-between;
            gap: 16px 24px;
          }
          .tm-kpi-strip {
            display: grid;
            grid-template-columns: repeat(2, minmax(0, 1fr));
            gap: 10px;
          }
          .tm-kpi-tile {
            background: rgba(255, 255, 255, 0.91);
            backdrop-filter: blur(6px);
            border: 1px solid rgba(231, 226, 216, 0.95);
            border-radius: 8px;
            padding: 11px 14px;
          }
          .tm-header-tabs {
            padding: 0 20px;
            border-top: 1px solid ${LINE};
            background: ${SURFACE};
          }
          .tm-header-tabs .x9-tabs {
            background: ${SURFACE};
            border-bottom: 0;
          }

          /* Original x9Lab 2-column asymmetric desk */
          .tm-desk {
            margin-top: 22px;
            display: grid;
            grid-template-columns: minmax(0, 1fr);
            gap: 22px;
            align-items: start;
            width: 100%;
            min-width: 0;
          }
          .tm-desk > *,
          .tm-main > *,
          .tm-rail > * {
            min-width: 0;
            max-width: 100%;
          }
          .tm-main {
            display: grid;
            grid-template-columns: minmax(0, 1fr);
            gap: 22px;
            min-width: 0;
            max-width: 100%;
          }
          .tm-rail {
            display: grid;
            grid-template-columns: minmax(0, 1fr);
            gap: 18px;
            min-width: 0;
            max-width: 100%;
          }
          .tm-panel {
            background: ${SURFACE};
            border: 1px solid ${LINE};
            border-radius: 12px;
            padding: 22px;
            min-width: 0;
            max-width: 100%;
            box-sizing: border-box;
            box-shadow: 0 8px 26px rgba(92, 68, 42, 0.045);
            min-width: 0;
          }
          .tm-two {
            display: grid;
            grid-template-columns: 1fr;
            gap: 20px;
          }
          .tm-units {
            display: grid;
            grid-template-columns: 1fr;
            gap: 16px;
            margin-top: 16px;
          }
          .tm-unit-card {
            background: ${CREAM};
            border: 1px solid ${LINE};
            border-radius: 10px;
            padding: 18px;
            min-width: 0;
          }
          .tm-pct-row {
            display: grid;
            grid-template-columns: 82px minmax(0, 1fr) 44px;
            align-items: center;
            gap: 9px;
          }
          .tm-pct-track {
            position: relative;
            height: 17px;
            border-radius: 999px;
            background: ${SAND};
            overflow: visible;
          }
          .tm-pct-fill {
            height: 100%;
            border-radius: 999px;
            position: relative;
            min-width: 22px;
          }
          .tm-pct-dot {
            position: absolute;
            right: -1px;
            top: 50%;
            transform: translateY(-50%);
            width: 21px;
            height: 21px;
            border-radius: 50%;
            border: 2px solid ${SURFACE};
            color: #FFFFFF;
            font-size: 10px;
            font-weight: 800;
            display: flex;
            align-items: center;
            justify-content: center;
            box-shadow: 0 1px 4px rgba(35, 31, 27, 0.16);
          }
          .tm-leader-card {
            background: ${SURFACE};
            border: 1px solid ${LINE};
            border-radius: 12px;
            box-shadow: 0 8px 24px rgba(92, 68, 42, 0.04);
            overflow: hidden;
            min-width: 0;
          }
          .tm-leader-head {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 10px;
            padding: 14px 18px;
            background: ${CREAM};
            border-bottom: 1px solid ${LINE};
          }
          .tm-lab-pill {
            display: inline-flex;
            align-items: center;
            padding: 4px 9px;
            border-radius: 6px;
            background: ${ORANGE_TINT};
            color: ${ORANGE_TEXT};
            font-size: 12px;
            font-weight: 800;
            text-decoration: none;
            white-space: nowrap;
            transition: background-color 140ms ease, color 140ms ease;
          }
          .tm-lab-pill:hover {
            background: ${ORANGE};
            color: #FFFFFF;
          }
          .tm-aff-link {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 12px;
            padding: 12px 14px;
            border-radius: 10px;
            background: ${CREAM};
            border: 1px solid ${LINE};
            text-decoration: none;
            color: ${INK};
            transition: border-color 150ms ease, transform 150ms ease;
          }
          .tm-aff-link:hover {
            border-color: ${ORANGE};
            transform: translateY(-1px);
          }
          @media (min-width: 640px) {
            .tm-shell { padding: 24px 24px 90px; }
            .tm-header-top { padding: 28px 28px 24px; }
            .tm-header-tabs { padding: 0 28px; }
            .tm-kpi-strip { grid-template-columns: repeat(3, minmax(0, 1fr)); }
          }
          @media (min-width: 1024px) {
            .tm-shell { padding: 24px 32px 96px; }
            .tm-kpi-strip { grid-template-columns: repeat(5, minmax(0, 1fr)); }
            .tm-two { grid-template-columns: repeat(2, minmax(0, 1fr)); }
            .tm-units { grid-template-columns: repeat(3, minmax(0, 1fr)); }
          }
          @media (min-width: 1180px) {
            .tm-desk { grid-template-columns: minmax(0, 1fr) 370px; gap: 24px; }
            .tm-rail { position: sticky; top: 76px; }
          }
        `}</style>
        <style dangerouslySetInnerHTML={{ __html: TEAM_CSS }} />

        {/* FULL-WIDTH CLUB COMMAND HEADER WITH REAL BALLPARK PHOTO */}
        <header className="tm-header-card">
          <div style={{ height: 5, background: team.primary_color }} aria-hidden="true" />
          <div className="tm-header-stage">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={`/images/ballparks/${slug}.jpg`}
              alt=""
              aria-hidden="true"
              className="tm-ballpark-bg"
            />
            <div className="tm-ballpark-wash" aria-hidden="true" />

            <div className="tm-header-top">
              <div className="tm-id-row">
                <div style={{ display: 'flex', alignItems: 'center', gap: 16, minWidth: 0 }}>
                  <div
                    style={{
                      width: 64,
                      height: 64,
                      borderRadius: '50%',
                      background: SURFACE,
                      border: `1px solid ${LINE}`,
                      boxShadow: '0 4px 14px rgba(35, 31, 27, 0.08)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      padding: 10,
                      flexShrink: 0,
                    }}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={teamLogoUrl(mlbId)}
                      alt={team.name}
                      width={44}
                      height={44}
                      style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                    />
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <span style={{ fontSize: 12, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: ORANGE_TEXT }}>
                        {team.league} {team.division} · {season}
                      </span>
                      {r && (
                        <span style={{ fontSize: 12.5, fontWeight: 700, color: BODY }}>
                          · {ord(r.divRank)} in division{r.divRank > 1 && r.gb && r.gb !== '-' ? ` (${r.gb} GB)` : ''}
                        </span>
                      )}
                    </div>
                    <h1
                      style={{
                        margin: '3px 0 0',
                        fontSize: 'clamp(28px, 3.2vw, 44px)',
                        fontWeight: 800,
                        letterSpacing: '-0.025em',
                        lineHeight: 1.05,
                        color: INK,
                      }}
                    >
                      {team.name}
                    </h1>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                  <TeamSwitcher currentSlug={slug} />
                  <FollowIsland kind="team" refId={slug} name={team.name} />
                </div>
              </div>

              {/* Full-width horizontal KPI strip */}
              <div className="tm-kpi-strip" style={num}>
                <div className="tm-kpi-tile">
                  <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase', color: MUTE }}>
                    Record
                  </div>
                  <div style={{ fontSize: 24, fontWeight: 800, color: INK, marginTop: 2 }}>
                    {r ? `${r.w}-${r.l}` : '—'}
                  </div>
                  <div style={{ fontSize: 12, color: MUTE }}>
                    {r && r.home && r.road ? `Home ${r.home} · Road ${r.road}` : 'Season record'}
                  </div>
                </div>

                <div className="tm-kpi-tile">
                  <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase', color: MUTE }}>
                    Run Differential
                  </div>
                  <div
                    style={{
                      fontSize: 24,
                      fontWeight: 800,
                      color: r && r.diff > 0 ? ORANGE_TEXT : r && r.diff < 0 ? COOL_BLUE : INK,
                      marginTop: 2,
                    }}
                  >
                    {r ? diff : '—'}
                  </div>
                  <div style={{ fontSize: 12, color: MUTE }}>
                    {r && r.games > 0 ? `${(r.rs / r.games).toFixed(2)} RS/G · ${(r.ra / r.games).toFixed(2)} RA/G` : 'Scoring margin'}
                  </div>
                </div>

                <div className="tm-kpi-tile">
                  <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase', color: MUTE }}>
                    Last 10
                  </div>
                  <div style={{ fontSize: 24, fontWeight: 800, color: INK, marginTop: 2 }}>
                    {r?.lastTen ?? '—'}
                  </div>
                  <div style={{ fontSize: 12, color: MUTE }}>
                    {r ? `${r.games} games played` : 'Recent stretch'}
                  </div>
                </div>

                <div className="tm-kpi-tile">
                  <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase', color: MUTE }}>
                    Park Index
                  </div>
                  <div style={{ fontSize: 24, fontWeight: 800, color: INK, marginTop: 2 }}>
                    {b.park ? b.park.index : '—'}
                  </div>
                  <div style={{ fontSize: 12, color: MUTE }}>
                    {b.park ? `${b.park.homeGames} home · 100 avg` : 'Park environment'}
                  </div>
                </div>

                <div className="tm-kpi-tile">
                  <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase', color: MUTE }}>
                    Team Defense
                  </div>
                  <div style={{ fontSize: 24, fontWeight: 800, color: INK, marginTop: 2 }}>
                    {oaaMetric ? `${oaaMetric.display} OAA` : '—'}
                  </div>
                  <div style={{ fontSize: 12, color: MUTE }}>
                    {oaaMetric?.rank ? `${ord(oaaMetric.rank)} of ${oaaMetric.of} MLB clubs` : 'Outs above avg'}
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="tm-header-tabs">
            <Suspense fallback={<div style={{ height: 46 }} />}>
              <Tabs label="Team sections" defaultTab="overview" sticky={false} tabs={TABS} />
            </Suspense>
          </div>
        </header>

        {/* WORKSPACE BODY: persistent right rail across all tabs; left column cross-slides */}
        <div className="tm-desk tp-root">
          <TeamTabStage activeTab={tab} tabOrder={TAB_IDS}>
            {tab === 'overview' ? (
              <div className="tm-main">
              {sentences.length > 0 && (
                <section
                  aria-label="Season snapshot"
                  style={{
                    background: SURFACE,
                    border: `1px solid ${LINE}`,
                    borderLeft: `4px solid ${ORANGE}`,
                    borderRadius: 12,
                    padding: '18px 22px',
                    boxShadow: '0 6px 20px rgba(92, 68, 42, 0.04)',
                  }}
                >
                  <div style={{ fontSize: 11.5, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: ORANGE_TEXT, marginBottom: 6 }}>
                    Three things to know
                  </div>
                  <ul style={{ margin: 0, paddingLeft: 18, fontSize: 15.5, lineHeight: 1.65, color: INK }}>
                    {sentences.map(t => (
                      <li key={t}>{t}</li>
                    ))}
                  </ul>
                </section>
              )}

              {/* Batting & Pitching Leaders */}
              <section className="tm-two" aria-label="Club leaders">
                <div className="tm-leader-card">
                  <div className="tm-leader-head">
                    <div>
                      <h2 style={{ margin: 0, fontSize: 17, fontWeight: 800, color: INK }}>Batting leaders</h2>
                      <div style={{ fontSize: 12, color: MUTE }}>Ranked by OPS · Min 50 PA</div>
                    </div>
                    <Link
                      href={`/mlb/teams/${slug}?tab=offense`}
                      style={{ fontSize: 13, fontWeight: 800, color: ORANGE_TEXT, textDecoration: 'none' }}
                    >
                      Full offense →
                    </Link>
                  </div>
                  {b.batters.length === 0 ? (
                    <div style={{ padding: 18 }}>
                      <PendingBlock label="Batting leaders" />
                    </div>
                  ) : (
                    <div style={{ overflowX: 'auto' }}>
                      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14.5, ...num }}>
                        <thead>
                          <tr>
                            <th style={{ ...th, textAlign: 'left', paddingLeft: 18 }}>Player</th>
                            <th style={th}>OPS</th>
                            <th style={th}>HR</th>
                            <th style={th}>PA</th>
                            <th style={{ ...th, paddingRight: 16 }}>Lab</th>
                          </tr>
                        </thead>
                        <tbody>
                          {b.batters.map(p => (
                            <tr key={p.id} style={{ borderTop: `1px solid ${LINE}`, textAlign: 'right' }}>
                              <td style={{ textAlign: 'left', padding: '10px 10px 10px 18px', whiteSpace: 'nowrap' }}>
                                <Link
                                  href={labPath('batting', p.id, p.name)}
                                  style={{ display: 'inline-flex', alignItems: 'center', gap: 10, color: INK, textDecoration: 'none' }}
                                >
                                  <Headshot id={p.id} name={p.name} size={34} />
                                  <b style={{ fontWeight: 800 }}>{p.name}</b>
                                </Link>
                              </td>
                              <td style={{ padding: '10px 10px', fontWeight: 800, color: INK }}>{ops3(p.ops)}</td>
                              <td style={{ padding: '10px 10px', color: BODY }}>{p.hr}</td>
                              <td style={{ padding: '10px 10px', color: MUTE }}>{p.pa}</td>
                              <td style={{ padding: '10px 14px 10px 6px' }}>
                                <Link href={labPath('batting', p.id, p.name)} className="tm-lab-pill">
                                  Lab →
                                </Link>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                <div className="tm-leader-card">
                  <div className="tm-leader-head">
                    <div>
                      <h2 style={{ margin: 0, fontSize: 17, fontWeight: 800, color: INK }}>Pitching leaders</h2>
                      <div style={{ fontSize: 12, color: MUTE }}>Ranked by ERA · Min 50 BF</div>
                    </div>
                    <Link
                      href={`/mlb/teams/${slug}?tab=pitching`}
                      style={{ fontSize: 13, fontWeight: 800, color: ORANGE_TEXT, textDecoration: 'none' }}
                    >
                      Full staff →
                    </Link>
                  </div>
                  {b.pitchers.length === 0 ? (
                    <div style={{ padding: 18 }}>
                      <PendingBlock label="Pitching leaders" />
                    </div>
                  ) : (
                    <div style={{ overflowX: 'auto' }}>
                      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14.5, ...num }}>
                        <thead>
                          <tr>
                            <th style={{ ...th, textAlign: 'left', paddingLeft: 18 }}>Player</th>
                            <th style={th}>ERA</th>
                            <th style={th}>K%</th>
                            <th style={th}>IP</th>
                            <th style={{ ...th, paddingRight: 16 }}>Lab</th>
                          </tr>
                        </thead>
                        <tbody>
                          {b.pitchers.map(p => (
                            <tr key={p.id} style={{ borderTop: `1px solid ${LINE}`, textAlign: 'right' }}>
                              <td style={{ textAlign: 'left', padding: '10px 10px 10px 18px', whiteSpace: 'nowrap' }}>
                                <Link
                                  href={labPath('pitching', p.id, p.name)}
                                  style={{ display: 'inline-flex', alignItems: 'center', gap: 10, color: INK, textDecoration: 'none' }}
                                >
                                  <Headshot id={p.id} name={p.name} size={34} />
                                  <b style={{ fontWeight: 800 }}>{p.name}</b>
                                </Link>
                              </td>
                              <td style={{ padding: '10px 10px', fontWeight: 800, color: INK }}>{p.era.toFixed(2)}</td>
                              <td style={{ padding: '10px 10px', color: BODY }}>{p.kpct.toFixed(1)}%</td>
                              <td style={{ padding: '10px 10px', color: MUTE }}>{p.ip}</td>
                              <td style={{ padding: '10px 14px 10px 6px' }}>
                                <Link href={labPath('pitching', p.id, p.name)} className="tm-lab-pill">
                                  Lab →
                                </Link>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </section>

              {/* 3-Unit MLB Percentile Rankings Matrix with circular percentile dots */}
              <section className="tm-panel" aria-label="MLB percentile rankings by unit">
                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                  <div>
                    <div style={{ fontSize: 11.5, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: ORANGE_TEXT }}>
                      {season} MLB percentile rankings
                    </div>
                    <h2 style={{ margin: '4px 0 0', fontSize: 20, fontWeight: 800, letterSpacing: '-0.02em', color: INK }}>
                      How the {team.short} rank across MLB
                    </h2>
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 12 }}>
                    <span style={{ fontSize: 12.5, color: MUTE }}>
                      Orange = top third · Blue = bottom third (among 30 clubs)
                    </span>
                    <TeamXExportCard
                      buttonLabel="Export card"
                      payload={{
                        kind: 'overview',
                        teamId: mlbId,
                        teamName: team.name,
                        teamShort: team.short,
                        abbrev: team.abbrev,
                        season,
                        record: r
                          ? {
                              w: r.w,
                              l: r.l,
                              pct: r.w + r.l > 0 ? r.w / (r.w + r.l) : 0,
                              games: r.games,
                              diff: r.diff,
                              divText,
                              rsPerG: (r.rs / Math.max(r.games, 1)).toFixed(2),
                              raPerG: (r.ra / Math.max(r.games, 1)).toFixed(2),
                            }
                          : null,
                        offenseAxes: offenseAxes.map(a => ({ label: a.label, pct: a.pct, display: a.display })),
                        pitchingAxes: pitchingAxes.map(a => ({ label: a.label, pct: a.pct, display: a.display })),
                        defenseAxes: defenseAxes.map(a => ({ label: a.label, pct: a.pct, display: a.display })),
                        batters: b.batters.slice(0, 3).map(p => ({ name: p.name, ops: ops3(p.ops), hr: p.hr, pa: p.pa })),
                        pitchers: b.pitchers.slice(0, 3).map(p => ({ name: p.name, era: p.era.toFixed(2), kpct: p.kpct.toFixed(1), ip: String(p.ip) })),
                        mix: b.mix.slice(0, 4).map(m => ({ name: m.name, pct: m.pct })),
                      }}
                    />
                  </div>
                </div>

                {radarAxes.length > 0 ? (
                  <div className="tm-units">
                    <UnitPercentileCard title="Offense" axes={offenseAxes} href={`/mlb/teams/${slug}?tab=offense`} linkLabel="Offense" />
                    <UnitPercentileCard title="Pitching" axes={pitchingAxes} href={`/mlb/teams/${slug}?tab=pitching`} linkLabel="Pitching" />
                    <UnitPercentileCard title="Defense" axes={defenseAxes} href={`/mlb/teams/${slug}?tab=defense`} linkLabel="Defense" />
                  </div>
                ) : (
                  <div style={{ marginTop: 14 }}>
                    <PendingBlock label="MLB percentile rankings" />
                  </div>
                )}
              </section>

              {/* Transactions & MiLB Affiliates */}
              <section className="tm-two" aria-label="Transactions and MiLB affiliates">
                {/* Recent Transactions */}
                <div className="tm-panel">
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 14 }}>
                    <div>
                      <h2 style={{ margin: 0, fontSize: 17, fontWeight: 800, color: INK }}>Recent transactions</h2>
                      <div style={{ fontSize: 12, color: MUTE }}>Last 90 days · IL, call-ups, options &amp; trades</div>
                    </div>
                    <Link
                      href={`/mlb/teams/${slug}?tab=roster`}
                      style={{ fontSize: 13, fontWeight: 800, color: ORANGE_TEXT, textDecoration: 'none' }}
                    >
                      Roster tab →
                    </Link>
                  </div>

                  {recentMoves.length > 0 ? (
                    <div style={{ display: 'grid', gap: 8 }}>
                      {recentMoves.slice(0, 6).map(tx => {
                        const badge = txBadgeStyle(tx.category)
                        return (
                          <div
                            key={tx.transaction_id}
                            style={{
                              background: CREAM,
                              border: `1px solid ${LINE}`,
                              borderRadius: 8,
                              padding: '10px 12px',
                              display: 'flex',
                              alignItems: 'flex-start',
                              gap: 11,
                            }}
                          >
                            {tx.player_id ? (
                              <Headshot id={tx.player_id} name={tx.player_name} size={36} />
                            ) : null}
                            <div style={{ flex: 1, minWidth: 0, display: 'grid', gap: 4 }}>
                              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                                  <span
                                    style={{
                                      flexShrink: 0,
                                      fontSize: 10.5,
                                      fontWeight: 800,
                                      letterSpacing: '0.05em',
                                      textTransform: 'uppercase',
                                      padding: '2px 7px',
                                      borderRadius: 4,
                                      background: badge.bg,
                                      color: badge.fg,
                                    }}
                                  >
                                    {badge.label}
                                  </span>
                                  {tx.player_id ? (
                                    <Link
                                      href={playerPath(tx.player_id, tx.player_name)}
                                      style={{ fontSize: 14, fontWeight: 800, color: INK, textDecoration: 'none', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                                    >
                                      {tx.player_name}
                                    </Link>
                                  ) : (
                                    <span style={{ fontSize: 14, fontWeight: 800, color: INK }}>{tx.player_name}</span>
                                  )}
                                </div>
                                <span style={{ flexShrink: 0, fontSize: 12, fontWeight: 700, color: MUTE, ...num }}>
                                  {tx.transaction_date}
                                </span>
                              </div>
                              <p style={{ margin: 0, fontSize: 13, lineHeight: 1.45, color: BODY }}>
                                {tx.description}
                              </p>
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  ) : (
                    <div style={{ background: CREAM, border: `1px solid ${LINE}`, borderRadius: 8, padding: '16px 14px', fontSize: 14, color: BODY, lineHeight: 1.5 }}>
                      No recent roster moves recorded in the last 90 days. Check the{' '}
                      <Link href={`/mlb/teams/${slug}?tab=roster`} style={{ fontWeight: 800, color: ORANGE_TEXT, textDecoration: 'none' }}>
                        Roster tab
                      </Link>{' '}
                      for full depth and injury history.
                    </div>
                  )}
                </div>

                {/* MiLB Affiliates */}
                <div className="tm-panel">
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 14 }}>
                    <div>
                      <h2 style={{ margin: 0, fontSize: 17, fontWeight: 800, color: INK }}>MiLB affiliates</h2>
                      <div style={{ fontSize: 12, color: MUTE }}>4 full-season farm clubs · Click for full roster</div>
                    </div>
                    <Link
                      href="/mlb/lab/pitch-shape?level=aaa"
                      style={{ fontSize: 13, fontWeight: 800, color: ORANGE_TEXT, textDecoration: 'none' }}
                    >
                      AAA Pitch Shape →
                    </Link>
                  </div>

                  {affiliates.length > 0 ? (
                    <div style={{ display: 'grid', gap: 10 }}>
                      {affiliates.map(aff => (
                        <Link key={aff.id} href={`/milb/teams/${aff.slug}`} className="tm-aff-link">
                          <div style={{ display: 'flex', alignItems: 'center', gap: 11, minWidth: 0 }}>
                            <AffiliateLogo id={aff.id} name={aff.name} abbrev={aff.abbrev} size={36} />
                            <div style={{ minWidth: 0 }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
                                <span style={{ fontSize: 15, fontWeight: 800, color: INK, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                  {aff.name}
                                </span>
                                <span
                                  style={{
                                    flexShrink: 0,
                                    fontSize: 10.5,
                                    fontWeight: 800,
                                    letterSpacing: '0.06em',
                                    textTransform: 'uppercase',
                                    padding: '2px 6px',
                                    borderRadius: 4,
                                    background: aff.level === 'AAA' ? ORANGE_TINT : SURFACE,
                                    border: `1px solid ${aff.level === 'AAA' ? ORANGE_BORDER : LINE}`,
                                    color: aff.level === 'AAA' ? ORANGE_TEXT : BODY,
                                  }}
                                >
                                  {aff.level}
                                </span>
                              </div>
                              <div style={{ fontSize: 12.5, color: MUTE, marginTop: 1 }}>
                                {aff.league}{aff.location ? ` · ${aff.location}` : ''}
                              </div>
                            </div>
                          </div>
                          <span style={{ flexShrink: 0, fontSize: 13, fontWeight: 800, color: ORANGE_TEXT }}>
                            Open →
                          </span>
                        </Link>
                      ))}
                    </div>
                  ) : (
                    <PendingBlock label="MiLB affiliates" />
                  )}

                  <div style={{ marginTop: 14, paddingTop: 12, borderTop: `1px solid ${LINE}`, display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 13 }}>
                    <span style={{ color: MUTE }}>Farm leaders &amp; age ≤23 standouts</span>
                    <Link href={`/mlb/teams/${slug}?tab=roster`} style={{ fontWeight: 800, color: ORANGE_TEXT, textDecoration: 'none' }}>
                      Farm board →
                    </Link>
                  </div>
                </div>
              </section>
            </div>
            ) : (
              <div className="tm-main" aria-label={`${team.name} ${tab}`}>
                <TeamTab tab={tab} team={team} mlbId={mlbId} slug={slug} season={season} />
                <TeamBottomConversionCard teamName={team.name} teamShort={team.short} />
              </div>
            )}
          </TeamTabStage>

            {/* PERSISTENT RIGHT CONTEXT & CONVERSION RAIL (same structure on every tab, middle card adapts) */}
            <div className="tm-rail">
              <TeamRailConversionCard teamName={team.name} teamShort={team.short} />

              {/* Tab-Contextual Middle Rail Card */}
              {tab === 'overview' || tab === 'pitching' ? (
                b.mix.length > 0 ? (
                  <StaffPitchMixCard mix={b.mix} mixPitches={b.mixPitches} season={season} />
                ) : (
                  <section className="tm-panel" aria-label="Staff pitch mix">
                    <h2 style={{ margin: '0 0 12px', fontSize: 16.5, fontWeight: 800, color: INK }}>Staff pitch mix</h2>
                    <PendingBlock label="Staff pitch mix" />
                  </section>
                )
              ) : tab === 'season' || tab === 'schedule' || tab === 'news' ? (
                <section className="tm-panel" aria-label="Division standings">
                  <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8, marginBottom: 10 }}>
                    <h2 style={{ margin: 0, fontSize: 16.5, fontWeight: 800, color: INK }}>
                      {team.league} {team.division}
                    </h2>
                    <span style={{ fontSize: 11.5, fontWeight: 700, color: MUTE }}>Standings</span>
                  </div>
                  {profile && profile.division.length > 0 ? (
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13, ...num }}>
                      <thead>
                        <tr style={{ color: MUTE, fontSize: 10.5, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.06em', textAlign: 'right' }}>
                          <th style={{ textAlign: 'left', padding: '5px 6px' }}>Club</th>
                          <th style={{ padding: '5px 6px' }}>W–L</th>
                          <th style={{ padding: '5px 6px' }}>GB</th>
                          <th style={{ padding: '5px 6px' }}>RD</th>
                        </tr>
                      </thead>
                      <tbody>
                        {profile.division.map(d => (
                          <tr
                            key={d.id}
                            style={{
                              textAlign: 'right',
                              borderTop: `1px solid ${LINE}`,
                              background: d.isMe ? ORANGE_TINT : 'transparent',
                              fontWeight: d.isMe ? 800 : 600,
                            }}
                          >
                            <td style={{ textAlign: 'left', padding: '7px 6px', color: d.isMe ? ORANGE_TEXT : INK, fontWeight: 800 }}>{d.abbr}</td>
                            <td style={{ padding: '7px 6px', color: INK }}>{d.w}–{d.l}</td>
                            <td style={{ padding: '7px 6px', color: MUTE }}>{d.gb}</td>
                            <td style={{ padding: '7px 6px', fontWeight: 800, color: d.diff >= 0 ? '#137959' : '#9E3119' }}>
                              {d.diff > 0 ? `+${d.diff}` : d.diff}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  ) : (
                    <PendingBlock label="Division standings" />
                  )}
                </section>
              ) : tab === 'offense' ? (
                <section className="tm-panel" aria-label="Lineup leaders">
                  <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8, marginBottom: 12 }}>
                    <h2 style={{ margin: 0, fontSize: 16.5, fontWeight: 800, color: INK }}>Lineup leaders</h2>
                    <span style={{ fontSize: 11.5, fontWeight: 700, color: MUTE }}>OPS · Batting Lab</span>
                  </div>
                  {b.batters.length > 0 ? (
                    <div style={{ display: 'grid', gap: 8 }}>
                      {b.batters.slice(0, 5).map(p => (
                        <Link
                          key={p.id}
                          href={labPath('batting', p.id, p.name)}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 10,
                            padding: '8px 10px',
                            borderRadius: 8,
                            background: CREAM,
                            border: `1px solid ${LINE}`,
                            textDecoration: 'none',
                            color: INK,
                            ...num,
                          }}
                        >
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 9, minWidth: 0 }}>
                            <Headshot id={p.id} name={p.name} size={30} />
                            <b style={{ fontSize: 13.5, fontWeight: 800, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.name}</b>
                          </span>
                          <span style={{ fontSize: 13, fontWeight: 800, color: ORANGE_TEXT, flexShrink: 0 }}>
                            {ops3(p.ops)}
                          </span>
                        </Link>
                      ))}
                    </div>
                  ) : (
                    <PendingBlock label="Lineup leaders" />
                  )}
                </section>
              ) : tab === 'roster' || tab === 'contracts' ? (
                <section className="tm-panel" aria-label="MiLB affiliates">
                  <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8, marginBottom: 12 }}>
                    <h2 style={{ margin: 0, fontSize: 16.5, fontWeight: 800, color: INK }}>MiLB affiliates</h2>
                    <span style={{ fontSize: 11.5, fontWeight: 700, color: MUTE }}>Farm clubs</span>
                  </div>
                  {affiliates.length > 0 ? (
                    <div style={{ display: 'grid', gap: 8 }}>
                      {affiliates.map(aff => (
                        <Link key={aff.id} href={`/milb/teams/${aff.slug}`} className="tm-aff-link">
                          <div style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0 }}>
                            <AffiliateLogo id={aff.id} name={aff.name} abbrev={aff.abbrev} size={30} />
                            <div style={{ minWidth: 0 }}>
                              <div style={{ fontSize: 13.5, fontWeight: 800, color: INK, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                {aff.name}
                              </div>
                              <div style={{ fontSize: 11.5, fontWeight: 700, color: MUTE }}>{aff.level}</div>
                            </div>
                          </div>
                          <span style={{ fontSize: 12.5, fontWeight: 800, color: ORANGE_TEXT, flexShrink: 0 }}>Open →</span>
                        </Link>
                      ))}
                    </div>
                  ) : (
                    <PendingBlock label="MiLB affiliates" />
                  )}
                </section>
              ) : (
                <section className="tm-panel" aria-label="Unit percentile snapshot">
                  <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8, marginBottom: 12 }}>
                    <h2 style={{ margin: 0, fontSize: 16.5, fontWeight: 800, color: INK }}>
                      {tab === 'defense' ? 'Defense snapshot' : 'Club identity ranks'}
                    </h2>
                    <span style={{ fontSize: 11.5, fontWeight: 700, color: MUTE }}>MLB pct</span>
                  </div>
                  {radarAxes.length > 0 ? (
                    <div style={{ display: 'grid', gap: 9, ...num }}>
                      {(tab === 'defense' ? defenseAxes : radarAxes.slice(0, 6)).map(axis => {
                        const tone = barTone(axis.pct)
                        return (
                          <div key={axis.label} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, padding: '7px 10px', borderRadius: 8, background: CREAM, border: `1px solid ${LINE}` }}>
                            <span style={{ fontSize: 12.5, fontWeight: 700, color: BODY }}>{axis.label}</span>
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                              <b style={{ fontSize: 13, color: INK }}>{axis.display}</b>
                              <span style={{ fontSize: 10.5, fontWeight: 800, padding: '2px 6px', borderRadius: 999, background: tone, color: '#FFFFFF' }}>
                                {axis.pct}
                              </span>
                            </span>
                          </div>
                        )
                      })}
                    </div>
                  ) : (
                    <PendingBlock label="Club percentile ranks" />
                  )}
                </section>
              )}

              {/* Next Game, Defense & Park Context */}
              <section className="tm-panel" aria-label="Schedule, defense, and ballpark">
                <div style={{ fontSize: 11.5, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: ORANGE_TEXT }}>
                  Next game
                </div>
                {b.next ? (
                  <div style={{ marginTop: 6 }}>
                    <div style={{ fontSize: 17, fontWeight: 800, color: INK }}>
                      {b.next.home ? 'vs' : 'at'} {b.next.opp}
                    </div>
                    <div style={{ fontSize: 13, color: MUTE, marginTop: 2, ...num }}>{when}</div>
                    <div style={{ fontSize: 13.5, color: BODY, marginTop: 6, lineHeight: 1.45 }}>
                      {b.next.awayTeam}: {b.next.away.name ?? 'TBA'} · {b.next.homeTeam}: {b.next.homeP.name ?? 'TBA'}
                    </div>
                    <div style={{ marginTop: 10 }}>
                      <Link href={`/mlb/${b.next.slug}`} style={{ fontSize: 13.5, fontWeight: 800, color: ORANGE_TEXT, textDecoration: 'none' }}>
                        Open game scout report →
                      </Link>
                    </div>
                  </div>
                ) : (
                  <div style={{ marginTop: 6 }}>
                    <div style={{ fontSize: 15.5, fontWeight: 800, color: INK }}>No upcoming game scheduled</div>
                    <div style={{ marginTop: 6 }}>
                      <Link href={`/mlb/teams/${slug}?tab=schedule`} style={{ fontSize: 13.5, fontWeight: 800, color: ORANGE_TEXT, textDecoration: 'none' }}>
                        View schedule →
                      </Link>
                    </div>
                  </div>
                )}

                {profile && oaaMetric && (
                  <div style={{ marginTop: 16, paddingTop: 16, borderTop: `1px solid ${LINE}` }}>
                    <div style={{ fontSize: 11.5, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: MUTE }}>
                      Defense OAA breakdown
                    </div>
                    <div style={{ fontSize: 13.5, color: BODY, marginTop: 6, lineHeight: 1.55, ...num }}>
                      {profile.oaa.map(o => `${o.label} ${o.team != null ? (o.team > 0 ? '+' : '') + o.team : '—'}`).join(' · ')}
                    </div>
                  </div>
                )}

                <div style={{ marginTop: 16, paddingTop: 14, borderTop: `1px solid ${LINE}`, display: 'flex', flexWrap: 'wrap', gap: '8px 16px' }}>
                  <Link href={`/mlb/teams/${slug}?tab=roster`} style={{ fontSize: 13.5, fontWeight: 800, color: ORANGE_TEXT, textDecoration: 'none' }}>
                    Roster &amp; moves →
                  </Link>
                  <a href={`https://www.mlb.com/${slug}/roster`} rel="noopener" style={{ fontSize: 13.5, fontWeight: 700, color: BODY, textDecoration: 'none' }}>
                    MLB.com depth chart ↗
                  </a>
                </div>
              </section>

              {/* Club Articles right under Next Game */}
              <Suspense fallback={null}>
                <TeamArticles teamCode={team.abbrev} />
              </Suspense>
            </div>
        </div>
      </main>
    </div>
  )
}
