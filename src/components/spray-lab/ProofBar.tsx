// src/components/spray-lab/ProofBar.tsx
//
// The pulled-air proof bar: hitters grouped by how often they pull fly balls and line drives (the rate shrunk toward the league mean). For each group a grey-slate bar is the average of results minus Statcast's xwOBA on contact
// (what happened; it never depends on our model) and, once sxwOBA is published, an orange bar beside it is the spray gap (sxwOBA minus xwOBA), so the page shows how much of the pattern the model picks up.
// Whiskers are one standard error of the results bar; n is hitters per group. Hand-drawn SVG; no hooks and no data fetching. This DESCRIBES the season shown; it is not a test of sxwOBA.

import { BODY, INK, LINE, ORANGE, diffColour, fmtN, pts } from './format'
import type { Placed } from './charts'

const EDGES = [0.13, 0.16, 0.19, 0.225]
const LABELS = ['Under 13%', '13 to 16%', '16 to 19%', '19 to 22.5%', '22.5% and over']

export type Tier = { label: string; n: number; mean: number; se: number; gap: number | null }

export function tiers(rows: Placed[], open: boolean): Tier[] {
  return LABELS.map((label, k) => {
    const g = rows.filter(r => r.eb != null && (k === 0 ? (r.eb as number) < EDGES[0] : k === 4 ? (r.eb as number) >= EDGES[3] : (r.eb as number) >= EDGES[k - 1] && (r.eb as number) < EDGES[k]))
    const n = g.length
    const m = n ? g.reduce((a, r) => a + r.resid, 0) / n : 0
    const sd = n > 1 ? Math.sqrt(g.reduce((a, r) => a + (r.resid - m) ** 2, 0) / (n - 1)) : 0
    const gaps = g.map(r => r.gap).filter((v): v is number => v != null)
    return { label, n, mean: m, se: n > 1 ? sd / Math.sqrt(n) : 0, gap: open && gaps.length ? gaps.reduce((a, v) => a + v, 0) / gaps.length : null }
  })
}

export default function ProofBar({ rows, open }: { rows: Placed[]; open: boolean }) {
  const t = tiers(rows, open)
  const W = 720, H = 260, L = 56, R = 12, T = 22, B = 56
  const lim = Math.max(20, Math.ceil(Math.max(...t.flatMap(x => [Math.abs(x.mean) * 1000 + x.se * 1000, Math.abs((x.gap ?? 0) * 1000)])) / 10) * 10)
  const Y = (v: number) => T + ((lim - v) / (2 * lim)) * (H - T - B)
  const step = (W - L - R) / t.length, bw = step * (open ? 0.3 : 0.56)
  const ticks = [-lim, -lim / 2, 0, lim / 2, lim]
  const per = (H - T - B) / (2 * lim)
  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label="Average results minus Statcast xwOBA for five groups of hitters, by how often they pull fly balls and line drives" style={{ display: 'block', maxWidth: 820 }}>
        {ticks.map(v => <g key={v}><line x1={L} x2={W - R} y1={Y(v)} y2={Y(v)} stroke={v === 0 ? INK : LINE} strokeDasharray={v === 0 ? '4 4' : undefined} /><text x={L - 6} y={Y(v) + 4} textAnchor="end" fontSize={11} fill={BODY}>{v === 0 ? '0' : `${v > 0 ? '+' : '−'}${Math.abs(v)}`}</text></g>)}
        {t.map((x, i) => {
          const cx = L + step * (i + 0.5), v = x.mean * 1000, y0 = Y(0), y1 = Y(v)
          const bx = open ? cx - bw - 2 : cx - bw / 2
          const gy = x.gap == null ? 0 : Y(x.gap * 1000)
          return (
            <g key={x.label}>
              <rect x={bx} y={Math.min(y0, y1)} width={bw} height={Math.max(1.5, Math.abs(y1 - y0))} rx={3} fill={diffColour(x.mean)} stroke={INK} strokeOpacity={0.25}><title>{`${x.label}: results minus Statcast ${pts(x.mean)} on average, n = ${fmtN(x.n)} hitters`}</title></rect>
              {x.n > 1 && <g stroke={INK} strokeWidth={1.4}><line x1={bx + bw / 2} x2={bx + bw / 2} y1={Y(v + x.se * 1000)} y2={Y(v - x.se * 1000)} /><line x1={bx + bw / 2 - 5} x2={bx + bw / 2 + 5} y1={Y(v + x.se * 1000)} y2={Y(v + x.se * 1000)} /><line x1={bx + bw / 2 - 5} x2={bx + bw / 2 + 5} y1={Y(v - x.se * 1000)} y2={Y(v - x.se * 1000)} /></g>}
              {open && x.gap != null && <rect x={cx + 2} y={Math.min(y0, gy)} width={bw} height={Math.max(1.5, Math.abs(gy - y0))} rx={3} fill={ORANGE} stroke={INK} strokeOpacity={0.25}><title>{`${x.label}: spray gap ${pts(x.gap)} on average`}</title></rect>}
              <text x={bx + bw / 2} y={v >= 0 ? Math.min(y0, y1) - Math.max(4, x.se * 1000 * per) - 5 : Math.max(y0, y1) + Math.max(4, x.se * 1000 * per) + 15} textAnchor="middle" fontSize={12.5} fontWeight={800} fill={INK} style={{ fontVariantNumeric: 'tabular-nums' }}>{x.n ? pts(x.mean) : '—'}</text>
              {open && x.gap != null && <text x={cx + 2 + bw / 2} y={x.gap >= 0 ? Math.min(y0, gy) - 5 : Math.max(y0, gy) + 15} textAnchor="middle" fontSize={12.5} fontWeight={800} fill="#B83A0E" style={{ fontVariantNumeric: 'tabular-nums' }}>{pts(x.gap)}</text>}
              <text x={cx} y={H - 30} textAnchor="middle" fontSize={11.5} fontWeight={800} fill={INK}>{x.label}</text>
              <text x={cx} y={H - 14} textAnchor="middle" fontSize={11} fill={BODY} style={{ fontVariantNumeric: 'tabular-nums' }}>n = {fmtN(x.n)} hitters</text>
            </g>
          )
        })}
      </svg>
      <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', fontSize: 12.5, color: BODY, marginTop: 4 }}>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><i style={{ width: 12, height: 12, background: '#5C6B73', display: 'inline-block', borderRadius: 2 }} />What happened minus Statcast</span>
        {open && <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><i style={{ width: 12, height: 12, background: ORANGE, display: 'inline-block', borderRadius: 2 }} />Spray gap (sxwOBA minus xwOBA)</span>}
      </div>
    </div>
  )
}
