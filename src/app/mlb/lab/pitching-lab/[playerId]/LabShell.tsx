'use client'

// src/app/mlb/lab/pitching-lab/[playerId]/LabShell.tsx
//
// Canonical Pitching Lab shell: ProfileHeader with ballpark wash, bio, percentile header strip,
// left-rail navigation context (adapting cleanly for minor-league-only pitchers), and directional
// tab transitions across all rebuilt Pitching Lab views.

import { useParams, usePathname } from 'next/navigation'
import SiteHeader from '@/components/SiteHeader'
import ProfileHeader from '@/components/lab-profile/ProfileHeader'
import { PitchingLabRailProvider } from '@/components/lab-profile/LabRail'
import ScrollCues from '@/components/lab-profile/ScrollCues'
import { LabShareProvider } from '@/components/lab-profile/TabShareContext'
import TabShareStudio from '@/components/lab-profile/TabShareStudio'
import { PITCHING_LAB_TABS } from '@/components/labs/LabGroupedTabs'
import TeamTabStage from '@/components/team/TeamTabStage'
import type { Headline } from '@/lib/lab-profile/career'
import type { MlbPerson } from '@/lib/mlb-person.server-fetch-allowed'
import { PitchingLabProvider, usePitchingLabData } from '@/lib/pitching-lab-context'
import { playerIdFromParam } from '@/lib/player-slug'
import { HIDDEN_PITCHING_TABS, PRERELEASE_HIDDEN } from '@/lib/release-flags'
import { MLB_TEAMS } from '@/lib/teams'

const LIVE_TABS = PRERELEASE_HIDDEN
  ? PITCHING_LAB_TABS.filter(t => !HIDDEN_PITCHING_TABS.includes(t.seg))
  : PITCHING_LAB_TABS

function PitchingWorkspace({
  playerId,
  playerName,
  initialPerson,
  followSlot,
  minorsOnly,
  hasMilbShape,
  headline,
  children,
}: {
  playerId: number
  playerName: string
  initialPerson?: MlbPerson
  followSlot?: React.ReactNode
  minorsOnly: boolean
  hasMilbShape: boolean
  headline: Headline | null
  children: React.ReactNode
}) {
  const { data } = usePitchingLabData()
  const pathname = usePathname()
  const base = pathname.split('/').slice(0, 5).join('/') || `/mlb/lab/pitching-lab/${playerId}`
  const name = data?.name ?? playerName

  const shown = minorsOnly
    ? LIVE_TABS.filter(t => t.seg === '' || t.seg === 'career' || t.seg === 'shape' || (hasMilbShape && t.seg === 'similar'))
    : LIVE_TABS
  const activeSeg = shown.find(t => (t.seg ? `${base}/${t.seg}` : base) === pathname)?.seg ?? ''
  const tabOrder = shown.map(t => t.seg)

  const team =
    MLB_TEAMS.find(t => t.abbrev === data?.abbr) ??
    (initialPerson?.teamId ? MLB_TEAMS.find(t => t.id === initialPerson.teamId) : undefined)

  const facts = [
    initialPerson?.throws ? `${initialPerson.throws}HP` : null,
    initialPerson?.number ? `#${initialPerson.number}` : null,
    minorsOnly ? 'Minor League profile' : null,
  ].filter(Boolean).join(' · ')

  const bio = [
    initialPerson?.height,
    initialPerson?.weight ? `${initialPerson.weight} lb` : null,
    initialPerson?.age ? `Age ${initialPerson.age}` : null,
    initialPerson?.draft ? `Draft ${initialPerson.draft.year}, round ${initialPerson.draft.round}, No. ${initialPerson.draft.pick}` : null,
  ].filter(Boolean).join(' · ')

  const isOverview = activeSeg === '' && !pathname.includes('/at/')

  const sharePlayer = {
    playerId,
    name,
    role: 'pitching' as const,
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
        tabs={shown}
        activeSeg={activeSeg}
        followSlot={followSlot}
        changeHref="/mlb/lab/pitching-lab"
        changeLabel="Change pitcher"
        story={isOverview && !minorsOnly}
        overview={{
          number: initialPerson?.number,
          bio,
          stats: headline?.overview ?? [],
          groups: ['Run prevention', 'Under the hood'],
          pool: 'pitchers with 50+ innings',
        }}
      />

      <div className="lb-body">
        <PitchingLabRailProvider minorsOnly={minorsOnly} hasMilbShape={hasMilbShape}>
          <TeamTabStage activeTab={activeSeg} tabOrder={tabOrder}>
            {children}
          </TeamTabStage>
        </PitchingLabRailProvider>
      </div>
      <ScrollCues global />
    </div>
    </LabShareProvider>
  )
}

export default function PitcherLabLayout({
  children,
  playerName,
  initialPerson,
  followSlot,
  crumbsSlot,
  minorsOnly,
  hasMilbShape,
  headline,
}: {
  children: React.ReactNode
  playerName: string
  initialPerson?: MlbPerson
  followSlot?: React.ReactNode
  crumbsSlot?: React.ReactNode
  minorsOnly: boolean
  hasMilbShape: boolean
  headline: Headline | null
}) {
  const params = useParams()
  const playerId = playerIdFromParam(params.playerId)

  return (
    <div style={{ minHeight: '100vh', background: 'var(--x9-cream, #FFFFFF)', color: 'var(--x9-ink, #1D1D1F)' }}>
      <SiteHeader variant="page" />
      {crumbsSlot}
      <main id="main-content">
        <PitchingLabProvider key={playerId} pitcherId={playerId}>
          <PitchingWorkspace
            playerId={playerId}
            playerName={playerName}
            initialPerson={initialPerson}
            followSlot={followSlot}
            minorsOnly={minorsOnly}
            hasMilbShape={hasMilbShape}
            headline={headline}
          >
            {children}
          </PitchingWorkspace>
        </PitchingLabProvider>
      </main>
    </div>
  )
}
