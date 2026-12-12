'use client'

// src/components/pitch-shape/dash/ShapeMatches.tsx
//
// The card on the right of the map for "Filter shapes by results": the pitchers on this season's board whose average shape sits on a shape that passes every criterion, with where
// those shapes sit (middle ride, run, arm angle, speed) and how each pitcher's own results compare with his shape. Being on a matching shape says nothing about his results, so each
// row carries his gap too. Thin samples are greyed and tagged. Plain props in; nothing is fetched.
import { Headshot } from '@/components/front-office/pitching/Avatar'
import { MEASURE_INFO, fmtMeasure, type Dot, type Measure } from './mapData'
import { fmtGapM } from './AreaBox'
import { DIAL_INFO, fmtDial } from './dialMap'
import { median, type Crit } from './filterMath'
import ScrollList from './ScrollList'

export default function ShapeMatches({ crit, rows, measure, M, thin, share, pitchLabel, dialNote, onPitcher, onClear }: {
  crit: Crit[]
  rows: Dot[]
  measure: Measure
  M: number
  thin: number
  /** share of league pitches thrown at matching shapes, 0..1 */
  share: number
  pitchLabel: string
  dialNote: string
  onPitcher: (id: number) => void
  onClear: () => void
}) {
  const mi = MEASURE_INFO[measure]
  const sorted = [...rows].sort((a, b) => (b.reg ?? -1) - (a.reg ?? -1))
  const mid = (f: (d: Dot) => number | null | undefined, digits: number, unit: string) => {
    const m = median(rows.map(f).filter((x): x is number => x != null))
    return m == null ? '—' : `${m.toFixed(digits)}${unit}`
  }
  const line = crit.map(c => `${DIAL_INFO[c.k].tab} ${DIAL_INFO[c.k].lowerBetter ? '≤' : '≥'} ${fmtDial(c.k, c.v)}`).join(' and ')
  return (
    <section className="psd-card psd-flush ar" aria-label="Pitchers on matching shapes">
      <div className="psd-ch pad"><b>Shapes that match your filter</b><button type="button" className="ar-clear" onClick={onClear}>Clear</button></div>
      <p className="psd-note pad ar-sub">{line}{dialNote}. About {(100 * share).toFixed(share < 0.1 ? 1 : 0)}% of league {pitchLabel} have a shape that passes; {rows.length} {rows.length === 1 ? 'pitcher' : 'pitchers'} on this season’s board {rows.length === 1 ? 'throws' : 'throw'} one on average.</p>
      {rows.length === 0 ? <p className="psd-note pad">No pitcher on the board averages a shape that passes. Loosen a line. Nothing is estimated in its place.</p> : (
        <>
          <div className="sf-mid pad">
            <div><b>{mid(d => d.ivb, 1, ' in')}</b><span>middle ride</span></div>
            <div><b>{mid(d => d.hb, 1, ' in')}</b><span>middle run</span></div>
            <div><b>{mid(d => d.slot, 0, '°')}</b><span>middle arm angle</span></div>
            <div><b>{mid(d => d.velo, 1, ' mph')}</b><span>middle speed</span></div>
          </div>
          <ScrollList className="ar-list">
            {sorted.map(d => {
              const small = d.small || d.R < thin
              return (
                <li key={d.id} className={small ? 'thin' : ''}>
                  <button type="button" onClick={() => onPitcher(d.id)}>
                    <Headshot id={d.id} size={24} />
                    <span className="ar-who"><b>{d.name}</b><small>{d.team} · {d.velo == null ? '—' : `${d.velo.toFixed(1)} mph`} · {d.ivb.toFixed(1)} / {d.hb.toFixed(1)}{small ? ' · small sample' : ''}</small></span>
                    <span className="ar-num"><b>{fmtMeasure(measure, d.own)}</b><small>his shape {fmtMeasure(measure, d.shape)} · {d.n.toLocaleString('en-US')} {mi.count}</small></span>
                    <span className={`ar-gap ${(d.reg ?? 0) > 0 ? 'up' : (d.reg ?? 0) < 0 ? 'down' : ''}`}>{d.reg == null ? '—' : fmtGapM(measure, d.reg)}<small>{d.reg == null ? 'too few' : `R ${d.R.toFixed(2)}`}</small></span>
                  </button>
                </li>
              )
            })}
          </ScrollList>
        </>
      )}
      <details className="psd-math pad"><summary>Show math</summary>
        <p>A map spot passes when every line holds there: {crit.map(c => `${DIAL_INFO[c.k].label} ${DIAL_INFO[c.k].lowerBetter ? 'at most' : 'at least'} ${fmtDial(c.k, c.v)}`).join('; ')}. Each spot pools league pitches nearby (a smoothed average, as the map is) and is left out when it is under its sample gate. A pitcher is listed when the spot his average shape falls on passes. The gap on each row is his {mi.label} against league pitches of his own shape, weighted by R = n / (n + M) with M = {M.toLocaleString('en-US')} {mi.count} (a working number). Source: pitch_shape_bins, lefties mirrored. Greyed: R under {thin}. A shape passing says how league pitches of that shape did; it does not say how a pitcher will do.</p>
      </details>
    </section>
  )
}
