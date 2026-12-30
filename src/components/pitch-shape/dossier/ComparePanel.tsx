'use client'
// src/components/pitch-shape/dossier/ComparePanel.tsx
//
// Inline GM Compare workbench inside the Pitcher Shape Dossier:
//   - Overlay Target + 1 to 3 comparison pitchers (MLB or MiLB same pitch type & hand)
//   - SVG Movement Plot with league cloud, colored dots, and +-1 SD error bars (exact inches/px)
//   - Side-by-side numeric comparison matrix (sticky metric column + automatic Delta column in 1v1)

import { useMemo, useState } from 'react'
import Link from 'next/link'
import PlayerPhoto from '@/components/lab-profile/PlayerPhoto'
import { C } from '@/components/team/ui'
import { LEVEL_SHORT } from '@/lib/milb-shape/levels'
import type { CompareCandidate, ShapeDossierData } from '@/lib/pitch-shape/dossier'
import InfoTip from './InfoTip'
import { f1, f2, f3, int0, pct1, signed } from './fmt'

const COMP_COLORS = ['#FF5722', '#2F6DB5', '#1D9E75', '#8A4FBF']

type RowSpec = {
  group?: string
  label: string
  get: (c: CompareCandidate) => number | null
  fmt: (v: number) => string
  diff?: (d: number) => string
  higherBetter?: boolean
  lowerBetter?: boolean
  league?: number | null
}

export default function ComparePanel({
  data,
  compareIds,
  onToggleCompare,
  pitcherHref,
}: {
  data: ShapeDossierData
  compareIds: number[]
  onToggleCompare: (id: number) => void
  pitcherHref: (id: number, targetLevel?: 'mlb') => string
}) {
  const [query, setQuery] = useState('')
  const [focusId, setFocusId] = useState<number>(data.pitcherId)

  const poolMap = useMemo(() => new Map(data.comparePool.map(p => [p.id, p])), [data.comparePool])
  const selectedIds = [data.pitcherId, ...compareIds.filter(id => id !== data.pitcherId && poolMap.has(id))].slice(0, 4)
  const selected = selectedIds.map(id => poolMap.get(id)!).filter(Boolean)
  const selectedSet = new Set(selectedIds)

  const hits = useMemo(() => {
    const t = query.trim().toLowerCase()
    if (t.length < 2) return []
    return data.comparePool
      .filter(p => !selectedSet.has(p.id) && (p.name.toLowerCase().includes(t) || p.team.toLowerCase().includes(t)))
      .slice(0, 8)
  }, [data.comparePool, query, selectedSet])

  const full = selected.length >= 4
  const two = selected.length === 2

  // Compute movement plot bounds (true equal aspect ratio)
  const xs = selected.flatMap(p => [p.hb - (p.sdHb ?? 0), p.hb + (p.sdHb ?? 0)])
  const ys = selected.flatMap(p => [p.ivb - (p.sdIvb ?? 0), p.ivb + (p.sdIvb ?? 0)])
  const cx = xs.length ? (Math.min(...xs) + Math.max(...xs)) / 2 : data.boardAvg.hb
  const cy = ys.length ? (Math.min(...ys) + Math.max(...ys)) / 2 : data.boardAvg.ivb
  const span = Math.max(
    5.5,
    (xs.length ? Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) / 2 : 5) + 2.5,
  )
  const xMin = cx - span, xMax = cx + span, yMin = cy - span, yMax = cy + span
  const S = 380, ml = 42, mr = 14, mt = 14, mb = 36
  const X = (v: number) => ml + ((v - xMin) / (xMax - xMin)) * (S - ml - mr)
  const Y = (v: number) => mt + ((yMax - v) / (yMax - yMin)) * (S - mt - mb)
  const ticks = (lo: number, hi: number) => {
    const step = span > 9 ? 4 : 2
    const out: number[] = []
    for (let t = Math.ceil(lo / step) * step; t <= hi; t += step) out.push(t)
    return out
  }

  const rows: RowSpec[] = [
    { group: 'Sample', label: 'Pitches', get: c => c.pitches, fmt: int0, diff: d => signed(d, 0) },
    { label: 'Swings', get: c => c.swings, fmt: int0, diff: d => signed(d, 0) },
    { label: 'Plate Appearances', get: c => c.pa, fmt: int0, diff: d => signed(d, 0) },
    { group: 'Shape & Mechanics', label: 'Velocity (mph)', get: c => c.velo, fmt: f1, diff: d => signed(d, 1), league: data.boardAvg.velo },
    { label: 'Ride / IVB (in)', get: c => c.ivb, fmt: f1, diff: d => signed(d, 1), league: data.boardAvg.ivb },
    { label: 'Run / HB (in)', get: c => c.hb, fmt: f1, diff: d => signed(d, 1), league: data.boardAvg.hb },
    { label: 'Arm Angle (°)', get: c => c.slot, fmt: v => `${Math.round(v)}°`, diff: d => signed(d, 0, '°'), league: data.boardAvg.slot },
    { label: 'Extension (ft)', get: c => c.ext, fmt: v => `${f2(v)} ft`, diff: d => signed(d, 2, ' ft'), higherBetter: true, league: data.boardAvg.ext },
    { label: 'Distance to Base (ft)', get: c => c.distToBase, fmt: v => `${f2(v)} ft`, diff: d => signed(d, 2, ' ft'), lowerBetter: true, league: data.boardAvg.distToBase },
    { label: 'IVB SD (±1)', get: c => c.sdIvb, fmt: v => `±${v.toFixed(1)}"`, diff: d => signed(d, 1) },
    { label: 'HB SD (±1)', get: c => c.sdHb, fmt: v => `±${v.toFixed(1)}"`, diff: d => signed(d, 1) },
    { group: 'Own Results', label: 'Whiff%', get: c => c.ownWhiff, fmt: pct1, diff: d => `${signed(d * 100, 1)} pts`, higherBetter: true, league: data.boardAvg.whiff },
    { label: 'xwOBA', get: c => c.ownXwoba, fmt: f3, diff: d => signed(d, 3), lowerBetter: true, league: data.boardAvg.xwoba },
    { label: 'wOBA', get: c => c.ownWoba, fmt: f3, diff: d => signed(d, 3), lowerBetter: true, league: data.boardAvg.woba },
    { label: 'Runs Saved / 100', get: c => c.ownSaved, fmt: v => signed(v, 2), diff: d => signed(d, 2), higherBetter: true, league: 0 },
    { group: 'Shape Baseline & Gap', label: 'Shape Whiff% (±1")', get: c => c.shapeWhiff, fmt: pct1, diff: d => `${signed(d * 100, 1)} pts`, league: data.boardAvg.whiff },
    { label: 'Shape Runs / 100', get: c => c.shapeSaved, fmt: v => signed(v, 2), diff: d => signed(d, 2), league: 0 },
    { label: 'Matched Group / 100', get: c => c.matchedSaved, fmt: v => signed(v, 2), diff: d => signed(d, 2) },
    { label: 'Weighted Gap (R×Gap)', get: c => c.weightedGap, fmt: v => signed(v, 2), diff: d => signed(d, 2), higherBetter: true },
    { label: 'Reliability (R)', get: c => c.R, fmt: f2, diff: d => signed(d, 2) },
  ]

  const focusCand = poolMap.get(focusId) ?? selected[0]

  return (
    <div className="sd-stack">
      {/* Picker Bar */}
      <section className="sd-card">
        <div className="sd-ch">
          <h3 style={{ display: 'inline-flex', alignItems: 'center' }}>
            Compare Pitchers · {data.hand}HP {data.typeName}
            <InfoTip
              title="GM Shape Comparison Workbench"
              what="Overlays up to 4 pitchers (MLB or MiLB throwing the same pitch type and hand) on an equal-aspect movement plot with +-1 SD pitch-to-pitch crosses."
              how="Each pitcher's own results appear directly above his shape-pocket baseline and R-weighted gap so you can separate better stuff from better execution or luck."
              why="Built for trade & free-agent evaluation: compare a MiLB prospect or buy-low reliever directly against an established MLB arm with similar shape."
            />
          </h3>
          <span className="sub">{selected.length}/4 active · {data.comparePool.length} in pool</span>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
          <div className="sd-search">
            <input
              type="search"
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder={full ? 'Max 4 pitchers selected' : `Find ${data.hand}HP ${data.typeName} pitcher (name or team)...`}
              disabled={full}
              aria-label="Search pitchers to compare"
            />
            {hits.length > 0 && (
              <div className="sd-search-list">
                {hits.map(h => (
                  <button
                    key={h.id}
                    type="button"
                    onClick={() => {
                      onToggleCompare(h.id)
                      setQuery('')
                    }}
                  >
                    <span>
                      <b>{h.name}</b> <span style={{ color: C.mute }}>{h.team} · {LEVEL_SHORT[h.level]}</span>
                    </span>
                    <span style={{ fontSize: 11.5, color: C.mute }}>
                      {f1(h.velo)} mph · {f1(h.ivb)}"/{f1(h.hb)}"
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Quick-add closest comps if < 4 selected */}
          {!full && data.similarComps.filter(c => !selectedSet.has(c.id)).slice(0, 3).map(c => (
            <button key={c.id} type="button" className="sd-cmpbtn" onClick={() => onToggleCompare(c.id)}>
              + {c.name} ({c.team})
            </button>
          ))}
        </div>

        {/* Active Pitcher Legend Strip */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {selected.map((p, idx) => (
            <div
              key={p.id}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                padding: '6px 10px',
                border: `1px solid ${C.lineStrong}`,
                borderRadius: 6,
                background: C.soft,
              }}
            >
              <i className="sd-swatch" style={{ background: COMP_COLORS[idx % COMP_COLORS.length] }} />
              <PlayerPhoto id={p.id} name={p.name} size={24} />
              <span style={{ fontSize: 12.5, fontWeight: 700 }}>{p.name}</span>
              <span style={{ fontSize: 11, color: C.mute }}>{p.team} · {LEVEL_SHORT[p.level]}</span>
              {p.id !== data.pitcherId && (
                <button
                  type="button"
                  onClick={() => onToggleCompare(p.id)}
                  aria-label={`Remove ${p.name}`}
                  style={{ border: 0, background: 'none', cursor: 'pointer', fontSize: 15, fontWeight: 800, color: C.mute, padding: '0 4px', minHeight: 28 }}
                >
                  ×
                </button>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Overlay Plot + Side-by-Side Matrix */}
      <div className="sd-grid2">
        <section className="sd-card">
          <div className="sd-ch">
            <h3 style={{ display: 'inline-flex', alignItems: 'center' }}>
              Movement Overlay (±1 SD Cross)
              <InfoTip
                align="left"
                title="Movement Overlay & +-1 SD Crosses"
                what="Plots each selected pitcher's average Ride (IVB) and Run (HB) on a true equal-aspect movement grid over the league cloud."
                how="Horizontal and vertical cross bars span +-1 standard deviation of each pitcher's pitch-to-pitch scatter so you can see where their movement clouds overlap."
                why="Shows visually how tightly a prospect or trade target matches an established MLB comp."
              />
            </h3>
            <span className="sub">Equal inches/px · board cloud ({data.comparePool.length})</span>
          </div>
          <svg viewBox={`0 0 ${S} ${S}`} style={{ width: '100%', maxWidth: 420, margin: '0 auto', display: 'block' }} role="img" aria-label="Movement overlay comparison plot">
            {/* Grid */}
            {ticks(xMin, xMax).map(t => (
              <g key={`gx-${t}`}>
                <line x1={X(t)} x2={X(t)} y1={mt} y2={S - mb} stroke={C.line} />
                <text x={X(t)} y={S - mb + 14} textAnchor="middle" fontSize="10" fill={C.mute}>{t}"</text>
              </g>
            ))}
            {ticks(yMin, yMax).map(t => (
              <g key={`gy-${t}`}>
                <line x1={ml} x2={S - mr} y1={Y(t)} y2={Y(t)} stroke={C.line} />
                <text x={ml - 6} y={Y(t) + 3.5} textAnchor="end" fontSize="10" fill={C.mute}>{t}"</text>
              </g>
            ))}
            {/* League average crosshairs */}
            <line x1={X(data.boardAvg.hb)} x2={X(data.boardAvg.hb)} y1={mt} y2={S - mb} stroke={C.stone} strokeDasharray="4 4" />
            <line x1={ml} x2={S - mr} y1={Y(data.boardAvg.ivb)} y2={Y(data.boardAvg.ivb)} stroke={C.stone} strokeDasharray="4 4" />
            {/* Board cloud */}
            {data.comparePool
              .filter(p => !selectedSet.has(p.id) && p.hb >= xMin && p.hb <= xMax && p.ivb >= yMin && p.ivb <= yMax)
              .map(p => (
                <circle key={p.id} cx={X(p.hb)} cy={Y(p.ivb)} r={2.5} fill="#B5AC9D" opacity={0.38} />
              ))}
            {/* Selected pitchers + +-1 SD error bars */}
            {selected.map((p, idx) => {
              const col = COMP_COLORS[idx % COMP_COLORS.length]
              const px = X(p.hb), py = Y(p.ivb)
              return (
                <g key={p.id} style={{ cursor: 'pointer' }} onClick={() => setFocusId(p.id)}>
                  {p.sdHb != null && p.sdHb > 0 && (
                    <line x1={X(p.hb - p.sdHb)} x2={X(p.hb + p.sdHb)} y1={py} y2={py} stroke={col} strokeWidth="2" opacity={0.8} />
                  )}
                  {p.sdIvb != null && p.sdIvb > 0 && (
                    <line x1={px} x2={px} y1={Y(p.ivb - p.sdIvb)} y2={Y(p.ivb + p.sdIvb)} stroke={col} strokeWidth="2" opacity={0.8} />
                  )}
                  <circle cx={px} cy={py} r={focusId === p.id ? 7.5 : 6} fill={col} stroke="#fff" strokeWidth="2" />
                </g>
              )
            })}
            <text x={(ml + S - mr) / 2} y={S - 6} textAnchor="middle" fontSize="10.5" fontWeight="700" fill={C.mute}>Run / HB (in, arm side →)</text>
            <text transform={`translate(12 ${(mt + S - mb) / 2}) rotate(-90)`} textAnchor="middle" fontSize="10.5" fontWeight="700" fill={C.mute}>Ride / IVB (in ↑)</text>
          </svg>
          {focusCand && (
            <div className="sd-readout">
              <span><b>{focusCand.name}</b> ({focusCand.team})</span>
              <span>Velo <b>{f1(focusCand.velo)}</b></span>
              <span>IVB <b>{f1(focusCand.ivb)}"</b></span>
              <span>HB <b>{f1(focusCand.hb)}"</b></span>
              <span>Arm <b>{focusCand.slot != null ? `${Math.round(focusCand.slot)}°` : '–'}</b></span>
              <span>Ext <b>{focusCand.ext != null ? `${f2(focusCand.ext)} ft` : '–'}</b></span>
              <span>Dist to Base <b>{focusCand.distToBase != null ? `${f2(focusCand.distToBase)} ft` : '–'}</b></span>
              <span>Whiff <b>{pct1(focusCand.ownWhiff)}</b></span>
              <span>Runs/100 <b>{signed(focusCand.ownSaved, 2)}</b></span>
            </div>
          )}
        </section>

        <section className="sd-card flush">
          <div className="sd-ch pad">
            <h3 style={{ display: 'inline-flex', alignItems: 'center' }}>
              Head-to-Head Matrix
              <InfoTip
                title="Head-to-Head Comparison Matrix"
                what="Side-by-side comparison of sample size, raw shape/mechanics, own pitch results, and +-1 in shape baselines across up to 4 selected pitchers."
                how="Orange underlines mark the best qualified figure across selected arms. In 1-on-1 mode, an automatic Delta column shows Pitcher 1 minus Pitcher 2."
                why="Separates better raw movement from better personal execution or small-sample luck."
              />
            </h3>
            <span className="sub">{two ? 'Column Δ = Target minus Comp' : `${selected.length} pitchers`}</span>
          </div>
          <div className="sd-scroll">
            <table className="sd-tbl">
              <thead>
                <tr>
                  <th>Metric</th>
                  {selected.map((p, idx) => (
                    <th key={p.id}>
                      <Link href={pitcherHref(p.id, p.level === 'mlb' ? 'mlb' : undefined)} style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                        <i className="sd-swatch" style={{ background: COMP_COLORS[idx % COMP_COLORS.length] }} />
                        {p.name.split(' ').slice(-1)[0]}
                      </Link>
                      <span className="sd-num-sm">{p.team} · {LEVEL_SHORT[p.level]}</span>
                    </th>
                  ))}
                  {two && <th>Δ (1−2)</th>}
                  <th>Board Avg</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(r => {
                  const vals = selected.map(p => r.get(p))
                  const solidVals = vals.filter((v): v is number => v != null)
                  const bestVal =
                    solidVals.length >= 2 && (r.higherBetter || r.lowerBetter)
                      ? r.lowerBetter
                        ? Math.min(...solidVals)
                        : Math.max(...solidVals)
                      : null
                  const d12 = two && vals[0] != null && vals[1] != null ? vals[0] - vals[1] : null
                  return (
                    <FragmentRow key={r.label} group={r.group} colSpan={selected.length + (two ? 3 : 2)}>
                      <td><b>{r.label}</b></td>
                      {selected.map((p, i) => {
                        const v = vals[i]
                        const isBest = bestVal != null && v != null && Math.abs(v - bestVal) < 1e-9 && !p.small
                        return (
                          <td key={p.id} className={isBest ? 'best' : undefined}>
                            {v == null ? '–' : r.fmt(v)}
                          </td>
                        )
                      })}
                      {two && (
                        <td className={d12 == null ? 'sd-neu' : (r.lowerBetter ? d12 < 0 : d12 > 0) ? 'sd-pos' : 'sd-neg'}>
                          {d12 != null && r.diff ? r.diff(d12) : '–'}
                        </td>
                      )}
                      <td className="sd-neu">{r.league != null ? r.fmt(r.league) : '–'}</td>
                    </FragmentRow>
                  )
                })}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  )
}

function FragmentRow({ group, colSpan, children }: { group?: string; colSpan: number; children: React.ReactNode }) {
  return (
    <>
      {group && (
        <tr className="grp">
          <td colSpan={colSpan}>{group}</td>
        </tr>
      )}
      <tr>{children}</tr>
    </>
  )
}
