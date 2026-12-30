'use client'

// src/components/lab-profile/HitterSwingBoard.tsx
//
// Rebuilt Batting Lab Swing Adaptation & Correlation Lab:
//   1. Interactive Traced Swing Stage ("How His Swing Changes"): click any context (Fastballs, Breaking, Offspeed,
//      Two Strikes, Hitter Ahead, vs RHP, vs LHP, High/Low Zone) to overlay that situation LIVE on the traced
//      HITTER_TRACE Side + Catcher figures against his Season Baseline, with a 6-metric Mechanical Delta Strip.
//   2. The Timing Fan (Polar Contact Depth x Attack Direction) + 3 Timing Band cards (Out Front / Middle / Deep).
//   3. Swing Physics Correlation Explorer ("How the pieces of his swing move together"): 4 live Pearson/OLS relationships with
//      interactive regression scatter plot.
//   4. Situational Swing Adaptation Matrix (clean tabbed editorial hairline tables: By Count & Situation,
//      By Pitch Type, By Zone Height & Hand, Month by Month & 3-Year Trend).
//   5. Swing DNA MLB Percentile Bars.

import { useMemo, useState } from 'react'
import { C, SANS, percentileBand } from '@/components/team/ui'
import { pitchColor } from '@/lib/lab/pitch-meta'
import type { HitterSwingPayload, SwingCorr, SwingSplitRow } from '@/lib/lab-profile/hitter-swing'
import ScrollCues from './ScrollCues'
import SwingPathFigure from './SwingPathFigure'
import TimingFan from './TimingFan'
import { useTabShareCard, type TabShareCardSpec } from './TabShareContext'

type MatrixTab = 'count' | 'pitch' | 'zone' | 'time'

const COMP_BLUE = '#2F6DB5'
const BLUE_ACCENT = '#1D4ED8'
const BLUE_TINT = '#EFF6FF'
const BLUE_TEXT = '#1E40AF'
const f1 = (v: number | null, s = '') => (v == null ? '–' : `${v.toFixed(1)}${s}`)
const f2 = (v: number | null, s = '') => (v == null ? '–' : `${v.toFixed(2)}${s}`)
const f3 = (v: number | null) => (v == null ? '–' : v.toFixed(3).replace(/^0/, ''))
const pc1 = (v: number | null) => (v == null ? '–' : `${(v * 100).toFixed(1)}%`)

function fmtDelta(cur: number | null, base: number | null, digits: number, unit: string, isPct = false): string {
  if (cur == null || base == null) return ''
  const diff = isPct ? (cur - base) * 100 : cur - base
  if (Math.abs(diff) < 0.05) return '0.0' + unit
  return `${diff > 0 ? '+' : '-'}${Math.abs(diff).toFixed(digits)}${unit}`
}

const CSS = `
.sw{display:grid;grid-template-columns:minmax(0,1fr);gap:16px;font-variant-numeric:tabular-nums;color:${C.ink}}
.sw-ctx{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:14px}
.sw-ctx button{min-height:40px;padding:0 12px;border:1px solid ${C.lineStrong};border-radius:6px;background:${C.card};font:inherit;font-size:12.5px;font-weight:700;color:${C.body};cursor:pointer}
.sw-ctx button[aria-pressed=true]{background:${BLUE_TINT};border-color:${BLUE_ACCENT};color:${BLUE_TEXT}}
.sw-coach-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin-top:12px}
.sw-coach-card{border:1px solid ${C.line};border-radius:6px;padding:12px;background:${C.cream};display:grid;gap:5px}
.sw-coach-card h4{margin:0;font-size:13px;font-weight:800;color:${C.ink}}
.sw-coach-card p{margin:0;font-size:12px;color:${C.body};line-height:1.45}
.sw-coach-meta{font-size:11px;color:${C.mute};font-weight:600}
.sw-note{margin:0 0 12px;padding:10px 12px;border:1px solid rgba(29,78,216,0.18);border-radius:6px;background:${BLUE_TINT};font-size:12.5px;color:${C.ink};line-height:1.5}
.sw-compare{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin:8px 0 10px}
.sw-compare>div{border:1px solid ${C.line};border-radius:6px;padding:8px 10px;background:${C.cream};font-size:12px;color:${C.body}}
.sw-compare strong{display:block;font-size:10.5px;text-transform:uppercase;letter-spacing:.06em;color:${C.mute};margin-bottom:2px}
.sw-legend{display:flex;flex-wrap:wrap;gap:14px;font-size:11.5px;font-weight:600;color:${C.body};margin-top:8px}
.sw-legend i{display:inline-block;width:9px;height:9px;border-radius:50%;margin-right:5px;vertical-align:middle}
@media(max-width:960px){.sw-coach-grid,.sw-compare{grid-template-columns:minmax(0,1fr)}}
.sw-hero{display:grid;grid-template-columns:minmax(0,1fr) 300px;gap:14px;align-items:stretch}
.sw-kpis{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;align-content:start}
.sw-kpi{border:1px solid ${C.line};border-radius:6px;padding:10px 12px;background:${C.cream}}
.sw-kpi-l{font-size:10px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:${C.mute}}
.sw-kpi-v{font-size:20px;font-weight:800;line-height:1.15;margin-top:3px;color:${C.ink}}
.sw-kpi-s{font-size:11px;color:${C.mute};margin-top:2px;font-weight:600}
.sw-corr-grid{display:grid;grid-template-columns:minmax(0,360px) minmax(0,1fr);gap:18px;align-items:start}
.tf-grid{display:grid;grid-template-columns:minmax(0,480px) minmax(0,1fr);gap:18px;align-items:start}
@media(max-width:1280px){.sw-hero{grid-template-columns:minmax(0,1fr)}.sw-kpis{grid-template-columns:repeat(3,minmax(0,1fr))}}
@media(max-width:960px){.tf-grid{grid-template-columns:minmax(0,1fr) !important}}
.sw-corr-list{display:grid;gap:8px}
.sw-corr-btn{width:100%;text-align:left;min-height:58px;border:1px solid ${C.line};border-radius:6px;padding:10px 12px;background:${C.card};font:inherit;color:${C.ink};cursor:pointer;display:flex;justify-content:space-between;align-items:center;gap:10px}
.sw-corr-btn[aria-pressed=true]{border-color:${BLUE_ACCENT};background:${BLUE_TINT}}
.sw-corr-btn b{display:block;font-size:13.5px;font-weight:800}
.sw-corr-btn span{display:block;font-size:11.5px;color:${C.mute};margin-top:1px}
.sw-corr-r{font-size:16px;font-weight:800;white-space:nowrap}
.sw-tabs{display:flex;gap:4px;overflow-x:auto;border-bottom:1px solid ${C.line};margin-bottom:14px}
.sw-tabs button{min-height:44px;padding:0 14px;border:0;border-bottom:3px solid transparent;background:none;font:inherit;font-size:13px;font-weight:700;color:${C.mute};cursor:pointer;white-space:nowrap}
.sw-tabs button[aria-selected=true]{border-bottom-color:${BLUE_ACCENT};color:${BLUE_TEXT}}
.sw-bars{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px 24px}
.sw-bar{display:grid;gap:4px;padding:8px 0;border-bottom:1px solid ${C.line}}
.sw-bar-top{display:flex;justify-content:space-between;align-items:baseline;gap:8px;font-size:13px}
.sw-bar-top b{font-weight:800}
.sw-bar-track{position:relative;height:7px;background:${C.sand};border-radius:3px;overflow:hidden}
.sw-bar-fill{height:100%;border-radius:3px}
.sw-bar-sub{display:flex;justify-content:space-between;font-size:11px;color:${C.mute}}
.sw-dot{display:inline-block;width:9px;height:9px;border-radius:2px;margin-right:7px;vertical-align:middle}
.sw-delta{font-size:11px;color:${C.mute};margin-left:4px;font-weight:600}
@media(max-width:1120px){.sw-kpis{grid-template-columns:repeat(3,minmax(0,1fr))}.sw-corr-grid{grid-template-columns:minmax(0,1fr)}}
@media(max-width:900px){.sw-bars{grid-template-columns:minmax(0,1fr)}}
@media(max-width:599px){.sw-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}}
`

function CorrelationPlot({ corr }: { corr: SwingCorr }) {
  const W = 720, H = 300
  const padL = 48, padR = 20, padT = 22, padB = 42
  if (!corr.pts.length) {
    return <p style={{ margin: 0, fontSize: 13, color: C.mute }}>Not enough swings to plot this relationship.</p>
  }
  const xs = corr.pts.map(p => p[0])
  const ys = corr.pts.map(p => p[1])
  const xMin = Math.min(...xs), xMax = Math.max(...xs)
  const yMin = Math.min(...ys), yMax = Math.max(...ys)
  const xPad = (xMax - xMin) * 0.08 || 1
  const yPad = (yMax - yMin) * 0.1 || 1
  const loX = xMin - xPad, hiX = xMax + xPad
  const loY = yMin - yPad, hiY = yMax + yPad
  const sx = (v: number) => padL + ((v - loX) / (hiX - loX)) * (W - padL - padR)
  const sy = (v: number) => H - padB - ((v - loY) / (hiY - loY)) * (H - padT - padB)

  const xTicks = [0, 0.25, 0.5, 0.75, 1].map(t => loX + t * (hiX - loX))
  const yTicks = [0, 0.25, 0.5, 0.75, 1].map(t => loY + t * (hiY - loY))

  const hasLine = corr.slope != null && corr.intercept != null
  const lx1 = xMin, ly1 = hasLine ? corr.slope! * lx1 + corr.intercept! : 0
  const lx2 = xMax, ly2 = hasLine ? corr.slope! * lx2 + corr.intercept! : 0

  const absR = Math.abs(corr.r ?? 0)
  const strength = absR >= 0.55 ? 'Strong link' : absR >= 0.3 ? 'Moderate link' : 'Mild / noisy link'

  return (
    <div>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'baseline', gap: 8, marginBottom: 6 }}>
        <div>
          <strong style={{ fontSize: 15.5, color: C.ink }}>{corr.title}: {corr.subtitle}</strong>
          <p style={{ margin: '3px 0 0', fontSize: 12.5, color: C.mute, lineHeight: 1.45 }}>{corr.plainExplain}</p>
        </div>
        <span style={{ fontSize: 12, fontWeight: 700, color: absR >= 0.3 ? BLUE_TEXT : C.mute }}>
          {strength} (r = {corr.r != null ? `${corr.r >= 0 ? '+' : '-'}${Math.abs(corr.r).toFixed(2)}` : '–'}, n = {corr.n.toLocaleString()})
        </span>
      </div>

      <p className="sw-note" style={{ marginBottom: 8 }}>
        <strong>On average:</strong> {corr.takeaway}
      </p>

      {(corr.lowCompare || corr.highCompare) && (
        <div className="sw-compare">
          {corr.lowCompare && <div><strong>Left side of chart</strong>{corr.lowCompare}</div>}
          {corr.highCompare && <div><strong>Right side of chart</strong>{corr.highCompare}</div>}
        </div>
      )}

      <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ display: 'block', background: C.cream, border: `1px solid ${C.line}`, borderRadius: 6 }} role="img" aria-label={corr.subtitle}>
        {yTicks.map((v, i) => (
          <g key={`y-${i}`}>
            <line x1={padL} y1={sy(v)} x2={W - padR} y2={sy(v)} stroke={C.line} strokeDasharray="3 3" />
            <text x={padL - 8} y={sy(v) + 3.5} textAnchor="end" fontSize={10} fill={C.mute}>{v.toFixed(1)}</text>
          </g>
        ))}
        {xTicks.map((v, i) => (
          <g key={`x-${i}`}>
            <line x1={sx(v)} y1={padT} x2={sx(v)} y2={H - padB} stroke={C.line} strokeDasharray="3 3" />
            <text x={sx(v)} y={H - padB + 16} textAnchor="middle" fontSize={10} fill={C.mute}>{v.toFixed(1)}</text>
          </g>
        ))}
        <text x={(padL + W - padR) / 2} y={H - 8} textAnchor="middle" fontSize={10.5} fontWeight={700} fill={C.body}>
          {corr.xLabel}
        </text>
        <text x={14} y={(padT + H - padB) / 2} textAnchor="middle" fontSize={10.5} fontWeight={700} fill={C.body} transform={`rotate(-90 14 ${(padT + H - padB) / 2})`}>
          {corr.yLabel}
        </text>
        {corr.pts.map(([x, y, hi], i) => (
          <circle
            key={i}
            cx={sx(x)}
            cy={sy(y)}
            r={hi ? 4 : 2.8}
            fill={hi ? BLUE_ACCENT : '#94A3B8'}
            fillOpacity={hi ? 0.9 : 0.45}
          />
        ))}
        {hasLine && (
          <line
            x1={sx(lx1)}
            y1={Math.max(padT, Math.min(H - padB, sy(ly1)))}
            x2={sx(lx2)}
            y2={Math.max(padT, Math.min(H - padB, sy(ly2)))}
            stroke={C.ink}
            strokeWidth={2.4}
            strokeLinecap="round"
          />
        )}
      </svg>

      <div className="sw-legend">
        <span><i style={{ background: BLUE_ACCENT }} />{corr.highlightLabel}</span>
        <span><i style={{ background: '#94A3B8' }} />Other tracked swings</span>
        <span><i style={{ background: C.ink, borderRadius: 1, height: 3, width: 14 }} />Average trendline</span>
      </div>
    </div>
  )
}

function SplitMatrixTable({
  rows,
  baseline,
  firstHeader,
  showPitchColor = false,
}: {
  rows: SwingSplitRow[]
  baseline: SwingSplitRow
  firstHeader: string
  showPitchColor?: boolean
}) {
  return (
    <div className="ov-scroll">
      <table className="ov-tbl">
        <thead>
          <tr>
            <th>{firstHeader}</th>
            <th>Swings</th>
            <th>Bat Speed</th>
            <th>Swing Len</th>
            <th>Attack Angle</th>
            <th>Swing Tilt</th>
            <th>Contact Depth</th>
            <th>Whiff%</th>
            <th>Hard-Hit%</th>
            <th>xwOBA</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(r => (
            <tr key={r.key}>
              <th>
                {showPitchColor && r.pitchCode && <span className="sw-dot" style={{ background: pitchColor(r.pitchCode) }} />}
                {r.label}
              </th>
              <td>{r.swings.toLocaleString()}</td>
              <td>
                <strong>{f1(r.batSpeed)}</strong>
                <span className="sw-delta">{fmtDelta(r.batSpeed, baseline.batSpeed, 1, '')}</span>
              </td>
              <td>
                <strong>{f2(r.swingLen, ' ft')}</strong>
                <span className="sw-delta">{fmtDelta(r.swingLen, baseline.swingLen, 2, '')}</span>
              </td>
              <td>
                <strong>{f1(r.attackAngle, '°')}</strong>
                <span className="sw-delta">{fmtDelta(r.attackAngle, baseline.attackAngle, 1, '°')}</span>
              </td>
              <td>{f1(r.swingTilt, '°')}</td>
              <td>
                <strong>{f1(r.contactY, '"')}</strong>
                <span className="sw-delta">{fmtDelta(r.contactY, baseline.contactY, 1, '"')}</span>
              </td>
              <td>{pc1(r.whiffPct)}</td>
              <td>{pc1(r.hardPct)}<span className="sw-delta">{r.hardN} of {r.bip}</span></td>
              <td style={{ fontWeight: 800, color: C.ink }}>{f3(r.xwoba)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export default function HitterSwingBoard({
  data,
  name,
  bats = 'R',
}: {
  data: HitterSwingPayload | null
  name: string
  bats?: 'L' | 'R'
}) {
  const [ctxKey, setCtxKey] = useState<string>('all')
  const [corrKey, setCorrKey] = useState<SwingCorr['key']>('depth_aa')
  const [mTab, setMTab] = useState<MatrixTab>('count')

  const shareSpec = useMemo<TabShareCardSpec | null>(() => {
    if (!data) return null
    const base = data.baseline
    const bsBar = data.bars.find(b => b.key === 'batSpeed')
    const slBar = data.bars.find(b => b.key === 'swingLen')
    const bestWin = [...data.attackWindows]
      .filter(w => w.swings >= 15 && w.xwoba != null)
      .sort((a, b) => (b.xwoba ?? 0) - (a.xwoba ?? 0))[0]
    const maxXw = Math.max(0.45, ...data.attackWindows.map(w => w.xwoba ?? 0))
    return {
      tabKey: 'swing',
      tabLabel: 'Swing Lab',
      headline: `${data.season} Hawk-Eye swing mechanics, competitive bat speed, and attack-angle output.`,
      season: data.season,
      sampleNote: `${data.swings.toLocaleString('en-US')} competitive swings vs ${data.poolN} qualified MLB hitters · Baseball Savant`,
      kpis: [
        { label: 'Bat Speed', value: f1(base.batSpeed, ' mph'), sub: `MLB med ${f1(data.leagueAvg.batSpeed, ' mph')}`, pct: bsBar?.pct, accent: 'blue' },
        { label: 'Swing Length', value: f2(base.swingLen, ' ft'), sub: `MLB med ${f2(data.leagueAvg.swingLen, ' ft')}`, pct: slBar?.pct },
        { label: 'Attack Angle', value: f1(base.attackAngle, '°'), sub: `Tilt ${f1(base.swingTilt, '°')}` },
        { label: 'Hard-Hit %', value: pc1(base.hardPct), sub: `Fast swings ${pc1(base.fastPct)}` },
      ],
      visual: {
        kind: 'bars',
        title: 'Attack-angle windows vs production (xwOBA)',
        subtitle: 'Damage produced when his barrel enters each vertical attack window',
        rows: data.attackWindows.map(w => ({
          label: w.label,
          sub: `${w.rangeNote} · ${Math.round(w.share * 100)}%`,
          valueText: w.xwoba != null ? w.xwoba.toFixed(3).replace(/^0/, '') : '–',
          detail: w.hardPct != null ? `${Math.round(w.hardPct * 100)}% HH` : undefined,
          fill: w.xwoba != null ? w.xwoba / maxXw : 0,
          color: bestWin && w.key === bestWin.key ? '#1D4ED8' : '#3B82F6',
        })),
      },
      highlights: [
        ...(bestWin ? [{ label: 'Peak attack window', value: `${bestWin.label} (${bestWin.xwoba?.toFixed(3).replace(/^0/, '')} xwOBA)`, tone: 'good' as const }] : []),
        { label: 'Contact depth', value: f1(base.contactY, '" out front'), tone: 'blue' },
        { label: 'Fast-swing rate (75+)', value: pc1(base.fastPct) },
      ],
    }
  }, [data])
  useTabShareCard(shareSpec)

  if (!data) {
    return (
      <div className="ov-card" style={{ fontFamily: SANS }}>
        <p style={{ margin: 0, fontSize: 14, color: C.mute }}>No Statcast bat-tracking swings stored for {name} yet.</p>
      </div>
    )
  }

  const last = name.split(' ').slice(-1)[0] || 'Him'
  const activeCtx = data.contexts.find(c => c.key === ctxKey) ?? data.baseline
  const isBase = activeCtx.key === 'all'
  const activeCorr = data.correlations.find(c => c.key === corrKey) ?? data.correlations[0]

  const figMe = {
    attack: activeCtx.attackAngle,
    tilt: activeCtx.swingTilt,
    speed: activeCtx.batSpeed,
    length: activeCtx.swingLen,
    pitchAngle: activeCtx.pitchAngle,
  }
  const figRef = isBase
    ? {
        attack: data.leagueAvg.attackAngle,
        tilt: data.leagueAvg.swingTilt,
        speed: data.leagueAvg.batSpeed,
        length: data.leagueAvg.swingLen,
      }
    : {
        attack: data.baseline.attackAngle,
        tilt: data.baseline.swingTilt,
        speed: data.baseline.batSpeed,
        length: data.baseline.swingLen,
      }

  return (
    <div className="sw" style={{ fontFamily: SANS }}>
      <style>{CSS}</style>
      <ScrollCues />

      {/* 1. Interactive Traced Swing Stage */}
      <section className="ov-card">
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'baseline', gap: 8, marginBottom: 10 }}>
          <div>
            <h3 className="ov-h" style={{ margin: 0 }}>How {name}&apos;s swing adapts ({data.season})</h3>
            <p style={{ margin: '3px 0 0', fontSize: 12, color: C.mute }}>
              Select any pitch type, count, platoon, or zone height to overlay his live swing adaptation against his season baseline.
            </p>
          </div>
          <span style={{ fontSize: 12, color: C.mute }}>
            {activeCtx.swings.toLocaleString()} swings{isBase ? ` vs ${data.poolN} qualified MLB hitters` : ` (${Math.round((activeCtx.swings / Math.max(1, data.swings)) * 100)}% of season)`}
          </span>
        </div>

        <div className="sw-ctx" role="group" aria-label="Swing situation filter">
          {data.contexts.map(c => (
            <button key={c.key} type="button" aria-pressed={activeCtx.key === c.key} onClick={() => setCtxKey(c.key)}>
              {c.key === 'all' ? 'Season avg' : c.label}
            </button>
          ))}
        </div>

        <div className="sw-hero">
          <SwingPathFigure
            me={figMe}
            refData={figRef}
            bats={bats}
            meLabel={isBase ? last : activeCtx.label}
            refLabel={isBase ? 'MLB median' : `${last} season`}
            refColor={isBase ? C.stone : COMP_BLUE}
            layout="dual"
          />

          <div className="sw-kpis">
            {[
              {
                l: 'Bat Speed',
                v: f1(activeCtx.batSpeed, ' mph'),
                s: isBase ? `MLB ${f1(data.leagueAvg.batSpeed, ' mph')}` : `${fmtDelta(activeCtx.batSpeed, data.baseline.batSpeed, 1, ' mph')} vs avg`,
              },
              {
                l: 'Swing Length',
                v: f2(activeCtx.swingLen, ' ft'),
                s: isBase ? `MLB ${f2(data.leagueAvg.swingLen, ' ft')}` : `${fmtDelta(activeCtx.swingLen, data.baseline.swingLen, 2, ' ft')} vs avg`,
              },
              {
                l: 'Attack Angle',
                v: f1(activeCtx.attackAngle, '°'),
                s: isBase ? `MLB ${f1(data.leagueAvg.attackAngle, '°')}` : `${fmtDelta(activeCtx.attackAngle, data.baseline.attackAngle, 1, '°')} vs avg`,
              },
              {
                l: 'Swing Tilt',
                v: f1(activeCtx.swingTilt, '°'),
                s: isBase ? `MLB ${f1(data.leagueAvg.swingTilt, '°')}` : `${fmtDelta(activeCtx.swingTilt, data.baseline.swingTilt, 1, '°')} vs avg`,
              },
              {
                l: 'Contact Depth',
                v: f1(activeCtx.contactY, '"'),
                s: isBase ? 'Inches out front' : `${fmtDelta(activeCtx.contactY, data.baseline.contactY, 1, '"')} vs avg`,
              },
              {
                l: 'Whiff% / xwOBA',
                v: `${pc1(activeCtx.whiffPct)}`,
                s: `xwOBA ${f3(activeCtx.xwoba)} | Hard-hit ${pc1(activeCtx.hardPct)} (${activeCtx.hardN} of ${activeCtx.bip} in play)`,
              },
            ].map(k => (
              <div key={k.l} className="sw-kpi">
                <div className="sw-kpi-l">{k.l}</div>
                <div className="sw-kpi-v">{k.v}</div>
                <div className="sw-kpi-s">{k.s}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 1b. Batting Coach Mechanics Readout: Attack Angle Windows & Pitch-Family Optimal Bands */}
      {data.attackWindows.some(w => w.swings > 0) && (
        <section className="ov-card">
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'baseline', gap: 8, marginBottom: 8 }}>
            <div>
              <h3 className="ov-h" style={{ margin: 0 }}>Batting coach mechanics: when his swing lands in each window</h3>
              <p style={{ margin: '3px 0 0', fontSize: 12.5, color: C.mute }}>
                Hitters do not dial in a protractor mid-swing. This shows what actually happens to his contact quality and whiff rate when his timing puts the barrel in each attack-angle band.
              </p>
            </div>
          </div>

          {(() => {
            const usable = data.attackWindows.filter(w => w.swings >= 20 && w.xwoba != null)
            const best = [...usable].sort((a, b) => (b.xwoba ?? 0) - (a.xwoba ?? 0))[0] ?? null
            return best ? (
              <p className="sw-note">
                <strong>Sweet-spot path for {last}:</strong> His best production occurs in the <b>{best.label}</b> window ({best.rangeNote}), where he posts <b>{f3(best.xwoba)} xwOBA</b>, <b>{pc1(best.hardPct)} hard contact</b>, and <b>{pc1(best.barrelPct)} barrels</b> across {best.swings} swings ({Math.round(best.share * 100)}% of his tracked swings).
              </p>
            ) : null
          })()}

          <div className="ov-scroll">
            <table className="ov-tbl">
              <thead>
                <tr>
                  <th>Attack-angle window</th>
                  <th>Swings</th>
                  <th>Share</th>
                  <th>Whiff%</th>
                  <th>Avg LA</th>
                  <th>Avg EV</th>
                  <th>Hard-Hit%</th>
                  <th>Barrel%</th>
                  <th>xwOBA</th>
                </tr>
              </thead>
              <tbody>
                {data.attackWindows.map(w => {
                  const thin = w.swings < 20
                  return (
                    <tr key={w.key} style={{ opacity: thin ? 0.55 : 1 }}>
                      <th>
                        <strong style={{ display: 'block', color: C.ink }}>{w.label}</strong>
                        <span style={{ display: 'block', fontSize: 11, fontWeight: 500, color: C.mute }}>{w.rangeNote}</span>
                      </th>
                      <td>{w.swings.toLocaleString()}</td>
                      <td>{Math.round(w.share * 100)}%</td>
                      <td>{pc1(w.whiffPct)}</td>
                      <td>{f1(w.avgLa, '°')}</td>
                      <td><strong>{f1(w.avgEv)}</strong></td>
                      <td>{pc1(w.hardPct)}</td>
                      <td>{pc1(w.barrelPct)}</td>
                      <td style={{ fontWeight: 800, color: (w.xwoba ?? 0) >= 0.36 ? BLUE_TEXT : C.ink }}>{f3(w.xwoba)}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          {data.familyCoaching.length > 0 && (
            <div className="sw-coach-grid">
              {data.familyCoaching.map(f => (
                <div key={f.key} className="sw-coach-card">
                  <h4>vs {f.label}</h4>
                  <div className="sw-coach-meta">
                    Avg {f1(f.avgAttack, '°')} attack · {f1(f.avgBatSpeed, ' mph')} bat speed · {f1(f.avgDepth, '"')} depth
                  </div>
                  <p>{f.summary}</p>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* 2. The Timing Fan */}
      <section className="ov-card">
        <TimingFan points={data.fanPoints} bands={data.timingBands} bats={bats} />
      </section>

      {/* 3. Swing Physics Correlation Explorer */}
      <section className="ov-card">
        <h3 className="ov-h" style={{ marginTop: 0 }}>How the pieces of his swing move together</h3>
        <p style={{ margin: '-4px 0 14px', fontSize: 12.5, color: C.mute }}>
          Measured across {data.swings.toLocaleString()} full swings. These show what goes together, not what causes what. Tap one to see every swing behind it.
        </p>
        <div className="sw-corr-grid">
          <div className="sw-corr-list" role="group" aria-label="Choose swing correlation">
            {data.correlations.map(c => {
              const absR = Math.abs(c.r ?? 0)
              const col = absR >= 0.5 ? BLUE_TEXT : absR >= 0.25 ? C.ink : C.mute
              return (
                <button
                  key={c.key}
                  type="button"
                  className="sw-corr-btn"
                  aria-pressed={activeCorr.key === c.key}
                  onClick={() => setCorrKey(c.key)}
                >
                  <div>
                    <b>{c.title}</b>
                    <span>{c.subtitle}</span>
                  </div>
                  <div className="sw-corr-r" style={{ color: col }}>
                    {c.r != null ? `${c.r >= 0 ? '+' : '-'}${Math.abs(c.r).toFixed(2)}` : '–'}
                  </div>
                </button>
              )
            })}
          </div>
          <CorrelationPlot corr={activeCorr} />
        </div>
      </section>

      {/* 4. Unified Situational Swing Adaptation Matrix */}
      <section className="ov-card">
        <div className="sw-tabs" role="tablist" aria-label="Situational swing splits">
          <button type="button" role="tab" aria-selected={mTab === 'count'} onClick={() => setMTab('count')}>
            By Count &amp; Situation
          </button>
          <button type="button" role="tab" aria-selected={mTab === 'pitch'} onClick={() => setMTab('pitch')}>
            By Pitch Type
          </button>
          <button type="button" role="tab" aria-selected={mTab === 'zone'} onClick={() => setMTab('zone')}>
            By Height &amp; Hand
          </button>
          <button type="button" role="tab" aria-selected={mTab === 'time'} onClick={() => setMTab('time')}>
            Monthly &amp; 3-Year Trend
          </button>
        </div>

        {mTab === 'count' && <SplitMatrixTable rows={data.byCount} baseline={data.baseline} firstHeader="Situation" />}
        {mTab === 'pitch' && <SplitMatrixTable rows={data.byPitch} baseline={data.baseline} firstHeader="Pitch Type" showPitchColor />}
        {mTab === 'zone' && <SplitMatrixTable rows={data.byHeightHand} baseline={data.baseline} firstHeader="Location / Hand" />}
        {mTab === 'time' && (
          <div style={{ display: 'grid', gap: 18 }}>
            {data.seasons.length > 0 && (
              <div>
                <h4 style={{ margin: '0 0 8px', fontSize: 14, fontWeight: 800 }}>Season-by-season evolution</h4>
                <div className="ov-scroll">
                  <table className="ov-tbl">
                    <thead>
                      <tr>
                        <th>Season</th>
                        <th>Swings</th>
                        <th>Bat Speed</th>
                        <th>Fast-Swing%</th>
                        <th>Swing Length</th>
                        <th>Attack Angle</th>
                        <th>Swing Tilt</th>
                        <th>Contact Depth</th>
                        <th>Avg Miss</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.seasons.map(y => (
                        <tr key={y.season}>
                          <th>{y.season}</th>
                          <td>{y.swings.toLocaleString()}</td>
                          <td style={{ fontWeight: 800, color: C.ink }}>{f1(y.batSpeed, ' mph')}</td>
                          <td>{pc1(y.fastPct)}</td>
                          <td>{f2(y.swingLen, ' ft')}</td>
                          <td>{f1(y.attackAngle, '°')}</td>
                          <td>{f1(y.swingTilt, '°')}</td>
                          <td>{f1(y.contactY, '"')}</td>
                          <td>{f2(y.missIn, '"')}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
            {data.months.length > 0 && (
              <div>
                <h4 style={{ margin: '0 0 8px', fontSize: 14, fontWeight: 800 }}>{data.season} month by month</h4>
                <SplitMatrixTable rows={data.months} baseline={data.baseline} firstHeader="Month" />
              </div>
            )}
          </div>
        )}
        <p style={{ margin: '10px 0 0', fontSize: 11, color: C.faint }}>
          Small grey figures show the delta relative to his {data.season} overall average ({f1(data.baseline.batSpeed)} mph, {f2(data.baseline.swingLen)} ft, {f1(data.baseline.attackAngle, '°')} attack, {f1(data.baseline.contactY, '"')} depth).
        </p>
      </section>

      {/* 5. Swing DNA Percentiles */}
      <section className="ov-card">
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'baseline', gap: 8, marginBottom: 8 }}>
          <h3 className="ov-h" style={{ margin: 0 }}>Swing DNA vs MLB ({data.season})</h3>
          <span style={{ fontSize: 12, color: C.mute }}>{data.poolN} qualified MLB hitters (100+ swings)</span>
        </div>
        <div className="sw-bars">
          {data.bars.map(b => {
            const band = b.pct != null ? percentileBand(b.pct) : null
            return (
              <div key={b.key} className="sw-bar">
                <div className="sw-bar-top">
                  <span>{b.label}</span>
                  <div>
                    <b>{b.fmt}</b>
                    {b.pct != null && band && (
                      <span style={{ marginLeft: 8, fontSize: 11, fontWeight: 800, color: band.fg }}>
                        {b.pct} pct
                      </span>
                    )}
                  </div>
                </div>
                {b.pct != null && band && (
                  <div className="sw-bar-track">
                    <div className="sw-bar-fill" style={{ width: `${Math.max(4, b.pct)}%`, background: band.bar }} />
                  </div>
                )}
                <div className="sw-bar-sub">
                  <span>{b.note}</span>
                  <span>MLB med {b.league}</span>
                </div>
              </div>
            )
          })}
        </div>
      </section>

      <p style={{ margin: 0, fontSize: 11, color: C.faint, lineHeight: 1.5 }}>
        {data.season} MLB regular season Hawk-Eye competitive swings (his fastest 90%, plus 60+ mph swings that sent the ball off the bat at 90+ mph, which matches Baseball Savant). Hard-Hit%, Barrel%, and Avg EV count balls in play only (fouls excluded). Correlations describe observed swing mechanics and do not claim causation.
      </p>
    </div>
  )
}
