'use client'

// src/components/pitch-shape/dash/AreaBox.tsx
//
// The box that opens on the dashboard map (George, 2026-12-10: "when you click an area a box should appear showing all pitchers within a threshold and showing their numbers").
// Two uses, one look:
//   area   every pitcher on this season's board whose average shape sits within ±r in of the spot clicked (r is chosen in the box), with his numbers
//   find   the "results behind / ahead of their shape" finder: every pitcher on the board with a weighted gap past the level that counts, biggest first
// Each row: face, club, speed, arm angle, ride / run, his number on the map's measure with its sample, the league number for pitches of his shape, the raw gap and the
// sample-weighted gap R x gap (R = n / (n + M)). Thin samples are greyed and tagged, never hidden. A row opens that pitcher. Plain props in; nothing is fetched.
import { useState } from 'react'
import { Headshot } from '@/components/front-office/pitching/Avatar'
import { MEASURE_INFO, fmtMeasure, type Dot, type Measure } from './mapData'

export const AREA_RADII = [1, 1.5, 2, 3] as const
type Sort = 'near' | 'gap' | 'n'

/** a gap (positive = better for the pitcher) in the measure's own units */
export const fmtGapM = (m: Measure, g: number) => {
  const s = g >= 0 ? '+' : '−', a = Math.abs(g)
  return m === 'whiff' ? `${s}${(100 * a).toFixed(1)} pts` : m === 'runs' ? `${s}${a.toFixed(2)}` : `${s}${a.toFixed(3).replace(/^0/, '')}`
}

export default function AreaBox({ mode, rows, measure, M, title, sub, radius, onRadius, onPitcher, onClose, at, thin }: {
  mode: 'area' | 'find'
  rows: (Dot & { d?: number })[]
  measure: Measure
  /** the sample constant behind R, printed in the footnote */
  M: number
  title: string
  sub: string
  radius?: number
  onRadius?: (r: number) => void
  onPitcher: (id: number) => void
  onClose: () => void
  /** where the box opens on a wide screen, as % of the map (left, top); null = under the map */
  at: { left: number; top: number } | null
  /** R under this is greyed as a small sample */
  thin: number
}) {
  const [sort, setSort] = useState<Sort>(mode === 'find' ? 'gap' : 'near')
  const mi = MEASURE_INFO[measure]
  const sorted = [...rows].sort((a, b) =>
    sort === 'near' ? (a.d ?? 0) - (b.d ?? 0) : sort === 'n' ? b.n - a.n : Math.abs(b.reg ?? 0) - Math.abs(a.reg ?? 0))
  const style = at ? { left: `${at.left}%`, top: `${at.top}%` } : undefined
  return (
    <div className={`ab${at ? ' float' : ''}`} style={style} role="dialog" aria-label={title} onKeyDown={e => { if (e.key === 'Escape') onClose() }}>
      <div className="ab-head">
        <div><b>{title}</b><span>{sub}</span></div>
        <button type="button" className="ab-x" onClick={onClose} aria-label="Close">×</button>
      </div>
      <div className="ab-ctl">
        {mode === 'area' && onRadius && (
          <div className="ab-seg" role="group" aria-label="How far from the spot">
            {AREA_RADII.map(r => <button type="button" key={r} className={r === radius ? 'on' : ''} aria-pressed={r === radius} onClick={() => onRadius(r)}>±{r} in</button>)}
          </div>
        )}
        <div className="ab-seg" role="group" aria-label="Order">
          {mode === 'area' && <button type="button" className={sort === 'near' ? 'on' : ''} aria-pressed={sort === 'near'} onClick={() => setSort('near')}>Closest</button>}
          <button type="button" className={sort === 'gap' ? 'on' : ''} aria-pressed={sort === 'gap'} onClick={() => setSort('gap')}>Biggest gap</button>
          <button type="button" className={sort === 'n' ? 'on' : ''} aria-pressed={sort === 'n'} onClick={() => setSort('n')}>Biggest sample</button>
        </div>
      </div>
      {sorted.length === 0 ? <p className="ab-empty">No pitcher on this season’s board {mode === 'area' ? 'averages a shape inside this area. Try a wider area.' : 'passes that line on this measure.'}</p> : (
        <div className="ab-scroll">
          <table className="ab-t">
            <thead><tr><th>Pitcher</th><th>mph</th><th>arm</th><th>ride / run</th><th>his {mi.tab}</th><th>his shape</th><th>gap · weighted</th></tr></thead>
            <tbody>
              {sorted.map(d => {
                const small = d.small || d.R < thin
                return (
                  <tr key={d.id} className={small ? 'thin' : ''} onClick={() => onPitcher(d.id)} tabIndex={0} onKeyDown={e => { if (e.key === 'Enter') onPitcher(d.id) }}>
                    <td><span className="ab-who"><Headshot id={d.id} size={24} /><span><b>{d.name}</b><small>{d.team}{small ? ' · small sample' : ''}</small></span></span></td>
                    <td>{d.velo == null ? '—' : d.velo.toFixed(1)}</td>
                    <td>{d.slot == null ? '—' : `${Math.round(d.slot)}°`}</td>
                    <td>{d.ivb.toFixed(1)} / {d.hb.toFixed(1)}</td>
                    <td><b>{fmtMeasure(measure, d.own)}</b><small>{d.n.toLocaleString('en-US')} {mi.count}</small></td>
                    <td>{fmtMeasure(measure, d.shape)}</td>
                    <td className={d.gap == null ? '' : d.gap >= 0 ? 'up' : 'down'}>{d.gap == null ? '—' : fmtGapM(measure, d.gap)}<small>{d.reg == null ? '' : `${fmtGapM(measure, d.reg)} · R ${d.R.toFixed(2)}`}</small></td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
      <p className="ab-foot">His shape = league pitches within ±1 in of his average ride and run. Gap: positive = better for the pitcher. Weighted = R × gap, R = n / (n + M), M = {M.toLocaleString('en-US')} {mi.count} (a working number). Greyed: R under {thin} or a small sample. Tap a row to open his story.</p>
    </div>
  )
}
