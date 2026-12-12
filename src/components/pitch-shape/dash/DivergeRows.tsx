// src/components/pitch-shape/dash/DivergeRows.tsx
//
// A compact diverging dot plot (v4 dashboard): one row per measure, the league for the pitch type as the centre line, and a dot for the selected shape placed by its
// difference from the league, relative to the league rate. Every row is turned so that RIGHT is better for the pitcher (fewer hits, more whiffs), so rows with
// different units share one honest axis. The numbers themselves sit beside each row; a row under its sample gate shows a dash and its gate, greyed.
// No hooks and no server imports: the server charts and the client map readout both render it.
import { C } from '@/components/team/ui'

export type DivRow = {
  key: string; label: string
  /** the shape's number and the league's, already formatted */
  text: string; league: string
  /** (shape − league) / league, turned so positive = better for the pitcher; null = under the gate */
  rel: number | null
  /** the sample, formatted with its unit ("1,830 swings") */
  n: string
  /** shown greyed with a "small sample" tag */
  thin?: boolean
  /** why the row is blank, e.g. "under 100 AB" */
  gate?: string
}

/** a relative difference for a rate where higher or lower is better for the pitcher */
export const relOf = (v: number | null | undefined, league: number | null | undefined, lowerBetter: boolean) =>
  v == null || league == null || league === 0 ? null : ((lowerBetter ? -1 : 1) * (v - league)) / Math.abs(league)

const NICE = [0.1, 0.2, 0.3, 0.5, 1]
/** the axis half-width: the smallest round step that holds every row (so one wild row cannot flatten the rest, it is capped at 100%) */
export const spanOf = (rows: DivRow[]) => {
  const m = Math.max(0, ...rows.map(r => (r.rel == null ? 0 : Math.abs(r.rel))))
  return NICE.find(s => m <= s) ?? 1
}

export default function DivergeRows({ rows, span = spanOf(rows), compact = false, ariaLabel }: { rows: DivRow[]; span?: number; compact?: boolean; ariaLabel: string }) {
  const x = (rel: number) => 50 + (Math.max(-span, Math.min(span, rel)) / span) * 50
  return (
    <div className={`psd-dv${compact ? ' compact' : ''}`} role="table" aria-label={ariaLabel}>
      {rows.map(r => {
        const flat = r.rel != null && Math.abs(r.rel) < 0.02
        const col = r.rel == null || r.thin || flat ? C.stone : r.rel > 0 ? C.good : C.bad
        const capped = r.rel != null && Math.abs(r.rel) > span
        return (
          <div key={r.key} role="row" className={`psd-dv-row${r.thin || r.rel == null ? ' thin' : ''}`}>
            <span role="rowheader" className="lab">{r.label}</span>
            <span role="cell" className="trk" aria-hidden>
              <span className="mid" />
              {r.rel != null && <span className="lnk" style={{ left: `${Math.min(50, x(r.rel))}%`, width: `${Math.abs(x(r.rel) - 50)}%`, background: col }} />}
              {r.rel != null && <span className={`dot${capped ? ' cap' : ''}`} style={{ left: `${x(r.rel)}%`, background: col }} />}
            </span>
            <span role="cell" className="num">
              <b>{r.text}</b>
              <small>{r.rel == null ? (r.gate ?? 'too few') : `league ${r.league}`} · {r.n}{r.thin ? ' · small sample' : ''}</small>
            </span>
          </div>
        )
      })}
      <div className="psd-dv-axis" aria-hidden>
        <span>← worse</span><span>league</span><span>better →</span>
      </div>
      <div className="psd-dv-ticks" aria-hidden><span>−{Math.round(span * 100)}%</span><span>0</span><span>+{Math.round(span * 100)}%</span></div>
    </div>
  )
}
