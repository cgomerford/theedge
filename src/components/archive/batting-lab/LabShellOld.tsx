'use client'

// src/app/mlb/lab/batting-lab/[playerId]/LabShell.tsx
//
// Batter shell — matches /mlb/teams/[slug] and Pitching Lab in width (1800px),
// elevated ballpark Command Header Card, 5-tile KPI strip, sliding orange underline tabs,
// and simultaneous directional cross-slide between lab views.

import { usePathname, useParams } from 'next/navigation'
import { playerIdFromParam } from '@/lib/player-slug'
import SiteHeader from '@/components/SiteHeader'
import LabPlayerHeader, { type LabHeaderKpi } from '@/components/labs/LabPlayerHeader'
import LabGroupedTabs, { BATTING_LAB_TABS } from '@/components/labs/LabGroupedTabs'
import TeamTabStage from '@/components/team/TeamTabStage'
import { MLB_TEAMS } from '@/lib/teams'
import type { MlbPerson } from '@/lib/mlb-person.server-fetch-allowed'
import { BattingLabProvider, useBattingLabData } from '@/lib/batting-lab-context'
import { LAB_PROFILE_V2 } from '@/lib/release-flags'
import ViewSlider from '@/components/lab-profile/ViewSlider'
import ProfileHeader from '@/components/lab-profile/ProfileHeader'
import { BATTING_TABS, battingSeg } from '@/lib/lab-profile/batting-tabs'
import type { Headline } from '@/lib/lab-profile/career'   // type only
import LabLevelBar from '@/components/pitching-lab/LabLevelBar'

/** The tabs that read his pitch log at a level: they show the level selector, and are the ones a minor-league-only hitter keeps. */
const MINOR_TABS = ['location', 'sequencing']

function pickStat(rows: { key: string; label: string; value: string }[] | undefined, keys: string[]): string {
  if (!rows) return '—'
  const lower = keys.map(k => k.toLowerCase())
  const found = rows.find(r => lower.includes(r.key.toLowerCase()) || lower.includes(r.label.toLowerCase()))
  return found?.value || '—'
}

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
  // The new layout needs an MLB season, so a minor-league-only hitter keeps the old one. Every new tab lives under /profile and links only to others there.
  const canNew = LAB_PROFILE_V2 && !minorsOnly
  const isNew = canNew && pathname.startsWith(`${base}/profile`)
  const shown = minorsOnly ? BATTING_LAB_TABS.filter(t => t.seg === '' || (hasMilbLog && MINOR_TABS.includes(t.seg))) : BATTING_LAB_TABS
  const activeSeg = isNew ? battingSeg(pathname) : BATTING_LAB_TABS.find(t => (t.seg ? `${base}/${t.seg}` : base) === pathname)?.seg ?? ''
  const tabOrder = (isNew ? BATTING_TABS : shown).map(t => t.seg)

  const team =
    MLB_TEAMS.find(t => t.abbrev === data?.abbr) ??
    (initialPerson?.teamId ? MLB_TEAMS.find(t => t.id === initialPerson.teamId) : undefined)
  const sc = data?.statcast
  const sh = initialPerson?.seasonHitting
  const opsRaw = pickStat(data?.seasonStatRows, ['ops'])
  const opsVal = opsRaw !== '—' ? opsRaw : sh?.ops ?? '—'
  const avgRaw = pickStat(data?.seasonStatRows, ['avg'])
  const avgVal = avgRaw !== '—' ? avgRaw : sh?.avg ?? '—'
  const hrRaw = pickStat(data?.seasonStatRows, ['hr', 'homeRuns'])
  const hrVal = hrRaw !== '—' ? hrRaw : sh?.homeRuns != null ? String(sh.homeRuns) : '—'
  const obpRaw = pickStat(data?.seasonStatRows, ['obp'])
  const obpVal = obpRaw !== '—' ? obpRaw : sh?.obp ?? '—'
  const slgRaw = pickStat(data?.seasonStatRows, ['slg'])
  const slgVal = slgRaw !== '—' ? slgRaw : sh?.slg ?? '—'
  const xwobaVal = sc?.xwoba != null ? sc.xwoba.toFixed(3).replace(/^0/, '') : obpVal
  const evVal = sc?.avg_exit_velocity != null ? `${sc.avg_exit_velocity.toFixed(1)} mph` : slgVal

  const kpis: LabHeaderKpi[] = [
    {
      label: 'OPS',
      value: opsVal,
      sub: sh?.plateAppearances != null ? `${sh.plateAppearances} plate appearances` : 'On-base plus slugging',
      tone: Number(opsVal) >= 0.8 ? 'orange' : 'ink',
    },
    {
      label: 'AVG',
      value: avgVal,
      sub: 'Season batting average',
    },
    {
      label: 'HR',
      value: hrVal,
      sub: sh?.rbi != null ? `${sh.rbi} RBI` : 'Home runs',
    },
    {
      label: sc?.xwoba != null ? 'xwOBA' : 'OBP',
      value: xwobaVal,
      sub: sc?.xwoba != null ? 'Contact quality' : 'On-base percentage',
      tone: sc?.xwoba != null && sc.xwoba >= 0.35 ? 'orange' : 'ink',
    },
    {
      label: sc?.avg_exit_velocity != null ? 'Avg Exit Velo' : 'SLG',
      value: evVal,
      sub: sc?.barrel_pct != null ? `Barrel ${sc.barrel_pct.toFixed(1)}%` : 'Slugging percentage',
    },
  ]

  const pos = data?.bio.position ?? initialPerson?.position ?? null
  const bats = data?.bio.bats ?? initialPerson?.bats ?? null
  const age = data?.bio.age ?? initialPerson?.age ?? null

  return (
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
        @media (min-width: 640px) {
          .lb-shell { padding: 24px 24px 90px; }
        }
        @media (min-width: 1024px) {
          .lb-shell { padding: 24px 32px 96px; }
        }
      `}</style>

      {isNew ? (
        <ProfileHeader id={playerId} name={data?.name ?? playerName} team={team} facts={[pos, bats ? `Bats ${bats}` : null, initialPerson?.number ? `#${initialPerson.number}` : null].filter(Boolean).join(' · ')} headline={headline} base={base} tabs={[]} activeSeg={activeSeg} followSlot={followSlot}
          changeHref="/mlb/lab/batting-lab" changeLabel="Change batter" story={activeSeg === '' && !minorsOnly} slider={<ViewSlider base={base} isNew compact />}
          overview={{
            number: initialPerson?.number,
            bio: [initialPerson?.height, initialPerson?.weight ? `${initialPerson.weight} lb` : null, age ? `Age ${age}` : null, initialPerson?.draft ? `Draft ${initialPerson.draft.year}, round ${initialPerson.draft.round}, No. ${initialPerson.draft.pick}` : null].filter(Boolean).join(' · '),
            stats: headline?.overview ?? [], groups: ['Production', 'Under the hood'], pool: 'hitters with 200+ plate appearances',
          }} />
      ) : (
      <LabPlayerHeader
        labLabel="Batting Lab"
        id={playerId}
        name={data?.name ?? playerName}
        teamId={team?.id}
        teamSlug={team?.slug}
        teamColor={team?.primary_color ?? data?.color}
        teamAbbr={data?.abbr ?? team?.abbrev}
        teamName={team?.name}
        facts={[pos, bats ? `Bats ${bats}` : null, age ? `Age ${age}` : null].filter(Boolean).join(' · ')}
        kpis={kpis}
        followSlot={followSlot}
        changeHref="/mlb/lab/batting-lab"
        changeLabel="Change batter"
        tabsSlot={<LabGroupedTabs label="Batter lab sections" base={base} tabs={shown} activeSeg={activeSeg} />}
      />
      )}

      <div className="lb-body">
        {canNew && !isNew && <ViewSlider base={base} isNew={false} />}
        {MINOR_TABS.some(t => pathname.endsWith(`/${t}`)) && <LabLevelBar playerId={playerId} role="batter" />}
        <TeamTabStage activeTab={activeSeg} tabOrder={tabOrder}>
          {children}
        </TeamTabStage>
      </div>
    </div>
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
  /** the new Profile tabs' header numbers; null when they are switched off or he has no MLB season */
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
