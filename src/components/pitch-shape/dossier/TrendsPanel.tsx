'use client'
// src/components/pitch-shape/dossier/TrendsPanel.tsx
//
// Shape trends, inflection/change-point detection, outing-by-outing drift strip (against the spread of his outing averages),
// multi-season trail, and within-outing fatigue. Data only; zero pre-formatted prose.

import { useState } from 'react'
import { C } from '@/components/team/ui'
import { pitchColor } from '@/lib/lab/pitch-meta'
import { AXIS_LABEL, AXIS_UNIT } from '@/lib/pitch-shape/changes'
import { PITCH_NAMES } from '@/lib/pitch-shape/model'
import type { ShapeDossierData } from '@/lib/pitch-shape/dossier'
import type { StripCell } from '@/lib/pitch-shape/v2'
import InfoTip from './InfoTip'
import { f1, f2, int0, MONTH_SHORT, pct0, pct1, signed } from './fmt'

type MetricKey = 'ivb' | 'hb' | 'velo' | 'spin' | 'relZ' | 'ext' | 'whiff'

const METRICS: { key: MetricKey; label: string; unit: string; fmt: (v: number) => string }[] = [
  { key: 'ivb', label: 'Ride (IVB)', unit: 'in', fmt: v => `${v.toFixed(1)}"` },
  { key: 'hb', label: 'Run (HB)', unit: 'in', fmt: v => `${v.toFixed(1)}"` },
  { key: 'velo', label: 'Velocity', unit: 'mph', fmt: v => `${v.toFixed(1)}` },
  { key: 'spin', label: 'Spin', unit: 'rpm', fmt: v => `${Math.round(v)}` },
  { key: 'relZ', label: 'Rel Height', unit: 'ft', fmt: v => `${v.toFixed(2)}` },
  { key: 'ext', label: 'Extension', unit: 'ft', fmt: v => `${v.toFixed(2)}` },
  { key: 'whiff', label: 'Whiff%', unit: '%', fmt: v => `${(v * 100).toFixed(1)}%` },
]

const FAT_COLORS = ['#1D9E75', '#2F6DB5', '#E07A2E', '#C83B0E']

const zColor = (z: number) =>
  z <= -3 ? '#245A99' : z <= -2 ? '#3F7CC4' : z >= 3 ? '#C83B0E' : z >= 2 ? '#FF5722' : '#E2DDD3'

export default function TrendsPanel({ data }: { data: ShapeDossierData }) {
  const [metric, setMetric] = useState<MetricKey>('ivb')
  const [selRide, setSelRide] = useState<StripCell | null>(() => data.v2.rideStrip?.cells.at(-1) ?? null)
  const [selVelo, setSelVelo] = useState<StripCell | null>(() => data.v2.veloStrip?.cells.at(-1) ?? null)

  const mSpec = METRICS.find(m => m.key === metric) ?? METRICS[0]
  const pts = data.months
    .map(m => ({
      month: m.month,
      n: m.n,
      val: metric === 'whiff' ? m.whiff : m[metric],
      ref: metric === 'whiff' ? m.shapeWhiff : null,
    }))
    .filter((p): p is { month: number; n: number; val: number; ref: number | null } => p.val != null)

  // SVG trajectory bounds
  const vals = pts.flatMap(p => (p.ref != null ? [p.val, p.ref] : [p.val]))
  const minV = vals.length ? Math.min(...vals) : 0
  const maxV = vals.length ? Math.max(...vals) : 1
  const pad = Math.max((maxV - minV) * 0.2, metric === 'whiff' ? 0.04 : metric === 'spin' ? 60 : metric === 'relZ' || metric === 'ext' ? 0.15 : 1.0)
  const lo = minV - pad
  const hi = maxV + pad
  const W = 640, H = 210, ml = 46, mr = 18, mt = 14, mb = 28
  const X = (i: number) => (pts.length <= 1 ? (ml + W - mr) / 2 : ml + (i / (pts.length - 1)) * (W - ml - mr))
  const Y = (v: number) => mt + ((hi - v) / (hi - lo || 1)) * (H - mt - mb)
  const lineColor = pitchColor(data.type)

  const activeChange = data.changes.find(c => c.pitchType === data.type)
  const hasChanges = data.inflections.length > 0 || (activeChange && activeChange.flagged.length > 0) || data.usageShifts.length > 0 || data.separations.length > 0

  const labelTag = (by: string | null) => by == null ? null : (
    <span className="sd-num-sm" style={{ display: 'block', whiteSpace: 'normal' }}>Possible label change: his {PITCH_NAMES[by] ?? by} share moved too</span>
  )

  return (
    <div className="sd-stack">
      {/* 1. Flagged Shape Shifts & Month-to-Month Inflections */}
      <section className="sd-card flush">
        <div className="sd-ch pad">
          <h3 style={{ display: 'inline-flex', alignItems: 'center' }}>
            Shape Shifts &amp; Change-Points · {data.season}
            <InfoTip
              title="How Shape Shifts & Change-Points Are Flagged"
              what="Automatically detects month-to-month jumps and full-season shifts in pitch movement, velocity, spin, release point, arsenal mix, and fastball-secondary separation."
              how="Month-to-month jumps require >=35 pitches in each month and deltas >= 0.9 mph, >= 0.9 in IVB/HB, >= 90 rpm, or >= 0.18 ft release height. A shift is tagged as a possible label change when that pitch, or one it is easily mistaken for, appeared or moved by more than 10 points of his mix."
              why="Pinpoints the exact month or outing when a grip tweak, fatigue dip, or mechanical adjustment changed how the pitch played."
            />
          </h3>
          <span className="sub">Threshold: ≥1.0 mph · ≥1.0" IVB/HB · ≥100 rpm · ≥0.20 ft release</span>
        </div>
        {hasChanges ? (
          <div className="sd-scroll">
            <table className="sd-tbl">
              <thead>
                <tr>
                  <th>Type</th>
                  <th>Axis / Signal</th>
                  <th>Window</th>
                  <th>Before</th>
                  <th>After</th>
                  <th>Delta</th>
                  <th>n</th>
                </tr>
              </thead>
              <tbody>
                {data.inflections.map((inf, idx) => (
                  <tr key={`inf-${idx}`}>
                    <td><b>{data.typeName}</b></td>
                    <td>{AXIS_LABEL[inf.axis]}{labelTag(inf.labelBy)}</td>
                    <td>{MONTH_SHORT[inf.fromMonth]} → {MONTH_SHORT[inf.toMonth]}</td>
                    <td>{inf.axis === 'spin' ? int0(inf.fromVal) : inf.axis === 'relZ' || inf.axis === 'ext' ? f2(inf.fromVal) : f1(inf.fromVal)}{AXIS_UNIT[inf.axis]}</td>
                    <td><b>{inf.axis === 'spin' ? int0(inf.toVal) : inf.axis === 'relZ' || inf.axis === 'ext' ? f2(inf.toVal) : f1(inf.toVal)}{AXIS_UNIT[inf.axis]}</b></td>
                    <td className={inf.delta >= 0 ? 'sd-pos' : 'sd-neg'}>
                      {signed(inf.delta, inf.axis === 'spin' ? 0 : inf.axis === 'relZ' || inf.axis === 'ext' ? 2 : 1, AXIS_UNIT[inf.axis])}
                    </td>
                    <td>{inf.nFrom} / {inf.nTo}</td>
                  </tr>
                ))}
                {data.changes
                  .filter(c => c.flagged.length > 0)
                  .flatMap(c =>
                    c.flagged.map(ax => {
                      const d = c.delta[ax]
                      return (
                        <tr key={`chg-${c.pitchType}-${ax}`}>
                          <td>
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                              <i className="sd-swatch" style={{ background: pitchColor(c.pitchType) }} />
                              <b>{PITCH_NAMES[c.pitchType] ?? c.pitchType}</b>
                            </span>
                          </td>
                          <td>{AXIS_LABEL[ax]} (Season){labelTag(c.labelBy)}</td>
                          <td>{MONTH_SHORT[c.first.month]} → {MONTH_SHORT[c.last.month]}</td>
                          <td className="sd-neu">–</td>
                          <td className="sd-neu">–</td>
                          <td className={(d ?? 0) >= 0 ? 'sd-pos' : 'sd-neg'}>
                            {signed(d, ax === 'spin' ? 0 : ax === 'relZ' || ax === 'ext' ? 2 : 1, AXIS_UNIT[ax])}
                          </td>
                          <td>{c.first.n} / {c.last.n}</td>
                        </tr>
                      )
                    }),
                  )}
                {data.usageShifts.map(u => (
                  <tr key={`use-${u.pitchType}`}>
                    <td>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                        <i className="sd-swatch" style={{ background: pitchColor(u.pitchType) }} />
                        <b>{PITCH_NAMES[u.pitchType] ?? u.pitchType}</b>
                      </span>
                    </td>
                    <td>Mix ({u.kind === 'added' ? 'Added' : 'Dropped'})</td>
                    <td>{u.month ? MONTH_SHORT[u.month] : 'Season'}</td>
                    <td>{pct0(u.early)}</td>
                    <td><b>{pct0(u.late)}</b></td>
                    <td className={u.kind === 'added' ? 'sd-pos' : 'sd-neg'}>{signed((u.late - u.early) * 100, 0, ' pts')}</td>
                    <td>{int0(u.n)}</td>
                  </tr>
                ))}
                {data.separations.map(s => (
                  <tr key={`sep-${s.pitchType}`}>
                    <td><b>{PITCH_NAMES[s.fastball] ?? s.fastball} / {PITCH_NAMES[s.pitchType] ?? s.pitchType}</b></td>
                    <td>Break Separation</td>
                    <td>{MONTH_SHORT[s.first.month]} → {MONTH_SHORT[s.last.month]}</td>
                    <td>{f1(s.first.gap)}"</td>
                    <td><b>{f1(s.last.gap)}"</b></td>
                    <td className={s.change >= 0 ? 'sd-pos' : 'sd-neg'}>{signed(s.change, 1, '"')}</td>
                    <td>{f1(s.veloLast)} mph Δ</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div style={{ padding: 16, fontSize: 12.5, color: C.mute }}>
            No in-season shifts above threshold ({data.months.length} tracked months).
          </div>
        )}
      </section>

      {/* 2. Monthly Trajectory Chart + Full Monthly Table */}
      <section className="sd-card">
        <div className="sd-ch">
          <h3 style={{ display: 'inline-flex', alignItems: 'center' }}>
            Monthly Trajectory · {data.typeName}
            <InfoTip
              align="left"
              title="Monthly Trajectory"
              what="Tracks month-by-month changes in Ride, Run, Velocity, Spin, Release Height, Extension, and Whiff% across the season."
              how="On Whiff%, the dashed gray reference line plots the MLB shape-expected Whiff% for his exact movement each month."
              why="Shows whether a hot or cold month came from a physical shape change or pure results variance."
            />
          </h3>
          <div className="sd-mtabs" role="group" aria-label="Trend metric">
            {METRICS.map(m => (
              <button key={m.key} type="button" aria-pressed={metric === m.key} onClick={() => setMetric(m.key)}>
                {m.label}
              </button>
            ))}
          </div>
        </div>

        {pts.length >= 2 ? (
          <div style={{ width: '100%', overflowX: 'auto' }}>
            <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', maxHeight: 240, display: 'block' }} role="img" aria-label={`${data.typeName} monthly ${mSpec.label}`}>
              {[0, 0.25, 0.5, 0.75, 1].map((t, i) => {
                const v = hi - t * (hi - lo)
                const y = Y(v)
                return (
                  <g key={i}>
                    <line x1={ml} x2={W - mr} y1={y} y2={y} stroke={C.line} />
                    <text x={ml - 8} y={y + 4} textAnchor="end" fontSize="10" fill={C.mute}>
                      {mSpec.fmt(v)}
                    </text>
                  </g>
                )
              })}
              {/* Shape-expected reference line for Whiff% */}
              {metric === 'whiff' && pts.some(p => p.ref != null) && (
                <polyline
                  fill="none"
                  stroke={C.stone}
                  strokeWidth="2"
                  strokeDasharray="4 4"
                  points={pts
                    .map((p, i) => (p.ref != null ? `${X(i)},${Y(p.ref)}` : null))
                    .filter(Boolean)
                    .join(' ')}
                />
              )}
              <polyline
                fill="none"
                stroke={lineColor}
                strokeWidth="2.5"
                points={pts.map((p, i) => `${X(i)},${Y(p.val)}`).join(' ')}
              />
              {pts.map((p, i) => (
                <g key={p.month}>
                  <circle cx={X(i)} cy={Y(p.val)} r={p.n < 50 ? 3.5 : 5} fill={lineColor} opacity={p.n < 50 ? 0.45 : 1} stroke="#fff" strokeWidth="1.5" />
                  <text x={X(i)} y={Y(p.val) - 9} textAnchor="middle" fontSize="10.5" fontWeight="700" fill={C.ink}>
                    {mSpec.fmt(p.val)}
                  </text>
                  <text x={X(i)} y={H - 8} textAnchor="middle" fontSize="10.5" fontWeight="700" fill={C.mute}>
                    {MONTH_SHORT[p.month]}
                  </text>
                </g>
              ))}
            </svg>
          </div>
        ) : (
          <div style={{ fontSize: 12.5, color: C.mute }}>Monthly series requires 2+ tracked months.</div>
        )}

        {data.months.length > 0 && (
          <div className="sd-scroll">
            <table className="sd-tbl">
              <thead>
                <tr>
                  <th>Month</th>
                  <th>n</th>
                  <th>Velo</th>
                  <th>Ride (IVB)</th>
                  <th>Run (HB)</th>
                  <th>Spin</th>
                  <th>Ext</th>
                  <th>Rel Z</th>
                  <th>Whiff%</th>
                  <th>Shape Whiff%</th>
                  <th>CSW%</th>
                </tr>
              </thead>
              <tbody>
                {data.months.map(m => (
                  <tr key={m.month} className={m.n < 50 ? 'thin' : undefined}>
                    <td><b>{MONTH_SHORT[m.month]}</b></td>
                    <td>{int0(m.n)}</td>
                    <td>{f1(m.velo)}</td>
                    <td>{f1(m.ivb)}"</td>
                    <td>{f1(m.hb)}"</td>
                    <td>{m.spin != null ? int0(m.spin) : '–'}</td>
                    <td>{m.ext != null ? `${f2(m.ext)}'` : '–'}</td>
                    <td>{f2(m.relZ)}'</td>
                    <td>
                      {pct1(m.whiff)}
                      {m.swings > 0 && <span className="sd-num-sm">{int0(m.swings)}</span>}
                    </td>
                    <td>{pct1(m.shapeWhiff)}</td>
                    <td>{pct1(m.csw)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* 3. Outing-by-Outing Strip + Last Outings */}
      {(data.v2.rideStrip || data.v2.veloStrip || data.v2.lastOutings.length > 0) && (
        <div className="sd-grid2">
          <section className="sd-card">
            <div className="sd-ch">
              <h3 style={{ display: 'inline-flex', alignItems: 'center' }}>
                Outing-by-Outing Drift
                <InfoTip
                  align="left"
                  title="Outing-by-Outing Drift Strip"
                  what="Each vertical bar is one outing (minimum 15 pitches of this type). Colored bars flag outings where his ride or speed was more than 2 of his own standard deviations from his usual outing."
                  how="z = (this outing's average - the average of his outings) / the standard deviation of his outing averages. Needs 8 outings. About 1 in 20 is flagged by chance alone. Orange = more than usual, blue = less. Tap a bar for the date."
                  why="Shows which outings stood apart from his normal game-to-game variation in park, weather and tracking."
                />
              </h3>
              <span className="sub">≥15 {data.typeName}s/outing · tap cell</span>
            </div>
            {data.v2.rideStrip && (
              <div>
                <div style={{ fontSize: 11, fontWeight: 700, color: C.mute, marginBottom: 4 }}>
                  Ride (IVB) · average outing {f1(data.v2.rideStrip.mean)}" · outings vary by ±{f1(data.v2.rideStrip.sd)}"
                </div>
                <div className="sd-stripcells">
                  {data.v2.rideStrip.cells.map(c => (
                    <button
                      key={`r-${c.d}`}
                      type="button"
                      className={`sd-ocell${selRide?.d === c.d ? ' on' : ''}`}
                      style={{ background: zColor(c.z) }}
                      onClick={() => setSelRide(c)}
                      aria-label={`${c.d}: ${c.m} in (${c.z} SD, n=${c.n})`}
                    />
                  ))}
                </div>
                {selRide && (
                  <div className="sd-readout" style={{ marginTop: 8 }}>
                    <span>Date <b>{selRide.d}</b></span>
                    <span>Ride <b>{f1(selRide.m)}"</b></span>
                    <span>z <b>{signed(selRide.z, 1)} SD</b></span>
                    <span>n=<b>{selRide.n}</b></span>
                  </div>
                )}
              </div>
            )}
            {data.v2.veloStrip && (
              <div>
                <div style={{ fontSize: 11, fontWeight: 700, color: C.mute, marginBottom: 4 }}>
                  Velocity · average outing {f1(data.v2.veloStrip.mean)} mph · outings vary by ±{f1(data.v2.veloStrip.sd)}
                </div>
                <div className="sd-stripcells">
                  {data.v2.veloStrip.cells.map(c => (
                    <button
                      key={`v-${c.d}`}
                      type="button"
                      className={`sd-ocell${selVelo?.d === c.d ? ' on' : ''}`}
                      style={{ background: zColor(c.z) }}
                      onClick={() => setSelVelo(c)}
                      aria-label={`${c.d}: ${c.m} mph (${c.z} SD, n=${c.n})`}
                    />
                  ))}
                </div>
                {selVelo && (
                  <div className="sd-readout" style={{ marginTop: 8 }}>
                    <span>Date <b>{selVelo.d}</b></span>
                    <span>Velo <b>{f1(selVelo.m)} mph</b></span>
                    <span>z <b>{signed(selVelo.z, 1)} SD</b></span>
                    <span>n=<b>{selVelo.n}</b></span>
                  </div>
                )}
              </div>
            )}
          </section>

          <section className="sd-card flush">
            <div className="sd-ch pad">
              <h3>Recent Outings · {data.typeName}</h3>
              <span className="sub">Latest 5 outings (≥15 pitches)</span>
            </div>
            {data.v2.lastOutings.length > 0 ? (
              <div className="sd-scroll">
                <table className="sd-tbl">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>n</th>
                      <th>Velo</th>
                      <th>Ride (IVB)</th>
                      <th>vs his usual</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.v2.lastOutings.map(o => (
                      <tr key={o.d}>
                        <td><b>{o.d}</b></td>
                        <td>{o.n}</td>
                        <td>{f1(o.velo)}</td>
                        <td>{f1(o.ivb)}"</td>
                        <td className={Math.abs(o.z) >= 2 ? (o.z > 0 ? 'sd-pos' : 'sd-neg') : 'sd-neu'}>
                          {signed(o.z, 1)} SD
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div style={{ padding: 16, fontSize: 12.5, color: C.mute }}>Needs 8 outings with 15+ {data.typeName}s.</div>
            )}
          </section>
        </div>
      )}

      {/* 4. Multi-Season Trail (2024+) + In-Game Fatigue */}
      <div className="sd-grid2 eq">
        <section className="sd-card flush">
          <div className="sd-ch pad">
            <h3>Season &amp; Cross-Level Trail</h3>
            <span className="sub">{data.typeName} · 2024+ &amp; MiLB/MLB levels</span>
          </div>
          {data.crossLevels.length > 1 && (
            <div className="sd-scroll" style={{ borderBottom: `1px solid ${C.line}` }}>
              <table className="sd-tbl">
                <thead>
                  <tr>
                    <th>Level</th>
                    <th>Season</th>
                    <th>n</th>
                    <th>Velo</th>
                    <th>Ride</th>
                    <th>Run</th>
                    <th>Whiff%</th>
                  </tr>
                </thead>
                <tbody>
                  {data.crossLevels.map(lv => (
                    <tr key={`${lv.level}-${lv.season}`}>
                      <td><b>{lv.levelLabel}</b></td>
                      <td>{lv.season}</td>
                      <td>{int0(lv.pitches)}</td>
                      <td>{f1(lv.velo)}</td>
                      <td>{f1(lv.ivb)}"</td>
                      <td>{f1(lv.hb)}"</td>
                      <td>{pct1(lv.whiff)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {data.trail.filter(t => t.type === data.type).length > 0 ? (
            <div className="sd-scroll">
              <table className="sd-tbl">
                <thead>
                  <tr>
                    <th>Season</th>
                    <th>n</th>
                    <th>Velo</th>
                    <th>Ride (IVB)</th>
                    <th>Run (HB)</th>
                  </tr>
                </thead>
                <tbody>
                  {data.trail
                    .filter(t => t.type === data.type)
                    .sort((a, b) => b.season - a.season)
                    .map(t => (
                      <tr key={t.season}>
                        <td><b>{t.season}</b></td>
                        <td>{int0(t.pitches)}</td>
                        <td>{f1(t.velo)}</td>
                        <td>{f1(t.ivb)}"</td>
                        <td>{f1(t.hb)}"</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div style={{ padding: 16, fontSize: 12.5, color: C.mute }}>Single season on record.</div>
          )}
        </section>

        <section className="sd-card flush">
          <div className="sd-ch pad">
            <h3 style={{ display: 'inline-flex', alignItems: 'center' }}>
              In-Outing Fatigue Drift
              <InfoTip
                title="In-Outing Fatigue Drift"
                what="Breaks his season pitches into four pitch-count buckets (early vs deep into outings) to track velocity, ride, release height, and release-point consistency."
                how="Requires at least 30 pitches per bucket. Rel SD (X/Z) measures how much his release point scatters as his pitch count climbs."
                why="Identifies starters who lose ride or release consistency past pitch 60-75."
              />
            </h3>
            <span className="sub">Pitch number in outing · 4 bins (≥30/bin)</span>
          </div>
          {data.v2.fatigue ? (
            <div className="sd-scroll">
              <table className="sd-tbl">
                <thead>
                  <tr>
                    <th>Pitch #</th>
                    <th>n</th>
                    <th>Velo</th>
                    <th>Ride (IVB)</th>
                    <th>Rel Z</th>
                    <th>Rel SD (X/Z)</th>
                  </tr>
                </thead>
                <tbody>
                  {data.v2.fatigue.map((b, i) => (
                    <tr key={b.label}>
                      <td>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                          <i className="sd-swatch" style={{ background: FAT_COLORS[i % FAT_COLORS.length] }} />
                          <b>{b.label}</b>
                        </span>
                      </td>
                      <td>{int0(b.n)}</td>
                      <td>{f1(b.velo)}</td>
                      <td>{f1(b.ivb)}"</td>
                      <td>{f2(b.relZ)}'</td>
                      <td>±{f2(b.sx)} / ±{f2(b.sz)}'</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div style={{ padding: 16, fontSize: 12.5, color: C.mute }}>Needs ≥30 {data.typeName}s in each pitch-count bin.</div>
          )}
        </section>
      </div>
    </div>
  )
}
