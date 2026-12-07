'use client'

// src/components/team/RunningVisualLab.tsx
//
// Compact 4-tab interactive visual lab for the Team Defense & Running tab
// (zero scroll wall — all 4 baserunning diagnostics live in ONE card slot):
//   1. Leads at 1B         — Primary + Secondary lead distance off first base vs MLB
//   2. Steal Counts        — 12-Count Steal Grid (0-0..3-2) + Outs & Score Margin (For / Against)
//   3. Speed vs Aggression — Sprint Speed (ft/s) vs Steal Attempts per 100 Chances 2x2 Scatter
//   4. Runners & XB        — By-Base breakdown (2B/3B/Home) + Runner Leaderboard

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
import type { TeamDefenseLabData } from '@/lib/team-profile/defense-lab'
import ChartDeskActions from './ChartDeskActions'
import { C, SANS } from './ui'

type ViewKey = 'leads' | 'counts' | 'scatter' | 'runners'

const VIEWS: { key: ViewKey; label: string; blurb: string }[] = [
  {
    key: 'leads',
    label: 'Leads at 1B',
    blurb: 'Statcast primary lead (navy) and secondary lead (orange) in feet off first base vs MLB averages.',
  },
  {
    key: 'counts',
    label: 'Steal Counts',
    blurb: 'Count before the pitch on every steal attempt (0-0 to 3-2), shaded by attempt share vs MLB.',
  },
  {
    key: 'scatter',
    label: 'Speed vs Aggression',
    blurb: 'Sprint speed (ft/s) vs steal attempts per 100 first-base chances against MLB crosshairs.',
  },
  {
    key: 'runners',
    label: 'Runners & XB',
    blurb: 'Target-base breakdown (2B / 3B / Home), 90ft home-to-1st splits, and extra-base runs.',
  },
]

const NAVY = '#0D3B66'
const COOL_BLUE = '#3F7CC4'

function shortLastName(full: string): string {
  const parts = full.trim().split(/\s+/)
  if (parts.length <= 1) return full
  const last = parts[parts.length - 1]
  if (/^(Jr\.?|Sr\.?|II|III|IV)$/i.test(last) && parts.length >= 2) {
    return parts[parts.length - 2]
  }
  return last
}

function fmtFt(v: number | null) {
  return v == null ? '—' : `${v.toFixed(1)} ft`
}

function fmtSigned(v: number | null, suffix = '') {
  if (v == null) return '—'
  return `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(1)}${suffix}`
}

export default function RunningVisualLab({
  data,
  teamName,
  teamSlug,
}: {
  data: TeamDefenseLabData
  teamName: string
  teamSlug: string
}) {
  const leadRunners = data.runners
    .filter(r => r.primaryLead != null && r.chances >= 15)
    .sort((a, b) => (b.secondaryLead ?? b.primaryLead ?? 0) - (a.secondaryLead ?? a.primaryLead ?? 0))
    .slice(0, 10)

  const defaultView: ViewKey =
    leadRunners.length > 0
      ? 'leads'
      : data.running && data.running.totalAttempts > 0
        ? 'counts'
        : data.runners.length > 0
          ? 'runners'
          : 'counts'

  const [view, setView] = useState<ViewKey>(defaultView)
  const [stealSide, setStealSide] = useState<'running' | 'against'>('running')

  const activeMeta = VIEWS.find(v => v.key === view) ?? VIEWS[0]
  const activeSteal = stealSide === 'running' ? data.running : data.against

  // Lead chart scale (feet off 1B)
  const maxLeadFt = Math.max(
    22,
    ...leadRunners.map(r => Math.max(r.primaryLead ?? 0, r.secondaryLead ?? 0) + 1.5),
    (data.mlbAvgSecondaryLead ?? 17) + 3,
  )
  const ftToPct = (ft: number) => Math.max(0, Math.min(100, (ft / maxLeadFt) * 100))

  // Scatter data: sprintSpeed vs attPer100
  const scatterRows = data.runners
    .filter(r => r.sprintSpeed != null && r.attPer100 != null)
    .map(r => ({
      ...r,
      shortName: shortLastName(r.name),
      x: r.sprintSpeed as number,
      y: r.attPer100 as number,
      z: Math.max(1, r.sb + r.cs),
    }))
  const avgSprint = 27.0
  const avgAttRate =
    scatterRows.length > 0
      ? Math.round((scatterRows.reduce((s, r) => s + r.y, 0) / scatterRows.length) * 10) / 10
      : 6.5
  const scatterXMax = Math.max(30.5, ...scatterRows.map(r => r.x + 0.5))
  const scatterXMin = Math.min(24.5, ...scatterRows.map(r => r.x - 0.5))
  const rawMaxY = Math.max(0, ...scatterRows.map(r => r.y))
  const scatterYMax = Math.max(4, Math.ceil((rawMaxY + 1) / 2) * 2)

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
        .rl-tabs {
          display: flex;
          flex-wrap: wrap;
          gap: 6px;
          align-items: center;
          justify-content: space-between;
          margin-bottom: 12px;
        }
        .rl-seg {
          display: inline-flex;
          flex-wrap: wrap;
          gap: 4px;
          padding: 3px;
          border-radius: 9px;
          background: ${C.cream};
          border: 1px solid ${C.line};
        }
        .rl-tab {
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
        .rl-tab[data-active="true"] {
          background: ${C.surface};
          color: ${C.ink};
          box-shadow: 0 1px 4px rgba(35, 31, 27, 0.08);
        }
        .rl-lead-strip {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 8px;
          margin-bottom: 12px;
        }
        .rl-lead-row {
          display: grid;
          grid-template-columns: 128px minmax(0, 1fr) 92px;
          gap: 10px;
          align-items: center;
          padding: 6px 0;
          border-top: 1px solid ${C.line};
        }
        .rl-steal-hero {
          display: grid;
          grid-template-columns: 270px minmax(0, 1fr);
          gap: 14px;
          align-items: stretch;
          margin-bottom: 12px;
        }
        .rl-count-grid {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 6px;
        }
        .rl-outs-row {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 6px;
        }
        .rl-margin-row {
          display: grid;
          grid-template-columns: repeat(5, minmax(0, 1fr));
          gap: 6px;
        }
        .rl-base-row {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 8px;
          margin-bottom: 12px;
        }
        @media (max-width: 720px) {
          .rl-steal-hero {
            grid-template-columns: 1fr;
          }
          .rl-lead-strip {
            grid-template-columns: 1fr;
          }
          .rl-lead-row {
            grid-template-columns: 102px minmax(0, 1fr) 74px;
            gap: 7px;
          }
          .rl-margin-row {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
        }
      `}</style>

      {/* Switcher Header + Desk Actions */}
      <div className="rl-tabs">
        <div className="rl-seg" role="tablist" aria-label="Running game visual views">
          {VIEWS.map(v => (
            <button
              key={v.key}
              type="button"
              role="tab"
              aria-selected={view === v.key}
              data-active={view === v.key}
              className="rl-tab"
              onClick={() => setView(v.key)}
            >
              {v.label}
            </button>
          ))}
        </div>

        <ChartDeskActions
          teamName={teamName}
          teamSlug={teamSlug}
          chartId={`running-lab-${view}`}
          metricLabel={view === 'leads' ? 'Primary lead (ft)' : view === 'counts' ? 'Steal success %' : 'Sprint speed (ft/s)'}
          currentDisplay={
            view === 'leads'
              ? fmtFt(data.teamAvgPrimaryLead)
              : view === 'counts'
                ? activeSteal?.successRate != null
                  ? `${Math.round(activeSteal.successRate)}%`
                  : '—'
                : `${avgSprint.toFixed(1)} ft/s`
          }
          defaultThreshold={view === 'leads' ? 11.5 : view === 'counts' ? 80 : 28.0}
          unit={view === 'leads' ? 'ft' : view === 'counts' ? '%' : 'ft/s'}
          step={view === 'counts' ? 1 : 0.1}
        />
      </div>

      <p style={{ margin: '0 0 12px', fontSize: 12.5, color: C.mute, lineHeight: 1.45 }}>
        {activeMeta.blurb}
      </p>

      {/* VIEW 1: Leads at 1B (True-Scale 90ft Basepath SVG + Per-Runner Bars) */}
      {view === 'leads' && (
        <div>
          {/* Visual 90-ft 1B -> 2B Basepath Diagram */}
          {data.teamAvgPrimaryLead != null && (
            <div
              style={{
                background: C.cream,
                border: `1px solid ${C.line}`,
                borderRadius: 10,
                padding: '10px 12px 8px',
                marginBottom: 12,
              }}
            >
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'baseline', gap: 6, marginBottom: 4 }}>
                <span style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase', color: C.mute }}>
                  True-scale 90-ft basepath · 1B to 2B
                </span>
                <span style={{ fontSize: 11.5, fontWeight: 700, color: C.body }}>
                  {data.teamAvgSecondaryLead != null
                    ? `${(90 - data.teamAvgSecondaryLead).toFixed(1)} ft left to 2B after release`
                    : `${(90 - data.teamAvgPrimaryLead).toFixed(1)} ft to 2B`}
                </span>
              </div>
              {(() => {
                const x0 = 36
                const x90 = 604
                const span = x90 - x0
                const xFt = (ft: number) => x0 + (Math.max(0, Math.min(90, ft)) / 90) * span
                const pX = xFt(data.teamAvgPrimaryLead)
                const sX = xFt(data.teamAvgSecondaryLead ?? data.teamAvgPrimaryLead)
                const mlbPX = data.mlbAvgPrimaryLead != null ? xFt(data.mlbAvgPrimaryLead) : null
                const mlbSX = data.mlbAvgSecondaryLead != null ? xFt(data.mlbAvgSecondaryLead) : null
                return (
                  <svg viewBox="0 0 640 88" width="100%" style={{ display: 'block', overflow: 'visible' }} role="img" aria-label="90-foot basepath lead distance diagram">
                    {/* Dirt basepath track */}
                    <rect x={x0} y={40} width={span} height={14} rx={7} fill="#EFE9DC" stroke={C.line} strokeWidth={1} />
                    {/* Secondary lead extension (orange) */}
                    <rect x={x0} y={40} width={Math.max(0, sX - x0)} height={14} rx={7} fill="rgba(255, 87, 34, 0.30)" stroke={C.orange} strokeWidth={1.2} />
                    {/* Primary lead (navy) */}
                    <rect x={x0} y={40} width={Math.max(0, pX - x0)} height={14} rx={7} fill={NAVY} />
                    {/* Distance ticks every 15 ft */}
                    {[0, 15, 30, 45, 60, 75, 90].map(ft => {
                      const tx = xFt(ft)
                      return (
                        <g key={ft}>
                          <line x1={tx} y1={56} x2={tx} y2={62} stroke={C.lineStrong} strokeWidth={1} />
                          <text x={tx} y={76} textAnchor="middle" fontSize={10} fontWeight={700} fill={C.mute}>
                            {ft === 0 ? '1B' : ft === 90 ? '2B (90ft)' : `${ft}ft`}
                          </text>
                        </g>
                      )
                    })}
                    {/* MLB avg dashed reference ticks */}
                    {mlbPX != null && <line x1={mlbPX} y1={34} x2={mlbPX} y2={58} stroke={C.mute} strokeWidth={1.5} strokeDasharray="3 2" />}
                    {mlbSX != null && <line x1={mlbSX} y1={34} x2={mlbSX} y2={58} stroke={C.orangeText} strokeWidth={1.5} strokeDasharray="3 2" />}
                    {/* 1B & 2B white bases (rotated squares) */}
                    <rect x={x0 - 7} y={40} width={14} height={14} transform={`rotate(45 ${x0} 47)`} fill="#FFFFFF" stroke={C.ink} strokeWidth={1.8} />
                    <rect x={x90 - 7} y={40} width={14} height={14} transform={`rotate(45 ${x90} 47)`} fill="#FFFFFF" stroke={C.ink} strokeWidth={1.8} />
                    {/* Primary lead runner dot & label */}
                    <circle cx={pX} cy={47} r={5} fill="#FFFFFF" stroke={NAVY} strokeWidth={2.5} />
                    <text x={pX} y={20} textAnchor="middle" fontSize={11} fontWeight={800} fill={NAVY}>
                      1° {data.teamAvgPrimaryLead.toFixed(1)}ft
                    </text>
                    <line x1={pX} y1={24} x2={pX} y2={40} stroke={NAVY} strokeWidth={1.2} />
                    {/* Secondary lead marker & label */}
                    {data.teamAvgSecondaryLead != null && (
                      <>
                        <circle cx={sX} cy={47} r={5} fill={C.orange} stroke="#FFFFFF" strokeWidth={2} />
                        <text x={Math.max(sX + 22, pX + 58)} y={20} textAnchor="middle" fontSize={11} fontWeight={800} fill={C.orangeText}>
                          2° {data.teamAvgSecondaryLead.toFixed(1)}ft
                        </text>
                        <line x1={sX} y1={24} x2={sX} y2={40} stroke={C.orange} strokeWidth={1.2} />
                      </>
                    )}
                    {/* Remaining sprint arrow */}
                    <line x1={sX + 12} y1={47} x2={x90 - 16} y2={47} stroke={C.mute} strokeWidth={1.2} strokeDasharray="4 4" />
                  </svg>
                )
              })()}
            </div>
          )}

          <div className="rl-lead-strip">
            <div style={{ background: C.cream, border: `1px solid ${C.line}`, borderRadius: 8, padding: '9px 11px' }}>
              <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase', color: C.mute }}>
                Club avg primary lead
              </div>
              <div style={{ fontSize: 18, fontWeight: 800, color: NAVY, marginTop: 2 }}>
                {fmtFt(data.teamAvgPrimaryLead)}
              </div>
              <div style={{ fontSize: 11, color: C.mute }}>
                MLB avg {fmtFt(data.mlbAvgPrimaryLead)}
              </div>
            </div>

            <div style={{ background: C.cream, border: `1px solid ${C.line}`, borderRadius: 8, padding: '9px 11px' }}>
              <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase', color: C.mute }}>
                Club avg secondary lead
              </div>
              <div style={{ fontSize: 18, fontWeight: 800, color: C.orangeText, marginTop: 2 }}>
                {fmtFt(data.teamAvgSecondaryLead)}
              </div>
              <div style={{ fontSize: 11, color: C.mute }}>
                MLB avg {fmtFt(data.mlbAvgSecondaryLead)}
              </div>
            </div>

            <div style={{ background: C.cream, border: `1px solid ${C.line}`, borderRadius: 8, padding: '9px 11px' }}>
              <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase', color: C.mute }}>
                Pitching staff lead allowed
              </div>
              <div style={{ fontSize: 18, fontWeight: 800, color: C.ink, marginTop: 2 }}>
                {fmtFt(data.staffAvgPrimaryAllowed)}
                {data.staffAvgSecondaryAllowed != null ? ` / ${data.staffAvgSecondaryAllowed.toFixed(1)}` : ''}
              </div>
              <div style={{ fontSize: 11, color: C.mute }}>
                MLB {fmtFt(data.mlbStaffPrimaryAllowed)} / {data.mlbStaffSecondaryAllowed != null ? `${data.mlbStaffSecondaryAllowed.toFixed(1)} ft` : '—'}
              </div>
            </div>
          </div>

          {leadRunners.length === 0 ? (
            <div style={{ padding: '18px 14px', borderRadius: 8, background: C.cream, color: C.mute, fontSize: 13 }}>
              Statcast 1B lead-distance rows are not populated for this roster yet.
            </div>
          ) : (
            <div>
              {/* Scale legend */}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, fontSize: 11, fontWeight: 700, color: C.mute, marginBottom: 8 }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <span style={{ width: 10, height: 10, borderRadius: 2, background: NAVY, display: 'inline-block' }} />
                  Primary lead (before pitch)
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <span style={{ width: 10, height: 10, borderRadius: 2, background: C.orange, display: 'inline-block' }} />
                  Secondary lead (on release)
                </span>
                {data.mlbAvgPrimaryLead != null && (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                    <span style={{ width: 12, borderTop: `2px dashed ${C.mute}`, display: 'inline-block' }} />
                    MLB avg ({data.mlbAvgPrimaryLead.toFixed(1)} / {data.mlbAvgSecondaryLead?.toFixed(1) ?? '—'} ft)
                  </span>
                )}
              </div>

              {leadRunners.map(r => {
                const pW = r.primaryLead != null ? ftToPct(r.primaryLead) : 0
                const sW = r.secondaryLead != null ? ftToPct(r.secondaryLead) : pW
                const mlbP = data.mlbAvgPrimaryLead != null ? ftToPct(data.mlbAvgPrimaryLead) : null
                const mlbS = data.mlbAvgSecondaryLead != null ? ftToPct(data.mlbAvgSecondaryLead) : null
                return (
                  <div key={r.id} className="rl-lead-row">
                    <div style={{ minWidth: 0 }}>
                      <Link
                        href={labPath('batting', r.id, r.name)}
                        style={{
                          fontSize: 12.5,
                          fontWeight: 800,
                          color: C.ink,
                          textDecoration: 'none',
                          display: 'block',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {r.name}
                      </Link>
                      <div style={{ fontSize: 10.5, color: C.mute }}>
                        {r.sb}-{r.cs} SB · {r.chances} opp{r.sprintSpeed != null ? ` · ${r.sprintSpeed} ft/s` : ''}
                      </div>
                    </div>

                    {/* Visual baseline track off 1B */}
                    <div
                      style={{
                        position: 'relative',
                        height: 22,
                        background: C.cream,
                        border: `1px solid ${C.line}`,
                        borderRadius: 6,
                        overflow: 'hidden',
                      }}
                    >
                      {/* Secondary lead full bar (orange) */}
                      <div
                        style={{
                          position: 'absolute',
                          left: 0,
                          top: 4,
                          bottom: 4,
                          width: `${sW}%`,
                          background: 'rgba(255, 87, 34, 0.30)',
                          borderRight: `2px solid ${C.orange}`,
                          borderRadius: '0 4px 4px 0',
                        }}
                      />
                      {/* Primary lead bar (navy) */}
                      <div
                        style={{
                          position: 'absolute',
                          left: 0,
                          top: 4,
                          bottom: 4,
                          width: `${pW}%`,
                          background: NAVY,
                          borderRadius: '0 3px 3px 0',
                        }}
                      />
                      {/* MLB Primary marker */}
                      {mlbP != null && (
                        <div
                          title={`MLB avg primary: ${data.mlbAvgPrimaryLead?.toFixed(1)} ft`}
                          style={{
                            position: 'absolute',
                            left: `${mlbP}%`,
                            top: 0,
                            bottom: 0,
                            borderLeft: `1.5px dashed ${C.mute}`,
                          }}
                        />
                      )}
                      {/* MLB Secondary marker */}
                      {mlbS != null && (
                        <div
                          title={`MLB avg secondary: ${data.mlbAvgSecondaryLead?.toFixed(1)} ft`}
                          style={{
                            position: 'absolute',
                            left: `${mlbS}%`,
                            top: 0,
                            bottom: 0,
                            borderLeft: `1.5px dashed ${C.orangeText}`,
                          }}
                        />
                      )}
                    </div>

                    <div style={{ textAlign: 'right', fontSize: 12, lineHeight: 1.25 }}>
                      <b style={{ color: NAVY }}>{r.primaryLead?.toFixed(1) ?? '—'}</b>
                      <span style={{ color: C.mute }}> / </span>
                      <b style={{ color: C.orangeText }}>{r.secondaryLead?.toFixed(1) ?? '—'}</b>
                      <div style={{ fontSize: 10, color: C.mute }}>ft off 1B</div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* VIEW 2: 12-Count Steal Grid + Outs & Score Margin */}
      {view === 'counts' && (
        <div>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 10 }}>
            <div className="rl-seg" role="group" aria-label="Steal perspective">
              <button
                type="button"
                className="rl-tab"
                data-active={stealSide === 'running'}
                onClick={() => setStealSide('running')}
              >
                Club running ({data.running?.totalAttempts ?? 0})
              </button>
              <button
                type="button"
                className="rl-tab"
                data-active={stealSide === 'against'}
                onClick={() => setStealSide('against')}
              >
                Against defense ({data.against?.totalAttempts ?? 0})
              </button>
            </div>

            {activeSteal && activeSteal.totalAttempts > 0 && (
              <div style={{ fontSize: 12, color: C.body }}>
                <b style={{ color: C.ink }}>
                  {activeSteal.totalSuccesses}–{activeSteal.totalCaught}
                </b>{' '}
                ({activeSteal.successRate?.toFixed(1) ?? '—'}% vs MLB {activeSteal.mlbSuccessRate?.toFixed(1) ?? '—'}%)
              </div>
            )}
          </div>

          {!activeSteal || activeSteal.totalAttempts === 0 ? (
            <div style={{ padding: '18px 14px', borderRadius: 8, background: C.cream, color: C.mute, fontSize: 13 }}>
              No pitch-level steal-attempt log rows loaded for this club yet.
            </div>
          ) : (
            <>
              {/* Visual Steal Diamond + Visual Outs & Score Margin Bars */}
              <div className="rl-steal-hero">
                {(() => {
                  const b2 = activeSteal.byBase.find(b => b.base === '2B') ?? { base: '2B', n: 0, ok: 0, rate: null, mlbRate: null }
                  const b3 = activeSteal.byBase.find(b => b.base === '3B') ?? { base: '3B', n: 0, ok: 0, rate: null, mlbRate: null }
                  const bH = activeSteal.byBase.find(b => b.base === 'HOME') ?? { base: 'HOME', n: 0, ok: 0, rate: null, mlbRate: null }
                  const maxBaseN = Math.max(1, b2.n, b3.n, bH.n)
                  const arcW = (n: number) => (n === 0 ? 1.5 : 2.5 + (n / maxBaseN) * 4.5)
                  const arcColor = (r: number | null, mlbR: number | null, n: number) => {
                    if (n === 0) return C.lineStrong
                    if (r != null && mlbR != null) return r >= mlbR ? C.orange : COOL_BLUE
                    return NAVY
                  }
                  return (
                    <div
                      style={{
                        background: C.cream,
                        border: `1px solid ${C.line}`,
                        borderRadius: 10,
                        padding: '10px 10px 8px',
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'space-between',
                      }}
                    >
                      <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase', color: C.mute }}>
                        Steal paths · volume &amp; success
                      </div>
                      <svg viewBox="0 0 260 210" width="100%" style={{ display: 'block', maxHeight: 205 }} role="img" aria-label="Baseball diamond showing stolen base paths">
                        <defs>
                          <marker id="sb-arrow-orange" viewBox="0 0 8 8" refX="6" refY="4" markerWidth="5" markerHeight="5" orient="auto">
                            <path d="M0,1 L7,4 L0,7 Z" fill={C.orange} />
                          </marker>
                          <marker id="sb-arrow-blue" viewBox="0 0 8 8" refX="6" refY="4" markerWidth="5" markerHeight="5" orient="auto">
                            <path d="M0,1 L7,4 L0,7 Z" fill={COOL_BLUE} />
                          </marker>
                          <marker id="sb-arrow-navy" viewBox="0 0 8 8" refX="6" refY="4" markerWidth="5" markerHeight="5" orient="auto">
                            <path d="M0,1 L7,4 L0,7 Z" fill={NAVY} />
                          </marker>
                        </defs>
                        {/* Infield grass diamond */}
                        <polygon points="130,30 220,108 130,186 40,108" fill="#EFE9DC" stroke={C.lineStrong} strokeWidth={1.5} />
                        {/* Steal arc: 1B -> 2B */}
                        <path
                          d="M 215 101 Q 196 54 140 34"
                          fill="none"
                          stroke={arcColor(b2.rate, b2.mlbRate, b2.n)}
                          strokeWidth={arcW(b2.n)}
                          strokeDasharray={b2.n === 0 ? '4 4' : undefined}
                          markerEnd={b2.n > 0 ? (b2.rate != null && b2.mlbRate != null && b2.rate >= b2.mlbRate ? 'url(#sb-arrow-orange)' : 'url(#sb-arrow-blue)') : undefined}
                        />
                        {/* Steal arc: 2B -> 3B */}
                        <path
                          d="M 120 34 Q 64 54 45 101"
                          fill="none"
                          stroke={arcColor(b3.rate, b3.mlbRate, b3.n)}
                          strokeWidth={arcW(b3.n)}
                          strokeDasharray={b3.n === 0 ? '4 4' : undefined}
                          markerEnd={b3.n > 0 ? (b3.rate != null && b3.mlbRate != null && b3.rate >= b3.mlbRate ? 'url(#sb-arrow-orange)' : 'url(#sb-arrow-blue)') : undefined}
                        />
                        {/* Steal arc: 3B -> Home */}
                        <path
                          d="M 46 116 Q 66 164 120 182"
                          fill="none"
                          stroke={arcColor(bH.rate, bH.mlbRate, bH.n)}
                          strokeWidth={arcW(bH.n)}
                          strokeDasharray={bH.n === 0 ? '4 4' : undefined}
                          markerEnd={bH.n > 0 ? 'url(#sb-arrow-navy)' : undefined}
                        />
                        {/* Bases */}
                        <rect x={123} y={23} width={14} height={14} transform="rotate(45 130 30)" fill="#FFFFFF" stroke={C.ink} strokeWidth={1.8} />
                        <rect x={213} y={101} width={14} height={14} transform="rotate(45 220 108)" fill="#FFFFFF" stroke={C.ink} strokeWidth={1.8} />
                        <rect x={33} y={101} width={14} height={14} transform="rotate(45 40 108)" fill="#FFFFFF" stroke={C.ink} strokeWidth={1.8} />
                        <polygon points="130,194 123,187 123,180 137,180 137,187" fill="#FFFFFF" stroke={C.ink} strokeWidth={1.8} />
                        {/* Base labels */}
                        <text x={130} y={16} textAnchor="middle" fontSize={10} fontWeight={800} fill={C.mute}>2B</text>
                        <text x={241} y={112} textAnchor="middle" fontSize={10} fontWeight={800} fill={C.mute}>1B</text>
                        <text x={19} y={112} textAnchor="middle" fontSize={10} fontWeight={800} fill={C.mute}>3B</text>
                        {/* Center readout */}
                        <text x={130} y={103} textAnchor="middle" fontSize={20} fontWeight={800} fill={C.ink}>
                          {activeSteal.successRate != null ? `${Math.round(activeSteal.successRate)}%` : '—'}
                        </text>
                        <text x={130} y={119} textAnchor="middle" fontSize={10.5} fontWeight={700} fill={C.mute}>
                          {activeSteal.totalSuccesses}–{activeSteal.totalCaught} safe
                        </text>
                        <text x={130} y={133} textAnchor="middle" fontSize={9.5} fontWeight={700} fill={C.mute}>
                          MLB {activeSteal.mlbSuccessRate != null ? `${Math.round(activeSteal.mlbSuccessRate)}%` : '—'}
                        </text>
                        {/* Callout pills on each path */}
                        <g>
                          <rect x={174} y={34} width={78} height={24} rx={5} fill="#FFFFFF" stroke={C.line} />
                          <text x={213} y={45} textAnchor="middle" fontSize={9.5} fontWeight={800} fill={C.ink}>
                            2B: {b2.ok}–{b2.n - b2.ok}
                          </text>
                          <text x={213} y={55} textAnchor="middle" fontSize={8.5} fontWeight={700} fill={C.mute}>
                            {b2.rate != null ? `${Math.round(b2.rate)}%` : '0 att'}
                          </text>
                        </g>
                        <g>
                          <rect x={8} y={34} width={78} height={24} rx={5} fill="#FFFFFF" stroke={C.line} />
                          <text x={47} y={45} textAnchor="middle" fontSize={9.5} fontWeight={800} fill={C.ink}>
                            3B: {b3.ok}–{b3.n - b3.ok}
                          </text>
                          <text x={47} y={55} textAnchor="middle" fontSize={8.5} fontWeight={700} fill={C.mute}>
                            {b3.rate != null ? `${Math.round(b3.rate)}%` : '0 att'}
                          </text>
                        </g>
                        {bH.n > 0 && (
                          <g>
                            <rect x={16} y={154} width={68} height={20} rx={5} fill="#FFFFFF" stroke={C.line} />
                            <text x={50} y={167} textAnchor="middle" fontSize={9} fontWeight={800} fill={NAVY}>
                              HM: {bH.ok}–{bH.n - bH.ok}
                            </text>
                          </g>
                        )}
                      </svg>
                      <div style={{ display: 'flex', justifyContent: 'center', gap: 10, fontSize: 10, fontWeight: 700, color: C.mute }}>
                        <span><b style={{ color: C.orangeText }}>Orange</b> ≥ MLB SB%</span>
                        <span>·</span>
                        <span><b style={{ color: COOL_BLUE }}>Blue</b> &lt; MLB</span>
                      </div>
                    </div>
                  )
                })()}

                {/* Visual Outs & Score Margin Distribution Bars */}
                <div style={{ display: 'grid', gap: 10, alignContent: 'space-between' }}>
                  <div style={{ background: C.cream, border: `1px solid ${C.line}`, borderRadius: 10, padding: '10px 12px' }}>
                    <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase', color: C.mute, marginBottom: 8 }}>
                      When they run · By outs (share vs MLB)
                    </div>
                    <div style={{ display: 'grid', gap: 7 }}>
                      {activeSteal.byOuts.map(o => (
                        <div key={o.label} style={{ display: 'grid', gridTemplateColumns: '48px minmax(0, 1fr) 74px', gap: 8, alignItems: 'center' }}>
                          <span style={{ fontSize: 11.5, fontWeight: 800, color: C.body }}>{o.label}</span>
                          <div style={{ position: 'relative', height: 12, background: C.sand, borderRadius: 999, overflow: 'hidden' }}>
                            <div
                              style={{
                                width: `${Math.min(100, o.sharePct)}%`,
                                height: '100%',
                                background: o.sharePct >= o.mlbSharePct ? C.orange : NAVY,
                                borderRadius: 999,
                              }}
                            />
                            <div
                              title={`MLB avg ${o.mlbSharePct.toFixed(0)}%`}
                              style={{
                                position: 'absolute',
                                left: `${Math.min(99, o.mlbSharePct)}%`,
                                top: 0,
                                bottom: 0,
                                borderLeft: `2px solid ${C.ink}`,
                              }}
                            />
                          </div>
                          <span style={{ fontSize: 11, fontWeight: 800, color: C.ink, textAlign: 'right' }}>
                            {o.ok}–{o.n - o.ok} <span style={{ color: C.mute, fontWeight: 600 }}>({o.sharePct.toFixed(0)}%)</span>
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div style={{ background: C.cream, border: `1px solid ${C.line}`, borderRadius: 10, padding: '10px 12px' }}>
                    <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase', color: C.mute, marginBottom: 8 }}>
                      By score margin
                    </div>
                    <div style={{ display: 'grid', gap: 6 }}>
                      {activeSteal.byMargin.map(m => (
                        <div key={m.key} style={{ display: 'grid', gridTemplateColumns: '64px minmax(0, 1fr) 74px', gap: 8, alignItems: 'center' }}>
                          <span style={{ fontSize: 11, fontWeight: 700, color: C.body }}>{m.label}</span>
                          <div style={{ height: 10, background: C.sand, borderRadius: 999, overflow: 'hidden' }}>
                            <div
                              style={{
                                width: `${Math.min(100, m.sharePct * 1.6)}%`,
                                height: '100%',
                                background: m.key === 'tied' || m.key === 'lead12' ? C.orange : COOL_BLUE,
                                borderRadius: 999,
                              }}
                            />
                          </div>
                          <span style={{ fontSize: 11, fontWeight: 800, color: C.ink, textAlign: 'right' }}>
                            {m.ok}–{m.n - m.ok} <span style={{ color: C.mute, fontWeight: 600 }}>({m.sharePct.toFixed(0)}%)</span>
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* 12-Count Steal Heatmap with visual volume + safe/caught bars */}
              <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase', color: C.mute, marginBottom: 6 }}>
                12-count steal matrix (bar = safe vs caught · shade = volume vs MLB)
              </div>
              <div className="rl-count-grid">
                {(() => {
                  const maxCountAtt = Math.max(1, ...activeSteal.byCount.map(x => x.attempts))
                  return activeSteal.byCount.map(c => {
                    const hot = c.diffSharePct >= 2.5 && c.attempts >= 3
                    const cold = c.diffSharePct <= -2.5
                    const bg = hot ? '#FFF2EC' : cold ? '#EEF4FB' : C.cream
                    const border = hot ? '#FFD4C2' : cold ? '#C9DDF3' : C.line
                    const accent = hot ? C.orangeText : cold ? COOL_BLUE : C.ink
                    const volPct = (c.attempts / maxCountAtt) * 100
                    const safeFrac = c.attempts > 0 ? (c.successes / c.attempts) * 100 : 0
                    return (
                      <div
                        key={c.count}
                        style={{
                          background: bg,
                          border: `1px solid ${border}`,
                          borderRadius: 8,
                          padding: '8px 9px',
                          opacity: c.attempts === 0 ? 0.52 : 1,
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                          <span style={{ fontSize: 11, fontWeight: 800, color: C.mute }}>{c.count}</span>
                          <span style={{ fontSize: 10.5, fontWeight: 800, color: accent }}>
                            {c.sharePct.toFixed(0)}%
                          </span>
                        </div>
                        <div style={{ fontSize: 15, fontWeight: 800, color: C.ink, marginTop: 2 }}>
                          {c.successes}–{c.caught}
                        </div>
                        {/* Visual proportional volume bar split into safe (green/navy) vs caught (red) */}
                        <div style={{ height: 6, background: C.sand, borderRadius: 999, overflow: 'hidden', marginTop: 5 }}>
                          <div style={{ width: `${volPct}%`, height: '100%', display: 'flex' }}>
                            <div style={{ width: `${safeFrac}%`, height: '100%', background: hot ? C.orange : NAVY }} />
                            <div style={{ width: `${100 - safeFrac}%`, height: '100%', background: C.badText }} />
                          </div>
                        </div>
                        <div style={{ fontSize: 10, color: C.mute, marginTop: 3 }}>
                          {c.rate != null ? `${Math.round(c.rate)}% safe` : 'No att'} · MLB {c.mlbSharePct.toFixed(0)}%
                        </div>
                      </div>
                    )
                  })
                })()}
              </div>
            </>
          )}
        </div>
      )}

      {/* VIEW 3: Speed vs Aggression 2x2 Quadrant Scatter */}
      {view === 'scatter' && (
        <div>
          {scatterRows.length === 0 ? (
            <div style={{ padding: '18px 14px', borderRadius: 8, background: C.cream, color: C.mute, fontSize: 13 }}>
              Need active runners with both Statcast sprint speed and 25+ first-base chances to plot this quadrant.
            </div>
          ) : (
            <>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, fontSize: 11, fontWeight: 700, color: C.mute, marginBottom: 6 }}>
                <span>Top-Right: Green-light burners</span>
                <span>·</span>
                <span>Top-Left: Tactical thieves</span>
                <span>·</span>
                <span>Bottom-Right: Fast &amp; conservative</span>
              </div>
              <div style={{ width: '100%', height: 220 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <ScatterChart margin={{ top: 12, right: 16, bottom: 22, left: 2 }}>
                    <CartesianGrid stroke={C.line} strokeDasharray="3 3" />
                    <XAxis
                      type="number"
                      dataKey="x"
                      name="Sprint speed"
                      domain={[scatterXMin, scatterXMax]}
                      tick={{ fontSize: 11, fill: C.mute }}
                      tickFormatter={(v: number) => `${v.toFixed(1)}`}
                      label={{ value: 'Sprint speed (ft/s)', position: 'insideBottom', offset: -12, fontSize: 11, fill: C.mute }}
                    />
                    <YAxis
                      type="number"
                      dataKey="y"
                      name="Att / 100"
                      domain={[0, scatterYMax]}
                      tick={{ fontSize: 11, fill: C.mute }}
                      width={42}
                      label={{ value: 'Att / 100 opp', angle: -90, position: 'insideLeft', offset: 12, fontSize: 11, fill: C.mute }}
                    />
                    <ZAxis type="number" dataKey="z" range={[55, 220]} />
                    <ReferenceLine x={avgSprint} stroke={C.mute} strokeDasharray="4 4" />
                    <ReferenceLine y={avgAttRate} stroke={C.mute} strokeDasharray="4 4" />
                    <Tooltip
                      cursor={{ strokeDasharray: '3 3', stroke: C.orange }}
                      content={({ active, payload }) => {
                        if (!active || !payload?.length) return null
                        const d = payload[0].payload as (typeof scatterRows)[number]
                        return (
                          <div
                            style={{
                              background: C.surface,
                              border: `1px solid ${C.line}`,
                              borderRadius: 8,
                              padding: '8px 10px',
                              fontSize: 12,
                              color: C.ink,
                              boxShadow: '0 4px 16px rgba(35,31,27,0.12)',
                            }}
                          >
                            <div style={{ fontWeight: 800 }}>
                              {d.name} <span style={{ color: C.mute, fontWeight: 600 }}>({d.pos})</span>
                            </div>
                            <div style={{ marginTop: 4, display: 'grid', gap: 2, fontSize: 11.5 }}>
                              <span>Sprint speed: <b>{d.sprintSpeed} ft/s</b></span>
                              <span>Steal rate: <b>{d.attPer100}%</b> ({d.sb}-{d.cs} in {d.chances} opp)</span>
                              <span>1B Lead: <b>{d.primaryLead?.toFixed(1) ?? '—'} / {d.secondaryLead?.toFixed(1) ?? '—'} ft</b></span>
                            </div>
                          </div>
                        )
                      }}
                    />
                    <Scatter data={scatterRows} fill={C.orange} fillOpacity={0.85} stroke={NAVY} strokeWidth={1.2} isAnimationActive={false}>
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
              <div style={{ fontSize: 11, color: C.mute, marginTop: 4 }}>
                Bubble size scales with total steal attempts. Dashed lines mark 27.0 ft/s MLB sprint average and club median attempt rate ({avgAttRate}%).
              </div>
            </>
          )}
        </div>
      )}

      {/* VIEW 4: Runners & Extra-Base Board */}
      {view === 'runners' && (
        <div>
          {data.running && data.running.totalAttempts > 0 && (
            <div className="rl-base-row">
              {data.running.byBase.map(b => (
                <div
                  key={b.base}
                  style={{
                    background: C.cream,
                    border: `1px solid ${C.line}`,
                    borderRadius: 8,
                    padding: '8px 10px',
                  }}
                >
                  <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase', color: C.mute }}>
                    Steals of {b.base}
                  </div>
                  <div style={{ fontSize: 17, fontWeight: 800, color: C.ink, marginTop: 2 }}>
                    {b.ok}–{b.n - b.ok}
                  </div>
                  <div style={{ fontSize: 11, color: C.mute }}>
                    {b.rate != null ? `${Math.round(b.rate)}% safe` : 'No attempts'}
                    {b.mlbRate != null ? ` · MLB ${Math.round(b.mlbRate)}%` : ''}
                  </div>
                </div>
              ))}
            </div>
          )}

          {data.runners.length === 0 ? (
            <div style={{ padding: '18px 14px', borderRadius: 8, background: C.cream, color: C.mute, fontSize: 13 }}>
              No runner tracking rows loaded yet.
            </div>
          ) : (
            <div style={{ overflowX: 'auto', maxWidth: '100%' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5, minWidth: 580 }}>
                <thead>
                  <tr style={{ textAlign: 'right' }}>
                    <th style={{ ...th, textAlign: 'left', paddingLeft: 4 }}>Runner</th>
                    <th style={th}>SB–CS</th>
                    <th style={th}>SB%</th>
                    <th style={th}>1B Lead</th>
                    <th style={th}>Sprint</th>
                    <th style={th}>90ft</th>
                    <th style={th}>XB Runs</th>
                    <th style={{ ...th, paddingRight: 4 }}>Lab</th>
                  </tr>
                </thead>
                <tbody>
                  {data.runners.slice(0, 12).map(r => (
                    <tr key={r.id} style={{ textAlign: 'right', borderTop: `1px solid ${C.line}` }}>
                      <td style={{ textAlign: 'left', padding: '7px 6px 7px 4px', whiteSpace: 'nowrap' }}>
                        <Link href={labPath('batting', r.id, r.name)} style={{ fontWeight: 800, color: C.ink, textDecoration: 'none' }}>
                          {r.name}
                        </Link>
                        <span style={{ color: C.mute, fontSize: 10.5, marginLeft: 5 }}>{r.pos}</span>
                      </td>
                      <td style={{ padding: '7px 8px', fontWeight: 800, color: C.ink }}>{r.sb}–{r.cs}</td>
                      <td style={{ padding: '7px 8px', color: C.body }}>{r.sbPct != null ? `${Math.round(r.sbPct)}%` : '—'}</td>
                      <td style={{ padding: '7px 8px', color: C.body }}>
                        {r.primaryLead != null ? `${r.primaryLead.toFixed(1)} / ${r.secondaryLead?.toFixed(1) ?? '—'}` : '—'}
                      </td>
                      <td style={{ padding: '7px 8px', color: C.body }}>{r.sprintSpeed != null ? `${r.sprintSpeed.toFixed(1)}` : '—'}</td>
                      <td style={{ padding: '7px 8px', color: C.mute }}>{r.split90 != null ? `${r.split90.toFixed(2)}s` : '—'}</td>
                      <td style={{ padding: '7px 8px', fontWeight: 800, color: r.xbRuns != null && r.xbRuns > 0 ? C.goodText : r.xbRuns != null && r.xbRuns < 0 ? C.badText : C.mute }}>
                        {fmtSigned(r.xbRuns)}
                      </td>
                      <td style={{ padding: '7px 4px 7px 6px' }}>
                        <Link href={labPath('batting', r.id, r.name)} className="tm-lab-pill">
                          Lab →
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
