'use client'
// src/components/me/v2/TrendExplorer.tsx
//
// Hand-crafted bespoke SVG charts for Player Trends (/me/trends) — zero generic Recharts boilerplate:
//   1. Results: split above/below season-baseline curve with interactive crosshair scrub, live header readout,
//      direct peak & current callouts, and month markers.
//   2. Pitch shape: focused-scale small multiples per pitch type (so a 1.5 mph fade or 2 in break shift is never
//      flattened by plotting a 97 mph fastball and an 81 mph curveball on one axis), with direct monthly labels,
//      first-to-last delta badges, sample counts, and an optional combined overlay view.
//   3. Fantasy: per-game baseline-split bars with overlaid rolling average curve and interactive game scrub.

import { useMemo, useState } from 'react'
import type { ShapeMonth, TrendGame } from '@/lib/follows/trend-data'
import { PITCH_NAMES } from '@/lib/pitch-shape/model'
import { C, GREY, NUMS, SANS } from '../ui'
import { plural } from '@/lib/formatters'

type Win = '5' | '10' | '20' | 'season'
const WINS: [Win, string][] = [
  ['5', 'Last 5'],
  ['10', 'Last 10'],
  ['20', 'Last 20'],
  ['season', 'Season'],
]

type Def = {
  key: string
  label: string
  fmt: (v: number) => string
  deltaFmt: (d: number) => string
  calc: (c: Record<string, number>) => number | null
  unit: 'PA' | 'IP'
  better: 'up' | 'down'
}

const sum = (g: TrendGame[], k: string) => g.reduce((a, x) => a + (x.c[k] ?? 0), 0)
const rate = (v: number) => (v >= 1 ? v.toFixed(3) : v.toFixed(3).replace(/^0/, ''))
const rateDelta = (d: number) => `${d >= 0 ? '+' : '−'}${Math.abs(d).toFixed(3).replace(/^0/, '')}`
const pct = (v: number) => `${(v * 100).toFixed(1)}%`
const pctDelta = (d: number) => `${d >= 0 ? '+' : '−'}${(Math.abs(d) * 100).toFixed(1)} pts`
const div = (a: number, b: number) => (b > 0 ? a / b : null)

const HIT: Def[] = [
  { key: 'ops', label: 'OPS', fmt: rate, deltaFmt: rateDelta, better: 'up', unit: 'PA', calc: c => { const o = div(c.h + c.bb + c.hbp, c.ab + c.bb + c.hbp + c.sf), s = div(c.tb, c.ab); return o != null && s != null ? o + s : null } },
  { key: 'avg', label: 'AVG', fmt: rate, deltaFmt: rateDelta, better: 'up', unit: 'PA', calc: c => div(c.h, c.ab) },
  { key: 'obp', label: 'OBP', fmt: rate, deltaFmt: rateDelta, better: 'up', unit: 'PA', calc: c => div(c.h + c.bb + c.hbp, c.ab + c.bb + c.hbp + c.sf) },
  { key: 'slg', label: 'SLG', fmt: rate, deltaFmt: rateDelta, better: 'up', unit: 'PA', calc: c => div(c.tb, c.ab) },
  { key: 'bbp', label: 'BB%', fmt: pct, deltaFmt: pctDelta, better: 'up', unit: 'PA', calc: c => div(c.bb, c.pa) },
  { key: 'kp', label: 'K%', fmt: pct, deltaFmt: pctDelta, better: 'down', unit: 'PA', calc: c => div(c.so, c.pa) },
]

const PIT: Def[] = [
  { key: 'era', label: 'ERA', fmt: v => v.toFixed(2), deltaFmt: d => `${d >= 0 ? '+' : '−'}${Math.abs(d).toFixed(2)}`, better: 'down', unit: 'IP', calc: c => div(c.er * 27, c.outs) },
  { key: 'whip', label: 'WHIP', fmt: v => v.toFixed(2), deltaFmt: d => `${d >= 0 ? '+' : '−'}${Math.abs(d).toFixed(2)}`, better: 'down', unit: 'IP', calc: c => div((c.bb + c.h) * 3, c.outs) },
  { key: 'k9', label: 'K/9', fmt: v => v.toFixed(1), deltaFmt: d => `${d >= 0 ? '+' : '−'}${Math.abs(d).toFixed(1)}`, better: 'up', unit: 'IP', calc: c => div(c.k * 27, c.outs) },
  { key: 'bb9', label: 'BB/9', fmt: v => v.toFixed(1), deltaFmt: d => `${d >= 0 ? '+' : '−'}${Math.abs(d).toFixed(1)}`, better: 'down', unit: 'IP', calc: c => div(c.bb * 27, c.outs) },
]

const sample = (d: Def, g: TrendGame[]) => (d.unit === 'PA' ? `${sum(g, 'pa')} PA` : `${Math.floor(sum(g, 'outs') / 3)}.${sum(g, 'outs') % 3} IP`)
const agg = (g: TrendGame[], isPitcher: boolean): Record<string, number> =>
  Object.fromEntries((isPitcher ? ['outs', 'er', 'k', 'bb', 'h', 'bf'] : ['pa', 'ab', 'h', 'tb', 'hr', 'bb', 'hbp', 'sf', 'so']).map(k => [k, sum(g, k)]))
const win = (g: TrendGame[], i: number, w: Win) => (w === 'season' ? g.slice(0, i + 1) : g.slice(Math.max(0, i - Number(w) + 1), i + 1))
const fmtDate = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })
const monthOf = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' })
const MONTH = ['', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

function gameLine(g: TrendGame, isPitcher: boolean): string {
  const c = g.c
  if (isPitcher) {
    const ip = `${Math.floor((c.outs ?? 0) / 3)}.${(c.outs ?? 0) % 3} IP`
    const parts = [ip, `${c.er ?? 0} ER`, `${c.k ?? 0} K`, `${c.bb ?? 0} BB`]
    if ((c.h ?? 0) > 0) parts.splice(1, 0, `${c.h} H`)
    return parts.join(' · ')
  }
  const parts = [`${c.h ?? 0}-for-${c.ab ?? 0}`]
  if ((c.hr ?? 0) > 0) parts.push((c.hr ?? 0) > 1 ? `${c.hr} HR` : 'HR')
  if ((c.bb ?? 0) > 0) parts.push((c.bb ?? 0) > 1 ? `${c.bb} BB` : 'BB')
  if ((c.so ?? 0) > 0) parts.push((c.so ?? 0) > 1 ? `${c.so} K` : 'K')
  return parts.join(' · ')
}

const UP = '#1D9E75'
const DOWN = '#3F7CC4'
const INK = '#1A1A1A'
const LINE = '#E7E2D8'
const GRID = '#EFECE4'

const pill = (on: boolean): React.CSSProperties => ({
  minHeight: 38,
  padding: '6px 12px',
  borderRadius: 6,
  border: on ? `1.5px solid ${INK}` : `1px solid ${LINE}`,
  background: on ? '#F4F1EA' : '#FFFFFF',
  color: on ? INK : GREY,
  fontSize: 12.5,
  fontWeight: on ? 800 : 600,
  cursor: 'pointer',
  fontFamily: SANS,
})

const Foot = ({ children }: { children: React.ReactNode }) => (
  <p style={{ margin: '12px 0 0', fontSize: 11.5, color: '#A89E8C', lineHeight: 1.5 }}>{children}</p>
)

function niceTicks(min: number, max: number, count = 4): number[] {
  if (!Number.isFinite(min) || !Number.isFinite(max)) return []
  if (Math.abs(max - min) < 1e-9) return [min]
  const step = (max - min) / (count - 1)
  return Array.from({ length: count }, (_, i) => min + i * step)
}

function smoothPath(coords: { x: number; y: number }[]): string {
  if (coords.length === 0) return ''
  if (coords.length === 1) return `M ${coords[0].x.toFixed(1)} ${coords[0].y.toFixed(1)}`
  let d = `M ${coords[0].x.toFixed(1)} ${coords[0].y.toFixed(1)}`
  for (let i = 0; i < coords.length - 1; i++) {
    const p0 = coords[Math.max(0, i - 1)]
    const p1 = coords[i]
    const p2 = coords[i + 1]
    const p3 = coords[Math.min(coords.length - 1, i + 2)]
    const cp1x = p1.x + (p2.x - p0.x) / 6
    const cp1y = p1.y + (p2.y - p0.y) / 6
    const cp2x = p2.x - (p3.x - p1.x) / 6
    const cp2y = p2.y - (p3.y - p1.y) / 6
    d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`
  }
  return d
}

/* -------------------------------------------------------------------------- */
/* 1. RESULTS: Bespoke split-baseline rolling curve with interactive scrub    */
/* -------------------------------------------------------------------------- */
function Results({ games, isPitcher }: { games: TrendGame[]; isPitcher: boolean }) {
  const defs = isPitcher ? PIT : HIT
  const [k, setK] = useState(defs[0].key)
  const [w, setW] = useState<Win>(isPitcher ? '5' : '10')
  const [hoverIdx, setHoverIdx] = useState<number | null>(null)

  const d = defs.find(x => x.key === k) ?? defs[0]
  const pts = useMemo(
    () =>
      games.map((g, i) => {
        const slice = win(games, i, w)
        const v = d.calc(agg(slice, isPitcher))
        return { i, game: g, date: g.date, opp: g.opp, kind: g.kind, line: gameLine(g, isPitcher), v, sample: sample(d, slice), n: slice.length }
      }),
    [games, d, w, isPitcher]
  )

  const season = d.calc(agg(games, isPitcher))
  const plotted = pts.filter((p): p is typeof p & { v: number } => p.v != null)
  const settled = plotted.filter(p => w === 'season' || p.n >= Math.min(Number(w), games.length))
  const last = settled[settled.length - 1] ?? plotted[plotted.length - 1] ?? null
  const best = settled.length
    ? settled.reduce((a, b) => ((d.better === 'up' ? b.v > a.v : b.v < a.v) ? b : a))
    : null

  const active = hoverIdx != null ? plotted[hoverIdx] ?? last : last
  const activeDelta = active != null && season != null ? active.v - season : null
  const activeGood = activeDelta == null ? null : d.better === 'up' ? activeDelta >= 0 : activeDelta <= 0

  // SVG geometry
  const W = 820
  const H = 310
  const PL = 54
  const PR = 86
  const PT = 28
  const PB = 34
  const PW = W - PL - PR
  const PH = H - PT - PB

  const allVals = [...plotted.map(p => p.v), ...(season != null ? [season] : [])]
  const rawMin = allVals.length ? Math.min(...allVals) : 0
  const rawMax = allVals.length ? Math.max(...allVals) : 1
  const pad = Math.max((rawMax - rawMin) * 0.14, rawMax === rawMin ? 0.05 : 0)
  const yMin = d.key === 'era' || d.key === 'whip' ? Math.max(0, rawMin - pad) : rawMin - pad
  const yMax = rawMax + pad

  const X = (idx: number) => (plotted.length <= 1 ? PL + PW / 2 : PL + (idx / (plotted.length - 1)) * PW)
  const Y = (val: number) => PT + PH - ((val - yMin) / Math.max(1e-9, yMax - yMin)) * PH

  const coords = plotted.map((p, idx) => ({ x: X(idx), y: Y(p.v), p, idx }))
  const lineD = smoothPath(coords)
  const baseY = season != null ? Y(season) : PT + PH
  const areaD =
    coords.length >= 2
      ? `${lineD} L ${coords[coords.length - 1].x.toFixed(1)} ${baseY.toFixed(1)} L ${coords[0].x.toFixed(1)} ${baseY.toFixed(1)} Z`
      : ''

  // Month markers on X-axis
  const monthMarks: { x: number; label: string }[] = []
  let prevM = ''
  for (let i = 0; i < plotted.length; i++) {
    const m = monthOf(plotted[i].date)
    if (m !== prevM) {
      prevM = m
      monthMarks.push({ x: X(i), label: m })
    }
  }

  const ticks = niceTicks(yMin, yMax, 4)
  const bestCoord = best ? coords.find(c => c.p.i === best.i) ?? null : null
  const lastCoord = coords[coords.length - 1] ?? null
  const hoverCoord = hoverIdx != null ? coords[hoverIdx] ?? null : null

  const aboveColor = d.better === 'up' ? UP : DOWN
  const belowColor = d.better === 'up' ? DOWN : UP

  return (
    <div>
      {/* Controls row */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 16 }}>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {defs.map(x => (
            <button key={x.key} type="button" style={pill(k === x.key)} onClick={() => { setK(x.key); setHoverIdx(null) }}>
              {x.label}
            </button>
          ))}
        </div>
        <div style={{ display: 'inline-flex', gap: 2, padding: 3, background: C.soft, borderRadius: 6 }}>
          {WINS.map(([v, l]) => (
            <button
              key={v}
              type="button"
              onClick={() => { setW(v); setHoverIdx(null) }}
              style={{
                padding: '5px 11px',
                borderRadius: 4,
                border: 0,
                background: w === v ? '#FFFFFF' : 'transparent',
                color: w === v ? INK : GREY,
                fontSize: 12.5,
                fontWeight: w === v ? 800 : 600,
                cursor: 'pointer',
                fontFamily: SANS,
                boxShadow: w === v ? '0 1px 2px rgba(26,26,26,.08)' : 'none',
              }}
            >
              {l}
            </button>
          ))}
        </div>
      </div>

      {/* Editorial KPI summary strip with vertical hairlines */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', borderTop: `1px solid ${LINE}`, borderBottom: `1px solid ${LINE}`, marginBottom: 14 }}>
        {[
          {
            l: hoverIdx != null && active ? `${fmtDate(active.date)} · ${active.opp}` : `Latest (${WINS.find(x => x[0] === w)?.[1]})`,
            v: active ? d.fmt(active.v) : '—',
            sub: activeDelta != null ? `${d.deltaFmt(activeDelta)} vs season` : active?.sample,
            tone: activeGood == null ? GREY : activeGood ? UP : DOWN,
          },
          {
            l: 'Season average',
            v: season != null ? d.fmt(season) : '—',
            sub: sample(d, games),
            tone: GREY,
          },
          {
            l: d.better === 'up' ? 'Peak stretch' : 'Best stretch',
            v: best ? d.fmt(best.v) : '—',
            sub: best ? `${fmtDate(best.date)} · ${best.sample}` : '—',
            tone: GREY,
          },
          {
            l: 'Games logged',
            v: String(games.length),
            sub: games.length ? `${fmtDate(games[0].date)} – ${fmtDate(games[games.length - 1].date)}` : '—',
            tone: GREY,
          },
        ].map((item, idx) => (
          <div key={item.l} style={{ padding: '12px 14px', borderLeft: idx === 0 ? 'none' : `1px solid ${LINE}` }}>
            <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '.08em', textTransform: 'uppercase', color: GREY }}>{item.l}</div>
            <div style={{ fontSize: 26, fontWeight: 800, letterSpacing: '-0.02em', lineHeight: 1.12, color: INK, marginTop: 2, ...NUMS }}>{item.v}</div>
            <div style={{ fontSize: 12, fontWeight: 700, color: item.tone, marginTop: 2, ...NUMS }}>{item.sub}</div>
          </div>
        ))}
      </div>

      {/* Bespoke Split-Baseline SVG Chart */}
      {plotted.length < 2 ? (
        <p style={{ margin: '18px 0', fontSize: 14, color: GREY }}>Not enough games on file to draw a curve for {d.label}.</p>
      ) : (
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginBottom: 6, fontSize: 11.5, color: GREY }}>
            <div style={{ display: 'flex', gap: 14, alignItems: 'center', flexWrap: 'wrap' }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <span style={{ width: 10, height: 10, borderRadius: 2, background: UP, opacity: 0.28 }} />
                {d.better === 'up' ? 'Above season avg' : 'Better than season avg'}
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <span style={{ width: 10, height: 10, borderRadius: 2, background: DOWN, opacity: 0.28 }} />
                {d.better === 'up' ? 'Below season avg' : 'Worse than season avg'}
              </span>
            </div>
            <span style={{ color: '#A89E8C' }}>Hover, tap, or drag across curve to inspect any game</span>
          </div>

          <div style={{ position: 'relative' }}>
            <svg
              viewBox={`0 0 ${W} ${H}`}
              width="100%"
              role="img"
              aria-label={`${d.label} rolling trend curve`}
              style={{ display: 'block', userSelect: 'none', touchAction: 'pan-y' }}
              onPointerLeave={e => { if (e.pointerType === 'mouse') setHoverIdx(null) }}
              onPointerDown={e => {
                const rect = e.currentTarget.getBoundingClientRect()
                const relX = ((e.clientX - rect.left) / rect.width) * W
                const clamped = Math.max(PL, Math.min(PL + PW, relX))
                const idx = Math.round(((clamped - PL) / PW) * (plotted.length - 1))
                setHoverIdx(Math.max(0, Math.min(plotted.length - 1, idx)))
              }}
              onPointerMove={e => {
                if (e.pointerType !== 'mouse' && e.buttons === 0) return
                const rect = e.currentTarget.getBoundingClientRect()
                const relX = ((e.clientX - rect.left) / rect.width) * W
                const clamped = Math.max(PL, Math.min(PL + PW, relX))
                const idx = Math.round(((clamped - PL) / PW) * (plotted.length - 1))
                setHoverIdx(Math.max(0, Math.min(plotted.length - 1, idx)))
              }}
            >
              <defs>
                <clipPath id={`clip-above-${k}-${w}`}>
                  <rect x={PL} y={PT} width={PW} height={Math.max(0, baseY - PT)} />
                </clipPath>
                <clipPath id={`clip-below-${k}-${w}`}>
                  <rect x={PL} y={baseY} width={PW} height={Math.max(0, PT + PH - baseY)} />
                </clipPath>
              </defs>

              {/* Horizontal gridlines + tabular Y labels */}
              {ticks.map((tv, i) => {
                const y = Y(tv)
                return (
                  <g key={i}>
                    <line x1={PL} x2={PL + PW} y1={y} y2={y} stroke={GRID} strokeWidth={1} />
                    <text x={PL - 10} y={y + 4} textAnchor="end" fontSize={11} fill={GREY} style={{ fontFamily: SANS, fontVariantNumeric: 'tabular-nums' }}>
                      {d.fmt(tv)}
                    </text>
                  </g>
                )
              })}

              {/* Subtle vertical month markers */}
              {monthMarks.map(m => (
                <g key={`${m.label}-${m.x}`}>
                  <line x1={m.x} x2={m.x} y1={PT} y2={PT + PH} stroke="#F4F1EA" strokeWidth={1} />
                  <text x={m.x + 2} y={PT + PH + 18} textAnchor="start" fontSize={11} fontWeight={700} fill={GREY} style={{ fontFamily: SANS }}>
                    {m.label}
                  </text>
                </g>
              ))}

              {/* Split above / below season-baseline shaded areas */}
              {areaD && (
                <>
                  <path d={areaD} fill={aboveColor} fillOpacity={0.14} clipPath={`url(#clip-above-${k}-${w})`} />
                  <path d={areaD} fill={belowColor} fillOpacity={0.12} clipPath={`url(#clip-below-${k}-${w})`} />
                </>
              )}

              {/* Dashed season baseline + right-edge label */}
              {season != null && (
                <g>
                  <line x1={PL} x2={PL + PW} y1={baseY} y2={baseY} stroke="#9E9689" strokeWidth={1.25} strokeDasharray="4 4" />
                  <text x={PL + PW + 8} y={baseY + 4} fontSize={11} fontWeight={700} fill={GREY} style={{ fontFamily: SANS, fontVariantNumeric: 'tabular-nums' }}>
                    Avg {d.fmt(season)}
                  </text>
                </g>
              )}

              {/* Primary rolling curve */}
              <path d={lineD} fill="none" stroke={INK} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />

              {/* Peak callout (when distinct from latest) */}
              {bestCoord && lastCoord && Math.abs(bestCoord.x - lastCoord.x) > 55 && !hoverCoord && (
                <g>
                  <circle cx={bestCoord.x} cy={bestCoord.y} r={4} fill="#FFFFFF" stroke={UP} strokeWidth={2} />
                  <text
                    x={bestCoord.x}
                    y={Math.max(16, bestCoord.y - 10)}
                    textAnchor="middle"
                    fontSize={10.5}
                    fontWeight={800}
                    fill={UP}
                    style={{ paintOrder: 'stroke', stroke: '#FFFFFF', strokeWidth: 4, fontFamily: SANS, fontVariantNumeric: 'tabular-nums' }}
                  >
                    Peak {d.fmt(bestCoord.p.v)}
                  </text>
                </g>
              )}

              {/* Latest endpoint dot + direct right-edge callout */}
              {lastCoord && (
                <g>
                  <circle
                    cx={lastCoord.x}
                    cy={lastCoord.y}
                    r={4.5}
                    fill={season != null ? ((d.better === 'up' ? lastCoord.p.v >= season : lastCoord.p.v <= season) ? UP : DOWN) : INK}
                    stroke="#FFFFFF"
                    strokeWidth={2}
                  />
                  <text
                    x={PL + PW + 8}
                    y={Math.abs(lastCoord.y - baseY) < 15 ? (lastCoord.y < baseY ? lastCoord.y - 7 : lastCoord.y + 14) : lastCoord.y + 4}
                    fontSize={12}
                    fontWeight={800}
                    fill={INK}
                    style={{ fontFamily: SANS, fontVariantNumeric: 'tabular-nums' }}
                  >
                    {d.fmt(lastCoord.p.v)}
                  </text>
                </g>
              )}

              {/* Interactive scrub crosshair */}
              {hoverCoord && (
                <g>
                  <line x1={hoverCoord.x} x2={hoverCoord.x} y1={PT} y2={PT + PH} stroke="#B8B0A2" strokeWidth={1} strokeDasharray="3 3" />
                  <circle cx={hoverCoord.x} cy={hoverCoord.y} r={5.5} fill="#FF5722" stroke="#FFFFFF" strokeWidth={2.2} />
                </g>
              )}
            </svg>

            {/* Hover Game Card */}
            {hoverCoord && (
              <div
                style={{
                  position: 'absolute',
                  left: `${(hoverCoord.x / W) * 100}%`,
                  top: `${Math.max(8, Math.min(72, (hoverCoord.y / H) * 100))}%`,
                  transform: hoverCoord.x > PL + PW * 0.58 ? 'translate(calc(-100% - 14px), -50%)' : 'translate(14px, -50%)',
                  pointerEvents: 'none',
                  background: '#FFFFFF',
                  border: `1px solid ${LINE}`,
                  borderRadius: 6,
                  padding: '9px 12px',
                  boxShadow: '0 10px 28px rgba(26,26,26,.12)',
                  minWidth: 195,
                  zIndex: 10,
                  fontFamily: SANS,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <b style={{ fontSize: 12.5, color: INK }}>{fmtDate(hoverCoord.p.date)} · {hoverCoord.p.opp || 'MLB'}</b>
                  {hoverCoord.p.kind === 'P' && (
                    <span style={{ fontSize: 9.5, fontWeight: 800, letterSpacing: '.08em', color: C.orange }}>POST</span>
                  )}
                </div>
                <div style={{ fontSize: 12, color: '#4A4339', marginTop: 3, fontWeight: 600, ...NUMS }}>
                  Game: {hoverCoord.p.line}
                </div>
                <div style={{ marginTop: 6, paddingTop: 6, borderTop: `1px solid ${C.soft}`, display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 10, fontSize: 12, ...NUMS }}>
                  <span style={{ color: GREY }}>{w === 'season' ? 'Season' : `Last ${w}`} {d.label}</span>
                  <b style={{ fontSize: 13.5, color: INK }}>{d.fmt(hoverCoord.p.v)}</b>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: 11, color: GREY, marginTop: 1, ...NUMS }}>
                  <span>{hoverCoord.p.sample}</span>
                  {season != null && (
                    <span style={{ fontWeight: 700, color: (d.better === 'up' ? hoverCoord.p.v >= season : hoverCoord.p.v <= season) ? UP : DOWN }}>
                      {d.deltaFmt(hoverCoord.p.v - season)} vs avg
                    </span>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      <Foot>
        Source: MLB Stats API game log. Each point aggregates the {w === 'season' ? 'season to date' : `trailing ${w} games`} through that date; early points reflect fewer games.
      </Foot>
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/* 2. PITCH SHAPE: Focused-scale small multiples per pitch + overlay toggle   */
/* -------------------------------------------------------------------------- */
function PitchSmallMultiple({
  pitchType,
  rows,
  metricKey,
  unit,
  color,
}: {
  pitchType: string
  rows: ShapeMonth[]
  metricKey: 'velo' | 'ivb' | 'hb' | 'relZ' | 'ext'
  unit: string
  color: string
}) {
  const valid = rows
    .filter(r => r[metricKey] != null)
    .sort((a, b) => a.month - b.month)
  if (valid.length === 0) return null

  const first = valid[0][metricKey] as number
  const last = valid[valid.length - 1][metricKey] as number
  const delta = last - first
  const totalN = valid.reduce((a, r) => a + r.n, 0)

  const W = 340
  const H = 148
  const PL = 38
  const PR = 20
  const PT = 24
  const PB = 34
  const PW = W - PL - PR
  const PH = H - PT - PB

  const vals = valid.map(r => r[metricKey] as number)
  const rawMin = Math.min(...vals)
  const rawMax = Math.max(...vals)
  const minSpan = metricKey === 'velo' ? 1.6 : metricKey === 'relZ' || metricKey === 'ext' ? 0.35 : 2.0
  const mid = (rawMin + rawMax) / 2
  const half = Math.max((rawMax - rawMin) / 2 * 1.3, minSpan / 2)
  const yMin = mid - half
  const yMax = mid + half

  const X = (i: number) => (valid.length <= 1 ? PL + PW / 2 : PL + (i / (valid.length - 1)) * PW)
  const Y = (v: number) => PT + PH - ((v - yMin) / Math.max(1e-9, yMax - yMin)) * PH

  const coords = valid.map((r, i) => ({ x: X(i), y: Y(r[metricKey] as number), r }))
  const pathD = smoothPath(coords)
  const mean = vals.reduce((a, b) => a + b, 0) / vals.length
  const meanY = Y(mean)

  return (
    <div style={{ border: `1px solid ${LINE}`, borderRadius: 6, padding: '13px 15px', background: '#FFFFFF' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8, marginBottom: 4 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
          <span style={{ width: 8, height: 8, borderRadius: '50%', background: color }} />
          <b style={{ fontSize: 15, color: INK }}>{PITCH_NAMES[pitchType] ?? pitchType}</b>
          <span style={{ fontSize: 11.5, color: GREY, ...NUMS }}>{plural(totalN, 'pitch', 'pitches')}</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 7, ...NUMS }}>
          <b style={{ fontSize: 16, color: INK }}>{last.toFixed(1)} {unit}</b>
          {valid.length >= 2 && (
            <span style={{ fontSize: 11.5, fontWeight: 800, color: Math.abs(delta) < 0.15 ? GREY : delta > 0 ? UP : DOWN }}>
              {delta >= 0 ? '+' : '−'}{Math.abs(delta).toFixed(1)}
            </span>
          )}
        </div>
      </div>

      <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ display: 'block' }} role="img" aria-label={`${PITCH_NAMES[pitchType] ?? pitchType} monthly ${metricKey}`}>
        {/* Top / mid / bottom quiet guide lines */}
        {[yMax, mean, yMin].map((tv, idx) => (
          <g key={idx}>
            <line
              x1={PL}
              x2={PL + PW}
              y1={Y(tv)}
              y2={Y(tv)}
              stroke={idx === 1 ? '#D6CFC2' : GRID}
              strokeDasharray={idx === 1 ? '3 3' : undefined}
              strokeWidth={1}
            />
            <text x={PL - 7} y={Y(tv) + 3.5} textAnchor="end" fontSize={10} fill={idx === 1 ? '#5B5347' : '#A89E8C'} style={{ fontFamily: SANS, fontVariantNumeric: 'tabular-nums' }}>
              {tv.toFixed(1)}
            </text>
          </g>
        ))}

        {/* Focused curve */}
        <path d={pathD} fill="none" stroke={color} strokeWidth={2.25} strokeLinecap="round" />

        {/* Points + direct monthly values + month & sample labels */}
        {coords.map((c, idx) => {
          const val = c.r[metricKey] as number
          const above = c.y <= meanY
          return (
            <g key={c.r.month}>
              <circle cx={c.x} cy={c.y} r={4} fill="#FFFFFF" stroke={color} strokeWidth={2.2} />
              <text
                x={c.x}
                y={above ? Math.max(12, c.y - 9) : Math.min(PT + PH - 3, c.y + 15)}
                textAnchor="middle"
                fontSize={10.5}
                fontWeight={800}
                fill={INK}
                style={{ paintOrder: 'stroke', stroke: '#FFFFFF', strokeWidth: 3.5, fontFamily: SANS, fontVariantNumeric: 'tabular-nums' }}
              >
                {val.toFixed(1)}
              </text>
              <text x={c.x} y={PT + PH + 15} textAnchor="middle" fontSize={10.5} fontWeight={700} fill={GREY} style={{ fontFamily: SANS }}>
                {MONTH[c.r.month]}
              </text>
              <text x={c.x} y={PT + PH + 27} textAnchor="middle" fontSize={9.5} fill="#A89E8C" style={{ fontFamily: SANS, fontVariantNumeric: 'tabular-nums' }}>
                {idx === 0 ? `n ${c.r.n}` : c.r.n}
              </text>
            </g>
          )
        })}
      </svg>
    </div>
  )
}

function Shape({ shape }: { shape: ShapeMonth[] }) {
  const M: { key: 'velo' | 'ivb' | 'hb' | 'relZ' | 'ext'; label: string; unit: string }[] = [
    { key: 'velo', label: 'Velocity', unit: 'mph' },
    { key: 'ivb', label: 'Vertical break', unit: 'in' },
    { key: 'hb', label: 'Horizontal break', unit: 'in' },
    { key: 'relZ', label: 'Release height', unit: 'ft' },
    { key: 'ext', label: 'Extension', unit: 'ft' },
  ]
  const [m, setM] = useState<typeof M[number]['key']>('velo')
  const types = useMemo(() => {
    const t = new Map<string, number>()
    shape.forEach(s => t.set(s.pitchType, (t.get(s.pitchType) ?? 0) + s.n))
    return [...t.entries()].sort((a, b) => b[1] - a[1]).map(x => x[0])
  }, [shape])
  const def = M.find(x => x.key === m)!
  const COL = ['#1A1A1A', '#FF5722', '#3F7CC4', '#1D9E75', '#8A8275', '#B45309']

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 16 }}>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {M.map(x => <button key={x.key} type="button" style={pill(m === x.key)} onClick={() => setM(x.key)}>{x.label}</button>)}
        </div>
        <span style={{ fontSize: 12, color: GREY }}>
          Each pitch uses its own focused scale so small month-to-month shifts stay visible.
        </span>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: 14 }}>
        {types.map((t, idx) => (
          <PitchSmallMultiple
            key={t}
            pitchType={t}
            rows={shape.filter(s => s.pitchType === t)}
            metricKey={m}
            unit={def.unit}
            color={COL[idx % COL.length]}
          />
        ))}
      </div>

      <Foot>
        Source: Baseball Savant monthly averages per pitch type (minimum 50 pitches per month). Dashed line marks that pitch&apos;s season mean; delta compares first tracked month to latest.
      </Foot>
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/* 3. FANTASY: Bespoke baseline-split game bars + smooth rolling curve        */
/* -------------------------------------------------------------------------- */
function Fantasy({ games, isPitcher }: { games: TrendGame[]; isPitcher: boolean }) {
  const [w, setW] = useState<Win>('5')
  const [hoverIdx, setHoverIdx] = useState<number | null>(null)
  const rows = games.filter(g => g.fp != null)
  const data = rows.map((g, i) => {
    const sl = win(rows, i, w)
    return { date: g.date, opp: g.opp, kind: g.kind, line: gameLine(g, isPitcher), pts: g.fp as number, avg: Math.round((sl.reduce((a, x) => a + (x.fp as number), 0) / sl.length) * 10) / 10 }
  })
  const total = rows.reduce((a, g) => a + (g.fp as number), 0)
  const mean = rows.length ? total / rows.length : 0
  const recent = data.slice(-10).reverse()
  const maxRecent = Math.max(1, ...recent.map(r => Math.abs(r.pts)))

  if (rows.length === 0) return <p style={{ color: GREY, fontSize: 14 }}>No game lines on file to score.</p>

  const W = 820
  const H = 290
  const PL = 44
  const PR = 80
  const PT = 24
  const PB = 32
  const PW = W - PL - PR
  const PH = H - PT - PB

  const vals = [...data.map(d => d.pts), ...data.map(d => d.avg), 0]
  const yMin = Math.min(0, ...vals)
  const yMax = Math.max(1, ...vals) * 1.08
  const X = (i: number) => (data.length <= 1 ? PL + PW / 2 : PL + ((i + 0.5) / data.length) * PW)
  const Y = (v: number) => PT + PH - ((v - yMin) / Math.max(1e-9, yMax - yMin)) * PH
  const zeroY = Y(0)
  const meanY = Y(mean)
  const barW = Math.max(2, Math.min(12, (PW / Math.max(1, data.length)) * 0.62))

  const avgCoords = data.map((d, i) => ({ x: X(i), y: Y(d.avg) }))
  const avgPath = smoothPath(avgCoords)
  const active = hoverIdx != null ? data[hoverIdx] ?? data[data.length - 1] : data[data.length - 1]
  const ticks = niceTicks(yMin, yMax, 4)

  const monthMarks: { x: number; label: string }[] = []
  let prevM = ''
  for (let i = 0; i < data.length; i++) {
    const m = monthOf(data[i].date)
    if (m !== prevM) {
      prevM = m
      monthMarks.push({ x: X(i), label: m })
    }
  }

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 14 }}>
        <div style={{ display: 'inline-flex', gap: 2, padding: 3, background: C.soft, borderRadius: 6 }}>
          {WINS.map(([v, l]) => (
            <button
              key={v}
              type="button"
              onClick={() => setW(v)}
              style={{
                padding: '5px 11px',
                borderRadius: 4,
                border: 0,
                background: w === v ? '#FFFFFF' : 'transparent',
                color: w === v ? INK : GREY,
                fontSize: 12.5,
                fontWeight: w === v ? 800 : 600,
                cursor: 'pointer',
                fontFamily: SANS,
                boxShadow: w === v ? '0 1px 2px rgba(26,26,26,.08)' : 'none',
              }}
            >
              {l}
            </button>
          ))}
        </div>
        <div style={{ fontSize: 12.5, color: GREY, ...NUMS }}>
          {fmtDate(active.date)} · {active.opp}: <b style={{ color: INK }}>{active.pts} pts</b> ({w === 'season' ? 'season' : `last ${w}`} avg {active.avg})
        </div>
      </div>

      {/* Summary hairline strip */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', borderTop: `1px solid ${LINE}`, borderBottom: `1px solid ${LINE}`, marginBottom: 14 }}>
        {[
          { l: 'Season total', v: total.toFixed(1), s: plural(rows.length, 'game') },
          { l: 'Per game', v: mean.toFixed(1), s: 'season average' },
          { l: 'Best outing', v: String(Math.max(...rows.map(r => r.fp as number))), s: 'single-game high' },
          { l: 'Latest', v: String(data[data.length - 1].pts), s: `${fmtDate(data[data.length - 1].date)} · ${data[data.length - 1].opp}` },
        ].map((item, idx) => (
          <div key={item.l} style={{ padding: '11px 14px', borderLeft: idx === 0 ? 'none' : `1px solid ${LINE}` }}>
            <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '.08em', textTransform: 'uppercase', color: GREY }}>{item.l}</div>
            <div style={{ fontSize: 24, fontWeight: 800, color: INK, marginTop: 2, ...NUMS }}>{item.v}</div>
            <div style={{ fontSize: 11.5, color: GREY, marginTop: 1, ...NUMS }}>{item.s}</div>
          </div>
        ))}
      </div>

      <div style={{ position: 'relative' }}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          width="100%"
          style={{ display: 'block', userSelect: 'none', touchAction: 'pan-y' }}
          onPointerLeave={e => { if (e.pointerType === 'mouse') setHoverIdx(null) }}
          onPointerDown={e => {
            const rect = e.currentTarget.getBoundingClientRect()
            const relX = ((e.clientX - rect.left) / rect.width) * W
            const clamped = Math.max(PL, Math.min(PL + PW, relX))
            const idx = Math.floor(((clamped - PL) / PW) * data.length)
            setHoverIdx(Math.max(0, Math.min(data.length - 1, idx)))
          }}
          onPointerMove={e => {
            if (e.pointerType !== 'mouse' && e.buttons === 0) return
            const rect = e.currentTarget.getBoundingClientRect()
            const relX = ((e.clientX - rect.left) / rect.width) * W
            const clamped = Math.max(PL, Math.min(PL + PW, relX))
            const idx = Math.floor(((clamped - PL) / PW) * data.length)
            setHoverIdx(Math.max(0, Math.min(data.length - 1, idx)))
          }}
        >
          {ticks.map((tv, i) => (
            <g key={i}>
              <line x1={PL} x2={PL + PW} y1={Y(tv)} y2={Y(tv)} stroke={GRID} strokeWidth={1} />
              <text x={PL - 8} y={Y(tv) + 4} textAnchor="end" fontSize={11} fill={GREY} style={{ fontFamily: SANS, fontVariantNumeric: 'tabular-nums' }}>
                {Math.round(tv)}
              </text>
            </g>
          ))}

          {monthMarks.map(m => (
            <text key={`${m.label}-${m.x}`} x={m.x} y={PT + PH + 18} textAnchor="start" fontSize={11} fontWeight={700} fill={GREY} style={{ fontFamily: SANS }}>
              {m.label}
            </text>
          ))}

          {/* Zero line & season average dashed line */}
          <line x1={PL} x2={PL + PW} y1={zeroY} y2={zeroY} stroke="#D6CFC2" strokeWidth={1} />
          <line x1={PL} x2={PL + PW} y1={meanY} y2={meanY} stroke="#9E9689" strokeDasharray="4 4" strokeWidth={1.2} />
          <text x={PL + PW + 8} y={meanY + 4} fontSize={11} fontWeight={700} fill={GREY} style={{ fontFamily: SANS, fontVariantNumeric: 'tabular-nums' }}>
            Avg {mean.toFixed(1)}
          </text>

          {/* Per-game slim bars */}
          {data.map((d, i) => {
            const x = X(i) - barW / 2
            const yTop = Math.min(Y(d.pts), zeroY)
            const h = Math.max(1.5, Math.abs(Y(d.pts) - zeroY))
            const hi = hoverIdx === i
            const fill = hi ? '#FF5722' : d.pts >= mean ? '#9BC9B6' : '#DFD9CE'
            return <rect key={d.date + i} x={x} y={yTop} width={barW} height={h} rx={1.5} fill={fill} />
          })}

          {/* Rolling average line */}
          <path d={avgPath} fill="none" stroke={INK} strokeWidth={2.2} strokeLinecap="round" />
          {avgCoords.length > 0 && (
            <g>
              <circle cx={avgCoords[avgCoords.length - 1].x} cy={avgCoords[avgCoords.length - 1].y} r={4} fill={INK} stroke="#FFFFFF" strokeWidth={2} />
              <text x={PL + PW + 8} y={avgCoords[avgCoords.length - 1].y + 4} fontSize={11.5} fontWeight={800} fill={INK} style={{ fontFamily: SANS, fontVariantNumeric: 'tabular-nums' }}>
                {data[data.length - 1].avg}
              </text>
            </g>
          )}
        </svg>

        {hoverIdx != null && data[hoverIdx] && (
          <div
            style={{
              position: 'absolute',
              left: `${(X(hoverIdx) / W) * 100}%`,
              top: `${Math.max(10, Math.min(72, (Y(data[hoverIdx].pts) / H) * 100))}%`,
              transform: X(hoverIdx) > PL + PW * 0.58 ? 'translate(calc(-100% - 14px), -50%)' : 'translate(14px, -50%)',
              pointerEvents: 'none',
              background: '#FFFFFF',
              border: `1px solid ${LINE}`,
              borderRadius: 6,
              padding: '9px 12px',
              boxShadow: '0 10px 28px rgba(26,26,26,.12)',
              minWidth: 190,
              zIndex: 10,
              fontFamily: SANS,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <b style={{ fontSize: 12.5, color: INK }}>{fmtDate(data[hoverIdx].date)} · {data[hoverIdx].opp || 'MLB'}</b>
              {data[hoverIdx].kind === 'P' && (
                <span style={{ fontSize: 9.5, fontWeight: 800, letterSpacing: '.08em', color: C.orange }}>POST</span>
              )}
            </div>
            <div style={{ fontSize: 12, color: '#4A4339', marginTop: 3, fontWeight: 600, ...NUMS }}>
              Game: {data[hoverIdx].line}
            </div>
            <div style={{ marginTop: 6, paddingTop: 6, borderTop: `1px solid ${C.soft}`, display: 'flex', justifyContent: 'space-between', gap: 10, fontSize: 12, ...NUMS }}>
              <span style={{ color: GREY }}>Fantasy points</span>
              <b style={{ fontSize: 13.5, color: INK }}>{data[hoverIdx].pts} pts</b>
            </div>
            <div style={{ fontSize: 11, color: GREY, marginTop: 1, ...NUMS }}>
              {w === 'season' ? 'Season' : `Last ${w}`} avg: {data[hoverIdx].avg}
            </div>
          </div>
        )}
      </div>

      {/* Recent 10 games with subtle proportional bar */}
      <div style={{ marginTop: 14 }}>
        {recent.map(r => (
          <div key={r.date} style={{ display: 'grid', gridTemplateColumns: '64px minmax(0,1fr) minmax(70px,140px) 46px', gap: 10, alignItems: 'center', padding: '7px 0', borderTop: `1px solid ${C.soft}`, fontSize: 13 }}>
            <span style={{ color: GREY, ...NUMS }}>{fmtDate(r.date)}</span>
            <span style={{ color: INK, fontWeight: 600 }}>{r.opp}</span>
            <div style={{ height: 6, background: '#EFECE4', borderRadius: 3, overflow: 'hidden' }}>
              <div style={{ width: `${Math.max(4, (Math.max(0, r.pts) / maxRecent) * 100)}%`, height: '100%', background: r.pts >= mean ? UP : '#8A8275', borderRadius: 3 }} />
            </div>
            <b style={{ textAlign: 'right', color: INK, ...NUMS }}>{r.pts}</b>
          </div>
        ))}
      </div>
      <Foot>ESPN-style scoring from the game log. Green bars indicate outings above his season per-game average. Fantasy points appear on this tab only.</Foot>
    </div>
  )
}

export default function TrendExplorer({ games, isPitcher, shape }: { games: TrendGame[]; isPitcher: boolean; shape: ShapeMonth[] }) {
  const tabs = [
    ['results', 'Results'],
    ...(isPitcher && shape.length ? [['shape', 'Pitch shape']] : []),
    ['fantasy', 'Fantasy'],
  ] as [string, string][]
  const [t, setT] = useState('results')

  return (
    <div>
      <div role="tablist" style={{ display: 'flex', gap: 24, borderBottom: `1px solid ${LINE}`, marginBottom: 18 }}>
        {tabs.map(([k, l]) => (
          <button
            key={k}
            role="tab"
            aria-selected={t === k}
            type="button"
            onClick={() => setT(k)}
            style={{
              padding: '9px 0',
              background: 'none',
              border: 'none',
              borderBottom: `2.5px solid ${t === k ? INK : 'transparent'}`,
              marginBottom: -1,
              fontSize: 14.5,
              fontWeight: 800,
              color: t === k ? INK : GREY,
              cursor: 'pointer',
              fontFamily: SANS,
            }}
          >
            {l}
          </button>
        ))}
      </div>
      {t === 'results' && <Results games={games} isPitcher={isPitcher} />}
      {t === 'shape' && <Shape shape={shape} />}
      {t === 'fantasy' && <Fantasy games={games} isPitcher={isPitcher} />}
    </div>
  )
}
