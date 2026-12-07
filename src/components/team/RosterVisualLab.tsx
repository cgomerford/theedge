'use client'

// src/components/team/RosterVisualLab.tsx
//
// Compact 4-tab visual lab for the Team Roster tab (zero scroll wall — all 4
// roster construction diagnostics live in ONE card slot):
//   1. L / R Balance     — Hitters (L/R/S) & Pitchers (L/R) split bars + player pills
//   2. Age & Origin      — Stacked Age Histogram (Hitters vs Pitchers) + Birth Country Bars
//   3. Control & Options — Multi-year guaranteed deals, Club/Player/Mutual options,
//                          Arb (3–5 yr) & Pre-Arb (0–2 yr) control timeline matrix
//   4. 40-Man Directory  — Filterable roster table (All / Hitters / Pitchers / Lefties / Options)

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
import type { TeamComposition, RosterMember40 } from '@/lib/team-composition'
import type { ContractYear } from '@/lib/front-office/team'
import ChartDeskActions from './ChartDeskActions'
import { C, SANS } from './ui'

type ViewKey = 'hand' | 'age' | 'control' | 'directory'
type DirFilter = 'all' | 'hitters' | 'pitchers' | 'lefties' | 'options'

const VIEWS: { key: ViewKey; label: string; blurb: string }[] = [
  {
    key: 'hand',
    label: 'L / R Balance',
    blurb: '40-man handedness split across hitters (bats L / R / S) and pitchers (throws L / R).',
  },
  {
    key: 'age',
    label: 'Age & Origin',
    blurb: 'Age distribution split by hitters vs pitchers alongside birth-country representation.',
  },
  {
    key: 'control',
    label: 'Control & Options',
    blurb: 'Verified multi-year contracts & club/player options from x9lab-db paired with MLB debut service windows.',
  },
  {
    key: 'directory',
    label: '40-Man Directory',
    blurb: 'Filterable 40-man roster showing position, handedness, age, birth country, debut year, and control status.',
  },
]

const NAVY = '#0D3B66'
const COOL_BLUE = '#3F7CC4'

type ControlBucket = 'multi' | 'option' | 'arb' | 'prearb' | 'expiring'

type PlayerControl = {
  member: RosterMember40
  years: ContractYear[]
  gtdYears: number
  optionYears: ContractYear[]
  bucket: ControlBucket
  badge: string
  maxSeason: number | null
  seasonsSinceDebut: number | null
}

function formatOptShort(opt: string | null): string {
  if (!opt) return 'OPT'
  const o = opt.toLowerCase()
  if (o.includes('club')) return 'CLUB'
  if (o.includes('player')) return 'PLR'
  if (o.includes('mutual')) return 'MUT'
  if (o.includes('vest')) return 'VEST'
  return 'OPT'
}

function classifyControl(member: RosterMember40, years: ContractYear[], season: number): PlayerControl {
  const gtd = years.filter(y => y.guaranteed)
  const opts = years.filter(y => !y.guaranteed && y.option)
  const seasonsSinceDebut = member.debutYear != null ? Math.max(0, season - member.debutYear) : null
  const maxSeason = years.length > 0 ? Math.max(...years.map(y => y.season)) : null

  let bucket: ControlBucket
  let badge: string

  if (opts.length > 0) {
    bucket = 'option'
    badge = `${gtd.length}G + ${opts.length} ${formatOptShort(opts[0].option)}`
  } else if (gtd.length >= 2) {
    bucket = 'multi'
    badge = `Signed thru ${maxSeason}`
  } else if (seasonsSinceDebut != null && seasonsSinceDebut <= 2) {
    bucket = 'prearb'
    badge = 'Pre-Arb (0–2y)'
  } else if (seasonsSinceDebut != null && seasonsSinceDebut <= 5) {
    bucket = 'arb'
    badge = `Arb (${seasonsSinceDebut}y)`
  } else if (gtd.length === 1) {
    bucket = 'expiring'
    badge = `1-Yr (${season})`
  } else {
    bucket = 'prearb'
    badge = member.debutYear ? `Debut ${member.debutYear}` : 'Pre-Debut'
  }

  return { member, years, gtdYears: gtd.length, optionYears: opts, bucket, badge, maxSeason, seasonsSinceDebut }
}

export default function RosterVisualLab({
  composition,
  contracts,
  season,
  teamName,
  teamSlug,
}: {
  composition: TeamComposition
  contracts: ContractYear[]
  season: number
  teamName: string
  teamSlug: string
}) {
  const [view, setView] = useState<ViewKey>('hand')
  const [dirFilter, setDirFilter] = useState<DirFilter>('all')

  const activeMeta = VIEWS.find(v => v.key === view) ?? VIEWS[0]
  const players = composition.players ?? []
  const hHand = composition.handedness.hitters
  const pHand = composition.handedness.pitchers

  // Group verified contract seasons by playerId
  const byPlayer = new Map<number, ContractYear[]>()
  for (const c of contracts) {
    const arr = byPlayer.get(c.playerId) ?? []
    arr.push(c)
    byPlayer.set(c.playerId, arr)
  }

  const controls: PlayerControl[] = players.map(m => classifyControl(m, byPlayer.get(m.id) ?? [], season))

  const multiCount = controls.filter(c => c.gtdYears >= 2).length
  const optionCount = controls.filter(c => c.optionYears.length > 0).length
  const arbCount = controls.filter(c => c.bucket === 'arb').length
  const preArbCount = controls.filter(c => c.bucket === 'prearb').length

  // Age histogram data (Hitters vs Pitchers)
  const ageBuckets = ['Under 25', '25–28', '29–32', '33+'].map(label => {
    const inBucket = players.filter(p => {
      if (p.age == null) return false
      if (label === 'Under 25') return p.age < 25
      if (label === '25–28') return p.age >= 25 && p.age < 29
      if (label === '29–32') return p.age >= 29 && p.age < 33
      return p.age >= 33
    })
    return {
      label,
      Hitters: inBucket.filter(p => !p.isPitcher).length,
      Pitchers: inBucket.filter(p => p.isPitcher).length,
    }
  })

  // Country distribution (all countries sorted descending)
  const countryMap = new Map<string, number>()
  for (const p of players) {
    const c = p.birthCountry || 'Unknown'
    countryMap.set(c, (countryMap.get(c) ?? 0) + 1)
  }
  const countries = [...countryMap.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([country, count]) => ({
      country,
      count,
      pct: players.length > 0 ? Math.round((count / players.length) * 100) : 0,
    }))

  // 5-year control window columns
  const gridYears = [season, season + 1, season + 2, season + 3, season + 4]
  const controlRows = [...controls].sort((a, b) => {
    const rank = (x: PlayerControl) =>
      x.optionYears.length > 0 ? 4 : x.gtdYears >= 2 ? 3 : x.bucket === 'arb' ? 2 : x.bucket === 'expiring' ? 1 : 0
    return rank(b) - rank(a) || b.gtdYears - a.gtdYears || (b.member.age ?? 0) - (a.member.age ?? 0)
  })

  // Directory filter
  const dirRows = controls.filter(c => {
    if (dirFilter === 'hitters') return !c.member.isPitcher
    if (dirFilter === 'pitchers') return c.member.isPitcher
    if (dirFilter === 'lefties') return c.member.isPitcher ? c.member.throws === 'L' : c.member.bats === 'L' || c.member.bats === 'S'
    if (dirFilter === 'options') return c.optionYears.length > 0 || c.gtdYears >= 2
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
    <div style={{ fontFamily: SANS, fontVariantNumeric: 'tabular-nums', minWidth: 0, maxWidth: '100%' }}>
      <style>{`
        .ros-tabs {
          display: flex;
          flex-wrap: wrap;
          gap: 6px;
          align-items: center;
          justify-content: space-between;
          margin-bottom: 12px;
        }
        .ros-seg {
          display: inline-flex;
          flex-wrap: wrap;
          gap: 4px;
          padding: 3px;
          border-radius: 9px;
          background: ${C.cream};
          border: 1px solid ${C.line};
        }
        .ros-tab {
          border: 0;
          background: transparent;
          color: ${C.body};
          font-family: ${SANS};
          font-size: 12px;
          font-weight: 800;
          padding: 7px 11px;
          min-height: 36px;
          border-radius: 7px;
          cursor: pointer;
          transition: background 140ms ease, color 140ms ease;
        }
        .ros-tab[data-active="true"] {
          background: ${C.surface};
          color: ${C.ink};
          box-shadow: 0 1px 4px rgba(35, 31, 27, 0.08);
        }
        .ros-split-2 {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 14px;
        }
        .ros-ctrl-kpis {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 8px;
          margin-bottom: 12px;
        }
        @media (max-width: 720px) {
          .ros-split-2 {
            grid-template-columns: 1fr;
          }
          .ros-ctrl-kpis {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
        }
      `}</style>

      {/* Switcher Header + Desk Actions */}
      <div className="ros-tabs">
        <div className="ros-seg" role="tablist" aria-label="Roster composition views">
          {VIEWS.map(v => (
            <button
              key={v.key}
              type="button"
              role="tab"
              aria-selected={view === v.key}
              data-active={view === v.key}
              className="ros-tab"
              onClick={() => setView(v.key)}
            >
              {v.label}
            </button>
          ))}
        </div>

        <ChartDeskActions
          teamName={teamName}
          teamSlug={teamSlug}
          chartId={`roster-lab-${view}`}
          metricLabel={view === 'hand' ? 'Left-handed pitchers' : view === 'age' ? 'Avg 40-man age' : 'Multi-year contracts'}
          currentDisplay={
            view === 'hand'
              ? `${pHand.L} LHP`
              : view === 'age'
                ? composition.avgAge != null
                  ? `${composition.avgAge.toFixed(1)} yrs`
                  : '—'
                : `${multiCount} signed`
          }
          defaultThreshold={view === 'hand' ? 6 : view === 'age' ? 28.5 : 8}
          unit={view === 'age' ? 'yrs' : ''}
          step={view === 'age' ? 0.1 : 1}
        />
      </div>

      <p style={{ margin: '0 0 12px', fontSize: 12.5, color: C.mute, lineHeight: 1.45 }}>
        {activeMeta.blurb}
      </p>

      {/* VIEW 1: L / R Balance */}
      {view === 'hand' && (
        <div className="ros-split-2">
          {/* Hitters L/R/S */}
          <div style={{ background: C.cream, border: `1px solid ${C.line}`, borderRadius: 10, padding: '12px 14px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 8 }}>
              <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase', color: C.orangeText }}>
                Hitters · Bats ({hHand.total})
              </span>
              <span style={{ fontSize: 12, fontWeight: 800, color: C.ink }}>
                {hHand.R}R · {hHand.L}L · {hHand.S}S
              </span>
            </div>

            {/* Stacked visual bar */}
            <div style={{ display: 'flex', height: 14, borderRadius: 999, overflow: 'hidden', background: C.sand, gap: 2 }}>
              {hHand.R > 0 && <div style={{ width: `${(hHand.R / Math.max(1, hHand.total)) * 100}%`, background: C.orange }} title={`Right: ${hHand.R}`} />}
              {hHand.L > 0 && <div style={{ width: `${(hHand.L / Math.max(1, hHand.total)) * 100}%`, background: NAVY }} title={`Left: ${hHand.L}`} />}
              {hHand.S > 0 && <div style={{ width: `${(hHand.S / Math.max(1, hHand.total)) * 100}%`, background: COOL_BLUE }} title={`Switch: ${hHand.S}`} />}
            </div>

            <div style={{ display: 'flex', gap: 12, fontSize: 11, fontWeight: 700, color: C.body, marginTop: 8 }}>
              <span><b style={{ color: C.orangeText }}>R</b> {hHand.total ? Math.round((hHand.R / hHand.total) * 100) : 0}%</span>
              <span><b style={{ color: NAVY }}>L</b> {hHand.total ? Math.round((hHand.L / hHand.total) * 100) : 0}%</span>
              <span><b style={{ color: COOL_BLUE }}>S</b> {hHand.total ? Math.round((hHand.S / hHand.total) * 100) : 0}%</span>
            </div>

            {/* Player pills */}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginTop: 10 }}>
              {players.filter(p => !p.isPitcher).map(p => {
                const bg = p.bats === 'L' ? '#E9F0F8' : p.bats === 'S' ? '#EEF4FB' : C.surface
                const fg = p.bats === 'L' ? NAVY : p.bats === 'S' ? COOL_BLUE : C.ink
                const bd = p.bats === 'L' ? '#C5D6EA' : p.bats === 'S' ? '#C9DDF3' : C.line
                return (
                  <Link
                    key={p.id}
                    href={playerPath(p.id, p.name)}
                    style={{
                      fontSize: 11,
                      fontWeight: 700,
                      padding: '3px 7px',
                      borderRadius: 5,
                      background: bg,
                      color: fg,
                      border: `1px solid ${bd}`,
                      textDecoration: 'none',
                    }}
                  >
                    {p.name.split(' ').slice(-1)[0]} <span style={{ opacity: 0.7 }}>{p.bats ?? '—'}</span>
                  </Link>
                )
              })}
            </div>
          </div>

          {/* Pitchers L/R */}
          <div style={{ background: C.cream, border: `1px solid ${C.line}`, borderRadius: 10, padding: '12px 14px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 8 }}>
              <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase', color: NAVY }}>
                Pitchers · Throws ({pHand.total})
              </span>
              <span style={{ fontSize: 12, fontWeight: 800, color: C.ink }}>
                {pHand.R} RHP · {pHand.L} LHP
              </span>
            </div>

            <div style={{ display: 'flex', height: 14, borderRadius: 999, overflow: 'hidden', background: C.sand, gap: 2 }}>
              {pHand.R > 0 && <div style={{ width: `${(pHand.R / Math.max(1, pHand.total)) * 100}%`, background: C.orange }} title={`RHP: ${pHand.R}`} />}
              {pHand.L > 0 && <div style={{ width: `${(pHand.L / Math.max(1, pHand.total)) * 100}%`, background: NAVY }} title={`LHP: ${pHand.L}`} />}
            </div>

            <div style={{ display: 'flex', gap: 12, fontSize: 11, fontWeight: 700, color: C.body, marginTop: 8 }}>
              <span><b style={{ color: C.orangeText }}>RHP</b> {pHand.total ? Math.round((pHand.R / pHand.total) * 100) : 0}%</span>
              <span><b style={{ color: NAVY }}>LHP</b> {pHand.total ? Math.round((pHand.L / pHand.total) * 100) : 0}%</span>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginTop: 10 }}>
              {players.filter(p => p.isPitcher).map(p => {
                const isL = p.throws === 'L'
                return (
                  <Link
                    key={p.id}
                    href={playerPath(p.id, p.name)}
                    style={{
                      fontSize: 11,
                      fontWeight: 700,
                      padding: '3px 7px',
                      borderRadius: 5,
                      background: isL ? '#E9F0F8' : C.surface,
                      color: isL ? NAVY : C.ink,
                      border: `1px solid ${isL ? '#C5D6EA' : C.line}`,
                      textDecoration: 'none',
                    }}
                  >
                    {p.name.split(' ').slice(-1)[0]} <span style={{ opacity: 0.7 }}>{p.throws ?? '—'}</span>
                  </Link>
                )
              })}
            </div>
          </div>
        </div>
      )}

      {/* VIEW 2: Age & Origin */}
      {view === 'age' && (
        <div className="ros-split-2">
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 6 }}>
              <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase', color: C.mute }}>
                Age curve · Hitters vs Pitchers
              </span>
              <span style={{ fontSize: 11.5, fontWeight: 700, color: C.body }}>
                H {composition.avgHitterAge ?? '—'} · P {composition.avgPitcherAge ?? '—'}
              </span>
            </div>
            <div style={{ width: '100%', height: 210 }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={ageBuckets} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                  <CartesianGrid stroke={C.line} vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: C.body }} axisLine={{ stroke: C.line }} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: C.mute }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      background: C.surface,
                      border: `1px solid ${C.line}`,
                      borderRadius: 8,
                      fontSize: 12,
                    }}
                  />
                  <Bar dataKey="Hitters" stackId="a" fill={C.orange} radius={[0, 0, 0, 0]} />
                  <Bar dataKey="Pitchers" stackId="a" fill={NAVY} radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div style={{ display: 'flex', gap: 12, fontSize: 11, fontWeight: 700, color: C.mute, marginTop: 4 }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <span style={{ width: 9, height: 9, borderRadius: 2, background: C.orange }} /> Hitters
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <span style={{ width: 9, height: 9, borderRadius: 2, background: NAVY }} /> Pitchers
              </span>
            </div>
          </div>

          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 8 }}>
              <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase', color: C.mute }}>
                Birth country breakdown
              </span>
              <span style={{ fontSize: 11.5, fontWeight: 700, color: C.body }}>
                {composition.intlPct != null ? `${composition.intlPct}% international` : ''}
              </span>
            </div>
            <div style={{ display: 'grid', gap: 8 }}>
              {countries.slice(0, 7).map((c, idx) => (
                <div key={c.country} style={{ display: 'grid', gridTemplateColumns: '108px minmax(0, 1fr) 56px', gap: 8, alignItems: 'center' }}>
                  <span style={{ fontSize: 12, fontWeight: 700, color: C.ink, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {c.country}
                  </span>
                  <div style={{ height: 10, background: C.sand, borderRadius: 999, overflow: 'hidden' }}>
                    <div
                      style={{
                        width: `${Math.max(6, (c.count / Math.max(1, countries[0]?.count ?? 1)) * 100)}%`,
                        height: '100%',
                        background: idx === 0 ? NAVY : idx === 1 ? C.orange : COOL_BLUE,
                        borderRadius: 999,
                      }}
                    />
                  </div>
                  <span style={{ fontSize: 11.5, fontWeight: 800, color: C.body, textAlign: 'right' }}>
                    {c.count} <span style={{ color: C.mute, fontWeight: 600 }}>({c.pct}%)</span>
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* VIEW 3: Control & Options Matrix */}
      {view === 'control' && (
        <div>
          <div className="ros-ctrl-kpis">
            <div style={{ background: C.cream, border: `1px solid ${C.line}`, borderRadius: 8, padding: '8px 10px' }}>
              <div style={{ fontSize: 10, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.06em', color: C.mute }}>Multi-year deals</div>
              <div style={{ fontSize: 18, fontWeight: 800, color: NAVY, marginTop: 2 }}>{multiCount}</div>
              <div style={{ fontSize: 10.5, color: C.mute }}>2+ gtd seasons</div>
            </div>
            <div style={{ background: C.cream, border: `1px solid ${C.line}`, borderRadius: 8, padding: '8px 10px' }}>
              <div style={{ fontSize: 10, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.06em', color: C.mute }}>Option years</div>
              <div style={{ fontSize: 18, fontWeight: 800, color: C.orangeText, marginTop: 2 }}>{optionCount}</div>
              <div style={{ fontSize: 10.5, color: C.mute }}>Club / player / mutual</div>
            </div>
            <div style={{ background: C.cream, border: `1px solid ${C.line}`, borderRadius: 8, padding: '8px 10px' }}>
              <div style={{ fontSize: 10, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.06em', color: C.mute }}>Arb window</div>
              <div style={{ fontSize: 18, fontWeight: 800, color: COOL_BLUE, marginTop: 2 }}>{arbCount}</div>
              <div style={{ fontSize: 10.5, color: C.mute }}>3–5 yrs since debut</div>
            </div>
            <div style={{ background: C.cream, border: `1px solid ${C.line}`, borderRadius: 8, padding: '8px 10px' }}>
              <div style={{ fontSize: 10, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.06em', color: C.mute }}>Pre-Arb control</div>
              <div style={{ fontSize: 18, fontWeight: 800, color: C.goodText, marginTop: 2 }}>{preArbCount}</div>
              <div style={{ fontSize: 10.5, color: C.mute }}>0–2 yrs since debut</div>
            </div>
          </div>

          <div style={{ overflowX: 'auto', maxWidth: '100%' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12, minWidth: 540 }}>
              <thead>
                <tr style={{ textAlign: 'center' }}>
                  <th style={{ ...th, textAlign: 'left', paddingLeft: 4 }}>Player</th>
                  <th style={th}>Status</th>
                  {gridYears.map(y => (
                    <th key={y} style={th}>{y}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {controlRows.slice(0, 14).map(c => {
                  const bySeason = new Map(c.years.map(y => [y.season, y]))
                  return (
                    <tr key={c.member.id} style={{ borderTop: `1px solid ${C.line}`, textAlign: 'center' }}>
                      <td style={{ textAlign: 'left', padding: '7px 6px 7px 4px', whiteSpace: 'nowrap' }}>
                        <Link href={playerPath(c.member.id, c.member.name)} style={{ fontWeight: 800, color: C.ink, textDecoration: 'none' }}>
                          {c.member.name}
                        </Link>
                        <span style={{ color: C.mute, fontSize: 10.5, marginLeft: 5 }}>
                          {c.member.pos} · {c.member.age ?? '—'}
                        </span>
                      </td>
                      <td style={{ padding: '7px 6px', whiteSpace: 'nowrap' }}>
                        <span
                          style={{
                            fontSize: 10.5,
                            fontWeight: 800,
                            padding: '2px 6px',
                            borderRadius: 4,
                            background:
                              c.bucket === 'option'
                                ? C.orangeTint
                                : c.bucket === 'multi'
                                  ? '#E9F0F8'
                                  : c.bucket === 'arb'
                                    ? '#EEF4FB'
                                    : C.goodTint,
                            color:
                              c.bucket === 'option'
                                ? C.orangeText
                                : c.bucket === 'multi'
                                  ? NAVY
                                  : c.bucket === 'arb'
                                    ? COOL_BLUE
                                    : C.goodText,
                          }}
                        >
                          {c.badge}
                        </span>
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
                                {formatOptShort(row.option)}
                              </span>
                            </td>
                          )
                        }
                        // Service-window indicator if under 6 yrs from debut
                        const yrsSince = c.member.debutYear != null ? y - c.member.debutYear : null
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
            GTD &amp; option cells reflect verified contract rows in x9lab-db; PRE (0–2y) and ARB (3–5y) windows are derived from MLB debut year. See the Contracts tab for full dollar commitments.
          </div>
        </div>
      )}

      {/* VIEW 4: Filterable 40-Man Directory */}
      {view === 'directory' && (
        <div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginBottom: 10 }}>
            {(
              [
                ['all', `All (${players.length})`],
                ['hitters', `Hitters (${hHand.total})`],
                ['pitchers', `Pitchers (${pHand.total})`],
                ['lefties', 'Lefties & Switch'],
                ['options', 'Multi-Yr & Options'],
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

          <div style={{ overflowX: 'auto', maxWidth: '100%', maxHeight: 360, overflowY: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5, minWidth: 540 }}>
              <thead>
                <tr style={{ textAlign: 'right' }}>
                  <th style={{ ...th, textAlign: 'left', paddingLeft: 4 }}>Player</th>
                  <th style={th}>Pos</th>
                  <th style={th}>B/T</th>
                  <th style={th}>Age</th>
                  <th style={{ ...th, textAlign: 'left' }}>Country</th>
                  <th style={th}>Debut</th>
                  <th style={{ ...th, paddingRight: 4 }}>Control</th>
                </tr>
              </thead>
              <tbody>
                {dirRows.map(c => (
                  <tr key={c.member.id} style={{ textAlign: 'right', borderTop: `1px solid ${C.line}` }}>
                    <td style={{ textAlign: 'left', padding: '7px 6px 7px 4px', whiteSpace: 'nowrap' }}>
                      <Link href={playerPath(c.member.id, c.member.name)} style={{ fontWeight: 800, color: C.ink, textDecoration: 'none' }}>
                        {c.member.name}
                      </Link>
                    </td>
                    <td style={{ padding: '7px 8px', color: C.mute, fontWeight: 700 }}>{c.member.pos}</td>
                    <td style={{ padding: '7px 8px', color: C.body, fontWeight: 700 }}>
                      {c.member.bats ?? '—'}/{c.member.throws ?? '—'}
                    </td>
                    <td style={{ padding: '7px 8px', color: C.body }}>{c.member.age ?? '—'}</td>
                    <td style={{ textAlign: 'left', padding: '7px 8px', color: C.body, whiteSpace: 'nowrap' }}>{c.member.birthCountry}</td>
                    <td style={{ padding: '7px 8px', color: C.mute }}>{c.member.debutYear ?? '—'}</td>
                    <td style={{ padding: '7px 4px 7px 8px', whiteSpace: 'nowrap' }}>
                      <span style={{ fontSize: 11, fontWeight: 800, color: c.bucket === 'option' ? C.orangeText : c.bucket === 'multi' ? NAVY : C.body }}>
                        {c.badge}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}
