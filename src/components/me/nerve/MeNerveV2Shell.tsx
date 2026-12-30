'use client'

// src/components/me/nerve/MeNerveV2Shell.tsx
//
// Full-width Apple-white My x9Lab Dashboard:
//   - Command Header with live "+ Track any MLB or MiLB player" search & paired orange/blue KPI strip
//   - Portfolio / Fantasy List switcher (All, MLB, Minors, plus imported Fantasy Teams & custom lists)
//   - Focused Left Navigation Rail:
//       Overview          -> Lead appearance diff + alerts summary + player pulse
//       Tracked players   -> Club-colored Cards, Table, and Pitch/Hitter Appearance Diffs
//       Alerts & rules    -> Inline Watch Rule builder, quick monitors, active rules & 14d inbox
//       Minors & injuries -> 4-stage MiLB promotion ladder + IL/Injury/Call-up transaction wire
//       Fantasy team      -> ESPN/CSV/Search Fantasy Team import, 1-click Dashboard sync & Fantasy Desk
//       Pitch maps & geo  -> 13-zone ZoneGrid heat maps + MLB/MiLB footprint map
//       Games & clubs     -> Live slate & followed club hub
//       GM & notebook     -> Trading desk, simulator, card vault, rolling trends & notebook
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import Link from 'next/link'
import { MotionConfig } from 'framer-motion'
import { C, C_HEX, SANS } from '@/components/team/ui'
import { InteractiveRollingWidget } from '@/components/me/v2/MeCommandWidgets'
import { NERVE_CSS } from './nerveCss'
import { OVERVIEW_CSS } from './overviewCss'
import { Fold, Seg } from './motionBits'
import MeOverview from './MeOverview'
import MeStudioNav, { type StudioView } from './MeStudioNav'
import MeNerveHeader, { type NerveHeaderKpi } from './MeNerveHeader'
import MeTrackedPlayersBoard from './MeTrackedPlayersBoard'
import MeAlertsStudio from './MeAlertsStudio'
import MeFantasyImportPanel from './MeFantasyImportPanel'
import MeSlateHub from './MeSlateHub'
import MeGmFranchiseBoard from './MeGmFranchiseBoard'
import MeTradeSimulator from './MeTradeSimulator'
import MeTradingDesk from './MeTradingDesk'
import MePitchShapePanel from './MePitchShapePanel'
import MeGeoMap from './MeGeoMap'
import MeFantasyDesk from './MeFantasyDesk'
import MeCardVault from './MeCardVault'
import MeCallupRadar from './MeCallupRadar'
import MeSquadCardExport from './MeSquadCardExport'
import MeToolSuiteBar from './MeToolSuiteBar'
import MeAnalysisNotebook from './MeAnalysisNotebook'
import SavedCharts from '@/components/me/SavedCharts'
import type { MeNerveProps } from './MeNerveShell'
import type { CardHolding } from '@/lib/me-cards'

type CustomPortfolio = { id: string; name: string; playerIds: number[] }

const PORTFOLIOS_KEY = 'x9-me-v2-portfolios-v1'
const TAGS_KEY = 'x9-me-roster-tags-v1'
const EMPTY_PORTFOLIOS: CustomPortfolio[] = []
const EMPTY_TAGS: Record<number, string> = {}
let pfRawCache: string | null = null
let pfSnapCache: CustomPortfolio[] = EMPTY_PORTFOLIOS
let tagRawCache: string | null = null
let tagSnapCache: Record<number, string> = EMPTY_TAGS

function subscribeLocalDesk(cb: () => void) {
  window.addEventListener('storage', cb)
  window.addEventListener('x9-me-portfolios', cb)
  return () => {
    window.removeEventListener('storage', cb)
    window.removeEventListener('x9-me-portfolios', cb)
  }
}

function getPortfoliosSnap(): CustomPortfolio[] {
  try {
    const raw = localStorage.getItem(PORTFOLIOS_KEY)
    if (raw === pfRawCache) return pfSnapCache
    pfRawCache = raw
    pfSnapCache = raw ? (JSON.parse(raw) as CustomPortfolio[]) : EMPTY_PORTFOLIOS
    return pfSnapCache
  } catch {
    return EMPTY_PORTFOLIOS
  }
}

function getTagsSnap(): Record<number, string> {
  try {
    const raw = localStorage.getItem(TAGS_KEY)
    if (raw === tagRawCache) return tagSnapCache
    tagRawCache = raw
    tagSnapCache = raw ? (JSON.parse(raw) as Record<number, string>) : EMPTY_TAGS
    return tagSnapCache
  } catch {
    return EMPTY_TAGS
  }
}

function writePortfolios(next: CustomPortfolio[]) {
  try {
    localStorage.setItem(PORTFOLIOS_KEY, JSON.stringify(next))
    pfRawCache = null
    window.dispatchEvent(new Event('x9-me-portfolios'))
  } catch {
    // Ignore storage errors
  }
}

const VIEW_OF: Record<string, StudioView> = {
  'tracked-players': 'roster',
  'alerts-builder': 'alerts',
  'alerts-inbox': 'alerts',
  'alerts-wire': 'alerts',
  'callup-radar': 'farm',
  'injuries-wire': 'farm',
  'fantasy-import': 'fantasy',
  'fantasy-desk': 'fantasy',
  'desk-overview': 'games',
  'pitch-shape': 'pitch',
  'geo-map': 'pitch',
  'gm-franchise': 'research',
  'trading-desk': 'research',
  'card-vault': 'research',
  'tool-suite': 'research',
  notebook: 'research',
  'saved-charts': 'command',
}

export type MeNerveV2Props = MeNerveProps & {
  initialCards: CardHolding[]
}

export default function MeNerveV2Shell(props: MeNerveV2Props) {
  const {
    name,
    initials,
    isPro,
    statsSeason,
    inSeason,
    nextLine,
    pickHref,
    primaryClub,
    cockpit,
    players,
    teams,
    feed,
    shapes,
    pitcherStudios,
    lockedRows,
    watchAlerts,
    rules,
    jumpBack,
    playerTrends,
    regressionWatch,
    savedCharts,
    initialNotes,
    initialCards,
    geoClusters,
    emptyNode,
  } = props

  const [studioView, setStudioView] = useState<StudioView>('command')
  const [slim, setSlim] = useState(false)
  const grid = useRef<HTMLDivElement>(null)
  const [activePortfolio, setActivePortfolio] = useState<string>('all')
  const customPortfolios = useSyncExternalStore(subscribeLocalDesk, getPortfoliosSnap, () => EMPTY_PORTFOLIOS)
  const roleTags = useSyncExternalStore(subscribeLocalDesk, getTagsSnap, () => EMPTY_TAGS)
  const [creatingFolder, setCreatingFolder] = useState(false)
  const [newFolderName, setNewFolderName] = useState('')
  const [newFolderIds, setNewFolderIds] = useState<number[]>([])
  const [alertPrefill, setAlertPrefill] = useState<{ id: number; name: string; isPitcher: boolean } | null>(null)

  const openView = useCallback((v: StudioView) => {
    setStudioView(v)
    if (grid.current && grid.current.getBoundingClientRect().top < 0) grid.current.scrollIntoView()
  }, [])

  const handleQuickAlert = useCallback(
    (player: { id: number; name: string; isPitcher: boolean }) => {
      setAlertPrefill(player)
      openView('alerts')
    },
    [openView],
  )

  const handleSaveFantasyPortfolio = useCallback((portfolioName: string, playerIds: number[]) => {
    if (playerIds.length === 0) return
    const prev = getPortfoliosSnap()
    const trimmed = portfolioName.trim().slice(0, 32) || 'Fantasy Team'
    const existing = prev.find(p => p.name.toLowerCase() === trimmed.toLowerCase())
    const updated = existing
      ? prev.map(p => (p.id === existing.id ? { ...p, playerIds } : p))
      : [...prev, { id: `pf-${Date.now()}`, name: trimmed, playerIds }]
    writePortfolios(updated)
  }, [])

  useEffect(() => {
    const go = (hash: string) => {
      const id = hash.replace('#', '')
      const view = VIEW_OF[id]
      if (!view) return
      setStudioView(v => (v === 'all' ? v : view))
      setTimeout(() => document.getElementById(id)?.scrollIntoView(), 60)
    }
    const onHash = () => go(window.location.hash)
    const onClick = (e: MouseEvent) => {
      const a = (e.target as HTMLElement | null)?.closest?.('a[href^="#"]')
      if (a) go(a.getAttribute('href') ?? '')
    }
    onHash()
    window.addEventListener('hashchange', onHash)
    document.addEventListener('click', onClick)
    return () => {
      window.removeEventListener('hashchange', onHash)
      document.removeEventListener('click', onClick)
    }
  }, [])

  const allFollowedIds = useMemo(() => new Set(players.map(p => p.id)), [players])
  const cardPlayerIds = useMemo(() => new Set(initialCards.map(c => c.playerId)), [initialCards])

  const activePortfolioMeta = useMemo(() => {
    if (activePortfolio === 'all') return { name: 'All Tracked', filter: () => true }
    if (activePortfolio === 'mlb') return { name: 'MLB Roster', filter: (id: number) => (players.find(p => p.id === id)?.level ?? 'MLB') === 'MLB' }
    if (activePortfolio === 'milb') return { name: 'MiLB Farm', filter: (id: number) => (players.find(p => p.id === id)?.level ?? 'MLB') !== 'MLB' }
    if (activePortfolio === 'card_pc') {
      return {
        name: 'Card PC',
        filter: (id: number) => cardPlayerIds.has(id) || roleTags[id] === 'Card PC',
      }
    }
    const custom = customPortfolios.find(cp => cp.id === activePortfolio)
    if (custom) {
      const set = new Set(custom.playerIds)
      return { name: custom.name, filter: (id: number) => set.has(id) }
    }
    return { name: 'All Tracked', filter: () => true }
  }, [activePortfolio, players, cardPlayerIds, roleTags, customPortfolios])

  const scopedPlayers = useMemo(() => players.filter(p => activePortfolioMeta.filter(p.id)), [players, activePortfolioMeta])
  const scopedIds = useMemo(() => new Set(scopedPlayers.map(p => p.id)), [scopedPlayers])

  const scopedCockpit = useMemo(() => {
    const members = cockpit.members.filter(m => scopedIds.has(m.id))
    const flags = cockpit.flags.filter(f => f.playerId == null || scopedIds.has(f.playerId))
    const heating = members.filter(m => m.signal?.signal === 'heating').length
    const cooling = members.filter(m => m.signal?.signal === 'cooling').length
    const rated = members.filter(m => m.rating != null)
    const rating = rated.length > 0 ? Math.round(rated.reduce((a, m) => a + m.rating!, 0) / rated.length) : null
    return { members, flags, gauges: { rating, rated: rated.length, heating, cooling, flags: flags.length } }
  }, [cockpit, scopedIds])

  const scopedShapes = useMemo(() => shapes.filter(s => scopedIds.has(s.pitcherId)), [shapes, scopedIds])
  const scopedStudios = useMemo(() => pitcherStudios.filter(s => scopedIds.has(s.pitcherId)), [pitcherStudios, scopedIds])
  const scopedTrends = useMemo(() => playerTrends.filter(t => scopedIds.has(t.id)), [playerTrends, scopedIds])
  const scopedAlerts = useMemo(() => watchAlerts.filter(a => scopedIds.has(a.playerId)), [watchAlerts, scopedIds])
  const scopedGeo = useMemo(() => {
    if (activePortfolio === 'all') return geoClusters
    return geoClusters
      .map(c => ({ ...c, players: c.players.filter(pl => scopedIds.has(pl.id)) }))
      .filter(c => c.players.length > 0 || (activePortfolio === 'mlb' && c.isFollowedTeam))
  }, [geoClusters, activePortfolio, scopedIds])

  const saveNewPortfolio = (e: React.FormEvent) => {
    e.preventDefault()
    const trimmed = newFolderName.trim()
    if (!trimmed || newFolderIds.length === 0) return
    const next: CustomPortfolio = {
      id: `pf-${Date.now()}`,
      name: trimmed.slice(0, 32),
      playerIds: newFolderIds,
    }
    const updated = [...customPortfolios, next]
    writePortfolios(updated)
    setActivePortfolio(next.id)
    setCreatingFolder(false)
    setNewFolderName('')
    setNewFolderIds([])
  }

  const deleteCustomPortfolio = (id: string) => {
    const updated = customPortfolios.filter(cp => cp.id !== id)
    writePortfolios(updated)
    if (activePortfolio === id) setActivePortfolio('all')
  }

  const milbCount = scopedPlayers.filter(p => (p.level ?? 'MLB') !== 'MLB').length
  const scopedPitchersCount = scopedPlayers.filter(p => p.isPitcher).length
  const flaggedDiffCount = scopedShapes.filter(s => s.rows.some(r => r.velo.flagged || r.ivb.flagged || r.hb.flagged || r.usage.flagged)).length

  const kpis: NerveHeaderKpi[] = [
    {
      key: 'players',
      group: 0,
      label: 'Tracked',
      value: String(scopedPlayers.length),
      sub: milbCount > 0 ? `${scopedPlayers.length - milbCount} MLB · ${milbCount} MiLB` : `${scopedPitchersCount} P · ${Math.max(0, scopedPlayers.length - scopedPitchersCount)} H`,
      what: `Players tracked in your active list (${activePortfolioMeta.name}) across MLB and Minor League Baseball.`,
    },
    {
      key: 'alerts',
      group: 0,
      label: 'Alerts (14d)',
      value: String(scopedAlerts.length + scopedCockpit.flags.length),
      sub: `${rules?.count ?? 0} active rules`,
      tone: scopedAlerts.length > 0 ? 'orange' : 'ink',
      what: 'Fired Watch Rules over the last 14 days combined with process-vs-results and roster flags.',
    },
    {
      key: 'diffs',
      group: 0,
      label: 'Outing diffs',
      value: String(flaggedDiffCount),
      sub: `${scopedShapes.length} outings logged`,
      tone: flaggedDiffCount > 0 ? 'orange' : 'ink',
      what: 'Tracked pitchers whose latest appearance showed a flagged velocity, IVB, HB, or pitch-usage shift vs season baseline.',
    },
    {
      key: 'wire',
      group: 0,
      label: 'IL & call-ups',
      value: String(feed.length),
      sub: '30-day wire',
      what: 'Real MLB and affiliate transactions over the last 30 days for your tracked players and followed clubs.',
    },
    {
      key: 'ovr',
      group: 1,
      label: 'Squad OVR',
      value: scopedCockpit.gauges.rating != null ? String(scopedCockpit.gauges.rating) : '-',
      sub: scopedCockpit.gauges.rated > 0 ? `${scopedCockpit.gauges.rated} MLB rated` : 'Needs sample',
      tone: scopedCockpit.gauges.rating != null && scopedCockpit.gauges.rating >= 70 ? 'blue' : 'ink',
      what: 'Average MLB Statcast percentile across qualified players in this list.',
    },
    {
      key: 'up',
      group: 1,
      label: 'Heating up',
      value: String(scopedCockpit.gauges.heating),
      sub: `${scopedCockpit.gauges.cooling} cooling`,
      tone: scopedCockpit.gauges.heating > 0 ? 'good' : 'ink',
      what: 'Tracked players showing verified upward momentum in Cloud SQL player_form_signals.',
    },
    {
      key: 'studios',
      group: 1,
      label: 'Pitch studios',
      value: String(Math.max(scopedStudios.length, scopedShapes.length)),
      sub: '13-zone ready',
      what: 'Tracked pitchers with shared 13-zone ZoneGrid heat maps and Statcast pitch-shape baselines.',
    },
    {
      key: 'saved',
      group: 1,
      label: 'Saved work',
      value: String(savedCharts.length + initialNotes.length),
      sub: `${savedCharts.length} charts · ${initialNotes.length} notes`,
      what: 'Saved Lab trend charts and scouting notes stored in Cloud SQL.',
    },
  ]

  const followSummary = `${activePortfolioMeta.name} · ${scopedPlayers.length} ${scopedPlayers.length === 1 ? 'player' : 'players'} · ${teams.length} ${teams.length === 1 ? 'club' : 'clubs'}`

  const show = (target: StudioView) => {
    if (studioView === 'all') return true
    if (target === 'research' && studioView === 'gm') return true
    if (target === 'farm' && studioView === 'cards') return true
    return studioView === target
  }

  return (
    <MotionConfig reducedMotion="user">
      <div className="mn-wrap mo-page">
        <style>{NERVE_CSS + OVERVIEW_CSS}</style>

        {/* Top Command Header (2px club/orange border + live Quick Track search + paired orange/blue KPI strip) */}
        <MeNerveHeader
          name={name}
          initials={initials}
          isPro={isPro}
          statsSeason={statsSeason}
          inSeason={inSeason}
          primaryClub={primaryClub}
          followSummary={followSummary}
          nextLine={nextLine}
          pickHref={pickHref}
          kpis={kpis}
          followedIds={allFollowedIds}
          onOpenAlerts={() => openView('alerts')}
          onOpenFantasy={() => openView('fantasy')}
          onOpenRoster={() => openView('roster')}
        />

        {/* Portfolio / Fantasy List Switcher */}
        <section aria-label="Player lists">
          <div className="mo-scope">
            <Seg
              label="Which players to show"
              value={activePortfolio}
              onChange={setActivePortfolio}
              items={[
                { id: 'all', label: 'All tracked', count: players.length },
                { id: 'mlb', label: 'MLB', count: players.filter(p => (p.level ?? 'MLB') === 'MLB').length },
                { id: 'milb', label: 'Minors', count: players.filter(p => (p.level ?? 'MLB') !== 'MLB').length },
                ...customPortfolios.map(cp => ({ id: cp.id, label: cp.name, count: cp.playerIds.length })),
              ]}
            />
            <div style={{ display: 'flex', gap: 16 }}>
              {customPortfolios.some(cp => cp.id === activePortfolio) && (
                <button type="button" className="mo-link" onClick={() => deleteCustomPortfolio(activePortfolio)}>
                  Delete list
                </button>
              )}
              <button type="button" className="mo-link" aria-expanded={creatingFolder} onClick={() => setCreatingFolder(v => !v)}>
                {creatingFolder ? 'Close' : '+ New custom list'}
              </button>
            </div>
          </div>

          <Fold open={creatingFolder}>
            <form
              onSubmit={saveNewPortfolio}
              style={{
                background: '#FFFFFF',
                border: `1px solid ${C.line}`,
                borderRadius: 8,
                padding: 16,
                marginBottom: 16,
                display: 'grid',
                gap: 12,
              }}
            >
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                <input
                  type="text"
                  value={newFolderName}
                  onChange={e => setNewFolderName(e.target.value)}
                  placeholder="List name, e.g. Main Dynasty Team or Waiver Watch"
                  aria-label="New list name"
                  style={{
                    flex: '1 1 240px',
                    minHeight: 44,
                    padding: '0 12px',
                    borderRadius: 8,
                    border: `1px solid ${C.lineStrong}`,
                    background: '#FFFFFF',
                    color: C.ink,
                    fontFamily: SANS,
                    fontSize: 13.5,
                    fontWeight: 700,
                  }}
                />
                <button
                  type="submit"
                  disabled={!newFolderName.trim() || newFolderIds.length === 0}
                  className="mn-btn pri"
                  style={{ minHeight: 44, fontSize: 13 }}
                >
                  Create list ({newFolderIds.length})
                </button>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {players.map(p => {
                  const on = newFolderIds.includes(p.id)
                  return (
                    <button
                      key={p.id}
                      type="button"
                      aria-pressed={on}
                      onClick={() => setNewFolderIds(prev => (prev.includes(p.id) ? prev.filter(x => x !== p.id) : [...prev, p.id]))}
                      style={{
                        minHeight: 40,
                        padding: '0 12px',
                        borderRadius: 6,
                        border: `1px solid ${on ? C.orangeBorder : C.lineStrong}`,
                        background: on ? C.orangeTint : '#FFFFFF',
                        color: on ? C.orangeText : C.body,
                        fontFamily: SANS,
                        fontSize: 12.5,
                        fontWeight: on ? 800 : 600,
                        cursor: 'pointer',
                      }}
                    >
                      {p.name}
                    </button>
                  )
                })}
              </div>
            </form>
          </Fold>
        </section>

        <div className={`mo-grid${slim ? ' slim' : ''}`} ref={grid}>
          <div className="mo-navcol">
            <MeStudioNav
              view={studioView}
              onView={openView}
              slim={slim}
              onSlim={() => setSlim(v => !v)}
              isPro={isPro}
              playerCount={scopedPlayers.length}
              ruleCount={rules?.count ?? null}
              alertCount={scopedAlerts.length + scopedCockpit.flags.length}
              milbCount={milbCount}
            />
          </div>

          <div className="mn-main">
            {emptyNode}

            {/* Saved charts & active trend alerts surfaced right on Command Overview for every signed-in user */}
            {show('command') && (savedCharts.length > 0 || (rules && rules.count > 0) || scopedAlerts.length > 0) && (
              <div className="mn-two" id="saved-charts" style={{ scrollMarginTop: 84 }}>
                <SavedCharts initial={savedCharts} />
                <section
                  aria-label="Active trend alerts and watch rules"
                  style={{ background: C.card, border: `1px solid ${C.line}`, borderRadius: 6, padding: 16, fontFamily: SANS }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8, marginBottom: 8 }}>
                    <h2 style={{ margin: 0, fontSize: 17, fontWeight: 800, color: C.ink }}>Active alerts &amp; watch rules</h2>
                    <button
                      type="button"
                      onClick={() => openView('alerts')}
                      style={{ border: 0, background: 'none', padding: 0, font: 'inherit', fontSize: 12, fontWeight: 700, color: C.blueText, cursor: 'pointer', textDecoration: 'underline' }}
                    >
                      Manage rules ({rules?.count ?? 0})
                    </button>
                  </div>
                  {scopedAlerts.length > 0 && (
                    <div style={{ display: 'grid', gap: 6, marginBottom: 10 }}>
                      {scopedAlerts.slice(0, 4).map(a => (
                        <Link
                          key={a.id}
                          href={a.href}
                          style={{
                            display: 'block',
                            padding: '8px 10px',
                            border: `1px solid ${C.blue}`,
                            borderRadius: 6,
                            background: C.blueTint,
                            textDecoration: 'none',
                          }}
                        >
                          <b style={{ display: 'block', fontSize: 13, color: C.ink }}>{a.title}</b>
                          <span style={{ fontSize: 11.5, color: C.body }}>{a.detail}</span>
                        </Link>
                      ))}
                    </div>
                  )}
                  {rules && rules.items.length > 0 ? (
                    <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
                      {rules.items.slice(0, 5).map((item, i) => (
                        <li
                          key={i}
                          style={{
                            padding: '8px 0',
                            borderTop: `1px solid ${C.line}`,
                            fontSize: 12.5,
                            color: C.body,
                            display: 'flex',
                            justifyContent: 'space-between',
                            gap: 8,
                          }}
                        >
                          <span>{item}</span>
                          <span style={{ fontSize: 11, fontWeight: 700, color: C.blueText, whiteSpace: 'nowrap' }}>Active</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p style={{ margin: 0, fontSize: 13, color: C.mute }}>
                      No rules yet. Add one from any pitcher&apos;s Trends tab or open Alerts &amp; rules.
                    </p>
                  )}
                </section>
              </div>
            )}

            {/* 1. OVERVIEW: Today's pulse + lead outing diff + quick tracked players */}
            {show('command') && (players.length > 0 || teams.length > 0) && (
              <>
                <MeOverview
                  key={activePortfolio}
                  isPro={isPro}
                  statsSeason={statsSeason}
                  players={scopedPlayers}
                  teams={teams}
                  cockpit={scopedCockpit}
                  shapes={scopedShapes}
                  lockedRows={lockedRows}
                  trends={scopedTrends}
                  watchAlerts={scopedAlerts}
                  rules={rules}
                  jumpBack={jumpBack}
                  onView={openView}
                />

                {/* Compact preview of Tracked Players Cards right below Overview so the club-colored board is visible immediately */}
                {studioView === 'command' && scopedPlayers.length > 0 && (
                  <MeTrackedPlayersBoard
                    players={scopedPlayers}
                    members={scopedCockpit.members}
                    shapes={scopedShapes}
                    trends={scopedTrends}
                    statsSeason={statsSeason}
                    isPro={isPro}
                    onQuickAlert={handleQuickAlert}
                    onOpenFantasy={() => openView('fantasy')}
                  />
                )}
              </>
            )}

            {/* 2. TRACKED PLAYERS & APPEARANCE DIFFS */}
            {show('roster') && studioView !== 'command' && (
              <MeTrackedPlayersBoard
                players={scopedPlayers}
                members={scopedCockpit.members}
                shapes={scopedShapes}
                trends={scopedTrends}
                statsSeason={statsSeason}
                isPro={isPro}
                onQuickAlert={handleQuickAlert}
                onOpenFantasy={() => openView('fantasy')}
              />
            )}

            {/* 3. ALERTS & WATCH RULES STUDIO */}
            {show('alerts') && (
              <MeAlertsStudio
                key={alertPrefill ? `prefill-${alertPrefill.id}` : 'alerts-default'}
                isPro={isPro}
                watchAlerts={scopedAlerts}
                flags={scopedCockpit.flags}
                feed={feed}
                prefillPlayer={alertPrefill}
                onClearPrefill={() => setAlertPrefill(null)}
              />
            )}

            {/* 4. MINORS, CALL-UPS & INJURIES */}
            {show('farm') && (
              <MeCallupRadar players={scopedPlayers} feed={feed} geoClusters={scopedGeo} />
            )}

            {/* 5. FANTASY TEAM IMPORT, SYNC & DESK */}
            {show('fantasy') && (
              <>
                <MeFantasyImportPanel
                  followedIds={allFollowedIds}
                  onSaveFantasyPortfolio={handleSaveFantasyPortfolio}
                />
                <MeFantasyDesk
                  players={scopedPlayers}
                  members={scopedCockpit.members}
                  trends={scopedTrends}
                  isPro={isPro}
                />
              </>
            )}

            {/* 6. PITCH MAPS & GEO */}
            {show('pitch') && (
              <>
                <MePitchShapePanel
                  shapes={scopedShapes}
                  studios={scopedStudios}
                  lockedRows={lockedRows}
                  followingPitchers={scopedPitchersCount}
                  isPro={isPro}
                />
                <MeGeoMap clusters={scopedGeo} totalPlayers={scopedPlayers.length} />
              </>
            )}

            {/* 7. GAMES & CLUBS */}
            {show('games') && (
              <MeSlateHub players={scopedPlayers} teams={teams} shapes={scopedShapes} inSeason={inSeason} statsSeason={statsSeason} pickHref={pickHref} />
            )}

            {/* 8. GM, TRADING DESK, TRENDS & NOTEBOOK */}
            {show('research') && (
              <>
                <MeToolSuiteBar players={scopedPlayers} teams={teams} isPro={isPro} />

                <MeGmFranchiseBoard
                  players={scopedPlayers}
                  teams={teams}
                  members={scopedCockpit.members}
                  trends={scopedTrends}
                  isPro={isPro}
                />

                <MeTradingDesk
                  members={scopedCockpit.members}
                  players={scopedPlayers}
                  regressionWatch={regressionWatch}
                  trends={scopedTrends}
                  pitcherStudios={scopedStudios}
                  isPro={isPro}
                />

                <div className="mn-two">
                  <MeTradeSimulator members={scopedCockpit.members} players={scopedPlayers} />
                  <section className="mn-card" aria-label="Rolling player trends">
                    <div className="mn-card-head">
                      <div>
                        <p className="mn-kick blu">Rolling curves</p>
                        <h2>Form and velocity trajectories</h2>
                      </div>
                      <Link href="/me/trends" className="mn-link" style={{ minHeight: 36 }}>
                        Full Trend Explorer →
                      </Link>
                    </div>
                    {scopedTrends.length > 0 ? (
                      <InteractiveRollingWidget trends={scopedTrends} />
                    ) : (
                      <p className="mn-subtext">
                        Rolling 7-game and 15-game curves appear once tracked players have two or more logged games in {statsSeason}.
                      </p>
                    )}
                  </section>
                </div>

                <MeSquadCardExport
                  handle={name}
                  portfolioName={activePortfolioMeta.name}
                  statsSeason={statsSeason}
                  accentColor={primaryClub?.primary_color ?? C_HEX.orange}
                  players={scopedPlayers}
                  members={scopedCockpit.members}
                  cardHoldings={initialCards}
                />

                <MeCardVault initialCards={initialCards} players={players} members={cockpit.members} />

                <MeAnalysisNotebook
                  initialNotes={initialNotes}
                  savedCharts={savedCharts}
                  players={players}
                  teams={teams}
                />
              </>
            )}
          </div>
        </div>
      </div>
    </MotionConfig>
  )
}
