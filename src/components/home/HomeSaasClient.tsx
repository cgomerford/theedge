'use client'

import { useEffect, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowRight, Check } from 'lucide-react'
import PlayerSearch from '@/components/PlayerSearch'
import { useAccount } from '@/components/header/useAccount'
import { openSignup } from '@/components/signup/openSignup'
import HomeRedesignPitchMap from './HomeRedesignPitchMap'
import HomeDeviceShowcase from './HomeDeviceShowcase'
import { Headshot } from './Logo'
import { pitchColor, pitchLabel } from '@/lib/lab/pitch-meta'
import {
  FOUNDING,
  FOUNDING_LIMIT,
  FOUNDING_MONTHLY,
  FREE_FOLLOW_LIMITS,
  STANDARD,
  formatPrice,
} from '@/lib/pricing'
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
import type {
  RedesignArticle,
  RedesignBatterPreview,
  RedesignPitcherPreview,
  RedesignSequencePreview,
} from './HomeRedesignClient'

const FONT = 'var(--font-redhat), system-ui, sans-serif'
const CREAM = '#FAF8F3'
const SURFACE = '#FFFFFF'
const SAND = '#F3EFE6'
const LINE = '#E7E2D8'
const LINE_STRONG = '#DDD5C7'
const INK = '#231F1B'
const BODY = '#5B5347'
const MUTE = '#7B7266'
const ORANGE = '#FF5722'
const ORANGE_DARK = '#E04314'
const ORANGE_TEXT = '#C83B0E'
const ORANGE_TINT = '#FFF2EC'
const ORANGE_BORDER = '#FFD4C2'
const GOOD = '#1D9E75'
const COOL_BLUE = '#3F7CC4'

export type HomeSaasProps = {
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

type HeroTab = 'shape' | 'pitching' | 'batting' | 'dashboard'
type TourKey = 'results' | 'talent' | 'story' | 'levels'
type DeepLabKey = 'pitching' | 'batting'
type MePreviewPane = 'overview' | 'trends' | 'rules' | 'compare' | 'graphs'

const LEVEL_LINKS = [
  { label: 'MLB', href: '/mlb/lab/pitch-shape' },
  { label: 'Triple-A', href: '/mlb/lab/pitch-shape?level=aaa' },
  { label: 'Florida State', href: '/mlb/lab/pitch-shape?level=fsl' },
  { label: 'Arizona Fall', href: '/mlb/lab/pitch-shape?level=afl' },
  { label: 'Spring Training', href: '/mlb/lab/pitch-shape?level=spring' },
] as const

const TOUR_STEPS: {
  key: TourKey
  tab: string
  detail: string
  image: string
  alt: string
  href: string
  cta: string
  badge: string
}[] = [
  {
    key: 'results',
    tab: 'Every Pitch Mapped to Results',
    detail:
      'Click any movement square on the ride-and-run map to see Shape Score, runs saved per 100 pitches, whiff rate, wOBA, and every pitcher throwing that shape.',
    image: '/guide/pitch-shape/map-hover.webp',
    alt: 'Pitch Shape Lab movement heatmap showing Shape Score, runs saved, whiff rate, and pitchers throwing that shape',
    href: '/mlb/lab/pitch-shape',
    cta: 'Open Pitch Shape Lab',
    badge: 'Four-seam & Sweeper free',
  },
  {
    key: 'talent',
    tab: 'Uncover Hidden Talent',
    detail:
      'Filter the entire league for arms whose pitch shapes save runs even when surface ERA trails behind. Hide household names to surface under-rostered breakouts early.',
    image: '/guide/pitch-shape/pick-pitcher.webp',
    alt: 'Pitch Shape Lab talent finder filtering for pitchers with strong shapes whose surface results trail their stuff',
    href: '/mlb/lab/pitch-shape',
    cta: 'Open Talent Finder',
    badge: 'Shape vs. ERA',
  },
  {
    key: 'story',
    tab: 'Full Pitcher Story',
    detail:
      'Open any tracked arm on his club banner to inspect his speed, ride, run, league peers, and why his actual results beat or trail what his shape produces.',
    image: '/guide/pitch-shape/v3-pitcher-top.jpg',
    alt: 'Pitcher profile story inside Pitch Shape Lab showing full arsenal numbers and tabs',
    href: '/mlb/lab/pitch-shape',
    cta: 'Inspect a pitcher',
    badge: 'Every MLB & minor-league arm',
  },
  {
    key: 'levels',
    tab: '5 Levels Side by Side',
    detail:
      'Read MLB, Triple-A, Florida State, Arizona Fall, and Spring Training movement clouds on one shared scale to evaluate prospects long before their debut.',
    image: '/guide/pitch-shape/maps-side-by-side.png',
    alt: 'Five pro baseball pitch-shape heatmaps side by side on one unified scale',
    href: '/mlb/lab/pitch-shape?level=aaa',
    cta: 'Compare all 5 levels',
    badge: 'All 5 levels live',
  },
]

type LabTabItem = { name: string; seg: string; access: 'Open' | 'Free account' | 'Pro' }
type LabGroupSpec = { group: string; summary: string; tabs: LabTabItem[] }

const PITCHING_LAB_GROUPS: LabGroupSpec[] = [
  {
    group: 'Profile',
    summary: 'Full arsenal mix, velocity bands, spin, release height, movement shape, and stuff grades for every arm.',
    tabs: [
      { name: 'Overview', seg: '', access: 'Open' },
      { name: 'Arsenal', seg: 'arsenal', access: 'Open' },
      { name: 'Shape', seg: 'shape', access: 'Open' },
      { name: 'Stuff', seg: 'stuff', access: 'Pro' },
    ],
  },
  {
    group: 'Execution',
    summary: 'Catcher-view location grids, pitch-after-pitch sequencing by count, and overlays on opposing hitter hot zones.',
    tabs: [
      { name: 'Location Lab', seg: 'location', access: 'Open' },
      { name: 'Sequencing', seg: 'sequencing', access: 'Pro' },
      { name: 'Hot Zone Overlay', seg: 'overlay', access: 'Pro' },
    ],
  },
  {
    group: 'Context',
    summary: 'Movement-twin comps, minor-league level history, career head-to-head matchups, and outing-by-outing trends.',
    tabs: [
      { name: 'Similar Pitchers', seg: 'similar', access: 'Open' },
      { name: 'Levels', seg: 'levels', access: 'Open' },
      { name: 'H2H', seg: 'h2h', access: 'Pro' },
      { name: 'Trends', seg: 'trends', access: 'Pro' },
    ],
  },
]

const BATTING_LAB_GROUPS: LabGroupSpec[] = [
  {
    group: 'Profile',
    summary: 'Performance against every pitch type, exit quality, bat speed, and swing mechanics with sample counts.',
    tabs: [
      { name: 'Overview', seg: '', access: 'Open' },
      { name: 'vs Pitch Type', seg: 'arsenal', access: 'Open' },
      { name: 'Contact', seg: 'contact', access: 'Free account' },
      { name: 'Swing', seg: 'swing', access: 'Free account' },
    ],
  },
  {
    group: 'Discipline & Zones',
    summary: 'Chase vs. take approach, catcher-view location results, damage-zone overlays, and park-adjusted spray charts.',
    tabs: [
      { name: 'Approach', seg: 'approach', access: 'Free account' },
      { name: 'Location Lab', seg: 'location', access: 'Open' },
      { name: 'Hot Zone Overlay', seg: 'hot-zones', access: 'Pro' },
      { name: 'Spray', seg: 'spray', access: 'Free account' },
    ],
  },
  {
    group: 'Matchups & Trends',
    summary: 'How pitchers sequence him across counts, LHP/RHP platoon splits, three-true-outcomes profile, H2H, and rolling form.',
    tabs: [
      { name: 'Platoon', seg: 'platoon', access: 'Free account' },
      { name: 'Outcomes', seg: 'outcomes', access: 'Free account' },
      { name: 'Sequencing', seg: 'sequencing', access: 'Pro' },
      { name: 'H2H', seg: 'h2h', access: 'Pro' },
      { name: 'Trends', seg: 'trends', access: 'Pro' },
    ],
  },
]

const PITCHING_QUICK_TABS = [
  { label: 'Overview', seg: '' },
  { label: 'Arsenal', seg: 'arsenal' },
  { label: 'Shape', seg: 'shape' },
  { label: 'Location Lab', seg: 'location' },
  { label: 'Similar Pitchers', seg: 'similar' },
  { label: 'Levels', seg: 'levels' },
  { label: 'Sequencing', seg: 'sequencing' },
  { label: 'Hot Zone Overlay', seg: 'overlay' },
] as const

const BATTING_QUICK_TABS = [
  { label: 'Overview', seg: '' },
  { label: 'H2H', seg: 'h2h' },
  { label: 'Levels', seg: 'levels' },
  { label: 'vs Pitch Type', seg: 'arsenal' },
  { label: 'Location Lab', seg: 'location' },
  { label: 'Contact', seg: 'contact' },
  { label: 'Spray', seg: 'spray' },
  { label: 'Platoon', seg: 'platoon' },
] as const

const ME_SIDEBAR_ITEMS: { id: MePreviewPane; label: string; pro?: boolean }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'trends', label: 'Player trends' },
  { id: 'rules', label: 'Watchlist rules' },
  { id: 'compare', label: 'Compare follows', pro: true },
  { id: 'graphs', label: 'League & graphs' },
]

const WATCH_PREVIEW_ROWS = [
  { label: 'Fastball velocity dip', detail: 'Flags outings 1.5+ mph below seasonal fastball average', plan: 'Free' as const },
  { label: 'New pitch in mix', detail: 'Flags any newly tracked pitch crossing 5% of an outing', plan: 'Free' as const },
  { label: 'Roster & call-up moves', detail: 'Flags promotions, IL moves, and roster shifts on your follows', plan: 'Free' as const },
  { label: 'Pitch-shape drift', detail: 'Flags vertical ride or horizontal run moving outside his band', plan: 'Pro' as const },
  { label: '75+ prospect shape grade', detail: 'Flags minor-league arms grading 75+ on the MLB scale', plan: 'Pro' as const },
] as const

const FREE_FEATURES = [
  `Follow up to ${FREE_FOLLOW_LIMITS.players} players and ${FREE_FOLLOW_LIMITS.teams} clubs on My x9Lab`,
  'Opens 6 more Batting Lab tabs (Contact, Swing, Approach, Spray, Platoon, Outcomes)',
  'Four-seam and Sweeper Pitch Shape across all 5 pro levels',
  'Free post-game Watch Rules for velocity dips, new pitches, and roster moves',
  'Pre-game scout summaries and 10 Ask the Stats queries a day',
]

const PRO_FEATURES = [
  'Unlimited player and club follows on your personal board',
  'All 8 pitch types and Multi-Pitcher Compare across 5 levels',
  'Full Pitching & Batting Lab Pro tabs (Hot Zone Overlay, Sequencing, Stuff, H2H, Trends)',
  'Full Pro Watch Rules for shape drift, command shifts, and 75+ prospects',
  `Unlimited Ask the Stats and lock in ${formatPrice(FOUNDING)} vs ${formatPrice(STANDARD)} standard`,
]

const FALLBACK_SEQUENCE = [
  { code: 'FF', pct: 46, n: 184 },
  { code: 'SL', pct: 28, n: 112 },
  { code: 'CH', pct: 16, n: 64 },
  { code: 'CU', pct: 10, n: 40 },
]

function fmtXwoba(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v)) return '—'
  return v.toFixed(3).replace(/^0/, '')
}

function cellTextTone(className: string | null): string {
  if (!className) return MUTE
  if (/bg-(red|orange-500|orange-400|blue-500|blue-400)/.test(className)) return '#FFFFFF'
  return INK
}

function BatterZoneBoard({ batter }: { batter: RedesignBatterPreview }) {
  return (
    <div style={{ width: '100%', maxWidth: 330 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
        <span style={{ fontSize: 12, fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase', color: MUTE }}>
          Catcher&apos;s view · xwOBA
        </span>
        <span style={{ fontSize: 12, fontWeight: 700, color: MUTE }}>
          Min 30 pitches
        </span>
      </div>
      <div className="x9s-zone-3x3" role="img" aria-label={`${batter.name} hot zones by xwOBA`}>
        {batter.cells.map(cell => {
          const fg = cellTextTone(cell.className)
          return (
            <div
              key={cell.key}
              className={`x9s-zone-cell ${cell.className ?? ''}`}
              style={!cell.className ? { background: SAND, color: MUTE } : { color: fg }}
            >
              <span style={{ fontSize: 16, fontWeight: 800, lineHeight: 1.05, letterSpacing: '-0.02em' }}>
                {cell.xwoba != null ? fmtXwoba(cell.xwoba) : '—'}
              </span>
              <span style={{ fontSize: 11, fontWeight: 700, opacity: cell.xwoba != null ? 0.88 : 0.7, marginTop: 3 }}>
                {cell.pitches != null && cell.pitches > 0 ? `n=${cell.pitches}` : '<30'}
              </span>
            </div>
          )
        })}
      </div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 10, fontSize: 11.5, fontWeight: 700, color: MUTE }}>
        <span>Cold</span>
        <div
          aria-hidden="true"
          style={{
            flex: 1,
            height: 6,
            borderRadius: 3,
            background: 'linear-gradient(90deg, #60A5FA 0%, #BFDBFE 32%, #E7E5E4 50%, #FDBA74 68%, #EF4444 100%)',
          }}
        />
        <span>Hot xwOBA</span>
      </div>
    </div>
  )
}

function MiniSpark({ points, stroke }: { points: number[]; stroke: string }) {
  const w = 110
  const h = 30
  const pad = 4
  const min = Math.min(...points)
  const max = Math.max(...points)
  const span = max - min || 1
  const coords = points.map((v, i) => {
    const x = pad + (i / (points.length - 1)) * (w - pad * 2)
    const y = h - pad - ((v - min) / span) * (h - pad * 2)
    return `${x.toFixed(1)},${y.toFixed(1)}`
  })
  const last = coords[coords.length - 1].split(',')
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true" style={{ display: 'block', flexShrink: 0 }}>
      <polyline fill="none" stroke={stroke} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" points={coords.join(' ')} />
      <circle cx={last[0]} cy={last[1]} r="3" fill={stroke} />
    </svg>
  )
}

export default function HomeSaasClient({
  year,
  doors,
  shapeSpotlight,
  pitcherPreview,
  pitcherZoneGridSlot,
  sequencePreview,
  batterPreview,
}: HomeSaasProps) {
  const router = useRouter()
  const acct = useAccount()
  const isSignedIn = acct.state === 'free' || acct.state === 'pro'

  useEffect(() => {
    if (isSignedIn) {
      router.replace('/me')
    }
  }, [isSignedIn, router])

  const [heroTab, setHeroTab] = useState<HeroTab>('dashboard')
  const [pitchingSubTab, setPitchingSubTab] = useState<'seq' | 'loc' | 'shape'>('seq')
  const [battingSubTab, setBattingSubTab] = useState<'h2h' | 'levels' | 'zones'>('h2h')
  const [previewClub, setPreviewClub] = useState<string>('PHI')
  const [pinnedIds, setPinnedIds] = useState<number[]>([])
  const [tourKey, setTourKey] = useState<TourKey>('results')
  const [deepLab, setDeepLab] = useState<DeepLabKey>('pitching')
  const [mePane, setMePane] = useState<MePreviewPane>('overview')

  const togglePin = (id: number) => {
    setPinnedIds(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]))
  }

  if (isSignedIn) {
    return (
      <div
        style={{
          minHeight: '72vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: CREAM,
          color: MUTE,
          fontFamily: FONT,
          fontSize: 15,
          fontWeight: 700,
        }}
      >
        Opening My x9Lab…
      </div>
    )
  }

  const activeTour = TOUR_STEPS.find(step => step.key === tourKey) ?? TOUR_STEPS[0]
  const seqBars = sequencePreview?.pitches.slice(0, 4) ?? FALLBACK_SEQUENCE
  const activeLabGroups = deepLab === 'pitching' ? PITCHING_LAB_GROUPS : BATTING_LAB_GROUPS

  const pitcherBase = pitcherPreview?.href ?? '/mlb/lab/pitching-lab'
  const batterBase = batterPreview?.href ?? '/mlb/lab/batting-lab'
  const tabHref = (base: string, seg: string) => {
    if (!seg || base.endsWith('/pitching-lab') || base.endsWith('/batting-lab')) return base
    return `${base}/${seg}`
  }

  return (
    <div className="x9s-root">
      <style>{`
        @keyframes x9sEnter {
          from { opacity: 0; transform: translateY(10px); }
          to { opacity: 1; transform: translateY(0); }
        }
        .x9s-root {
          background: ${CREAM};
          color: ${INK};
          font-family: ${FONT};
          font-variant-numeric: tabular-nums;
        }
        .x9s-wrap {
          max-width: 1600px;
          margin: 0 auto;
          padding: 0 20px;
        }
        .x9s-hero {
          background: radial-gradient(900px 420px at 50% 0%, rgba(255, 87, 34, 0.07) 0%, rgba(250, 248, 243, 0) 70%), ${CREAM};
          padding: 40px 0 64px;
        }
        .x9s-hero-head {
          max-width: 780px;
          margin: 0 auto;
          text-align: center;
          animation: x9sEnter 420ms cubic-bezier(0.22, 1, 0.36, 1) both;
        }
        .x9s-pill {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          padding: 6px 14px;
          border-radius: 6px;
          background: ${SURFACE};
          border: 1px solid ${LINE};
          font-size: 13px;
          font-weight: 700;
          color: ${BODY};
          margin-bottom: 18px;
        }
        .x9s-pill-dot {
          width: 7px;
          height: 7px;
          border-radius: 50%;
          background: ${ORANGE};
          flex-shrink: 0;
        }
        .x9s-h1 {
          margin: 0;
          font-size: clamp(40px, 5.4vw, 68px);
          font-weight: 800;
          line-height: 1.03;
          letter-spacing: -0.035em;
          color: ${INK};
        }
        .x9s-lead {
          margin: 18px auto 0;
          max-width: 660px;
          font-size: clamp(16.5px, 1.5vw, 19px);
          line-height: 1.55;
          font-weight: 500;
          color: ${BODY};
        }
        .x9s-cta-row {
          margin-top: 26px;
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          justify-content: center;
          gap: 12px;
        }
        .x9s-btn-primary,
        .x9s-btn-secondary {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          min-height: 48px;
          padding: 0 24px;
          border-radius: 6px;
          font-family: ${FONT};
          font-size: 15.5px;
          font-weight: 800;
          text-decoration: none;
          cursor: pointer;
          transition: background-color 160ms ease, border-color 160ms ease, color 160ms ease, transform 120ms ease;
          white-space: nowrap;
        }
        .x9s-btn-primary {
          background: ${ORANGE};
          color: #FFFFFF;
          border: 1px solid ${ORANGE};
        }
        .x9s-btn-primary:hover {
          background: ${ORANGE_DARK};
          border-color: ${ORANGE_DARK};
          transform: translateY(-1px);
        }
        .x9s-btn-primary:active {
          transform: translateY(0);
        }
        .x9s-btn-secondary {
          background: ${SURFACE};
          color: ${INK};
          border: 1px solid ${LINE_STRONG};
        }
        .x9s-btn-secondary:hover {
          border-color: ${ORANGE};
          color: ${ORANGE_TEXT};
          transform: translateY(-1px);
        }
        .x9s-btn-secondary:active {
          transform: translateY(0);
        }
        .x9s-micro {
          margin: 14px 0 0;
          font-size: 13.5px;
          font-weight: 600;
          color: ${MUTE};
        }

        /* Hero Product Frame */
        .x9s-frame {
          margin-top: 38px;
          background: ${SURFACE};
          border: 1px solid ${LINE};
          border-radius: 12px;
          box-shadow: 0 18px 48px rgba(92, 68, 42, 0.07);
          overflow: hidden;
          animation: x9sEnter 520ms cubic-bezier(0.22, 1, 0.36, 1) 80ms both;
        }
        .x9s-frame-bar {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          justify-content: space-between;
          gap: 12px 16px;
          padding: 12px 18px;
          background: ${CREAM};
          border-bottom: 1px solid ${LINE};
        }
        .x9s-tabs {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          gap: 6px;
        }
        .x9s-tab {
          appearance: none;
          min-height: 40px;
          padding: 0 10px;
          border-radius: 6px;
          border: 1px solid transparent;
          background: transparent;
          font-family: ${FONT};
          font-size: 13.5px;
          font-weight: 700;
          color: ${BODY};
          cursor: pointer;
          white-space: nowrap;
          transition: background-color 150ms ease, color 150ms ease, border-color 150ms ease;
        }
        .x9s-tab:hover {
          color: ${INK};
          background: rgba(255, 255, 255, 0.7);
        }
        .x9s-tab[aria-selected="true"] {
          background: ${SURFACE};
          color: ${ORANGE_TEXT};
          border-color: ${ORANGE_BORDER};
          box-shadow: 0 1px 2px rgba(92, 68, 42, 0.05);
        }
        .x9s-frame-search {
          width: 100%;
          max-width: 300px;
        }
        .x9s-frame-body {
          padding: 22px 20px;
        }

        /* HomeRedesignPitchMap layout styles */
        .hr2-shape-grid {
          display: grid;
          grid-template-columns: 1fr;
          gap: 24px;
          align-items: center;
        }
        .hr2-shape-plot {
          max-width: 390px;
          width: 100%;
          margin: 0 auto;
        }
        .hr2-shape-meta {
          display: flex;
          flex-direction: column;
          gap: 10px;
          min-width: 0;
        }
        .hr2-stat-big {
          font-size: clamp(32px, 3.6vw, 44px);
          font-weight: 800;
          line-height: 1.05;
          letter-spacing: -0.03em;
          color: ${INK};
          margin-top: 4px;
        }
        .hr2-h3 {
          margin: 0 0 8px;
          font-size: 20px;
          font-weight: 800;
          color: ${INK};
        }
        .hr2-body {
          margin: 0;
          font-size: 15.5px;
          line-height: 1.5;
          color: ${BODY};
        }
        .hr2-sm {
          margin: 0;
          font-size: 14px;
          line-height: 1.5;
        }
        .hr2-shape-jump {
          margin-top: 8px;
          padding-top: 14px;
          border-top: 1px solid ${LINE};
          display: flex;
          flex-direction: column;
          gap: 12px;
        }
        .hr2-shape-selects,
        .hr2-shape-controls {
          display: flex;
          flex-wrap: wrap;
          gap: 10px;
          align-items: flex-end;
        }
        .hr2-field {
          display: flex;
          flex-direction: column;
          gap: 4px;
          font-size: 12.5px;
          font-weight: 700;
          color: ${MUTE};
        }
        .hr2-field select {
          min-height: 40px;
          padding: 0 12px;
          border-radius: 6px;
          border: 1px solid ${LINE_STRONG};
          background: ${CREAM};
          color: ${INK};
          font-family: ${FONT};
          font-size: 14px;
          font-weight: 700;
          cursor: pointer;
        }
        .hr2-link-inline {
          display: inline-flex;
          align-items: center;
          min-height: 40px;
          font-size: 15px;
          font-weight: 800;
          color: ${ORANGE_TEXT};
          text-decoration: none;
        }

        /* Opened-up Hero Pitching & Batting splits */
        .x9s-lab-split {
          display: grid;
          grid-template-columns: 1fr;
          gap: 24px;
          align-items: start;
        }
        .x9s-lab-visual {
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          padding: 22px 20px;
          background: ${CREAM};
          border: 1px solid ${LINE};
          border-radius: 10px;
          min-height: 290px;
        }
        .x9s-zone-3x3 {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 8px;
          padding: 12px;
          background: ${SURFACE};
          border: 1px solid ${LINE};
          border-radius: 10px;
        }
        .x9s-zone-cell {
          aspect-ratio: 1 / 1;
          min-height: 76px;
          border-radius: 8px;
          border: 1px solid rgba(35, 31, 27, 0.08);
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          padding: 6px;
        }
        .x9s-stat-row {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 10px;
          margin-top: 4px;
        }
        .x9s-stat-box {
          background: ${CREAM};
          border: 1px solid ${LINE};
          border-radius: 8px;
          padding: 11px 12px;
          min-width: 0;
        }
        .x9s-quick-chips {
          display: flex;
          flex-wrap: wrap;
          gap: 7px;
          margin-top: 6px;
        }
        .x9s-quick-chip {
          display: inline-flex;
          align-items: center;
          min-height: 34px;
          padding: 0 11px;
          border-radius: 6px;
          background: ${CREAM};
          border: 1px solid ${LINE};
          font-size: 13px;
          font-weight: 700;
          color: ${INK};
          text-decoration: none;
          transition: border-color 140ms ease, color 140ms ease, background-color 140ms ease;
        }
        .x9s-quick-chip:hover {
          border-color: ${ORANGE};
          background: ${ORANGE_TINT};
          color: ${ORANGE_TEXT};
        }

        /* Shared Section Scaffold */
        .x9s-section {
          padding: 72px 0;
        }
        .x9s-section-white {
          background: ${SURFACE};
          border-top: 1px solid ${LINE};
          border-bottom: 1px solid ${LINE};
        }
        .x9s-section-sand {
          background: ${SAND};
          border-top: 1px solid ${LINE};
          border-bottom: 1px solid ${LINE};
        }
        .x9s-kicker {
          margin: 0 0 10px;
          font-size: 13px;
          font-weight: 800;
          letter-spacing: 0.08em;
          text-transform: uppercase;
          color: ${ORANGE_TEXT};
        }
        .x9s-h2 {
          margin: 0;
          font-size: clamp(28px, 3.4vw, 44px);
          font-weight: 800;
          line-height: 1.09;
          letter-spacing: -0.025em;
          color: ${INK};
        }
        .x9s-sub {
          margin: 14px 0 0;
          max-width: 720px;
          font-size: 16.5px;
          line-height: 1.55;
          color: ${BODY};
        }

        /* Screen 2: Pitch Shape Tour (uncropped full captures) */
        .x9s-levels {
          margin-top: 22px;
          display: flex;
          flex-wrap: wrap;
          gap: 8px;
        }
        .x9s-level-chip {
          display: inline-flex;
          align-items: center;
          min-height: 38px;
          padding: 0 14px;
          border-radius: 6px;
          background: ${CREAM};
          border: 1px solid ${LINE};
          font-size: 14px;
          font-weight: 700;
          color: ${INK};
          text-decoration: none;
          transition: border-color 150ms ease, color 150ms ease, background-color 150ms ease;
        }
        .x9s-level-chip:hover {
          border-color: ${ORANGE};
          background: ${ORANGE_TINT};
          color: ${ORANGE_TEXT};
        }
        .x9s-tour-grid {
          margin-top: 32px;
          display: grid;
          grid-template-columns: 1fr;
          gap: 24px;
          align-items: start;
        }
        .x9s-tour-list {
          display: grid;
          gap: 10px;
        }
        .x9s-tour-btn {
          appearance: none;
          width: 100%;
          text-align: left;
          padding: 16px 18px;
          border-radius: 10px;
          border: 1px solid ${LINE};
          background: ${CREAM};
          cursor: pointer;
          font-family: ${FONT};
          transition: border-color 150ms ease, background-color 150ms ease, transform 150ms ease;
        }
        .x9s-tour-btn:hover {
          border-color: ${ORANGE_BORDER};
        }
        .x9s-tour-btn[aria-selected="true"] {
          background: ${SURFACE};
          border-color: ${ORANGE};
          box-shadow: 0 6px 20px rgba(255, 87, 34, 0.08);
        }
        .x9s-tour-stage {
          display: block;
          background: ${SURFACE};
          border: 1px solid ${LINE};
          border-radius: 12px;
          padding: 12px;
          box-shadow: 0 14px 36px rgba(92, 68, 42, 0.06);
          overflow: hidden;
          transition: border-color 180ms ease, transform 180ms ease;
        }
        .x9s-tour-stage:hover {
          border-color: ${ORANGE_BORDER};
          transform: translateY(-2px);
        }
        .x9s-tour-img-wrap {
          overflow: hidden;
          border-radius: 8px;
          background: ${CREAM};
          border: 1px solid ${LINE};
        }
        .x9s-tour-img {
          width: 100%;
          height: auto;
          display: block;
          transition: transform 320ms cubic-bezier(0.22, 1, 0.36, 1);
        }
        .x9s-tour-stage:hover .x9s-tour-img {
          transform: scale(1.015);
        }

        /* Screen 3: Deep Pitching & Batting Lab Showcase */
        .x9s-lab-switch {
          margin-top: 26px;
          display: inline-flex;
          flex-wrap: wrap;
          gap: 8px;
          padding: 5px;
          background: ${SURFACE};
          border: 1px solid ${LINE};
          border-radius: 8px;
        }
        .x9s-lab-switch-btn {
          appearance: none;
          min-height: 44px;
          padding: 0 18px;
          border-radius: 6px;
          border: 1px solid transparent;
          background: transparent;
          font-family: ${FONT};
          font-size: 15px;
          font-weight: 800;
          color: ${BODY};
          cursor: pointer;
          transition: background-color 150ms ease, color 150ms ease, border-color 150ms ease;
        }
        .x9s-lab-switch-btn:hover {
          color: ${INK};
        }
        .x9s-lab-switch-btn[aria-selected="true"] {
          background: ${ORANGE};
          color: #FFFFFF;
        }
        .x9s-deep-grid {
          margin-top: 24px;
          display: grid;
          grid-template-columns: 1fr;
          gap: 24px;
          align-items: start;
        }
        .x9s-deep-preview {
          background: ${SURFACE};
          border: 1px solid ${LINE};
          border-radius: 12px;
          padding: 24px;
          display: flex;
          flex-direction: column;
          gap: 18px;
        }
        .x9s-deep-groups {
          display: grid;
          gap: 16px;
        }
        .x9s-group-card {
          background: ${SURFACE};
          border: 1px solid ${LINE};
          border-radius: 12px;
          padding: 20px 22px;
        }
        .x9s-tab-chips {
          margin-top: 14px;
          display: flex;
          flex-wrap: wrap;
          gap: 8px;
        }
        .x9s-tab-chip {
          display: inline-flex;
          align-items: center;
          gap: 7px;
          padding: 7px 11px;
          border-radius: 6px;
          background: ${CREAM};
          border: 1px solid ${LINE};
          font-size: 13.5px;
          font-weight: 800;
          color: ${INK};
          text-decoration: none;
          transition: border-color 140ms ease, color 140ms ease;
        }
        .x9s-tab-chip:hover {
          border-color: ${ORANGE};
          color: ${ORANGE_TEXT};
        }
        .x9s-access-tag {
          font-size: 11px;
          font-weight: 800;
          padding: 2px 6px;
          border-radius: 4px;
          letter-spacing: 0.03em;
        }
        .x9s-deep-cta-strip {
          margin-top: 16px;
          background: ${ORANGE_TINT};
          border: 1px solid ${ORANGE_BORDER};
          border-radius: 10px;
          padding: 18px 20px;
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          justify-content: space-between;
          gap: 14px;
        }

        /* My x9Lab Dashboard Showcase (replicas of /me) */
        .x9s-me-window {
          margin-top: 32px;
          background: ${CREAM};
          border: 1px solid ${LINE_STRONG};
          border-radius: 14px;
          box-shadow: 0 18px 48px rgba(92, 68, 42, 0.07);
          overflow: hidden;
        }
        .x9s-me-chrome {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          padding: 12px 18px;
          background: ${SURFACE};
          border-bottom: 1px solid ${LINE};
        }
        .x9s-me-shell {
          display: grid;
          grid-template-columns: 1fr;
          gap: 18px;
          padding: 18px;
          align-items: start;
        }
        .x9s-me-side {
          display: flex;
          flex-wrap: wrap;
          gap: 6px;
        }
        .x9s-me-nav-btn {
          appearance: none;
          display: inline-flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          min-height: 40px;
          padding: 8px 12px;
          border-radius: 6px;
          border: 1px solid transparent;
          background: transparent;
          font-family: ${FONT};
          font-size: 14px;
          font-weight: 700;
          color: ${BODY};
          cursor: pointer;
          text-align: left;
          transition: background-color 140ms ease, border-color 140ms ease, color 140ms ease;
        }
        .x9s-me-nav-btn:hover {
          background: ${SURFACE};
          color: ${INK};
        }
        .x9s-me-nav-btn[aria-selected="true"] {
          background: ${SURFACE};
          border-color: ${LINE};
          color: ${ORANGE_TEXT};
          font-weight: 800;
          box-shadow: 0 1px 2px rgba(92, 68, 42, 0.04);
        }
        .x9s-me-panel {
          background: ${SURFACE};
          border: 1px solid ${LINE};
          border-radius: 10px;
          padding: 18px;
        }
        .x9s-me-follows {
          display: grid;
          grid-template-columns: 1fr;
          gap: 14px;
          margin-top: 14px;
        }
        .x9s-me-sidecard {
          display: none;
          margin-top: 14px;
          background: ${SURFACE};
          border: 1px solid ${LINE};
          border-radius: 8px;
          padding: 14px;
        }

        /* Supporting 3-card row */
        .x9s-more-grid {
          margin-top: 32px;
          display: grid;
          grid-template-columns: 1fr;
          gap: 20px;
        }
        .x9s-card {
          display: flex;
          flex-direction: column;
          background: ${SURFACE};
          border: 1px solid ${LINE};
          border-radius: 12px;
          padding: 24px;
          transition: transform 180ms ease, border-color 180ms ease, box-shadow 180ms ease;
        }
        .x9s-card:hover {
          transform: translateY(-2px);
          border-color: ${ORANGE_BORDER};
          box-shadow: 0 12px 30px rgba(92, 68, 42, 0.07);
        }
        .x9s-card-title {
          margin: 0;
          font-size: 20px;
          font-weight: 800;
          letter-spacing: -0.02em;
          color: ${INK};
        }
        .x9s-card-body {
          margin: 8px 0 0;
          font-size: 15px;
          line-height: 1.5;
          color: ${BODY};
        }
        .x9s-card-viz {
          margin-top: 18px;
          padding: 14px;
          border-radius: 8px;
          background: ${CREAM};
          border: 1px solid ${LINE};
          flex: 1;
          display: flex;
          flex-direction: column;
          justify-content: center;
        }
        .x9s-card-links {
          margin-top: 16px;
          display: flex;
          flex-wrap: wrap;
          gap: 8px 18px;
          align-items: center;
        }
        .x9s-text-link {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          min-height: 40px;
          font-size: 15px;
          font-weight: 800;
          color: ${ORANGE_TEXT};
          text-decoration: none;
        }
        .x9s-text-link:hover {
          text-decoration: underline;
          text-underline-offset: 3px;
        }

        /* Plans */
        .x9s-plans {
          margin-top: 36px;
          display: grid;
          grid-template-columns: 1fr;
          gap: 20px;
        }
        .x9s-plan {
          display: flex;
          flex-direction: column;
          background: ${SURFACE};
          border: 1px solid ${LINE};
          border-radius: 12px;
          padding: 28px;
        }
        .x9s-plan-pro {
          border: 2px solid ${ORANGE};
          box-shadow: 0 14px 36px rgba(255, 87, 34, 0.08);
        }
        .x9s-plan-badge {
          display: inline-flex;
          align-items: center;
          padding: 4px 10px;
          border-radius: 6px;
          font-size: 12px;
          font-weight: 800;
          letter-spacing: 0.05em;
          text-transform: uppercase;
        }
        .x9s-plan-list {
          list-style: none;
          margin: 20px 0 0;
          padding: 0;
          display: grid;
          gap: 12px;
        }
        .x9s-plan-list li {
          display: flex;
          align-items: flex-start;
          gap: 10px;
          font-size: 15.5px;
          line-height: 1.45;
          color: ${INK};
        }

        /* Close */
        .x9s-close-box {
          background: linear-gradient(135deg, #FFF3EC 0%, ${SURFACE} 65%, ${CREAM} 100%);
          border: 1px solid ${ORANGE_BORDER};
          border-radius: 14px;
          padding: 40px 24px;
          text-align: center;
        }

        @media (min-width: 640px) {
          .x9s-wrap { padding: 0 32px; }
          .x9s-frame-body { padding: 26px 28px; }
          .x9s-close-box { padding: 52px 40px; }
          .x9s-tab { padding: 0 14px; font-size: 14px; }
          .x9s-me-follows { grid-template-columns: repeat(2, minmax(0, 1fr)); }
        }
        @media (min-width: 900px) {
          .x9s-hero { padding: 54px 0 80px; }
          .x9s-section { padding: 88px 0; }
          .hr2-shape-grid { grid-template-columns: minmax(0, 1.05fr) minmax(0, 1fr); gap: 36px; }
          .x9s-lab-split { grid-template-columns: minmax(0, 0.92fr) minmax(0, 1.18fr); gap: 36px; align-items: center; }
          .x9s-tour-grid { grid-template-columns: minmax(0, 0.78fr) minmax(0, 1.42fr); gap: 32px; align-items: start; }
          .x9s-deep-grid { grid-template-columns: minmax(0, 0.92fr) minmax(0, 1.25fr); gap: 28px; align-items: start; }
          .x9s-more-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 22px; }
          .x9s-plans { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 24px; }
          .x9s-me-shell { grid-template-columns: 228px minmax(0, 1fr); gap: 22px; padding: 22px; }
          .x9s-me-side { display: grid; gap: 4px; }
          .x9s-me-nav-btn { width: 100%; }
          .x9s-me-sidecard { display: block; }
        }
        @media (min-width: 1024px) {
          .x9s-wrap { padding: 0 40px; }
        }
        @media (max-width: 639px) {
          .x9s-cta-row { flex-direction: column; align-items: stretch; }
          .x9s-btn-primary, .x9s-btn-secondary { width: 100%; }
          .x9s-frame-search { max-width: 100%; }
          .x9s-lab-switch { display: grid; grid-template-columns: 1fr 1fr; width: 100%; }
          .x9s-stat-row { grid-template-columns: 1fr; }
        }
        @media (prefers-reduced-motion: reduce) {
          .x9s-hero-head, .x9s-frame { animation: none; }
          .x9s-card, .x9s-btn-primary, .x9s-btn-secondary, .x9s-tour-img, .x9s-tour-stage { transition: none; }
        }
        .x9s-dash-3 {
          display: grid;
          grid-template-columns: 184px minmax(0, 1fr) 256px;
          gap: 16px;
          align-items: start;
        }
        .x9s-dash-kpis {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 8px;
          margin-bottom: 12px;
        }
        .x9s-dash-pin {
          min-height: 28px;
          padding: 2px 9px;
          border-radius: 4px;
          border: 1px solid ${LINE_STRONG};
          background: #FFFFFF;
          color: ${BODY};
          font-size: 11px;
          font-weight: 800;
          cursor: pointer;
          white-space: nowrap;
        }
        .x9s-dash-pin[data-pinned="true"] {
          border-color: ${ORANGE};
          background: ${ORANGE_TINT};
          color: ${ORANGE_TEXT};
        }
        @media (max-width: 1024px) {
          .x9s-dash-3 { grid-template-columns: minmax(0, 1fr) 248px; }
          .x9s-dash-nav { display: none; }
        }
        .x9s-ps-pillars {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 14px;
          margin: 22px 0 26px;
        }
        @media (max-width: 900px) {
          .x9s-ps-pillars { grid-template-columns: minmax(0, 1fr); }
        }
        @media (max-width: 760px) {
          .x9s-dash-3 { grid-template-columns: minmax(0, 1fr); }
          .x9s-dash-kpis { grid-template-columns: repeat(3, minmax(0, 1fr)); }
          .x9s-dash-pin { min-height: 36px; }
        }
      `}</style>

      {/* SCREEN 1 — HERO */}
      <section className="x9s-hero" aria-label="x9Lab baseball analytics overview">
        <div className="x9s-wrap">
          <div className="x9s-hero-head">
            <div className="x9s-pill">
              <span className="x9s-pill-dot" aria-hidden="true" />
              <span>My x9Lab · Personal MLB &amp; MiLB Analytics Desk</span>
            </div>
            <h1 className="x9s-h1">MLB Analytics, Statcast Leaderboards &amp; Pitch Shape Labs</h1>
            <p className="x9s-lead">
              Follow your players and clubs, get automatic Statcast alerts when pitch shape or contact quality shifts, and open every Pitching, Batting, and Pitch Shape Lab in one click.
            </p>
            <div className="x9s-cta-row">
              <button
                type="button"
                className="x9s-btn-primary"
                onClick={() => openSignup('home_hero')}
              >
                Sign up for free access here
                <ArrowRight size={17} aria-hidden="true" />
              </button>
              <Link href="/mlb/stats" className="x9s-btn-secondary">
                Browse MLB Leaderboards
              </Link>
            </div>
            <p className="x9s-micro">Free in ten seconds · Follow {FREE_FOLLOW_LIMITS.players} players &amp; {FREE_FOLLOW_LIMITS.teams} clubs free · Email only, no card.</p>
          </div>

          {/* Steep-style live tabbed product frame */}
          <div className="x9s-frame">
            <div className="x9s-frame-bar">
              <div className="x9s-tabs" role="tablist" aria-label="Live x9Lab previews">
                <button
                  type="button"
                  role="tab"
                  aria-selected={heroTab === 'dashboard'}
                  className="x9s-tab"
                  onClick={() => setHeroTab('dashboard')}
                >
                  My x9Lab
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={heroTab === 'shape'}
                  className="x9s-tab"
                  onClick={() => setHeroTab('shape')}
                >
                  Pitch Shape
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={heroTab === 'pitching'}
                  className="x9s-tab"
                  onClick={() => setHeroTab('pitching')}
                >
                  Pitching Lab
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={heroTab === 'batting'}
                  className="x9s-tab"
                  onClick={() => setHeroTab('batting')}
                >
                  Batting Lab
                </button>
              </div>
              <div className="x9s-frame-search">
                <PlayerSearch header sport="MLB" placeholder="Search any MLB player" />
              </div>
            </div>

            <div className="x9s-frame-body" role="tabpanel">
              {heroTab === 'shape' && (
                <div>
                  <HomeRedesignPitchMap spotlight={shapeSpotlight} />
                  <div
                    className="x9s-ps-pillars"
                    style={{ margin: '18px 0 0', paddingTop: 16, borderTop: `1px solid ${LINE}` }}
                  >
                    <div style={{ background: CREAM, border: `1px solid ${LINE}`, borderRadius: 4, padding: '12px 14px' }}>
                      <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase', color: ORANGE_TEXT, marginBottom: 3 }}>
                        IVB — &ldquo;Rise&rdquo; vs. Gravity
                      </div>
                      <p style={{ margin: 0, fontSize: 12.5, lineHeight: 1.48, color: BODY }}>
                        Inches of vertical carry resisting gravity (RHP 4-seam avg ~15–16 in; 18+ in beats swings up in the zone).
                      </p>
                    </div>
                    <div style={{ background: CREAM, border: `1px solid ${LINE}`, borderRadius: 4, padding: '12px 14px' }}>
                      <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase', color: '#0D3B66', marginBottom: 3 }}>
                        HB — Run vs. Sweep
                      </div>
                      <p style={{ margin: 0, fontSize: 12.5, lineHeight: 1.48, color: BODY }}>
                        Arm-side run jams same-handed hitters while glove-side sweep pulls swings off the outer edge across one shared scale.
                      </p>
                    </div>
                    <div style={{ background: CREAM, border: `1px solid ${LINE}`, borderRadius: 4, padding: '12px 14px' }}>
                      <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase', color: ORANGE_TEXT, marginBottom: 3 }}>
                        Why Shape Beats ERA
                      </div>
                      <p style={{ margin: 0, fontSize: 12.5, lineHeight: 1.48, color: BODY }}>
                        Movement physics stabilizes in ~50–100 pitches — exposing arms in elite red whiff zones long before ERA catches up.
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {heroTab === 'pitching' && (
                <div className="x9s-lab-split">
                  {/* Left: Interactive 3-Sub-View Pitching Preview (Breaks "just a Savant hotzone") */}
                  <div
                    className="x9s-lab-visual"
                    style={{ alignItems: 'stretch', justifyContent: 'flex-start', padding: 18, background: CREAM, border: `1px solid ${LINE}`, borderRadius: 4 }}
                  >
                    <div
                      role="tablist"
                      aria-label="Pitching Lab preview facet"
                      style={{ display: 'flex', gap: 6, marginBottom: 14, flexWrap: 'wrap' }}
                    >
                      {(
                        [
                          { id: 'seq', label: '0-0 Sequencing' },
                          { id: 'loc', label: 'Location Grid' },
                          { id: 'shape', label: 'Shape vs. League' },
                        ] as const
                      ).map(tab => {
                        const active = pitchingSubTab === tab.id
                        return (
                          <button
                            key={tab.id}
                            type="button"
                            role="tab"
                            aria-selected={active}
                            onClick={() => setPitchingSubTab(tab.id)}
                            style={{
                              minHeight: 36,
                              padding: '4px 12px',
                              borderRadius: 4,
                              border: `1px solid ${active ? ORANGE : LINE_STRONG}`,
                              background: active ? ORANGE_TINT : '#FFFFFF',
                              color: active ? ORANGE_TEXT : BODY,
                              fontSize: 12,
                              fontWeight: 800,
                              cursor: 'pointer',
                            }}
                          >
                            {tab.label}
                          </button>
                        )
                      })}
                    </div>

                    {pitchingSubTab === 'seq' && (
                      <div style={{ background: '#FFFFFF', border: `1px solid ${LINE}`, borderRadius: 4, padding: 16 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 12 }}>
                          <span style={{ fontSize: 11.5, fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase', color: INK }}>
                            First-Pitch Plan (0-0 Count)
                          </span>
                          <span style={{ fontSize: 11.5, fontWeight: 700, color: MUTE }}>
                            {sequencePreview ? `n = ${sequencePreview.total} first pitches` : 'Live pitch mix'}
                          </span>
                        </div>
                        <div style={{ display: 'grid', gap: 11 }}>
                          {seqBars.map(p => (
                            <div key={p.code}>
                              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, marginBottom: 4 }}>
                                <span style={{ fontWeight: 800, color: INK }}>{pitchLabel(p.code)}</span>
                                <span style={{ fontWeight: 800, color: BODY }}>
                                  {Math.round(p.pct)}% <span style={{ fontWeight: 600, color: MUTE }}>({p.n}p)</span>
                                </span>
                              </div>
                              <div style={{ height: 9, borderRadius: 2, background: CREAM, border: `1px solid ${LINE}`, overflow: 'hidden' }}>
                                <div
                                  style={{
                                    width: `${Math.max(6, Math.min(100, Math.round(p.pct)))}%`,
                                    height: '100%',
                                    background: pitchColor(p.code) || ORANGE,
                                  }}
                                />
                              </div>
                            </div>
                          ))}
                        </div>
                        <p style={{ margin: '14px 0 0', fontSize: 12, color: BODY, lineHeight: 1.5 }}>
                          <b style={{ color: INK }}>Conditional Sequencing Lab:</b> filter by exact count and prior pitch — e.g. when it&apos;s <b>1-0 after a fastball</b>, see what pitch he throws next, where he locates it in the zone, and how hitters fare.
                        </p>
                      </div>
                    )}

                    {pitchingSubTab === 'loc' && (
                      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', background: '#FFFFFF', border: `1px solid ${LINE}`, borderRadius: 4, padding: 14 }}>
                        <div style={{ width: '100%', maxWidth: 320, display: 'flex', justifyContent: 'space-between', marginBottom: 10 }}>
                          <span style={{ fontSize: 11.5, fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase', color: MUTE }}>
                            Catcher&apos;s view · Zone usage
                          </span>
                          <span style={{ fontSize: 11.5, fontWeight: 700, color: MUTE }}>Min 30 pitches</span>
                        </div>
                        {pitcherZoneGridSlot ?? (
                          /* eslint-disable-next-line @next/next/no-img-element */
                          <img
                            src="/guide/pitch-shape/v3-pitcher-top.jpg"
                            alt="Pitching Lab arsenal and location grid"
                            style={{ width: '100%', height: 'auto', borderRadius: 4, display: 'block' }}
                          />
                        )}
                      </div>
                    )}

                    {pitchingSubTab === 'shape' && shapeSpotlight && (
                      <div style={{ background: '#FFFFFF', border: `1px solid ${LINE}`, borderRadius: 4, padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                          <span style={{ fontSize: 11.5, fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase', color: ORANGE_TEXT }}>
                            {shapeSpotlight.pitchName} vs. MLB {shapeSpotlight.hand}HP
                          </span>
                          <span style={{ fontSize: 11.5, color: MUTE }}>n = {shapeSpotlight.n.toLocaleString('en-US')}</span>
                        </div>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 10 }}>
                          <div style={{ background: CREAM, border: `1px solid ${LINE}`, borderRadius: 4, padding: '10px 12px' }}>
                            <div style={{ fontSize: 10.5, fontWeight: 800, textTransform: 'uppercase', color: MUTE }}>Velocity</div>
                            <div style={{ fontSize: 20, fontWeight: 900, color: INK }}>{shapeSpotlight.velo.toFixed(1)} mph</div>
                            <div style={{ fontSize: 11.5, fontWeight: 800, color: ORANGE_TEXT }}>{shapeSpotlight.veloPctile ?? 99}th MLB pct</div>
                          </div>
                          <div style={{ background: CREAM, border: `1px solid ${LINE}`, borderRadius: 4, padding: '10px 12px' }}>
                            <div style={{ fontSize: 10.5, fontWeight: 800, textTransform: 'uppercase', color: MUTE }}>Ride (IVB)</div>
                            <div style={{ fontSize: 20, fontWeight: 900, color: INK }}>{shapeSpotlight.ivb.toFixed(1)} in</div>
                            <div style={{ fontSize: 11.5, color: BODY }}>MLB avg {shapeSpotlight.leagueAvg.ivb.toFixed(1)} in</div>
                          </div>
                          <div style={{ background: CREAM, border: `1px solid ${LINE}`, borderRadius: 4, padding: '10px 12px' }}>
                            <div style={{ fontSize: 10.5, fontWeight: 800, textTransform: 'uppercase', color: MUTE }}>Arm-Side Run</div>
                            <div style={{ fontSize: 20, fontWeight: 900, color: INK }}>{shapeSpotlight.hb >= 0 ? '+' : ''}{shapeSpotlight.hb.toFixed(1)} in</div>
                            <div style={{ fontSize: 11.5, color: BODY }}>MLB avg {shapeSpotlight.leagueAvg.hb.toFixed(1)} in</div>
                          </div>
                          <div style={{ background: CREAM, border: `1px solid ${LINE}`, borderRadius: 4, padding: '10px 12px' }}>
                            <div style={{ fontSize: 10.5, fontWeight: 800, textTransform: 'uppercase', color: MUTE }}>Whiff Rate</div>
                            <div style={{ fontSize: 20, fontWeight: 900, color: ORANGE_TEXT }}>
                              {shapeSpotlight.swings > 0 ? `${Math.round((shapeSpotlight.whiffs / shapeSpotlight.swings) * 100)}%` : '—'}
                            </div>
                            <div style={{ fontSize: 11.5, color: BODY }}>{shapeSpotlight.whiffs} / {shapeSpotlight.swings} swings</div>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Right: 10-Second Pitching Lab Hook, Multi-View Chips & Solid Primary CTA */}
                  <div className="hr2-shape-meta">
                    {pitcherPreview ? (
                      <>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                          <Headshot id={pitcherPreview.id} name={pitcherPreview.name} size={46} />
                          <div>
                            <div style={{ fontWeight: 900, fontSize: 17, color: INK }}>{pitcherPreview.name}</div>
                            <div style={{ fontSize: 13, color: MUTE }}>
                              {pitcherPreview.team ? `${pitcherPreview.team} · ` : ''}
                              {pitcherPreview.year} Pitching Lab
                            </div>
                          </div>
                        </div>

                        <p style={{ margin: 0, fontSize: 14.5, lineHeight: 1.5, color: INK, fontWeight: 700 }}>
                          Beyond a zone chart: audit pitch physics, conditional sequencing (what he throws &amp; locates at 1-0 after a fastball), hitter overlays, H2H, and MLB-to-minors history in one dossier.
                        </p>

                        <div className="x9s-stat-row">
                          <div className="x9s-stat-box">
                            <div style={{ fontSize: 11, fontWeight: 700, color: MUTE }}>Tracked Sample</div>
                            <div style={{ fontSize: 17, fontWeight: 900, color: INK, marginTop: 3 }}>
                              {pitcherPreview.totalPitches.toLocaleString('en-US')}
                            </div>
                            <div style={{ fontSize: 11.5, color: BODY, marginTop: 2 }}>Live pitches</div>
                          </div>
                          <div className="x9s-stat-box">
                            <div style={{ fontSize: 11, fontWeight: 700, color: MUTE }}>Inside Dossier</div>
                            <div style={{ fontSize: 17, fontWeight: 900, color: ORANGE_TEXT, marginTop: 3 }}>11 views</div>
                            <div style={{ fontSize: 11.5, color: BODY, marginTop: 2 }}>Shape, H2H, Mix</div>
                          </div>
                          <div className="x9s-stat-box">
                            <div style={{ fontSize: 11, fontWeight: 700, color: MUTE }}>History Scope</div>
                            <div style={{ fontSize: 17, fontWeight: 900, color: '#0D3B66', marginTop: 3 }}>MLB + MiLB</div>
                            <div style={{ fontSize: 11.5, color: BODY, marginTop: 2 }}>One profile</div>
                          </div>
                        </div>

                        <div>
                          <div style={{ fontSize: 11.5, fontWeight: 800, color: MUTE, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                            Jump straight into any view
                          </div>
                          <div className="x9s-quick-chips">
                            {PITCHING_QUICK_TABS.map(t => (
                              <Link key={t.label} href={tabHref(pitcherBase, t.seg)} className="x9s-quick-chip">
                                {t.label}
                              </Link>
                            ))}
                          </div>
                        </div>

                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px 18px', alignItems: 'center', marginTop: 6 }}>
                          <Link href={pitcherPreview.href} className="x9s-btn-primary">
                            Explore {pitcherPreview.name}&apos;s 11-View Pitching Lab
                            <ArrowRight size={16} aria-hidden="true" />
                          </Link>
                          <button
                            type="button"
                            onClick={() => openSignup('home_hero_pitching')}
                            style={{
                              border: 'none',
                              background: 'transparent',
                              padding: 0,
                              fontSize: 13.5,
                              fontWeight: 800,
                              color: INK,
                              cursor: 'pointer',
                              textDecoration: 'underline',
                              textUnderlineOffset: 3,
                            }}
                          >
                            Sign up for free access here
                          </button>
                        </div>
                      </>
                    ) : (
                      <>
                        <h3 className="hr2-h3">11 views on every MLB &amp; MiLB arm</h3>
                        <p className="hr2-body">
                          Beyond a zone chart: audit pitch physics, 0-0 sequencing, hitter hot-zone overlays, and MLB-to-minors history for any arm in one dossier.
                        </p>
                        <div style={{ marginTop: 8 }}>
                          <Link href="/mlb/lab/pitching-lab" className="x9s-btn-primary">
                            Open the 11-View Pitching Lab
                            <ArrowRight size={16} aria-hidden="true" />
                          </Link>
                        </div>
                      </>
                    )}
                  </div>
                </div>
              )}

              {heroTab === 'batting' && (
                <div className="x9s-lab-split">
                  {/* Left: Interactive 3-Sub-View Batting Preview (H2H, Levels, 9-Zone xwOBA) */}
                  <div
                    className="x9s-lab-visual"
                    style={{ alignItems: 'stretch', justifyContent: 'flex-start', padding: 18, background: CREAM, border: `1px solid ${LINE}`, borderRadius: 4 }}
                  >
                    <div
                      role="tablist"
                      aria-label="Batting Lab preview facet"
                      style={{ display: 'flex', gap: 6, marginBottom: 14, flexWrap: 'wrap' }}
                    >
                      {(
                        [
                          { id: 'h2h', label: 'H2H Matchups' },
                          { id: 'levels', label: 'MLB + MiLB Levels' },
                          { id: 'zones', label: '9-Zone xwOBA' },
                        ] as const
                      ).map(tab => {
                        const active = battingSubTab === tab.id
                        return (
                          <button
                            key={tab.id}
                            type="button"
                            role="tab"
                            aria-selected={active}
                            onClick={() => setBattingSubTab(tab.id)}
                            style={{
                              minHeight: 36,
                              padding: '4px 12px',
                              borderRadius: 4,
                              border: `1px solid ${active ? ORANGE : LINE_STRONG}`,
                              background: active ? ORANGE_TINT : '#FFFFFF',
                              color: active ? ORANGE_TEXT : BODY,
                              fontSize: 12,
                              fontWeight: 800,
                              cursor: 'pointer',
                            }}
                          >
                            {tab.label}
                          </button>
                        )
                      })}
                    </div>

                    {battingSubTab === 'h2h' && (
                      <div style={{ background: '#FFFFFF', border: `1px solid ${LINE}`, borderRadius: 4, padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
                          <span style={{ fontSize: 11.5, fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase', color: ORANGE_TEXT }}>
                            Pitcher-vs-Hitter H2H &amp; Zone Overlay
                          </span>
                          <span style={{ fontSize: 11.5, color: MUTE }}>
                            {batterPreview ? `${batterPreview.totalPa.toLocaleString('en-US')} PA sample` : 'Live matchups'}
                          </span>
                        </div>

                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 10 }}>
                          <div style={{ background: CREAM, border: `1px solid ${LINE}`, borderRadius: 4, padding: '10px 12px' }}>
                            <div style={{ fontSize: 10.5, fontWeight: 800, textTransform: 'uppercase', color: ORANGE_TEXT }}>Damage Pocket</div>
                            <div style={{ fontSize: 19, fontWeight: 900, color: INK, marginTop: 2 }}>
                              {batterPreview ? fmtXwoba(batterPreview.spotXwoba) : '.450'} <span style={{ fontSize: 11.5, fontWeight: 700, color: MUTE }}>xwOBA</span>
                            </div>
                            <div style={{ fontSize: 11.5, color: BODY }}>{batterPreview?.spotName ?? 'Heart'} · Attack risk</div>
                          </div>
                          <div style={{ background: CREAM, border: `1px solid ${LINE}`, borderRadius: 4, padding: '10px 12px' }}>
                            <div style={{ fontSize: 10.5, fontWeight: 800, textTransform: 'uppercase', color: '#0D3B66' }}>Cold Pocket</div>
                            <div style={{ fontSize: 19, fontWeight: 900, color: COOL_BLUE, marginTop: 2 }}>
                              {batterPreview ? fmtXwoba(batterPreview.coldSpotXwoba) : '.210'} <span style={{ fontSize: 11.5, fontWeight: 700, color: MUTE }}>xwOBA</span>
                            </div>
                            <div style={{ fontSize: 11.5, color: BODY }}>{batterPreview?.coldSpotName ?? 'Outer edge'} · Chase lane</div>
                          </div>
                        </div>

                        <div style={{ background: CREAM, border: `1px solid ${LINE}`, borderRadius: 4, padding: '10px 12px', fontSize: 12, color: BODY, lineHeight: 1.5 }}>
                          Inspect career H2H logs, overlay any pitcher&apos;s mix on {batterPreview?.name ?? 'the hitter'}&apos;s zones, or open <b style={{ color: INK }}>Sequencing Lab</b> to see what pitches &amp; locations he sees at <b>1-0 after a fastball</b>.
                        </div>

                        <Link
                          href={tabHref(batterBase, 'h2h')}
                          style={{ fontSize: 12.5, fontWeight: 800, color: ORANGE_TEXT, textDecoration: 'none' }}
                        >
                          Open H2H Matchup Explorer →
                        </Link>
                      </div>
                    )}

                    {battingSubTab === 'levels' && (
                      <div style={{ background: '#FFFFFF', border: `1px solid ${LINE}`, borderRadius: 4, padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
                          <span style={{ fontSize: 11.5, fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase', color: '#0D3B66' }}>
                            Unified MLB → Minor League Career Ladder
                          </span>
                          <span style={{ fontSize: 11.5, color: MUTE }}>One profile</span>
                        </div>

                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8 }}>
                          {[
                            { lvl: 'MLB', note: 'Statcast + full lab' },
                            { lvl: 'Triple-A', note: 'Statcast + game logs' },
                            { lvl: 'Double-A', note: 'Season & split logs' },
                            { lvl: 'High-A', note: 'Career progression' },
                            { lvl: 'Florida State', note: 'Tracked Statcast' },
                            { lvl: 'Arizona Fall', note: 'Tracked Statcast' },
                          ].map(item => (
                            <div key={item.lvl} style={{ background: CREAM, border: `1px solid ${LINE}`, borderRadius: 4, padding: '8px 10px' }}>
                              <div style={{ fontSize: 12.5, fontWeight: 900, color: INK }}>{item.lvl}</div>
                              <div style={{ fontSize: 11, color: MUTE, marginTop: 2 }}>{item.note}</div>
                            </div>
                          ))}
                        </div>

                        <p style={{ margin: 0, fontSize: 12, color: BODY, lineHeight: 1.5 }}>
                          Switch between MLB and minor-league stops inside one hitter dossier without bouncing across separate databases — tracking how plate discipline and power translate at every jump.
                        </p>

                        <Link
                          href={tabHref(batterBase, 'levels')}
                          style={{ fontSize: 12.5, fontWeight: 800, color: '#0D3B66', textDecoration: 'none' }}
                        >
                          Inspect MLB &amp; MiLB Level History →
                        </Link>
                      </div>
                    )}

                    {battingSubTab === 'zones' && (
                      <div style={{ background: '#FFFFFF', border: `1px solid ${LINE}`, borderRadius: 4, padding: 14 }}>
                        {batterPreview ? (
                          <BatterZoneBoard batter={batterPreview} />
                        ) : (
                          /* eslint-disable-next-line @next/next/no-img-element */
                          <img
                            src="/guide/pitch-shape/map-hover.webp"
                            alt="Batting Lab contact and zone chart"
                            style={{ width: '100%', height: 'auto', borderRadius: 4, display: 'block' }}
                          />
                        )}
                      </div>
                    )}
                  </div>

                  {/* Right: 10-Second Batting Lab Hook, Multi-View Chips & Solid Primary CTA */}
                  <div className="hr2-shape-meta">
                    {batterPreview ? (
                      <>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                          <Headshot id={batterPreview.id} name={batterPreview.name} size={46} />
                          <div>
                            <div style={{ fontWeight: 900, fontSize: 17, color: INK }}>{batterPreview.name}</div>
                            <div style={{ fontSize: 13, color: MUTE }}>
                              {batterPreview.team ? `${batterPreview.team} · ` : ''}
                              {batterPreview.year} Batting Lab
                            </div>
                          </div>
                        </div>

                        <p style={{ margin: 0, fontSize: 14.5, lineHeight: 1.5, color: INK, fontWeight: 700 }}>
                          Beyond a zone chart: audit H2H matchups, conditional sequencing (what he sees &amp; where at 1-0 after a fastball), MLB-to-minors levels, and 9-zone xwOBA in one 13-view dossier.
                        </p>

                        <div className="x9s-stat-row">
                          <div className="x9s-stat-box">
                            <div style={{ fontSize: 11, fontWeight: 700, color: MUTE }}>Hottest zone</div>
                            <div style={{ fontSize: 17, fontWeight: 900, color: ORANGE_TEXT, marginTop: 3 }}>
                              {fmtXwoba(batterPreview.spotXwoba)}
                            </div>
                            <div style={{ fontSize: 11.5, color: BODY, marginTop: 2 }}>{batterPreview.spotName}</div>
                          </div>
                          <div className="x9s-stat-box">
                            <div style={{ fontSize: 11, fontWeight: 700, color: MUTE }}>Inside Dossier</div>
                            <div style={{ fontSize: 17, fontWeight: 900, color: INK, marginTop: 3 }}>13 views</div>
                            <div style={{ fontSize: 11.5, color: BODY, marginTop: 2 }}>H2H, Spray, Mix</div>
                          </div>
                          <div className="x9s-stat-box">
                            <div style={{ fontSize: 11, fontWeight: 700, color: MUTE }}>History Scope</div>
                            <div style={{ fontSize: 17, fontWeight: 900, color: '#0D3B66', marginTop: 3 }}>MLB + MiLB</div>
                            <div style={{ fontSize: 11.5, color: BODY, marginTop: 2 }}>{batterPreview.totalPa.toLocaleString('en-US')} PA</div>
                          </div>
                        </div>

                        <div>
                          <div style={{ fontSize: 11.5, fontWeight: 800, color: MUTE, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                            Jump straight into any view
                          </div>
                          <div className="x9s-quick-chips">
                            {BATTING_QUICK_TABS.map(t => (
                              <Link key={t.label} href={tabHref(batterBase, t.seg)} className="x9s-quick-chip">
                                {t.label}
                              </Link>
                            ))}
                          </div>
                        </div>

                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px 18px', alignItems: 'center', marginTop: 6 }}>
                          <Link href={batterPreview.href} className="x9s-btn-primary">
                            Explore {batterPreview.name}&apos;s 13-View Batting Lab
                            <ArrowRight size={16} aria-hidden="true" />
                          </Link>
                          <button
                            type="button"
                            onClick={() => openSignup('home_hero_batting')}
                            style={{
                              border: 'none',
                              background: 'transparent',
                              padding: 0,
                              fontSize: 13.5,
                              fontWeight: 800,
                              color: INK,
                              cursor: 'pointer',
                              textDecoration: 'underline',
                              textUnderlineOffset: 3,
                            }}
                          >
                            Sign up for free access here
                          </button>
                        </div>
                      </>
                    ) : (
                      <>
                        <h3 className="hr2-h3">13 views on every MLB &amp; MiLB hitter</h3>
                        <p className="hr2-body">
                          Beyond a zone chart: audit pitcher-vs-hitter H2H matchups, MLB-to-minors level progression, 9-zone xwOBA, and swing decisions in one dossier.
                        </p>
                        <div style={{ marginTop: 8 }}>
                          <Link href="/mlb/lab/batting-lab" className="x9s-btn-primary">
                            Open the 13-View Batting Lab
                            <ArrowRight size={16} aria-hidden="true" />
                          </Link>
                        </div>
                      </>
                    )}
                  </div>
                </div>
              )}

              {heroTab === 'dashboard' && (
                <div className="x9s-dash-3">
                  {/* Left Sidebar: Workspace Navigation + Interactive Club Picker */}
                  <div
                    className="x9s-dash-nav"
                    style={{
                      background: CREAM,
                      border: `1px solid ${LINE}`,
                      borderRadius: 4,
                      padding: 12,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 14,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span
                        style={{
                          width: 24,
                          height: 24,
                          borderRadius: 4,
                          background: ORANGE,
                          color: '#FFFFFF',
                          fontWeight: 900,
                          fontSize: 11,
                          display: 'grid',
                          placeItems: 'center',
                        }}
                      >
                        x9
                      </span>
                      <div>
                        <div style={{ fontSize: 13, fontWeight: 900, color: INK, lineHeight: 1.1 }}>My x9Lab</div>
                        <div style={{ fontSize: 10.5, color: MUTE }}>{previewClub} Desk · Live</div>
                      </div>
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                      {ME_SIDEBAR_ITEMS.map((item, idx) => (
                        <a
                          key={item.id}
                          href="#my-x9lab"
                          onClick={() => setMePane(item.id)}
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            padding: '6px 8px',
                            borderRadius: 4,
                            fontSize: 12,
                            fontWeight: idx === 0 ? 800 : 600,
                            background: idx === 0 ? '#FFFFFF' : 'transparent',
                            border: idx === 0 ? `1px solid ${LINE}` : '1px solid transparent',
                            color: idx === 0 ? INK : BODY,
                            textDecoration: 'none',
                          }}
                        >
                          <span>{item.label}</span>
                          {item.pro && (
                            <span style={{ fontSize: 9.5, fontWeight: 800, color: ORANGE_TEXT, background: ORANGE_TINT, padding: '1px 5px', borderRadius: 2 }}>
                              PRO
                            </span>
                          )}
                        </a>
                      ))}
                    </div>

                    <div style={{ paddingTop: 10, borderTop: `1px solid ${LINE}` }}>
                      <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase', color: MUTE, marginBottom: 6 }}>
                        Preview your club
                      </div>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 4 }}>
                        {['PHI', 'NYY', 'LAD', 'MIL', 'BAL', 'CHC'].map(abbr => (
                          <button
                            key={abbr}
                            type="button"
                            onClick={() => setPreviewClub(abbr)}
                            style={{
                              padding: '4px 0',
                              borderRadius: 3,
                              border: `1px solid ${previewClub === abbr ? ORANGE : LINE}`,
                              background: previewClub === abbr ? ORANGE_TINT : '#FFFFFF',
                              color: previewClub === abbr ? ORANGE_TEXT : INK,
                              fontSize: 11,
                              fontWeight: 800,
                              cursor: 'pointer',
                            }}
                          >
                            {abbr}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Center Main Feed: Live KPIs + Interactive Watchlist Rows */}
                  <div style={{ minWidth: 0 }}>
                    <div className="x9s-dash-kpis">
                      <div style={{ background: CREAM, border: `1px solid ${LINE}`, borderRadius: 4, padding: '8px 10px' }}>
                        <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase', color: MUTE }}>
                          Your Club
                        </div>
                        <div style={{ fontSize: 16, fontWeight: 900, color: INK }}>{previewClub} · {year}</div>
                      </div>
                      <div style={{ background: CREAM, border: `1px solid ${LINE}`, borderRadius: 4, padding: '8px 10px' }}>
                        <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase', color: MUTE }}>
                          Watchlist
                        </div>
                        <div style={{ fontSize: 16, fontWeight: 900, color: ORANGE_TEXT }}>
                          {pinnedIds.length > 0 ? `${pinnedIds.length} pinned` : `${FREE_FOLLOW_LIMITS.players} free slots`}
                        </div>
                      </div>
                      <div style={{ background: CREAM, border: `1px solid ${LINE}`, borderRadius: 4, padding: '8px 10px' }}>
                        <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase', color: MUTE }}>
                          Watch Rules
                        </div>
                        <div style={{ fontSize: 16, fontWeight: 900, color: GOOD }}>3 active</div>
                      </div>
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 8 }}>
                      <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase', color: INK }}>
                        Live Followed Feed · Tap to pin players
                      </span>
                      <span style={{ fontSize: 11, color: MUTE }}>Auto-updates post-game</span>
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      {shapeSpotlight && (
                        <div
                          style={{
                            background: SURFACE,
                            border: `1px solid ${pinnedIds.includes(shapeSpotlight.pitcherId) ? ORANGE : LINE}`,
                            borderRadius: 4,
                            padding: '10px 12px',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 10,
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                            <Headshot id={shapeSpotlight.pitcherId} name={shapeSpotlight.name} size={36} />
                            <div style={{ minWidth: 0 }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                                <Link href={`/mlb/players/${shapeSpotlight.pitcherId}`} style={{ fontWeight: 800, fontSize: 14, color: INK, textDecoration: 'none' }}>
                                  {shapeSpotlight.name}
                                </Link>
                                <span style={{ fontSize: 10.5, fontWeight: 800, color: GOOD, background: '#E6F5EE', padding: '1px 6px', borderRadius: 3 }}>
                                  {shapeSpotlight.velo.toFixed(1)} mph · {shapeSpotlight.veloPctile ?? 99}th pct
                                </span>
                              </div>
                              <div style={{ fontSize: 12, color: MUTE, marginTop: 2 }}>
                                {shapeSpotlight.pitchName}: {shapeSpotlight.ivb.toFixed(1)}&quot; IVB · {shapeSpotlight.swings > 0 ? `${Math.round((shapeSpotlight.whiffs / shapeSpotlight.swings) * 100)}% whiff` : `${shapeSpotlight.n} pitches`}
                              </div>
                            </div>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                            <MiniSpark points={[98.8, 99.4, 99.9, 100.2, shapeSpotlight.velo]} stroke={GOOD} />
                            <button
                              type="button"
                              className="x9s-dash-pin"
                              data-pinned={pinnedIds.includes(shapeSpotlight.pitcherId) ? 'true' : 'false'}
                              onClick={() => togglePin(shapeSpotlight.pitcherId)}
                            >
                              {pinnedIds.includes(shapeSpotlight.pitcherId) ? '✓ Pinned' : '+ Pin'}
                            </button>
                          </div>
                        </div>
                      )}

                      {batterPreview && (
                        <div
                          style={{
                            background: SURFACE,
                            border: `1px solid ${pinnedIds.includes(batterPreview.id) ? ORANGE : LINE}`,
                            borderRadius: 4,
                            padding: '10px 12px',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 10,
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                            <Headshot id={batterPreview.id} name={batterPreview.name} size={36} />
                            <div style={{ minWidth: 0 }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                                <Link href={batterPreview.href} style={{ fontWeight: 800, fontSize: 14, color: INK, textDecoration: 'none' }}>
                                  {batterPreview.name}
                                </Link>
                                <span style={{ fontSize: 10.5, fontWeight: 800, color: ORANGE_TEXT, background: ORANGE_TINT, padding: '1px 6px', borderRadius: 3 }}>
                                  Hot zone · {fmtXwoba(batterPreview.spotXwoba)} xwOBA
                                </span>
                              </div>
                              <div style={{ fontSize: 12, color: MUTE, marginTop: 2 }}>
                                Leading pocket: {batterPreview.spotName} · MLB avg .315 xwOBA
                              </div>
                            </div>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                            <MiniSpark points={[0.31, 0.34, 0.37, 0.42, batterPreview.spotXwoba ?? 0.46]} stroke={ORANGE} />
                            <button
                              type="button"
                              className="x9s-dash-pin"
                              data-pinned={pinnedIds.includes(batterPreview.id) ? 'true' : 'false'}
                              onClick={() => togglePin(batterPreview.id)}
                            >
                              {pinnedIds.includes(batterPreview.id) ? '✓ Pinned' : '+ Pin'}
                            </button>
                          </div>
                        </div>
                      )}

                      {doors.slice(0, 2).map(d => (
                        <div
                          key={d.label}
                          style={{
                            background: SURFACE,
                            border: `1px solid ${pinnedIds.includes(d.personId) ? ORANGE : LINE}`,
                            borderRadius: 4,
                            padding: '10px 12px',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 10,
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                            <Headshot id={d.personId} name={d.name} size={34} />
                            <div style={{ minWidth: 0 }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                                <Link href={d.personHref} style={{ fontWeight: 800, fontSize: 13.5, color: INK, textDecoration: 'none' }}>
                                  {d.name}
                                </Link>
                                <span style={{ fontSize: 10.5, fontWeight: 800, color: '#0D3B66', background: '#EAF2FB', padding: '1px 6px', borderRadius: 3 }}>
                                  {d.label}: {d.value}
                                </span>
                              </div>
                              <div style={{ fontSize: 11.5, color: MUTE, marginTop: 1 }}>{d.team} · Live {year} leader</div>
                            </div>
                          </div>
                          <button
                            type="button"
                            className="x9s-dash-pin"
                            data-pinned={pinnedIds.includes(d.personId) ? 'true' : 'false'}
                            onClick={() => togglePin(d.personId)}
                          >
                            {pinnedIds.includes(d.personId) ? '✓ Pinned' : '+ Pin'}
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Right Side Rail: Automatic Watch Rules + Instant Free Save */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <div style={{ background: CREAM, border: `1px solid ${LINE}`, borderRadius: 4, padding: 14 }}>
                      <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase', color: INK, marginBottom: 8 }}>
                        Automatic Watch Rules
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                        {WATCH_PREVIEW_ROWS.slice(0, 3).map(rule => (
                          <div key={rule.label} style={{ display: 'flex', alignItems: 'flex-start', gap: 7, fontSize: 12 }}>
                            <span style={{ width: 6, height: 6, borderRadius: '50%', background: GOOD, marginTop: 5, flexShrink: 0 }} />
                            <div>
                              <div style={{ fontWeight: 800, color: INK, lineHeight: 1.25 }}>{rule.label}</div>
                              <div style={{ fontSize: 11, color: MUTE, lineHeight: 1.35 }}>{rule.detail}</div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div
                      style={{
                        background: ORANGE_TINT,
                        border: `1px solid ${ORANGE_BORDER}`,
                        borderRadius: 4,
                        padding: 14,
                      }}
                    >
                      <div style={{ fontSize: 13.5, fontWeight: 900, color: INK, marginBottom: 4 }}>
                        {pinnedIds.length > 0
                          ? `Save your ${previewClub} desk (${pinnedIds.length} pinned)`
                          : `Save your ${previewClub} desk free`}
                      </div>
                      <p style={{ margin: '0 0 10px', fontSize: 12, color: BODY, lineHeight: 1.45 }}>
                        Unlock full leaderboards, track {FREE_FOLLOW_LIMITS.players} players &amp; {FREE_FOLLOW_LIMITS.teams} clubs, and wake up to post-game Statcast alerts.
                      </p>
                      <button
                        type="button"
                        className="x9s-btn-primary"
                        onClick={() => openSignup('home_hero_dashboard')}
                        style={{ width: '100%', minHeight: 40, fontSize: 13 }}
                      >
                        Sign up for free access here
                        <ArrowRight size={15} aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* ANIMATED TABLET + PHONE TOOL SHOWCASE */}
      <HomeDeviceShowcase
        year={year}
        shapeSpotlight={shapeSpotlight}
        batterPreview={batterPreview}
        sequencePreview={sequencePreview}
        doors={doors}
      />

      {/* SCREEN 2 — ONE-OF-A-KIND PITCH SHAPE LAB */}
      <section className="x9s-section x9s-section-white" id="pitch-shape" aria-label="Pitch Shape Lab across five pro levels">
        <div className="x9s-wrap">
          <p className="x9s-kicker">Pitch Shape Lab · Five Pro Levels</p>
          <h2 className="x9s-h2">Grade the pitch physics before the box score catches up.</h2>
          <p className="x9s-sub">
            Front offices grade velocity, Induced Vertical Break (IVB), and arm-side Horizontal Break (HB) before trusting surface ERA because physics drives whiffs long before results settle. Movement traits stabilize in roughly 50 to 100 pitches, whereas ERA takes a full season to outrun BABIP swings and defensive noise.
          </p>

          <div className="x9s-levels" aria-label="Tracked baseball levels">
            {LEVEL_LINKS.map(lvl => (
              <Link key={lvl.label} href={lvl.href} className="x9s-level-chip">
                {lvl.label}
              </Link>
            ))}
          </div>

          {/* Live Pitch Shape Surface embedded directly so visitors can inspect real movement physics */}
          {shapeSpotlight && (
            <div
              style={{
                background: CREAM,
                border: `1px solid ${LINE}`,
                borderRadius: 4,
                padding: '20px 22px',
                marginBottom: 22,
              }}
            >
              <HomeRedesignPitchMap spotlight={shapeSpotlight} />
            </div>
          )}

          {/* 3 Plain-English MLB Analyst Explainers */}
          <div className="x9s-ps-pillars">
            <article
              style={{
                background: CREAM,
                border: `1px solid ${LINE}`,
                borderRadius: 4,
                padding: '16px 18px',
              }}
            >
              <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: ORANGE_TEXT, marginBottom: 4 }}>
                Induced Vertical Break (IVB)
              </div>
              <h3 style={{ margin: '0 0 6px', fontSize: 15.5, fontWeight: 900, color: INK }}>
                &ldquo;Rise&rdquo; vs. Gravity
              </h3>
              <p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.5, color: BODY }}>
                Measures how many inches a pitch resists gravity compared to a spinless ball. League-average RHP four-seamers average ~15–16 in of IVB; elite 18+ in &ldquo;ride&rdquo; beats bats at the top of the zone because hitters swing under the late vertical plane.
              </p>
            </article>

            <article
              style={{
                background: CREAM,
                border: `1px solid ${LINE}`,
                borderRadius: 4,
                padding: '16px 18px',
              }}
            >
              <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: '#0D3B66', marginBottom: 4 }}>
                Horizontal Break (HB)
              </div>
              <h3 style={{ margin: '0 0 6px', fontSize: 15.5, fontWeight: 900, color: INK }}>
                Arm-Side Run vs. Glove-Side Sweep
              </h3>
              <p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.5, color: BODY }}>
                Tracks lateral movement in inches on one arm-side scale (lefties mirrored to match). Heavy arm-side run jams same-handed hitters, while big glove-side sweepers widen platoon separation and pull swings off the outer edge for chase.
              </p>
            </article>

            <article
              style={{
                background: CREAM,
                border: `1px solid ${LINE}`,
                borderRadius: 4,
                padding: '16px 18px',
              }}
            >
              <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: ORANGE_TEXT, marginBottom: 4 }}>
                League Whiff Surface · Luck vs. Skill
              </div>
              <h3 style={{ margin: '0 0 6px', fontSize: 15.5, fontWeight: 900, color: INK }}>
                Shape vs. Surface ERA
              </h3>
              <p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.5, color: BODY }}>
                Every pitcher&apos;s average shape lands directly on the MLB whiff-per-swing heatmap — anchored to league baselines, 100-pitch percentile ranks, and masked where swing samples are thin. Spot arms whose stuff plays in elite red zones despite inflated ERA, and grade Triple-A, Florida State, and Arizona Fall prospects on the exact same physical scale.
              </p>
            </article>
          </div>

          <div className="x9s-tour-grid">
            <div className="x9s-tour-list" role="tablist" aria-label="Pitch Shape Lab views">
              {TOUR_STEPS.map(step => {
                const selected = step.key === activeTour.key
                return (
                  <button
                    key={step.key}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    className="x9s-tour-btn"
                    onClick={() => setTourKey(step.key)}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                      <span style={{ fontSize: 16.5, fontWeight: 800, color: selected ? ORANGE_TEXT : INK }}>
                        {step.tab}
                      </span>
                      <span style={{ fontSize: 12, fontWeight: 700, color: MUTE }}>{step.badge}</span>
                    </div>
                    <p style={{ margin: '6px 0 0', fontSize: 14.5, lineHeight: 1.48, color: BODY }}>
                      {step.detail}
                    </p>
                    {selected && (
                      <div style={{ marginTop: 10 }}>
                        <Link
                          href={step.href}
                          onClick={e => e.stopPropagation()}
                          className="x9s-text-link"
                          style={{ minHeight: 32 }}
                        >
                          {step.cta}
                          <ArrowRight size={15} aria-hidden="true" />
                        </Link>
                      </div>
                    )}
                  </button>
                )
              })}
            </div>

            <Link href={activeTour.href} className="x9s-tour-stage" aria-label={activeTour.cta}>
              <div className="x9s-tour-img-wrap">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={activeTour.image} alt={activeTour.alt} className="x9s-tour-img" />
              </div>
            </Link>
          </div>
        </div>
      </section>

      {/* SCREEN 3 — INSIDE THE PITCHING & BATTING LABS */}
      <section className="x9s-section" id="labs" aria-label="Inside the Pitching and Batting Labs">
        <div className="x9s-wrap">
          <p className="x9s-kicker">Deep player labs</p>
          <h2 className="x9s-h2">Inside the Pitching and Batting Labs.</h2>
          <p className="x9s-sub">
            More than a stat card: open any MLB player to walk through 11 Pitching Lab views or 13 Batting Lab views, from release points and bat speed to hot-zone overlays and count sequencing.
          </p>

          <div className="x9s-lab-switch" role="tablist" aria-label="Inspect Pitching Lab or Batting Lab">
            <button
              type="button"
              role="tab"
              aria-selected={deepLab === 'pitching'}
              className="x9s-lab-switch-btn"
              onClick={() => setDeepLab('pitching')}
            >
              Pitching Lab · 11 views
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={deepLab === 'batting'}
              className="x9s-lab-switch-btn"
              onClick={() => setDeepLab('batting')}
            >
              Batting Lab · 13 views
            </button>
          </div>

          <div className="x9s-deep-grid" role="tabpanel">
            <div className="x9s-deep-preview">
              {deepLab === 'pitching' ? (
                <>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                    <div>
                      <div style={{ fontSize: 12, fontWeight: 800, color: ORANGE_TEXT, textTransform: 'uppercase', letterSpacing: '0.07em' }}>
                        Live Pitching Lab preview
                      </div>
                      <h3 style={{ margin: '4px 0 0', fontSize: 22, fontWeight: 800, color: INK }}>
                        {pitcherPreview ? pitcherPreview.name : 'Catcher-view location & arsenal'}
                      </h3>
                    </div>
                    {pitcherPreview && <Headshot id={pitcherPreview.id} name={pitcherPreview.name} size={46} />}
                  </div>

                  <div className="x9s-lab-visual">
                    {pitcherZoneGridSlot ?? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src="/guide/pitch-shape/v3-pitcher-top.jpg"
                        alt="Pitching Lab arsenal view"
                        style={{ width: '100%', height: 'auto', borderRadius: 8, display: 'block' }}
                      />
                    )}
                  </div>

                  <p className="hr2-body">
                    {pitcherPreview
                      ? `Go-to spot: ${pitcherPreview.spotName}${pitcherPreview.spotUsage != null ? ` (${pitcherPreview.spotUsage.toFixed(1)}% usage)` : ''}, measured across ${pitcherPreview.totalPitches.toLocaleString('en-US')} tracked pitches.`
                      : 'Compare release height, movement, pitch density, and opponent zone overlays on one player sheet.'}
                  </p>

                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
                    <Link href={pitcherPreview?.href ?? '/mlb/lab/pitching-lab'} className="x9s-btn-secondary">
                      Open Pitching Lab
                      <ArrowRight size={16} aria-hidden="true" />
                    </Link>
                    <Link href={signupHref('home_pitching_lab')} className="x9s-text-link">
                      Create free account
                      <ArrowRight size={15} aria-hidden="true" />
                    </Link>
                  </div>
                </>
              ) : (
                <>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                    <div>
                      <div style={{ fontSize: 12, fontWeight: 800, color: ORANGE_TEXT, textTransform: 'uppercase', letterSpacing: '0.07em' }}>
                        Live Batting Lab preview
                      </div>
                      <h3 style={{ margin: '4px 0 0', fontSize: 22, fontWeight: 800, color: INK }}>
                        {batterPreview ? batterPreview.name : 'Zone damage & swing mechanics'}
                      </h3>
                    </div>
                    {batterPreview && <Headshot id={batterPreview.id} name={batterPreview.name} size={46} />}
                  </div>

                  <div className="x9s-lab-visual">
                    {batterPreview ? (
                      <BatterZoneBoard batter={batterPreview} />
                    ) : (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src="/guide/pitch-shape/map-hover.webp"
                        alt="Batting Lab zone overview"
                        style={{ width: '100%', height: 'auto', borderRadius: 8, display: 'block' }}
                      />
                    )}
                  </div>

                  <p className="hr2-body">
                    {batterPreview
                      ? `Hottest damage zone: ${batterPreview.spotName} (${fmtXwoba(batterPreview.spotXwoba)} xwOBA) across ${batterPreview.totalPa.toLocaleString('en-US')} plate appearances.`
                      : 'Review bat speed, chase rates, pulled-air spray charts, and platoon splits on one hitter sheet.'}
                  </p>

                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
                    <Link href={batterPreview?.href ?? '/mlb/lab/batting-lab'} className="x9s-btn-secondary">
                      Open Batting Lab
                      <ArrowRight size={16} aria-hidden="true" />
                    </Link>
                    <Link href={signupHref('home_batting_lab')} className="x9s-text-link">
                      Open 6 free Batting Lab tabs
                      <ArrowRight size={15} aria-hidden="true" />
                    </Link>
                  </div>
                </>
              )}
            </div>

            <div>
              <div className="x9s-deep-groups">
                {activeLabGroups.map(grp => (
                  <div key={grp.group} className="x9s-group-card">
                    <div style={{ fontSize: 12, fontWeight: 800, color: ORANGE_TEXT, textTransform: 'uppercase', letterSpacing: '0.07em' }}>
                      {grp.group}
                    </div>
                    <p style={{ margin: '6px 0 0', fontSize: 15, lineHeight: 1.5, color: BODY }}>
                      {grp.summary}
                    </p>
                    <div className="x9s-tab-chips">
                      {grp.tabs.map(tab => (
                        <Link
                          key={tab.name}
                          href={tabHref(deepLab === 'pitching' ? pitcherBase : batterBase, tab.seg)}
                          className="x9s-tab-chip"
                        >
                          <span>{tab.name}</span>
                          {tab.access === 'Free account' && (
                            <span
                              className="x9s-access-tag"
                              style={{ background: SURFACE, color: ORANGE_TEXT, border: `1px solid ${ORANGE_BORDER}` }}
                            >
                              Free account
                            </span>
                          )}
                          {tab.access === 'Pro' && (
                            <span
                              className="x9s-access-tag"
                              style={{ background: ORANGE_TINT, color: ORANGE_TEXT }}
                            >
                              Pro
                            </span>
                          )}
                        </Link>
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              <div className="x9s-deep-cta-strip">
                <div style={{ minWidth: 0, flex: '1 1 260px' }}>
                  <div style={{ fontSize: 15.5, fontWeight: 800, color: INK }}>
                    {deepLab === 'batting'
                      ? 'A free account opens 6 Batting Lab tabs right away.'
                      : 'Track any pitcher on My x9Lab with free post-game alerts.'}
                  </div>
                  <div style={{ fontSize: 14, color: BODY, marginTop: 2 }}>
                    {deepLab === 'batting'
                      ? 'Contact, Swing, Approach, Spray, Platoon, and Outcomes open the second you sign in.'
                      : `Follow up to ${FREE_FOLLOW_LIMITS.players} players and ${FREE_FOLLOW_LIMITS.teams} clubs free, then expand into Pro tabs anytime.`}
                  </div>
                </div>
                <Link href={signupHref(`home_${deepLab}_strip`)} className="x9s-btn-primary">
                  Create free account
                  <ArrowRight size={16} aria-hidden="true" />
                </Link>
              </div>
            </div>
          </div>

          {/* Supporting 3-card row */}
          <div className="x9s-more-grid">
            <article className="x9s-card">
              <h3 className="x9s-card-title">Sequencing Lab</h3>
              <p className="x9s-card-body">
                What a pitcher throws after every pitch, in every count, and with two strikes, compared side by side.
              </p>
              <div className="x9s-card-viz">
                <div style={{ display: 'grid', gap: 9 }}>
                  {seqBars.map(p => (
                    <div key={p.code} style={{ display: 'grid', gridTemplateColumns: '84px 1fr 40px', alignItems: 'center', gap: 8 }}>
                      <span style={{ fontSize: 13, fontWeight: 700, color: INK, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {pitchLabel(p.code)}
                      </span>
                      <div style={{ height: 9, borderRadius: 4, background: SURFACE, border: `1px solid ${LINE}`, overflow: 'hidden' }}>
                        <div
                          style={{
                            width: `${Math.max(8, Math.min(100, Math.round(p.pct)))}%`,
                            height: '100%',
                            background: pitchColor(p.code) || ORANGE,
                            borderRadius: 3,
                          }}
                        />
                      </div>
                      <span style={{ fontSize: 13, fontWeight: 800, color: BODY, textAlign: 'right' }}>
                        {Math.round(p.pct)}%
                      </span>
                    </div>
                  ))}
                </div>
              </div>
              <div className="x9s-card-links">
                <Link href={sequencePreview?.href ?? '/mlb/lab/sequencing'} className="x9s-text-link">
                  Open Sequencing Lab
                  <ArrowRight size={15} aria-hidden="true" />
                </Link>
              </div>
            </article>

            <article className="x9s-card">
              <h3 className="x9s-card-title">Spray &amp; Situational Craft</h3>
              <p className="x9s-card-body">
                Park-adjusted pulled fly balls and a runner-speed simulator showing how baserunning drives club offense.
              </p>
              <div className="x9s-card-viz">
                <div style={{ display: 'grid', gap: 8 }}>
                  <div style={{ background: SURFACE, border: `1px solid ${LINE}`, borderRadius: 8, padding: '10px 12px' }}>
                    <div style={{ fontSize: 11.5, fontWeight: 800, color: ORANGE_TEXT, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                      Spray Lab
                    </div>
                    <div style={{ fontSize: 14.5, fontWeight: 800, color: INK, marginTop: 2 }}>
                      Pulled air vs. wall distance across all 30 parks
                    </div>
                  </div>
                  <div style={{ background: SURFACE, border: `1px solid ${LINE}`, borderRadius: 8, padding: '10px 12px' }}>
                    <div style={{ fontSize: 11.5, fontWeight: 800, color: ORANGE_TEXT, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                      Situational Craft
                    </div>
                    <div style={{ fontSize: 14.5, fontWeight: 800, color: INK, marginTop: 2 }}>
                      Same swing, faster legs runner simulator
                    </div>
                  </div>
                </div>
              </div>
              <div className="x9s-card-links">
                <Link href="/mlb/lab/spray" className="x9s-text-link">
                  Open Spray Lab
                  <ArrowRight size={15} aria-hidden="true" />
                </Link>
                <Link href="/mlb/lab/situational-craft" className="x9s-text-link">
                  Situational Craft
                  <ArrowRight size={15} aria-hidden="true" />
                </Link>
              </div>
            </article>

            <article className="x9s-card">
              <h3 className="x9s-card-title">Scout Reports &amp; Watch Rules</h3>
              <p className="x9s-card-body">
                Pre-game matchup sheets, bullpen rest, and post-game alerts for velocity dips, new pitches, or shape drift.
              </p>
              <div className="x9s-card-viz">
                <div style={{ display: 'grid', gap: 7 }}>
                  {WATCH_PREVIEW_ROWS.slice(0, 3).map(row => (
                    <div
                      key={row.label}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 10,
                        background: SURFACE,
                        border: `1px solid ${LINE}`,
                        borderRadius: 8,
                        padding: '8px 10px',
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: 13.5, fontWeight: 800, color: INK }}>{row.label}</div>
                        <div style={{ fontSize: 12.5, color: MUTE }}>{row.detail}</div>
                      </div>
                      <span
                        style={{
                          flexShrink: 0,
                          fontSize: 11,
                          fontWeight: 800,
                          padding: '2px 7px',
                          borderRadius: 5,
                          background: row.plan === 'Pro' ? ORANGE_TINT : SAND,
                          color: row.plan === 'Pro' ? ORANGE_TEXT : BODY,
                        }}
                      >
                        {row.plan}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
              <div className="x9s-card-links">
                <Link href="/mlb/scout-reports" className="x9s-text-link">
                  Open Scout Reports
                  <ArrowRight size={15} aria-hidden="true" />
                </Link>
                <Link href={signupHref('home_watch_card')} className="x9s-text-link">
                  Set Watch Rules
                  <ArrowRight size={15} aria-hidden="true" />
                </Link>
              </div>
            </article>
          </div>
        </div>
      </section>

      {/* SCREEN 4 — MY X9LAB DASHBOARD PREVIEW */}
      <section className="x9s-section x9s-section-white" id="my-x9lab" aria-label="My x9Lab personal dashboard preview">
        <div className="x9s-wrap">
          <p className="x9s-kicker">Your My x9Lab dashboard</p>
          <h2 className="x9s-h2">The front-office board waiting when you sign in.</h2>
          <p className="x9s-sub">
            Every free account opens straight into My x9Lab: follow up to {FREE_FOLLOW_LIMITS.players} players and {FREE_FOLLOW_LIMITS.teams} clubs, read what changed since your last visit, inspect player trends, and set automated Watch Rules.
          </p>

          <div className="x9s-me-window">
            <div className="x9s-me-chrome">
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span style={{ width: 28, height: 28, borderRadius: 6, background: ORANGE, color: '#FFFFFF', fontWeight: 800, fontSize: 12.5, display: 'grid', placeItems: 'center' }}>
                  x9
                </span>
                <span style={{ fontWeight: 800, fontSize: 16, color: INK }}>My x9Lab</span>
                <span style={{ fontSize: 12.5, fontWeight: 700, color: MUTE }}>· Signed-in home screen</span>
              </div>
              <Link href={signupHref('home_me_chrome')} className="x9s-text-link" style={{ minHeight: 34, fontSize: 14 }}>
                Create free account to build yours
                <ArrowRight size={15} aria-hidden="true" />
              </Link>
            </div>

            <div className="x9s-me-shell">
              {/* Left sidebar matching MeSidebar */}
              <aside>
                <div className="x9s-me-side" role="tablist" aria-label="My x9Lab workspace sections">
                  {ME_SIDEBAR_ITEMS.map(item => (
                    <button
                      key={item.id}
                      type="button"
                      role="tab"
                      aria-selected={mePane === item.id}
                      className="x9s-me-nav-btn"
                      onClick={() => setMePane(item.id)}
                    >
                      <span>{item.label}</span>
                      {item.pro && (
                        <span style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.06em', padding: '2px 6px', borderRadius: 4, background: ORANGE_TINT, color: ORANGE_TEXT }}>
                          PRO
                        </span>
                      )}
                    </button>
                  ))}
                </div>

                <div className="x9s-me-sidecard">
                  <div style={{ fontSize: 14, fontWeight: 800, color: INK }}>Built around your roster</div>
                  <p style={{ margin: '5px 0 12px', fontSize: 13, lineHeight: 1.45, color: BODY }}>
                    Follow {FREE_FOLLOW_LIMITS.players} players and {FREE_FOLLOW_LIMITS.teams} clubs free, or go unlimited on Founding Pro.
                  </p>
                  <Link href={signupHref('home_me_sidebar')} className="x9s-btn-primary" style={{ width: '100%', minHeight: 40, fontSize: 13.5, padding: '0 14px' }}>
                    Create free account
                  </Link>
                </div>
              </aside>

              {/* Right dashboard content */}
              <div role="tabpanel" style={{ display: 'grid', gap: 16, minWidth: 0 }}>
                {mePane === 'overview' && (
                  <>
                    <div className="x9s-me-panel">
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', marginBottom: 12 }}>
                        <h3 style={{ margin: 0, fontSize: 17, fontWeight: 800, color: INK }}>Since you were last here</h3>
                        <span style={{ fontSize: 12.5, fontWeight: 700, color: MUTE }}>Watch Rules &amp; followed club activity</span>
                      </div>
                      <div style={{ display: 'grid', gap: 8 }}>
                        {WATCH_PREVIEW_ROWS.slice(0, 3).map(row => (
                          <div
                            key={row.label}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              gap: 12,
                              background: CREAM,
                              border: `1px solid ${LINE}`,
                              borderRadius: 8,
                              padding: '10px 12px',
                            }}
                          >
                            <div style={{ minWidth: 0 }}>
                              <div style={{ fontSize: 14, fontWeight: 800, color: INK }}>{row.label}</div>
                              <div style={{ fontSize: 13, color: BODY }}>{row.detail}</div>
                            </div>
                            <span style={{ flexShrink: 0, fontSize: 11.5, fontWeight: 800, padding: '3px 8px', borderRadius: 5, background: SURFACE, border: `1px solid ${LINE}`, color: ORANGE_TEXT }}>
                              {row.plan}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="x9s-me-panel">
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                        <h3 style={{ margin: 0, fontSize: 17, fontWeight: 800, color: INK }}>Your follows</h3>
                        <span style={{ fontSize: 12.5, fontWeight: 700, color: MUTE }}>
                          Season lines, percentiles &amp; last outing vs. baseline
                        </span>
                      </div>
                      <div className="x9s-me-follows">
                        {pitcherPreview && (
                          <div style={{ background: CREAM, border: `1px solid ${LINE}`, borderRadius: 10, padding: 15 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                              <Headshot id={pitcherPreview.id} name={pitcherPreview.name} size={42} />
                              <div style={{ flex: 1, minWidth: 0 }}>
                                <div style={{ fontWeight: 800, fontSize: 15.5, color: INK }}>{pitcherPreview.name}</div>
                                <div style={{ fontSize: 12.5, color: MUTE }}>{pitcherPreview.team ?? 'MLB'} · Pitcher</div>
                              </div>
                              <span style={{ fontSize: 10.5, fontWeight: 800, color: GOOD, border: `1px solid ${GOOD}`, borderRadius: 4, padding: '2px 6px' }}>
                                WATCHED
                              </span>
                            </div>
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 6, marginTop: 12 }}>
                              <div style={{ background: SURFACE, borderRadius: 6, padding: '8px 6px', textAlign: 'center' }}>
                                <div style={{ fontSize: 15, fontWeight: 800, color: INK }}>{shapeSpotlight ? `${shapeSpotlight.velo.toFixed(1)}` : '—'}</div>
                                <div style={{ fontSize: 11, color: MUTE }}>Fastball</div>
                              </div>
                              <div style={{ background: SURFACE, borderRadius: 6, padding: '8px 6px', textAlign: 'center' }}>
                                <div style={{ fontSize: 15, fontWeight: 800, color: INK }}>{shapeSpotlight ? `${shapeSpotlight.ivb.toFixed(1)} in` : '—'}</div>
                                <div style={{ fontSize: 11, color: MUTE }}>Ride</div>
                              </div>
                              <div style={{ background: SURFACE, borderRadius: 6, padding: '8px 6px', textAlign: 'center' }}>
                                <div style={{ fontSize: 15, fontWeight: 800, color: INK }}>{pitcherPreview.totalPitches.toLocaleString('en-US')}</div>
                                <div style={{ fontSize: 11, color: MUTE }}>Pitches</div>
                              </div>
                            </div>
                            <div style={{ marginTop: 12, display: 'grid', gap: 6 }}>
                              {[
                                { label: 'Velocity', pct: shapeSpotlight?.veloPctile ?? 96 },
                                { label: 'Ride', pct: shapeSpotlight?.ridePctile ?? 84 },
                              ].map(bar => (
                                <div key={bar.label} style={{ display: 'grid', gridTemplateColumns: '64px 1fr 28px', gap: 8, alignItems: 'center', fontSize: 12.5 }}>
                                  <span style={{ color: MUTE }}>{bar.label}</span>
                                  <span style={{ height: 7, borderRadius: 4, background: SURFACE, overflow: 'hidden' }}>
                                    <span style={{ display: 'block', height: '100%', width: `${bar.pct}%`, background: ORANGE, borderRadius: 4 }} />
                                  </span>
                                  <b style={{ textAlign: 'right', color: INK }}>{bar.pct}</b>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {batterPreview && (
                          <div style={{ background: CREAM, border: `1px solid ${LINE}`, borderRadius: 10, padding: 15 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                              <Headshot id={batterPreview.id} name={batterPreview.name} size={42} />
                              <div style={{ flex: 1, minWidth: 0 }}>
                                <div style={{ fontWeight: 800, fontSize: 15.5, color: INK }}>{batterPreview.name}</div>
                                <div style={{ fontSize: 12.5, color: MUTE }}>{batterPreview.team ?? 'MLB'} · Hitter</div>
                              </div>
                              <span style={{ fontSize: 10.5, fontWeight: 800, color: ORANGE_TEXT, border: `1px solid ${ORANGE_BORDER}`, background: ORANGE_TINT, borderRadius: 4, padding: '2px 6px' }}>
                                FOLLOWED
                              </span>
                            </div>
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 6, marginTop: 12 }}>
                              <div style={{ background: SURFACE, borderRadius: 6, padding: '8px 6px', textAlign: 'center' }}>
                                <div style={{ fontSize: 15, fontWeight: 800, color: ORANGE_TEXT }}>{fmtXwoba(batterPreview.spotXwoba)}</div>
                                <div style={{ fontSize: 11, color: MUTE }}>Hot zone</div>
                              </div>
                              <div style={{ background: SURFACE, borderRadius: 6, padding: '8px 6px', textAlign: 'center' }}>
                                <div style={{ fontSize: 15, fontWeight: 800, color: COOL_BLUE }}>{fmtXwoba(batterPreview.coldSpotXwoba)}</div>
                                <div style={{ fontSize: 11, color: MUTE }}>Cold zone</div>
                              </div>
                              <div style={{ background: SURFACE, borderRadius: 6, padding: '8px 6px', textAlign: 'center' }}>
                                <div style={{ fontSize: 15, fontWeight: 800, color: INK }}>{batterPreview.totalPa.toLocaleString('en-US')}</div>
                                <div style={{ fontSize: 11, color: MUTE }}>PA</div>
                              </div>
                            </div>
                            <div style={{ marginTop: 12, display: 'grid', gap: 6 }}>
                              <div style={{ display: 'grid', gridTemplateColumns: '74px 1fr 34px', gap: 8, alignItems: 'center', fontSize: 12.5 }}>
                                <span style={{ color: MUTE }}>Damage</span>
                                <span style={{ height: 7, borderRadius: 4, background: SURFACE, overflow: 'hidden' }}>
                                  <span style={{ display: 'block', height: '100%', width: '88%', background: ORANGE, borderRadius: 4 }} />
                                </span>
                                <b style={{ textAlign: 'right', color: INK }}>13</b>
                              </div>
                              <div style={{ fontSize: 12, color: BODY }}>
                                13 Batting Lab views &amp; post-game spray updates pinned to your desk.
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  </>
                )}

                {mePane === 'trends' && (
                  <div className="x9s-me-panel">
                    <h3 style={{ margin: '0 0 6px', fontSize: 18, fontWeight: 800, color: INK }}>Player trends</h3>
                    <p style={{ margin: '0 0 16px', fontSize: 14.5, color: BODY }}>
                      Track outing-by-outing fastball velocity, pitch ride, and rolling contact quality against each followed player&apos;s season baseline.
                    </p>
                    <div style={{ display: 'grid', gap: 10 }}>
                      {[
                        { name: pitcherPreview?.name ?? 'Followed starter', stat: 'Fastball velocity vs. season baseline', pts: [98.6, 99.1, 99.7, 100.1, 100.6], tone: GOOD },
                        { name: batterPreview?.name ?? 'Followed hitter', stat: 'Rolling 30-day xwOBA in heart of zone', pts: [0.33, 0.36, 0.39, 0.44, 0.48], tone: ORANGE },
                      ].map(row => (
                        <div key={row.name} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, background: CREAM, border: `1px solid ${LINE}`, borderRadius: 8, padding: '12px 14px' }}>
                          <div>
                            <div style={{ fontSize: 15, fontWeight: 800, color: INK }}>{row.name}</div>
                            <div style={{ fontSize: 13, color: BODY }}>{row.stat}</div>
                          </div>
                          <MiniSpark points={row.pts} stroke={row.tone} />
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {mePane === 'rules' && (
                  <div className="x9s-me-panel">
                    <h3 style={{ margin: '0 0 6px', fontSize: 18, fontWeight: 800, color: INK }}>Watchlist rules</h3>
                    <p style={{ margin: '0 0 16px', fontSize: 14.5, color: BODY }}>
                      Automated post-game rules run after every slate and notify your My x9Lab bell or inbox when a followed player crosses a threshold.
                    </p>
                    <div style={{ display: 'grid', gap: 8 }}>
                      {WATCH_PREVIEW_ROWS.map(row => (
                        <div key={row.label} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, background: CREAM, border: `1px solid ${LINE}`, borderRadius: 8, padding: '10px 14px' }}>
                          <div>
                            <div style={{ fontSize: 14.5, fontWeight: 800, color: INK }}>{row.label}</div>
                            <div style={{ fontSize: 13, color: BODY }}>{row.detail}</div>
                          </div>
                          <span style={{ flexShrink: 0, fontSize: 11.5, fontWeight: 800, padding: '3px 8px', borderRadius: 5, background: row.plan === 'Pro' ? ORANGE_TINT : SURFACE, border: `1px solid ${row.plan === 'Pro' ? ORANGE_BORDER : LINE}`, color: row.plan === 'Pro' ? ORANGE_TEXT : BODY }}>
                            {row.plan}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {mePane === 'compare' && (
                  <div className="x9s-me-panel">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                      <h3 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: INK }}>Compare follows</h3>
                      <span style={{ fontSize: 11, fontWeight: 800, padding: '2px 7px', borderRadius: 4, background: ORANGE_TINT, color: ORANGE_TEXT }}>PRO</span>
                    </div>
                    <p style={{ margin: '0 0 16px', fontSize: 14.5, color: BODY }}>
                      Line up your followed pitchers or hitters on one percentile board to compare velocity, ride, whiff rate, and batted-ball quality side by side.
                    </p>
                    <div style={{ display: 'grid', gap: 10 }}>
                      {[
                        { label: 'Fastball velocity percentile', a: 99, b: 82 },
                        { label: 'Whiff rate percentile', a: 91, b: 78 },
                        { label: 'Zone command consistency', a: 74, b: 86 },
                      ].map(row => (
                        <div key={row.label} style={{ background: CREAM, border: `1px solid ${LINE}`, borderRadius: 8, padding: '11px 14px' }}>
                          <div style={{ fontSize: 13.5, fontWeight: 800, color: INK, marginBottom: 7 }}>{row.label}</div>
                          <div style={{ display: 'grid', gap: 5 }}>
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 30px', gap: 8, alignItems: 'center' }}>
                              <div style={{ height: 7, borderRadius: 4, background: SURFACE, overflow: 'hidden' }}>
                                <div style={{ width: `${row.a}%`, height: '100%', background: ORANGE, borderRadius: 4 }} />
                              </div>
                              <span style={{ fontSize: 12.5, fontWeight: 800, color: INK, textAlign: 'right' }}>{row.a}</span>
                            </div>
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 30px', gap: 8, alignItems: 'center' }}>
                              <div style={{ height: 7, borderRadius: 4, background: SURFACE, overflow: 'hidden' }}>
                                <div style={{ width: `${row.b}%`, height: '100%', background: COOL_BLUE, borderRadius: 4 }} />
                              </div>
                              <span style={{ fontSize: 12.5, fontWeight: 800, color: BODY, textAlign: 'right' }}>{row.b}</span>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {mePane === 'graphs' && (
                  <div className="x9s-me-panel">
                    <h3 style={{ margin: '0 0 6px', fontSize: 18, fontWeight: 800, color: INK }}>League &amp; graphs</h3>
                    <p style={{ margin: '0 0 16px', fontSize: 14.5, color: BODY }}>
                      Plot your followed players against the full league on custom Statcast scatter charts and export clean graphics directly from your board.
                    </p>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10 }}>
                      {[
                        { title: 'Where you left off', desc: 'Resume any lab, player sheet, or game preview in one click.' },
                        { title: 'Ask the Stats', desc: '10 plain-English Statcast lookups a day free, unlimited on Pro.' },
                        { title: 'Custom scatter charts', desc: 'Highlight followed players across league-wide leaderboards.' },
                      ].map(box => (
                        <div key={box.title} style={{ background: CREAM, border: `1px solid ${LINE}`, borderRadius: 8, padding: 14 }}>
                          <div style={{ fontSize: 14.5, fontWeight: 800, color: INK }}>{box.title}</div>
                          <div style={{ fontSize: 13, color: BODY, marginTop: 4, lineHeight: 1.45 }}>{box.desc}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SCREEN 5 — FREE VS FOUNDING PRO */}
      <section className="x9s-section x9s-section-sand" id="pricing" aria-label="Free and Founding Pro plans">
        <div className="x9s-wrap">
          <p className="x9s-kicker">Plans</p>
          <h2 className="x9s-h2">Free to use. Founding Pro for the full desk.</h2>
          <p className="x9s-sub">
            Open your My x9Lab board free with email sign-in, or claim one of the first {FOUNDING_LIMIT} Founding Pro spots.
          </p>

          <div className="x9s-plans">
            <div className="x9s-plan">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                <span style={{ fontSize: 13.5, fontWeight: 800, color: MUTE, textTransform: 'uppercase', letterSpacing: '0.07em' }}>
                  x9Lab Free
                </span>
                <span className="x9s-plan-badge" style={{ background: CREAM, color: BODY, border: `1px solid ${LINE}` }}>
                  No card needed
                </span>
              </div>
              <div style={{ marginTop: 14, display: 'flex', alignItems: 'baseline', gap: 8 }}>
                <span style={{ fontSize: 38, fontWeight: 800, letterSpacing: '-0.03em', color: INK }}>$0</span>
                <span style={{ fontSize: 15, fontWeight: 600, color: MUTE }}>forever</span>
              </div>
              <ul className="x9s-plan-list">
                {FREE_FEATURES.map(feat => (
                  <li key={feat}>
                    <Check size={17} color={ORANGE} style={{ flexShrink: 0, marginTop: 3 }} aria-hidden="true" />
                    <span>{feat}</span>
                  </li>
                ))}
              </ul>
              <div style={{ marginTop: 'auto', paddingTop: 26 }}>
                <Link href={signupHref('home_plan_free')} className="x9s-btn-secondary" style={{ width: '100%' }}>
                  Create free account
                </Link>
              </div>
            </div>

            <div className="x9s-plan x9s-plan-pro">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                <span style={{ fontSize: 13.5, fontWeight: 800, color: ORANGE_TEXT, textTransform: 'uppercase', letterSpacing: '0.07em' }}>
                  Founding Pro
                </span>
                <span className="x9s-plan-badge" style={{ background: ORANGE_TINT, color: ORANGE_TEXT, border: `1px solid ${ORANGE_BORDER}` }}>
                  First {FOUNDING_LIMIT} spots
                </span>
              </div>
              <div style={{ marginTop: 14, display: 'flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}>
                <span style={{ fontSize: 38, fontWeight: 800, letterSpacing: '-0.03em', color: INK }}>
                  {formatPrice(FOUNDING)}
                </span>
                <span style={{ fontSize: 15, fontWeight: 600, color: MUTE }}>
                  or {formatPrice(FOUNDING_MONTHLY)} · {formatPrice(STANDARD)} after
                </span>
              </div>
              <ul className="x9s-plan-list">
                {PRO_FEATURES.map(feat => (
                  <li key={feat}>
                    <Check size={17} color={ORANGE} style={{ flexShrink: 0, marginTop: 3 }} aria-hidden="true" />
                    <span>{feat}</span>
                  </li>
                ))}
              </ul>
              <div style={{ marginTop: 'auto', paddingTop: 26 }}>
                <Link href="/pricing" className="x9s-btn-primary" style={{ width: '100%' }}>
                  See full pricing
                  <ArrowRight size={17} aria-hidden="true" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SCREEN 6 — CLOSING CTA */}
      <section className="x9s-section" aria-label="Create your x9Lab account">
        <div className="x9s-wrap">
          <div className="x9s-close-box">
            <h2 className="x9s-h2">Open your front office in ten seconds.</h2>
            <p className="x9s-sub" style={{ margin: '14px auto 0' }}>
              No password, no card. Follow players, open every free lab, and set your first post-game watch rule.
            </p>
            <div className="x9s-cta-row">
              <Link href={signupHref('home_close')} className="x9s-btn-primary">
                Create free account
                <ArrowRight size={17} aria-hidden="true" />
              </Link>
              <Link href="/mlb" className="x9s-btn-secondary">
                Browse MLB hub
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}
