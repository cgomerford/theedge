'use client'

// src/components/home/HomeScrollCraft.tsx
//
// Scroll-crafted 5-Act x9Lab Homepage ("Chaptered Editorial + Live Surface"):
//   Act 1 — Opening Stage: Editorial headline, Player Search, free CTA, and
//           live interactive Pitch Shape Map + real MLB/AAA leader ticker
//   Act 2 — Engineered Peak (Signature Move): Sticky 4-chapter scroll stage
//           advancing through 4 live x9Lab surfaces (Pitch Shape -> Strike Zone
//           & Sequencing -> Batter xwOBA Zones -> Club & Running Geometry)
//   Act 3 — Asymmetric League & Tools Bento: 30-Club Quick-Jump Strip + Farm
//           Prospects alongside clickable Ask-the-Stats queries & Leaderboards
//   Act 4 — Latest Editorial Breakdowns (Magazine Lead + 3 Stories)
//   Act 5 — Navy Front-Office Close (MLB Data Warehouse partnership + Free CTA)

import { useEffect, useRef, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { ArrowRight, Check } from 'lucide-react'
import PlayerSearch from '@/components/PlayerSearch'
import { useAccount } from '@/components/header/useAccount'
import { openSignup } from '@/components/signup/openSignup'
import HomeRedesignPitchMap from './HomeRedesignPitchMap'
import { Headshot } from './Logo'
import { pitchColor, pitchLabel } from '@/lib/lab/pitch-meta'
import { FREE_FOLLOW_LIMITS } from '@/lib/pricing'
import { MLB_TEAMS } from '@/lib/teams'
import { teamLogoUrl } from '@/lib/mlb'
import { C, SANS, DISPLAY } from '@/components/team/ui'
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

const NAVY = '#0D3B66'
const COOL_BLUE = '#3F7CC4'

export type HomeScrollCraftProps = {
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

const LEVELS = [
  { label: 'MLB', href: '/mlb/lab/pitch-shape' },
  { label: 'Triple-A', href: '/mlb/lab/pitch-shape?level=aaa' },
  { label: 'Florida State', href: '/mlb/lab/pitch-shape?level=fsl' },
  { label: 'Arizona Fall', href: '/mlb/lab/pitch-shape?level=afl' },
  { label: 'Spring', href: '/mlb/lab/pitch-shape?level=spring' },
] as const

const ASK_EXAMPLES = [
  '2 out home runs in the 5th inning',
  'Juan Soto vs Yankees',
  'ERA with runners in scoring position',
  'Last grand slam in a World Series',
] as const

const FEATURED_CLUBS = ['phillies', 'dodgers', 'yankees', 'mets', 'orioles', 'braves', 'padres', 'brewers', 'astros', 'cubs', 'guardians', 'tigers']

const CHAPTERS = [
  {
    id: 'shape',
    kicker: 'Pitch Shape · 5 Pro Levels',
    title: 'See why a pitch misses bats across MLB and the minors.',
    body: 'Map every fastball, slider, and sweeper by ride, run, and velocity. Compare MLB arms directly against Triple-A, Florida State League, and Arizona Fall League movement profiles on one shared scale.',
    href: '/mlb/lab/pitch-shape',
    cta: 'Open Pitch Shape Lab',
  },
  {
    id: 'pitching',
    kicker: 'Location & Sequencing',
    title: 'Catcher’s-view strike zones and real count plans.',
    body: 'Inspect exactly where an arm lives inside the 9-zone grid and how pitch usage shifts on 0-0, ahead, and two-strike counts — with every rate anchored to its pitch count.',
    href: '/mlb/lab/pitching-lab',
    cta: 'Open Pitching Lab',
  },
  {
    id: 'batting',
    kicker: 'Contact Quality & Luck vs Skill',
    title: 'Separate true damage from batting-average noise.',
    body: 'Track 9-zone xwOBA heatmaps, actual wOBA vs expected xwOBA dumbbells, barrel rates, and platoon splits so you know which hitters are due for positive regression.',
    href: '/mlb/lab/batting-lab',
    cta: 'Open Batting Lab',
  },
  {
    id: 'clubs',
    kicker: '30 Club Desks · 120 MiLB Affiliates',
    title: 'One front-office desk for every roster, lead distance, and contract.',
    body: 'Open any of the 30 MLB club desks or 120 minor-league affiliates for season trajectories, bullpen leverage, 90-foot 1B lead geometry, steal diamonds, and verified multi-year CBT commitments.',
    href: '/mlb',
    cta: 'Open MLB League Desk',
  },
] as const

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

export default function HomeScrollCraft(props: HomeScrollCraftProps) {
  const {
    year,
    doors,
    articles,
    farm,
    shapeSpotlight,
    pitcherPreview,
    pitcherZoneGridSlot,
    sequencePreview,
    batterPreview,
  } = props

  const acct = useAccount()
  const signedIn = acct.state === 'free' || acct.state === 'pro'
  const [activeChapter, setActiveChapter] = useState<number>(0)
  const chapterRefs = useRef<(HTMLDivElement | null)[]>([])

  // Scroll-driven chapter detection (IntersectionObserver centered in viewport)
  useEffect(() => {
    if (typeof window === 'undefined' || !('IntersectionObserver' in window)) return
    const obs = new IntersectionObserver(
      entries => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            const idx = Number((entry.target as HTMLElement).dataset.chapterIdx)
            if (Number.isFinite(idx)) setActiveChapter(idx)
          }
        }
      },
      { rootMargin: '-38% 0px -42% 0px', threshold: 0.05 },
    )
    chapterRefs.current.forEach(el => {
      if (el) obs.observe(el)
    })
    return () => obs.disconnect()
  }, [])

  const quickClubs = FEATURED_CLUBS.map(slug => MLB_TEAMS.find(t => t.slug === slug)).filter(
    (t): t is NonNullable<typeof t> => !!t,
  )

  const [leadArticle, ...moreArticles] = articles.slice(0, 4)

  return (
    <div className="hsc-root">
      <style>{`
        .hsc-root {
          background: ${C.cream};
          color: ${C.ink};
          font-family: ${SANS};
          font-variant-numeric: tabular-nums;
          overflow-x: clip;
        }
        @keyframes hsc-rise {
          from { opacity: 0; transform: translateY(14px); }
          to { opacity: 1; transform: none; }
        }
        .hsc-enter {
          animation: hsc-rise 520ms cubic-bezier(0.23, 1, 0.32, 1) both;
        }
        .hsc-enter-2 {
          animation: hsc-rise 560ms cubic-bezier(0.23, 1, 0.32, 1) 110ms both;
        }
        .hsc-wrap {
          max-width: 1400px;
          width: 100%;
          box-sizing: border-box;
          margin: 0 auto;
          padding: 0 20px;
        }
        /* ACT 1: OPENING STAGE */
        .hsc-hero {
          padding: 34px 0 28px;
          border-bottom: 1px solid ${C.line};
          background: radial-gradient(circle at 82% 18%, rgba(255, 242, 236, 0.72) 0%, rgba(250, 248, 243, 0) 56%);
        }
        .hsc-hero-grid {
          display: grid;
          grid-template-columns: minmax(0, 1.05fr) minmax(0, 0.95fr);
          gap: 32px;
          align-items: center;
        }
        .hsc-h1 {
          margin: 10px 0 0;
          font-family: ${DISPLAY};
          font-size: clamp(38px, 5vw, 66px);
          font-weight: 900;
          letter-spacing: -0.036em;
          line-height: 1.02;
          color: ${C.ink};
        }
        .hsc-search > div { max-width: none !important; margin: 0 !important; }
        .hsc-search input {
          height: 46px !important;
          border: 1px solid ${C.lineStrong} !important;
          border-radius: 9px !important;
          font-size: 14.5px !important;
          background: ${C.surface} !important;
          box-shadow: 0 4px 16px rgba(92, 68, 42, 0.05) !important;
        }
        .hsc-btn-primary {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          min-height: 44px;
          padding: 0 20px;
          border-radius: 8px;
          border: 0;
          background: ${C.orange};
          color: #FFFFFF;
          font-family: ${SANS};
          font-size: 14.5px;
          font-weight: 800;
          text-decoration: none;
          cursor: pointer;
          transition: transform 130ms cubic-bezier(0.23, 1, 0.32, 1), background-color 140ms ease;
        }
        .hsc-btn-primary:active { transform: scale(0.97); }
        .hsc-btn-secondary {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          min-height: 44px;
          padding: 0 18px;
          border-radius: 8px;
          border: 1px solid ${C.lineStrong};
          background: ${C.surface};
          color: ${C.ink};
          font-family: ${SANS};
          font-size: 14.5px;
          font-weight: 800;
          text-decoration: none;
          cursor: pointer;
          transition: transform 130ms cubic-bezier(0.23, 1, 0.32, 1), border-color 140ms ease;
        }
        .hsc-btn-secondary:active { transform: scale(0.97); }
        .hsc-surface-frame {
          background: ${C.surface};
          border: 1px solid ${C.line};
          border-radius: 16px;
          padding: 20px 22px;
          box-shadow: 0 14px 40px rgba(92, 68, 42, 0.08);
          min-width: 0;
        }
        .hsc-doors {
          margin-top: 28px;
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 12px;
        }
        .hsc-door-card {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          padding: 12px 14px;
          border-radius: 11px;
          background: ${C.surface};
          border: 1px solid ${C.line};
          text-decoration: none;
          color: ${C.ink};
          transition: transform 150ms cubic-bezier(0.23, 1, 0.32, 1), border-color 150ms ease, box-shadow 150ms ease;
        }
        /* ACT 2: STICKY SCROLL CHAPTERS (THE PEAK) */
        .hsc-peak {
          padding: 64px 0;
          border-bottom: 1px solid ${C.line};
        }
        .hsc-peak-grid {
          display: grid;
          grid-template-columns: minmax(0, 0.92fr) minmax(0, 1.08fr);
          gap: 40px;
          align-items: start;
        }
        .hsc-chapters {
          display: grid;
          gap: 20px;
        }
        .hsc-chapter {
          padding: 24px 22px;
          border-radius: 14px;
          border: 1px solid ${C.line};
          background: ${C.surface};
          opacity: 0.62;
          cursor: pointer;
          transition: opacity 220ms ease, border-color 220ms ease, box-shadow 220ms ease, transform 220ms cubic-bezier(0.23, 1, 0.32, 1);
        }
        .hsc-chapter[data-active="true"] {
          opacity: 1;
          border-color: ${C.orangeBorder};
          box-shadow: 0 12px 32px rgba(92, 68, 42, 0.08);
          transform: translateX(4px);
        }
        .hsc-sticky-stage {
          position: sticky;
          top: 86px;
          background: ${C.surface};
          border: 1px solid ${C.line};
          border-radius: 16px;
          padding: 24px 26px;
          box-shadow: 0 16px 44px rgba(92, 68, 42, 0.085);
          min-height: 440px;
          display: flex;
          flex-direction: column;
          justify-content: space-between;
        }
        /* ACT 3: ASYMMETRIC BENTO */
        .hsc-bento {
          padding: 58px 0;
          border-bottom: 1px solid ${C.line};
        }
        .hsc-bento-grid {
          display: grid;
          grid-template-columns: minmax(0, 1.32fr) minmax(0, 0.92fr);
          gap: 20px;
          align-items: stretch;
        }
        .hsc-club-grid {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 8px;
        }
        .hsc-club-pill {
          display: flex;
          align-items: center;
          gap: 8px;
          padding: 8px 10px;
          border-radius: 8px;
          background: ${C.cream};
          border: 1px solid ${C.line};
          text-decoration: none;
          color: ${C.ink};
          font-size: 12.5px;
          font-weight: 800;
          transition: transform 140ms cubic-bezier(0.23, 1, 0.32, 1), border-color 140ms ease, background-color 140ms ease;
        }
        /* ACT 4: ARTICLES MAGAZINE */
        .hsc-editorial {
          padding: 56px 0;
        }
        .hsc-art-grid {
          display: grid;
          grid-template-columns: minmax(0, 1.25fr) minmax(0, 0.95fr);
          gap: 20px;
        }
        .hsc-art-card {
          background: ${C.surface};
          border: 1px solid ${C.line};
          border-radius: 14px;
          overflow: hidden;
          text-decoration: none;
          color: ${C.ink};
          transition: transform 160ms cubic-bezier(0.23, 1, 0.32, 1), border-color 160ms ease, box-shadow 160ms ease;
        }
        .hsc-art-card img {
          transition: transform 280ms cubic-bezier(0.23, 1, 0.32, 1);
        }
        @media (hover: hover) {
          .hsc-btn-primary:hover { background: #E04314; }
          .hsc-btn-secondary:hover { border-color: ${C.ink}; }
          .hsc-door-card:hover, .hsc-club-pill:hover, .hsc-art-card:hover {
            border-color: ${C.orangeBorder};
            transform: translateY(-2px);
            box-shadow: 0 8px 22px rgba(92, 68, 42, 0.08);
          }
          .hsc-art-card:hover img { transform: scale(1.03); }
        }
        @media (max-width: 1024px) {
          .hsc-hero-grid, .hsc-peak-grid, .hsc-bento-grid, .hsc-art-grid {
            grid-template-columns: minmax(0, 1fr);
          }
          .hsc-sticky-stage { position: static; min-height: auto; }
          .hsc-doors { grid-template-columns: repeat(2, minmax(0, 1fr)); }
          .hsc-chapter { opacity: 1; transform: none !important; }
        }
        @media (max-width: 640px) {
          .hsc-wrap { padding: 0 14px; }
          .hsc-hero { padding: 22px 0 22px; }
          .hsc-peak, .hsc-bento, .hsc-editorial { padding: 38px 0; }
          .hsc-doors { grid-template-columns: minmax(0, 1fr); }
          .hsc-club-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
        }
        @media (prefers-reduced-motion: reduce) {
          .hsc-enter, .hsc-enter-2 { animation: none; }
        }
      `}</style>

      {/* ══════════════════ ACT 1: OPENING STAGE ══════════════════ */}
      <section className="hsc-hero" aria-label="x9Lab front-office baseball analytics">
        <div className="hsc-wrap">
          <div className="hsc-hero-grid">
            <div className="hsc-enter">
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span style={{ padding: '3px 9px', borderRadius: 5, background: NAVY, color: '#FFFFFF', fontSize: 10.5, fontWeight: 900, letterSpacing: '0.08em', textTransform: 'uppercase' }}>
                  x9Lab × MLB Data Warehouse
                </span>
                <span style={{ fontSize: 11.5, fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase', color: C.orangeText }}>
                  5 Tracked Pro Levels
                </span>
              </div>

              <h1 className="hsc-h1">
                Read baseball like a front office.
              </h1>

              <p style={{ margin: '14px 0 20px', fontSize: 17, lineHeight: 1.55, color: C.body, maxWidth: 560 }}>
                Live MLB, Statcast, and 120 Minor League desks — with the exact sample size, league baseline, and percentile anchored beside every number.
              </p>

              <div className="hsc-search" style={{ maxWidth: 500, marginBottom: 16 }}>
                <PlayerSearch header sport="MLB" labLinks placeholder="Search any MLB or MiLB player…" />
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
                {!signedIn ? (
                  <button type="button" className="hsc-btn-primary" onClick={() => openSignup('home_scrollcraft_hero')}>
                    <span>Create free account</span>
                    <ArrowRight size={16} aria-hidden="true" />
                  </button>
                ) : (
                  <Link href="/me" className="hsc-btn-primary">
                    <span>Open My x9Lab</span>
                    <ArrowRight size={16} aria-hidden="true" />
                  </Link>
                )}
                <Link href="/mlb" className="hsc-btn-secondary">
                  Open MLB League Desk
                </Link>
              </div>
            </div>

            {/* Right Live Surface: Real Interactive Pitch Shape Map */}
            <div className="hsc-enter-2 hsc-surface-frame">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 10, marginBottom: 10, flexWrap: 'wrap' }}>
                <div>
                  <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.09em', textTransform: 'uppercase', color: C.orangeText }}>
                    Live Surface · Pitch Shape Lab
                  </div>
                  <div style={{ fontSize: 17, fontWeight: 800, color: C.ink, marginTop: 2 }}>
                    {shapeSpotlight ? `${shapeSpotlight.name} (${shapeSpotlight.team}) · ${shapeSpotlight.pitchName}` : 'Ride, Run & Whiff Rate Map'}
                  </div>
                </div>
                <Link href="/mlb/lab/pitch-shape" style={{ fontSize: 12.5, fontWeight: 800, color: C.orangeText, textDecoration: 'none' }}>
                  Full lab →
                </Link>
              </div>

              {shapeSpotlight ? (
                <HomeRedesignPitchMap spotlight={shapeSpotlight} />
              ) : (
                <div style={{ padding: 24, borderRadius: 10, background: C.cream, color: C.body, fontSize: 14 }}>
                  Explore pitch velocity, induced vertical break, and whiff maps across MLB, AAA, FSL, AFL, and Spring Training.
                </div>
              )}

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 12, paddingTop: 10, borderTop: `1px solid ${C.line}` }}>
                {LEVELS.map(lv => (
                  <Link
                    key={lv.label}
                    href={lv.href}
                    style={{
                      fontSize: 11,
                      fontWeight: 800,
                      padding: '4px 9px',
                      borderRadius: 5,
                      background: C.cream,
                      border: `1px solid ${C.line}`,
                      color: NAVY,
                      textDecoration: 'none',
                    }}
                  >
                    {lv.label}
                  </Link>
                ))}
              </div>
            </div>
          </div>

          {/* Live Season Leader Doors */}
          {doors.length > 0 && (
            <div className="hsc-doors" aria-label={`${year} live league leaders`}>
              {doors.map(d => (
                <Link key={d.label} href={d.personHref} className="hsc-door-card">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                    <Headshot id={d.personId} name={d.name} size={40} />
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase', color: C.mute }}>
                        {d.label}
                      </div>
                      <div style={{ fontSize: 13.5, fontWeight: 800, color: C.ink, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {d.name}
                      </div>
                      <div style={{ fontSize: 11, fontWeight: 700, color: C.mute }}>{d.team}</div>
                    </div>
                  </div>
                  <div style={{ fontFamily: DISPLAY, fontSize: 22, fontWeight: 900, color: C.orangeText, flexShrink: 0 }}>
                    {d.value}
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* ══════════════════ ACT 2: STICKY 4-CHAPTER STAGE (THE PEAK) ══════════════════ */}
      <section className="hsc-peak" aria-label="How x9Lab breaks down every pitch and club">
        <div className="hsc-wrap">
          <div style={{ maxWidth: 680, marginBottom: 28 }}>
            <div style={{ fontSize: 11.5, fontWeight: 800, letterSpacing: '0.1em', textTransform: 'uppercase', color: C.orangeText }}>
              Four Live Analytical Lenses
            </div>
            <h2 style={{ margin: '4px 0 0', fontFamily: DISPLAY, fontSize: 'clamp(26px, 3.4vw, 40px)', fontWeight: 900, letterSpacing: '-0.025em', lineHeight: 1.08, color: C.ink }}>
              Scroll through real MLB data, not marketing mockups.
            </h2>
          </div>

          <div className="hsc-peak-grid">
            {/* Left Scroll Chapters */}
            <div className="hsc-chapters">
              {CHAPTERS.map((ch, idx) => (
                <div
                  key={ch.id}
                  ref={el => {
                    chapterRefs.current[idx] = el
                  }}
                  data-chapter-idx={idx}
                  data-active={activeChapter === idx}
                  className="hsc-chapter"
                  onClick={() => setActiveChapter(idx)}
                >
                  <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.09em', textTransform: 'uppercase', color: activeChapter === idx ? C.orangeText : C.mute }}>
                    {ch.kicker}
                  </div>
                  <h3 style={{ margin: '5px 0 8px', fontFamily: DISPLAY, fontSize: 21, fontWeight: 800, letterSpacing: '-0.02em', lineHeight: 1.18, color: C.ink }}>
                    {ch.title}
                  </h3>
                  <p style={{ margin: '0 0 14px', fontSize: 14, lineHeight: 1.6, color: C.body }}>
                    {ch.body}
                  </p>
                  <Link href={ch.href} style={{ fontSize: 13, fontWeight: 800, color: C.orangeText, textDecoration: 'none' }}>
                    {ch.cta} →
                  </Link>
                </div>
              ))}
            </div>

            {/* Right Pinned Live Product Stage */}
            <div className="hsc-sticky-stage">
              {/* Chapter progress pills */}
              <div style={{ display: 'flex', gap: 6, marginBottom: 16 }}>
                {CHAPTERS.map((ch, idx) => (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => setActiveChapter(idx)}
                    style={{
                      flex: 1,
                      height: 6,
                      border: 0,
                      borderRadius: 999,
                      background: idx === activeChapter ? C.orange : idx < activeChapter ? NAVY : C.sand,
                      cursor: 'pointer',
                      padding: 0,
                      transition: 'background-color 200ms ease',
                    }}
                    aria-label={ch.title}
                  />
                ))}
              </div>

              {/* STAGE 0: Pitch Shape */}
              {activeChapter === 0 && (
                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                  <div>
                    <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: C.orangeText }}>
                      Live Pitch Shape Map · {year}
                    </div>
                    <h3 style={{ margin: '3px 0 12px', fontFamily: DISPLAY, fontSize: 22, fontWeight: 900, color: C.ink }}>
                      {shapeSpotlight ? `${shapeSpotlight.name} · ${shapeSpotlight.pitchName}` : '5-Level Movement & Whiff Atlas'}
                    </h3>
                    {shapeSpotlight && <HomeRedesignPitchMap spotlight={shapeSpotlight} />}
                  </div>
                  <div style={{ marginTop: 14, paddingTop: 12, borderTop: `1px solid ${C.line}`, display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12.5 }}>
                    <span style={{ color: C.mute }}>Shared ride &amp; run scale across MLB, AAA, FSL, AFL &amp; Spring</span>
                    <Link href="/mlb/lab/pitch-shape" style={{ fontWeight: 800, color: C.orangeText, textDecoration: 'none' }}>Open Lab →</Link>
                  </div>
                </div>
              )}

              {/* STAGE 1: Strike Zone Location + Sequencing */}
              {activeChapter === 1 && (
                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 14 }}>
                  <div>
                    <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: NAVY }}>
                      Catcher’s-View Zone &amp; 0-0 Plan · {year}
                    </div>
                    <h3 style={{ margin: '3px 0 12px', fontFamily: DISPLAY, fontSize: 22, fontWeight: 900, color: C.ink }}>
                      {pitcherPreview ? `${pitcherPreview.name}${pitcherPreview.team ? ` (${pitcherPreview.team})` : ''}` : 'Pitching Location & Count Plan'}
                    </h3>

                    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 20 }}>
                      {pitcherZoneGridSlot && <div>{pitcherZoneGridSlot}</div>}
                      <div style={{ flex: '1 1 220px', display: 'grid', gap: 10 }}>
                        {pitcherPreview && (
                          <div style={{ background: C.cream, border: `1px solid ${C.line}`, borderRadius: 9, padding: '10px 12px' }}>
                            <div style={{ fontSize: 10, fontWeight: 800, textTransform: 'uppercase', color: C.mute }}>Go-to zone</div>
                            <div style={{ fontSize: 16, fontWeight: 800, color: C.ink, marginTop: 2 }}>
                              {pitcherPreview.spotName}
                              {pitcherPreview.spotUsage != null ? ` (${pitcherPreview.spotUsage.toFixed(1)}%)` : ''}
                            </div>
                            <div style={{ fontSize: 11.5, color: C.mute }}>{pitcherPreview.totalPitches.toLocaleString('en-US')} tracked pitches</div>
                          </div>
                        )}

                        {sequencePreview && (
                          <div style={{ background: C.cream, border: `1px solid ${C.line}`, borderRadius: 9, padding: '10px 12px' }}>
                            <div style={{ fontSize: 10, fontWeight: 800, textTransform: 'uppercase', color: C.mute, marginBottom: 6 }}>
                              0-0 First-Pitch Mix (n = {sequencePreview.total})
                            </div>
                            <div style={{ display: 'flex', height: 12, borderRadius: 999, overflow: 'hidden', gap: 2, background: C.sand }}>
                              {sequencePreview.pitches.slice(0, 5).map(p => (
                                <div key={p.code} style={{ width: `${p.pct}%`, background: pitchColor(p.code) }} title={`${pitchLabel(p.code)} ${p.pct.toFixed(0)}%`} />
                              ))}
                            </div>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 7, fontSize: 11, fontWeight: 700, color: C.body }}>
                              {sequencePreview.pitches.slice(0, 4).map(p => (
                                <span key={p.code} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                                  <span style={{ width: 8, height: 8, borderRadius: '50%', background: pitchColor(p.code) }} />
                                  {p.code} {Math.round(p.pct)}%
                                </span>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                  <div style={{ paddingTop: 12, borderTop: `1px solid ${C.line}`, display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12.5 }}>
                    <span style={{ color: C.mute }}>Every square guarded by minimum pitch thresholds</span>
                    <Link href={pitcherPreview?.href ?? '/mlb/lab/pitching-lab'} style={{ fontWeight: 800, color: C.orangeText, textDecoration: 'none' }}>Open Pitching Lab →</Link>
                  </div>
                </div>
              )}

              {/* STAGE 2: Batter 9-Zone xwOBA Damage Grid */}
              {activeChapter === 2 && (
                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 14 }}>
                  <div>
                    <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: C.orangeText }}>
                      9-Zone Expected Damage (xwOBA) · {year}
                    </div>
                    <h3 style={{ margin: '3px 0 12px', fontFamily: DISPLAY, fontSize: 22, fontWeight: 900, color: C.ink }}>
                      {batterPreview ? `${batterPreview.name}${batterPreview.team ? ` (${batterPreview.team})` : ''}` : 'Batting Lab Damage Zones'}
                    </h3>

                    {batterPreview ? (
                      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 22 }}>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 64px)', gap: 5 }}>
                          {batterPreview.cells.map(cell => {
                            const hot = cell.xwoba != null && cell.xwoba >= 0.38
                            const cold = cell.xwoba != null && cell.xwoba <= 0.27
                            return (
                              <div
                                key={cell.key}
                                style={{
                                  height: 64,
                                  borderRadius: 8,
                                  background: hot ? C.orangeTint : cold ? '#EEF4FB' : C.cream,
                                  border: `1.5px solid ${hot ? C.orangeBorder : cold ? '#C9DDF3' : C.line}`,
                                  display: 'flex',
                                  flexDirection: 'column',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                }}
                              >
                                <span style={{ fontSize: 14, fontWeight: 900, color: hot ? C.orangeText : cold ? COOL_BLUE : C.ink }}>
                                  {fmt3(cell.xwoba)}
                                </span>
                                <span style={{ fontSize: 9.5, fontWeight: 700, color: C.mute }}>{cell.pitches}p</span>
                              </div>
                            )
                          })}
                        </div>

                        <div style={{ flex: '1 1 200px', display: 'grid', gap: 10 }}>
                          <div style={{ background: C.orangeTint, border: `1px solid ${C.orangeBorder}`, borderRadius: 9, padding: '10px 12px' }}>
                            <div style={{ fontSize: 10, fontWeight: 800, textTransform: 'uppercase', color: C.orangeText }}>Peak Damage Zone</div>
                            <div style={{ fontSize: 16, fontWeight: 800, color: C.ink, marginTop: 2 }}>
                              {batterPreview.spotName} · {fmt3(batterPreview.spotXwoba)} xwOBA
                            </div>
                          </div>
                          {batterPreview.coldSpotName && (
                            <div style={{ background: '#EEF4FB', border: '1px solid #C9DDF3', borderRadius: 9, padding: '10px 12px' }}>
                              <div style={{ fontSize: 10, fontWeight: 800, textTransform: 'uppercase', color: COOL_BLUE }}>Coldest Zone</div>
                              <div style={{ fontSize: 15, fontWeight: 800, color: C.ink, marginTop: 2 }}>
                                {batterPreview.coldSpotName} · {fmt3(batterPreview.coldSpotXwoba)} xwOBA
                              </div>
                            </div>
                          )}
                          <div style={{ fontSize: 12, color: C.mute }}>n = {batterPreview.totalPa} plate appearances</div>
                        </div>
                      </div>
                    ) : (
                      <div style={{ padding: 20, borderRadius: 10, background: C.cream, color: C.body }}>
                        Inspect wOBA vs xwOBA regression dumbbells, barrel rates, and 9-zone damage grids for every qualified hitter.
                      </div>
                    )}
                  </div>
                  <div style={{ paddingTop: 12, borderTop: `1px solid ${C.line}`, display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12.5 }}>
                    <span style={{ color: C.mute }}>Catcher’s view · warm orange = above MLB baseline</span>
                    <Link href={batterPreview?.href ?? '/mlb/lab/batting-lab'} style={{ fontWeight: 800, color: C.orangeText, textDecoration: 'none' }}>Open Batting Lab →</Link>
                  </div>
                </div>
              )}

              {/* STAGE 3: Club Desks, 1B Lead Geometry & Verified CBT */}
              {activeChapter === 3 && (
                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 14 }}>
                  <div>
                    <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: NAVY }}>
                      30 MLB Clubs · 120 MiLB Affiliates · Verified Contracts
                    </div>
                    <h3 style={{ margin: '3px 0 12px', fontFamily: DISPLAY, fontSize: 22, fontWeight: 900, color: C.ink }}>
                      Complete front-office context on every club page
                    </h3>

                    {/* Mini True-Scale 90-ft 1B Lead Diagram */}
                    <div style={{ background: C.cream, border: `1px solid ${C.line}`, borderRadius: 10, padding: '12px 14px', marginBottom: 12 }}>
                      <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase', color: C.mute, marginBottom: 6 }}>
                        True-Scale 90-ft Basepath · Statcast 1B Leads &amp; Steal Counts
                      </div>
                      <svg viewBox="0 0 520 58" width="100%" style={{ display: 'block' }} aria-hidden="true">
                        <rect x={24} y={24} width={472} height={12} rx={6} fill="#EFE9DC" stroke={C.line} />
                        <rect x={24} y={24} width={96} height={12} rx={6} fill="rgba(255, 87, 34, 0.30)" stroke={C.orange} />
                        <rect x={24} y={24} width={64} height={12} rx={6} fill={NAVY} />
                        <rect x={18} y={24} width={12} height={12} transform="rotate(45 24 30)" fill="#FFFFFF" stroke={C.ink} strokeWidth={1.6} />
                        <rect x={490} y={24} width={12} height={12} transform="rotate(45 496 30)" fill="#FFFFFF" stroke={C.ink} strokeWidth={1.6} />
                        <text x={56} y={14} textAnchor="middle" fontSize={10} fontWeight={800} fill={NAVY}>Primary 11.4ft</text>
                        <text x={144} y={14} textAnchor="middle" fontSize={10} fontWeight={800} fill={C.orangeText}>Secondary 16.8ft</text>
                        <text x={496} y={50} textAnchor="end" fontSize={9.5} fontWeight={800} fill={C.mute}>2B (90ft)</text>
                        <text x={24} y={50} textAnchor="start" fontSize={9.5} fontWeight={800} fill={C.mute}>1B</text>
                      </svg>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 10 }}>
                      <div style={{ background: C.cream, border: `1px solid ${C.line}`, borderRadius: 9, padding: '10px 12px' }}>
                        <div style={{ fontSize: 10, fontWeight: 800, textTransform: 'uppercase', color: C.orangeText }}>Verified Payroll &amp; CBT</div>
                        <div style={{ fontSize: 14, fontWeight: 800, color: C.ink, marginTop: 2 }}>30/30 MLB Clubs</div>
                        <div style={{ fontSize: 11.5, color: C.mute }}>Guaranteed deals, options &amp; $244M line</div>
                      </div>
                      <div style={{ background: C.cream, border: `1px solid ${C.line}`, borderRadius: 9, padding: '10px 12px' }}>
                        <div style={{ fontSize: 10, fontWeight: 800, textTransform: 'uppercase', color: NAVY }}>MiLB Affiliates</div>
                        <div style={{ fontSize: 14, fontWeight: 800, color: C.ink, marginTop: 2 }}>120 Club Desks</div>
                        <div style={{ fontSize: 11.5, color: C.mute }}>40-man tags, age-for-level &amp; K/BB</div>
                      </div>
                    </div>
                  </div>
                  <div style={{ paddingTop: 12, borderTop: `1px solid ${C.line}`, display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12.5 }}>
                    <span style={{ color: C.mute }}>Zero estimated salaries · weekly automated contract refresh</span>
                    <Link href="/mlb" style={{ fontWeight: 800, color: C.orangeText, textDecoration: 'none' }}>Explore MLB Desk →</Link>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* ══════════════════ ACT 3: ASYMMETRIC LEAGUE & TOOLS BENTO ══════════════════ */}
      <section className="hsc-bento" aria-label="Club desks, prospects, and query tools">
        <div className="hsc-wrap">
          <div className="hsc-bento-grid">
            {/* Left Large Card: 30 Club Desks + Farm Standouts */}
            <div className="hsc-surface-frame" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 18 }}>
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 10, marginBottom: 12 }}>
                  <div>
                    <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.09em', textTransform: 'uppercase', color: C.orangeText }}>
                      30 MLB Club Desks
                    </div>
                    <h2 style={{ margin: '2px 0 0', fontFamily: DISPLAY, fontSize: 22, fontWeight: 900, color: C.ink }}>
                      Jump straight into any club
                    </h2>
                  </div>
                  <Link href="/mlb/teams" style={{ fontSize: 12.5, fontWeight: 800, color: C.orangeText, textDecoration: 'none' }}>
                    All 30 clubs →
                  </Link>
                </div>

                <div className="hsc-club-grid">
                  {quickClubs.map(t => (
                    <Link key={t.id} href={`/mlb/teams/${t.slug}`} className="hsc-club-pill">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={teamLogoUrl(t.id)} alt="" width={20} height={20} style={{ width: 20, height: 20, objectFit: 'contain', flexShrink: 0 }} />
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.short}</span>
                    </Link>
                  ))}
                </div>
              </div>

              {farm.aaa.length > 0 && (
                <div style={{ paddingTop: 14, borderTop: `1px solid ${C.line}` }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 8 }}>
                    <span style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: NAVY }}>
                      Triple-A Prospect Watch
                    </span>
                    <Link href="/mlb/lab/mlb-test" style={{ fontSize: 12, fontWeight: 800, color: C.orangeText, textDecoration: 'none' }}>
                      The MLB Test →
                    </Link>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 8 }}>
                    {farm.aaa.slice(0, 3).map(p => (
                      <Link
                        key={p.playerId}
                        href={`/mlb/players/${p.playerId}`}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          padding: '8px 10px',
                          borderRadius: 8,
                          background: C.cream,
                          border: `1px solid ${C.line}`,
                          textDecoration: 'none',
                          color: C.ink,
                          fontSize: 12.5,
                        }}
                      >
                        <span style={{ fontWeight: 800, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.name}</span>
                        <b style={{ color: C.orangeText, flexShrink: 0, marginLeft: 8 }}>{fmt3(p.ops)} OPS</b>
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Right Stack: Ask the Stats + Leaderboards */}
            <div style={{ display: 'grid', gap: 16 }}>
              <div className="hsc-surface-frame">
                <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.09em', textTransform: 'uppercase', color: C.orangeText }}>
                  Plain-English Statcast Lookups
                </div>
                <h3 style={{ margin: '3px 0 8px', fontFamily: DISPLAY, fontSize: 20, fontWeight: 900, color: C.ink }}>
                  Ask the Stats
                </h3>
                <p style={{ margin: '0 0 12px', fontSize: 13.5, color: C.body, lineHeight: 1.5 }}>
                  Click a real baseball question to run it immediately:
                </p>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {ASK_EXAMPLES.map(q => (
                    <Link
                      key={q}
                      href={`/mlb/ask?q=${encodeURIComponent(q)}`}
                      style={{
                        fontSize: 12,
                        fontWeight: 700,
                        padding: '6px 10px',
                        borderRadius: 7,
                        background: C.cream,
                        border: `1px solid ${C.lineStrong}`,
                        color: C.ink,
                        textDecoration: 'none',
                      }}
                    >
                      &ldquo;{q}&rdquo;
                    </Link>
                  ))}
                </div>
              </div>

              <div className="hsc-surface-frame" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 10 }}>
                <div>
                  <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.09em', textTransform: 'uppercase', color: NAVY }}>
                    1990–{year} Archive · MLB &amp; MiLB
                  </div>
                  <h3 style={{ margin: '3px 0 6px', fontFamily: DISPLAY, fontSize: 20, fontWeight: 900, color: C.ink }}>
                    Leaderboards &amp; 2× Retina X Graphics
                  </h3>
                  <p style={{ margin: 0, fontSize: 13.5, color: C.body, lineHeight: 1.5 }}>
                    Sortable Batting, Pitching, Statcast, and Advanced boards with percentile heat pills, Chart Mode, and Pro broadcast X cards.
                  </p>
                </div>
                <div>
                  <Link href="/mlb/stats" style={{ fontSize: 13, fontWeight: 800, color: C.orangeText, textDecoration: 'none' }}>
                    Open Leaderboards →
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ══════════════════ ACT 4: LATEST BREAKDOWNS ══════════════════ */}
      {leadArticle && (
        <section className="hsc-editorial" aria-label="Latest x9Lab breakdowns">
          <div className="hsc-wrap">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12, marginBottom: 18 }}>
              <div>
                <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.09em', textTransform: 'uppercase', color: C.orangeText }}>
                  From x9Lab Editorial
                </div>
                <h2 style={{ margin: '2px 0 0', fontFamily: DISPLAY, fontSize: 26, fontWeight: 900, letterSpacing: '-0.02em', color: C.ink }}>
                  Latest baseball breakdowns
                </h2>
              </div>
              <Link href="/articles" style={{ fontSize: 13, fontWeight: 800, color: C.orangeText, textDecoration: 'none' }}>
                All articles →
              </Link>
            </div>

            <div className="hsc-art-grid">
              <Link href={`/articles/${leadArticle.slug}`} className="hsc-art-card" style={{ display: 'flex', flexDirection: 'column' }}>
                {leadArticle.hero_image && (
                  <div style={{ overflow: 'hidden', borderBottom: `1px solid ${C.line}` }}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={leadArticle.hero_image} alt="" style={{ width: '100%', height: 260, objectFit: 'cover', display: 'block' }} />
                  </div>
                )}
                <div style={{ padding: '18px 20px', flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                  <div>
                    <h3 style={{ margin: '0 0 8px', fontFamily: DISPLAY, fontSize: 22, fontWeight: 800, lineHeight: 1.2, color: C.ink }}>
                      {leadArticle.title}
                    </h3>
                    {leadArticle.excerpt && (
                      <p style={{ margin: '0 0 12px', fontSize: 14, lineHeight: 1.55, color: C.body }}>{leadArticle.excerpt}</p>
                    )}
                  </div>
                  <div style={{ fontSize: 12, fontWeight: 700, color: C.mute }}>
                    {leadArticle.author} · {fmtDate(leadArticle.published_at)}
                  </div>
                </div>
              </Link>

              <div style={{ display: 'grid', gap: 12, alignContent: 'start' }}>
                {moreArticles.map(a => (
                  <Link
                    key={a.id}
                    href={`/articles/${a.slug}`}
                    className="hsc-art-card"
                    style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '12px 14px' }}
                  >
                    {a.hero_image && (
                      <div style={{ width: 96, height: 72, borderRadius: 8, overflow: 'hidden', flexShrink: 0, border: `1px solid ${C.line}` }}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={a.hero_image} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
                      </div>
                    )}
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontFamily: DISPLAY, fontSize: 15.5, fontWeight: 800, lineHeight: 1.25, color: C.ink }}>
                        {a.title}
                      </div>
                      <div style={{ fontSize: 11.5, fontWeight: 700, color: C.mute, marginTop: 4 }}>
                        {a.author} · {fmtDate(a.published_at)}
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* ══════════════════ ACT 5: NAVY FRONT-OFFICE CLOSE ══════════════════ */}
      <section style={{ padding: '0 0 72px' }}>
        <div className="hsc-wrap">
          <div
            style={{
              background: `linear-gradient(108deg, ${NAVY} 0%, #144A7C 100%)`,
              color: '#FFFFFF',
              borderRadius: 16,
              padding: '34px 32px',
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 24,
            }}
          >
            <div style={{ maxWidth: 640 }}>
              <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.1em', textTransform: 'uppercase', color: '#FFD4C2' }}>
                Built in partnership with MLB Data Warehouse
              </div>
              <h2 style={{ margin: '6px 0 10px', fontFamily: DISPLAY, fontSize: 'clamp(24px, 3vw, 34px)', fontWeight: 900, letterSpacing: '-0.025em', lineHeight: 1.1, color: '#FFFFFF' }}>
                Every pitch, club, and prospect on one clean desk.
              </h2>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px 18px', fontSize: 13.5, color: 'rgba(255,255,255,0.88)', fontWeight: 600 }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <Check size={15} color="#FFD4C2" aria-hidden="true" /> Follow {FREE_FOLLOW_LIMITS.players} players &amp; {FREE_FOLLOW_LIMITS.teams} clubs free
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <Check size={15} color="#FFD4C2" aria-hidden="true" /> Full Statcast &amp; Advanced leaderboards
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <Check size={15} color="#FFD4C2" aria-hidden="true" /> Post-game watch rules &amp; alerts
                </span>
              </div>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
              {!signedIn ? (
                <button type="button" className="hsc-btn-primary" onClick={() => openSignup('home_scrollcraft_close')}>
                  <span>Create free account</span>
                  <ArrowRight size={16} aria-hidden="true" />
                </button>
              ) : (
                <Link href="/mlb" className="hsc-btn-primary">
                  <span>Open MLB League Desk</span>
                  <ArrowRight size={16} aria-hidden="true" />
                </Link>
              )}
              <Link
                href="/about"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  minHeight: 44,
                  padding: '0 18px',
                  borderRadius: 8,
                  background: 'rgba(255,255,255,0.12)',
                  border: '1px solid rgba(255,255,255,0.28)',
                  color: '#FFFFFF',
                  fontSize: 14,
                  fontWeight: 800,
                  textDecoration: 'none',
                }}
              >
                How x9Lab works
              </Link>
            </div>
          </div>

          <footer style={{ marginTop: 24, display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '8px 20px', fontSize: 12.5, color: C.mute }}>
            <span>Data: Baseball Savant, MLB Stats API &amp; MLB Data Warehouse. Independent, not affiliated with MLB.</span>
            <span style={{ display: 'flex', gap: 14, flexWrap: 'wrap' }}>
              <Link href="/about" style={{ color: C.ink, fontWeight: 700, textDecoration: 'none' }}>About</Link>
              <Link href="/why-edge" style={{ color: C.ink, fontWeight: 700, textDecoration: 'none' }}>Why x9Lab</Link>
              <Link href="/how-it-works" style={{ color: C.ink, fontWeight: 700, textDecoration: 'none' }}>How it works</Link>
              <Link href="/mlb/glossary" style={{ color: C.ink, fontWeight: 700, textDecoration: 'none' }}>Glossary</Link>
            </span>
          </footer>
        </div>
      </section>
    </div>
  )
}
