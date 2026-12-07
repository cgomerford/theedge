'use client'

// src/components/milb/MilbRosterControlPanel.tsx
//
// Full Roster, 40-Man Membership, Draft/MLB Experience & Contract Control view
// for Minor League affiliate pages (/milb/teams/[slug]). Mirrors the MLB Roster
// tab's compact switcher architecture (zero scroll wall):
//   1. 40-Man & Control  — Parent 40-man roster spots, MLB-experienced players,
//                          verified x9lab-db multi-year/option timelines, draft year
//   2. L/R, Age & Origin — Hitters (R/L/S) & Pitchers (RHP/LHP) pills, Age-for-level
//                          histogram, and Birth Country bars
//   3. Full Directory    — Filterable roster table (All / 40-Man / MLB Exp / Lefties / U23)

import { useState } from 'react'
import Link from 'next/link'
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { playerPath } from '@/lib/player-slug'
import type { MinorLeaguerMeta } from '@/lib/fantasy-minors'
import type { ContractYear } from '@/lib/front-office/team'
import { C, SANS, DISPLAY } from '@/components/team/ui'

type SubView = 'control' | 'splits' | 'directory'
type DirFilter = 'all' | '40man' | 'mlb' | 'lefties' | 'u23'

const NAVY = '#0D3B66'
const COOL_BLUE = '#3F7CC4'

const LEVEL_AVG_AGE: Record<string, number> = {
  AAA: 25.5,
  AA: 23.5,
  'High-A': 22.0,
  'Low-A': 20.5,
}

function isPitcherRole(p: MinorLeaguerMeta): boolean {
  const pos = (p.primaryPosition ?? '').toUpperCase()
  const type = (p.primaryPositionType ?? '').toLowerCase()
  return type.includes('pitcher') || ['P', 'SP', 'RP'].includes(pos)
}

function fmtOpt(opt: string | null): string {
  if (!opt) return 'OPT'
  const o = opt.toLowerCase()
  if (o.includes('club')) return 'CLUB'
  if (o.includes('player')) return 'PLR'
  if (o.includes('mutual')) return 'MUT'
  if (o.includes('vest')) return 'VEST'
  return 'OPT'
}

export default function MilbRosterControlPanel({
  teamName,
  parentShort,
  level,
  season,
  roster,
  parent40ManIds,
  contracts,
}: {
  teamName: string
  parentShort: string | null
  level: string
  season: number
  roster: MinorLeaguerMeta[]
  parent40ManIds: number[]
  contracts: ContractYear[]
}) {
  const [subView, setSubView] = useState<SubView>('control')
  const [dirFilter, setDirFilter] = useState<DirFilter>('all')

  const on40Set = new Set(parent40ManIds)
  const byPlayer = new Map<number, ContractYear[]>()
  for (const c of contracts) {
    const arr = byPlayer.get(c.playerId) ?? []
    arr.push(c)
    byPlayer.set(c.playerId, arr)
  }

  const hitters = roster.filter(p => !isPitcherRole(p))
  const pitchers = roster.filter(p => isPitcherRole(p))
  const on40Count = roster.filter(p => on40Set.has(p.playerId)).length
  const mlbExpCount = roster.filter(p => p.mlbDebutYear != null).length
  const ilCount = roster.filter(p => (p.status ?? '').toLowerCase().includes('injured')).length
  const contractPlayersCount = new Set(contracts.map(c => c.playerId)).size

  const ages = roster.map(p => p.age).filter((a): a is number => a != null && Number.isFinite(a))
  const avgAge = ages.length > 0 ? ages.reduce((a, b) => a + b, 0) / ages.length : null
  const levelTargetAge = LEVEL_AVG_AGE[level] ?? 23.0
  const youngForLevel = ages.filter(a => a <= levelTargetAge - 1).length
  const intlCount = roster.filter(p => p.birthCountry && p.birthCountry !== 'USA').length
  const intlPct = roster.length > 0 ? Math.round((intlCount / roster.length) * 100) : null

  const hHand = {
    R: hitters.filter(p => p.bats === 'R').length,
    L: hitters.filter(p => p.bats === 'L').length,
    S: hitters.filter(p => p.bats === 'S').length,
  }
  const pHand = {
    R: pitchers.filter(p => p.throws === 'R').length,
    L: pitchers.filter(p => p.throws === 'L').length,
  }

  const gridYears = [season, season + 1, season + 2, season + 3, season + 4]

  // Sort control view: 40-man & verified contracts first, then MLB debut, then youngest prospects
  const controlList = [...roster].sort((a, b) => {
    const a40 = on40Set.has(a.playerId) ? 1 : 0
    const b40 = on40Set.has(b.playerId) ? 1 : 0
    const aC = (byPlayer.get(a.playerId)?.length ?? 0) > 0 ? 1 : 0
    const bC = (byPlayer.get(b.playerId)?.length ?? 0) > 0 ? 1 : 0
    const aM = a.mlbDebutYear != null ? 1 : 0
    const bM = b.mlbDebutYear != null ? 1 : 0
    return (b40 * 4 + bC * 3 + bM * 2) - (a40 * 4 + aC * 3 + aM * 2) || (a.age ?? 99) - (b.age ?? 99)
  })

  // Age histogram
  const ageBuckets = ['≤20', '21–22', '23–24', '25–26', '27+'].map(label => {
    const inB = roster.filter(p => {
      if (p.age == null) return false
      if (label === '≤20') return p.age <= 20
      if (label === '21–22') return p.age >= 21 && p.age <= 22
      if (label === '23–24') return p.age >= 23 && p.age <= 24
      if (label === '25–26') return p.age >= 25 && p.age <= 26
      return p.age >= 27
    })
    return {
      label,
      Hitters: inB.filter(p => !isPitcherRole(p)).length,
      Pitchers: inB.filter(p => isPitcherRole(p)).length,
    }
  })

  // Birth country distribution
  const countryMap = new Map<string, number>()
  for (const p of roster) {
    const c = p.birthCountry ?? 'Unknown'
    countryMap.set(c, (countryMap.get(c) ?? 0) + 1)
  }
  const countries = [...countryMap.entries()].sort((a, b) => b[1] - a[1])

  // Filtered directory
  const dirRows = controlList.filter(p => {
    if (dirFilter === '40man') return on40Set.has(p.playerId)
    if (dirFilter === 'mlb') return p.mlbDebutYear != null
    if (dirFilter === 'lefties') return isPitcherRole(p) ? p.throws === 'L' : p.bats === 'L' || p.bats === 'S'
    if (dirFilter === 'u23') return p.age != null && p.age <= 22
    return true
  })

  const th: React.CSSProperties = {
    padding: '7px 8px',
    fontSize: 10.5,
    fontWeight: 800,
    letterSpacing: '0.06em',
    textTransform: 'uppercase',
    color: C.mute,
    whiteSpace: 'nowrap',
  }

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 18, fontFamily: SANS, fontVariantNumeric: 'tabular-nums' }}>
      <style>{`
        .mrc-kpis {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 10px;
        }
        .mrc-seg {
          display: inline-flex;
          flex-wrap: wrap;
          gap: 4px;
          padding: 3px;
          border-radius: 9px;
          background: ${C.cream};
          border: 1px solid ${C.line};
          margin-bottom: 12px;
        }
        .mrc-tab {
          border: 0;
          background: transparent;
          color: ${C.body};
          font-family: ${SANS};
          font-size: 12px;
          font-weight: 800;
          padding: 7px 12px;
          min-height: 36px;
          border-radius: 7px;
          cursor: pointer;
        }
        .mrc-tab[data-active="true"] {
          background: ${C.surface};
          color: ${C.ink};
          box-shadow: 0 1px 4px rgba(35, 31, 27, 0.08);
        }
        .mrc-split-2 {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 14px;
        }
        @media (max-width: 720px) {
          .mrc-kpis {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
          .mrc-split-2 {
            grid-template-columns: 1fr;
          }
        }
      `}</style>

      {/* Band 1: Condensed Affiliate Roster Summary + 4-KPI Strip */}
      <section className="tm-panel">
        <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: C.orangeText }}>
          {level} Roster construction · 40-man, control &amp; origin
        </div>
        <h2 style={{ margin: '2px 0 0', fontFamily: DISPLAY, fontSize: 21, fontWeight: 800, letterSpacing: '-0.02em', color: C.ink }}>
          How the {teamName} roster is built
        </h2>
        <p style={{ margin: '8px 0 0', fontSize: 14, lineHeight: 1.55, color: C.body, maxWidth: 880 }}>
          The <b style={{ color: C.ink }}>{teamName}</b> carry <b style={{ color: C.ink }}>{roster.length} players</b> ({hitters.length} hitters, {pitchers.length} pitchers)
          with an average age of <b style={{ color: C.ink }}>{avgAge != null ? avgAge.toFixed(1) : '—'}</b> ({level} benchmark ~{levelTargetAge.toFixed(1)}).{' '}
          <b style={{ color: C.ink }}>{on40Count} players</b> occupy a {parentShort ?? 'parent'} 40-man roster spot and{' '}
          <b style={{ color: C.ink }}>{mlbExpCount}</b> have prior MLB debut experience
          {intlPct != null ? `, while ${intlPct}% were born outside the US.` : '.'}
        </p>

        <div className="mrc-kpis" style={{ marginTop: 14, paddingTop: 14, borderTop: `1px solid ${C.line}` }}>
          <div style={{ background: C.cream, border: `1px solid ${C.line}`, borderRadius: 8, padding: '10px 12px' }}>
            <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase', color: C.mute }}>On 40-man</div>
            <div style={{ fontSize: 21, fontWeight: 800, color: on40Count > 0 ? C.orangeText : C.ink, marginTop: 2 }}>{on40Count}</div>
            <div style={{ fontSize: 11.5, fontWeight: 600, color: C.mute }}>{parentShort ? `${parentShort} 40-man` : 'Parent 40-man'}</div>
          </div>

          <div style={{ background: C.cream, border: `1px solid ${C.line}`, borderRadius: 8, padding: '10px 12px' }}>
            <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase', color: C.mute }}>MLB experience</div>
            <div style={{ fontSize: 21, fontWeight: 800, color: NAVY, marginTop: 2 }}>{mlbExpCount}</div>
            <div style={{ fontSize: 11.5, fontWeight: 600, color: C.mute }}>Prior MLB debut</div>
          </div>

          <div style={{ background: C.cream, border: `1px solid ${C.line}`, borderRadius: 8, padding: '10px 12px' }}>
            <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase', color: C.mute }}>Avg age</div>
            <div style={{ fontSize: 21, fontWeight: 800, color: C.ink, marginTop: 2 }}>{avgAge != null ? avgAge.toFixed(1) : '—'}</div>
            <div style={{ fontSize: 11.5, fontWeight: 600, color: C.mute }}>{youngForLevel} young for {level}</div>
          </div>

          <div style={{ background: C.cream, border: `1px solid ${C.line}`, borderRadius: 8, padding: '10px 12px' }}>
            <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase', color: C.mute }}>Deals · IL</div>
            <div style={{ fontSize: 21, fontWeight: 800, color: C.ink, marginTop: 2 }}>{contractPlayersCount}</div>
            <div style={{ fontSize: 11.5, fontWeight: 600, color: C.mute }}>MLB deals · {ilCount} on IL</div>
          </div>
        </div>
      </section>

      {/* Band 2: Compact 3-View Switcher Card */}
      <section className="tm-panel">
        <div className="mrc-seg" role="tablist" aria-label="MiLB roster detail views">
          <button type="button" role="tab" aria-selected={subView === 'control'} data-active={subView === 'control'} className="mrc-tab" onClick={() => setSubView('control')}>
            40-Man &amp; Control
          </button>
          <button type="button" role="tab" aria-selected={subView === 'splits'} data-active={subView === 'splits'} className="mrc-tab" onClick={() => setSubView('splits')}>
            L / R, Age &amp; Origin
          </button>
          <button type="button" role="tab" aria-selected={subView === 'directory'} data-active={subView === 'directory'} className="mrc-tab" onClick={() => setSubView('directory')}>
            Full Directory ({roster.length})
          </button>
        </div>

        {/* SUBVIEW 1: 40-Man & Control Matrix */}
        {subView === 'control' && (
          <div>
            <p style={{ margin: '0 0 10px', fontSize: 12.5, color: C.mute }}>
              Parent 40-man roster players, MLB-experienced call-up depth, verified x9lab-db contract/option years, and service windows.
            </p>
            <div style={{ overflowX: 'auto', maxWidth: '100%' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12, minWidth: 580 }}>
                <thead>
                  <tr style={{ textAlign: 'center' }}>
                    <th style={{ ...th, textAlign: 'left', paddingLeft: 4 }}>Player</th>
                    <th style={th}>Roster Tag</th>
                    <th style={th}>Draft / Debut</th>
                    {gridYears.map(y => (
                      <th key={y} style={th}>{y}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {controlList.slice(0, 18).map(p => {
                    const is40 = on40Set.has(p.playerId)
                    const yrs = byPlayer.get(p.playerId) ?? []
                    const bySeason = new Map(yrs.map(y => [y.season, y]))
                    const isIl = (p.status ?? '').toLowerCase().includes('injured')
                    return (
                      <tr key={p.playerId} style={{ borderTop: `1px solid ${C.line}`, textAlign: 'center' }}>
                        <td style={{ textAlign: 'left', padding: '7px 6px 7px 4px', whiteSpace: 'nowrap' }}>
                          <Link href={playerPath(p.playerId, p.fullName)} style={{ fontWeight: 800, color: C.ink, textDecoration: 'none' }}>
                            {p.fullName}
                          </Link>
                          <span style={{ color: C.mute, fontSize: 10.5, marginLeft: 5 }}>
                            {p.primaryPosition ?? '—'} · {p.age ?? '—'}
                          </span>
                        </td>
                        <td style={{ padding: '7px 6px', whiteSpace: 'nowrap' }}>
                          {is40 ? (
                            <span style={{ fontSize: 10, fontWeight: 800, padding: '2px 6px', borderRadius: 4, background: C.orangeTint, color: C.orangeText, border: `1px solid ${C.orangeBorder}` }}>
                              40-MAN
                            </span>
                          ) : isIl ? (
                            <span style={{ fontSize: 10, fontWeight: 800, padding: '2px 6px', borderRadius: 4, background: C.badTint, color: C.badText }}>
                              IL
                            </span>
                          ) : (
                            <span style={{ fontSize: 10, fontWeight: 700, padding: '2px 6px', borderRadius: 4, background: C.cream, color: C.mute }}>
                              MiLB
                            </span>
                          )}
                        </td>
                        <td style={{ padding: '7px 6px', fontSize: 11, color: C.body, whiteSpace: 'nowrap' }}>
                          {p.mlbDebutYear ? `MLB ${p.mlbDebutYear}` : p.draftYear ? `Draft ${p.draftYear}` : p.birthCountry && p.birthCountry !== 'USA' ? 'Intl' : '—'}
                        </td>
                        {gridYears.map(y => {
                          const row = bySeason.get(y)
                          if (row?.guaranteed) {
                            return (
                              <td key={y} style={{ padding: '6px 4px' }}>
                                <span style={{ display: 'inline-block', padding: '2px 7px', borderRadius: 4, background: NAVY, color: '#FFFFFF', fontSize: 10, fontWeight: 800 }}>
                                  GTD
                                </span>
                              </td>
                            )
                          }
                          if (row && !row.guaranteed && row.option) {
                            return (
                              <td key={y} style={{ padding: '6px 4px' }}>
                                <span style={{ display: 'inline-block', padding: '2px 6px', borderRadius: 4, background: C.orange, color: '#FFFFFF', fontSize: 10, fontWeight: 800 }}>
                                  {fmtOpt(row.option)}
                                </span>
                              </td>
                            )
                          }
                          const yrsSince = p.mlbDebutYear != null ? y - p.mlbDebutYear : null
                          if (yrsSince != null && yrsSince >= 0 && yrsSince <= 2) {
                            return (
                              <td key={y} style={{ padding: '6px 4px' }}>
                                <span style={{ display: 'inline-block', padding: '2px 6px', borderRadius: 4, background: C.goodTint, color: C.goodText, fontSize: 10, fontWeight: 800 }}>
                                  PRE
                                </span>
                              </td>
                            )
                          }
                          if (yrsSince != null && yrsSince >= 3 && yrsSince <= 5) {
                            return (
                              <td key={y} style={{ padding: '6px 4px' }}>
                                <span style={{ display: 'inline-block', padding: '2px 6px', borderRadius: 4, background: '#EEF4FB', color: COOL_BLUE, fontSize: 10, fontWeight: 800 }}>
                                  ARB
                                </span>
                              </td>
                            )
                          }
                          if (p.mlbDebutYear == null && y === season) {
                            return (
                              <td key={y} style={{ padding: '6px 4px' }}>
                                <span style={{ display: 'inline-block', padding: '2px 6px', borderRadius: 4, background: C.cream, color: C.mute, fontSize: 10, fontWeight: 700 }}>
                                  CTRL
                                </span>
                              </td>
                            )
                          }
                          return (
                            <td key={y} style={{ padding: '6px 4px', color: C.faint, fontSize: 11 }}>
                              —
                            </td>
                          )
                        })}
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            <div style={{ fontSize: 11, color: C.mute, marginTop: 8 }}>
              40-MAN reflects active spots on the parent MLB 40-man roster. GTD/option cells come from verified x9lab-db contracts; PRE/ARB windows derive from MLB debut year.
            </div>
          </div>
        )}

        {/* SUBVIEW 2: L/R, Age & Origin */}
        {subView === 'splits' && (
          <div className="mrc-split-2">
            <div style={{ display: 'grid', gap: 14 }}>
              {/* Hitters L/R/S */}
              <div style={{ background: C.cream, border: `1px solid ${C.line}`, borderRadius: 10, padding: '12px 14px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 8 }}>
                  <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase', color: C.orangeText }}>
                    Hitters · Bats ({hitters.length})
                  </span>
                  <span style={{ fontSize: 12, fontWeight: 800, color: C.ink }}>
                    {hHand.R}R · {hHand.L}L · {hHand.S}S
                  </span>
                </div>
                <div style={{ display: 'flex', height: 12, borderRadius: 999, overflow: 'hidden', background: C.sand, gap: 2 }}>
                  {hHand.R > 0 && <div style={{ width: `${(hHand.R / Math.max(1, hitters.length)) * 100}%`, background: C.orange }} />}
                  {hHand.L > 0 && <div style={{ width: `${(hHand.L / Math.max(1, hitters.length)) * 100}%`, background: NAVY }} />}
                  {hHand.S > 0 && <div style={{ width: `${(hHand.S / Math.max(1, hitters.length)) * 100}%`, background: COOL_BLUE }} />}
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginTop: 10 }}>
                  {hitters.map(p => {
                    const is40 = on40Set.has(p.playerId)
                    return (
                      <Link
                        key={p.playerId}
                        href={playerPath(p.playerId, p.fullName)}
                        style={{
                          fontSize: 11,
                          fontWeight: 700,
                          padding: '3px 7px',
                          borderRadius: 5,
                          background: p.bats === 'L' ? '#E9F0F8' : C.surface,
                          color: p.bats === 'L' ? NAVY : C.ink,
                          border: `1px solid ${is40 ? C.orangeBorder : C.line}`,
                          textDecoration: 'none',
                        }}
                      >
                        {p.fullName.split(' ').slice(-1)[0]} <span style={{ opacity: 0.7 }}>{p.bats ?? '—'}</span>
                        {is40 ? <span style={{ color: C.orangeText, marginLeft: 3 }}>·40M</span> : null}
                      </Link>
                    )
                  })}
                </div>
              </div>

              {/* Pitchers L/R */}
              <div style={{ background: C.cream, border: `1px solid ${C.line}`, borderRadius: 10, padding: '12px 14px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 8 }}>
                  <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase', color: NAVY }}>
                    Pitchers · Throws ({pitchers.length})
                  </span>
                  <span style={{ fontSize: 12, fontWeight: 800, color: C.ink }}>
                    {pHand.R} RHP · {pHand.L} LHP
                  </span>
                </div>
                <div style={{ display: 'flex', height: 12, borderRadius: 999, overflow: 'hidden', background: C.sand, gap: 2 }}>
                  {pHand.R > 0 && <div style={{ width: `${(pHand.R / Math.max(1, pitchers.length)) * 100}%`, background: C.orange }} />}
                  {pHand.L > 0 && <div style={{ width: `${(pHand.L / Math.max(1, pitchers.length)) * 100}%`, background: NAVY }} />}
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginTop: 10 }}>
                  {pitchers.map(p => {
                    const is40 = on40Set.has(p.playerId)
                    return (
                      <Link
                        key={p.playerId}
                        href={playerPath(p.playerId, p.fullName)}
                        style={{
                          fontSize: 11,
                          fontWeight: 700,
                          padding: '3px 7px',
                          borderRadius: 5,
                          background: p.throws === 'L' ? '#E9F0F8' : C.surface,
                          color: p.throws === 'L' ? NAVY : C.ink,
                          border: `1px solid ${is40 ? C.orangeBorder : C.line}`,
                          textDecoration: 'none',
                        }}
                      >
                        {p.fullName.split(' ').slice(-1)[0]} <span style={{ opacity: 0.7 }}>{p.throws ?? '—'}</span>
                        {is40 ? <span style={{ color: C.orangeText, marginLeft: 3 }}>·40M</span> : null}
                      </Link>
                    )
                  })}
                </div>
              </div>
            </div>

            <div style={{ display: 'grid', gap: 14 }}>
              {/* Age histogram */}
              <div style={{ background: C.cream, border: `1px solid ${C.line}`, borderRadius: 10, padding: '12px 14px' }}>
                <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase', color: C.mute, marginBottom: 6 }}>
                  Age curve · Hitters vs Pitchers
                </div>
                <div style={{ width: '100%', height: 170 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={ageBuckets} margin={{ top: 6, right: 6, left: -24, bottom: 0 }}>
                      <CartesianGrid stroke={C.line} vertical={false} />
                      <XAxis dataKey="label" tick={{ fontSize: 11, fill: C.body }} axisLine={{ stroke: C.line }} tickLine={false} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 10.5, fill: C.mute }} axisLine={false} tickLine={false} />
                      <Tooltip contentStyle={{ background: C.surface, border: `1px solid ${C.line}`, borderRadius: 8, fontSize: 12 }} />
                      <Bar dataKey="Hitters" stackId="a" fill={C.orange} />
                      <Bar dataKey="Pitchers" stackId="a" fill={NAVY} radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Birth countries */}
              <div style={{ background: C.cream, border: `1px solid ${C.line}`, borderRadius: 10, padding: '12px 14px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 8 }}>
                  <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase', color: C.mute }}>
                    Birth country breakdown
                  </span>
                  <span style={{ fontSize: 11.5, fontWeight: 700, color: C.body }}>
                    {intlPct != null ? `${intlPct}% international` : ''}
                  </span>
                </div>
                <div style={{ display: 'grid', gap: 7 }}>
                  {countries.slice(0, 7).map(([country, count], idx) => (
                    <div key={country} style={{ display: 'grid', gridTemplateColumns: '104px minmax(0, 1fr) 52px', gap: 8, alignItems: 'center' }}>
                      <span style={{ fontSize: 12, fontWeight: 700, color: C.ink, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {country}
                      </span>
                      <div style={{ height: 9, background: C.sand, borderRadius: 999, overflow: 'hidden' }}>
                        <div
                          style={{
                            width: `${Math.max(8, (count / Math.max(1, countries[0]?.[1] ?? 1)) * 100)}%`,
                            height: '100%',
                            background: idx === 0 ? NAVY : idx === 1 ? C.orange : COOL_BLUE,
                            borderRadius: 999,
                          }}
                        />
                      </div>
                      <span style={{ fontSize: 11.5, fontWeight: 800, color: C.body, textAlign: 'right' }}>
                        {count}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* SUBVIEW 3: Full Directory */}
        {subView === 'directory' && (
          <div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginBottom: 10 }}>
              {(
                [
                  ['all', `All (${roster.length})`],
                  ['40man', `40-Man (${on40Count})`],
                  ['mlb', `MLB Exp (${mlbExpCount})`],
                  ['lefties', 'Lefties & Switch'],
                  ['u23', 'Under 23'],
                ] as [DirFilter, string][]
              ).map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setDirFilter(k)}
                  style={{
                    border: `1px solid ${dirFilter === k ? C.orangeBorder : C.line}`,
                    background: dirFilter === k ? C.orangeTint : C.cream,
                    color: dirFilter === k ? C.orangeText : C.body,
                    fontFamily: SANS,
                    fontSize: 11.5,
                    fontWeight: 800,
                    padding: '5px 10px',
                    minHeight: 34,
                    borderRadius: 6,
                    cursor: 'pointer',
                  }}
                >
                  {label}
                </button>
              ))}
            </div>

            <div style={{ overflowX: 'auto', maxWidth: '100%', maxHeight: 420, overflowY: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5, minWidth: 600 }}>
                <thead>
                  <tr style={{ textAlign: 'right' }}>
                    <th style={{ ...th, textAlign: 'left', paddingLeft: 4 }}>Player</th>
                    <th style={th}>Pos</th>
                    <th style={th}>B/T</th>
                    <th style={th}>Age</th>
                    <th style={{ ...th, textAlign: 'left' }}>Country</th>
                    <th style={th}>Draft</th>
                    <th style={th}>MLB Debut</th>
                    <th style={{ ...th, paddingRight: 4 }}>Roster</th>
                  </tr>
                </thead>
                <tbody>
                  {dirRows.map(p => {
                    const is40 = on40Set.has(p.playerId)
                    return (
                      <tr key={p.playerId} style={{ textAlign: 'right', borderTop: `1px solid ${C.line}` }}>
                        <td style={{ textAlign: 'left', padding: '7px 6px 7px 4px', whiteSpace: 'nowrap' }}>
                          <Link href={playerPath(p.playerId, p.fullName)} style={{ fontWeight: 800, color: C.ink, textDecoration: 'none' }}>
                            {p.fullName}
                          </Link>
                        </td>
                        <td style={{ padding: '7px 8px', color: C.mute, fontWeight: 700 }}>{p.primaryPosition ?? '—'}</td>
                        <td style={{ padding: '7px 8px', color: C.body, fontWeight: 700 }}>{p.bats ?? '—'}/{p.throws ?? '—'}</td>
                        <td style={{ padding: '7px 8px', color: C.body }}>{p.age ?? '—'}</td>
                        <td style={{ textAlign: 'left', padding: '7px 8px', color: C.body, whiteSpace: 'nowrap' }}>{p.birthCountry ?? '—'}</td>
                        <td style={{ padding: '7px 8px', color: C.mute }}>{p.draftYear ?? '—'}</td>
                        <td style={{ padding: '7px 8px', color: p.mlbDebutYear ? NAVY : C.mute, fontWeight: p.mlbDebutYear ? 800 : 600 }}>
                          {p.mlbDebutYear ?? '—'}
                        </td>
                        <td style={{ padding: '7px 4px 7px 8px', whiteSpace: 'nowrap' }}>
                          {is40 ? (
                            <span style={{ fontSize: 10.5, fontWeight: 800, color: C.orangeText }}>40-Man</span>
                          ) : (
                            <span style={{ fontSize: 10.5, color: C.mute }}>{p.status ?? 'MiLB'}</span>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>
    </div>
  )
}
