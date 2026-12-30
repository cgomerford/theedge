'use client'

// src/components/defense-lab/DefenseLabShell.tsx
//
// Canonical Defense Lab shell matching Pitching Lab's exact visual DNA:
//   - Warm x9Lab editorial palette (orange #FF5722 / #C83B0E accents, warm stone #E7E2D8 lines, crisp white cards)
//   - ProfileHeader-style top stage with faded ballpark photo wash, selected club identity, overall defensive KPIs, and Share for X
//   - Sticky left-rail navigation (.ov-rail) on desktop + underline tabs on mobile/tablet
//   - Bulletproof CSS fade-slide tab transitions (zero AnimatePresence popLayout unmount races)
//   - Global ScrollCues ("See below: <section> ↓" + wide-table horizontal scroll fade)

import { useCallback, useEffect, useMemo, useState } from 'react'
import { C, SANS, percentileBand } from '@/components/team/ui'
import ScrollCues from '@/components/lab-profile/ScrollCues'
import { LabShareProvider } from '@/components/lab-profile/TabShareContext'
import TabShareStudio, { ShareForXButton } from '@/components/lab-profile/TabShareStudio'
import { MLB_TEAMS } from '@/lib/teams'
import { teamLogoUrl } from '@/lib/mlb'
import type { DefenseLabPayload } from '@/lib/defense-lab/metrics'
import type { OutfieldPreset, RunnerOption } from '@/lib/field-running/data'
import TeamDefenseBoard from './TeamDefenseBoard'
import RangeCompassPanel from './RangeCompassPanel'
import CatcherStudioPanel from './CatcherStudioPanel'
import SendOrHoldClient from '@/components/field-running/SendOrHoldClient'

export type DefenseTab = 'team' | 'range' | 'catcher' | 'send-or-hold'

const TABS: { key: DefenseTab; label: string; group: 'Overview' | 'Player Breakdowns' | 'Situational' }[] = [
  { key: 'team', label: 'Team Defense', group: 'Overview' },
  { key: 'range', label: 'Range Compass', group: 'Player Breakdowns' },
  { key: 'catcher', label: 'Catcher Defense', group: 'Player Breakdowns' },
  { key: 'send-or-hold', label: 'Send or Hold', group: 'Situational' },
]

const RAIL_GROUPS = ['Overview', 'Player Breakdowns', 'Situational'] as const
const VALID_TABS = new Set<DefenseTab>(['team', 'range', 'catcher', 'send-or-hold'])

const signed = (n: number | null | undefined, digits = 0) => {
  if (n == null || !Number.isFinite(n)) return '-'
  const v = digits > 0 ? n.toFixed(digits) : String(Math.round(n))
  return `${n > 0 ? '+' : ''}${v}`
}

const SHELL_CSS = `
  .dl-shell {
    width: 100%;
    box-sizing: border-box;
    margin: 0 auto;
    padding: 20px 16px 88px;
    font-family: ${SANS};
    font-variant-numeric: tabular-nums;
    color: ${C.ink};
  }
  .dl-shell * { box-sizing: border-box; }
  .dl-shell button,
  .dl-shell [role="tab"] {
    transition: transform 110ms cubic-bezier(0.23, 1, 0.32, 1), background-color 140ms ease, border-color 140ms ease, color 140ms ease;
    -webkit-tap-highlight-color: transparent;
    touch-action: manipulation;
  }
  .dl-shell button:active:not(:disabled),
  .dl-shell [role="tab"]:active {
    transform: scale(0.972);
  }
  @keyframes dl-tab-in {
    from { opacity: 0; transform: translateY(6px); }
    to { opacity: 1; transform: translateY(0); }
  }
  .dl-panel {
    animation: dl-tab-in 180ms cubic-bezier(0.23, 1, 0.32, 1) both;
  }
  @media (prefers-reduced-motion: reduce) {
    .dl-shell button, .dl-shell [role="tab"] { transition: none; }
    .dl-shell button:active:not(:disabled), .dl-shell [role="tab"]:active { transform: none; }
    .dl-panel { animation: none; }
  }
  @media (min-width: 640px) { .dl-shell { padding: 24px 24px 90px; } }
  @media (min-width: 1024px) { .dl-shell { padding: 24px 32px 96px; } }

  /* Exact Pitching Lab ProfileHeader stage */
  .dl-stage {
    position: relative;
    overflow: hidden;
    border: 1px solid ${C.line};
    border-top: 5px solid var(--club, ${C.orange});
    border-radius: 6px;
    background: ${C.card};
  }
  .dl-park {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    max-width: none;
    object-fit: cover;
    object-position: center 48%;
    pointer-events: none;
  }
  .dl-wash {
    position: absolute;
    inset: 0;
    pointer-events: none;
    background: linear-gradient(95deg, rgba(255,255,255,.95) 0%, rgba(255,255,255,.87) 52%, rgba(255,255,255,.80) 100%);
  }
  .dl-top {
    position: relative;
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: center;
    gap: 16px 32px;
    padding: 20px 24px;
  }
  .dl-who {
    display: flex;
    align-items: center;
    gap: 16px;
    min-width: 0;
  }
  .dl-logo-wrap {
    width: 64px;
    height: 64px;
    border-radius: 50%;
    border: 2.5px solid var(--club, ${C.orange});
    background: #FFFFFF;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    padding: 10px;
  }
  .dl-top h1 {
    margin: 0;
    font-size: clamp(24px, 2.8vw, 34px);
    font-weight: 800;
    letter-spacing: -0.02em;
    line-height: 1.06;
    color: ${C.ink};
  }
  .dl-sub {
    font-size: 13px;
    color: ${C.body};
    margin-top: 4px;
    line-height: 1.4;
  }
  .dl-big {
    display: flex;
    flex-wrap: wrap;
    gap: 14px 28px;
    align-items: center;
  }
  .dl-big .l { font-size: 11.5px; font-weight: 700; color: ${C.mute}; }
  .dl-big .v { font-size: 28px; font-weight: 800; line-height: 1.06; letter-spacing: -0.02em; }
  .dl-big .s { font-size: 11px; color: ${C.mute}; margin-top: 2px; }

  /* Action bar right under stage (mirrors Pitching Lab .ph-row) */
  .dl-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: flex-end;
    gap: 8px;
    padding: 10px 0 0;
  }
  .dl-row .ph-btn,
  .dl-select {
    min-height: 40px;
    padding: 0 14px;
    border-radius: 6px;
    border: 1px solid ${C.lineStrong};
    background: ${C.card};
    font: inherit;
    font-weight: 700;
    font-size: 13px;
    display: inline-flex;
    align-items: center;
    gap: 7px;
    white-space: nowrap;
    color: ${C.ink};
    cursor: pointer;
    text-decoration: none;
  }
  .dl-row .ph-btn:hover { background: ${C.sand}; }

  /* Mobile / Tablet underline tab bar (mirrors Pitching Lab .ph-tabs) */
  .dl-tabs {
    display: flex;
    gap: 24px;
    overflow-x: auto;
    scrollbar-width: none;
    border-bottom: 1px solid ${C.line};
    margin-top: 8px;
  }
  .dl-tabs::-webkit-scrollbar { display: none; }
  .dl-tabs button {
    min-height: 46px;
    padding: 0;
    border: 0;
    border-bottom: 3px solid transparent;
    background: none;
    font: inherit;
    font-size: 14px;
    font-weight: 600;
    color: ${C.mute};
    white-space: nowrap;
    cursor: pointer;
  }
  .dl-tabs button[aria-current="page"] {
    color: ${C.ink};
    font-weight: 800;
    border-bottom-color: ${C.orange};
  }

  /* Exact Pitching Lab .ov + .ov-rail 2-column layout */
  .dl-body {
    margin-top: 18px;
    display: grid;
    grid-template-columns: 176px minmax(0, 1fr);
    gap: 16px;
    align-items: start;
  }
  .dl-rail {
    position: sticky;
    top: 76px;
    background: ${C.card};
    border: 1px solid ${C.line};
    border-radius: 6px;
    padding: 8px;
    min-width: 0;
  }
  .dl-rail h2 {
    margin: 12px 8px 4px;
    font-size: 10px;
    font-weight: 800;
    letter-spacing: 0.14em;
    text-transform: uppercase;
    color: ${C.orangeText};
  }
  .dl-rail div:first-child h2 { margin-top: 4px; }
  .dl-rail button {
    width: 100%;
    display: flex;
    align-items: center;
    min-height: 36px;
    padding: 0 8px;
    border: 0;
    border-radius: 6px;
    background: transparent;
    font: inherit;
    font-size: 13px;
    font-weight: 600;
    color: ${C.ink};
    cursor: pointer;
    text-align: left;
    white-space: nowrap;
  }
  .dl-rail button:hover { background: ${C.sand}; }
  .dl-rail button[aria-current="page"] {
    background: ${C.orangeTint};
    color: ${C.orangeText};
    font-weight: 800;
  }
  .dl-main { min-width: 0; }
  .ov-scroll { overflow-x: auto; -webkit-overflow-scrolling: touch; }

  @media (min-width: 1024px) {
    .dl-tabs { display: none; }
  }
  @media (max-width: 1023px) {
    .dl-body { grid-template-columns: minmax(0, 1fr); margin-top: 14px; }
    .dl-rail { display: none; }
  }
  @media (max-width: 639px) {
    .dl-top { padding: 16px; }
    .dl-big .v { font-size: 22px; }
  }
`

export default function DefenseLabShell({
  defense,
  runners,
  outfields,
  initialTab = 'team',
}: {
  defense: DefenseLabPayload
  runners: RunnerOption[]
  outfields: OutfieldPreset[]
  initialTab?: DefenseTab
}) {
  const [activeTab, setActiveTab] = useState<DefenseTab>(initialTab)
  const [selectedTeamId, setSelectedTeamId] = useState<number>(
    defense.teams.find(t => t.teamId === 143)?.teamId ?? defense.teams[0]?.teamId ?? 143,
  )
  const [focusedFielderId, setFocusedFielderId] = useState<number | null>(null)
  const [focusedCatcherId, setFocusedCatcherId] = useState<number | null>(null)
  const [sendPreset, setSendPreset] = useState<{ teamAbbrev?: string; teamId?: number }>({})

  const selectTab = useCallback((next: DefenseTab) => {
    setActiveTab(next)
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href)
      url.searchParams.set('tab', next)
      window.history.replaceState(null, '', url.toString())
    }
  }, [])

  useEffect(() => {
    const onPop = () => {
      const sp = new URLSearchParams(window.location.search)
      const t = sp.get('tab') as DefenseTab | null
      if (t && VALID_TABS.has(t)) setActiveTab(t)
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  const selectedClub = useMemo(
    () => defense.teams.find(t => t.teamId === selectedTeamId) ?? defense.teams[0],
    [defense.teams, selectedTeamId],
  )
  const mlbTeamMeta = useMemo(
    () => MLB_TEAMS.find(t => t.id === selectedClub?.teamId),
    [selectedClub?.teamId],
  )

  const oaaRank = useMemo(() => {
    const sorted = [...defense.teams].sort((a, b) => b.totalOaa - a.totalOaa)
    return sorted.findIndex(t => t.teamId === selectedClub?.teamId) + 1
  }, [defense.teams, selectedClub?.teamId])

  const drsRank = useMemo(() => {
    const sorted = [...defense.teams].sort((a, b) => b.totalDrs - a.totalDrs)
    return sorted.findIndex(t => t.teamId === selectedClub?.teamId) + 1
  }, [defense.teams, selectedClub?.teamId])

  const handleOpenSendOrHold = (teamAbbrev: string, teamId: number) => {
    setSelectedTeamId(teamId)
    setSendPreset({ teamAbbrev, teamId })
    selectTab('send-or-hold')
  }

  const handleInspectFielder = (playerId: number) => {
    setFocusedFielderId(playerId)
    selectTab('range')
  }

  const handleInspectCatcher = (playerId: number) => {
    setFocusedCatcherId(playerId)
    selectTab('catcher')
  }

  const sharePlayer = {
    playerId: 0,
    name: selectedClub?.teamName ?? 'MLB Defense Lab',
    role: 'defense' as const,
    facts: `${defense.season} MLB Defense Lab`,
    canonicalPath: `/mlb/lab/defense-lab?tab=${activeTab}`,
    team: mlbTeamMeta
      ? {
          id: mlbTeamMeta.id,
          name: mlbTeamMeta.name,
          slug: mlbTeamMeta.slug,
          abbrev: mlbTeamMeta.abbrev,
          primary_color: mlbTeamMeta.primary_color,
        }
      : undefined,
  }

  const oaaTone = selectedClub ? percentileBand(Math.max(0, Math.min(99, Math.round(((30 - oaaRank) / 29) * 99)))) : null
  const drsTone = selectedClub ? percentileBand(Math.max(0, Math.min(99, Math.round(((30 - drsRank) / 29) * 99)))) : null

  return (
    <LabShareProvider
      player={sharePlayer}
      studio={({ player, spec, open, onClose }) => (
        <TabShareStudio player={player} spec={spec} open={open} onClose={onClose} />
      )}
    >
      <div className="dl-shell">
        <style>{SHELL_CSS}</style>

        {/* Pitching-Lab Style Header Stage with Ballpark Photo Wash */}
        <header>
          <div
            className="dl-stage"
            style={mlbTeamMeta ? { ['--club' as string]: mlbTeamMeta.primary_color } : undefined}
          >
            {mlbTeamMeta && (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={`/images/ballparks/${mlbTeamMeta.slug}.jpg`}
                  alt=""
                  aria-hidden="true"
                  fetchPriority="low"
                  className="dl-park"
                />
                <div className="dl-wash" />
              </>
            )}

            <div className="dl-top">
              <div className="dl-who">
                {selectedClub && (
                  <div className="dl-logo-wrap">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={teamLogoUrl(selectedClub.teamId)}
                      alt=""
                      width={42}
                      height={42}
                      style={{ objectFit: 'contain' }}
                    />
                  </div>
                )}
                <div style={{ minWidth: 0 }}>
                  <h1>{selectedClub ? `${selectedClub.teamName} Defense` : 'Defense Lab'}</h1>
                  <div className="dl-sub">
                    x9Lab Defense Lab ({defense.season}) · Overall club run prevention, directional range, catcher framing &amp; pop time, and Send or Hold
                  </div>
                </div>
              </div>

              {selectedClub && (
                <div className="dl-big">
                  <div>
                    <div className="l">Team OAA</div>
                    <div className="v" style={{ color: oaaTone?.fg ?? C.ink }}>{signed(selectedClub.totalOaa)}</div>
                    <div className="s">#{oaaRank} MLB</div>
                  </div>
                  <div>
                    <div className="l">Team DRS</div>
                    <div className="v" style={{ color: drsTone?.fg ?? C.ink }}>{signed(selectedClub.totalDrs)}</div>
                    <div className="s">#{drsRank} MLB</div>
                  </div>
                  <div>
                    <div className="l">OF Arm Avg</div>
                    <div className="v">{selectedClub.avgOfArmMph ? `${selectedClub.avgOfArmMph}` : '-'}</div>
                    <div className="s">MLB {defense.leagueBaselines.avgOfArmMph.toFixed(1)} mph</div>
                  </div>
                  <div>
                    <div className="l">Catcher Framing</div>
                    <div className="v" style={{ color: selectedClub.catcherFramingRuns > 0 ? C.orangeText : selectedClub.catcherFramingRuns < 0 ? C.blueText : C.ink }}>
                      {signed(selectedClub.catcherFramingRuns, 1)}
                    </div>
                    <div className="s">Pop {selectedClub.avgPop2bSec ? `${selectedClub.avgPop2bSec.toFixed(2)}s` : '-'}</div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Action Bar (mirrors Pitching Lab .ph-row) */}
          <div className="dl-row">
            <select
              aria-label="Change club"
              className="dl-select"
              value={selectedTeamId}
              onChange={e => setSelectedTeamId(Number(e.target.value))}
            >
              {[...defense.teams].sort((a, b) => a.teamName.localeCompare(b.teamName)).map(t => (
                <option key={t.teamId} value={t.teamId}>{t.teamName}</option>
              ))}
            </select>
            <ShareForXButton />
          </div>

          {/* Mobile / Tablet Underline Tabs */}
          <nav className="dl-tabs" aria-label="Defense Lab modules">
            {TABS.map(t => (
              <button
                key={t.key}
                type="button"
                aria-current={activeTab === t.key ? 'page' : undefined}
                onClick={() => selectTab(t.key)}
              >
                {t.label}
              </button>
            ))}
          </nav>
        </header>

        {/* Pitching-Lab Style Left Rail + Main Workspace */}
        <div className="dl-body">
          <nav className="dl-rail" aria-label="Defense Lab tools">
            {RAIL_GROUPS.map(group => (
              <div key={group}>
                <h2>{group}</h2>
                {TABS.filter(t => t.group === group).map(t => (
                  <button
                    key={t.key}
                    type="button"
                    aria-current={activeTab === t.key ? 'page' : undefined}
                    onClick={() => selectTab(t.key)}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            ))}
          </nav>

          <div className="dl-main" data-lab-stage="1">
            <div key={activeTab} className="dl-panel">
              {activeTab === 'team' && (
                <TeamDefenseBoard
                  teams={defense.teams}
                  fielders={defense.fielders}
                  catchers={defense.catchers}
                  selectedTeamId={selectedTeamId}
                  onSelectTeam={setSelectedTeamId}
                  onOpenSendOrHold={handleOpenSendOrHold}
                  onInspectFielder={handleInspectFielder}
                  onInspectCatcher={handleInspectCatcher}
                />
              )}
              {activeTab === 'range' && (
                <RangeCompassPanel
                  fielders={defense.fielders}
                  baselines={defense.leagueBaselines}
                  initialSelectedId={focusedFielderId ?? undefined}
                />
              )}
              {activeTab === 'catcher' && (
                <CatcherStudioPanel
                  catchers={defense.catchers}
                  baselines={defense.leagueBaselines}
                  initialSelectedId={focusedCatcherId ?? undefined}
                />
              )}
              {activeTab === 'send-or-hold' && (
                <SendOrHoldClient
                  key={`${sendPreset.teamId ?? selectedTeamId}-${sendPreset.teamAbbrev ?? selectedClub?.teamAbbrev ?? 'MLB'}`}
                  runners={runners}
                  outfields={outfields}
                  initialParkTeamId={sendPreset.teamId ?? selectedTeamId}
                  initialOutfieldAbbrev={sendPreset.teamAbbrev ?? selectedClub?.teamAbbrev}
                />
              )}
            </div>

            <footer style={{ fontSize: 11.5, color: C.mute, paddingTop: 18 }}>
              Data: {defense.dataFreshness}. Percentiles (0 to 99) are anchored across qualified {defense.season} MLB populations. Warm orange = above MLB average; cool blue = below MLB average.
            </footer>
          </div>
        </div>

        <ScrollCues global />
      </div>
    </LabShareProvider>
  )
}
