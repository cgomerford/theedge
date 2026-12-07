'use client'

// src/components/team/charts.tsx
//
// Editorial front-office Recharts visualizations for x9Lab team pages.
// Warm cream (#FAF8F3) plot wells, direct annotations (Peak/Low halo dots,
// month-boundary hairlines, W-L column labels, 50th-pct radar reference
// polygon, diverging vs-.500 schedule bars, quadrant crosshairs), and
// crisp segmented controls — zero dark surfaces, zero stock Recharts chrome.

import { useMemo, useState } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  LabelList,
  Line,
  LineChart,
  Pie,
  PieChart,
  PolarAngleAxis,
  PolarGrid,
  Radar,
  RadarChart,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts'
import type { Stretch, TimelinePoint, UpcomingGame } from '@/lib/team-profile/season'
import type { RadarAxis } from '@/lib/team-profile'
import ChartDeskActions from './ChartDeskActions'
import { C, SANS, DISPLAY } from './ui'

const EDITORIAL_AXIS = { fontSize: 12.5, fontFamily: SANS, fill: C.ink, fontWeight: 600 }
const NAVY = '#0D3B66'
const GRID_LINE = '#E7E2D8'
const AXIS = { fontSize: 10.5, fontFamily: SANS, fill: C.mute, fontWeight: 700 }
const GRID = '#EAE4D8'
const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

function shortDate(iso: string): string {
  const m = Number(iso.slice(5, 7))
  const d = Number(iso.slice(8, 10))
  return `${MONTHS_SHORT[m - 1] ?? ''} ${d}`.trim()
}

const PLOT_WELL: React.CSSProperties = {
  background: C.cream,
  border: `1px solid ${C.line}`,
  borderRadius: 10,
  padding: '14px 12px 8px',
}

const TOOLTIP_BOX: React.CSSProperties = {
  background: C.surface,
  color: C.ink,
  border: `1px solid ${C.lineStrong}`,
  boxShadow: '0 10px 28px rgba(35, 31, 27, 0.14)',
  padding: '10px 13px',
  fontFamily: SANS,
  fontVariantNumeric: 'tabular-nums',
  fontSize: 12.5,
  lineHeight: 1.45,
  borderRadius: 9,
}

type Mode = 'over500' | 'roll' | 'runs' | 'diff'
const MODES: { key: Mode; label: string; blurb: string }[] = [
  { key: 'over500', label: 'vs .500', blurb: 'Games above or below .500 across the season.' },
  { key: 'roll', label: 'L10 Win %', blurb: 'Rolling 10-game win percentage against the .500 line.' },
  { key: 'runs', label: 'L10 Runs', blurb: 'Rolling 10-game runs scored (orange) vs allowed (blue).' },
  { key: 'diff', label: 'Run Diff', blurb: 'Cumulative runs scored minus runs allowed.' },
]

function TimelineTip({ active, payload, mode }: { active?: boolean; payload?: { payload: TimelinePoint }[]; mode: Mode }) {
  if (!active || !payload?.length) return null
  const p = payload[0].payload
  return (
    <div style={TOOLTIP_BOX}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.04em', textTransform: 'uppercase', color: C.mute }}>
          Game {p.n} · {shortDate(p.date)}
        </span>
        <span
          style={{
            fontSize: 10,
            fontWeight: 800,
            padding: '1px 6px',
            borderRadius: 4,
            background: p.win ? C.goodTint : C.badTint,
            color: p.win ? C.goodText : C.badText,
          }}
        >
          {p.win ? 'WIN' : 'LOSS'}
        </span>
      </div>
      <div style={{ fontWeight: 800, fontSize: 13.5, color: C.ink, marginTop: 4 }}>{p.label}</div>
      <div style={{ fontSize: 12, fontWeight: 700, color: C.orangeText, marginTop: 3 }}>
        Record {p.w}–{p.l}
        {mode === 'over500' && ` · ${p.over500 > 0 ? '+' : ''}${p.over500} vs .500`}
        {mode === 'roll' && p.rollPct != null && ` · L10 ${(p.rollPct * 100).toFixed(0)}%`}
        {mode === 'runs' && p.rollRs != null && ` · ${p.rollRs.toFixed(1)} RS / ${p.rollRa?.toFixed(1)} RA`}
        {mode === 'diff' && ` · RD ${p.cumDiff > 0 ? '+' : ''}${p.cumDiff}`}
      </div>
    </div>
  )
}

export function SeasonTimelineChart({
  points,
  bestStretch,
  worstStretch,
  teamName,
  teamSlug,
}: {
  points: TimelinePoint[]
  color?: string
  bestStretch?: Stretch | null
  worstStretch?: Stretch | null
  teamName?: string
  teamSlug?: string
}) {
  const [mode, setMode] = useState<Mode>('over500')
  const active = MODES.find(m => m.key === mode)!

  const key = mode === 'diff' ? 'cumDiff' : 'over500'
  const dateByGame = useMemo(() => new Map(points.map(p => [p.n, shortDate(p.date)])), [points])

  // Anchor points for direct in-chart series labels (like "Men" / "Women" in the reference)
  const labelAnchors = useMemo(() => {
    if (points.length === 0) return null
    const midIdx = Math.min(points.length - 1, Math.max(0, Math.floor(points.length * 0.55)))
    const endPt = points[points.length - 1]
    const midPt = points[midIdx]
    return { midPt, endPt }
  }, [points])

  const extremes = useMemo(() => {
    if (points.length === 0) return null
    let peakOver = points[0]
    let lowOver = points[0]
    let peakDiff = points[0]
    let lowDiff = points[0]
    for (const pt of points) {
      if (pt.over500 > peakOver.over500) peakOver = pt
      if (pt.over500 < lowOver.over500) lowOver = pt
      if (pt.cumDiff > peakDiff.cumDiff) peakDiff = pt
      if (pt.cumDiff < lowDiff.cumDiff) lowDiff = pt
    }
    return {
      peak: mode === 'diff' ? peakDiff : peakOver,
      low: mode === 'diff' ? lowDiff : lowOver,
      latest: points[points.length - 1],
    }
  }, [points, mode])

  const latestReadout = useMemo(() => {
    if (!extremes) return null
    const last = extremes.latest
    if (mode === 'over500') {
      return {
        val: `${last.over500 > 0 ? '+' : ''}${last.over500}`,
        sub: 'vs .500 now',
        positive: last.over500 >= 0,
      }
    }
    if (mode === 'diff') {
      return {
        val: `${last.cumDiff > 0 ? '+' : ''}${last.cumDiff}`,
        sub: 'season RD',
        positive: last.cumDiff >= 0,
      }
    }
    if (mode === 'roll') {
      const pct = last.rollPct ?? 0
      return {
        val: `${Math.round(pct * 100)}%`,
        sub: 'last 10 win %',
        positive: pct >= 0.5,
      }
    }
    return {
      val: last.rollRs != null && last.rollRa != null ? `${last.rollRs.toFixed(1)} / ${last.rollRa.toFixed(1)}` : '—',
      sub: 'L10 RS / RA',
      positive: (last.rollRs ?? 0) >= (last.rollRa ?? 0),
    }
  }, [extremes, mode])

  const showMarkers = mode === 'over500' || mode === 'diff'

  return (
    <div style={{ fontFamily: SANS, fontVariantNumeric: 'tabular-nums' }}>
      <style>{`
        .tp-seg-track {
          display: inline-flex;
          flex-wrap: wrap;
          gap: 3px;
          padding: 3px;
          border-radius: 8px;
          background: ${C.sand};
          border: 1px solid ${C.line};
        }
        .tp-seg-btn {
          appearance: none;
          font-family: ${SANS};
          font-size: 12px;
          font-weight: 800;
          cursor: pointer;
          padding: 6px 12px;
          border-radius: 6px;
          border: 1px solid transparent;
          background: transparent;
          color: ${C.body};
          transition: background-color 160ms cubic-bezier(0.23, 1, 0.32, 1), color 160ms cubic-bezier(0.23, 1, 0.32, 1), box-shadow 160ms cubic-bezier(0.23, 1, 0.32, 1), transform 120ms cubic-bezier(0.23, 1, 0.32, 1);
        }
        .tp-seg-btn[aria-pressed="true"] {
          background: ${C.surface};
          color: ${C.orangeText};
          border-color: ${C.line};
          box-shadow: 0 2px 6px rgba(35, 31, 27, 0.08);
        }
        .tp-seg-btn:active {
          transform: scale(0.97);
        }
        .tp-seg-btn:focus-visible {
          outline: 2px solid ${C.orange};
          outline-offset: 1px;
        }
        @media (hover: hover) and (pointer: fine) {
          .tp-seg-btn:not([aria-pressed="true"]):hover {
            color: ${C.ink};
          }
        }
        @media (prefers-reduced-motion: reduce) {
          .tp-seg-btn { transition: none; }
          .tp-seg-btn:active { transform: none; }
        }
      `}</style>

      {/* Top control bar */}
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 12 }}>
        <div className="tp-seg-track" role="group" aria-label="Timeline view">
          {MODES.map(m => (
            <button
              key={m.key}
              type="button"
              className="tp-seg-btn"
              aria-pressed={mode === m.key}
              onClick={() => setMode(m.key)}
            >
              {m.label}
            </button>
          ))}
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
          {bestStretch && worstStretch && (
            <div style={{ display: 'flex', gap: 6, fontSize: 11.5, fontWeight: 700 }}>
              <span style={{ padding: '4px 8px', borderRadius: 6, background: C.goodTint, color: C.goodText }}>
                Hot 10G: {bestStretch.record}
              </span>
              <span style={{ padding: '4px 8px', borderRadius: 6, background: C.badTint, color: C.badText }}>
                Cold 10G: {worstStretch.record}
              </span>
            </div>
          )}
          {latestReadout && (
            <div style={{ textAlign: 'right', paddingLeft: 8, borderLeft: `1px solid ${C.line}` }}>
              <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 19, lineHeight: 1, color: latestReadout.positive ? C.orangeText : NAVY }}>
                {latestReadout.val}
              </div>
              <div style={{ fontSize: 10.5, fontWeight: 700, color: C.mute, marginTop: 2 }}>{latestReadout.sub}</div>
            </div>
          )}
        </div>
      </div>

      {/* Subtitle + peak/low note */}
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 10 }}>
        <span style={{ fontSize: 12.5, fontWeight: 600, color: C.mute }}>{active.blurb}</span>
        {showMarkers && extremes && (
          <span style={{ fontSize: 12, fontWeight: 700, color: C.body }}>
            Peak <b style={{ color: NAVY }}>{extremes.peak[key] > 0 ? `+${extremes.peak[key]}` : extremes.peak[key]}</b> ({shortDate(extremes.peak.date)})
            {' · '}
            Low <b style={{ color: C.orangeText }}>{extremes.low[key] > 0 ? `+${extremes.low[key]}` : extremes.low[key]}</b> ({shortDate(extremes.low.date)})
          </span>
        )}
      </div>

      {/* Open editorial line chart canvas — straight linear segments, solid hairline horizontal grid, crisp ticks, direct series labels */}
      <div style={{ height: 290 }}>
        <ResponsiveContainer width="100%" height="100%">
          {mode === 'over500' || mode === 'diff' ? (
            <LineChart data={points} margin={{ top: 14, right: 20, bottom: 8, left: 4 }}>
              <CartesianGrid stroke={GRID_LINE} vertical={false} />
              <XAxis
                dataKey="n"
                tick={EDITORIAL_AXIS}
                tickLine={{ stroke: '#CFC8B8', strokeWidth: 1 }}
                tickSize={6}
                axisLine={{ stroke: '#CFC8B8', strokeWidth: 1 }}
                minTickGap={48}
                tickFormatter={v => dateByGame.get(Number(v)) ?? `G${v}`}
              />
              <YAxis
                tick={EDITORIAL_AXIS}
                tickLine={false}
                axisLine={false}
                width={42}
                tickFormatter={v => (Number(v) > 0 ? `+${v}` : String(v))}
              />
              <Tooltip content={<TimelineTip mode={mode} />} cursor={{ stroke: C.stone, strokeWidth: 1 }} />
              <ReferenceLine y={0} stroke={C.ink} strokeOpacity={0.35} strokeWidth={1.25} />
              <Line
                type="linear"
                dataKey={key}
                stroke={mode === 'over500' ? NAVY : C.orange}
                strokeWidth={2.5}
                strokeLinejoin="round"
                strokeLinecap="round"
                dot={false}
                activeDot={{ r: 5, fill: mode === 'over500' ? NAVY : C.orange, stroke: C.surface, strokeWidth: 2 }}
                isAnimationActive={false}
              />
              {extremes && (
                <ReferenceDot
                  x={extremes.peak.n}
                  y={extremes.peak[key]}
                  r={0}
                  label={{
                    value: mode === 'over500' ? 'vs .500' : 'Run diff',
                    position: 'right',
                    fill: C.ink,
                    fontSize: 13,
                    fontWeight: 700,
                    fontFamily: SANS,
                    offset: 8,
                  }}
                />
              )}
            </LineChart>
          ) : mode === 'roll' ? (
            <LineChart data={points} margin={{ top: 14, right: 20, bottom: 8, left: 4 }}>
              <CartesianGrid stroke={GRID_LINE} vertical={false} />
              <XAxis
                dataKey="n"
                tick={EDITORIAL_AXIS}
                tickLine={{ stroke: '#CFC8B8', strokeWidth: 1 }}
                tickSize={6}
                axisLine={{ stroke: '#CFC8B8', strokeWidth: 1 }}
                minTickGap={48}
                tickFormatter={v => dateByGame.get(Number(v)) ?? `G${v}`}
              />
              <YAxis
                domain={[0, 1]}
                ticks={[0, 0.25, 0.5, 0.75, 1]}
                tickFormatter={v => `${Math.round(Number(v) * 100)}%`}
                tick={EDITORIAL_AXIS}
                tickLine={false}
                axisLine={false}
                width={46}
              />
              <Tooltip content={<TimelineTip mode={mode} />} cursor={{ stroke: C.stone, strokeWidth: 1 }} />
              <ReferenceLine y={0.5} stroke={C.ink} strokeOpacity={0.35} strokeWidth={1.25} />
              <Line
                type="linear"
                dataKey="rollPct"
                stroke={NAVY}
                strokeWidth={2.5}
                strokeLinejoin="round"
                strokeLinecap="round"
                dot={false}
                activeDot={{ r: 5, fill: NAVY, stroke: C.surface, strokeWidth: 2 }}
                connectNulls
                isAnimationActive={false}
              />
              {labelAnchors?.midPt.rollPct != null && (
                <ReferenceDot
                  x={labelAnchors.midPt.n}
                  y={labelAnchors.midPt.rollPct}
                  r={0}
                  label={{
                    value: '10-game win %',
                    position: 'top',
                    fill: C.ink,
                    fontSize: 13,
                    fontWeight: 700,
                    fontFamily: SANS,
                    offset: 10,
                  }}
                />
              )}
            </LineChart>
          ) : (
            <LineChart data={points} margin={{ top: 14, right: 20, bottom: 8, left: 4 }}>
              <CartesianGrid stroke={GRID_LINE} vertical={false} />
              <XAxis
                dataKey="n"
                tick={EDITORIAL_AXIS}
                tickLine={{ stroke: '#CFC8B8', strokeWidth: 1 }}
                tickSize={6}
                axisLine={{ stroke: '#CFC8B8', strokeWidth: 1 }}
                minTickGap={48}
                tickFormatter={v => dateByGame.get(Number(v)) ?? `G${v}`}
              />
              <YAxis
                tick={EDITORIAL_AXIS}
                tickLine={false}
                axisLine={false}
                width={42}
                domain={['auto', 'auto']}
              />
              <Tooltip content={<TimelineTip mode={mode} />} cursor={{ stroke: C.stone, strokeWidth: 1 }} />
              <Line
                type="linear"
                dataKey="rollRs"
                name="Runs scored"
                stroke={NAVY}
                strokeWidth={2.5}
                strokeLinejoin="round"
                strokeLinecap="round"
                dot={false}
                activeDot={{ r: 5, fill: NAVY, stroke: C.surface, strokeWidth: 2 }}
                connectNulls
                isAnimationActive={false}
              />
              <Line
                type="linear"
                dataKey="rollRa"
                name="Runs allowed"
                stroke={C.orange}
                strokeWidth={2.5}
                strokeLinejoin="round"
                strokeLinecap="round"
                dot={false}
                activeDot={{ r: 5, fill: C.orange, stroke: C.surface, strokeWidth: 2 }}
                connectNulls
                isAnimationActive={false}
              />
              {labelAnchors?.midPt.rollRs != null && (
                <ReferenceDot
                  x={labelAnchors.midPt.n}
                  y={labelAnchors.midPt.rollRs}
                  r={0}
                  label={{
                    value: 'Runs scored',
                    position: 'top',
                    fill: NAVY,
                    fontSize: 13,
                    fontWeight: 800,
                    fontFamily: SANS,
                    offset: 10,
                  }}
                />
              )}
              {labelAnchors?.midPt.rollRa != null && (
                <ReferenceDot
                  x={labelAnchors.midPt.n}
                  y={labelAnchors.midPt.rollRa}
                  r={0}
                  label={{
                    value: 'Runs allowed',
                    position: 'bottom',
                    fill: C.orangeText,
                    fontSize: 13,
                    fontWeight: 800,
                    fontFamily: SANS,
                    offset: 10,
                  }}
                />
              )}
            </LineChart>
          )}
        </ResponsiveContainer>
      </div>

      {teamName && teamSlug && extremes && (
        <ChartDeskActions
          teamName={teamName}
          teamSlug={teamSlug}
          chartId={`season-${mode}`}
          metricLabel={
            mode === 'over500'
              ? 'Games vs .500'
              : mode === 'diff'
                ? 'Run Differential'
                : mode === 'roll'
                  ? '10-Game Win %'
                  : 'L10 Runs Scored'
          }
          currentDisplay={latestReadout?.val ?? '—'}
          defaultThreshold={
            mode === 'over500'
              ? extremes.latest.over500
              : mode === 'diff'
                ? extremes.latest.cumDiff
                : mode === 'roll'
                  ? 50
                  : 5
          }
          unit={mode === 'roll' ? '%' : mode === 'runs' ? 'R/G' : mode === 'diff' ? 'RD' : 'games'}
          step={mode === 'runs' ? 0.5 : 1}
        />
      )}
    </div>
  )
}

export type MonthPoint = {
  key: string
  label: string
  w: number
  l: number
  diff: number
}

/** Editorial dual-axes combo chart: Monthly Win % columns with direct W-L labels + Run Diff trend line & badges. */
export function MonthlyRecordChart({
  months,
  teamName,
  teamSlug,
}: {
  months: MonthPoint[]
  teamName?: string
  teamSlug?: string
}) {
  if (months.length === 0) {
    return (
      <div style={{ background: C.cream, border: `1px solid ${C.line}`, borderRadius: 10, padding: '20px 16px', fontSize: 13.5, color: C.mute, textAlign: 'center' }}>
        No games played yet.
      </div>
    )
  }

  const data = months.map(m => ({
    ...m,
    pct: m.w + m.l > 0 ? Math.round((m.w / (m.w + m.l)) * 1000) / 1000 : 0,
    rec: `${m.w}–${m.l}`,
  }))
  const minPct = Math.max(0, Math.min(0.2, ...data.map(d => Math.floor(d.pct * 10) / 10)))
  const maxPct = Math.min(1, Math.max(0.82, ...data.map(d => Math.ceil(d.pct * 10) / 10 + 0.08)))

  return (
    <div style={{ fontFamily: SANS, fontVariantNumeric: 'tabular-nums' }}>
      <div style={PLOT_WELL}>
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8, padding: '0 4px 6px' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, fontSize: 11, fontWeight: 700, color: C.mute }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <span style={{ width: 9, height: 9, borderRadius: 3, background: C.orange, display: 'inline-block' }} />
              ≥ .500
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <span style={{ width: 9, height: 9, borderRadius: 3, background: C.blue, display: 'inline-block' }} />
              &lt; .500
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <span style={{ width: 12, height: 2.5, background: C.ink, display: 'inline-block', borderRadius: 2 }} />
              Run diff
            </span>
          </div>
          <span style={{ fontSize: 10.5, fontWeight: 800, color: C.mute }}>Dashed = .500</span>
        </div>

        <div style={{ height: 224 }}>
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={data} margin={{ top: 18, right: 4, bottom: 0, left: -12 }}>
              <CartesianGrid stroke={GRID} vertical={false} strokeDasharray="2 4" />
              <XAxis dataKey="label" tick={{ ...AXIS, fill: C.ink }} tickLine={false} axisLine={{ stroke: C.lineStrong }} />
              <YAxis
                yAxisId="pct"
                domain={[minPct, maxPct]}
                tickFormatter={v => Number(v).toFixed(3).replace(/^0/, '')}
                tick={AXIS}
                tickLine={false}
                axisLine={false}
                width={44}
              />
              <YAxis
                yAxisId="rd"
                orientation="right"
                tick={AXIS}
                tickLine={false}
                axisLine={false}
                width={34}
                tickFormatter={v => (Number(v) > 0 ? `+${v}` : String(v))}
              />
              <ReferenceLine yAxisId="pct" y={0.5} stroke={C.body} strokeWidth={1.2} strokeDasharray="4 4" />
              <Tooltip
                cursor={{ fill: 'rgba(255, 87, 34, 0.06)' }}
                content={({ active, payload }) => {
                  if (!active || !payload?.length) return null
                  const m = payload[0].payload as MonthPoint & { pct: number }
                  return (
                    <div style={TOOLTIP_BOX}>
                      <div style={{ fontWeight: 800, color: C.ink }}>{m.label}</div>
                      <div style={{ fontSize: 12.5, fontWeight: 800, color: m.pct >= 0.5 ? C.orangeText : C.blueText, marginTop: 2 }}>
                        {m.w}–{m.l} ({m.pct.toFixed(3).replace(/^0/, '')})
                      </div>
                      <div style={{ fontSize: 11.5, fontWeight: 700, color: m.diff >= 0 ? C.goodText : C.badText, marginTop: 2 }}>
                        Run diff: {m.diff > 0 ? `+${m.diff}` : m.diff}
                      </div>
                    </div>
                  )
                }}
              />
              <Bar yAxisId="pct" dataKey="pct" radius={[6, 6, 0, 0]} maxBarSize={38} isAnimationActive={false}>
                {data.map(entry => (
                  <Cell key={entry.key} fill={entry.pct >= 0.5 ? C.orange : C.blue} fillOpacity={0.88} />
                ))}
                <LabelList dataKey="rec" position="top" offset={6} style={{ fontSize: 10.5, fontWeight: 800, fill: C.ink, fontFamily: SANS }} />
              </Bar>
              <Line
                yAxisId="rd"
                type="monotone"
                dataKey="diff"
                stroke={C.ink}
                strokeWidth={2.2}
                dot={{ r: 4, fill: C.surface, stroke: C.ink, strokeWidth: 2 }}
                activeDot={{ r: 5.5, fill: C.orange, stroke: C.surface, strokeWidth: 2 }}
                isAnimationActive={false}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Aligned Run-Diff Pill Strip */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: `repeat(${Math.min(months.length, 7)}, minmax(0, 1fr))`,
          gap: 6,
          marginTop: 10,
        }}
      >
        {data.map(m => (
          <div
            key={m.key}
            style={{
              textAlign: 'center',
              padding: '5px 4px',
              borderRadius: 6,
              background: m.diff >= 0 ? C.goodTint : C.badTint,
              color: m.diff >= 0 ? C.goodText : C.badText,
              fontSize: 11,
              fontWeight: 800,
            }}
          >
            {m.diff > 0 ? `+${m.diff}` : m.diff}
          </div>
        ))}
      </div>

      {teamName && teamSlug && data.length > 0 && (
        <ChartDeskActions
          teamName={teamName}
          teamSlug={teamSlug}
          chartId="season-monthly-rd"
          metricLabel="Monthly Run Diff"
          currentDisplay={`${data[data.length - 1].diff > 0 ? '+' : ''}${data[data.length - 1].diff} RD (${data[data.length - 1].label})`}
          defaultThreshold={0}
          unit="RD"
          step={1}
        />
      )}
    </div>
  )
}

/** Diverging schedule strength chart: bars rise above .500 (orange) for tough clubs, drop below (blue) for sub-.500 clubs. */
export function UpcomingStrengthChart({ upcoming }: { upcoming: UpcomingGame[] }) {
  if (upcoming.length === 0) return null
  const data = upcoming.map((u, idx) => {
    const rawPct = u.oppPct ?? 0.5
    const delta = Math.round((rawPct - 0.5) * 1000) / 1000
    return {
      ...u,
      key: `${u.date}-${idx}`,
      tick: u.oppAbbr,
      delta,
      rawPct,
    }
  })

  const maxAbs = Math.max(0.16, ...data.map(d => Math.abs(d.delta) + 0.04))

  return (
    <div style={{ ...PLOT_WELL, marginTop: 10, padding: '10px 8px 6px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10.5, fontWeight: 700, color: C.mute, padding: '0 4px 4px' }}>
        <span style={{ color: C.orangeText }}>Above .500 (tougher)</span>
        <span style={{ color: C.blueText }}>Below .500</span>
      </div>
      <div style={{ height: 152 }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 6, right: 4, bottom: 2, left: -16 }}>
            <CartesianGrid stroke={GRID} vertical={false} strokeDasharray="2 4" />
            <XAxis
              dataKey="tick"
              tick={{ fontSize: 9.5, fontFamily: SANS, fill: C.body, fontWeight: 800 }}
              tickLine={false}
              axisLine={false}
              interval={0}
            />
            <YAxis
              domain={[-maxAbs, maxAbs]}
              ticks={[-0.15, 0, 0.15]}
              tickFormatter={v => (Number(v) === 0 ? '.500' : (0.5 + Number(v)).toFixed(3).replace(/^0/, ''))}
              tick={AXIS}
              tickLine={false}
              axisLine={false}
              width={44}
            />
            <ReferenceLine y={0} stroke={C.body} strokeWidth={1.2} />
            <Tooltip
              cursor={{ fill: 'rgba(255, 87, 34, 0.07)' }}
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null
                const u = payload[0].payload as UpcomingGame & { rawPct: number; delta: number }
                return (
                  <div style={TOOLTIP_BOX}>
                    <div style={{ fontSize: 11, fontWeight: 700, color: C.mute }}>{shortDate(u.date)}</div>
                    <div style={{ fontWeight: 800, color: C.ink, marginTop: 2 }}>
                      {u.isHome ? 'vs' : '@'} {u.oppAbbr}
                    </div>
                    <div style={{ fontSize: 12, fontWeight: 800, color: u.delta >= 0 ? C.orangeText : C.blueText, marginTop: 2 }}>
                      Opp win %: {u.oppPct != null ? u.oppPct.toFixed(3).replace(/^0/, '') : '—'}
                    </div>
                  </div>
                )
              }}
            />
            <Bar dataKey="delta" radius={[4, 4, 4, 4]} maxBarSize={22} isAnimationActive={false}>
              {data.map(entry => (
                <Cell key={entry.key} fill={entry.delta >= 0 ? C.orange : C.blue} fillOpacity={0.9} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}

/** 12-axis Identity Radar with 50th-percentile MLB average reference polygon and circular vertex dots. */
export function TeamRadar({ axes, color }: { axes: RadarAxis[]; color: string }) {
  const data = axes.map(a => ({ ...a, mlbAvg: 50 }))
  const stroke = color === '#000000' || color === '#1A1A1A' ? C.orange : color
  return (
    <div style={PLOT_WELL}>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, fontWeight: 700, color: C.mute, padding: '0 4px 2px' }}>
        <span>Outer ring = 100th percentile (MLB #1)</span>
        <span>Dashed = 50th pct (MLB avg)</span>
      </div>
      <div style={{ height: 345 }}>
        <ResponsiveContainer width="100%" height="100%">
          <RadarChart data={data} outerRadius="74%">
            <PolarGrid stroke={C.lineStrong} gridType="polygon" />
            <PolarAngleAxis dataKey="label" tick={{ fontSize: 11, fontFamily: SANS, fontWeight: 800, fill: C.ink }} />
            <Tooltip
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null
                const a = payload[0].payload as RadarAxis
                return (
                  <div style={TOOLTIP_BOX}>
                    <div style={{ fontWeight: 800, color: C.ink }}>{a.label}</div>
                    <div style={{ fontSize: 12.5, fontWeight: 800, color: a.pct >= 67 ? C.orangeText : a.pct <= 33 ? C.blueText : C.body, marginTop: 2 }}>
                      {a.display}
                      {a.rank != null ? ` · #${a.rank} of 30 (${a.pct}th pct)` : ''}
                    </div>
                  </div>
                )
              }}
            />
            <Radar
              dataKey="mlbAvg"
              stroke={C.stone}
              strokeWidth={1.5}
              strokeDasharray="4 4"
              fill="none"
              isAnimationActive={false}
            />
            <Radar
              dataKey="pct"
              stroke={stroke}
              strokeWidth={2.5}
              fill={stroke}
              fillOpacity={0.22}
              dot={{ r: 3.5, fill: stroke, stroke: C.surface, strokeWidth: 1.5 }}
              activeDot={{ r: 5.5, fill: C.orange, stroke: C.surface, strokeWidth: 2 }}
              isAnimationActive={false}
            />
          </RadarChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}

export type DonutSlice = { label: string; value: number; color: string }

/** Architectural segmented ring donut with rounded ends and exact share % legend. */
export function Donut({ slices, center, height = 160 }: { slices: DonutSlice[]; center?: string; height?: number }) {
  const total = slices.reduce((a, s) => a + s.value, 0)
  if (total <= 0) {
    return (
      <div style={{ background: C.cream, border: `1px solid ${C.line}`, borderRadius: 10, padding: '20px 16px', fontSize: 13, color: C.mute, textAlign: 'center' }}>
        No data yet.
      </div>
    )
  }
  return (
    <div style={{ fontFamily: SANS, fontVariantNumeric: 'tabular-nums' }}>
      <div style={{ height, position: 'relative' }}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={slices}
              dataKey="value"
              nameKey="label"
              innerRadius="66%"
              outerRadius="92%"
              paddingAngle={3}
              cornerRadius={6}
              stroke="none"
              isAnimationActive={false}
            >
              {slices.map((s, i) => (
                <Cell key={i} fill={s.color} />
              ))}
            </Pie>
            <Tooltip
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null
                const item = payload[0]
                const val = Number(item.value ?? 0)
                const pct = total > 0 ? Math.round((val / total) * 100) : 0
                return (
                  <div style={TOOLTIP_BOX}>
                    <div style={{ fontWeight: 800, color: C.ink }}>{String(item.name)}</div>
                    <div style={{ fontSize: 12, fontWeight: 800, color: C.orangeText, marginTop: 2 }}>
                      {val} ({pct}%)
                    </div>
                  </div>
                )
              }}
            />
          </PieChart>
        </ResponsiveContainer>
        {center && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              pointerEvents: 'none',
              fontFamily: DISPLAY,
              fontWeight: 800,
              fontSize: 23,
              letterSpacing: '-0.02em',
              color: C.ink,
            }}
          >
            {center}
          </div>
        )}
      </div>
      <div style={{ display: 'grid', gap: 6, marginTop: 10 }}>
        {slices.map((s, i) => {
          const pct = Math.round((s.value / total) * 100)
          return (
            <div
              key={i}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                padding: '5px 8px',
                borderRadius: 6,
                background: C.cream,
                fontSize: 12,
                fontWeight: 700,
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7, color: C.body }}>
                <span style={{ width: 9, height: 9, borderRadius: 3, background: s.color, display: 'inline-block' }} />
                {s.label}
              </span>
              <span style={{ color: C.ink, fontWeight: 800 }}>
                {s.value} <span style={{ color: C.mute, fontWeight: 600 }}>({pct}%)</span>
              </span>
            </div>
          )
        })}
      </div>
    </div>
  )
}

export type ScatterPt = { name: string; x: number; y: number; z: number }

/** Age (x) vs production (y) scatter with team-average quadrant crosshairs. */
export function AgeScatter({
  points,
  color,
  yLabel,
  yKind,
  reverseY,
}: {
  points: ScatterPt[]
  color: string
  yLabel: string
  yKind: 'rate3' | 'dec2'
  reverseY?: boolean
}) {
  const yFmt = (v: number) => (yKind === 'rate3' ? v.toFixed(3).replace(/^0/, '') : v.toFixed(2))
  const dotColor = color === '#000000' || color === '#1A1A1A' ? C.orange : color
  if (points.length === 0) {
    return (
      <div style={{ background: C.cream, border: `1px solid ${C.line}`, borderRadius: 10, padding: '20px 16px', fontSize: 13, color: C.mute, textAlign: 'center' }}>
        Not enough data yet.
      </div>
    )
  }

  const avgAge = points.reduce((a, p) => a + p.x, 0) / points.length
  const avgY = points.reduce((a, p) => a + p.y, 0) / points.length

  return (
    <div style={PLOT_WELL}>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, fontWeight: 700, color: C.mute, padding: '0 4px 4px' }}>
        <span>Crosshairs = club average (Age {avgAge.toFixed(1)} · {yLabel} {yFmt(avgY)})</span>
        <span>Dot size = workload</span>
      </div>
      <div style={{ height: 245 }}>
        <ResponsiveContainer width="100%" height="100%">
          <ScatterChart margin={{ top: 10, right: 14, bottom: 18, left: 0 }}>
            <CartesianGrid stroke={GRID} strokeDasharray="2 4" />
            <ReferenceLine x={avgAge} stroke={C.stone} strokeDasharray="4 4" />
            <ReferenceLine y={avgY} stroke={C.stone} strokeDasharray="4 4" />
            <XAxis
              type="number"
              dataKey="x"
              name="Age"
              domain={['dataMin - 1', 'dataMax + 1']}
              tick={AXIS}
              tickLine={false}
              axisLine={{ stroke: C.lineStrong }}
              label={{ value: 'Age', position: 'insideBottom', offset: -10, fontSize: 11, fontFamily: SANS, fontWeight: 700, fill: C.mute }}
            />
            <YAxis
              type="number"
              dataKey="y"
              name={yLabel}
              domain={['auto', 'auto']}
              reversed={reverseY}
              tick={AXIS}
              tickLine={false}
              axisLine={false}
              width={44}
              tickFormatter={v => yFmt(Number(v))}
            />
            <ZAxis type="number" dataKey="z" range={[52, 260]} />
            <Tooltip
              cursor={{ strokeDasharray: '3 3', stroke: C.orange }}
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null
                const p = payload[0].payload as ScatterPt
                return (
                  <div style={TOOLTIP_BOX}>
                    <div style={{ fontWeight: 800, color: C.ink }}>{p.name}</div>
                    <div style={{ fontSize: 12, fontWeight: 800, color: C.orangeText, marginTop: 2 }}>
                      Age {p.x} · {yLabel} {yFmt(p.y)}
                    </div>
                  </div>
                )
              }}
            />
            <Scatter data={points} fill={dotColor} fillOpacity={0.78} stroke={C.surface} strokeWidth={1.5} isAnimationActive={false} />
          </ScatterChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}
