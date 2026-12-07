'use client'

// src/components/team/OffenseVisualLab.tsx
//
// Compact 4-tab interactive visual lab for the Team Offense tab (zero scroll
// wall — all 4 team-level offensive diagnostics fit in ONE card slot):
//   1. Luck vs Skill  — Actual wOBA vs Expected xwOBA Dumbbell
//   2. Approach 2x2   — BB% vs Barrel%/ISO Quadrant Scatter
//   3. 12-Count Grid  — 0-0 to 3-2 Count Leverage Heatmap (OPS vs MLB)
//   4. Pitch Types    — PA-weighted xwOBA Diverging Bars vs .315 MLB avg

import { useState } from 'react'
import Link from 'next/link'
import {
  CartesianGrid,
  LabelList,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts'
import { labPath } from '@/lib/player-slug'
import type { TeamOffenseLabData } from '@/lib/team-profile/offense-lab'
import ChartDeskActions from './ChartDeskActions'
import { C, SANS } from './ui'

type ViewKey = 'luck' | 'approach' | 'counts' | 'pitches'

const VIEWS: { key: ViewKey; label: string; blurb: string }[] = [
  { key: 'luck', label: 'Luck vs Skill', blurb: 'Actual wOBA (hollow) vs Expected xwOBA (solid). Green = due for positive regression; red = outperforming contact quality.' },
  { key: 'approach', label: 'Approach 2×2', blurb: 'Lineup regulars plotted by Walk % (patience) vs power output against MLB-average crosshairs.' },
  { key: 'counts', label: '12-Count Grid', blurb: 'Team OPS across every count (0-0 to 3-2) shaded vs MLB average for that count.' },
  { key: 'pitches', label: 'Pitch Types', blurb: 'PA-weighted team xwOBA vs .315 MLB baseline by pitch type — exposes fastball vs spin vulnerabilities.' },
]

const NAVY = '#0D3B66'
const rate3 = (v: number | null) => (v == null ? '—' : v.toFixed(3).replace(/^0/, ''))
const signed3 = (v: number) => `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(3).replace(/^0/, '')}`
function shortLastName(full: string): string {
  const parts = full.trim().split(/\s+/)
  if (parts.length <= 1) return full
  const last = parts[parts.length - 1]
  if (/^(Jr\.?|Sr\.?|II|III|IV)$/i.test(last) && parts.length >= 2) return parts[parts.length - 2]
  return last
}

export default function OffenseVisualLab({
  data,
  teamName,
  teamSlug,
}: {
  data: TeamOffenseLabData
  teamName: string
  teamSlug: string
}) {
  const defaultView: ViewKey =
    data.dumbbells.length > 0
      ? 'luck'
      : data.approach.length > 0
        ? 'approach'
        : data.counts.length > 0
          ? 'counts'
          : 'pitches'

  const [view, setView] = useState<ViewKey>(defaultView)
  const active = VIEWS.find(v => v.key === view)!

  // Dumbbell scale
  const allWoba = data.dumbbells.flatMap(d => [d.woba, d.xwoba])
  const dMin = Math.min(0.24, ...allWoba) - 0.015
  const dMax = Math.max(0.42, ...allWoba) + 0.015
  const dSpan = Math.max(0.1, dMax - dMin)
  const posPct = (v: number) => Math.max(2, Math.min(98, ((v - dMin) / dSpan) * 100))

  // Pitch type diverging scale
  const maxPitchDelta = Math.max(0.06, ...data.pitchTypes.map(p => Math.abs(p.delta)))

  // Count lookup map
  const countMap = new Map(data.counts.map(c => [`${c.balls}-${c.strikes}`, c]))

  // Approach quadrant baselines
  const bbAvg = 8.5
  const powerAvg = data.powerMode === 'barrel' ? 8.0 : 155
  const powerLabel = data.powerMode === 'barrel' ? 'Barrel %' : 'ISO (pts)'

  return (
    <div style={{ fontFamily: SANS, fontVariantNumeric: 'tabular-nums', minWidth: 0, maxWidth: '100%' }}>
      <style>{`
        .ovl-track {
          display: inline-flex;
          flex-wrap: wrap;
          gap: 3px;
          padding: 3px;
          border-radius: 8px;
          background: ${C.sand};
          border: 1px solid ${C.line};
        }
        .ovl-btn {
          appearance: none;
          font-family: ${SANS};
          font-size: 12px;
          font-weight: 800;
          cursor: pointer;
          padding: 6px 11px;
          border-radius: 6px;
          border: 1px solid transparent;
          background: transparent;
          color: ${C.body};
          transition: background-color 160ms cubic-bezier(0.23, 1, 0.32, 1), color 160ms cubic-bezier(0.23, 1, 0.32, 1), box-shadow 160ms cubic-bezier(0.23, 1, 0.32, 1), transform 120ms cubic-bezier(0.23, 1, 0.32, 1);
        }
        .ovl-btn[aria-pressed="true"] {
          background: ${C.surface};
          color: ${C.orangeText};
          border-color: ${C.line};
          box-shadow: 0 2px 6px rgba(35, 31, 27, 0.08);
        }
        .ovl-btn:active { transform: scale(0.97); }
        .ovl-btn:focus-visible { outline: 2px solid ${C.orange}; outline-offset: 1px; }
        @media (hover: hover) and (pointer: fine) {
          .ovl-btn:not([aria-pressed="true"]):hover { color: ${C.ink}; }
        }
        @media (prefers-reduced-motion: reduce) {
          .ovl-btn { transition: none; }
          .ovl-btn:active { transform: none; }
        }
      `}</style>

      {/* Segmented View Switcher */}
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 10 }}>
        <div className="ovl-track" role="group" aria-label="Offense visual lab views">
          {VIEWS.map(v => (
            <button
              key={v.key}
              type="button"
              className="ovl-btn"
              aria-pressed={view === v.key}
              onClick={() => setView(v.key)}
            >
              {v.label}
            </button>
          ))}
        </div>
      </div>

      <p style={{ margin: '0 0 14px', fontSize: 12.5, fontWeight: 600, color: C.mute, lineHeight: 1.45 }}>
        {active.blurb}
      </p>

      {/* TAB 1: Actual vs Expected Dumbbell (wOBA vs xwOBA) */}
      {view === 'luck' && (
        data.dumbbells.length === 0 ? (
          <div style={{ background: C.cream, border: `1px solid ${C.line}`, borderRadius: 10, padding: '20px 16px', fontSize: 13, color: C.mute, textAlign: 'center' }}>
            Expected wOBA data unavailable for active regulars right now.
          </div>
        ) : (
          <div style={{ display: 'grid', gap: 9 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, fontSize: 11, fontWeight: 700, color: C.mute, marginBottom: 2 }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <span style={{ width: 9, height: 9, borderRadius: '50%', border: `2px solid ${NAVY}`, background: C.surface, display: 'inline-block' }} />
                Actual wOBA
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <span style={{ width: 9, height: 9, borderRadius: '50%', background: C.orange, display: 'inline-block' }} />
                Expected xwOBA
              </span>
              <span style={{ color: C.goodText }}>Green = positive regression candidate</span>
              <span style={{ color: C.badText }}>Red = outperforming contact</span>
            </div>

            {data.dumbbells.map(d => {
              const pAct = posPct(d.woba)
              const pExp = posPct(d.xwoba)
              const left = Math.min(pAct, pExp)
              const width = Math.max(1.5, Math.abs(pExp - pAct))
              const positive = d.gap >= 0
              const lineCol = positive ? C.good : C.bad
              return (
                <div
                  key={d.id}
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'minmax(110px, 146px) minmax(0, 1fr) 62px',
                    gap: 10,
                    alignItems: 'center',
                    padding: '6px 10px',
                    borderRadius: 8,
                    background: C.cream,
                    border: `1px solid ${C.line}`,
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <Link
                      href={labPath('batting', d.id, d.name)}
                      style={{ fontSize: 13, fontWeight: 800, color: C.ink, textDecoration: 'none', display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                    >
                      {d.name}
                    </Link>
                    <div style={{ fontSize: 10.5, fontWeight: 600, color: C.mute }}>
                      {rate3(d.woba)} → {rate3(d.xwoba)} · {d.bbe} BBE
                    </div>
                  </div>

                  <div style={{ position: 'relative', height: 18 }}>
                    <div style={{ position: 'absolute', left: 0, right: 0, top: 8, height: 2, background: C.line }} />
                    <div style={{ position: 'absolute', left: `${posPct(0.315)}%`, top: 2, bottom: 2, width: 1, background: C.stone }} title="MLB avg .315" />
                    <div
                      style={{
                        position: 'absolute',
                        left: `${left}%`,
                        width: `${width}%`,
                        top: 7,
                        height: 4,
                        borderRadius: 999,
                        background: lineCol,
                      }}
                    />
                    <span
                      title={`Actual wOBA ${rate3(d.woba)}`}
                      style={{
                        position: 'absolute',
                        left: `${pAct}%`,
                        top: 4,
                        transform: 'translateX(-50%)',
                        width: 10,
                        height: 10,
                        borderRadius: '50%',
                        background: C.surface,
                        border: `2.5px solid ${NAVY}`,
                      }}
                    />
                    <span
                      title={`Expected xwOBA ${rate3(d.xwoba)}`}
                      style={{
                        position: 'absolute',
                        left: `${pExp}%`,
                        top: 4,
                        transform: 'translateX(-50%)',
                        width: 10,
                        height: 10,
                        borderRadius: '50%',
                        background: lineCol,
                        border: '1.5px solid #FFFFFF',
                      }}
                    />
                  </div>

                  <span
                    style={{
                      fontSize: 12,
                      fontWeight: 800,
                      textAlign: 'right',
                      color: positive ? C.goodText : C.badText,
                    }}
                  >
                    {signed3(d.gap)}
                  </span>
                </div>
              )
            })}
          </div>
        )
      )}

      {/* TAB 2: Approach 2x2 Quadrant */}
      {view === 'approach' && (
        data.approach.length === 0 ? (
          <div style={{ background: C.cream, border: `1px solid ${C.line}`, borderRadius: 10, padding: '20px 16px', fontSize: 13, color: C.mute, textAlign: 'center' }}>
            Not enough active regulars (80+ PA) for the Approach quadrant yet.
          </div>
        ) : (
          <div>
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 6, fontSize: 11, fontWeight: 800, color: C.mute, marginBottom: 6 }}>
              <span>Top-Right: Patient Power</span>
              <span>Top-Left: Free-Swinging Power</span>
              <span>Bottom-Right: Contact / Patient</span>
            </div>
            <div style={{ height: 270 }}>
              <ResponsiveContainer width="100%" height="100%">
                <ScatterChart margin={{ top: 12, right: 16, bottom: 20, left: 0 }}>
                  <CartesianGrid stroke={C.line} />
                  <ReferenceLine x={bbAvg} stroke={C.stone} strokeDasharray="4 4" />
                  <ReferenceLine y={powerAvg} stroke={C.stone} strokeDasharray="4 4" />
                  <XAxis
                    type="number"
                    dataKey="bbPct"
                    name="BB%"
                    unit="%"
                    tick={{ fontSize: 11.5, fontFamily: SANS, fill: C.ink, fontWeight: 600 }}
                    tickLine={{ stroke: C.lineStrong }}
                    axisLine={{ stroke: C.lineStrong }}
                    label={{ value: 'Walk % (Patience →)', position: 'insideBottom', offset: -12, fontSize: 11, fontFamily: SANS, fontWeight: 700, fill: C.mute }}
                  />
                  <YAxis
                    type="number"
                    dataKey="powerVal"
                    name={powerLabel}
                    tick={{ fontSize: 11.5, fontFamily: SANS, fill: C.ink, fontWeight: 600 }}
                    tickLine={false}
                    axisLine={false}
                    width={44}
                  />
                  <ZAxis type="number" dataKey="pa" range={[60, 240]} />
                  <Tooltip
                    cursor={{ strokeDasharray: '3 3', stroke: C.orange }}
                    content={({ active: isAct, payload }) => {
                      if (!isAct || !payload?.length) return null
                      const d = payload[0].payload as TeamOffenseLabData['approach'][number]
                      return (
                        <div style={{ background: C.surface, border: `1px solid ${C.lineStrong}`, borderRadius: 8, padding: '9px 12px', boxShadow: '0 8px 24px rgba(35,31,27,0.12)', fontFamily: SANS, fontSize: 12.5 }}>
                          <div style={{ fontWeight: 800, color: C.ink }}>{d.name} ({d.pos})</div>
                          <div style={{ fontWeight: 700, color: C.orangeText, marginTop: 2 }}>
                            BB% {d.bbPct.toFixed(1)}% · K% {d.kPct.toFixed(1)}% · {powerLabel} {d.powerVal.toFixed(1)}
                          </div>
                          <div style={{ fontSize: 11, color: C.mute, marginTop: 1 }}>{d.pa} PA</div>
                        </div>
                      )
                    }}
                  />
                  <Scatter
                    data={data.approach.map(d => ({ ...d, shortName: shortLastName(d.name) }))}
                    fill={C.orange}
                    fillOpacity={0.82}
                    stroke={C.surface}
                    strokeWidth={1.5}
                    isAnimationActive={false}
                  >
                    <LabelList
                      dataKey="shortName"
                      position="top"
                      offset={6}
                      style={{
                        fontSize: 10.5,
                        fontWeight: 700,
                        fill: C.ink,
                        paintOrder: 'stroke',
                        stroke: '#FFFFFF',
                        strokeWidth: 3,
                        strokeLinejoin: 'round',
                        pointerEvents: 'none',
                      }}
                    />
                  </Scatter>
                </ScatterChart>
              </ResponsiveContainer>
            </div>
          </div>
        )
      )}

      {/* TAB 3: 12-Count Leverage Grid (0-0 to 3-2) */}
      {view === 'counts' && (
        data.counts.length === 0 ? (
          <div style={{ background: C.cream, border: `1px solid ${C.line}`, borderRadius: 10, padding: '20px 16px', fontSize: 13, color: C.mute, textAlign: 'center' }}>
            Count splits unavailable right now.
          </div>
        ) : (
          <div style={{ display: 'grid', gap: 6 }}>
            <div style={{ display: 'grid', gridTemplateColumns: '44px repeat(3, minmax(0, 1fr))', gap: 6, fontSize: 10.5, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.06em', color: C.mute, textAlign: 'center' }}>
              <span />
              <span>0 Strikes</span>
              <span>1 Strike</span>
              <span>2 Strikes</span>
            </div>
            {[0, 1, 2, 3].map(balls => (
              <div key={balls} style={{ display: 'grid', gridTemplateColumns: '44px repeat(3, minmax(0, 1fr))', gap: 6, alignItems: 'stretch' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 800, color: C.mute }}>
                  {balls}B
                </div>
                {[0, 1, 2].map(strikes => {
                  const cell = countMap.get(`${balls}-${strikes}`)
                  const diff = cell?.ops != null && cell?.leagueOps != null ? cell.ops - cell.leagueOps : null
                  const bg =
                    diff == null
                      ? C.cream
                      : diff >= 0.035
                        ? C.orangeTint
                        : diff <= -0.035
                          ? C.blueTint
                          : C.cream
                  const border =
                    diff == null
                      ? C.line
                      : diff >= 0.035
                        ? C.orangeBorder
                        : diff <= -0.035
                          ? '#C8DDF5'
                          : C.line
                  const fg = diff == null ? C.ink : diff >= 0.035 ? C.orangeText : diff <= -0.035 ? C.blueText : C.ink
                  return (
                    <div
                      key={`${balls}-${strikes}`}
                      style={{
                        background: bg,
                        border: `1px solid ${border}`,
                        borderRadius: 8,
                        padding: '8px 6px',
                        textAlign: 'center',
                      }}
                    >
                      <div style={{ fontSize: 10, fontWeight: 800, color: C.mute }}>{balls}-{strikes}</div>
                      <div style={{ fontSize: 15, fontWeight: 800, color: fg, marginTop: 1 }}>
                        {rate3(cell?.ops ?? null)}
                      </div>
                      <div style={{ fontSize: 10, fontWeight: 700, color: C.mute }}>
                        {cell?.pa ? `${cell.pa} PA` : '—'}
                      </div>
                    </div>
                  )
                })}
              </div>
            ))}
          </div>
        )
      )}

      {/* TAB 4: Pitch-Type Diverging Bars (xwOBA vs .315 MLB avg) */}
      {view === 'pitches' && (
        data.pitchTypes.length === 0 ? (
          <div style={{ background: C.cream, border: `1px solid ${C.line}`, borderRadius: 10, padding: '20px 16px', fontSize: 13, color: C.mute, textAlign: 'center' }}>
            Pitch-type matchup splits unavailable right now.
          </div>
        ) : (
          <div style={{ display: 'grid', gap: 9 }}>
            {data.pitchTypes.map(pt => {
              const barPct = Math.min(50, (Math.abs(pt.delta) / maxPitchDelta) * 50)
              const positive = pt.delta >= 0
              return (
                <div
                  key={pt.code}
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'minmax(94px, 118px) minmax(0, 1fr) 52px 58px',
                    gap: 10,
                    alignItems: 'center',
                    padding: '8px 10px',
                    borderRadius: 8,
                    background: C.cream,
                    border: `1px solid ${C.line}`,
                  }}
                >
                  <div>
                    <div style={{ fontSize: 12.5, fontWeight: 800, color: C.ink }}>{pt.name}</div>
                    <div style={{ fontSize: 10.5, fontWeight: 600, color: C.mute }}>{pt.pa} PA</div>
                  </div>
                  <div style={{ position: 'relative', height: 10, borderRadius: 999, background: C.sand }}>
                    <div style={{ position: 'absolute', left: '50%', top: -2, bottom: -2, width: 1.5, background: C.body }} />
                    <div
                      style={{
                        position: 'absolute',
                        top: 0,
                        bottom: 0,
                        borderRadius: 999,
                        background: positive ? C.orange : C.blue,
                        ...(positive
                          ? { left: '50%', width: `${barPct}%` }
                          : { right: '50%', width: `${barPct}%` }),
                      }}
                    />
                  </div>
                  <span style={{ fontSize: 13, fontWeight: 800, color: positive ? C.orangeText : C.blueText, textAlign: 'right' }}>
                    {rate3(pt.xwoba)}
                  </span>
                  <span style={{ fontSize: 11, fontWeight: 700, color: C.mute, textAlign: 'right' }}>
                    {pt.whiffPct != null ? `${pt.whiffPct.toFixed(0)}% W` : '—'}
                  </span>
                </div>
              )
            })}
            <div style={{ fontSize: 11, fontWeight: 700, color: C.mute }}>
              Center line = .315 MLB avg xwOBA · Orange = above MLB avg · Blue = below · Right column = Whiff %
            </div>
          </div>
        )
      )}

      <ChartDeskActions
        teamName={teamName}
        teamSlug={teamSlug}
        chartId={`offense-${view}`}
        metricLabel={
          view === 'luck'
            ? 'Lineup xwOBA vs wOBA'
            : view === 'approach'
              ? 'Lineup Approach'
              : view === 'counts'
                ? 'Count Leverage OPS'
                : 'Pitch-Type xwOBA'
        }
        currentDisplay={
          view === 'luck' && data.dumbbells[0]
            ? `${data.dumbbells[0].name} (${signed3(data.dumbbells[0].gap)})`
            : view === 'pitches' && data.pitchTypes[0]
              ? `${data.pitchTypes[0].name} (${rate3(data.pitchTypes[0].xwoba)})`
              : 'Team Offense'
        }
        defaultThreshold={0.32}
        unit="xwOBA"
        step={0.01}
      />
    </div>
  )
}
