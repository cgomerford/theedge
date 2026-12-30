'use client'

// src/app/mlb/lab/pitching-lab/[playerId]/LabShell.tsx
//
// Pitcher shell — matches /mlb/teams/[slug] in width (1800px), elevated ballpark
// Command Header Card, 5-tile KPI strip, sliding orange underline tabs, and
// simultaneous directional cross-slide between lab views.

import { usePathname, useParams } from 'next/navigation'
import { playerIdFromParam } from '@/lib/player-slug'
import SiteHeader from '@/components/SiteHeader'
import LabPlayerHeader, { type LabHeaderKpi } from '@/components/labs/LabPlayerHeader'
import LabGroupedTabs, { PITCHING_LAB_TABS, PITCHING_LAB_TABS_NEW } from '@/components/labs/LabGroupedTabs'
import TeamTabStage from '@/components/team/TeamTabStage'
import { MLB_TEAMS } from '@/lib/teams'
import type { MlbPerson } from '@/lib/mlb-person.server-fetch-allowed'
import { PitchingLabProvider, usePitchingLabData } from '@/lib/pitching-lab-context'
import LabLevelBar from '@/components/pitching-lab/LabLevelBar'
import { HIDDEN_PITCHING_TABS, LAB_PROFILE_V2, PRERELEASE_HIDDEN } from '@/lib/release-flags'
import ViewSlider, { useNewProfile } from '@/components/lab-profile/ViewSlider'
import ProfileHeader from '@/components/lab-profile/ProfileHeader'
import type { Headline } from '@/lib/lab-profile/career'   // type only

/** Tabs held back from the live site (src/lib/release-flags.ts). */
const live = (tabs: typeof PITCHING_LAB_TABS) => (PRERELEASE_HIDDEN ? tabs.filter(t => !HIDDEN_PITCHING_TABS.includes(t.seg)) : tabs)
const LIVE_TABS = live(PITCHING_LAB_TABS), LIVE_TABS_NEW = live(PITCHING_LAB_TABS_NEW)

/** The tabs that read a level: they show the Pitching Lab's level selector. */
const LEVEL_TABS = ['location', 'sequencing', 'levels']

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
  // The new Profile tabs work for MLB pitchers and for minor-league pitchers with tracked shape data (for MiLB -> MLB Similar Pitchers).
  const onProfileSimilar = pathname === `${base}/profile/similar`
  const canNew = LAB_PROFILE_V2 && (!minorsOnly || hasMilbShape || onProfileSimilar)
  const isNew = useNewProfile(pathname.startsWith(`${base}/profile`), canNew)
  const shown = minorsOnly
    ? LIVE_TABS.filter(t => t.seg === '' || t.seg === 'shape' || t.seg === 'career' || (hasMilbShape && (LEVEL_TABS.includes(t.seg) || t.seg === 'similar')))
    : isNew ? LIVE_TABS_NEW : LIVE_TABS
  const activeSeg = [...PITCHING_LAB_TABS, ...PITCHING_LAB_TABS_NEW].find(t => (t.seg ? `${base}/${t.seg}` : base) === pathname)?.seg ?? ''
  const tabOrder = shown.map(t => t.seg)
  const overview = isNew && (pathname === `${base}/profile` || pathname === `${base}/profile/statcast` || pathname === `${base}/profile/arsenal` || pathname === `${base}/profile/shape` || pathname === `${base}/profile/career` || pathname === `${base}/profile/h2h` || pathname === `${base}/profile/similar` || pathname === `${base}/profile/trends` || pathname === `${base}/profile/location` || pathname === `${base}/profile/setup` || pathname === `${base}/profile/sequencing`)

  const team =
    MLB_TEAMS.find(t => t.abbrev === data?.abbr) ??
    (initialPerson?.teamId ? MLB_TEAMS.find(t => t.id === initialPerson.teamId) : undefined)
  const fs = data?.fullStats
  const sp = initialPerson?.seasonPitching

  const eraStr = fs?.era != null ? fs.era.toFixed(2) : sp?.era ?? '—'
  const eraNum = fs?.era ?? (sp?.era != null ? Number(sp.era) : null)
  const whipStr = fs?.whip != null ? fs.whip.toFixed(2) : sp?.whip ?? '—'
  const k9Str = fs?.k_per_9 != null ? fs.k_per_9.toFixed(1) : sp?.kPer9 != null ? Number(sp.kPer9).toFixed(1) : '—'
  const k9Num = fs?.k_per_9 ?? (sp?.kPer9 != null ? Number(sp.kPer9) : null)
  const bb9Str = fs?.bb_per_9 != null ? fs.bb_per_9.toFixed(1) : sp?.bbPer9 != null ? Number(sp.bbPer9).toFixed(1) : '—'

  const kpis: LabHeaderKpi[] = [
    {
      label: 'ERA',
      value: eraStr,
      sub: fs?.l3_era != null ? `Last 3: ${fs.l3_era.toFixed(2)}` : 'Season earned run avg',
      tone: eraNum != null && !Number.isNaN(eraNum) && eraNum <= 3.3 ? 'orange' : 'ink',
    },
    {
      label: fs?.fip != null ? 'FIP' : 'IP',
      value: fs?.fip != null ? fs.fip.toFixed(2) : sp?.inningsPitched ?? '—',
      sub: fs?.fip != null ? 'Fielding-independent' : 'Innings pitched',
    },
    {
      label: 'WHIP',
      value: whipStr,
      sub: 'Baserunners per inning',
    },
    {
      label: 'K / 9',
      value: k9Str,
      sub: sp?.strikeOuts != null ? `${sp.strikeOuts} strikeouts` : 'Strikeouts per nine',
      tone: k9Num != null && !Number.isNaN(k9Num) && k9Num >= 9.5 ? 'orange' : 'ink',
    },
    {
      label: 'BB / 9',
      value: bb9Str,
      sub: data?.movementRows?.length ? `${data.movementRows.length} tracked pitches` : 'Walks per nine',
    },
  ]

  const facts = [
    initialPerson?.throws ? `${initialPerson.throws}HP` : null,
    initialPerson?.age ? `Age ${initialPerson.age}` : null,
    eraStr !== '—' ? `${eraStr} ERA` : minorsOnly ? 'Minor League profile' : null,
  ].filter(Boolean).join(' · ')

  return (
    <div className="lb-shell">
      <style>{`
        .lb-shell {
          max-width: 1800px;
          margin: 0 auto;
          padding: 20px 16px 88px;
          font-family: var(--font-redhat), system-ui, sans-serif;
          font-variant-numeric: tabular-nums;
        }
        .lb-body {
          margin-top: 22px;
          min-width: 0;
        }
        @media (min-width: 640px) {
          .lb-shell { padding: 24px 24px 90px; }
        }
        @media (min-width: 1024px) {
          .lb-shell { padding: 24px 32px 96px; }
        }
      `}</style>

      {isNew ? (
        <ProfileHeader id={playerId} name={name} team={team} facts={[initialPerson?.throws ? `${initialPerson.throws}HP` : null, overview ? (initialPerson?.number ? `#${initialPerson.number}` : null) : initialPerson?.age ? `Age ${initialPerson.age}` : null].filter(Boolean).join(' · ')} headline={headline} base={base} tabs={shown} activeSeg={activeSeg} followSlot={followSlot}
          changeHref="/mlb/lab/pitching-lab" changeLabel="Change pitcher" story={!overview || pathname === `${base}/profile`} slider={<ViewSlider base={base} isNew compact />}
          overview={overview ? {
            number: initialPerson?.number,
            bio: [initialPerson?.height, initialPerson?.weight ? `${initialPerson.weight} lb` : null, initialPerson?.age ? `Age ${initialPerson.age}` : null, initialPerson?.draft ? `Draft ${initialPerson.draft.year}, round ${initialPerson.draft.round}, No. ${initialPerson.draft.pick}` : null].filter(Boolean).join(' · '),
            stats: headline?.overview ?? [], groups: ['Run prevention', 'Under the hood'], pool: 'pitchers with 50+ innings',
          } : undefined} />
      ) : (
      <LabPlayerHeader
        labLabel="Pitching Lab"
        id={playerId}
        name={name}
        teamId={team?.id}
        teamSlug={team?.slug}
        teamColor={team?.primary_color ?? data?.color}
        teamAbbr={data?.abbr ?? team?.abbrev}
        teamName={team?.name}
        facts={facts || undefined}
        kpis={kpis}
        followSlot={followSlot}
        changeHref="/mlb/lab/pitching-lab"
        changeLabel="Change pitcher"
        tabsSlot={<LabGroupedTabs label="Pitcher lab sections" base={base} tabs={shown} activeSeg={activeSeg} />}
      />
      )}

      <div className="lb-body">
        {canNew && !isNew && <ViewSlider base={base} isNew={false} />}
        {!pathname.startsWith(`${base}/profile/`) && LEVEL_TABS.some(t => pathname.endsWith(`/${t}`)) && <LabLevelBar playerId={playerId} />}
        <TeamTabStage activeTab={activeSeg} tabOrder={tabOrder}>
          {children}
        </TeamTabStage>
      </div>
    </div>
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
  /** the visible breadcrumb trail (a server component passed in), drawn right under the site header */
  crumbsSlot?: React.ReactNode
  minorsOnly: boolean
  hasMilbShape: boolean
  /** the new Profile tabs' header numbers; null when they are switched off or he has no MLB season */
  headline: Headline | null
}) {
  const params = useParams()
  const playerId = playerIdFromParam(params.playerId)

  return (
    <div style={{ minHeight: '100vh', background: '#FAF8F3', color: '#231F1B' }}>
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
