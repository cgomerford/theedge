// src/components/pitch-shape/dash/BandDots.tsx
//
// Whiffs per swing at the selected shape, split by speed band or arm-angle band (v4 dashboard), as a dot plot instead of long bars:
//   - the orange dot is league pitches of THIS shape in that band; its size grows with the swings behind it (square root, so area tracks sample)
//   - the hollow ring is the league in that band for EVERY shape of the pitch type, the "compared to what"
//   - a thin line joins the two, so the gap reads at a glance; the dashed vertical is this shape at every speed / angle
// The x-axis is a range frame over the data, and the velocity and arm-angle panels share one scale (the caller passes the domain), so the two read side by side.
// Bands under BAND_SOLID swings are greyed and tagged; bands under BAND_MIN have no dot (the band data already nulls them). No hooks, server-rendered.
import { BAND_SOLID, type Band } from './dashCharts'

const pctTxt = (v: number) => `${(100 * v).toFixed(1)}%`

export function bandDomain(...sets: Band[][]): [number, number] | null {
  const v: number[] = []
  for (const s of sets) for (const b of s) { if (b.whiff != null) v.push(b.whiff); if (b.league != null) v.push(b.league) }
  if (!v.length) return null
  const lo = Math.floor(Math.min(...v) * 50) / 50, hi = Math.ceil(Math.max(...v) * 50) / 50   // 2-point steps
  return hi - lo < 0.04 ? [Math.max(0, lo - 0.02), hi + 0.02] : [lo, hi]
}

export default function BandDots({ bands, unit, mark, markLabel, domain, overall, ariaLabel }: {
  bands: Band[]; unit: string; mark: number | null; markLabel: string; domain: [number, number]; overall: number | null; ariaLabel: string
}) {
  const [lo, hi] = domain
  const x = (v: number) => Math.max(0, Math.min(100, ((v - lo) / (hi - lo)) * 100))
  const maxS = Math.max(1, ...bands.map(b => b.swings))
  const size = (s: number) => Math.round(6 + 10 * Math.sqrt(s / maxS))
  // round 5-point ticks inside the range frame (whole percents only)
  const ticks: number[] = []
  for (let t = Math.ceil(lo * 20) / 20; t <= hi + 1e-9; t += 0.05) ticks.push(Math.round(t * 100) / 100)
  return (
    <div className="psd-bd" role="table" aria-label={ariaLabel}>
      <div className="psd-bd-row head" role="row"><span role="columnheader">{unit}</span><span role="columnheader">whiffs per swing</span><span role="columnheader">this shape</span></div>
      {bands.map(b => {
        const thin = b.whiff == null || b.swings < BAND_SOLID, his = mark != null && b.lo === mark
        const d = b.whiff != null && b.league != null ? b.whiff - b.league : null
        return (
          <div key={b.lo} role="row" className={`psd-bd-row${thin ? ' thin' : ''}${his ? ' his' : ''}`}>
            <span role="rowheader" className="lab">{b.label}{his && <em>{markLabel}</em>}</span>
            <span role="cell" className="trk" aria-hidden>
              {overall != null && <span className="ref" style={{ left: `${x(overall)}%` }} />}
              {b.whiff != null && b.league != null && <span className="lnk" style={{ left: `${Math.min(x(b.whiff), x(b.league))}%`, width: `${Math.abs(x(b.whiff) - x(b.league))}%` }} />}
              {b.whiff != null && <span className="dot" style={{ left: `${x(b.whiff)}%`, width: size(b.swings), height: size(b.swings), marginLeft: -size(b.swings) / 2, marginTop: -size(b.swings) / 2 }} />}
              {/* the league ring sits on top, hollow, so it stays visible when the two coincide */}
              {b.league != null && <span className="ring" style={{ left: `${x(b.league)}%` }} />}
            </span>
            <span role="cell" className="num">
              <b>{b.whiff == null ? '—' : pctTxt(b.whiff)}</b>
              <small>{b.whiff == null ? 'under 40 swings' : `${d == null ? '' : `${d >= 0 ? '+' : '−'}${Math.abs(100 * d).toFixed(1)} vs league · `}${b.swings.toLocaleString('en-US')} swings${thin ? ', small' : ''}`}</small>
            </span>
          </div>
        )
      })}
      <div className="psd-bd-row axis" aria-hidden><span /><span className="trk">{ticks.map((t, i) => <i key={i} style={{ left: `${x(t)}%` }}>{Math.round(t * 100)}%</i>)}</span><span /></div>
      {overall != null && <div className="psd-bd-row reflab" aria-hidden><span /><span className="trk"><i style={{ left: `${x(overall)}%` }}>{unit === 'mph' ? 'all speeds' : 'all angles'}: {pctTxt(overall)}</i></span><span /></div>}
    </div>
  )
}

/** a one-line description of where this shape did best, from the bands on screen (past tense, with its sample); null when no band clears 100 swings */
export function bandTakeaway(bands: Band[], unit: string): string | null {
  const solid = bands.filter(b => b.whiff != null && b.swings >= BAND_SOLID)
  if (solid.length < 2) return null
  const best = solid.reduce((a, b) => ((b.whiff as number) > (a.whiff as number) ? b : a))
  const worst = solid.reduce((a, b) => ((b.whiff as number) < (a.whiff as number) ? b : a))
  return `Most whiffs at ${best.label}${unit === 'mph' ? ' mph' : ''}: ${pctTxt(best.whiff as number)} (${best.swings.toLocaleString('en-US')} swings); fewest at ${worst.label}${unit === 'mph' ? ' mph' : ''}: ${pctTxt(worst.whiff as number)} (${worst.swings.toLocaleString('en-US')}).`
}
