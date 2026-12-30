// src/components/team/TeamPage.tsx
//
// The redesigned team page: a full profile of the club — its season, its
// identity, its pitching staff, offense, defense/running/ABS, roster and
// schedule — told mostly through ranks, charts and tables. Replaces the old
// TeamDugoutView (now in components/archive/).
//
// Server component. Everything below the hero is a section component that
// takes the already-built TeamProfile; the two slow pieces (ABS record and
// pitch mix) are async children behind <Suspense> inside their sections.
//
// Responsive layout: plain CSS @media in one <style> block (Tailwind
// responsive classes are unreliable under Turbopack — CLAUDE.md).
//
// Gating: the base page is free. Each section ends with a Pro "expand" panel
// (components/team/ProModules.tsx) — `isPro` is a REQUIRED prop, never defaulted,
// and Pro data is only fetched when it is true.

import type { ViewerTier } from '@/lib/require-pro-types'
import Link from 'next/link'
import type { Team } from '@/lib/teams'
import type { TeamProfile } from '@/lib/team-profile'
import type { TeamComposition } from '@/lib/team-composition'
import type { TeamTransaction } from '@/lib/team-transactions'
import type { AffiliateStandout } from '@/lib/team-minors'
import type { MLBNextGame, MLBNewsItem } from '@/lib/mlb-homepage'
import type { ScheduleRow } from '@/lib/team-schedule'
import HeroSection from './HeroSection'
import SeasonSection from './SeasonSection'
import IdentitySection from './IdentitySection'
import StaffSection from './StaffSection'
import OffenseSection from './OffenseSection'
import DefenseRunningSection from './DefenseRunningSection'
import RosterSection from './RosterSection'
import { ScheduleSection, NewsSection } from './ScheduleNewsSection'
import { C, MONO, SANS } from './ui'

const NAV: [string, string][] = [
  ['season', 'Season'], ['identity', 'Identity'], ['pitching', 'Pitching'], ['offense', 'Offense'],
  ['defense', 'Defense & ABS'], ['roster', 'Roster'], ['schedule', "What's next"], ['news', 'News'],
]

export const TEAM_CSS = `
.tp-root,.tp-root section{min-width:0;max-width:100%;box-sizing:border-box}
.tp-root b,.tp-root strong,.tp-root h1,.tp-root h2,.tp-root h3,.tp-root .font-bold,.tp-root .font-semibold,.tp-root .font-black,.tp-root .font-serif{font-family:var(--font-redhat),system-ui,sans-serif !important;font-variant-numeric:tabular-nums}
.tp-grid-2{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:18px;min-width:0;max-width:100%}
.tp-grid-3{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:18px;min-width:0;max-width:100%}
.tp-tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(155px,1fr));gap:12px;min-width:0;max-width:100%}
.tp-tiles-2{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;min-width:0;max-width:100%}
.tp-cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(225px,1fr));gap:14px;min-width:0;max-width:100%}
.tp-grid-2>*,.tp-grid-3>*,.tp-tiles>*,.tp-tiles-2>*,.tp-cards>*{min-width:0;max-width:100%}
.tp-lift-card{transition:border-color 160ms cubic-bezier(0.23,1,0.32,1),background-color 160ms cubic-bezier(0.23,1,0.32,1)}
.tp-lift-card:active{background:#FAF8F3}
.tp-btn-primary,.tp-btn-secondary{transition:background-color 160ms cubic-bezier(0.23,1,0.32,1),border-color 160ms cubic-bezier(0.23,1,0.32,1),color 160ms cubic-bezier(0.23,1,0.32,1)}
.tp-btn-primary:active,.tp-btn-secondary:active{opacity:0.92}
.tp-nav a{font-family:${MONO};font-size:10px;letter-spacing:.12em;text-transform:uppercase;color:#5b5347;text-decoration:none;padding:6px 10px;border-radius:1px;white-space:nowrap}
.tp-nav a:hover{background:#FFF4EF;color:#C83B0E}
@media (hover:hover) and (pointer:fine){
  .tp-lift-card:hover{border-color:#F2D8CC !important}
  .tp-btn-primary:hover{background:#E64A19 !important}
  .tp-btn-secondary:hover{border-color:#FF5722 !important;color:#C83B0E !important}
}
@media (prefers-reduced-motion:reduce){
  .tp-lift-card,.tp-btn-primary,.tp-btn-secondary{transition:none}
  .tp-lift-card:hover,.tp-lift-card:active,.tp-btn-primary:active,.tp-btn-secondary:active{transform:none}
}
@media (max-width:900px){
  .tp-grid-2,.tp-grid-3{grid-template-columns:minmax(0,1fr)}
  .tp-grid-2>*,.tp-grid-3>*{grid-column:auto !important}
}
@media (max-width:560px){
  .tp-tiles{grid-template-columns:repeat(2,minmax(0,1fr))}
  .tp-cards{grid-template-columns:minmax(0,1fr)}
}
`

export default function TeamPage({
  team, profile, season, todayET, isPro, viewerTier, nextGame, schedule, news, composition, ilList, moves, minors, articlesSlot, followSlot,
}: {
  team: Team
  profile: TeamProfile
  season: number
  todayET: string
  /** REQUIRED, never defaulted — resolved from the subscriber session by the route */
  isPro: boolean
  viewerTier: ViewerTier
  nextGame: MLBNextGame | null
  schedule: ScheduleRow[]
  news: MLBNewsItem[]
  composition: TeamComposition | null
  ilList: TeamTransaction[]
  moves: TeamTransaction[]
  minors: AffiliateStandout[]
  articlesSlot: React.ReactNode
  /** server-rendered Follow button */
  followSlot?: React.ReactNode
}) {
  return (
    <div className="tp-root" style={{ background: C.cream, fontFamily: SANS }}>
      <style dangerouslySetInnerHTML={{ __html: TEAM_CSS }} />
      <div style={{ width: '100%', boxSizing: 'border-box', margin: '0 auto', padding: '24px 32px 80px' }}>
        <div style={{ marginBottom: 14 }}>
          <Link href="/mlb" style={{ fontFamily: MONO, fontSize: 10, letterSpacing: '.18em', textTransform: 'uppercase', color: C.orange, textDecoration: 'none' }}>← Back</Link>
        </div>

        <HeroSection team={team} profile={profile} followSlot={followSlot} />

        <nav className="tp-nav x9-desk-sticky" aria-label="Team page sections" style={{ position: 'sticky', top: 0, zIndex: 40, background: 'rgba(250,248,243,.95)', backdropFilter: 'blur(6px)', borderBottom: `1px solid ${C.line}`, margin: '16px -24px 0', padding: '10px 24px', display: 'flex', gap: 4, overflowX: 'auto' }}>
          {NAV.map(([id, label]) => <a key={id} href={`#${id}`}>{label}</a>)}
        </nav>

        <SeasonSection team={team} profile={profile} isPro={isPro} nextGame={nextGame} />
        <IdentitySection team={team} profile={profile} isPro={isPro} />
        <StaffSection team={team} profile={profile} season={season} isPro={isPro} viewerTier={viewerTier} />
        <OffenseSection team={team} profile={profile} isPro={isPro} season={season} />
        <DefenseRunningSection team={team} profile={profile} todayET={todayET} isPro={isPro} />
        <RosterSection team={team} profile={profile} isPro={isPro} composition={composition} ilList={ilList} moves={moves} minors={minors} />
        <ScheduleSection nextGame={nextGame} schedule={schedule} />
        <NewsSection team={team} news={news} articlesSlot={articlesSlot} />

        <p style={{ fontFamily: MONO, fontSize: 9.5, color: C.faint, textAlign: 'center', marginTop: 40, lineHeight: 1.6 }}>
          Ranks are among all 30 MLB clubs, season to date. Descriptions of what has happened — not predictions.
        </p>
      </div>
    </div>
  )
}
