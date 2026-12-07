'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import Tabs from '@/components/ui/Tabs'
import TeamTabStage from '@/components/team/TeamTabStage'
import { AffiliateLogo, TeamBottomConversionCard, TeamRailConversionCard } from '@/components/team/TeamSaasIslands'
import { Headshot } from '@/components/home/Logo'
import { labPath } from '@/lib/player-slug'
import { teamLogoUrl } from '@/lib/mlb'
import type { MilbTeam } from '@/lib/milb-teams'
import type { Team } from '@/lib/teams'
import type { MilbSeasonRecord, MinorLeaguerMeta, MinorLeaguerSeasonLine } from '@/lib/fantasy-minors'
import type { ContractYear } from '@/lib/front-office/team'
import MilbVisualLab from './MilbVisualLab'
import MilbRosterControlPanel from './MilbRosterControlPanel'

const FONT = 'var(--font-redhat), system-ui, sans-serif'
const CREAM = '#FAF8F3'
const SURFACE = '#FFFFFF'
const SAND = '#F3EFE6'
const LINE = '#E7E2D8'
const INK = '#231F1B'
const BODY = '#5B5347'
const MUTE = '#7B7266'
const ORANGE = '#FF5722'
const ORANGE_TEXT = '#C83B0E'
const ORANGE_TINT = '#FFF2EC'
const ORANGE_BORDER = '#FFD4C2'
const COOL_BLUE = '#3F7CC4'

const TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'hitters', label: 'Hitters' },
  { id: 'pitchers', label: 'Pitchers' },
  { id: 'roster', label: 'Roster & Control' },
  { id: 'recent', label: 'Recent form' },
]
const TAB_IDS = TABS.map(t => t.id)

const LEVEL_OPS_BASELINE: Record<string, number> = {
  AAA: 0.74,
  AA: 0.72,
  'High-A': 0.71,
  'Low-A': 0.7,
}

const num: React.CSSProperties = { fontVariantNumeric: 'tabular-nums' }

function isPitcher(p: MinorLeaguerMeta): boolean {
  const pos = (p.primaryPosition ?? '').toUpperCase()
  const type = (p.primaryPositionType ?? '').toLowerCase()
  return type.includes('pitcher') || ['P', 'SP', 'RP'].includes(pos)
}

function fmt3(v: number | null | undefined): string {
  if (v == null || Number.isNaN(v)) return '—'
  return v.toFixed(3).replace(/^0/, '')
}

function fmt2(v: number | null | undefined): string {
  if (v == null || Number.isNaN(v)) return '—'
  return v.toFixed(2)
}

function fmtInt(v: number | null | undefined): string {
  if (v == null || Number.isNaN(v)) return '—'
  return String(Math.round(v))
}

export default function MilbTeamWorkspace({
  team,
  parentTeam,
  siblings,
  venue,
  season,
  roster,
  seasonStats,
  recentOps,
  seasonRecord = null,
  parent40ManIds = [],
  contracts = [],
}: {
  team: MilbTeam
  parentTeam: Team | null
  siblings: MilbTeam[]
  venue: string | null
  season: number
  roster: MinorLeaguerMeta[]
  seasonStats: Record<number, MinorLeaguerSeasonLine>
  recentOps: Record<number, number>
  seasonRecord?: MilbSeasonRecord | null
  parent40ManIds?: number[]
  contracts?: ContractYear[]
}) {
  const router = useRouter()
  const [activeTab, setActiveTab] = useState<string>('overview')
  const [hitterSort, setHitterSort] = useState<'ops' | 'hr' | 'recent' | 'age'>('ops')
  const [pitcherSort, setPitcherSort] = useState<'era' | 'k' | 'whip' | 'age'>('era')
  const [query, setQuery] = useState('')

  const accentColor = parentTeam?.primary_color ?? ORANGE
  const levelBaseline = LEVEL_OPS_BASELINE[team.level] ?? 0.72

  const hitters = useMemo(() => roster.filter(p => !isPitcher(p)), [roster])
  const pitchers = useMemo(() => roster.filter(p => isPitcher(p)), [roster])

  const avgAge = useMemo(() => {
    const ages = roster.map(p => p.age).filter((a): a is number => a != null && Number.isFinite(a))
    return ages.length > 0 ? (ages.reduce((s, v) => s + v, 0) / ages.length).toFixed(1) : '—'
  }, [roster])

  const topHitters = useMemo(() => {
    return [...hitters]
      .filter(p => (seasonStats[p.playerId]?.ops ?? null) != null)
      .sort((a, b) => (seasonStats[b.playerId]?.ops ?? -1) - (seasonStats[a.playerId]?.ops ?? -1))
      .slice(0, 6)
  }, [hitters, seasonStats])

  const topPitchers = useMemo(() => {
    return [...pitchers]
      .filter(p => (seasonStats[p.playerId]?.era ?? null) != null)
      .sort((a, b) => (seasonStats[a.playerId]?.era ?? 999) - (seasonStats[b.playerId]?.era ?? 999))
      .slice(0, 6)
  }, [pitchers, seasonStats])

  const recentLeaders = useMemo(() => {
    return [...hitters]
      .map(p => ({ p, ops: recentOps[p.playerId] ?? null }))
      .filter((x): x is { p: MinorLeaguerMeta; ops: number } => x.ops != null)
      .sort((a, b) => b.ops - a.ops)
  }, [hitters, recentOps])

  const sortedHitters = useMemo(() => {
    const q = query.trim().toLowerCase()
    const list = q
      ? hitters.filter(p => p.fullName.toLowerCase().includes(q) || (p.primaryPosition ?? '').toLowerCase().includes(q))
      : hitters
    return [...list].sort((a, b) => {
      const sa = seasonStats[a.playerId]
      const sb = seasonStats[b.playerId]
      if (hitterSort === 'ops') return (sb?.ops ?? -1) - (sa?.ops ?? -1)
      if (hitterSort === 'hr') return (sb?.hr ?? -1) - (sa?.hr ?? -1)
      if (hitterSort === 'recent') return (recentOps[b.playerId] ?? -1) - (recentOps[a.playerId] ?? -1)
      return (a.age ?? 99) - (b.age ?? 99)
    })
  }, [hitters, seasonStats, recentOps, hitterSort, query])

  const sortedPitchers = useMemo(() => {
    const q = query.trim().toLowerCase()
    const list = q
      ? pitchers.filter(p => p.fullName.toLowerCase().includes(q) || (p.primaryPosition ?? '').toLowerCase().includes(q))
      : pitchers
    return [...list].sort((a, b) => {
      const sa = seasonStats[a.playerId]
      const sb = seasonStats[b.playerId]
      if (pitcherSort === 'era') return (sa?.era ?? 999) - (sb?.era ?? 999)
      if (pitcherSort === 'whip') return (sa?.whip ?? 999) - (sb?.whip ?? 999)
      if (pitcherSort === 'k') return (sb?.strikeOuts ?? -1) - (sa?.strikeOuts ?? -1)
      return (a.age ?? 99) - (b.age ?? 99)
    })
  }, [pitchers, seasonStats, pitcherSort, query])

  const parentSrc = parentTeam ? teamLogoUrl(parentTeam.id) : null

  const th: React.CSSProperties = {
    padding: '10px 10px',
    textAlign: 'right',
    fontSize: 11.5,
    fontWeight: 800,
    letterSpacing: '0.06em',
    textTransform: 'uppercase',
    color: MUTE,
    whiteSpace: 'nowrap',
  }

  const sortBtn = (on: boolean): React.CSSProperties => ({
    appearance: 'none',
    minHeight: 32,
    padding: '0 10px',
    borderRadius: 6,
    border: `1px solid ${on ? ORANGE : LINE}`,
    background: on ? ORANGE_TINT : SURFACE,
    color: on ? ORANGE_TEXT : BODY,
    fontFamily: FONT,
    fontSize: 12.5,
    fontWeight: 800,
    cursor: 'pointer',
  })

  return (
    <main className="tm-shell" id="main-content">
      <style>{`
        .tm-shell {
          max-width: 1800px;
          margin: 0 auto;
          padding: 20px 16px 88px;
          font-family: ${FONT};
          font-variant-numeric: tabular-nums;
        }
        .tm-header-card {
          background: ${SURFACE};
          border: 1px solid ${LINE};
          border-radius: 12px;
          box-shadow: 0 8px 28px rgba(92, 68, 42, 0.06);
          overflow: hidden;
        }
        .tm-header-stage { position: relative; overflow: hidden; }
        .tm-ballpark-bg {
          position: absolute;
          inset: 0;
          width: 100%;
          height: 100%;
          object-fit: cover;
          object-position: center 48%;
          pointer-events: none;
        }
        .tm-ballpark-wash {
          position: absolute;
          inset: 0;
          background: linear-gradient(95deg, rgba(250, 248, 243, 0.95) 0%, rgba(250, 248, 243, 0.86) 50%, rgba(250, 248, 243, 0.72) 100%);
          pointer-events: none;
        }
        .tm-header-top {
          position: relative;
          z-index: 1;
          padding: 24px 20px 22px;
          display: flex;
          flex-direction: column;
          gap: 20px;
        }
        .tm-id-row {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          justify-content: space-between;
          gap: 16px 24px;
        }
        .tm-kpi-strip {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 10px;
        }
        .tm-kpi-tile {
          background: rgba(255, 255, 255, 0.91);
          backdrop-filter: blur(6px);
          border: 1px solid rgba(231, 226, 216, 0.95);
          border-radius: 8px;
          padding: 11px 14px;
        }
        .tm-header-tabs {
          padding: 0 20px;
          border-top: 1px solid ${LINE};
          background: ${SURFACE};
        }
        .tm-header-tabs .x9-tabs {
          background: ${SURFACE};
          border-bottom: 0;
        }
        .tm-desk {
          margin-top: 22px;
          display: grid;
          grid-template-columns: minmax(0, 1fr);
          gap: 22px;
          align-items: start;
        }
        .tm-main { display: grid; grid-template-columns: minmax(0, 1fr); gap: 22px; min-width: 0; }
        .tm-rail { display: grid; grid-template-columns: minmax(0, 1fr); gap: 18px; min-width: 0; }
        .tm-panel {
          background: ${SURFACE};
          border: 1px solid ${LINE};
          border-radius: 12px;
          padding: 22px;
          box-shadow: 0 8px 26px rgba(92, 68, 42, 0.045);
          min-width: 0;
          max-width: 100%;
          box-sizing: border-box;
        }
        .tm-two { display: grid; grid-template-columns: minmax(0, 1fr); gap: 20px; }
        .tm-leader-card {
          background: ${SURFACE};
          border: 1px solid ${LINE};
          border-radius: 12px;
          box-shadow: 0 8px 24px rgba(92, 68, 42, 0.04);
          overflow: hidden;
          min-width: 0;
        }
        .tm-leader-head {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          padding: 14px 18px;
          background: ${CREAM};
          border-bottom: 1px solid ${LINE};
        }
        .tm-lab-pill {
          display: inline-flex;
          align-items: center;
          padding: 4px 9px;
          border-radius: 6px;
          background: ${ORANGE_TINT};
          color: ${ORANGE_TEXT};
          font-size: 12px;
          font-weight: 800;
          text-decoration: none;
          white-space: nowrap;
          transition: background-color 140ms cubic-bezier(0.23, 1, 0.32, 1), color 140ms cubic-bezier(0.23, 1, 0.32, 1);
        }
        .tm-aff-link {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          padding: 11px 13px;
          border-radius: 10px;
          background: ${CREAM};
          border: 1px solid ${LINE};
          text-decoration: none;
          color: ${INK};
          transition: border-color 150ms cubic-bezier(0.23, 1, 0.32, 1), transform 150ms cubic-bezier(0.23, 1, 0.32, 1);
        }
        .tm-parent-btn {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          min-height: 40px;
          padding: 0 14px;
          border-radius: 6px;
          background: ${SURFACE};
          border: 1px solid ${LINE};
          color: ${INK};
          font-size: 13.5px;
          font-weight: 800;
          text-decoration: none;
          transition: border-color 150ms cubic-bezier(0.23, 1, 0.32, 1), color 150ms cubic-bezier(0.23, 1, 0.32, 1);
        }
        @media (hover: hover) and (pointer: fine) {
          .tm-lab-pill:hover { background: ${ORANGE}; color: #FFFFFF; }
          .tm-aff-link:hover { border-color: ${ORANGE}; transform: translateY(-1px); }
          .tm-parent-btn:hover { border-color: ${ORANGE}; color: ${ORANGE_TEXT}; }
        }
        @media (min-width: 640px) {
          .tm-shell { padding: 24px 24px 90px; }
          .tm-header-top { padding: 28px 28px 24px; }
          .tm-header-tabs { padding: 0 28px; }
          .tm-kpi-strip { grid-template-columns: repeat(3, minmax(0, 1fr)); }
        }
        @media (min-width: 1024px) {
          .tm-shell { padding: 24px 32px 96px; }
          .tm-kpi-strip { grid-template-columns: repeat(5, minmax(0, 1fr)); }
          .tm-two { grid-template-columns: repeat(2, minmax(0, 1fr)); }
        }
        @media (min-width: 1180px) {
          .tm-desk { grid-template-columns: minmax(0, 1fr) 370px; gap: 24px; }
          .tm-rail { position: sticky; top: 76px; }
        }
      `}</style>

      {/* CLUB COMMAND HEADER */}
      <header className="tm-header-card">
        <div style={{ height: 5, background: accentColor }} aria-hidden="true" />
        <div className="tm-header-stage">
          {parentTeam && (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`/images/ballparks/${parentTeam.slug}.jpg`}
                alt=""
                aria-hidden="true"
                className="tm-ballpark-bg"
              />
              <div className="tm-ballpark-wash" aria-hidden="true" />
            </>
          )}

          <div className="tm-header-top">
            <div className="tm-id-row">
              <div style={{ display: 'flex', alignItems: 'center', gap: 16, minWidth: 0 }}>
                <div
                  style={{
                    width: 64,
                    height: 64,
                    borderRadius: '50%',
                    background: SURFACE,
                    border: `1px solid ${LINE}`,
                    boxShadow: '0 4px 14px rgba(35, 31, 27, 0.08)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    padding: 8,
                    flexShrink: 0,
                  }}
                >
                  <AffiliateLogo id={team.id} abbrev={team.abbrev} name={team.name} />
                </div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <span style={{ fontSize: 12, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: ORANGE_TEXT }}>
                      {team.level} · {team.league} · {season}
                    </span>
                    {parentTeam && (
                      <span style={{ fontSize: 12.5, fontWeight: 700, color: BODY }}>
                        · {parentTeam.name} affiliate
                      </span>
                    )}
                  </div>
                  <h1
                    style={{
                      margin: '3px 0 0',
                      fontSize: 'clamp(28px, 3.2vw, 44px)',
                      fontWeight: 800,
                      letterSpacing: '-0.025em',
                      lineHeight: 1.05,
                      color: INK,
                    }}
                  >
                    {team.name}
                  </h1>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                {siblings.length > 1 && (
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                    <span style={{ fontSize: 11.5, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: MUTE }}>
                      Affiliate
                    </span>
                    <select
                      aria-label="Switch organization affiliate"
                      value={team.slug}
                      onChange={e => router.push(`/milb/teams/${e.target.value}`)}
                      style={{
                        minHeight: 40,
                        padding: '0 12px',
                        borderRadius: 6,
                        border: `1px solid ${LINE}`,
                        background: SURFACE,
                        color: INK,
                        fontFamily: FONT,
                        fontSize: 13.5,
                        fontWeight: 800,
                        cursor: 'pointer',
                      }}
                    >
                      {siblings.map(s => (
                        <option key={s.id} value={s.slug}>
                          {s.level} — {s.name}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                {parentTeam && (
                  <Link href={`/mlb/teams/${parentTeam.slug}`} className="tm-parent-btn">
                    {parentSrc && (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img src={parentSrc} alt="" width={18} height={18} style={{ width: 18, height: 18, objectFit: 'contain' }} />
                    )}
                    <span>{parentTeam.short} MLB →</span>
                  </Link>
                )}
              </div>
            </div>

            {/* 5-tile horizontal KPI strip */}
            <div className="tm-kpi-strip" style={num}>
              <div className="tm-kpi-tile">
                <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase', color: MUTE }}>
                  {seasonRecord ? `${team.level} Record` : 'Level'}
                </div>
                <div style={{ fontSize: 24, fontWeight: 800, color: ORANGE_TEXT, marginTop: 2 }}>
                  {seasonRecord ? `${seasonRecord.w}–${seasonRecord.l}` : team.level}
                </div>
                <div style={{ fontSize: 12, color: MUTE }}>
                  {seasonRecord
                    ? `${seasonRecord.diff > 0 ? '+' : ''}${seasonRecord.diff} RD · L10 ${seasonRecord.lastTen}`
                    : team.league}
                </div>
              </div>

              <div className="tm-kpi-tile">
                <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase', color: MUTE }}>Active Roster</div>
                <div style={{ fontSize: 24, fontWeight: 800, color: INK, marginTop: 2 }}>{roster.length}</div>
                <div style={{ fontSize: 12, color: MUTE }}>{hitters.length} hitters · {pitchers.length} pitchers</div>
              </div>

              <div className="tm-kpi-tile">
                <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase', color: MUTE }}>Average Age</div>
                <div style={{ fontSize: 24, fontWeight: 800, color: INK, marginTop: 2 }}>{avgAge}</div>
                <div style={{ fontSize: 12, color: MUTE }}>Full roster median window</div>
              </div>

              <div className="tm-kpi-tile">
                <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase', color: MUTE }}>L14 OPS Leader</div>
                <div style={{ fontSize: 24, fontWeight: 800, color: INK, marginTop: 2 }}>
                  {recentLeaders[0] ? fmt3(recentLeaders[0].ops) : '—'}
                </div>
                <div style={{ fontSize: 12, color: MUTE, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {recentLeaders[0] ? recentLeaders[0].p.fullName : 'Last 14 days'}
                </div>
              </div>

              <div className="tm-kpi-tile">
                <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase', color: MUTE }}>Home Park</div>
                <div style={{ fontSize: 17, fontWeight: 800, color: INK, marginTop: 5, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {venue ?? team.location}
                </div>
                <div style={{ fontSize: 12, color: MUTE }}>{team.location}</div>
              </div>
            </div>
          </div>
        </div>

        <div className="tm-header-tabs">
          <Tabs
            label="Minor league team sections"
            tabs={TABS}
            value={activeTab}
            onChange={setActiveTab}
            urlSync={false}
            sticky={false}
          />
        </div>
      </header>

      {/* WORKSPACE BODY WITH SIMULTANEOUS DIRECTIONAL SLIDE */}
      <TeamTabStage activeTab={activeTab} tabOrder={TAB_IDS}>
        {activeTab === 'overview' && (
          <div className="tm-desk">
            <div className="tm-main">
              {/* Compact 4-tab MiLB Visual Lab (Season Curve · Hitter Approach · SP vs Bullpen · Roster & Steals) */}
              <section className="tm-panel" aria-label="Affiliate visual analytics">
                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', gap: '4px 12px', marginBottom: 12 }}>
                  <div>
                    <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: ORANGE_TEXT }}>
                      Affiliate visual lab · {team.level}
                    </div>
                    <h2 style={{ margin: '2px 0 0', fontSize: 19, fontWeight: 800, letterSpacing: '-0.02em', color: INK }}>
                      {team.name} — Season, approach, staff &amp; roster
                    </h2>
                  </div>
                  <span style={{ fontSize: 12, color: MUTE }}>4 diagnostics in one switcher</span>
                </div>
                <MilbVisualLab
                  level={team.level}
                  roster={roster}
                  seasonStats={seasonStats}
                  seasonRecord={seasonRecord}
                />
              </section>

              {/* Batting & Pitching Leaders */}
              <section className="tm-two" aria-label="Affiliate leaders">
                <div className="tm-leader-card">
                  <div className="tm-leader-head">
                    <div>
                      <h2 style={{ margin: 0, fontSize: 17, fontWeight: 800, color: INK }}>Batting leaders</h2>
                      <div style={{ fontSize: 12, color: MUTE }}>Ranked by {season} OPS</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab('hitters')}
                      style={{ background: 'none', border: 0, padding: 0, cursor: 'pointer', fontFamily: FONT, fontSize: 13, fontWeight: 800, color: ORANGE_TEXT }}
                    >
                      All hitters →
                    </button>
                  </div>
                  {topHitters.length === 0 ? (
                    <div style={{ padding: 18, fontSize: 13.5, color: MUTE }}>No season batting lines recorded yet.</div>
                  ) : (
                    <div style={{ overflowX: 'auto' }}>
                      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14, ...num }}>
                        <thead>
                          <tr style={{ borderBottom: `1px solid ${LINE}` }}>
                            <th style={{ ...th, textAlign: 'left', paddingLeft: 18 }}>Player</th>
                            <th style={th}>OPS</th>
                            <th style={th}>HR</th>
                            <th style={th}>Age</th>
                            <th style={{ ...th, paddingRight: 18 }}>Lab</th>
                          </tr>
                        </thead>
                        <tbody>
                          {topHitters.map(p => {
                            const s = seasonStats[p.playerId]
                            return (
                              <tr key={p.playerId} style={{ borderTop: `1px solid ${LINE}` }}>
                                <td style={{ padding: '10px 10px 10px 18px', whiteSpace: 'nowrap' }}>
                                  <Link href={labPath('batting', p.playerId, p.fullName)} style={{ display: 'inline-flex', alignItems: 'center', gap: 10, color: INK, textDecoration: 'none', fontWeight: 700 }}>
                                    <Headshot id={p.playerId} name={p.fullName} size={34} />
                                    <span>
                                      {p.fullName}
                                      {p.primaryPosition && <span style={{ marginLeft: 6, fontSize: 11.5, fontWeight: 700, color: MUTE }}>{p.primaryPosition}</span>}
                                    </span>
                                  </Link>
                                </td>
                                <td style={{ padding: '10px', textAlign: 'right', fontWeight: 800, color: INK }}>{fmt3(s?.ops)}</td>
                                <td style={{ padding: '10px', textAlign: 'right', color: BODY }}>{fmtInt(s?.hr)}</td>
                                <td style={{ padding: '10px', textAlign: 'right', color: MUTE }}>{p.age ?? '—'}</td>
                                <td style={{ padding: '10px 18px 10px 10px', textAlign: 'right' }}>
                                  <Link href={labPath('batting', p.playerId, p.fullName)} className="tm-lab-pill">Lab →</Link>
                                </td>
                              </tr>
                            )
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                <div className="tm-leader-card">
                  <div className="tm-leader-head">
                    <div>
                      <h2 style={{ margin: 0, fontSize: 17, fontWeight: 800, color: INK }}>Pitching leaders</h2>
                      <div style={{ fontSize: 12, color: MUTE }}>Ranked by {season} ERA</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab('pitchers')}
                      style={{ background: 'none', border: 0, padding: 0, cursor: 'pointer', fontFamily: FONT, fontSize: 13, fontWeight: 800, color: ORANGE_TEXT }}
                    >
                      All pitchers →
                    </button>
                  </div>
                  {topPitchers.length === 0 ? (
                    <div style={{ padding: 18, fontSize: 13.5, color: MUTE }}>No season pitching lines recorded yet.</div>
                  ) : (
                    <div style={{ overflowX: 'auto' }}>
                      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14, ...num }}>
                        <thead>
                          <tr style={{ borderBottom: `1px solid ${LINE}` }}>
                            <th style={{ ...th, textAlign: 'left', paddingLeft: 18 }}>Player</th>
                            <th style={th}>ERA</th>
                            <th style={th}>K</th>
                            <th style={th}>IP</th>
                            <th style={{ ...th, paddingRight: 18 }}>Lab</th>
                          </tr>
                        </thead>
                        <tbody>
                          {topPitchers.map(p => {
                            const s = seasonStats[p.playerId]
                            return (
                              <tr key={p.playerId} style={{ borderTop: `1px solid ${LINE}` }}>
                                <td style={{ padding: '10px 10px 10px 18px', whiteSpace: 'nowrap' }}>
                                  <Link href={labPath('pitching', p.playerId, p.fullName)} style={{ display: 'inline-flex', alignItems: 'center', gap: 10, color: INK, textDecoration: 'none', fontWeight: 700 }}>
                                    <Headshot id={p.playerId} name={p.fullName} size={34} />
                                    <span>
                                      {p.fullName}
                                      {p.throws && <span style={{ marginLeft: 6, fontSize: 11.5, fontWeight: 700, color: MUTE }}>{p.throws}HP</span>}
                                    </span>
                                  </Link>
                                </td>
                                <td style={{ padding: '10px', textAlign: 'right', fontWeight: 800, color: INK }}>{fmt2(s?.era)}</td>
                                <td style={{ padding: '10px', textAlign: 'right', color: BODY }}>{fmtInt(s?.strikeOuts)}</td>
                                <td style={{ padding: '10px', textAlign: 'right', color: MUTE }}>{s?.inningsPitched ?? '—'}</td>
                                <td style={{ padding: '10px 18px 10px 10px', textAlign: 'right' }}>
                                  <Link href={labPath('pitching', p.playerId, p.fullName)} className="tm-lab-pill">Lab →</Link>
                                </td>
                              </tr>
                            )
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </section>

              {/* Hot Bats snapshot */}
              {recentLeaders.length > 0 && (
                <section className="tm-panel" aria-label="Last 14 days form">
                  <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
                    <div>
                      <div style={{ fontSize: 11.5, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: ORANGE_TEXT }}>
                        Last 14 days · {team.level} baseline {fmt3(levelBaseline)} OPS
                      </div>
                      <h2 style={{ margin: '4px 0 0', fontSize: 20, fontWeight: 800, color: INK }}>Hottest bats on the roster</h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab('recent')}
                      style={{ background: 'none', border: 0, padding: 0, cursor: 'pointer', fontFamily: FONT, fontSize: 13, fontWeight: 800, color: ORANGE_TEXT }}
                    >
                      Full recent form →
                    </button>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 12, marginTop: 14 }}>
                    {recentLeaders.slice(0, 6).map(({ p, ops }) => {
                      const delta = ops - levelBaseline
                      return (
                        <Link
                          key={p.playerId}
                          href={labPath('batting', p.playerId, p.fullName)}
                          className="tm-aff-link"
                          style={{ alignItems: 'center' }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                            <Headshot id={p.playerId} name={p.fullName} size={40} />
                            <div style={{ minWidth: 0 }}>
                              <div style={{ fontSize: 14, fontWeight: 800, color: INK, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                {p.fullName}
                              </div>
                              <div style={{ fontSize: 12, color: MUTE }}>
                                {[p.primaryPosition, p.age ? `Age ${p.age}` : null].filter(Boolean).join(' · ')}
                              </div>
                            </div>
                          </div>
                          <div style={{ textAlign: 'right', flexShrink: 0, ...num }}>
                            <div style={{ fontSize: 16, fontWeight: 800, color: delta > 0.1 ? ORANGE_TEXT : INK }}>{fmt3(ops)}</div>
                            <div style={{ fontSize: 11, fontWeight: 700, color: delta >= 0 ? ORANGE_TEXT : COOL_BLUE }}>
                              {delta >= 0 ? '+' : ''}{Math.round(delta * 1000)} pts
                            </div>
                          </div>
                        </Link>
                      )
                    })}
                  </div>
                </section>
              )}
            </div>

            {/* RIGHT RAIL */}
            <aside className="tm-rail" aria-label="Organization sidebar">
              <TeamRailConversionCard teamName={team.name} teamShort={team.shortName} />

              {/* Organization Affiliates */}
              <section className="tm-panel" aria-label="Organization farm system">
                <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 10 }}>
                  <h2 style={{ margin: 0, fontSize: 16.5, fontWeight: 800, color: INK }}>
                    {parentTeam ? `${parentTeam.short} farm system` : 'Organization'}
                  </h2>
                  {parentTeam && (
                    <Link href={`/mlb/teams/${parentTeam.slug}`} style={{ fontSize: 12.5, fontWeight: 800, color: ORANGE_TEXT, textDecoration: 'none' }}>
                      MLB club →
                    </Link>
                  )}
                </div>

                <div style={{ display: 'grid', gap: 8, marginTop: 14 }}>
                  {siblings.map(aff => {
                    const isCurrent = aff.id === team.id
                    return (
                      <Link
                        key={aff.id}
                        href={`/milb/teams/${aff.slug}`}
                        className="tm-aff-link"
                        style={isCurrent ? { background: ORANGE_TINT, borderColor: ORANGE_BORDER } : undefined}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                          <AffiliateLogo id={aff.id} abbrev={aff.abbrev} name={aff.name} />
                          <div style={{ minWidth: 0 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                              <span style={{ fontSize: 13.5, fontWeight: 800, color: isCurrent ? ORANGE_TEXT : INK }}>
                                {aff.name}
                              </span>
                              <span style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase', padding: '1px 5px', borderRadius: 4, background: SURFACE, border: `1px solid ${LINE}`, color: BODY }}>
                                {aff.level}
                              </span>
                            </div>
                            <div style={{ fontSize: 12, color: MUTE }}>{aff.league}</div>
                          </div>
                        </div>
                        <span style={{ fontSize: 12.5, fontWeight: 800, color: isCurrent ? ORANGE_TEXT : MUTE, flexShrink: 0 }}>
                          {isCurrent ? 'Viewing' : 'Open →'}
                        </span>
                      </Link>
                    )
                  })}
                </div>
              </section>
            </aside>
          </div>
        )}

        {activeTab === 'hitters' && (
          <section className="tm-panel" style={{ marginTop: 22 }} aria-label="Full hitters roster">
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 16 }}>
              <div>
                <h2 style={{ margin: 0, fontSize: 20, fontWeight: 800, color: INK }}>{team.name} hitters ({sortedHitters.length})</h2>
                <div style={{ fontSize: 12.5, color: MUTE }}>Click any hitter to open their Batting Lab</div>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
                <input
                  type="search"
                  value={query}
                  onChange={e => setQuery(e.target.value)}
                  placeholder="Filter player or pos…"
                  style={{ minHeight: 34, padding: '0 10px', borderRadius: 6, border: `1px solid ${LINE}`, background: CREAM, fontFamily: FONT, fontSize: 13, color: INK }}
                />
                <button type="button" style={sortBtn(hitterSort === 'ops')} onClick={() => setHitterSort('ops')}>OPS</button>
                <button type="button" style={sortBtn(hitterSort === 'hr')} onClick={() => setHitterSort('hr')}>HR</button>
                <button type="button" style={sortBtn(hitterSort === 'recent')} onClick={() => setHitterSort('recent')}>L14 OPS</button>
                <button type="button" style={sortBtn(hitterSort === 'age')} onClick={() => setHitterSort('age')}>Youngest</button>
              </div>
            </div>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14, ...num }}>
                <thead>
                  <tr style={{ borderBottom: `1px solid ${LINE}` }}>
                    <th style={{ ...th, textAlign: 'left', paddingLeft: 12 }}>Player</th>
                    <th style={th}>Pos</th>
                    <th style={th}>Age</th>
                    <th style={th}>B/T</th>
                    <th style={th}>AVG</th>
                    <th style={th}>OPS</th>
                    <th style={th}>HR</th>
                    <th style={th}>RBI</th>
                    <th style={th}>SB</th>
                    <th style={th}>AB</th>
                    <th style={th}>L14 OPS</th>
                    <th style={{ ...th, paddingRight: 12 }}>Lab</th>
                  </tr>
                </thead>
                <tbody>
                  {sortedHitters.map(p => {
                    const s = seasonStats[p.playerId]
                    const l14 = recentOps[p.playerId]
                    return (
                      <tr key={p.playerId} style={{ borderTop: `1px solid ${LINE}` }}>
                        <td style={{ padding: '10px 10px 10px 12px', whiteSpace: 'nowrap' }}>
                          <Link href={labPath('batting', p.playerId, p.fullName)} style={{ display: 'inline-flex', alignItems: 'center', gap: 10, color: INK, textDecoration: 'none', fontWeight: 700 }}>
                            <Headshot id={p.playerId} name={p.fullName} size={34} />
                            <span>{p.fullName}</span>
                          </Link>
                        </td>
                        <td style={{ padding: 10, textAlign: 'right', color: MUTE }}>{p.primaryPosition ?? '—'}</td>
                        <td style={{ padding: 10, textAlign: 'right', color: BODY }}>{p.age ?? '—'}</td>
                        <td style={{ padding: 10, textAlign: 'right', color: MUTE }}>{p.bats && p.throws ? `${p.bats}/${p.throws}` : '—'}</td>
                        <td style={{ padding: 10, textAlign: 'right', color: BODY }}>{fmt3(s?.avg)}</td>
                        <td style={{ padding: 10, textAlign: 'right', fontWeight: 800, color: INK }}>{fmt3(s?.ops)}</td>
                        <td style={{ padding: 10, textAlign: 'right', color: BODY }}>{fmtInt(s?.hr)}</td>
                        <td style={{ padding: 10, textAlign: 'right', color: BODY }}>{fmtInt(s?.rbi)}</td>
                        <td style={{ padding: 10, textAlign: 'right', color: BODY }}>{fmtInt(s?.sb)}</td>
                        <td style={{ padding: 10, textAlign: 'right', color: MUTE }}>{fmtInt(s?.atBats)}</td>
                        <td style={{ padding: 10, textAlign: 'right', fontWeight: 700, color: l14 != null && l14 > levelBaseline + 0.12 ? ORANGE_TEXT : BODY }}>{fmt3(l14)}</td>
                        <td style={{ padding: '10px 12px 10px 10px', textAlign: 'right' }}>
                          <Link href={labPath('batting', p.playerId, p.fullName)} className="tm-lab-pill">Lab →</Link>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            <TeamBottomConversionCard teamName={team.name} teamShort={team.shortName} />
          </section>
        )}

        {activeTab === 'pitchers' && (
          <section className="tm-panel" style={{ marginTop: 22 }} aria-label="Full pitchers roster">
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 16 }}>
              <div>
                <h2 style={{ margin: 0, fontSize: 20, fontWeight: 800, color: INK }}>{team.name} pitchers ({sortedPitchers.length})</h2>
                <div style={{ fontSize: 12.5, color: MUTE }}>Click any arm to open their Pitching Lab</div>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
                <input
                  type="search"
                  value={query}
                  onChange={e => setQuery(e.target.value)}
                  placeholder="Filter pitcher…"
                  style={{ minHeight: 34, padding: '0 10px', borderRadius: 6, border: `1px solid ${LINE}`, background: CREAM, fontFamily: FONT, fontSize: 13, color: INK }}
                />
                <button type="button" style={sortBtn(pitcherSort === 'era')} onClick={() => setPitcherSort('era')}>ERA</button>
                <button type="button" style={sortBtn(pitcherSort === 'k')} onClick={() => setPitcherSort('k')}>Strikeouts</button>
                <button type="button" style={sortBtn(pitcherSort === 'whip')} onClick={() => setPitcherSort('whip')}>WHIP</button>
                <button type="button" style={sortBtn(pitcherSort === 'age')} onClick={() => setPitcherSort('age')}>Youngest</button>
              </div>
            </div>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14, ...num }}>
                <thead>
                  <tr style={{ borderBottom: `1px solid ${LINE}` }}>
                    <th style={{ ...th, textAlign: 'left', paddingLeft: 12 }}>Player</th>
                    <th style={th}>Role</th>
                    <th style={th}>Throws</th>
                    <th style={th}>Age</th>
                    <th style={th}>ERA</th>
                    <th style={th}>WHIP</th>
                    <th style={th}>K</th>
                    <th style={th}>IP</th>
                    <th style={{ ...th, paddingRight: 12 }}>Lab</th>
                  </tr>
                </thead>
                <tbody>
                  {sortedPitchers.map(p => {
                    const s = seasonStats[p.playerId]
                    return (
                      <tr key={p.playerId} style={{ borderTop: `1px solid ${LINE}` }}>
                        <td style={{ padding: '10px 10px 10px 12px', whiteSpace: 'nowrap' }}>
                          <Link href={labPath('pitching', p.playerId, p.fullName)} style={{ display: 'inline-flex', alignItems: 'center', gap: 10, color: INK, textDecoration: 'none', fontWeight: 700 }}>
                            <Headshot id={p.playerId} name={p.fullName} size={34} />
                            <span>{p.fullName}</span>
                          </Link>
                        </td>
                        <td style={{ padding: 10, textAlign: 'right', color: MUTE }}>{p.primaryPosition ?? 'P'}</td>
                        <td style={{ padding: 10, textAlign: 'right', color: MUTE }}>{p.throws ? `${p.throws}HP` : '—'}</td>
                        <td style={{ padding: 10, textAlign: 'right', color: BODY }}>{p.age ?? '—'}</td>
                        <td style={{ padding: 10, textAlign: 'right', fontWeight: 800, color: INK }}>{fmt2(s?.era)}</td>
                        <td style={{ padding: 10, textAlign: 'right', color: BODY }}>{fmt2(s?.whip)}</td>
                        <td style={{ padding: 10, textAlign: 'right', color: BODY }}>{fmtInt(s?.strikeOuts)}</td>
                        <td style={{ padding: 10, textAlign: 'right', color: MUTE }}>{s?.inningsPitched ?? '—'}</td>
                        <td style={{ padding: '10px 12px 10px 10px', textAlign: 'right' }}>
                          <Link href={labPath('pitching', p.playerId, p.fullName)} className="tm-lab-pill">Lab →</Link>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            <TeamBottomConversionCard teamName={team.name} teamShort={team.shortName} />
          </section>
        )}

        {activeTab === 'roster' && (
          <div style={{ marginTop: 22 }}>
            <MilbRosterControlPanel
              teamName={team.name}
              parentShort={parentTeam?.short ?? null}
              level={team.level}
              season={season}
              roster={roster}
              parent40ManIds={parent40ManIds}
              contracts={contracts}
            />
          </div>
        )}

        {activeTab === 'recent' && (
          <section className="tm-panel" style={{ marginTop: 22 }} aria-label="Last 14 days hitter form">
            <h2 style={{ margin: 0, fontSize: 20, fontWeight: 800, color: INK }}>Last 14 days OPS vs {team.level} baseline ({fmt3(levelBaseline)})</h2>
            <p style={{ margin: '4px 0 18px', fontSize: 13.5, color: MUTE }}>
              Measured directly from recent game logs at {team.level}. Orange badges mark hitters running more than 120 points above level average.
            </p>
            {recentLeaders.length === 0 ? (
              <div style={{ fontSize: 14, color: MUTE }}>No recent 14-day batting logs recorded yet.</div>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 12 }}>
                {recentLeaders.map(({ p, ops }) => {
                  const s = seasonStats[p.playerId]
                  const delta = ops - levelBaseline
                  const badgeBg = delta > 0.12 ? ORANGE_TINT : delta < -0.12 ? '#EEF4FB' : SAND
                  const badgeFg = delta > 0.12 ? ORANGE_TEXT : delta < -0.12 ? COOL_BLUE : BODY
                  return (
                    <Link key={p.playerId} href={labPath('batting', p.playerId, p.fullName)} className="tm-aff-link">
                      <div style={{ display: 'flex', alignItems: 'center', gap: 11, minWidth: 0 }}>
                        <Headshot id={p.playerId} name={p.fullName} size={42} />
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontSize: 14.5, fontWeight: 800, color: INK, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.fullName}</div>
                          <div style={{ fontSize: 12, color: MUTE }}>
                            {[p.primaryPosition, p.age ? `Age ${p.age}` : null, s?.ops != null ? `Season ${fmt3(s.ops)}` : null].filter(Boolean).join(' · ')}
                          </div>
                        </div>
                      </div>
                      <span style={{ padding: '4px 8px', borderRadius: 6, background: badgeBg, color: badgeFg, fontSize: 13.5, fontWeight: 800, flexShrink: 0, ...num }}>
                        {fmt3(ops)}
                      </span>
                    </Link>
                  )
                })}
              </div>
            )}
            <TeamBottomConversionCard teamName={team.name} teamShort={team.shortName} />
          </section>
        )}
      </TeamTabStage>
    </main>
  )
}
