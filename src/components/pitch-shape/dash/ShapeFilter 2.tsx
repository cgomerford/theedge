'use client'

// src/components/pitch-shape/dash/ShapeFilter.tsx
//
// The controls for "Filter shapes by results" on the dashboard map (maths in filterMath.ts). Up to three criteria, each a measure and a line on its good side; the map dims every
// shape that fails any of them, and the right-hand column lists the pitchers who throw what is left. Three one-tap starting points. Plain props in, changes out.
import { fmtDial, DIAL_INFO, DIAL_MEASURES, type DialMeasure } from './dialMap'
import { MAX_CRIT, type Crit } from './filterMath'

export type Span = { lo: number; hi: number; start: number }
export const PRESETS: { label: string; ks: DialMeasure[] }[] = [
  { label: 'Miss bats, soft contact', ks: ['whiff', 'xwcon'] },
  { label: 'Miss bats, ground balls', ks: ['whiff', 'gb'] },
  { label: 'Get strikes, little hard contact', ks: ['csw', 'hard'] },
]

export default function ShapeFilter({ crit, spans, onChange, onPreset, summary }: {
  crit: Crit[]
  /** slider span and starting line for every measure (every arm angle and speed) */
  spans: Record<DialMeasure, Span>
  onChange: (c: Crit[]) => void
  onPreset: (ks: DialMeasure[]) => void
  summary: React.ReactNode
}) {
  const free = DIAL_MEASURES.filter(k => !crit.some(c => c.k === k))
  const set = (i: number, patch: Partial<Crit>) => onChange(crit.map((c, j) => (j === i ? { ...c, ...patch } : c)))
  return (
    <div className="sf">
      <div className="sf-presets" role="group" aria-label="Starting points">
        <span>Ready-made</span>
        {PRESETS.map(p => <button type="button" key={p.label} onClick={() => onPreset(p.ks)}>{p.label}</button>)}
      </div>
      {crit.map((c, i) => {
        const inf = DIAL_INFO[c.k], sp = spans[c.k]
        const step = c.k === 'xwcon' ? 0.005 : 0.005
        return (
          <div className="sf-row" key={c.k}>
            <label className="sf-m"><span>Measure</span>
              <select value={c.k} onChange={e => { const k = e.target.value as DialMeasure; set(i, { k, v: spans[k].start }) }} aria-label={`Measure ${i + 1}`}>
                <option value={c.k}>{inf.tab}</option>
                {free.map(k => <option key={k} value={k}>{DIAL_INFO[k].tab}</option>)}
              </select>
            </label>
            <label className="sf-s"><span>{inf.lowerBetter ? 'at most' : 'at least'} <b>{fmtDial(c.k, c.v)}</b></span>
              <input type="range" min={sp.lo} max={sp.hi} step={step} value={Math.min(sp.hi, Math.max(sp.lo, c.v))} onChange={e => set(i, { v: Number(e.target.value) })} aria-label={`${inf.tab}, ${inf.lowerBetter ? 'at most' : 'at least'}`} />
              <small>{fmtDial(c.k, sp.lo)} to {fmtDial(c.k, sp.hi)} across the map · {inf.lowerBetter ? 'lower is better for the pitcher' : 'higher is better for the pitcher'}</small>
            </label>
            <button type="button" className="sf-x" onClick={() => onChange(crit.filter((_, j) => j !== i))} aria-label={`Remove ${inf.tab}`}>×</button>
          </div>
        )
      })}
      <div className="sf-foot">
        {crit.length < MAX_CRIT && free.length > 0 && <button type="button" className="sf-add" onClick={() => onChange([...crit, { k: free[0], v: spans[free[0]].start }])}>+ Another measure</button>}
        {crit.length > 0 && <button type="button" className="sf-add" onClick={() => onChange([])}>Clear filter</button>}
      </div>
      {summary}
    </div>
  )
}
