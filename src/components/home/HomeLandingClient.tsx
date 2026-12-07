'use client'

// src/components/home/HomeLandingClient.tsx
//
// Calm, modern baseball analytics landing page:
// - Crisp 4px box radius, light #ECE8E0 outlines, zero drop shadows
// - Balanced above-the-fold hero: plain-English positioning + PlayerSearch + compact
//   3-tab live Statcast card (Pitch Shape percentile bars, 9-Zone xwOBA, 0-0 Mix)
// - Live 4-card MLB & AAA leader strip with inline + Follow
// - 3 equal-height product pillars explaining baseball stats with live data
// - Editorial breakdowns + Ask the Stats & Stat Glossary on-ramp
// - Light-surface closing band with MLB Data Warehouse partnership

import { useState, type ReactNode } from 'react'
import Link from 'next/link'
import PlayerSearch from '@/components/PlayerSearch'
import { useAccount } from '@/components/header/useAccount'
import { openSignup } from '@/components/signup/openSignup'
import { Headshot } from './Logo'
import { pitchColor, pitchLabel } from '@/lib/lab/pitch-meta'
import { MLB_TEAMS } from '@/lib/teams'
import { C, SANS, DISPLAY, percentileTone } from '@/components/team/ui'
import type { SeasonDoor } from './SeasonDoors'
import type {
  HubFarm,
  HubFeatured,
  HubShapeSpotlight,
  SeasonPhase,
} from '@/lib/mlb-hub/types'
import type {
  RedesignArticle,
  RedesignBatterPreview,
  RedesignPitcherPreview,
  RedesignSequencePreview,
} from './HomeRedesignClient'

const NAVY = '#0D3B66'
const BORDER = '#ECE8E0'
const BORDER_HOVER = '#DCD5C9'
const RADIUS = 4

export type HomeLandingClientProps = {
  year: number
  seasonPhase: SeasonPhase
  doors: SeasonDoor[]
  articles: RedesignArticle[]
  farm: HubFarm
  shapeSpotlight: HubShapeSpotlight | null
  statOfTheDay: NonNullable<HubFeatured>['statOfTheDay']
  pitcherPreview: RedesignPitcherPreview | null
  pitcherZoneGridSlot: ReactNode
  sequencePreview: RedesignSequencePreview | null
  batterPreview: RedesignBatterPreview | null
}

const TRACKED_LEVELS = [
  { label: 'MLB', href: '/mlb/lab/pitch-shape' },
  { label: 'Triple-A', href: '/mlb/lab/pitch-shape?level=aaa' },
  { label: 'Florida State', href: '/mlb/lab/pitch-shape?level=fsl' },
  { label: 'Arizona Fall', href: '/mlb/lab/pitch-shape?level=afl' },
  { label: 'Spring', href: '/mlb/lab/pitch-shape?level=spring' },
] as const

const ASK_PROMPTS = [
  '2 out home runs in the 5th inning',
  'Juan Soto vs Yankees',
  'ERA with runners in scoring position',
  'Last grand slam in a World Series',
] as const

const GLOSSARY_QUICK = [
  { label: 'xwOBA', sub: 'Expected contact quality', href: '/mlb/glossary#xwoba' },
  { label: 'IVB & Pitch Shape', sub: 'Vertical rise & arm-side run', href: '/mlb/glossary#induced-vertical-break' },
  { label: 'CSW%', sub: 'Called strikes + whiffs', href: '/mlb/glossary#csw' },
  { label: 'FIP / xFIP', sub: 'Defense-independent pitching', href: '/mlb/glossary#fip' },
] as const

const FEATURED_CLUBS = ['phillies', 'dodgers', 'yankees', 'orioles', 'braves', 'mets', 'brewers', 'padres', 'astros', 'cubs']

function fmtDate(iso: string | null): string {
  if (!iso) return ''
  return new Date(iso).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'America/New_York',
  })
}

function fmt3(v: number | null | undefined): string {
  if (v == null) return '—'
  return v.toFixed(3).replace(/^0/, '')
}

function PctBar({ label, display, pct, note }: { label: string; display: string; pct: number | null; note: string }) {
  const safePct = pct == null ? 50 : Math.max(2, Math.min(99, Math.round(pct)))
  const tone = percentileTone(safePct)
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
        <span style={{ fontSize: 12.5, fontWeight: 700, color: C.ink }}>{label}</span>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
          <span style={{ fontSize: 13.5, fontWeight: 900, color: C.ink }}>{display}</span>
          {pct != null && (
            <span
              style={{
                fontSize: 10.5,
                fontWeight: 800,
                padding: '1px 6px',
                borderRadius: RADIUS,
                background: tone.bg,
                color: tone.fg,
              }}
            >
              {safePct}th pct
            </span>
          )}
        </div>
      </div>
      <div style={{ position: 'relative', height: 6, background: C.cream, border: `1px solid ${BORDER}`, borderRadius: 2 }}>
        <div
          style={{
            width: `${safePct}%`,
            height: '100%',
            background: tone.bar,
            borderRadius: 1,
          }}
        />
      </div>
      <div style={{ fontSize: 11, color: C.mute }}>{note}</div>
    </div>
  )
}

export default function HomeLandingClient(props: HomeLandingClientProps) {
  const {
    year,
    doors,
    articles,
    farm,
    shapeSpotlight,
    statOfTheDay,
    pitcherPreview,
    pitcherZoneGridSlot,
    sequencePreview,
    batterPreview,
  } = props

  const account = useAccount()
  const isSignedIn = account.state === 'free' || account.state === 'pro'
  const [heroTab, setHeroTab] = useState<'shape' | 'xwoba' | 'seq'>('shape')

  const whiffPct =
    shapeSpotlight && shapeSpotlight.swings > 0
      ? (shapeSpotlight.whiffs / shapeSpotlight.swings) * 100
      : null

  const quickClubs = MLB_TEAMS.filter(t => FEATURED_CLUBS.includes(t.slug))

  return (
    <div
      className="xl-root"
      style={{
        background: C.cream,
        color: C.ink,
        fontFamily: SANS,
        fontVariantNumeric: 'tabular-nums',
      }}
    >
      <style>{`
        .xl-wrap { max-width: 1240px; margin: 0 auto; padding: 0 24px; }
        .xl-hero-grid {
          display: grid;
          grid-template-columns: minmax(0, 1.08fr) minmax(0, 0.92fr);
          gap: 36px;
          align-items: center;
          padding: 44px 0 36px;
        }
        .xl-search-wrap input {
          height: 46px !important;
          border-radius: ${RADIUS}px !important;
          border: 1px solid ${BORDER_HOVER} !important;
          background: #FFFFFF !important;
          font-size: 14.5px !important;
          color: ${C.ink} !important;
        }
        .xl-search-wrap input:focus {
          border-color: ${C.orange} !important;
        }
        .xl-card {
          background: #FFFFFF;
          border: 1px solid ${BORDER};
          border-radius: ${RADIUS}px;
          min-width: 0;
        }
        .xl-card-link {
          background: #FFFFFF;
          border: 1px solid ${BORDER};
          border-radius: ${RADIUS}px;
          text-decoration: none;
          color: inherit;
          transition: border-color 140ms ease, background-color 140ms ease;
        }
        .xl-card-link:hover {
          border-color: ${BORDER_HOVER};
          background: #FCFBF8;
        }
        .xl-btn-primary {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          min-height: 44px;
          padding: 0 20px;
          border-radius: ${RADIUS}px;
          border: 1px solid ${C.orange};
          background: ${C.orange};
          color: #FFFFFF;
          font-size: 14px;
          font-weight: 800;
          text-decoration: none;
          cursor: pointer;
          transition: background-color 140ms ease;
        }
        .xl-btn-primary:hover { background: #E64A19; }
        .xl-btn-secondary {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          min-height: 44px;
          padding: 0 18px;
          border-radius: ${RADIUS}px;
          border: 1px solid ${BORDER_HOVER};
          background: #FFFFFF;
          color: ${C.ink};
          font-size: 14px;
          font-weight: 700;
          text-decoration: none;
          cursor: pointer;
          transition: border-color 140ms ease, color 140ms ease;
        }
        .xl-btn-secondary:hover {
          border-color: ${C.orange};
          color: ${C.orangeText};
        }
        .xl-tab {
          flex: 1 1 0;
          min-height: 38px;
          padding: 6px 10px;
          border: none;
          border-bottom: 2px solid transparent;
          background: transparent;
          font-size: 12.5px;
          font-weight: 800;
          color: ${C.mute};
          cursor: pointer;
          white-space: nowrap;
        }
        .xl-tab[data-active="true"] {
          color: ${C.ink};
          border-bottom-color: ${C.orange};
        }
        .xl-doors-4 {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 14px;
        }
        .xl-pillars-3 {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 18px;
        }
        .xl-editorial-2 {
          display: grid;
          grid-template-columns: minmax(0, 1.45fr) minmax(0, 1fr);
          gap: 20px;
          align-items: start;
        }
        .xl-follow-chip {
          min-height: 28px;
          padding: 2px 9px;
          border-radius: ${RADIUS}px;
          border: 1px solid ${BORDER_HOVER};
          background: #FFFFFF;
          color: ${C.body};
          font-size: 11px;
          font-weight: 700;
          cursor: pointer;
        }
        .xl-follow-chip:hover {
          border-color: ${C.orange};
          color: ${C.orangeText};
          background: ${C.orangeTint};
        }
        @media (max-width: 1024px) {
          .xl-hero-grid { grid-template-columns: minmax(0, 1fr); gap: 24px; padding: 28px 0 24px; }
          .xl-doors-4 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
          .xl-pillars-3 { grid-template-columns: minmax(0, 1fr); }
          .xl-editorial-2 { grid-template-columns: minmax(0, 1fr); }
        }
        @media (max-width: 600px) {
          .xl-wrap { padding: 0 14px; }
          .xl-doors-4 { grid-template-columns: minmax(0, 1fr); }
          .xl-follow-chip { min-height: 36px; }
        }
      `}</style>

      {/* ══════════════════════════════════════════════════════════════════
          SECTION 1 — FOCUSED LANDING HERO (2-COL, BALANCED ABOVE THE FOLD)
          ══════════════════════════════════════════════════════════════════ */}
      <section aria-label="x9Lab baseball analytics overview" style={{ borderBottom: `1px solid ${BORDER}` }}>
        <div className="xl-wrap">
          <div className="xl-hero-grid">
            {/* Left Column: Clear Headline + Search + Direct CTAs */}
            <div style={{ minWidth: 0 }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginBottom: 14 }}>
                <span
                  style={{
                    fontSize: 11,
                    fontWeight: 800,
                    letterSpacing: '0.09em',
                    textTransform: 'uppercase',
                    color: C.orangeText,
                    background: C.orangeTint,
                    border: `1px solid ${C.orangeBorder}`,
                    borderRadius: RADIUS,
                    padding: '3px 8px',
                  }}
                >
                  MLB &amp; MiLB Statcast · {year}
                </span>
                <span style={{ fontSize: 12, color: C.mute, fontWeight: 600 }}>
                  5 tracked pro levels · MLB Data Warehouse partner
                </span>
              </div>

              <h1
                style={{
                  margin: '0 0 14px',
                  fontFamily: DISPLAY,
                  fontSize: 'clamp(32px, 3.8vw, 46px)',
                  fontWeight: 900,
                  lineHeight: 1.08,
                  letterSpacing: '-0.03em',
                  color: C.ink,
                }}
              >
                Baseball stats, explained by the physics behind them.
              </h1>

              <p
                style={{
                  margin: '0 0 22px',
                  fontSize: 16,
                  lineHeight: 1.55,
                  color: C.body,
                  maxWidth: 560,
                }}
              >
                Pitch movement, catcher&apos;s-view strike zones, batted-ball xwOBA, and 30 MLB club desks — every metric paired with its sample size and MLB percentile so you can tell real skill from short-term luck.
              </p>

              {/* Search Bar (Primary Savant/FanGraphs Entry Point) */}
              <div className="xl-search-wrap" style={{ maxWidth: 520, marginBottom: 16 }}>
                <PlayerSearch placeholder="Search any MLB or MiLB player, or jump to a club (e.g. Wheeler, Soto, Phillies)…" />
              </div>

              {/* Clean CTAs */}
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10, marginBottom: 18 }}>
                {isSignedIn ? (
                  <Link href="/mlb" className="xl-btn-primary">
                    Open MLB League Hub →
                  </Link>
                ) : (
                  <button
                    type="button"
                    className="xl-btn-primary"
                    onClick={() => openSignup('home_hero_cta')}
                  >
                    Create free account →
                  </button>
                )}
                <Link href="/mlb/stats" className="xl-btn-secondary">
                  Browse Leaderboards
                </Link>
                <Link href="/mlb/glossary" style={{ fontSize: 13.5, fontWeight: 700, color: NAVY, textDecoration: 'none', padding: '0 6px' }}>
                  Stat Glossary →
                </Link>
              </div>

              {/* Quiet Tracked Levels Row */}
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '6px 14px', fontSize: 12, color: C.mute }}>
                <span style={{ fontWeight: 800, color: C.ink, textTransform: 'uppercase', letterSpacing: '0.07em', fontSize: 10.5 }}>
                  Levels:
                </span>
                {TRACKED_LEVELS.map(lv => (
                  <Link key={lv.label} href={lv.href} style={{ color: C.body, textDecoration: 'none', fontWeight: 600 }}>
                    {lv.label}
                  </Link>
                ))}
              </div>
            </div>

            {/* Right Column: Compact, Balanced 3-Tab Live Stat Showcase (Zero Bloat) */}
            <div className="xl-card" style={{ overflow: 'hidden' }}>
              <div
                role="tablist"
                aria-label="Live Statcast preview"
                style={{
                  display: 'flex',
                  borderBottom: `1px solid ${BORDER}`,
                  background: '#FCFBF8',
                }}
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={heroTab === 'shape'}
                  data-active={heroTab === 'shape' ? 'true' : 'false'}
                  className="xl-tab"
                  onClick={() => setHeroTab('shape')}
                >
                  Pitch Shape
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={heroTab === 'xwoba'}
                  data-active={heroTab === 'xwoba' ? 'true' : 'false'}
                  className="xl-tab"
                  onClick={() => setHeroTab('xwoba')}
                >
                  9-Zone xwOBA
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={heroTab === 'seq'}
                  data-active={heroTab === 'seq' ? 'true' : 'false'}
                  className="xl-tab"
                  onClick={() => setHeroTab('seq')}
                >
                  0-0 Sequencing
                </button>
              </div>

              <div style={{ padding: '20px 22px' }}>
                {heroTab === 'shape' && shapeSpotlight && (
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 16 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                        <Headshot id={shapeSpotlight.pitcherId} name={shapeSpotlight.name} size={40} />
                        <div style={{ minWidth: 0 }}>
                          <Link
                            href={`/mlb/players/${shapeSpotlight.pitcherId}`}
                            style={{ fontSize: 16, fontWeight: 900, color: C.ink, textDecoration: 'none', display: 'block' }}
                          >
                            {shapeSpotlight.name}
                          </Link>
                          <div style={{ fontSize: 12, color: C.mute }}>
                            {shapeSpotlight.team} · {shapeSpotlight.pitchName} · {shapeSpotlight.n.toLocaleString()} pitches
                          </div>
                        </div>
                      </div>
                      <span
                        style={{
                          fontSize: 11,
                          fontWeight: 800,
                          color: C.orangeText,
                          background: C.orangeTint,
                          border: `1px solid ${C.orangeBorder}`,
                          borderRadius: RADIUS,
                          padding: '3px 8px',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        Live {shapeSpotlight.season}
                      </span>
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                      <PctBar
                        label="Velocity"
                        display={`${shapeSpotlight.velo.toFixed(1)} mph`}
                        pct={shapeSpotlight.veloPctile}
                        note={`Ranked vs ${shapeSpotlight.nLeague} MLB ${shapeSpotlight.hand}HP throwing 100+ ${shapeSpotlight.pitchName.toLowerCase()}s`}
                      />
                      <PctBar
                        label="Induced Vertical Break (IVB)"
                        display={`${shapeSpotlight.ivb.toFixed(1)} in`}
                        pct={shapeSpotlight.ridePctile}
                        note={`MLB avg ${shapeSpotlight.leagueAvg.ivb.toFixed(1)} in · Higher IVB = more "rise" resisting gravity`}
                      />
                      <div
                        style={{
                          display: 'grid',
                          gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                          gap: 10,
                          paddingTop: 4,
                        }}
                      >
                        <div style={{ padding: '10px 12px', background: C.cream, border: `1px solid ${BORDER}`, borderRadius: RADIUS }}>
                          <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase', color: C.mute }}>
                            Arm-Side Run (HB)
                          </div>
                          <div style={{ fontSize: 17, fontWeight: 900, color: C.ink, marginTop: 2 }}>
                            {shapeSpotlight.hb >= 0 ? '+' : ''}{shapeSpotlight.hb.toFixed(1)} in
                          </div>
                          <div style={{ fontSize: 11, color: C.mute }}>League avg {shapeSpotlight.leagueAvg.hb.toFixed(1)} in</div>
                        </div>
                        <div style={{ padding: '10px 12px', background: C.cream, border: `1px solid ${BORDER}`, borderRadius: RADIUS }}>
                          <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase', color: C.mute }}>
                            Whiff Rate
                          </div>
                          <div style={{ fontSize: 17, fontWeight: 900, color: C.orangeText, marginTop: 2 }}>
                            {whiffPct != null ? `${whiffPct.toFixed(1)}%` : '—'}
                          </div>
                          <div style={{ fontSize: 11, color: C.mute }}>{shapeSpotlight.whiffs} whiffs / {shapeSpotlight.swings} swings</div>
                        </div>
                      </div>
                    </div>

                    <div style={{ marginTop: 16, paddingTop: 12, borderTop: `1px solid ${BORDER}`, display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12.5, fontWeight: 700 }}>
                      <Link href="/mlb/glossary#induced-vertical-break" style={{ color: NAVY, textDecoration: 'none' }}>
                        What is Pitch Shape? →
                      </Link>
                      <Link href="/mlb/lab/pitch-shape" style={{ color: C.orangeText, textDecoration: 'none', fontWeight: 800 }}>
                        Open Pitch Shape Lab →
                      </Link>
                    </div>
                  </div>
                )}

                {heroTab === 'xwoba' && batterPreview && (
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 14 }}>
                      <div>
                        <div style={{ fontSize: 16, fontWeight: 900, color: C.ink }}>{batterPreview.name}</div>
                        <div style={{ fontSize: 12, color: C.mute }}>
                          {batterPreview.team ?? 'MLB'} · 9-Zone xwOBA · n ≥ 30 pitches per cell
                        </div>
                      </div>
                      <span style={{ fontSize: 11.5, fontWeight: 700, color: C.mute }}>MLB avg .315</span>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 18, marginBottom: 16 }}>
                      <div
                        style={{
                          display: 'grid',
                          gridTemplateColumns: 'repeat(3, 58px)',
                          gridTemplateRows: 'repeat(3, 48px)',
                          gap: 3,
                          padding: 4,
                          border: `1px solid ${C.ink}`,
                          borderRadius: RADIUS,
                          background: '#FFFFFF',
                          flexShrink: 0,
                        }}
                      >
                        {batterPreview.cells.map(cell => (
                          <div
                            key={cell.key}
                            className={cell.className ?? 'bg-stone-100'}
                            style={{
                              display: 'flex',
                              flexDirection: 'column',
                              alignItems: 'center',
                              justifyContent: 'center',
                              borderRadius: 2,
                              fontSize: 12,
                              fontWeight: 900,
                              color: C.ink,
                            }}
                          >
                            <span>{fmt3(cell.xwoba)}</span>
                            <span style={{ fontSize: 9.5, fontWeight: 600, opacity: 0.7 }}>{cell.pitches}p</span>
                          </div>
                        ))}
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, minWidth: 0 }}>
                        <div>
                          <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase', color: C.orangeText }}>
                            Damage Zone
                          </div>
                          <div style={{ fontSize: 14, fontWeight: 900, color: C.ink }}>
                            {batterPreview.spotName} · {fmt3(batterPreview.spotXwoba)}
                          </div>
                        </div>
                        {batterPreview.coldSpotName && (
                          <div>
                            <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase', color: NAVY }}>
                              Cold Zone
                            </div>
                            <div style={{ fontSize: 14, fontWeight: 900, color: C.ink }}>
                              {batterPreview.coldSpotName} · {fmt3(batterPreview.coldSpotXwoba)}
                            </div>
                          </div>
                        )}
                        <p style={{ margin: 0, fontSize: 12, color: C.body, lineHeight: 1.45 }}>
                          <b>xwOBA</b> scores exit velocity &amp; launch angle before defense — separating true contact quality from batting-average luck.
                        </p>
                      </div>
                    </div>

                    <div style={{ paddingTop: 12, borderTop: `1px solid ${BORDER}`, display: 'flex', justifyContent: 'space-between', fontSize: 12.5, fontWeight: 700 }}>
                      <Link href="/mlb/glossary#xwoba" style={{ color: NAVY, textDecoration: 'none' }}>
                        What is xwOBA? →
                      </Link>
                      <Link href={batterPreview.href} style={{ color: C.orangeText, textDecoration: 'none', fontWeight: 800 }}>
                        Open Batting Lab →
                      </Link>
                    </div>
                  </div>
                )}

                {heroTab === 'seq' && sequencePreview && (
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 14 }}>
                      <div>
                        <div style={{ fontSize: 16, fontWeight: 900, color: C.ink }}>{sequencePreview.name}</div>
                        <div style={{ fontSize: 12, color: C.mute }}>
                          {sequencePreview.team ?? 'MLB'} · First-Pitch (0-0) Plan · {sequencePreview.total} pitches
                        </div>
                      </div>
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: 11, marginBottom: 16 }}>
                      {sequencePreview.pitches.slice(0, 5).map(m => (
                        <div key={m.code} style={{ display: 'grid', gridTemplateColumns: '104px minmax(0, 1fr) 48px', alignItems: 'center', gap: 10, fontSize: 12.5 }}>
                          <span style={{ fontWeight: 800, color: C.ink, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {pitchLabel(m.code)}
                          </span>
                          <div style={{ height: 10, background: C.cream, border: `1px solid ${BORDER}`, borderRadius: 2 }}>
                            <div style={{ width: `${Math.min(100, m.pct)}%`, height: '100%', background: pitchColor(m.code), borderRadius: 1 }} />
                          </div>
                          <b style={{ textAlign: 'right', color: C.ink }}>{m.pct.toFixed(1)}%</b>
                        </div>
                      ))}
                    </div>

                    <p style={{ margin: '0 0 14px', fontSize: 12, color: C.body, lineHeight: 1.5 }}>
                      Getting ahead 0-1 drops league hitter wOBA by ~100 points. 0-0 usage reveals how an arm earns strike one before expanding the zone.
                    </p>

                    <div style={{ paddingTop: 12, borderTop: `1px solid ${BORDER}`, display: 'flex', justifyContent: 'space-between', fontSize: 12.5, fontWeight: 700 }}>
                      <Link href="/mlb/glossary#csw" style={{ color: NAVY, textDecoration: 'none' }}>
                        What is CSW%? →
                      </Link>
                      <Link href={sequencePreview.href} style={{ color: C.orangeText, textDecoration: 'none', fontWeight: 800 }}>
                        Inspect Sequencing →
                      </Link>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Optional Statcast Proof Strip when live daily data is present */}
          {statOfTheDay && (statOfTheDay.hardest || statOfTheDay.longestHr) && (
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                gap: '8px 20px',
                padding: '10px 14px',
                marginBottom: 24,
                background: '#FFFFFF',
                border: `1px solid ${BORDER}`,
                borderRadius: RADIUS,
                fontSize: 12.5,
              }}
            >
              <span style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: C.orangeText }}>
                Statcast Snapshot · {statOfTheDay.date}
              </span>
              {statOfTheDay.hardest && (
                <Link href={`/mlb/players/${statOfTheDay.hardest.batterId}`} style={{ color: C.ink, textDecoration: 'none' }}>
                  Hardest hit: <b style={{ color: C.orangeText }}>{statOfTheDay.hardest.mph.toFixed(1)} mph</b> · {statOfTheDay.hardest.batter} ({statOfTheDay.hardest.team})
                </Link>
              )}
              {statOfTheDay.longestHr && (
                <Link href={`/mlb/players/${statOfTheDay.longestHr.batterId}`} style={{ color: C.ink, textDecoration: 'none' }}>
                  Longest HR: <b style={{ color: NAVY }}>{statOfTheDay.longestHr.feet} ft</b> · {statOfTheDay.longestHr.batter} ({statOfTheDay.longestHr.team})
                </Link>
              )}
            </div>
          )}
        </div>
      </section>

      <div className="xl-wrap">
        {/* ════════════════════════════════════════════════════════════════
            SECTION 2 — LIVE SEASON LEADERS STRIP (4 CLEAN 4PX CARDS)
            ════════════════════════════════════════════════════════════════ */}
        {doors.length > 0 && (
          <section aria-label="Live MLB and MiLB leaders" style={{ padding: '32px 0 8px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12, marginBottom: 14 }}>
              <div>
                <h2 style={{ margin: 0, fontFamily: DISPLAY, fontSize: 20, fontWeight: 900, letterSpacing: '-0.02em', color: C.ink }}>
                  Live {year} Leaders
                </h2>
                <p style={{ margin: '2px 0 0', fontSize: 13.5, color: C.mute }}>
                  Click any number for the full percentile leaderboard, or click a player to open his Statcast lab.
                </p>
              </div>
              <Link href="/mlb/stats" style={{ fontSize: 13, fontWeight: 800, color: C.orangeText, textDecoration: 'none', whiteSpace: 'nowrap' }}>
                All leaderboards →
              </Link>
            </div>

            <div className="xl-doors-4">
              {doors.map(d => (
                <article key={d.label} className="xl-card" style={{ padding: '16px 18px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 12 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                    <Link
                      href={d.boardHref}
                      style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: C.mute, textDecoration: 'none' }}
                    >
                      {d.label}
                    </Link>
                    <Link
                      href={d.boardHref}
                      style={{ fontSize: 28, fontWeight: 900, letterSpacing: '-0.03em', lineHeight: 1, color: C.ink, textDecoration: 'none' }}
                    >
                      {d.value}
                    </Link>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingTop: 10, borderTop: `1px solid ${BORDER}` }}>
                    <Link href={d.personHref} style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, textDecoration: 'none', color: C.ink }}>
                      <Headshot id={d.personId} name={d.name} size={28} />
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: 13.5, fontWeight: 800, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {d.name}
                        </div>
                        <div style={{ fontSize: 11.5, color: C.mute }}>{d.team}</div>
                      </div>
                    </Link>
                    {!isSignedIn && (
                      <button
                        type="button"
                        className="xl-follow-chip"
                        onClick={() => openSignup('home_follow_player')}
                      >
                        + Follow
                      </button>
                    )}
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}

        {/* ════════════════════════════════════════════════════════════════
            SECTION 3 — HOW X9LAB EXPLAINS THE GAME (3 BALANCED PILLARS)
            ════════════════════════════════════════════════════════════════ */}
        <section aria-label="Baseball analytics labs" style={{ padding: '36px 0 8px' }}>
          <div style={{ marginBottom: 16 }}>
            <h2 style={{ margin: 0, fontFamily: DISPLAY, fontSize: 22, fontWeight: 900, letterSpacing: '-0.02em', color: C.ink }}>
              Built to explain what actually drives wins
            </h2>
            <p style={{ margin: '4px 0 0', fontSize: 14, color: C.body }}>
              Surface stats hide defense, ballpark, and sample noise. Every x9Lab tool anchors raw numbers to MLB context.
            </p>
          </div>

          <div className="xl-pillars-3">
            {/* Pillar 1: Strike-Zone Location */}
            <article className="xl-card" style={{ padding: 20, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 14 }}>
              <div>
                <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: C.orangeText, marginBottom: 4 }}>
                  Pitching Lab
                </div>
                <h3 style={{ margin: '0 0 8px', fontSize: 17, fontWeight: 900, color: C.ink }}>
                  Command &amp; Strike-Zone Grids
                </h3>
                <p style={{ margin: '0 0 14px', fontSize: 13, color: C.body, lineHeight: 1.5 }}>
                  See exactly where an arm lives from the catcher&apos;s view, paired with whiff rate and pitch count sample.
                </p>
                <div style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '12px', background: C.cream, border: `1px solid ${BORDER}`, borderRadius: RADIUS }}>
                  <div style={{ flexShrink: 0 }}>{pitcherZoneGridSlot}</div>
                  {pitcherPreview && (
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 13.5, fontWeight: 900, color: C.ink }}>{pitcherPreview.name}</div>
                      <div style={{ fontSize: 11.5, color: C.mute, marginBottom: 6 }}>
                        n = {pitcherPreview.totalPitches.toLocaleString()} pitches
                      </div>
                      <div style={{ fontSize: 12, color: C.body }}>
                        Primary target: <b>{pitcherPreview.spotName}</b>
                        {pitcherPreview.spotUsage != null ? ` (${pitcherPreview.spotUsage.toFixed(1)}%)` : ''}
                      </div>
                    </div>
                  )}
                </div>
              </div>
              <Link href={pitcherPreview?.href ?? '/mlb/lab/pitching-lab'} style={{ fontSize: 13, fontWeight: 800, color: C.orangeText, textDecoration: 'none' }}>
                Open Pitching Lab →
              </Link>
            </article>

            {/* Pillar 2: Contact Quality */}
            <article className="xl-card" style={{ padding: 20, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 14 }}>
              <div>
                <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: NAVY, marginBottom: 4 }}>
                  Batting Lab
                </div>
                <h3 style={{ margin: '0 0 8px', fontSize: 17, fontWeight: 900, color: C.ink }}>
                  Contact Quality vs. Batting Luck
                </h3>
                <p style={{ margin: '0 0 14px', fontSize: 13, color: C.body, lineHeight: 1.5 }}>
                  Compare actual wOBA against expected xwOBA across all 9 strike-zone pockets to spot real breakouts early.
                </p>
                {batterPreview && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '12px', background: C.cream, border: `1px solid ${BORDER}`, borderRadius: RADIUS }}>
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(3, 40px)',
                        gridTemplateRows: 'repeat(3, 34px)',
                        gap: 2,
                        padding: 2,
                        background: '#FFFFFF',
                        border: `1px solid ${C.ink}`,
                        borderRadius: 2,
                        flexShrink: 0,
                      }}
                    >
                      {batterPreview.cells.map(cell => (
                        <div
                          key={cell.key}
                          className={cell.className ?? 'bg-stone-100'}
                          style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 10, fontWeight: 900, color: C.ink }}
                        >
                          {fmt3(cell.xwoba)}
                        </div>
                      ))}
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 13.5, fontWeight: 900, color: C.ink }}>{batterPreview.name}</div>
                      <div style={{ fontSize: 11.5, color: C.mute, marginBottom: 4 }}>MLB avg .315 xwOBA</div>
                      <div style={{ fontSize: 12, color: C.body }}>
                        Hot: <b style={{ color: C.orangeText }}>{batterPreview.spotName} ({fmt3(batterPreview.spotXwoba)})</b>
                      </div>
                    </div>
                  </div>
                )}
              </div>
              <Link href={batterPreview?.href ?? '/mlb/lab/batting-lab'} style={{ fontSize: 13, fontWeight: 800, color: NAVY, textDecoration: 'none' }}>
                Open Batting Lab →
              </Link>
            </article>

            {/* Pillar 3: 30 Club Desks & Farm */}
            <article className="xl-card" style={{ padding: 20, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 14 }}>
              <div>
                <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: C.orangeText, marginBottom: 4 }}>
                  30 Clubs &amp; 120 MiLB Affiliates
                </div>
                <h3 style={{ margin: '0 0 8px', fontSize: 17, fontWeight: 900, color: C.ink }}>
                  Club Desks, Contracts &amp; Farm Watch
                </h3>
                <p style={{ margin: '0 0 14px', fontSize: 13, color: C.body, lineHeight: 1.5 }}>
                  Jump straight into any MLB roster, verified CBT payroll, baserunning geometry, or Triple-A riser.
                </p>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 12 }}>
                  {quickClubs.map(t => (
                    <Link
                      key={t.slug}
                      href={`/mlb/teams/${t.slug}`}
                      style={{
                        padding: '4px 8px',
                        borderRadius: RADIUS,
                        border: `1px solid ${BORDER}`,
                        background: C.cream,
                        color: C.ink,
                        fontSize: 11.5,
                        fontWeight: 800,
                        textDecoration: 'none',
                      }}
                    >
                      {t.abbrev}
                    </Link>
                  ))}
                </div>

                {farm.aaa.length > 0 && (
                  <div style={{ borderTop: `1px solid ${BORDER}`, paddingTop: 8 }}>
                    <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase', color: C.mute, marginBottom: 6 }}>
                      Triple-A OPS Leaders
                    </div>
                    {farm.aaa.slice(0, 3).map(p => (
                      <Link
                        key={p.playerId}
                        href={`/mlb/players/${p.playerId}`}
                        style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 0', fontSize: 12.5, textDecoration: 'none', color: C.ink }}
                      >
                        <span style={{ fontWeight: 700 }}>{p.name} <span style={{ color: C.mute, fontWeight: 600 }}>({p.team})</span></span>
                        <b style={{ color: C.orangeText }}>{fmt3(p.ops)}</b>
                      </Link>
                    ))}
                  </div>
                )}
              </div>
              <Link href="/mlb" style={{ fontSize: 13, fontWeight: 800, color: C.orangeText, textDecoration: 'none' }}>
                Explore MLB League Hub →
              </Link>
            </article>
          </div>
        </section>

        {/* ════════════════════════════════════════════════════════════════
            SECTION 4 — LATEST BREAKDOWNS + ASK THE STATS & GLOSSARY
            ════════════════════════════════════════════════════════════════ */}
        <section aria-label="Latest articles and stat reference" style={{ padding: '36px 0 12px' }}>
          <div className="xl-editorial-2">
            {/* Left: Latest Research */}
            <div className="xl-card" style={{ padding: 22 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 14, paddingBottom: 10, borderBottom: `1px solid ${BORDER}` }}>
                <h2 style={{ margin: 0, fontFamily: DISPLAY, fontSize: 19, fontWeight: 900, letterSpacing: '-0.015em', color: C.ink }}>
                  Latest Research &amp; Breakdowns
                </h2>
                <Link href="/articles" style={{ fontSize: 12.5, fontWeight: 800, color: C.orangeText, textDecoration: 'none' }}>
                  All articles →
                </Link>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column' }}>
                {articles.slice(0, 3).map((art, idx) => (
                  <Link
                    key={art.id}
                    href={`/articles/${art.slug}`}
                    style={{
                      display: 'grid',
                      gridTemplateColumns: art.hero_image ? '120px minmax(0, 1fr)' : 'minmax(0, 1fr)',
                      gap: 14,
                      padding: '14px 0',
                      borderBottom: idx < Math.min(3, articles.length) - 1 ? `1px solid ${BORDER}` : 'none',
                      textDecoration: 'none',
                      color: 'inherit',
                      alignItems: 'center',
                    }}
                  >
                    {art.hero_image && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={art.hero_image}
                        alt={art.title}
                        style={{
                          width: 120,
                          height: 76,
                          objectFit: 'cover',
                          borderRadius: RADIUS,
                          border: `1px solid ${BORDER}`,
                          display: 'block',
                        }}
                      />
                    )}
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 11, fontWeight: 700, color: C.orangeText, marginBottom: 3 }}>
                        {fmtDate(art.published_at)}
                        {art.author ? ` · ${art.author}` : ''}
                      </div>
                      <h3 style={{ margin: '0 0 4px', fontSize: 15.5, fontWeight: 900, lineHeight: 1.3, color: C.ink }}>
                        {art.title}
                      </h3>
                      {art.excerpt && (
                        <p style={{ margin: 0, fontSize: 12.5, color: C.body, lineHeight: 1.45, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                          {art.excerpt}
                        </p>
                      )}
                    </div>
                  </Link>
                ))}
              </div>
            </div>

            {/* Right: Ask the Stats + Stat Glossary On-Ramp */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div className="xl-card" style={{ padding: 20 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 10 }}>
                  <h3 style={{ margin: 0, fontSize: 16, fontWeight: 900, color: C.ink }}>Ask the Stats</h3>
                  <Link href="/ask" style={{ fontSize: 12.5, fontWeight: 800, color: C.orangeText, textDecoration: 'none' }}>
                    Open query tool →
                  </Link>
                </div>
                <p style={{ margin: '0 0 12px', fontSize: 12.5, color: C.body, lineHeight: 1.45 }}>
                  Ask a baseball question in plain English and pull verified play-by-play answers.
                </p>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {ASK_PROMPTS.map(q => (
                    <Link
                      key={q}
                      href={`/ask?q=${encodeURIComponent(q)}`}
                      className="xl-card-link"
                      style={{ padding: '9px 12px', fontSize: 12.5, fontWeight: 700, color: C.ink }}
                    >
                      &ldquo;{q}&rdquo;
                    </Link>
                  ))}
                </div>
              </div>

              <div className="xl-card" style={{ padding: 20 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 10 }}>
                  <h3 style={{ margin: 0, fontSize: 16, fontWeight: 900, color: C.ink }}>New to Statcast?</h3>
                  <Link href="/mlb/glossary" style={{ fontSize: 12.5, fontWeight: 800, color: NAVY, textDecoration: 'none' }}>
                    Full glossary →
                  </Link>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8 }}>
                  {GLOSSARY_QUICK.map(g => (
                    <Link
                      key={g.label}
                      href={g.href}
                      className="xl-card-link"
                      style={{ padding: '10px 12px', background: C.cream }}
                    >
                      <div style={{ fontSize: 13, fontWeight: 900, color: C.ink }}>{g.label}</div>
                      <div style={{ fontSize: 11.5, color: C.mute, marginTop: 2 }}>{g.sub}</div>
                    </Link>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ════════════════════════════════════════════════════════════════
            SECTION 5 — CLEAN LIGHT CLOSING BAND (NO DARK WALL)
            ════════════════════════════════════════════════════════════════ */}
        <section style={{ padding: '28px 0 44px' }}>
          <div
            className="xl-card"
            style={{
              padding: '24px 28px',
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 18,
            }}
          >
            <div style={{ maxWidth: 640 }}>
              <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: C.orangeText, marginBottom: 4 }}>
                Free Account · Powered by MLB Data Warehouse
              </div>
              <h2 style={{ margin: '0 0 6px', fontFamily: DISPLAY, fontSize: 21, fontWeight: 900, letterSpacing: '-0.02em', color: C.ink }}>
                Follow players, unlock full leaderboards, and save your club desk.
              </h2>
              <p style={{ margin: 0, fontSize: 13.5, color: C.body, lineHeight: 1.5 }}>
                Built with official MLB Stats API, Baseball Savant Statcast, and our data partnership with MLB Data Warehouse.
              </p>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
              {isSignedIn ? (
                <Link href="/me" className="xl-btn-primary">
                  Open My x9Lab →
                </Link>
              ) : (
                <button
                  type="button"
                  className="xl-btn-primary"
                  onClick={() => openSignup('home_footer_cta')}
                >
                  Create free account →
                </button>
              )}
              <Link href="/how-it-works" className="xl-btn-secondary">
                How x9Lab Works
              </Link>
            </div>
          </div>
        </section>
      </div>
    </div>
  )
}
