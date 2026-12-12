'use client'

import { useState, type ReactNode } from 'react'
import Link from 'next/link'
import PlayerSearch from '@/components/PlayerSearch'
import { useAccount } from '@/components/header/useAccount'
import { useHubViewer } from '@/components/mlb-hub/HubViewerProvider'
import { TeamBadge } from '@/components/front-office/pitching/Avatar'
import { usePreviewAudience } from './HomeVersionToggle'
import HomeRedesignPitchMap from './HomeRedesignPitchMap'
import { SignedInPersonalDesk, SignedOutClubPersonalizer } from './HomePersonalDesk'
import { Headshot } from './Logo'
import LocalTime from './LocalTime'
import Thumb from './Thumb'
import { FREE_LIMITS } from '@/lib/follows/config'
import { pitchColor, pitchLabel } from '@/lib/lab/pitch-meta'
import { labPath, playerPath } from '@/lib/player-slug'
import { signupHref } from '@/lib/site'
import type { SeasonDoor } from './SeasonDoors'
import type { StripGame } from '@/lib/mlb-homepage'
import type {
  HubFarm,
  HubGame,
  HubKeyDate,
  HubLeaders,
  HubNews,
  HubShapeSpotlight,
  SeasonPhase,
} from '@/lib/mlb-hub/types'
import { C } from '@/components/team/ui'
import { COMING_SOON_LABS, PRERELEASE_HIDDEN } from '@/lib/release-flags'

// Labs held back from the live site (src/lib/release-flags.ts) keep their links (they open a Coming soon page) and carry a "Coming soon" tag.
const soon = (href: string) => PRERELEASE_HIDDEN && COMING_SOON_LABS.some(h => href === h || href.startsWith(`${h}/`) || href.startsWith(`${h}?`))
function SoonTag() {
  return <span style={{ marginLeft: 8, fontSize: 10, fontWeight: 800, letterSpacing: '.08em', textTransform: 'uppercase', color: C.orangeText, background: C.orangeTint, border: `1px solid ${C.orangeBorder}`, borderRadius: 6, padding: '1px 6px', verticalAlign: 2 }}>Coming soon</span>
}

// Pure Editorial Orange + Architectural Charcoal + Gallery White Palette (zero blue, zero yellow):
const CANVAS = '#F7F6F3'
const SURFACE = '#FFFFFF'
const SOFT = '#EFECE6'
const LINE = '#DFDCD4'
const INK = '#181715'
const BODY = '#45423C'
const MUTE = '#69645C'
const CHARCOAL = '#181715'
const CHARCOAL_LINE = '#32302B'
const CHARCOAL_MUTE = '#C2BCB2'
const ORANGE_LIGHT = '#FF8A65'
const ORANGE = '#FF5722'
const ORANGE_DARK = '#E04314'
const ORANGE_TEXT = '#C83B0E'

export type RedesignArticle = {
  id: string
  slug: string
  title: string
  excerpt: string | null
  hero_image: string | null
  published_at: string | null
  author: string | null
}

export type RedesignPitcherPreview = {
  id: number
  name: string
  team: string | null
  year: number
  spotName: string
  spotUsage: number | null
  totalPitches: number
  href: string
}

export type RedesignSequencePreview = {
  id: number
  name: string
  team: string | null
  year: number
  total: number
  topCode: string
  topPct: number
  pitches: { code: string; pct: number; n: number }[]
  href: string
}

export type RedesignBatterPreview = {
  id: number
  name: string
  team: string | null
  year: number
  spotName: string
  spotXwoba: number | null
  coldSpotName?: string | null
  coldSpotXwoba?: number | null
  totalPa: number
  cells: { key: string; className: string | null; xwoba?: number | null; pitches?: number }[]
  href: string
}

export type HomeRedesignProps = {
  year: number
  seasonPhase: SeasonPhase
  doors: SeasonDoor[]
  stripGames: StripGame[]
  stripNote: string | null
  hubGames: HubGame[]
  articles: RedesignArticle[]
  news: HubNews[]
  leaders: HubLeaders
  farm: HubFarm
  keyDates: HubKeyDate[]
  shapeSpotlight: HubShapeSpotlight | null
  pitcherPreview: RedesignPitcherPreview | null
  pitcherZoneGridSlot: ReactNode
  sequencePreview: RedesignSequencePreview | null
  batterPreview: RedesignBatterPreview | null
}

type WorkbenchTab = 'pitching' | 'hitting' | 'rules'

const QUICK_DESTINATIONS = [
  { label: 'Scout Reports', href: '/mlb/scout-reports' },
  { label: 'Pitch Shape Lab', href: '/mlb/lab/pitch-shape' },
  { label: 'Pitching Lab', href: '/mlb/lab/pitching-lab' },
  { label: 'Batting Lab', href: '/mlb/lab/batting-lab' },
  { label: 'Ask the Stats', href: '/mlb/ask' },
] as const

const RULE_SCOPES = [
  { id: 'follows', label: 'Any followed player', phrase: 'any followed player' },
  { id: 'prospects', label: 'Tracked minor-league prospects', phrase: 'a tracked prospect' },
  { id: 'league', label: 'Whole league', phrase: 'any MLB pitcher or hitter' },
] as const

const RULE_SIGNALS = [
  {
    id: 'velo_dip',
    label: 'Fastball speed dips 1.5+ mph',
    phrase: 'fastball velocity dips 1.5 mph or more in an outing',
    plan: 'Free' as const,
  },
  {
    id: 'new_pitch',
    label: 'New pitch above 5% of mix',
    phrase: 'arsenal includes a new pitch above 5% of his mix',
    plan: 'Free' as const,
  },
  {
    id: 'shape_drift',
    label: 'Pitch drifts off usual movement',
    phrase: 'pitch drifts past his seasonal movement band',
    plan: 'Pro' as const,
  },
  {
    id: 'location_shift',
    label: 'Command tightens or loosens',
    phrase: 'pitch location tightens or loosens past his usual range',
    plan: 'Pro' as const,
  },
  {
    id: 'prospect_grade',
    label: 'Prospect pitch grades 75+',
    phrase: 'minor-league pitch grades 75 or higher against MLB shapes',
    plan: 'Pro' as const,
  },
  {
    id: 'spray_shift',
    label: 'Hitter spray angle shifts',
    phrase: 'batted-ball pull rate and launch angle shift past his usual line',
    plan: 'Pro' as const,
  },
] as const

const RULE_DELIVERIES = [
  { id: 'bell', label: 'Notification bell on x9Lab', phrase: 'in your x9Lab bell' },
  { id: 'email', label: 'Bell and post-game email recap', phrase: 'in your bell and post-game email' },
] as const

const TOOL_GROUPS = [
  {
    heading: 'Pitching analysis',
    items: [
      { name: 'Pitch Shape Lab', question: 'How speed, ride, and run shape whiff rates across five levels', href: '/mlb/lab/pitch-shape' },
      { name: 'Pitching Lab', question: 'Arsenal mix, location heatmaps, hot zone overlays, and H2H', href: '/mlb/lab/pitching-lab' },
      { name: 'Sequencing Lab', question: 'Count-by-count pitch calling, transitions, and Game Plan Cards', href: '/mlb/lab/sequencing' },
    ],
  },
  {
    heading: 'Batting analysis',
    items: [
      { name: 'Batting Lab', question: 'Pitch-type splits, strike-zone damage, swing profile, and trends', href: '/mlb/lab/batting-lab' },
      { name: 'Spray Lab', question: 'Pulled fly balls and stadium walls compared against xwOBA', href: '/mlb/lab/spray' },
      { name: 'Three True Outcomes', question: 'Every hitter mapped across strikeouts, walks, and home runs', href: '/mlb/lab/true-outcomes' },
    ],
  },
  {
    heading: 'Team and game desk',
    items: [
      { name: 'Scout Reports', question: 'Pre-game matchups, bullpen availability, ABS desk, and Manager Card', href: '/mlb/scout-reports' },
      { name: 'Situational Craft', question: 'Runners-on replay simulator separating hitter contact from baserunning', href: '/mlb/lab/situational-craft' },
      { name: 'Ask the Stats', question: 'Plain-English Statcast lookups with sample sizes attached', href: '/mlb/ask' },
    ],
  },
] as const

const SCOUT_SHEET_ITEMS = [
  { title: 'Pitcher attack and zone overlay', detail: 'Where tonight’s starter lives in the zone against where the opposing lineup does damage.' },
  { title: 'Bullpen availability and leverage', detail: 'Recent pitch counts, rest days, and high-leverage arms ready for late innings.' },
  { title: 'ABS challenge desk and run game', detail: 'Umpire strike-zone tendencies, catcher pop times, and stolen-base threat rates.' },
  { title: 'Manager Card and postgame check', detail: 'Concise pre-game notes followed by box-score review and what actually played out.' },
] as const

function formatShortDate(iso: string | null): string {
  if (!iso) return ''
  const raw = /^\d{4}-\d{2}-\d{2}$/.test(iso) ? `${iso}T12:00:00Z` : iso
  const d = new Date(raw)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'America/New_York' })
}

function relativeTime(iso: string | null): string {
  if (!iso) return ''
  const t = new Date(iso).getTime()
  if (!Number.isFinite(t)) return ''
  const mins = Math.floor((Date.now() - t) / 60_000)
  if (mins < -5) return ''
  if (mins < 60) return `${Math.max(1, mins)}m ago`
  if (mins < 1440) return `${Math.floor(mins / 60)}h ago`
  return `${Math.floor(mins / 1440)}d ago`
}

function formatOps(n: number): string {
  const s = n.toFixed(3)
  return s.startsWith('0') ? s.slice(1) : s
}

function formatXwoba(n: number): string {
  const s = n.toFixed(3)
  return s.startsWith('0') ? s.slice(1) : s
}

function formatDoorLabel(raw: string): string {
  const lower = raw.toLowerCase()
  if (lower === 'aaa ops') return 'Triple-A OPS'
  return lower.charAt(0).toUpperCase() + lower.slice(1)
}

export default function HomeRedesignClient({
  year,
  seasonPhase,
  doors,
  stripGames,
  stripNote,
  hubGames,
  articles,
  news,
  leaders,
  farm,
  keyDates,
  shapeSpotlight,
  pitcherPreview,
  pitcherZoneGridSlot,
  sequencePreview,
  batterPreview,
}: HomeRedesignProps) {
  const acct = useAccount()
  const preview = usePreviewAudience()
  const hub = useHubViewer()

  const audience: 'out' | 'free' | 'pro' =
    preview !== 'auto'
      ? preview
      : acct.state === 'pro'
        ? 'pro'
        : acct.state === 'free'
          ? 'free'
          : 'out'

  const viewer = hub.viewer
  const followedTeamIds = new Set(
    (viewer?.follows ?? []).filter(f => f.kind === 'team').map(f => f.id)
  )

  const [workbenchTab, setWorkbenchTab] = useState<WorkbenchTab>('pitching')
  const [ruleScopeId, setRuleScopeId] = useState<string>(RULE_SCOPES[0].id)
  const [ruleSignalId, setRuleSignalId] = useState<string>(RULE_SIGNALS[0].id)
  const [ruleDeliveryId, setRuleDeliveryId] = useState<string>(RULE_DELIVERIES[1].id)
  const [leaderTabIdx, setLeaderTabIdx] = useState<number>(0)
  const [farmLevel, setFarmLevel] = useState<'aaa' | 'aa'>('aaa')

  const ruleScope = RULE_SCOPES.find(s => s.id === ruleScopeId) ?? RULE_SCOPES[0]
  const ruleSignal = RULE_SIGNALS.find(s => s.id === ruleSignalId) ?? RULE_SIGNALS[0]
  const ruleDelivery = RULE_DELIVERIES.find(d => d.id === ruleDeliveryId) ?? RULE_DELIVERIES[0]

  const inSeasonStrip = stripGames.length > 0
  const hasLiveGames = inSeasonStrip || hubGames.some(g => !g.final)

  const orderedHubGames = [...hubGames].sort((a, b) => {
    const aFav = followedTeamIds.has(a.away.id) || followedTeamIds.has(a.home.id) ? 1 : 0
    const bFav = followedTeamIds.has(b.away.id) || followedTeamIds.has(b.home.id) ? 1 : 0
    return bFav - aFav
  })

  const leadArticle = articles[0] ?? null
  const secondaryArticles = articles.slice(1, 5)
  const leaderGroups = leaders?.groups ?? []
  const activeLeaderGroup = leaderGroups[leaderTabIdx] ?? leaderGroups[0] ?? null
  const isPitchingBoard = activeLeaderGroup
    ? /strikeout|era/i.test(activeLeaderGroup.label)
    : false
  const farmList = farmLevel === 'aaa' ? farm.aaa : farm.aa

  const follows = viewer?.follows ?? []
  const followedPlayersCount = follows.filter(f => f.kind === 'player').length
  const followedClubsCount = follows.filter(f => f.kind === 'team').length
  const proViewer = viewer && viewer.tier === 'pro' ? viewer : null

  const mastheadHeading =
    audience !== 'out' && viewer?.team
      ? `${viewer.team.name} & your desk.`
      : audience === 'pro'
        ? 'Your morning scouting desk.'
        : audience === 'free'
          ? 'Your daily baseball desk.'
          : 'Read every game like a front office.'

  const mastheadSummary =
    audience === 'pro'
      ? `${viewer?.followsTotal ?? 0} followed · ${proViewer?.rules?.count ?? 0} active watch rules${viewer?.team?.record ? ` · ${viewer.team.name} (${viewer.team.record})` : ''}. Post-game signals, scout sheets, and full labs below.`
      : audience === 'free'
        ? `${followedPlayersCount} of ${FREE_LIMITS.player} players and ${followedClubsCount} of ${FREE_LIMITS.team} clubs followed. Post-game alerts, scout reports, and Statcast labs below.`
        : 'Daily scout reports, five-level pitch maps, and automated post-game watch alerts built on public Statcast data.'

  const ruleCtaHref =
    audience === 'out'
      ? signupHref('home_v2_rule_builder')
      : '/me/rules'

  const ruleCtaLabel =
    audience === 'out'
      ? ruleSignal.plan === 'Pro'
        ? 'Create free account to save rules'
        : 'Save this watch rule free'
      : 'Open Watch Rules'

  return (
    <div className="hr2-root">
      <style>{`
        .hr2-root {
          --t-hd: 26px;
          --t-body: 15px;
          --t-sm: 13px;
          background: ${CANVAS};
          color: ${INK};
          font-family: var(--font-redhat), system-ui, sans-serif;
        }
        .hr2-wrap {
          max-width: 1800px;
          margin: 0 auto;
          padding: 0 16px;
          box-sizing: border-box;
        }
        .hr2-h1 {
          margin: 0;
          font-size: clamp(36px, 4.4vw, 58px);
          font-weight: 800;
          letter-spacing: -0.035em;
          line-height: 0.98;
          color: ${CHARCOAL};
        }
        .hr2-h2 {
          margin: 0;
          font-size: var(--t-hd);
          font-weight: 800;
          letter-spacing: -0.02em;
          line-height: 1.14;
          color: ${INK};
        }
        .hr2-h3 {
          margin: 0;
          font-size: var(--t-body);
          font-weight: 800;
          line-height: 1.3;
          color: ${INK};
        }
        .hr2-body {
          margin: 0;
          font-size: var(--t-body);
          line-height: 1.5;
          color: ${BODY};
          max-width: 65ch;
        }
        .hr2-sm {
          margin: 0;
          font-size: var(--t-sm);
          line-height: 1.4;
          color: ${MUTE};
        }
        .hr2-stat-big {
          font-size: var(--t-hd);
          font-weight: 800;
          letter-spacing: -0.02em;
          line-height: 1.05;
          color: ${CHARCOAL};
          font-variant-numeric: tabular-nums;
        }
        .hr2-btn-primary {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          padding: 10px 18px;
          min-height: 42px;
          border-radius: 6px;
          background: ${ORANGE};
          color: #FFFFFF;
          border: 1px solid ${ORANGE};
          font-size: var(--t-body);
          font-weight: 800;
          text-decoration: none;
          white-space: nowrap;
          cursor: pointer;
          transition: background-color 180ms cubic-bezier(0.22, 1, 0.36, 1), transform 180ms cubic-bezier(0.22, 1, 0.36, 1);
        }
        .hr2-btn-primary:hover {
          background: ${ORANGE_DARK};
          transform: translateY(-1px);
        }
        .hr2-link-inline {
          font-size: var(--t-body);
          font-weight: 800;
          color: ${ORANGE_TEXT};
          text-decoration: none;
          transition: color 180ms cubic-bezier(0.22, 1, 0.36, 1);
        }
        .hr2-link-inline:hover {
          color: ${CHARCOAL};
          text-decoration: underline;
          text-underline-offset: 3px;
        }

        /* 1. Crisp Light Broadcast Scoreboard Ribbon — ZERO logo conflicts across all 30 MLB clubs */
        .hr2-slate-band {
          background: ${SOFT};
          color: ${INK};
          border-bottom: 1px solid ${LINE};
        }
        .hr2-slate-inner {
          padding-top: 10px;
          padding-bottom: 12px;
        }
        .hr2-slate-head {
          display: flex;
          align-items: baseline;
          justify-content: space-between;
          gap: 12px;
          flex-wrap: wrap;
          margin-bottom: 8px;
        }
        .hr2-slate-title {
          font-size: var(--t-sm);
          font-weight: 800;
          color: ${CHARCOAL};
        }
        .hr2-slate-track {
          display: flex;
          gap: 10px;
          overflow-x: auto;
          padding-bottom: 4px;
          -webkit-overflow-scrolling: touch;
        }
        .hr2-game-tile {
          flex: 0 0 228px;
          background: ${SURFACE};
          border: 1px solid #D8D4CA;
          border-left: 3px solid ${CHARCOAL};
          border-radius: 6px;
          padding: 9px 12px;
          color: ${INK};
          text-decoration: none;
          display: flex;
          flex-direction: column;
          gap: 5px;
          transition: border-color 180ms cubic-bezier(0.22, 1, 0.36, 1), box-shadow 180ms cubic-bezier(0.22, 1, 0.36, 1), transform 180ms cubic-bezier(0.22, 1, 0.36, 1);
        }
        .hr2-game-tile:hover {
          border-color: ${CHARCOAL};
          border-left-color: ${ORANGE};
          box-shadow: 0 6px 18px -10px rgba(24, 23, 21, 0.22);
          transform: translateY(-1px);
        }
        .hr2-game-tile-live {
          border-left-color: ${ORANGE};
        }
        .hr2-game-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          font-size: var(--t-body);
          font-variant-numeric: tabular-nums;
        }
        .hr2-club-inline {
          display: inline-flex;
          align-items: center;
          gap: 7px;
          min-width: 0;
        }
        .hr2-game-meta {
          font-size: var(--t-sm);
          color: ${MUTE};
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .hr2-game-cta {
          font-size: var(--t-sm);
          font-weight: 800;
          color: ${ORANGE_TEXT};
          margin-top: auto;
        }

        /* 2. Editorial White Masthead Band with Print Double Rule */
        .hr2-mast-band {
          background: ${SURFACE};
          border-bottom: 1px solid ${LINE};
        }
        .hr2-masthead {
          padding-top: 26px;
          padding-bottom: 22px;
          display: grid;
          grid-template-columns: minmax(0, 1.35fr) minmax(310px, 0.85fr);
          gap: 18px 40px;
          align-items: end;
        }
        .hr2-mast-right {
          display: flex;
          flex-direction: column;
          gap: 10px;
        }
        .hr2-search-row {
          display: flex;
          gap: 10px;
          align-items: center;
        }
        .hr2-search-box {
          flex: 1 1 auto;
          min-width: 0;
        }
        .hr2-search-box > div { max-width: none !important; margin: 0 !important; }
        .hr2-search-box input {
          height: 44px !important;
          border: 1px solid #CFCAC0 !important;
          border-radius: 6px !important;
          font-size: 15px !important;
          padding-left: 38px !important;
          background: ${CANVAS} !important;
        }
        .hr2-quick-links {
          display: flex;
          flex-wrap: wrap;
          gap: 4px 16px;
          align-items: center;
          font-size: var(--t-sm);
        }
        .hr2-quick-links a {
          color: ${BODY};
          font-weight: 700;
          text-decoration: none;
          transition: color 160ms cubic-bezier(0.22, 1, 0.36, 1);
        }
        .hr2-quick-links a:hover {
          color: ${ORANGE_TEXT};
          text-decoration: underline;
          text-underline-offset: 3px;
        }
        .hr2-double-rule {
          height: 4px;
          border-top: 2px solid ${CHARCOAL};
          border-bottom: 1px solid ${CHARCOAL};
        }

        /* Personalized Returning User Strip */
        .hr2-desk-strip {
          background: ${SURFACE};
          border-bottom: 1px solid ${LINE};
        }
        .hr2-desk-inner {
          padding-top: 18px;
          padding-bottom: 20px;
        }
        .hr2-desk-grid-pro {
          display: grid;
          grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr) minmax(0, 0.9fr);
          gap: 20px 28px;
          align-items: start;
        }
        .hr2-desk-grid-free {
          display: grid;
          grid-template-columns: minmax(0, 1.35fr) minmax(0, 0.85fr);
          gap: 20px 28px;
          align-items: start;
        }
        .hr2-desk-col + .hr2-desk-col {
          border-left: 1px solid ${LINE};
          padding-left: 24px;
        }
        .hr2-meter-bar {
          height: 6px;
          background: ${SOFT};
          border-radius: 3px;
          overflow: hidden;
          margin-top: 6px;
        }
        .hr2-meter-fill {
          height: 100%;
          background: ${ORANGE};
          border-radius: 3px;
        }

        /* 3. True 3-Column Front-Page Broadsheet */
        .hr2-broadsheet {
          display: grid;
          grid-template-columns: minmax(0, 1.42fr) minmax(0, 0.88fr) 316px;
          gap: 28px 32px;
          padding: 28px 0 38px;
          border-bottom: 1px solid ${LINE};
          align-items: start;
        }
        .hr2-lead-story {
          display: flex;
          flex-direction: column;
          gap: 14px;
          color: ${INK};
          text-decoration: none;
          padding-bottom: 24px;
          border-bottom: 1px solid ${LINE};
        }
        .hr2-lead-story:hover .hr2-lead-title {
          color: ${ORANGE_TEXT};
        }
        .hr2-lead-img-frame {
          width: 100%;
          aspect-ratio: 16 / 9;
          background: ${SURFACE};
          border: 1px solid ${LINE};
          border-radius: 6px;
          overflow: hidden;
        }
        .hr2-lead-img {
          width: 100%;
          height: 100%;
          object-fit: contain;
          display: block;
          background: ${SURFACE};
        }
        .hr2-lead-title {
          margin: 0;
          font-size: var(--t-hd);
          font-weight: 800;
          letter-spacing: -0.02em;
          line-height: 1.14;
          color: ${INK};
          transition: color 180ms cubic-bezier(0.22, 1, 0.36, 1);
        }
        .hr2-shape-section {
          padding-top: 24px;
        }
        .hr2-shape-grid {
          display: grid;
          grid-template-columns: minmax(230px, 270px) minmax(0, 1fr);
          gap: 18px 24px;
          align-items: start;
          margin-top: 14px;
          background: ${SURFACE};
          border: 1px solid ${LINE};
          border-top: 3px solid ${ORANGE};
          border-radius: 6px;
          padding: 18px 20px;
          box-shadow: 0 1px 2px rgba(24, 23, 21, 0.04);
        }
        .hr2-shape-meta {
          display: flex;
          flex-direction: column;
          gap: 10px;
          min-width: 0;
        }
        .hr2-shape-jump {
          margin-top: 6px;
          padding-top: 12px;
          border-top: 1px solid ${LINE};
          display: grid;
          gap: 10px;
        }
        .hr2-shape-selects, .hr2-shape-controls {
          display: flex;
          flex-wrap: wrap;
          gap: 10px 12px;
          align-items: end;
        }
        .hr2-field {
          display: flex;
          flex-direction: column;
          gap: 4px;
          font-size: var(--t-sm);
          font-weight: 700;
          color: ${MUTE};
          min-width: 128px;
          flex: 1 1 128px;
        }
        .hr2-field select {
          appearance: auto;
          background: ${SURFACE};
          border: 1px solid #CFCAC0;
          border-radius: 6px;
          padding: 8px 10px;
          font-size: var(--t-sm);
          font-weight: 700;
          color: ${INK};
          cursor: pointer;
        }

        /* Middle Editorial Wire Column */
        .hr2-wire-col {
          border-left: 1px solid ${LINE};
          padding-left: 28px;
          display: flex;
          flex-direction: column;
          gap: 26px;
          min-width: 0;
        }
        .hr2-story-row {
          display: flex;
          gap: 12px;
          padding: 12px 0;
          border-top: 1px solid ${LINE};
          color: ${INK};
          text-decoration: none;
        }
        .hr2-story-row:hover .hr2-story-row-title {
          color: ${ORANGE_TEXT};
        }
        .hr2-story-row-title {
          display: block;
          font-size: var(--t-body);
          font-weight: 700;
          line-height: 1.32;
          color: ${INK};
          transition: color 180ms cubic-bezier(0.22, 1, 0.36, 1);
        }

        /* Right Front-Office Anchor Rail */
        .hr2-rail {
          border-left: 1px solid ${LINE};
          padding-left: 28px;
          display: flex;
          flex-direction: column;
          gap: 24px;
          min-width: 0;
        }
        .hr2-rail-hook {
          background: radial-gradient(ellipse 90% 60% at 95% 0%, rgba(255, 87, 34, 0.22), transparent 65%), ${CHARCOAL};
          color: #FFFFFF;
          border-top: 3px solid ${ORANGE};
          border-radius: 6px;
          padding: 20px;
          display: flex;
          flex-direction: column;
          gap: 12px;
        }
        .hr2-rail-list {
          list-style: none;
          margin: 2px 0;
          padding: 0;
          display: grid;
          gap: 8px;
        }
        .hr2-rail-list li {
          font-size: var(--t-sm);
          line-height: 1.42;
          color: ${CHARCOAL_MUTE};
          padding-top: 8px;
          border-top: 1px solid ${CHARCOAL_LINE};
        }
        .hr2-door-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          padding: 11px 0;
          border-top: 1px solid ${LINE};
          color: ${INK};
          text-decoration: none;
        }
        .hr2-door-row:hover .hr2-door-name {
          color: ${ORANGE_TEXT};
        }
        .hr2-door-name {
          display: block;
          font-size: var(--t-body);
          font-weight: 800;
          line-height: 1.2;
          transition: color 160ms cubic-bezier(0.22, 1, 0.36, 1);
        }

        /* 4. Elevated Interactive Analysis Workbench */
        .hr2-section {
          padding: 40px 0;
          border-bottom: 1px solid ${LINE};
        }
        .hr2-workbench {
          margin-top: 18px;
          background: ${SURFACE};
          border: 1px solid ${LINE};
          border-radius: 6px;
          box-shadow: 0 1px 2px rgba(24, 23, 21, 0.04), 0 14px 36px -16px rgba(24, 23, 21, 0.10);
          overflow: hidden;
        }
        .hr2-tablist {
          display: flex;
          gap: 6px;
          padding: 0 22px;
          background: #F4F2ED;
          border-bottom: 1px solid ${LINE};
          overflow-x: auto;
        }
        .hr2-tab {
          appearance: none;
          border: 0;
          border-bottom: 3px solid transparent;
          margin-bottom: -1px;
          background: transparent;
          padding: 14px 12px 12px;
          font-size: var(--t-body);
          font-weight: 800;
          color: ${MUTE};
          cursor: pointer;
          white-space: nowrap;
          transition: color 180ms cubic-bezier(0.22, 1, 0.36, 1), border-color 180ms cubic-bezier(0.22, 1, 0.36, 1);
        }
        .hr2-tab:hover { color: ${INK}; }
        .hr2-tab[aria-selected="true"] {
          color: ${CHARCOAL};
          border-bottom-color: ${ORANGE};
        }
        .hr2-wb-body {
          padding: 26px 24px;
        }
        .hr2-wb-two {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 24px 36px;
          align-items: start;
        }
        .hr2-wb-col-sep {
          border-left: 1px solid ${LINE};
          padding-left: 32px;
        }
        .hr2-lab-split {
          display: grid;
          grid-template-columns: minmax(0, 1fr) auto;
          gap: 16px 24px;
          align-items: center;
          margin-top: 14px;
        }
        .hr2-z9 {
          display: grid;
          grid-template-columns: repeat(3, 46px);
          gap: 4px;
        }
        .hr2-z9 span {
          width: 46px;
          height: 46px;
          border-radius: 4px;
          display: block;
        }
        .hr2-rule-controls {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 14px;
          margin-top: 14px;
        }
        .hr2-rule-preview {
          margin-top: 18px;
          padding: 18px 20px;
          background: ${CANVAS};
          border-left: 3px solid ${ORANGE};
          border-radius: 0 6px 6px 0;
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 16px 24px;
          flex-wrap: wrap;
        }
        .hr2-tools-index {
          margin-top: 32px;
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 24px 32px;
        }
        .hr2-tool-col {
          border-top: 2px solid ${ORANGE};
          padding-top: 12px;
        }
        .hr2-tool-link {
          display: flex;
          justify-content: space-between;
          align-items: baseline;
          gap: 12px;
          padding: 12px 0;
          border-top: 1px solid ${LINE};
          color: ${INK};
          text-decoration: none;
        }
        .hr2-tool-link:hover .hr2-tool-name {
          color: ${ORANGE_TEXT};
        }
        .hr2-tool-arrow {
          color: ${ORANGE};
          font-weight: 800;
          flex-shrink: 0;
          transition: transform 180ms cubic-bezier(0.22, 1, 0.36, 1);
        }
        .hr2-tool-link:hover .hr2-tool-arrow {
          transform: translateX(3px);
        }
        .hr2-tool-name {
          font-size: var(--t-body);
          font-weight: 800;
          color: ${INK};
          transition: color 180ms cubic-bezier(0.22, 1, 0.36, 1);
        }

        /* 5. Architectural Charcoal & Orange Scout Reports Desk (White Medallions protect ALL 30 logos!) */
        .hr2-dark-band {
          background: radial-gradient(ellipse 75% 55% at 88% 0%, rgba(255, 87, 34, 0.16), transparent 65%), ${CHARCOAL};
          color: #FFFFFF;
          border-top: 3px solid ${ORANGE};
          padding: 44px 0;
        }
        .hr2-scout-grid {
          display: grid;
          grid-template-columns: minmax(0, 1.32fr) minmax(0, 0.88fr);
          gap: 28px 44px;
          margin-top: 22px;
          align-items: start;
        }
        .hr2-scout-row {
          display: grid;
          grid-template-columns: minmax(0, 1.15fr) minmax(0, 0.85fr) auto;
          gap: 10px 18px;
          align-items: center;
          padding: 13px 0;
          border-top: 1px solid ${CHARCOAL_LINE};
        }
        .hr2-scout-inside {
          border-left: 1px solid ${CHARCOAL_LINE};
          padding-left: 36px;
          display: flex;
          flex-direction: column;
          gap: 16px;
        }
        .hr2-scout-item {
          padding-top: 12px;
          border-top: 1px solid ${CHARCOAL_LINE};
        }

        /* 6. League Leaders & Farm Watch */
        .hr2-leaders-grid {
          display: grid;
          grid-template-columns: minmax(0, 1.5fr) minmax(300px, 0.85fr);
          gap: 28px 40px;
          align-items: start;
        }
        .hr2-table {
          width: 100%;
          border-collapse: collapse;
          margin-top: 12px;
        }
        .hr2-table th {
          text-align: left;
          font-size: var(--t-sm);
          font-weight: 700;
          color: ${MUTE};
          padding: 8px 8px 8px 0;
          border-bottom: 2px solid ${CHARCOAL};
        }
        .hr2-table td {
          padding: 10px 8px 10px 0;
          border-bottom: 1px solid ${LINE};
          font-size: var(--t-body);
          vertical-align: middle;
        }
        .hr2-table tbody tr {
          transition: background-color 140ms cubic-bezier(0.22, 1, 0.36, 1);
        }
        .hr2-table tbody tr:hover {
          background: ${SOFT};
        }
        .hr2-farm-col {
          border-left: 1px solid ${LINE};
          padding-left: 32px;
        }
        .hr2-seg {
          display: inline-grid;
          grid-template-columns: 1fr 1fr;
          background: ${SOFT};
          border: 1px solid ${LINE};
          border-radius: 6px;
          padding: 2px;
        }
        .hr2-seg-opt {
          appearance: none;
          border: 0;
          border-radius: 4px;
          padding: 5px 12px;
          background: transparent;
          font-size: var(--t-sm);
          font-weight: 800;
          color: ${MUTE};
          cursor: pointer;
          transition: background-color 180ms cubic-bezier(0.22, 1, 0.36, 1), color 180ms cubic-bezier(0.22, 1, 0.36, 1);
        }
        .hr2-seg-opt[aria-selected="true"] {
          background: ${ORANGE};
          color: #FFFFFF;
        }

        /* 7. High-Contrast Editorial Closer (White Free Sheet vs Charcoal/Orange Pro Sheet) */
        .hr2-closer-grid {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 24px;
          align-items: stretch;
        }
        .hr2-closer-light {
          background: ${SURFACE};
          border: 1px solid ${LINE};
          border-top: 3px solid ${CHARCOAL};
          border-radius: 6px;
          padding: 28px 28px 30px;
          display: flex;
          flex-direction: column;
        }
        .hr2-closer-dark {
          background: radial-gradient(ellipse 85% 60% at 90% 0%, rgba(255, 87, 34, 0.18), transparent 65%), ${CHARCOAL};
          color: #FFFFFF;
          border-top: 3px solid ${ORANGE};
          border-radius: 6px;
          padding: 28px 28px 30px;
          display: flex;
          flex-direction: column;
        }
        .hr2-check-list {
          list-style: none;
          margin: 16px 0 0;
          padding: 0;
          display: grid;
          gap: 10px;
        }
        .hr2-check-list li {
          font-size: var(--t-body);
          line-height: 1.5;
          color: ${BODY};
          padding-top: 10px;
          border-top: 1px solid ${LINE};
        }
        .hr2-check-list-dark li {
          color: ${CHARCOAL_MUTE};
          border-top-color: ${CHARCOAL_LINE};
        }
        .hr2-method-bar {
          padding: 22px 0 42px;
          display: flex;
          flex-wrap: wrap;
          justify-content: space-between;
          gap: 10px 24px;
          font-size: var(--t-sm);
          color: ${MUTE};
        }
        .hr2-method-bar a {
          color: ${CHARCOAL};
          font-weight: 700;
          text-decoration: underline;
          text-underline-offset: 3px;
        }

        @media (min-width: 1024px) {
          .hr2-wrap { padding: 0 32px; }
        }
        @media (max-width: 1240px) {
          .hr2-broadsheet {
            grid-template-columns: minmax(0, 1.45fr) 330px;
          }
          .hr2-rail {
            grid-column: 1 / -1;
            border-left: 0;
            padding-left: 0;
            border-top: 1px solid ${LINE};
            padding-top: 24px;
            display: grid;
            grid-template-columns: repeat(2, minmax(0, 1fr));
            gap: 24px;
          }
        }
        @media (max-width: 1024px) {
          .hr2-broadsheet, .hr2-leaders-grid, .hr2-scout-grid, .hr2-desk-grid-pro, .hr2-desk-grid-free, .hr2-closer-grid {
            grid-template-columns: minmax(0, 1fr);
          }
          .hr2-wire-col, .hr2-farm-col, .hr2-scout-inside, .hr2-desk-col + .hr2-desk-col {
            border-left: 0;
            padding-left: 0;
            border-top: 1px solid ${LINE};
            padding-top: 24px;
          }
          .hr2-rail {
            display: flex;
            flex-direction: column;
          }
          .hr2-scout-inside { border-top-color: ${CHARCOAL_LINE}; }
          .hr2-masthead { grid-template-columns: minmax(0, 1fr); }
          .hr2-wb-two, .hr2-tools-index {
            grid-template-columns: minmax(0, 1fr);
          }
          .hr2-wb-col-sep {
            border-left: 0;
            padding-left: 0;
            border-top: 1px solid ${LINE};
            padding-top: 24px;
          }
        }
        @media (max-width: 720px) {
          .hr2-shape-grid, .hr2-lab-split, .hr2-rule-controls {
            grid-template-columns: minmax(0, 1fr);
          }
          .hr2-search-row {
            flex-direction: column;
            align-items: stretch;
          }
          .hr2-scout-row {
            grid-template-columns: minmax(0, 1fr);
            gap: 6px;
          }
          .hr2-wb-body { padding: 18px 16px; }
          .hr2-tablist { padding: 0 12px; }
          .hr2-closer-light, .hr2-closer-dark { padding: 22px 18px; }
        }
        @media (prefers-reduced-motion: reduce) {
          .hr2-btn-primary, .hr2-link-inline, .hr2-game-tile, .hr2-lead-title,
          .hr2-story-row-title, .hr2-tab, .hr2-tool-name, .hr2-tool-arrow,
          .hr2-seg-opt, .hr2-door-name, .hr2-table tbody tr {
            transition: none;
          }
        }
      `}</style>

      {/* 1. CRISP LIGHT BROADCAST SCOREBOARD RIBBON — ZERO TEAM LOGO CONFLICTS */}
      {(inSeasonStrip || orderedHubGames.length > 0) && (
        <section className="hr2-slate-band" aria-label="Game slate and scout reports">
          <div className="hr2-wrap hr2-slate-inner">
            <div className="hr2-slate-head">
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 12, flexWrap: 'wrap' }}>
                <span className="hr2-slate-title">
                  {hasLiveGames ? 'Today’s games and scout reports' : 'Recent postseason scout and postgame reports'}
                </span>
                {stripNote && <span className="hr2-sm">{stripNote}</span>}
              </div>
              <Link href="/mlb/scout-reports" style={{ fontSize: 13, fontWeight: 800, color: ORANGE_TEXT, textDecoration: 'none' }}>
                All scout reports →
              </Link>
            </div>

            <div className="hr2-slate-track">
              {inSeasonStrip
                ? stripGames.map(g => {
                    const isFinal = g.state === 'final'
                    const awayWon = isFinal && (g.away.score ?? 0) > (g.home.score ?? 0)
                    const homeWon = isFinal && (g.home.score ?? 0) > (g.away.score ?? 0)
                    const href = isFinal ? `/mlb/${g.slug}/postgame` : `/mlb/${g.slug}/scout-report`
                    return (
                      <Link
                        key={g.gamePk}
                        href={href}
                        className={`hr2-game-tile${g.state === 'live' || g.state === 'next' ? ' hr2-game-tile-live' : ''}`}
                      >
                        <div className="hr2-game-row" style={{ fontWeight: awayWon || !isFinal ? 800 : 600, color: awayWon || !isFinal ? INK : MUTE }}>
                          <span className="hr2-club-inline">
                            <TeamBadge id={g.away.id} size={24} disc={false} />
                            <span>{g.away.abbr}</span>
                          </span>
                          <span>{isFinal ? (g.away.score ?? '') : ''}</span>
                        </div>
                        <div className="hr2-game-row" style={{ fontWeight: homeWon || !isFinal ? 800 : 600, color: homeWon || !isFinal ? INK : MUTE }}>
                          <span className="hr2-club-inline">
                            <TeamBadge id={g.home.id} size={24} disc={false} />
                            <span>{g.home.abbr}</span>
                          </span>
                          <span>{isFinal ? (g.home.score ?? '') : ''}</span>
                        </div>
                        <div className="hr2-game-meta">
                          {g.detail || g.dateLabel}
                          {!isFinal && g.state !== 'live' && !g.timeTbc && (
                            <> · <LocalTime iso={g.startIso} /></>
                          )}
                        </div>
                        <span className="hr2-game-cta">
                          {isFinal ? 'Postgame report →' : 'Pre-game scout report →'}
                        </span>
                      </Link>
                    )
                  })
                : orderedHubGames.slice(0, 8).map(g => {
                    const isFinal = !!g.final
                    const awayWon = isFinal && (g.final?.awayScore ?? 0) > (g.final?.homeScore ?? 0)
                    const homeWon = isFinal && (g.final?.homeScore ?? 0) > (g.final?.awayScore ?? 0)
                    const href = isFinal ? `/mlb/${g.slug}/postgame` : `/mlb/${g.slug}/scout-report`
                    return (
                      <Link
                        key={g.gamePk}
                        href={href}
                        className={`hr2-game-tile${!isFinal ? ' hr2-game-tile-live' : ''}`}
                      >
                        <div className="hr2-game-row" style={{ fontWeight: awayWon || !isFinal ? 800 : 600, color: awayWon || !isFinal ? INK : MUTE }}>
                          <span className="hr2-club-inline">
                            <TeamBadge id={g.away.id} size={24} disc={false} />
                            <span>{g.away.abbr}</span>
                          </span>
                          <span>{g.final ? g.final.awayScore : ''}</span>
                        </div>
                        <div className="hr2-game-row" style={{ fontWeight: homeWon || !isFinal ? 800 : 600, color: homeWon || !isFinal ? INK : MUTE }}>
                          <span className="hr2-club-inline">
                            <TeamBadge id={g.home.id} size={24} disc={false} />
                            <span>{g.home.abbr}</span>
                          </span>
                          <span>{g.final ? g.final.homeScore : ''}</span>
                        </div>
                        <div className="hr2-game-meta">
                          {g.probables.away || g.probables.home
                            ? [g.probables.away?.name, g.probables.home?.name].filter(Boolean).join(' vs ')
                            : g.timeLabel}
                        </div>
                        <span className="hr2-game-cta">
                          {isFinal ? 'Postgame report →' : 'Scout report →'}
                        </span>
                      </Link>
                    )
                  })}
            </div>
          </div>
        </section>
      )}

      {/* 2. EDITORIAL WHITE MASTHEAD BAND */}
      <div className="hr2-mast-band">
        <div className="hr2-wrap">
          <header className="hr2-masthead">
            <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
              {audience !== 'out' && viewer?.team && (
                <Link href={`/mlb/teams/${viewer.team.slug}`} aria-label={viewer.team.name} style={{ flexShrink: 0 }}>
                  <TeamBadge id={viewer.team.id} size={56} disc={false} />
                </Link>
              )}
              <div style={{ display: 'grid', gap: 8, minWidth: 0 }}>
                <h1 className="hr2-h1">{mastheadHeading}</h1>
                <p className="hr2-body">{mastheadSummary}</p>
              </div>
            </div>
            <div className="hr2-mast-right">
              <div className="hr2-search-row">
                <div className="hr2-search-box">
                  <PlayerSearch header sport="MLB" labLinks placeholder="Search any MLB or MiLB player..." />
                </div>
                {audience !== 'out' && (
                  <Link href="/me" className="hr2-btn-primary">
                    Open My x9Lab
                  </Link>
                )}
              </div>
              <nav className="hr2-quick-links" aria-label="Quick tools">
                {QUICK_DESTINATIONS.map(item => (
                  <Link key={item.href} href={item.href}>{item.label}</Link>
                ))}
              </nav>
            </div>
          </header>
          <div className="hr2-double-rule" aria-hidden="true" />
        </div>
      </div>

      {/* MY X9LAB PERSONAL NERVE CENTRE FOR SIGNED-IN FREE & PRO MEMBERS */}
      {audience !== 'out' && (
        <SignedInPersonalDesk audience={audience} viewer={viewer} />
      )}

      <div className="hr2-wrap">
        {/* 3. TRUE 3-COLUMN ATHLETIC FRONT-PAGE BROADSHEET */}
        <section className="hr2-broadsheet" aria-label="Front page lead, wire, and season pulse">
          {/* COLUMN 1: A1 LEAD STORY + LIVE PITCH SHAPE STAGE */}
          <div style={{ minWidth: 0 }}>
            {leadArticle && (
              <Link href={`/articles/${leadArticle.slug}`} className="hr2-lead-story">
                <div className="hr2-lead-img-frame">
                  {leadArticle.hero_image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={leadArticle.hero_image} alt="" className="hr2-lead-img" />
                  ) : null}
                </div>
                <div style={{ display: 'grid', gap: 8, minWidth: 0 }}>
                  <h2 className="hr2-lead-title">{leadArticle.title}</h2>
                  {leadArticle.excerpt && <p className="hr2-body">{leadArticle.excerpt}</p>}
                  <span className="hr2-sm">
                    {[leadArticle.author, formatShortDate(leadArticle.published_at)].filter(Boolean).join(' · ')}
                  </span>
                </div>
              </Link>
            )}

            <div className="hr2-shape-section">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12, flexWrap: 'wrap' }}>
                <h2 className="hr2-h2">Map any pitch across five levels</h2>
                <Link href="/mlb/lab/pitch-shape" className="hr2-link-inline">
                  Open Pitch Shape Lab →
                </Link>
              </div>
              <p className="hr2-body" style={{ marginTop: 6 }}>
                Blue marks few swings missed and red marks high whiff pockets across Majors, Triple-A, Florida State, Arizona Fall, and Spring Training.
              </p>
              <HomeRedesignPitchMap spotlight={shapeSpotlight} />
            </div>
          </div>

          {/* COLUMN 2: LATEST FROM X9LAB + AROUND THE LEAGUE WIRE */}
          <div className="hr2-wire-col">
            {secondaryArticles.length > 0 && (
              <section aria-label="Latest x9Lab articles">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 8 }}>
                  <h2 className="hr2-h3">Latest from x9Lab</h2>
                  <Link href="/articles" className="hr2-sm" style={{ fontWeight: 800, color: ORANGE_TEXT, textDecoration: 'none' }}>
                    All articles →
                  </Link>
                </div>
                {secondaryArticles.map(a => (
                  <Link key={a.id} href={`/articles/${a.slug}`} className="hr2-story-row">
                    <Thumb src={a.hero_image} size={56} />
                    <span style={{ minWidth: 0 }}>
                      <span className="hr2-story-row-title">{a.title}</span>
                      <span className="hr2-sm">{relativeTime(a.published_at) || formatShortDate(a.published_at)}</span>
                    </span>
                  </Link>
                ))}
              </section>
            )}

            {news.length > 0 && (
              <section aria-label="Around the league news">
                <h2 className="hr2-h3" style={{ marginBottom: 8 }}>Around the league</h2>
                {news.slice(0, 6).map((item, idx) => (
                  <a
                    key={`${item.url}-${idx}`}
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hr2-story-row"
                    style={{ padding: '10px 0' }}
                  >
                    <span style={{ minWidth: 0 }}>
                      <span className="hr2-story-row-title">{item.title}</span>
                      <span className="hr2-sm">
                        {[item.source, relativeTime(item.published_at)].filter(Boolean).join(' · ')}
                      </span>
                    </span>
                  </a>
                ))}
              </section>
            )}
          </div>

          {/* COLUMN 3: FRONT-OFFICE CONVERSION ANCHOR + PERSONAL CLUB PREVIEW + SEASON HEADLINE LEADERS */}
          <aside className="hr2-rail" aria-label="Account signup and season pulse">
            {audience === 'out' && (
              <>
                <div className="hr2-rail-hook">
                  <h2 className="hr2-h3" style={{ color: '#FFFFFF' }}>Build your morning scouting desk</h2>
                  <p className="hr2-sm" style={{ color: CHARCOAL_MUTE }}>
                    Free passwordless account with no card required.
                  </p>
                  <ul className="hr2-rail-list">
                    <li>Follow up to {FREE_LIMITS.player} players and {FREE_LIMITS.team} clubs on My x9Lab</li>
                    <li>Post-game alerts on 1.5+ mph velocity dips and new pitch usage</li>
                    <li>10 plain-English Ask the Stats lookups every day</li>
                  </ul>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 4 }}>
                    <Link href={signupHref('home_v2_rail')} className="hr2-btn-primary">
                      Create free account
                    </Link>
                    <Link href="/pricing" style={{ fontSize: 13, fontWeight: 700, color: ORANGE_LIGHT, textDecoration: 'underline', textUnderlineOffset: 3, textAlign: 'center' }}>
                      Compare Free and Pro plans
                    </Link>
                  </div>
                </div>
                <SignedOutClubPersonalizer />
              </>
            )}

            {doors.length > 0 && (
              <section aria-label={`${year} headline leaders`}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 8 }}>
                  <h2 className="hr2-h3">{year} leaders snapshot</h2>
                  <Link href="/mlb/stats" className="hr2-sm" style={{ fontWeight: 800, color: ORANGE_TEXT, textDecoration: 'none' }}>
                    All boards →
                  </Link>
                </div>
                {doors.map(d => (
                  <Link key={d.label} href={d.personHref} className="hr2-door-row">
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                      <Headshot id={d.personId} name={d.name} size={36} />
                      <span style={{ minWidth: 0 }}>
                        <span className="hr2-sm" style={{ display: 'block' }}>{formatDoorLabel(d.label)}</span>
                        <span className="hr2-door-name">{d.name}</span>
                        <span className="hr2-sm" style={{ display: 'block' }}>{d.team}</span>
                      </span>
                    </span>
                    <span className="hr2-stat-big" style={{ flexShrink: 0 }}>{d.value}</span>
                  </Link>
                ))}
              </section>
            )}
          </aside>
        </section>

        {/* 4. ELEVATED INTERACTIVE ANALYSIS WORKBENCH & LABS INDEX */}
        <section className="hr2-section" aria-label="Interactive baseball analysis tools">
          <div>
            <h2 className="hr2-h2">Run real analysis with every sample shown</h2>
            <p className="hr2-body" style={{ marginTop: 6 }}>
              Inspect live leader data directly inside our pitching, batting, and watch-rule tools before opening the full workspace.
            </p>
          </div>

          <div className="hr2-workbench">
            <div className="hr2-tablist" role="tablist" aria-label="Analysis tool previews">
              <button
                type="button"
                role="tab"
                className="hr2-tab"
                aria-selected={workbenchTab === 'pitching'}
                onClick={() => setWorkbenchTab('pitching')}
              >
                Pitching and sequencing
              </button>
              <button
                type="button"
                role="tab"
                className="hr2-tab"
                aria-selected={workbenchTab === 'hitting'}
                onClick={() => setWorkbenchTab('hitting')}
              >
                Hitting and damage
              </button>
              <button
                type="button"
                role="tab"
                className="hr2-tab"
                aria-selected={workbenchTab === 'rules'}
                onClick={() => setWorkbenchTab('rules')}
              >
                Post-game Watch Rules
              </button>
            </div>

            <div className="hr2-wb-body">
              {workbenchTab === 'pitching' && (
                <div className="hr2-wb-two">
                  <div>
                    <h3 className="hr2-h3">Where the strikeout leader lives in the zone</h3>
                    {pitcherPreview ? (
                      <>
                        <div className="hr2-lab-split">
                          <div style={{ display: 'grid', gap: 8 }}>
                            <Link href={pitcherPreview.href} style={{ display: 'flex', alignItems: 'center', gap: 10, color: INK, textDecoration: 'none' }}>
                              <Headshot id={pitcherPreview.id} name={pitcherPreview.name} size={44} />
                              <span>
                                <span style={{ display: 'block', fontSize: 15, fontWeight: 800 }}>{pitcherPreview.name}</span>
                                <span className="hr2-sm">{pitcherPreview.team ?? 'MLB'} · {pitcherPreview.year}</span>
                              </span>
                            </Link>
                            <div className="hr2-stat-big">
                              {pitcherPreview.spotUsage != null ? `${pitcherPreview.spotUsage.toFixed(1)}%` : pitcherPreview.spotName}
                            </div>
                            <p className="hr2-body">
                              {pitcherPreview.spotName}. His most-used zone inside the strike zone across {pitcherPreview.totalPitches.toLocaleString('en-US')} pitches.
                            </p>
                            <Link href={pitcherPreview.href} className="hr2-link-inline">
                              Open Pitching Lab →
                            </Link>
                          </div>
                          <div>{pitcherZoneGridSlot}</div>
                        </div>
                        <p className="hr2-sm" style={{ marginTop: 12 }}>
                          Catcher’s view. Darker orange shows higher usage; faded cells hold fewer than 30 pitches.
                        </p>
                      </>
                    ) : (
                      <p className="hr2-body" style={{ marginTop: 10 }}>
                        Choose any pitcher in the Pitching Lab to inspect location heatmaps, arsenal usage, and count splits.{' '}
                        <Link href="/mlb/lab/pitching-lab" className="hr2-link-inline">Open Pitching Lab →</Link>
                      </p>
                    )}
                  </div>

                  <div className="hr2-wb-col-sep">
                    <h3 className="hr2-h3">What he throws on 0-0 counts</h3>
                    {sequencePreview ? (
                      <div style={{ display: 'grid', gap: 12, marginTop: 14 }}>
                        <div className="hr2-stat-big">
                          {sequencePreview.topPct.toFixed(1)}% {pitchLabel(sequencePreview.topCode)}
                        </div>
                        <p className="hr2-body">
                          First-pitch mix for {sequencePreview.name} across {sequencePreview.total.toLocaleString('en-US')} 0-0 pitches in {sequencePreview.year}.
                        </p>
                        <div aria-hidden="true" style={{ display: 'flex', height: 20, borderRadius: 4, overflow: 'hidden', background: SOFT }}>
                          {sequencePreview.pitches.map(p => (
                            <span key={p.code} style={{ width: `${p.pct}%`, background: pitchColor(p.code) }} />
                          ))}
                        </div>
                        <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexWrap: 'wrap', gap: '8px 16px' }}>
                          {sequencePreview.pitches.filter(p => p.pct >= 5).map(p => (
                            <li key={p.code} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
                              <span aria-hidden="true" style={{ width: 10, height: 10, borderRadius: 2, background: pitchColor(p.code), display: 'inline-block' }} />
                              <span>{p.code} {pitchLabel(p.code)}</span>
                              <span style={{ color: MUTE }}>{p.pct.toFixed(0)}%</span>
                            </li>
                          ))}
                        </ul>
                        <Link href={sequencePreview.href} className="hr2-link-inline">
                          {soon('/mlb/lab/sequencing') ? 'Sequencing Lab: coming soon →' : 'Open Sequencing Lab →'}
                        </Link>
                      </div>
                    ) : (
                      <p className="hr2-body" style={{ marginTop: 10 }}>
                        Inspect count-by-count pitch calling, transition matrices, and printable catcher Game Plan Cards.{' '}
                        <Link href="/mlb/lab/sequencing" className="hr2-link-inline">{soon('/mlb/lab/sequencing') ? 'Sequencing Lab: coming soon →' : 'Open Sequencing Lab →'}</Link>
                      </p>
                    )}
                  </div>
                </div>
              )}

              {workbenchTab === 'hitting' && (
                <div className="hr2-wb-two">
                  <div>
                    <h3 className="hr2-h3">Where the home-run leader does damage</h3>
                    {batterPreview ? (
                      <div className="hr2-lab-split">
                        <div style={{ display: 'grid', gap: 8 }}>
                          <Link href={batterPreview.href} style={{ display: 'flex', alignItems: 'center', gap: 10, color: INK, textDecoration: 'none' }}>
                            <Headshot id={batterPreview.id} name={batterPreview.name} size={44} />
                            <span>
                              <span style={{ display: 'block', fontSize: 15, fontWeight: 800 }}>{batterPreview.name}</span>
                              <span className="hr2-sm">{batterPreview.team ?? 'MLB'} · {batterPreview.year}</span>
                            </span>
                          </Link>
                          <div className="hr2-stat-big">
                            {batterPreview.spotXwoba != null ? `${formatXwoba(batterPreview.spotXwoba)} xwOBA` : batterPreview.spotName}
                          </div>
                          <p className="hr2-body">
                            Hot zone in the {batterPreview.spotName} across {batterPreview.totalPa.toLocaleString('en-US')} plate appearances.
                          </p>
                          <Link href={batterPreview.href} className="hr2-link-inline">
                            Open Batting Lab →
                          </Link>
                        </div>
                        <div>
                          <div className="hr2-z9" aria-label={`${batterPreview.name} xwOBA by strike zone`}>
                            {batterPreview.cells.map(c => (
                              <span
                                key={c.key}
                                className={c.className ?? undefined}
                                style={c.className ? undefined : { background: CANVAS, boxShadow: `inset 0 0 0 1px ${LINE}` }}
                              />
                            ))}
                          </div>
                          <p className="hr2-sm" style={{ marginTop: 8 }}>
                            Blue: lower xwOBA · Red: higher xwOBA
                          </p>
                        </div>
                      </div>
                    ) : (
                      <p className="hr2-body" style={{ marginTop: 10 }}>
                        Inspect every hitter’s strike-zone xwOBA, pitch-type splits, and swing decisions.{' '}
                        <Link href="/mlb/lab/batting-lab" className="hr2-link-inline">Open Batting Lab →</Link>
                      </p>
                    )}
                  </div>

                  <div className="hr2-wb-col-sep">
                    <h3 className="hr2-h3">Go deeper on batted balls and game situations</h3>
                    <div style={{ marginTop: 10 }}>
                      {[
                        {
                          name: 'Spray Lab',
                          desc: 'See which hitters gain or lose runs from pulled fly balls meeting closer stadium walls compared with standard xwOBA.',
                          href: '/mlb/lab/spray',
                        },
                        {
                          name: 'Situational Craft',
                          desc: 'Replay runners-on plate appearances with league-average baserunners to separate hitter contact from base-running speed.',
                          href: '/mlb/lab/situational-craft',
                        },
                        {
                          name: 'Three True Outcomes Lab',
                          desc: 'Plot every hitter between strikeouts, walks, and home runs and repaint the triangle by exit velocity or barrel rate.',
                          href: '/mlb/lab/true-outcomes',
                        },
                      ].map(tool => (
                        <Link key={tool.href} href={tool.href} className="hr2-tool-link">
                          <div>
                            <div className="hr2-tool-name">{tool.name}{soon(tool.href) && <SoonTag />}</div>
                            <p className="hr2-sm" style={{ marginTop: 2 }}>{tool.desc}</p>
                          </div>
                          <span className="hr2-tool-arrow">→</span>
                        </Link>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {workbenchTab === 'rules' && (
                <div>
                  <h3 className="hr2-h3">Build an automated post-game watch rule</h3>
                  <p className="hr2-body" style={{ marginTop: 6 }}>
                    Instead of checking box scores every morning, let x9Lab notify you when a pitcher’s velocity, shape, or pitch mix shifts.
                  </p>
                  <div className="hr2-rule-controls">
                    <label className="hr2-field">
                      <span>Who to watch</span>
                      <select value={ruleScopeId} onChange={e => setRuleScopeId(e.target.value)}>
                        {RULE_SCOPES.map(s => (
                          <option key={s.id} value={s.id}>{s.label}</option>
                        ))}
                      </select>
                    </label>
                    <label className="hr2-field">
                      <span>Signal to flag</span>
                      <select value={ruleSignalId} onChange={e => setRuleSignalId(e.target.value)}>
                        {RULE_SIGNALS.map(s => (
                          <option key={s.id} value={s.id}>{s.label} ({s.plan})</option>
                        ))}
                      </select>
                    </label>
                    <label className="hr2-field">
                      <span>Delivery</span>
                      <select value={ruleDeliveryId} onChange={e => setRuleDeliveryId(e.target.value)}>
                        {RULE_DELIVERIES.map(d => (
                          <option key={d.id} value={d.id}>{d.label}</option>
                        ))}
                      </select>
                    </label>
                  </div>

                  <div className="hr2-rule-preview">
                    <div style={{ minWidth: 0, flex: '1 1 320px' }}>
                      <p className="hr2-body" style={{ color: INK, fontWeight: 700, maxWidth: 'none' }}>
                        Alert me when {ruleScope.phrase}’s {ruleSignal.phrase}, delivered {ruleDelivery.phrase}.
                      </p>
                      <p className="hr2-sm" style={{ marginTop: 4 }}>
                        Included with {ruleSignal.plan} accounts. Every alert links directly to the outing and sample behind it.
                      </p>
                    </div>
                    <Link href={ruleCtaHref} className="hr2-btn-primary">
                      {ruleCtaLabel}
                    </Link>
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="hr2-tools-index" aria-label="All x9Lab analysis tools">
            {TOOL_GROUPS.map(group => (
              <div key={group.heading} className="hr2-tool-col">
                <h3 className="hr2-h3" style={{ marginBottom: 10 }}>{group.heading}</h3>
                {group.items.map(item => (
                  <Link key={item.href} href={item.href} className="hr2-tool-link">
                    <div style={{ minWidth: 0 }}>
                      <div className="hr2-tool-name">{item.name}{soon(item.href) && <SoonTag />}</div>
                      <p className="hr2-sm" style={{ marginTop: 2 }}>{item.question}</p>
                    </div>
                    <span className="hr2-tool-arrow">→</span>
                  </Link>
                ))}
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* 5. ATMOSPHERIC MARINE NAVY SCOUT REPORTS DESK — WHITE DISC MEDALLIONS PROTECT ALL 30 LOGOS */}
      <section className="hr2-dark-band" aria-label="Pre-game scout reports desk">
        <div className="hr2-wrap">
          <h2 className="hr2-h2" style={{ color: '#FFFFFF' }}>
            {hasLiveGames ? 'Today’s games with pre-game scout reports' : 'Pre-game scout reports and postgame sheets'}
          </h2>
          <p className="hr2-body" style={{ color: CHARCOAL_MUTE, marginTop: 6 }}>
            {hasLiveGames
              ? 'Open any matchup for starter attack zones, bullpen availability, lineup handedness notes, and the Manager Card.'
              : 'Browse full-season scout reports by league, club, or date while games are away, or revisit postseason matchups below.'}
          </p>

          <div className="hr2-scout-grid">
            <div>
              {orderedHubGames.length > 0 ? (
                orderedHubGames.slice(0, 6).map(g => {
                  const isFinal = !!g.final
                  const awayWon = isFinal && (g.final?.awayScore ?? 0) > (g.final?.homeScore ?? 0)
                  const homeWon = isFinal && (g.final?.homeScore ?? 0) > (g.final?.awayScore ?? 0)
                  return (
                    <div key={g.gamePk} className="hr2-scout-row">
                      <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap', fontSize: 15, fontVariantNumeric: 'tabular-nums' }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontWeight: awayWon || !isFinal ? 800 : 600, color: awayWon || !isFinal ? '#FFFFFF' : CHARCOAL_MUTE }}>
                          <TeamBadge id={g.away.id} size={28} disc />
                          <span>{g.away.abbr}</span>
                          {isFinal && <span>{g.final?.awayScore}</span>}
                        </span>
                        <span style={{ color: CHARCOAL_MUTE, fontWeight: 500 }}>at</span>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontWeight: homeWon || !isFinal ? 800 : 600, color: homeWon || !isFinal ? '#FFFFFF' : CHARCOAL_MUTE }}>
                          <TeamBadge id={g.home.id} size={28} disc />
                          <span>{g.home.abbr}</span>
                          {isFinal && <span>{g.final?.homeScore}</span>}
                        </span>
                      </div>

                      <div className="hr2-sm" style={{ color: CHARCOAL_MUTE }}>
                        {g.probables.away || g.probables.home
                          ? `${g.probables.away?.name ?? 'TBD'} vs ${g.probables.home?.name ?? 'TBD'}`
                          : g.timeLabel}
                      </div>

                      <div style={{ display: 'flex', gap: 16, alignItems: 'center', whiteSpace: 'nowrap' }}>
                        <Link
                          href={`/mlb/${g.slug}/scout-report`}
                          style={{ fontSize: 15, fontWeight: 800, color: ORANGE_LIGHT, textDecoration: 'none' }}
                        >
                          Scout report →
                        </Link>
                        {isFinal && (
                          <Link
                            href={`/mlb/${g.slug}/postgame`}
                            style={{ fontSize: 13, fontWeight: 700, color: '#FFFFFF', textDecoration: 'underline', textUnderlineOffset: 3 }}
                          >
                            Postgame
                          </Link>
                        )}
                      </div>
                    </div>
                  )
                })
              ) : (
                <p className="hr2-body" style={{ color: CHARCOAL_MUTE, paddingTop: 12, borderTop: `1px solid ${CHARCOAL_LINE}` }}>
                  Every regular-season and postseason scout report remains archived and searchable by club or date.
                </p>
              )}
            </div>

            <div className="hr2-scout-inside">
              <h3 className="hr2-h3" style={{ color: '#FFFFFF' }}>Inside every Scout Report</h3>
              <div>
                {SCOUT_SHEET_ITEMS.map(item => (
                  <div key={item.title} className="hr2-scout-item">
                    <div style={{ fontSize: 15, fontWeight: 800, color: '#FFFFFF' }}>{item.title}</div>
                    <p className="hr2-sm" style={{ color: CHARCOAL_MUTE, marginTop: 3 }}>{item.detail}</p>
                  </div>
                ))}
              </div>
              <div style={{ paddingTop: 4 }}>
                <Link href="/mlb/scout-reports" className="hr2-btn-primary">
                  Browse all scout reports
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="hr2-wrap">
        {/* 6. INTERACTIVE LEAGUE LEADERS & FARM WATCH */}
        {(leaderGroups.length > 0 || farm.aaa.length > 0 || farm.aa.length > 0) && (
          <section className="hr2-section" aria-label="Season leaders and minor league farm watch">
            <div className="hr2-leaders-grid">
              <div style={{ minWidth: 0 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12, flexWrap: 'wrap' }}>
                  <h2 className="hr2-h2">
                    {leaders?.season ?? year} {leaders?.board === 'postseason' ? 'Postseason' : 'MLB'} leaders
                  </h2>
                  <Link href="/mlb/stats" className="hr2-link-inline">
                    Full leaderboards →
                  </Link>
                </div>

                {leaderGroups.length > 0 && (
                  <>
                    <div className="hr2-tablist" role="tablist" aria-label="Leaderboard category" style={{ background: 'transparent', padding: '8px 0 0', marginTop: 6 }}>
                      {leaderGroups.map((g, i) => (
                        <button
                          key={g.label}
                          type="button"
                          role="tab"
                          className="hr2-tab"
                          aria-selected={leaderTabIdx === i}
                          onClick={() => setLeaderTabIdx(i)}
                        >
                          {g.label}
                        </button>
                      ))}
                    </div>

                    {activeLeaderGroup && (
                      <table className="hr2-table">
                        <thead>
                          <tr>
                            <th style={{ width: 34 }}>#</th>
                            <th>Player</th>
                            <th>Club</th>
                            <th style={{ textAlign: 'right' }}>{activeLeaderGroup.label}</th>
                            <th style={{ textAlign: 'right' }}>Lab</th>
                          </tr>
                        </thead>
                        <tbody>
                          {activeLeaderGroup.rows.slice(0, 8).map((row, idx) => {
                            const href = labPath(isPitchingBoard ? 'pitching' : 'batting', row.id, row.name)
                            return (
                              <tr key={`${activeLeaderGroup.label}-${row.id}`}>
                                <td style={{ color: MUTE, fontWeight: 700 }}>{idx + 1}</td>
                                <td>
                                  <Link href={href} style={{ display: 'inline-flex', alignItems: 'center', gap: 10, color: INK, textDecoration: 'none', fontWeight: 800 }}>
                                    <Headshot id={row.id} name={row.name} size={32} />
                                    <span>{row.name}</span>
                                  </Link>
                                </td>
                                <td style={{ color: MUTE, fontWeight: 700 }}>{row.team}</td>
                                <td style={{ textAlign: 'right', fontWeight: 800 }}>{row.value}</td>
                                <td style={{ textAlign: 'right' }}>
                                  <Link href={href} className="hr2-sm" style={{ fontWeight: 800, color: ORANGE_TEXT, textDecoration: 'none', whiteSpace: 'nowrap' }}>
                                    Inspect →
                                  </Link>
                                </td>
                              </tr>
                            )
                          })}
                        </tbody>
                      </table>
                    )}
                  </>
                )}
              </div>

              <div className="hr2-farm-col">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                  <h2 className="hr2-h3">Minor-league OPS leaders</h2>
                  <div className="hr2-seg" role="tablist" aria-label="Minor league level">
                    <button
                      type="button"
                      role="tab"
                      className="hr2-seg-opt"
                      aria-selected={farmLevel === 'aaa'}
                      onClick={() => setFarmLevel('aaa')}
                    >
                      Triple-A
                    </button>
                    <button
                      type="button"
                      role="tab"
                      className="hr2-seg-opt"
                      aria-selected={farmLevel === 'aa'}
                      onClick={() => setFarmLevel('aa')}
                    >
                      Double-A
                    </button>
                  </div>
                </div>

                {farmList.length > 0 ? (
                  <div style={{ marginTop: 12 }}>
                    {farmList.slice(0, 5).map(p => (
                      <Link
                        key={`${p.level}-${p.playerId}`}
                        href={playerPath(p.playerId, p.name)}
                        style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '10px 0', borderTop: `1px solid ${LINE}`, color: INK, textDecoration: 'none' }}
                      >
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                          <Headshot id={p.playerId} name={p.name} size={32} />
                          <span style={{ minWidth: 0 }}>
                            <span style={{ display: 'block', fontSize: 15, fontWeight: 800 }}>{p.name}</span>
                            <span className="hr2-sm">{p.team} · {p.level}</span>
                          </span>
                        </span>
                        <span style={{ fontSize: 15, fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}>
                          {formatOps(p.ops)} OPS
                        </span>
                      </Link>
                    ))}
                    <Link
                      href={`/mlb/stats?tab=batting&level=${farmLevel === 'aaa' ? 11 : 12}&season=${year}`}
                      className="hr2-link-inline"
                      style={{ display: 'inline-block', marginTop: 12 }}
                    >
                      Full {farmLevel.toUpperCase()} board →
                    </Link>
                  </div>
                ) : (
                  <p className="hr2-sm" style={{ marginTop: 12 }}>
                    Minor-league leaderboards refresh once seasonal plate-appearance minimums are reached.
                  </p>
                )}

                {keyDates.length > 0 && (
                  <div style={{ marginTop: 28, paddingTop: 20, borderTop: `1px solid ${LINE}` }}>
                    <h3 className="hr2-h3" style={{ marginBottom: 8 }}>Upcoming calendar</h3>
                    {keyDates.slice(0, 4).map(kd => (
                      <div key={`${kd.date}-${kd.label}`} style={{ padding: '9px 0', borderTop: `1px solid ${LINE}`, display: 'flex', justifyContent: 'space-between', gap: 12 }}>
                        <span style={{ fontSize: 15, fontWeight: 700, color: INK }}>{kd.label}</span>
                        <span className="hr2-sm" style={{ whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>{formatShortDate(kd.date)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </section>
        )}

        {/* 7. HIGH-CONTRAST EDITORIAL MEMBERSHIP & RETENTION CLOSER */}
        <section className="hr2-section" aria-label="Membership and account tools">
          {audience === 'out' && (
            <div className="hr2-closer-grid">
              <div className="hr2-closer-light">
                <h2 className="hr2-h2">Build your free baseball desk</h2>
                <p className="hr2-body" style={{ marginTop: 8 }}>
                  Passwordless email sign-in with no card required. Save the players and clubs you check every morning.
                </p>
                <ul className="hr2-check-list">
                  <li>Follow up to {FREE_LIMITS.player} players and {FREE_LIMITS.team} clubs on My x9Lab</li>
                  <li>Automated post-game Watch Rules for 1.5+ mph fastball dips, new pitches, and roster moves</li>
                  <li>Four-seam and Sweeper movement maps across all five tracked pro levels</li>
                  <li>10 plain-English Ask the Stats lookups every day plus pre-game scout summaries</li>
                </ul>
                <div style={{ marginTop: 'auto', paddingTop: 22 }}>
                  <Link href={signupHref('home_v2_closer')} className="hr2-btn-primary">
                    Create free account
                  </Link>
                </div>
              </div>

              <div className="hr2-closer-dark">
                <h2 className="hr2-h2" style={{ color: '#FFFFFF' }}>Go deeper with Pro</h2>
                <p className="hr2-body" style={{ color: CHARCOAL_MUTE, marginTop: 8 }}>
                  Designed for fans, scouts, and fantasy managers who want the full front-office toolset without caps.
                </p>
                <ul className="hr2-check-list hr2-check-list-dark">
                  <li>Unlimited player and club follows across Majors and minor leagues</li>
                  <li>Pitch-shape drift, location shift, hitter spray shift, and 75+ prospect email alerts</li>
                  <li>All eight pitch types, 3D Plate View trajectories, and side-by-side Pitcher Compare</li>
                  <li>Full Pre-Game Scout Reports (ABS, Run Game, Defense, Pitcher Attack, Lineup vs SP, Manager Card)</li>
                </ul>
                <div style={{ marginTop: 'auto', paddingTop: 22 }}>
                  <Link href="/pricing" style={{ fontSize: 15, fontWeight: 800, color: ORANGE_LIGHT, textDecoration: 'none' }}>
                    Compare Free and Pro plans →
                  </Link>
                </div>
              </div>
            </div>
          )}

          {audience === 'free' && (
            <div className="hr2-closer-grid">
              <div className="hr2-closer-light">
                <h2 className="hr2-h2">Unlock the full front-office desk</h2>
                <p className="hr2-body" style={{ marginTop: 8 }}>
                  Your Free account tracks {followedPlayersCount} of {FREE_LIMITS.player} players and {followedClubsCount} of {FREE_LIMITS.team} clubs. Pro removes every cap and opens automated shape-drift alerts.
                </p>
                <div style={{ marginTop: 'auto', paddingTop: 22 }}>
                  <Link href="/pricing" className="hr2-btn-primary">
                    Upgrade to Pro
                  </Link>
                </div>
              </div>
              <div className="hr2-closer-dark">
                <h3 className="hr2-h3" style={{ color: '#FFFFFF' }}>What opens immediately on Pro</h3>
                <ul className="hr2-check-list hr2-check-list-dark">
                  <li>Unlimited follows and automated post-game pitch-shape drift and 75+ prospect alerts</li>
                  <li>All eight pitch types across five levels plus 3D Plate View and Multi-Pitcher Compare</li>
                  <li>Hot Zone Overlays, Stuff on a 100 scale, game-by-game Trends, and individual Spray charts</li>
                  <li>Full Pre-Game Scout Reports, Second Look, Trend Explorer, and unlimited Ask the Stats</li>
                </ul>
              </div>
            </div>
          )}

          {audience === 'pro' && (
            <div className="hr2-closer-grid">
              <div className="hr2-closer-light">
                <h2 className="hr2-h2">Pro tools ready for today</h2>
                <p className="hr2-body" style={{ marginTop: 8 }}>
                  Jump straight into your saved workspaces, post-game rules, or multi-week trend boards.
                </p>
              </div>
              <div className="hr2-closer-light">
                <div style={{ display: 'grid' }}>
                  {[
                    { name: 'Trend Explorer', desc: 'Rolling Statcast velocity, whiff, and exit-velocity curves', href: '/me/trends' },
                    { name: 'Watch Rules', desc: 'Configure shape-drift, location, spray, and 75+ prospect alerts', href: '/me/rules' },
                    { name: 'Sequencing Game Plan Cards', desc: 'Printable count-by-count pitch calling sheets', href: '/mlb/lab/sequencing/game-plan' },
                    { name: 'Pitch Shape Compare', desc: 'Overlay multiple MLB and minor-league arms on one movement map', href: '/mlb/lab/pitch-shape' },
                  ].map(item => (
                    <Link key={item.href} href={item.href} className="hr2-tool-link">
                      <div>
                        <div className="hr2-tool-name">{item.name}{soon(item.href) && <SoonTag />}</div>
                        <p className="hr2-sm" style={{ marginTop: 2 }}>{item.desc}</p>
                      </div>
                      <span className="hr2-tool-arrow">→</span>
                    </Link>
                  ))}
                </div>
              </div>
            </div>
          )}
        </section>

        {/* METHODOLOGY BAR */}
        <div className="hr2-method-bar">
          <span>
            Built on Baseball Savant / Statcast pitch data and the MLB Stats API ({seasonPhase} view). Sample sizes appear beside every figure.
          </span>
          <span>
            <Link href="/how-it-works">How the numbers work</Link>
            {' · '}
            <Link href="/mlb/glossary">Glossary</Link>
            {' · '}
            <Link href="/how-it-works#sample-size">Sample minimums</Link>
            {' · '}
            <Link href="/mlb/lab/pitch-shape/guide">Pitch Shape Guide</Link>
          </span>
        </div>
      </div>
    </div>
  )
}
