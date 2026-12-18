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
  children,
}: {
  playerId: number
  playerName: string
  initialPerson?: MlbPerson
  followSlot?: React.ReactNode
  minorsOnly: boolean
  hasMilbLog: boolean
  children: React.ReactNode
}) {
  const shown = minorsOnly
    ? BATTING_LAB_TABS.filter(t => t.seg === '' || (hasMilbLog && MINOR_TABS.includes(t.seg)))
    : BATTING_LAB_TABS
  const { data } = useBattingLabData()
  const pathname = usePathname()
  const base = pathname.split('/').slice(0, 5).join('/') || `/mlb/lab/batting-lab/${playerId}`
  const activeSeg = BATTING_LAB_TABS.find(t => (t.seg ? `${base}/${t.seg}` : base) === pathname)?.seg ?? ''
  const tabOrder = shown.map(t => t.seg)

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

      <div className="lb-body">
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
}: {
  children: React.ReactNode
  playerName: string
  initialPerson?: MlbPerson
  followSlot?: React.ReactNode
  /** the visible breadcrumb trail (a server component passed in), drawn right under the site header */
  crumbsSlot?: React.ReactNode
  minorsOnly: boolean
  hasMilbLog: boolean
}) {
  const params = useParams()
  const playerId = playerIdFromParam(params.playerId)

  return (
    <div style={{ minHeight: '100vh', background: '#FAF8F3', color: '#231F1B' }}>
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
          >
            {children}
          </BattingWorkspace>
        </BattingLabProvider>
      </main>
    </div>
  )
}
