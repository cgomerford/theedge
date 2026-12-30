'use client'

// src/components/pitch-shape/dash/AreaBuckets.tsx
//
// The card on the right of the map for a drawn area (George, 2026-12-11: "draw a section, and on the right show all the players in that area with that movement profile,
// split into three buckets: results in line with their shape, ahead of it, behind it").
// Every pitcher on this season's board whose average shape sits inside the drawn box goes in exactly one bucket, by his sample-weighted gap (R x gap, R = n / (n + M)) against
// the line that counts as a gap on the map's measure (leadersData STATS, a working number George still sets):
//   ahead     weighted gap >= +line   (results better than league pitches of his shape)
//   in line   inside the line
//   behind    weighted gap <= -line
// A pitcher with too few swings to compare at all has no gap and is counted apart, never placed. Thin samples stay in their bucket, greyed and tagged. Descriptions of what
// happened, not what comes next. Plain props in; nothing is fetched.
import { Headshot } from '@/components/front-office/pitching/Avatar'
import { MEASURE_INFO, fmtMeasure, type Dot, type Measure } from './mapData'
import { fmtGapM } from './AreaBox'
import ScrollList from './ScrollList'

export type Region = { hb0: number; hb1: number; ivb0: number; ivb1: number }
type Bucket = 'ahead' | 'line' | 'behind'

const BUCKETS: { k: Bucket; title: string; note: (lc: string) => string }[] = [
  { k: 'ahead', title: 'Results ahead of their shape', note: () => 'Better for the pitcher than league pitches of the same shape' },
  { k: 'line', title: 'Results in line with their shape', note: () => 'Within the line that counts as a gap' },
  { k: 'behind', title: 'Results behind their shape', note: () => 'Worse for the pitcher than league pitches of the same shape' },
]

export default function AreaBuckets({ region, rows, measure, M, level, thin, pitchLabel, filterNote, onPitcher, onClear }: {
  region: Region
  /** the pitchers whose average shape is inside the box (the dial already applied) */
  rows: Dot[]
  measure: Measure
  M: number
  /** the weighted gap that counts, in the measure's own units */
  level: number
  /** R under this is greyed as a small sample */
  thin: number
  pitchLabel: string
  filterNote: string
  onPitcher: (id: number) => void
  onClear: () => void
}) {
  const mi = MEASURE_INFO[measure]
  const placed = rows.filter(d => d.reg != null)
  const unplaced = rows.length - placed.length
  const by: Record<Bucket, Dot[]> = { ahead: [], line: [], behind: [] }
  for (const d of placed) by[(d.reg as number) >= level ? 'ahead' : (d.reg as number) <= -level ? 'behind' : 'line'].push(d)
  by.ahead.sort((a, b) => (b.reg as number) - (a.reg as number))
  by.behind.sort((a, b) => (a.reg as number) - (b.reg as number))
  by.line.sort((a, b) => b.n - a.n)
  const range = `${region.ivb0.toFixed(1)}–${region.ivb1.toFixed(1)} in ride · ${region.hb0.toFixed(1)}–${region.hb1.toFixed(1)} in run`
  return (
    <section className="psd-card psd-flush ar" aria-label="Pitchers in the drawn area">
      <div className="psd-ch pad"><b>In the area you drew</b><button type="button" className="ar-clear" onClick={onClear}>Clear</button></div>
      <p className="psd-note pad ar-sub">{range}: {rows.length} {rows.length === 1 ? 'pitcher' : 'pitchers'} on this season’s board throw {pitchLabel} with this shape on average{filterNote} · {mi.label}</p>
      {rows.length === 0 ? <p className="psd-note pad">No pitcher averages a shape inside this box. Draw it a little larger. Nothing is estimated in its place.</p> : (
        <>
          <div className="ar-split" aria-hidden>
            {BUCKETS.map(b => by[b.k].length > 0 && <span key={b.k} className={`ar-seg ${b.k}`} style={{ flexGrow: by[b.k].length }} />)}
          </div>
          {BUCKETS.map(b => (
            <div key={b.k} className={`ar-b ${b.k}`}>
              <div className="ar-bh"><b>{b.title}</b><span>{by[b.k].length}</span></div>
              <p className="ar-bn">{b.note(pitchLabel)}</p>
              {by[b.k].length === 0 ? <p className="ar-none">Nobody in this box.</p> : (
                <ScrollList className="ar-list">
                  {by[b.k].map(d => {
                    const small = d.small || d.R < thin
                    return (
                      <li key={d.id} className={small ? 'thin' : ''}>
                        <button type="button" onClick={() => onPitcher(d.id)}>
                          <Headshot id={d.id} size={24} />
                          <span className="ar-who"><b>{d.name}</b><small>{d.team} · {d.velo == null ? '—' : `${d.velo.toFixed(1)} mph`} · {d.ivb.toFixed(1)} / {d.hb.toFixed(1)}{small ? ' · small sample' : ''}</small></span>
                          <span className="ar-num"><b>{fmtMeasure(measure, d.own)}</b><small>his shape {fmtMeasure(measure, d.shape)} · {d.n.toLocaleString('en-US')} {mi.count}</small></span>
                          <span className={`ar-gap ${(d.reg as number) > 0 ? 'up' : (d.reg as number) < 0 ? 'down' : ''}`}>{fmtGapM(measure, d.reg as number)}<small>R {d.R.toFixed(2)}</small></span>
                        </button>
                      </li>
                    )
                  })}
                </ScrollList>
              )}
            </div>
          ))}
          {unplaced > 0 && <p className="psd-note pad">{unplaced} more in the box {unplaced === 1 ? 'has' : 'have'} too few {mi.count} to compare, so {unplaced === 1 ? 'he is' : 'they are'} not placed.</p>}
        </>
      )}
      <details className="psd-math pad"><summary>Show math</summary>
        <p>Each pitcher’s gap = his {mi.label} − the rate for league pitches within ±1 in of his average ride and run (positive = better for the pitcher). Weighted gap = R × gap, with R = n / (n + M), n = his {mi.count} and M = {M.toLocaleString('en-US')} {mi.count} (a working number, still to be confirmed). A pitcher is ahead or behind when his weighted gap is at least {fmtGapM(measure, level).replace(/^[+−]/, '')} either way (also a working number); everyone else in the box is in line. Greyed: R under {thin}, a small sample. Where his average shape sits is the middle of his throws; tap a row to open him.</p>
      </details>
    </section>
  )
}
