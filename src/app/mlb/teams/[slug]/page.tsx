// src/app/mlb/teams/[slug]/page.tsx
//
// MLB club hub, aligned to the rebuilt Pitching Lab, Batting Lab, and /mlb shell:
//   - Crisp hairline command header + grouped 2-section KPI strip (no photo banner, no thick left borders)
//   - 176px left vertical section rail (.tm-nav, mirroring LabRail / .ld-nav; horizontal snap-scroll on mobile)
//   - Center analytical canvas with hairline tables, flat percentile bars, and zero-shadow 6px cards
//   - Sticky contextual right rail on wide screens (wraps into 2-col grid underneath on tablet/mobile)
// Server-rendered with NO session read (static/ISR).
import { labPath, playerPath } from '@/lib/player-slug'
import { Suspense } from 'react'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import type { Metadata } from 'next'
import SiteHeader from '@/components/SiteHeader'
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
import { C, DISPLAY, SANS } from '@/components/team/ui'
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
] as const
const TAB_IDS = TABS.map(t => t.id)

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params
  const team = findTeamBySlug(slug)
  if (!team) return { title: 'Team not found', ...noindex() }
  const season = await latestMlbSeason()
  const description = fitDescription(
    `${team.name} ${season}: MLB percentile rankings, record, run differential, batting and pitching leaders, transactions, MiLB affiliates, park index, and staff pitch mix.`,
    ['Free account.'],
  )
  return pageMeta({
    title: `${team.name} ${season}`,
    description,
    path: `/mlb/teams/${slug}`,
    image: { path: `/mlb/teams/${slug}/opengraph-image`, alt: `${team.name} on x9Lab` },
  })
}

const num: React.CSSProperties = { fontVariantNumeric: 'tabular-nums' }
const ord = (n: number) => {
  const s = ['th', 'st', 'nd', 'rd']
  const v = n % 100
  return `${n}${s[(v - 20) % 10] || s[v] || s[0]}`
}
const ops3 = (v: number) => v.toFixed(3).replace(/^0/, '')
const barTone = (pct: number) => (pct >= 67 ? C.orange : pct >= 34 ? C.stone : C.blue)
const pctTextTone = (pct: number) => (pct >= 67 ? C.orangeText : pct >= 34 ? C.mute : C.blueText)

function txCategoryMeta(cat: TeamTransaction['category']): { fg: string; label: string } {
  if (cat === 'IL') return { fg: C.badText, label: 'IL' }
  if (cat === 'CALLUP') return { fg: C.goodText, label: 'Call-up' }
  if (cat === 'ACTIVATION') return { fg: C.goodText, label: 'Active' }
  if (cat === 'SIGNING') return { fg: C.goodText, label: 'Signed' }
  if (cat === 'TRADE') return { fg: C.orangeText, label: 'Trade' }
  if (cat === 'OPTION') return { fg: C.mute, label: 'Option' }
  return { fg: C.mute, label: cat }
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
  const avgPct = axes.length > 0 ? axes.reduce((s, a) => s + a.pct, 0) / axes.length : 50
  const topTone = barTone(avgPct)
  const softWash =
    avgPct >= 67
      ? `color-mix(in srgb, ${C.orangeTint} 40%, ${C.card})`
      : avgPct >= 34
        ? C.card
        : `color-mix(in srgb, ${C.blueTint} 42%, ${C.card})`
  return (
    <div className="tm-unit-card" style={{ borderTop: `2px solid ${topTone}`, background: softWash }}>
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8, marginBottom: 12 }}>
        <h3 style={{ margin: 0, fontSize: 14.5, fontWeight: 700, color: C.ink }}>{title}</h3>
        <Link href={href} className="tm-go" style={{ color: avgPct < 34 ? C.blueText : C.orangeText }}>
          {linkLabel} →
        </Link>
      </div>
      <div style={{ display: 'grid', gap: 10 }}>
        {axes.map(axis => {
          const pct = Math.max(4, Math.min(100, axis.pct))
          const tone = barTone(axis.pct)
          return (
            <div key={axis.label} className="tm-pct-row" style={num}>
              <span
                style={{
                  fontSize: 12,
                  fontWeight: 600,
                  color: C.body,
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {axis.label}
              </span>
              <div className="tm-pct-track" aria-hidden="true">
                <div className="tm-pct-fill" style={{ width: `${pct}%`, background: tone }} />
              </div>
              <span style={{ fontSize: 11.5, fontWeight: 800, color: pctTextTone(axis.pct), textAlign: 'right' }}>
                {axis.pct}
              </span>
              <span style={{ fontSize: 12, fontWeight: 700, color: C.ink, textAlign: 'right' }}>
                {axis.display}
              </span>
            </div>
          )
        })}
      </div>
    </div>
  )
}

function KpiCell({
  label,
  value,
  sub,
  tone,
}: {
  label: string
  value: string
  sub: string
  tone?: string
}) {
  return (
    <div className="tm-kpi">
      <div className="tm-kpi-l">{label}</div>
      <div className="tm-kpi-v" style={tone ? { color: tone } : undefined}>{value}</div>
      <div className="tm-kpi-s">{sub}</div>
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
  const diff = r ? `${r.diff > 0 ? '+' : r.diff < 0 ? '-' : ''}${Math.abs(r.diff)}` : ''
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

  const baseHref = `/mlb/teams/${slug}`
  const tabHref = (id: string) => (id === 'overview' ? baseHref : `${baseHref}?tab=${id}`)

  // one list feeds both the BreadcrumbList JSON-LD and the visible trail, so they cannot disagree
  const crumbs = [{ name: 'Home', path: '/' }, { name: 'MLB', path: '/mlb' }, { name: team.name, path: baseHref }]

  return (
    <div style={{ minHeight: '100vh', background: C.cream, color: C.ink, overflowX: 'clip' }}>
      <SportsTeamSchema name={team.name} path={baseHref} />
      <BreadcrumbSchema items={crumbs} />
      <SiteHeader variant="page" />
      <Breadcrumbs items={crumbs} />

      <main className="tm-shell" id="main-content">
        <style>{`
          .tm-shell {
            width: 100%;
            box-sizing: border-box;
            margin: 0 auto;
            padding: 16px 16px 72px;
            overflow-x: clip;
            font-family: ${SANS};
            font-variant-numeric: tabular-nums;
            color: ${C.ink};
          }
          .tm-shell * { box-sizing: border-box; }
          /* Lab-parity command header with subtle club-tinted ballpark backdrop (Apple crisp elevation) */
          .tm-head {
            background: ${C.card};
            border: 1px solid ${C.line};
            border-top: 2px solid ${team.primary_color};
            border-radius: 6px;
            overflow: hidden;
            box-shadow: 0 1px 2px rgba(35, 31, 27, 0.03);
          }
          .tm-head-stage {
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
              color-mix(in srgb, ${team.primary_color} 5%, rgba(255, 255, 255, 0.96)) 0%,
              rgba(255, 255, 255, 0.86) 48%,
              rgba(255, 255, 255, 0.64) 100%
            );
            pointer-events: none;
          }
          .tm-head-top {
            position: relative;
            z-index: 1;
            padding: 20px 20px 18px;
            display: flex;
            flex-wrap: wrap;
            align-items: center;
            justify-content: space-between;
            gap: 14px 24px;
          }
          .tm-kick {
            font-size: 10px;
            font-weight: 800;
            letter-spacing: 0.14em;
            text-transform: uppercase;
            color: ${C.orangeText};
          }
          .tm-title {
            margin: 3px 0 0;
            font-family: ${DISPLAY};
            font-size: clamp(26px, 3vw, 36px);
            font-weight: 800;
            letter-spacing: -0.02em;
            line-height: 1.05;
            color: ${C.ink};
          }
          /* Grouped hairline KPI strip: warm subtle orange left, cool subtle blue right */
          .tm-strip {
            display: grid;
            grid-template-columns: minmax(0, 1fr);
            border-top: 1px solid ${C.lineStrong};
            background: ${C.card};
          }
          .tm-strip-grp {
            min-width: 0;
            background: color-mix(in srgb, ${C.orangeTint} 42%, ${C.card});
          }
          .tm-strip-grp + .tm-strip-grp {
            border-top: 1px solid ${C.line};
            background: color-mix(in srgb, ${C.blueTint} 44%, ${C.card});
          }
          .tm-strip-h {
            font-size: 10px;
            font-weight: 800;
            letter-spacing: 0.14em;
            text-transform: uppercase;
            color: ${C.orangeText};
            padding: 10px 16px 2px;
          }
          .tm-strip-grp + .tm-strip-grp .tm-strip-h {
            color: ${C.blueText};
          }
          .tm-strip-cells-3 {
            display: grid;
            grid-template-columns: repeat(3, minmax(0, 1fr));
          }
          .tm-strip-cells-2 {
            display: grid;
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
          .tm-kpi {
            padding: 6px 16px 13px;
            min-width: 0;
          }
          .tm-kpi + .tm-kpi { border-left: 1px solid ${C.line}; }
          .tm-kpi-l {
            font-size: 11.5px;
            font-weight: 700;
            color: ${C.body};
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
          }
          .tm-kpi-v {
            font-family: ${DISPLAY};
            font-size: 22px;
            font-weight: 800;
            line-height: 1.1;
            letter-spacing: -0.02em;
            color: ${C.ink};
            margin-top: 4px;
            white-space: nowrap;
          }
          .tm-kpi-s {
            font-size: 11px;
            color: ${C.mute};
            margin-top: 3px;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
          }

          /* 3-zone Lab shell: 176px left rail + fluid canvas + 316px contextual right rail */
          .tm-desk {
            margin-top: 16px;
            display: grid;
            grid-template-columns: minmax(0, 1fr);
            gap: 16px;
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
          /* Left vertical section rail mirroring LabRail / .ld-nav */
          .tm-nav {
            background: ${C.card};
            border: 1px solid ${C.line};
            border-radius: 6px;
            padding: 8px;
            min-width: 0;
            box-shadow: 0 1px 2px rgba(35, 31, 27, 0.03);
          }
          .tm-nav h2 {
            margin: 12px 8px 4px;
            font-size: 10px;
            font-weight: 800;
            letter-spacing: 0.14em;
            text-transform: uppercase;
            color: ${C.orangeText};
          }
          .tm-nav > div:nth-child(2) h2 { color: ${C.blueText}; }
          .tm-nav > div:first-child h2 { margin-top: 4px; }
          .tm-nav a {
            display: flex;
            align-items: center;
            min-height: 36px;
            padding: 0 8px;
            border-radius: 6px;
            border: 1px solid transparent;
            font-size: 13px;
            font-weight: 600;
            color: ${C.ink};
            text-decoration: none;
            white-space: nowrap;
            transition: background 150ms ease, transform 100ms ease-out;
          }
          .tm-nav a:hover { background: ${C.sand}; }
          .tm-nav a:active { transform: scale(0.985); }
          .tm-nav a[aria-current="page"] {
            background: ${C.orangeTint};
            border-color: ${C.orangeBorder};
            color: ${C.orangeText};
            font-weight: 800;
          }
          .tm-nav a:focus-visible,
          .tm-go:focus-visible,
          .tm-row-link:focus-visible {
            outline: 2px solid ${C.orange};
            outline-offset: -2px;
          }

          .tm-main {
            display: grid;
            grid-template-columns: minmax(0, 1fr);
            gap: 16px;
            min-width: 0;
          }
          .tm-rail {
            display: grid;
            grid-template-columns: minmax(0, 1fr);
            gap: 16px;
            min-width: 0;
          }
          .tm-panel {
            background: ${C.card};
            border: 1px solid ${C.line};
            border-radius: 6px;
            padding: 18px 20px;
            min-width: 0;
            box-shadow: 0 1px 2px rgba(35, 31, 27, 0.03);
          }
          .tm-card-band {
            margin: -18px -20px 14px;
            padding: 13px 20px 11px;
            border-bottom: 1px solid ${C.line};
            display: flex;
            align-items: baseline;
            justify-content: space-between;
            gap: 10px;
          }
          .tm-card-band.warm {
            background: color-mix(in srgb, ${C.orangeTint} 48%, ${C.card});
          }
          .tm-card-band.cool {
            background: color-mix(in srgb, ${C.blueTint} 48%, ${C.card});
          }
          .tm-brief-list {
            margin: 8px 0 0;
            padding: 0;
            list-style: none;
            display: grid;
          }
          .tm-brief-list li {
            padding: 8px 0;
            border-top: 1px solid ${C.line};
            font-size: 14px;
            line-height: 1.55;
            color: ${C.ink};
          }
          .tm-brief-list li:last-child { padding-bottom: 2px; }
          .tm-two {
            display: grid;
            grid-template-columns: minmax(0, 1fr);
            gap: 16px;
          }
          .tm-units {
            display: grid;
            grid-template-columns: minmax(0, 1fr);
            gap: 12px;
            margin-top: 14px;
          }
          .tm-unit-card {
            background: #FCFBF8;
            border: 1px solid ${C.line};
            border-radius: 6px;
            padding: 14px 16px;
            min-width: 0;
          }
          .tm-pct-row {
            display: grid;
            grid-template-columns: 78px minmax(0, 1fr) 22px 46px;
            align-items: center;
            gap: 8px;
          }
          .tm-pct-track {
            height: 6px;
            border-radius: 3px;
            background: ${C.sand};
            overflow: hidden;
          }
          .tm-pct-fill {
            height: 100%;
            border-radius: 3px;
          }

          /* Lab-parity hairline tables (.ov-tbl / .ld-tbl aesthetic) */
          .tm-scroll {
            overflow-x: auto;
            -webkit-overflow-scrolling: touch;
          }
          .tm-tbl {
            width: 100%;
            border-collapse: collapse;
            font-size: 13px;
            font-variant-numeric: tabular-nums;
          }
          .tm-tbl thead th {
            font-size: 11px;
            letter-spacing: 0.04em;
            text-transform: uppercase;
            color: ${C.body};
            font-weight: 800;
            text-align: right;
            padding: 8px 10px;
            border-bottom: 1.5px solid ${C.lineStrong};
            background: ${C.sand};
            white-space: nowrap;
          }
          .tm-tbl th:first-child,
          .tm-tbl td:first-child {
            text-align: left;
            position: sticky;
            left: 0;
            background: inherit;
            padding-left: 4px;
          }
          .tm-tbl thead th:first-child { z-index: 2; }
          .tm-tbl td {
            padding: 8px 10px;
            border-top: 1px solid ${C.line};
            text-align: right;
            color: ${C.body};
            white-space: nowrap;
          }
          .tm-tbl tbody tr { background: ${C.card}; }
          .tm-tbl tbody tr:nth-child(even) { background: ${C.soft}; }
          .tm-tbl tbody tr:hover { background: ${C.cream}; }
          .tm-tbl a {
            color: ${C.ink};
            font-weight: 700;
            text-decoration: none;
          }
          .tm-tbl a:hover { color: ${C.orangeText}; }
          .tm-go {
            font-size: 12px;
            font-weight: 700;
            color: ${C.orangeText};
            text-decoration: none;
            white-space: nowrap;
          }
          .tm-go:hover { color: ${C.orange}; }
          .tm-row-link {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 10px;
            padding: 10px 4px;
            min-height: 44px;
            border-top: 1px solid ${C.line};
            text-decoration: none;
            color: ${C.ink};
            transition: background 140ms ease;
          }
          .tm-row-link:first-child { border-top: 0; }
          .tm-row-link:hover { background: ${C.cream}; }
          .tm-mini {
            width: 100%;
            border-collapse: collapse;
            font-size: 12.5px;
            font-variant-numeric: tabular-nums;
          }
          .tm-mini thead th {
            font-size: 10.5px;
            font-weight: 800;
            text-transform: uppercase;
            letter-spacing: 0.05em;
            color: ${C.body};
            text-align: right;
            padding: 6px 6px;
            background: ${C.sand};
            border-bottom: 1.5px solid ${C.lineStrong};
          }
          .tm-mini thead th:first-child { text-align: left; padding-left: 2px; }
          .tm-mini td {
            padding: 7px 6px;
            border-top: 1px solid ${C.line};
            text-align: right;
            color: ${C.body};
          }
          .tm-mini td:first-child { text-align: left; padding-left: 2px; }

          @media (prefers-reduced-motion: reduce) {
            .tm-nav a, .tm-row-link { transition: none; transform: none; }
          }
          @media (max-width: 899px) {
            .tm-nav {
              display: flex;
              overflow-x: auto;
              gap: 4px;
              scroll-snap-type: x proximity;
              scrollbar-width: none;
            }
            .tm-nav::-webkit-scrollbar { display: none; }
            .tm-nav > div { display: flex; gap: 4px; flex: 0 0 auto; }
            .tm-nav h2 { display: none; }
            .tm-nav a { min-height: 44px; padding: 0 12px; scroll-snap-align: start; }
            .tm-kpi { padding: 6px 10px 12px; }
            .tm-kpi-v { font-size: 18px; }
          }
          @media (min-width: 640px) {
            .tm-shell { padding: 20px 24px 88px; }
            .tm-head-top { padding: 22px 24px 18px; }
          }
          @media (min-width: 900px) {
            .tm-strip { grid-template-columns: 3fr 2fr; }
            .tm-strip-grp + .tm-strip-grp { border-top: 0; border-left: 1px solid ${C.lineStrong}; }
            .tm-desk { grid-template-columns: 176px minmax(0, 1fr); gap: 16px; }
            .tm-nav { position: sticky; top: 76px; }
            .tm-rail { grid-column: 2; grid-template-columns: repeat(2, minmax(0, 1fr)); align-items: start; }
          }
          @media (min-width: 1080px) {
            .tm-two { grid-template-columns: repeat(2, minmax(0, 1fr)); }
            .tm-units { grid-template-columns: repeat(3, minmax(0, 1fr)); }
          }
          @media (min-width: 1360px) {
            .tm-shell { padding: 24px 32px 96px; }
            .tm-desk { grid-template-columns: 176px minmax(0, 1fr) 316px; gap: 20px; }
            .tm-rail { grid-column: auto; grid-template-columns: minmax(0, 1fr); position: sticky; top: 76px; }
          }
        `}</style>
        <style dangerouslySetInnerHTML={{ __html: TEAM_CSS }} />

        {/* LAB-PARITY CLUB COMMAND HEADER WITH STADIUM BANNER */}
        <header className="tm-head">
          <div className="tm-head-stage">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={`/images/ballparks/${slug}.jpg`}
              alt=""
              aria-hidden="true"
              className="tm-ballpark-bg"
            />
            <div className="tm-ballpark-wash" aria-hidden="true" />
            <div className="tm-head-top">
              <div style={{ display: 'flex', alignItems: 'center', gap: 14, minWidth: 0 }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={teamLogoUrl(mlbId)}
                  alt={team.name}
                  width={48}
                  height={48}
                  style={{ width: 48, height: 48, objectFit: 'contain', flexShrink: 0 }}
                />
                <div style={{ minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <span className="tm-kick">
                      {team.league} {team.division} · {season}
                    </span>
                    {r && (
                      <span style={{ fontSize: 12, fontWeight: 700, color: C.body }}>
                        · {ord(r.divRank)} in division{r.divRank > 1 && r.gb && r.gb !== '-' ? ` (${r.gb} GB)` : ''}
                      </span>
                    )}
                  </div>
                  <h1 className="tm-title">{team.name}</h1>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <TeamSwitcher currentSlug={slug} />
                <FollowIsland kind="team" refId={slug} name={team.name} />
              </div>
            </div>
          </div>

          {/* Grouped 2-section hairline KPI strip mirroring ProfileHeader .ph-strip */}
          <div className="tm-strip" style={num}>
            <div className="tm-strip-grp">
              <div className="tm-strip-h">Season record</div>
              <div className="tm-strip-cells-3">
                <KpiCell
                  label="Record"
                  value={r ? `${r.w}-${r.l}` : '-'}
                  sub={r && r.home && r.road ? `Home ${r.home} · Road ${r.road}` : 'Season record'}
                />
                <KpiCell
                  label="Run differential"
                  value={r ? diff : '-'}
                  sub={r && r.games > 0 ? `${(r.rs / r.games).toFixed(2)} RS/G · ${(r.ra / r.games).toFixed(2)} RA/G` : 'Scoring margin'}
                  tone={r && r.diff > 0 ? C.orangeText : r && r.diff < 0 ? C.blueText : undefined}
                />
                <KpiCell
                  label="Last 10"
                  value={r?.lastTen ?? '-'}
                  sub={r ? `${r.games} games played` : 'Recent stretch'}
                />
              </div>
            </div>

            <div className="tm-strip-grp">
              <div className="tm-strip-h">Environment &amp; defense</div>
              <div className="tm-strip-cells-2">
                <KpiCell
                  label="Park index"
                  value={b.park ? String(b.park.index) : '-'}
                  sub={b.park ? `${b.park.homeGames} home · 100 avg` : 'Park environment'}
                />
                <KpiCell
                  label="Team defense"
                  value={oaaMetric ? `${oaaMetric.display} OAA` : '-'}
                  sub={oaaMetric?.rank ? `${ord(oaaMetric.rank)} of ${oaaMetric.of} MLB clubs` : 'Outs above avg'}
                />
              </div>
            </div>
          </div>
        </header>

        {/* 3-ZONE LAB WORKSPACE: Left 176px section rail + center canvas + right contextual rail */}
        <div className="tm-desk tp-root">
          <nav className="tm-nav" aria-label="Team sections">
            <div>
              <h2>Club</h2>
              <Link href={tabHref('overview')} scroll={false} aria-current={tab === 'overview' ? 'page' : undefined}>Overview</Link>
              <Link href={tabHref('season')} scroll={false} aria-current={tab === 'season' ? 'page' : undefined}>Season</Link>
              <Link href={tabHref('identity')} scroll={false} aria-current={tab === 'identity' ? 'page' : undefined}>Identity</Link>
              <Link href={tabHref('roster')} scroll={false} aria-current={tab === 'roster' ? 'page' : undefined}>Roster</Link>
              <Link href={tabHref('contracts')} scroll={false} aria-current={tab === 'contracts' ? 'page' : undefined}>Contracts</Link>
            </div>
            <div>
              <h2>Units</h2>
              <Link href={tabHref('pitching')} scroll={false} aria-current={tab === 'pitching' ? 'page' : undefined}>Pitching</Link>
              <Link href={tabHref('offense')} scroll={false} aria-current={tab === 'offense' ? 'page' : undefined}>Offense</Link>
              <Link href={tabHref('defense')} scroll={false} aria-current={tab === 'defense' ? 'page' : undefined}>Defense &amp; running</Link>
            </div>
            <div>
              <h2>Live &amp; League</h2>
              <Link href={tabHref('schedule')} scroll={false} aria-current={tab === 'schedule' ? 'page' : undefined}>What&apos;s next</Link>
              <Link href={tabHref('news')} scroll={false} aria-current={tab === 'news' ? 'page' : undefined}>News</Link>
              <Link href="/mlb">MLB overview</Link>
              <Link href="/mlb/scores">Scores</Link>
            </div>
          </nav>

          <TeamTabStage activeTab={tab} tabOrder={[...TAB_IDS]}>
            {tab === 'overview' ? (
              <div className="tm-main">
                {sentences.length > 0 && (
                  <section
                    className="tm-panel"
                    aria-label="Season snapshot"
                    style={{
                      padding: '16px 20px',
                      background: '#FFFDF9',
                      borderColor: C.orangeBorder,
                    }}
                  >
                    <div className="tm-kick">Three things to know</div>
                    <ul className="tm-brief-list">
                      {sentences.map(t => (
                        <li key={t}>{t}</li>
                      ))}
                    </ul>
                  </section>
                )}

                {/* Batting & Pitching Leaders (subtle warm orange offense vs subtle cool blue pitching) */}
                <section className="tm-two" aria-label="Club leaders">
                  <div className="tm-panel" style={{ overflow: 'hidden' }}>
                    <div className="tm-card-band warm">
                      <div>
                        <div className="tm-kick">Offense</div>
                        <h2 style={{ margin: '2px 0 0', fontSize: 17, fontWeight: 700, color: C.ink }}>Batting leaders</h2>
                        <div style={{ fontSize: 12, color: C.mute, marginTop: 2 }}>Ranked by OPS · Min 50 PA</div>
                      </div>
                      <Link href={tabHref('offense')} className="tm-go">
                        Full offense →
                      </Link>
                    </div>
                    {b.batters.length === 0 ? (
                      <PendingBlock label="Batting leaders" />
                    ) : (
                      <div className="tm-scroll">
                        <table className="tm-tbl">
                          <thead>
                            <tr>
                              <th>Player</th>
                              <th>OPS</th>
                              <th>HR</th>
                              <th>PA</th>
                              <th>Lab</th>
                            </tr>
                          </thead>
                          <tbody>
                            {b.batters.map(p => (
                              <tr key={p.id}>
                                <td>
                                  <Link
                                    href={labPath('batting', p.id, p.name)}
                                    style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}
                                  >
                                    <Headshot id={p.id} name={p.name} size={28} />
                                    <span>{p.name}</span>
                                  </Link>
                                </td>
                                <td style={{ fontWeight: 800, color: C.ink }}>{ops3(p.ops)}</td>
                                <td>{p.hr}</td>
                                <td style={{ color: C.mute }}>{p.pa}</td>
                                <td>
                                  <Link href={labPath('batting', p.id, p.name)} className="tm-go">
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

                  <div className="tm-panel" style={{ overflow: 'hidden' }}>
                    <div className="tm-card-band cool">
                      <div>
                        <div className="tm-kick" style={{ color: C.blueText }}>Pitching</div>
                        <h2 style={{ margin: '2px 0 0', fontSize: 17, fontWeight: 700, color: C.ink }}>Pitching leaders</h2>
                        <div style={{ fontSize: 12, color: C.mute, marginTop: 2 }}>Ranked by ERA · Min 50 BF</div>
                      </div>
                      <Link href={tabHref('pitching')} className="tm-go" style={{ color: C.blueText }}>
                        Full staff →
                      </Link>
                    </div>
                    {b.pitchers.length === 0 ? (
                      <PendingBlock label="Pitching leaders" />
                    ) : (
                      <div className="tm-scroll">
                        <table className="tm-tbl">
                          <thead>
                            <tr>
                              <th>Player</th>
                              <th>ERA</th>
                              <th>K%</th>
                              <th>IP</th>
                              <th>Lab</th>
                            </tr>
                          </thead>
                          <tbody>
                            {b.pitchers.map(p => (
                              <tr key={p.id}>
                                <td>
                                  <Link
                                    href={labPath('pitching', p.id, p.name)}
                                    style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}
                                  >
                                    <Headshot id={p.id} name={p.name} size={28} />
                                    <span>{p.name}</span>
                                  </Link>
                                </td>
                                <td style={{ fontWeight: 800, color: C.ink }}>{p.era.toFixed(2)}</td>
                                <td>{p.kpct.toFixed(1)}%</td>
                                <td style={{ color: C.mute }}>{p.ip}</td>
                                <td>
                                  <Link href={labPath('pitching', p.id, p.name)} className="tm-go">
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

                {/* 3-Unit MLB Percentile Rankings Matrix */}
                <section className="tm-panel" aria-label="MLB percentile rankings by unit">
                  <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                    <div>
                      <div className="tm-kick">{season} MLB percentile rankings</div>
                      <h2 style={{ margin: '3px 0 0', fontSize: 18, fontWeight: 700, letterSpacing: '-0.01em', color: C.ink }}>
                        How the {team.short} rank across MLB
                      </h2>
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 12 }}>
                      <span style={{ fontSize: 12, color: C.mute }}>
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
                      <UnitPercentileCard title="Offense" axes={offenseAxes} href={tabHref('offense')} linkLabel="Offense" />
                      <UnitPercentileCard title="Pitching" axes={pitchingAxes} href={tabHref('pitching')} linkLabel="Pitching" />
                      <UnitPercentileCard title="Defense" axes={defenseAxes} href={tabHref('defense')} linkLabel="Defense" />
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
                  <div className="tm-panel" style={{ overflow: 'hidden' }}>
                    <div className="tm-card-band warm">
                      <div>
                        <div className="tm-kick">Roster moves</div>
                        <h2 style={{ margin: '2px 0 0', fontSize: 17, fontWeight: 700, color: C.ink }}>Recent transactions</h2>
                        <div style={{ fontSize: 12, color: C.mute, marginTop: 2 }}>Last 90 days · IL, call-ups, options &amp; trades</div>
                      </div>
                      <Link href={tabHref('roster')} className="tm-go">
                        Roster tab →
                      </Link>
                    </div>

                    {recentMoves.length > 0 ? (
                      <div style={{ display: 'grid' }}>
                        {recentMoves.slice(0, 6).map((tx, idx) => {
                          const cat = txCategoryMeta(tx.category)
                          return (
                            <div
                              key={tx.transaction_id}
                              style={{
                                padding: '10px 0',
                                borderTop: idx === 0 ? 'none' : `1px solid ${C.line}`,
                                display: 'flex',
                                alignItems: 'flex-start',
                                gap: 10,
                              }}
                            >
                              {tx.player_id ? (
                                <Headshot id={tx.player_id} name={tx.player_name} size={32} />
                              ) : null}
                              <div style={{ flex: 1, minWidth: 0, display: 'grid', gap: 3 }}>
                                <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 }}>
                                  <div style={{ display: 'flex', alignItems: 'baseline', gap: 7, minWidth: 0 }}>
                                    <span
                                      style={{
                                        flexShrink: 0,
                                        fontSize: 10,
                                        fontWeight: 800,
                                        letterSpacing: '0.08em',
                                        textTransform: 'uppercase',
                                        color: cat.fg,
                                      }}
                                    >
                                      {cat.label}
                                    </span>
                                    {tx.player_id ? (
                                      <Link
                                        href={playerPath(tx.player_id, tx.player_name)}
                                        style={{ fontSize: 13.5, fontWeight: 700, color: C.ink, textDecoration: 'none', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                                      >
                                        {tx.player_name}
                                      </Link>
                                    ) : (
                                      <span style={{ fontSize: 13.5, fontWeight: 700, color: C.ink }}>{tx.player_name}</span>
                                    )}
                                  </div>
                                  <span style={{ flexShrink: 0, fontSize: 11.5, fontWeight: 600, color: C.mute, ...num }}>
                                    {tx.transaction_date}
                                  </span>
                                </div>
                                <p style={{ margin: 0, fontSize: 12.5, lineHeight: 1.45, color: C.body }}>
                                  {tx.description}
                                </p>
                              </div>
                            </div>
                          )
                        })}
                      </div>
                    ) : (
                      <div style={{ padding: '14px 0', fontSize: 13.5, color: C.body, lineHeight: 1.5, borderTop: `1px solid ${C.line}` }}>
                        No recent roster moves recorded in the last 90 days. Check the{' '}
                        <Link href={tabHref('roster')} className="tm-go">
                          Roster tab
                        </Link>{' '}
                        for full depth and injury history.
                      </div>
                    )}
                  </div>

                  {/* MiLB Affiliates */}
                  <div className="tm-panel" style={{ overflow: 'hidden' }}>
                    <div className="tm-card-band cool">
                      <div>
                        <div className="tm-kick" style={{ color: C.blueText }}>Farm system</div>
                        <h2 style={{ margin: '2px 0 0', fontSize: 17, fontWeight: 700, color: C.ink }}>MiLB affiliates</h2>
                        <div style={{ fontSize: 12, color: C.mute, marginTop: 2 }}>4 full-season farm clubs · Click for full roster</div>
                      </div>
                      <Link href="/mlb/lab/pitch-shape?level=aaa" className="tm-go" style={{ color: C.blueText }}>
                        AAA Pitch Shape →
                      </Link>
                    </div>

                    {affiliates.length > 0 ? (
                      <div style={{ display: 'grid' }}>
                        {affiliates.map(aff => (
                          <Link key={aff.id} href={`/milb/teams/${aff.slug}`} className="tm-row-link">
                            <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                              <AffiliateLogo id={aff.id} name={aff.name} abbrev={aff.abbrev} size={32} />
                              <div style={{ minWidth: 0 }}>
                                <div style={{ display: 'flex', alignItems: 'baseline', gap: 7, flexWrap: 'wrap' }}>
                                  <span style={{ fontSize: 14, fontWeight: 700, color: C.ink, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                    {aff.name}
                                  </span>
                                  <span
                                    style={{
                                      flexShrink: 0,
                                      fontSize: 10,
                                      fontWeight: 800,
                                      letterSpacing: '0.08em',
                                      textTransform: 'uppercase',
                                      color: aff.level === 'AAA' ? C.orangeText : C.mute,
                                    }}
                                  >
                                    {aff.level}
                                  </span>
                                </div>
                                <div style={{ fontSize: 12, color: C.mute, marginTop: 1 }}>
                                  {aff.league}{aff.location ? ` · ${aff.location}` : ''}
                                </div>
                              </div>
                            </div>
                            <span className="tm-go" style={{ flexShrink: 0 }}>
                              Open →
                            </span>
                          </Link>
                        ))}
                      </div>
                    ) : (
                      <PendingBlock label="MiLB affiliates" />
                    )}

                    <div style={{ marginTop: 12, paddingTop: 10, borderTop: `1px solid ${C.line}`, display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12.5 }}>
                      <span style={{ color: C.mute }}>Farm leaders &amp; age ≤23 standouts</span>
                      <Link href={tabHref('roster')} className="tm-go">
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

          {/* PERSISTENT RIGHT CONTEXT RAIL */}
          <div className="tm-rail">
            <TeamRailConversionCard teamName={team.name} teamShort={team.short} />

            {/* Tab-Contextual Middle Rail Card */}
            {tab === 'overview' || tab === 'pitching' ? (
              b.mix.length > 0 ? (
                <StaffPitchMixCard mix={b.mix} mixPitches={b.mixPitches} season={season} />
              ) : (
                <section className="tm-panel" aria-label="Staff pitch mix">
                  <div className="tm-kick">Arsenal mix</div>
                  <h2 style={{ margin: '3px 0 10px', fontSize: 16, fontWeight: 700, color: C.ink }}>Staff pitch mix</h2>
                  <PendingBlock label="Staff pitch mix" />
                </section>
              )
            ) : tab === 'season' || tab === 'schedule' || tab === 'news' ? (
              <section className="tm-panel" aria-label="Division standings">
                <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8, marginBottom: 10 }}>
                  <div>
                    <div className="tm-kick">Standings</div>
                    <h2 style={{ margin: '3px 0 0', fontSize: 16, fontWeight: 700, color: C.ink }}>
                      {team.league} {team.division}
                    </h2>
                  </div>
                  <Link href="/mlb?tab=standings" className="tm-go">Full table →</Link>
                </div>
                {profile && profile.division.length > 0 ? (
                  <table className="tm-mini">
                    <thead>
                      <tr>
                        <th>Club</th>
                        <th>W-L</th>
                        <th>GB</th>
                        <th>RD</th>
                      </tr>
                    </thead>
                    <tbody>
                      {profile.division.map(d => (
                        <tr
                          key={d.id}
                          style={{
                            background: d.isMe ? C.orangeTint : 'transparent',
                            fontWeight: d.isMe ? 800 : 600,
                          }}
                        >
                          <td style={{ color: d.isMe ? C.orangeText : C.ink, fontWeight: 800 }}>{d.abbr}</td>
                          <td style={{ color: C.ink }}>{d.w}-{d.l}</td>
                          <td style={{ color: C.mute }}>{d.gb}</td>
                          <td style={{ fontWeight: 700, color: d.diff >= 0 ? C.goodText : C.badText }}>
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
                <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8, marginBottom: 8 }}>
                  <div>
                    <div className="tm-kick">Batting Lab</div>
                    <h2 style={{ margin: '3px 0 0', fontSize: 16, fontWeight: 700, color: C.ink }}>Lineup leaders</h2>
                  </div>
                  <span style={{ fontSize: 11.5, fontWeight: 600, color: C.mute }}>OPS</span>
                </div>
                {b.batters.length > 0 ? (
                  <div style={{ display: 'grid' }}>
                    {b.batters.slice(0, 5).map(p => (
                      <Link
                        key={p.id}
                        href={labPath('batting', p.id, p.name)}
                        className="tm-row-link"
                        style={num}
                      >
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 9, minWidth: 0 }}>
                          <Headshot id={p.id} name={p.name} size={28} />
                          <b style={{ fontSize: 13, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.name}</b>
                        </span>
                        <span style={{ fontSize: 13, fontWeight: 800, color: C.orangeText, flexShrink: 0 }}>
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
                <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8, marginBottom: 8 }}>
                  <div>
                    <div className="tm-kick">Farm clubs</div>
                    <h2 style={{ margin: '3px 0 0', fontSize: 16, fontWeight: 700, color: C.ink }}>MiLB affiliates</h2>
                  </div>
                </div>
                {affiliates.length > 0 ? (
                  <div style={{ display: 'grid' }}>
                    {affiliates.map(aff => (
                      <Link key={aff.id} href={`/milb/teams/${aff.slug}`} className="tm-row-link">
                        <div style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0 }}>
                          <AffiliateLogo id={aff.id} name={aff.name} abbrev={aff.abbrev} size={28} />
                          <div style={{ minWidth: 0 }}>
                            <div style={{ fontSize: 13, fontWeight: 700, color: C.ink, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {aff.name}
                            </div>
                            <div style={{ fontSize: 11, fontWeight: 700, color: C.mute }}>{aff.level}</div>
                          </div>
                        </div>
                        <span className="tm-go" style={{ flexShrink: 0 }}>Open →</span>
                      </Link>
                    ))}
                  </div>
                ) : (
                  <PendingBlock label="MiLB affiliates" />
                )}
              </section>
            ) : (
              <section className="tm-panel" aria-label="Unit percentile snapshot">
                <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8, marginBottom: 8 }}>
                  <div>
                    <div className="tm-kick">MLB percentile</div>
                    <h2 style={{ margin: '3px 0 0', fontSize: 16, fontWeight: 700, color: C.ink }}>
                      {tab === 'defense' ? 'Defense snapshot' : 'Club identity ranks'}
                    </h2>
                  </div>
                </div>
                {radarAxes.length > 0 ? (
                  <div style={{ display: 'grid', ...num }}>
                    {(tab === 'defense' ? defenseAxes : radarAxes.slice(0, 6)).map((axis, idx) => (
                      <div
                        key={axis.label}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 8,
                          padding: '8px 0',
                          borderTop: idx === 0 ? 'none' : `1px solid ${C.line}`,
                        }}
                      >
                        <span style={{ fontSize: 12.5, fontWeight: 600, color: C.body }}>{axis.label}</span>
                        <span style={{ display: 'inline-flex', alignItems: 'baseline', gap: 8 }}>
                          <b style={{ fontSize: 13, color: C.ink }}>{axis.display}</b>
                          <span style={{ fontSize: 11.5, fontWeight: 800, color: pctTextTone(axis.pct), minWidth: 32, textAlign: 'right' }}>
                            {axis.pct}p
                          </span>
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <PendingBlock label="Club percentile ranks" />
                )}
              </section>
            )}

            {/* Next Game, Defense & Park Context */}
            <section className="tm-panel" aria-label="Schedule, defense, and ballpark" style={{ overflow: 'hidden' }}>
              <div className="tm-card-band cool" style={{ marginBottom: 12 }}>
                <div className="tm-kick" style={{ color: C.blueText }}>Next game</div>
                <Link href={tabHref('schedule')} className="tm-go" style={{ color: C.blueText }}>Schedule →</Link>
              </div>
              {b.next ? (
                <div style={{ marginTop: 6 }}>
                  <div style={{ fontSize: 16, fontWeight: 700, color: C.ink }}>
                    {b.next.home ? 'vs' : 'at'} {b.next.opp}
                  </div>
                  <div style={{ fontSize: 12.5, color: C.mute, marginTop: 2, ...num }}>{when}</div>
                  <div style={{ fontSize: 13, color: C.body, marginTop: 6, lineHeight: 1.45 }}>
                    {b.next.awayTeam}: {b.next.away.name ?? 'TBA'} · {b.next.homeTeam}: {b.next.homeP.name ?? 'TBA'}
                  </div>
                  <div style={{ marginTop: 10 }}>
                    <Link href={`/mlb/${b.next.slug}`} className="tm-go">
                      Open game scout report →
                    </Link>
                  </div>
                </div>
              ) : (
                <div style={{ marginTop: 6 }}>
                  <div style={{ fontSize: 14.5, fontWeight: 700, color: C.ink }}>No upcoming game scheduled</div>
                  <div style={{ marginTop: 6 }}>
                    <Link href={tabHref('schedule')} className="tm-go">
                      View schedule →
                    </Link>
                  </div>
                </div>
              )}

              {profile && oaaMetric && (
                <div style={{ marginTop: 14, paddingTop: 12, borderTop: `1px solid ${C.line}` }}>
                  <div className="tm-kick" style={{ color: C.mute }}>
                    Defense OAA breakdown
                  </div>
                  <div style={{ fontSize: 12.5, color: C.body, marginTop: 5, lineHeight: 1.55, ...num }}>
                    {profile.oaa.map(o => `${o.label} ${o.team != null ? (o.team > 0 ? '+' : '') + o.team : '-'}`).join(' · ')}
                  </div>
                </div>
              )}

              <div style={{ marginTop: 14, paddingTop: 12, borderTop: `1px solid ${C.line}`, display: 'flex', flexWrap: 'wrap', gap: '8px 16px' }}>
                <Link href={tabHref('roster')} className="tm-go">
                  Roster &amp; moves →
                </Link>
                <a href={`https://www.mlb.com/${slug}/roster`} rel="noopener" style={{ fontSize: 12, fontWeight: 600, color: C.body, textDecoration: 'none' }}>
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
