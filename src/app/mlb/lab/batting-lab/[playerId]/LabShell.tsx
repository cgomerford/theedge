'use client'

// src/app/mlb/lab/batting-lab/[playerId]/LabShell.tsx
//
// Canonical Batting Lab shell (new design only): ProfileHeader with ballpark wash, bio, percentile header strip,
// left-rail BattingFrame navigation (adapting cleanly for minor-league-only hitters), and directional
// tab transitions across all rebuilt Batting Lab views.

import { useParams, usePathname } from 'next/navigation'
import SiteHeader from '@/components/SiteHeader'
import ProfileHeader from '@/components/lab-profile/ProfileHeader'
import BattingFrame from '@/components/lab-profile/BattingFrame'
import ScrollCues from '@/components/lab-profile/ScrollCues'
import { LabShareProvider } from '@/components/lab-profile/TabShareContext'
import TabShareStudio from '@/components/lab-profile/TabShareStudio'
import TeamTabStage from '@/components/team/TeamTabStage'
import LabLevelBar from '@/components/pitching-lab/LabLevelBar'
import { BATTING_TABS, battingSeg } from '@/lib/lab-profile/batting-tabs'
import type { Headline } from '@/lib/lab-profile/career'
import type { MlbPerson } from '@/lib/mlb-person.server-fetch-allowed'
import { BattingLabProvider, useBattingLabData } from '@/lib/batting-lab-context'
import { playerIdFromParam } from '@/lib/player-slug'
import { MLB_TEAMS } from '@/lib/teams'

/** The tabs that read his pitch log at a level and support the MiLB level switcher. */
const LEVEL_TABS = ['location', 'sequencing']

function BattingWorkspace({
  playerId,
  playerName,
  initialPerson,
  followSlot,
  minorsOnly,
  hasMilbLog,
  headline,
  children,
}: {
  playerId: number
  playerName: string
  initialPerson?: MlbPerson
  followSlot?: React.ReactNode
  minorsOnly: boolean
  hasMilbLog: boolean
  headline: Headline | null
  children: React.ReactNode
}) {
  const { data } = useBattingLabData()
  const pathname = usePathname()
  const base = pathname.split('/').slice(0, 5).join('/') || `/mlb/lab/batting-lab/${playerId}`
  const name = data?.name ?? playerName

  const activeSeg = battingSeg(pathname)
  const tabOrder = BATTING_TABS.map(t => t.seg)

  const team =
    MLB_TEAMS.find(t => t.abbrev === data?.abbr) ??
    (initialPerson?.teamId ? MLB_TEAMS.find(t => t.id === initialPerson.teamId) : undefined)

  const pos = data?.bio.position ?? initialPerson?.position ?? null
  const bats = data?.bio.bats ?? initialPerson?.bats ?? null
  const age = data?.bio.age ?? initialPerson?.age ?? null

  const facts = [
    pos,
    bats ? `Bats ${bats}` : null,
    initialPerson?.number ? `#${initialPerson.number}` : null,
    minorsOnly ? 'Minor League profile' : null,
  ].filter(Boolean).join(' · ')

  const bio = [
    initialPerson?.height,
    initialPerson?.weight ? `${initialPerson.weight} lb` : null,
    age ? `Age ${age}` : null,
    initialPerson?.draft ? `Draft ${initialPerson.draft.year}, round ${initialPerson.draft.round}, No. ${initialPerson.draft.pick}` : null,
  ].filter(Boolean).join(' · ')

  const isOverview = activeSeg === '' && !pathname.includes('/at/')

  const sharePlayer = {
    playerId,
    name,
    role: 'hitting' as const,
    facts,
    canonicalPath: base,
    team: team
      ? { id: team.id, name: team.name, slug: team.slug, abbrev: team.abbrev, primary_color: team.primary_color }
      : undefined,
  }

  return (
    <LabShareProvider
      player={sharePlayer}
      studio={({ player, spec, open, onClose }) => (
        <TabShareStudio player={player} spec={spec} open={open} onClose={onClose} />
      )}
    >
      <div className="lb-shell">
      <style>{`
        .lb-shell {
          width: 100%;
          box-sizing: border-box;
          margin: 0 auto;
          padding: 20px 16px 88px;
          font-family: var(--font-redhat), system-ui, sans-serif;
          font-variant-numeric: tabular-nums;
        }
        .lb-body {
          margin-top: 22px;
          min-width: 0;
        }
        /* Universal Apple-style tactile feedback across every lab page */
        .lb-shell button,
        .lb-shell [role="tab"],
        .lb-shell .ov-seg button {
          transition: transform 110ms cubic-bezier(0.23, 1, 0.32, 1), background-color 140ms ease, border-color 140ms ease, color 140ms ease, box-shadow 140ms ease;
          -webkit-tap-highlight-color: transparent;
          touch-action: manipulation;
        }
        .lb-shell button:active:not(:disabled),
        .lb-shell [role="tab"]:active {
          transform: scale(0.972);
        }
        .lb-shell .ov-seg button[aria-pressed="true"] {
          background: #FFFFFF;
          color: #1E40AF;
          box-shadow: 0 1px 2px rgba(15, 23, 42, 0.08);
        }
        @media (prefers-reduced-motion: reduce) {
          .lb-shell button,
          .lb-shell [role="tab"],
          .lb-shell .ov-seg button { transition: none; }
          .lb-shell button:active:not(:disabled),
          .lb-shell [role="tab"]:active { transform: none; }
        }
        @media (min-width: 640px) {
          .lb-shell { padding: 24px 24px 90px; }
        }
        @media (min-width: 1024px) {
          .lb-shell { padding: 24px 32px 96px; }
        }
      `}</style>

      <ProfileHeader
        id={playerId}
        name={name}
        team={team}
        facts={facts}
        headline={headline}
        base={base}
        tabs={[]}
        activeSeg={activeSeg}
        followSlot={followSlot}
        changeHref="/mlb/lab/batting-lab"
        changeLabel="Change batter"
        story={isOverview && !minorsOnly}
        overview={{
          number: initialPerson?.number,
          bio,
          stats: headline?.overview ?? [],
          groups: ['Production', 'Under the hood'],
          pool: 'hitters with 200+ plate appearances',
        }}
      />

      <div className="lb-body">
        <BattingFrame minorsOnly={minorsOnly} hasMilbLog={hasMilbLog}>
          {LEVEL_TABS.some(t => pathname.endsWith(`/${t}`)) && <LabLevelBar playerId={playerId} role="batter" />}
          <TeamTabStage activeTab={activeSeg} tabOrder={tabOrder}>
            {children}
          </TeamTabStage>
        </BattingFrame>
      </div>
      <ScrollCues global />
    </div>
    </LabShareProvider>
  )
}

export default function BatterLabLayout({
  children,
  playerName,
  initialPerson,
  followSlot,
  crumbsSlot,
  minorsOnly,
  hasMilbLog,
  headline,
}: {
  children: React.ReactNode
  playerName: string
  initialPerson?: MlbPerson
  followSlot?: React.ReactNode
  /** the visible breadcrumb trail (a server component passed in), drawn right under the site header */
  crumbsSlot?: React.ReactNode
  minorsOnly: boolean
  hasMilbLog: boolean
  /** the Profile header numbers; null when he has no MLB season */
  headline: Headline | null
}) {
  const params = useParams()
  const playerId = playerIdFromParam(params.playerId)

  return (
    <div style={{ minHeight: '100vh', background: 'var(--x9-cream, #FFFFFF)', color: 'var(--x9-ink, #1D1D1F)' }}>
      <SiteHeader variant="page" />
      {crumbsSlot}
      <main id="main-content">
        <BattingLabProvider key={playerId} batterId={playerId}>
          <BattingWorkspace
            playerId={playerId}
            playerName={playerName}
            initialPerson={initialPerson}
            followSlot={followSlot}
            minorsOnly={minorsOnly}
            hasMilbLog={hasMilbLog}
            headline={headline}
          >
            {children}
          </BattingWorkspace>
        </BattingLabProvider>
      </main>
    </div>
  )
}
