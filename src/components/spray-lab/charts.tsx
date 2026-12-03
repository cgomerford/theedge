'use client'

// src/components/spray-lab/charts.tsx
//
// The Spray Lab's hand-drawn SVG charts: the dumbbell leaderboard, the beeswarm and the park jitter. Plain data in; the parent owns the filters and the selected hitter.
// `metric` is the number each hitter is placed by: the spray gap (sxwOBA minus xwOBA) once the model is published, otherwise what happened minus what Statcast says (wOBA minus xwOBA), both on contact.
// A hitter with no number is left out, never placed at zero.

import { BODY, GREY, INK, LINE, ORANGE, ORANGE_TEXT, fmtN, pts, w3 } from './format'
import type { SprayRow } from '@/lib/spray-lab/data'

/** a hitter placed by `metric`; `eb` is his pulled fly ball and line drive rate shrunk toward the league mean (0..1), null when he has no rate */
export type Placed = SprayRow & { metric: number; /** what happened minus Statcast's xwOBA, on contact (always, whatever `metric` is) */ resid: number; eb?: number | null }

const nm = (r: SprayRow) => r.name ?? '—'
const XW = '#6E6A61'   // Statcast xwOBA marker

// ---------- dumbbell: who is helped and who is not ----------

export function Dumbbell({ rows, selectedId, onSelect, open, metricName }: { rows: Placed[]; selectedId: number | null; onSelect: (id: number) => void; open: boolean; metricName: string }) {
  if (rows.length === 0) return <div style={{ fontSize: 14, color: BODY }}>No hitters meet the filters.</div>
  const W = 1000, RH = 30, L = 250, PL = L, PW = W - L - 300
  const cPull = W - 214, cMetric = W - 104, cN = W - 10
  const vals = rows.flatMap(r => [r.woba, r.xwoba, open ? r.sxwoba : null].filter((v): v is number => v != null))
  const lo = Math.min(0.24, Math.floor(Math.min(...vals) * 25) / 25), hi = Math.max(0.56, Math.ceil(Math.max(...vals) * 25) / 25)
  const X = (v: number) => PL + ((v - lo) / (hi - lo)) * PW
  const H = rows.length * RH + 38
  const ticks: number[] = []
  for (let t = Math.ceil(lo * 25) / 25; t <= hi + 1e-9; t += 0.04) ticks.push(Math.round(t * 100) / 100)
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={`Dumbbell chart of ${rows.length} hitters: wOBA on contact, Statcast xwOBA${open ? ' and sxwOBA' : ''}, ordered by ${metricName.toLowerCase()}`} style={{ display: 'block' }}>
      {ticks.map(t => <g key={t}><line x1={X(t)} x2={X(t)} y1={24} y2={H - 4} stroke={LINE} /><text x={X(t)} y={14} textAnchor="middle" fontSize={11} fill={BODY}>{w3(t)}</text></g>)}
      <text x={cPull} y={14} textAnchor="end" fontSize={10.5} fontWeight={800} fill={BODY}>Pulled air</text>
      <text x={cMetric} y={14} textAnchor="end" fontSize={10.5} fontWeight={800} fill={BODY}>{open ? 'Spray gap' : 'vs Statcast'}</text>
      <text x={cN} y={14} textAnchor="end" fontSize={10.5} fontWeight={800} fill={BODY}>n</text>
      {rows.map((r, i) => {
        const y = 40 + i * RH - 6, sel = r.batterId === selectedId
        const end = open && r.sxwoba != null ? r.sxwoba : r.woba
        const a = r.xwoba
        return (
          <g key={`${r.batterId}-${r.season}`} onClick={() => onSelect(r.batterId)} style={{ cursor: 'pointer' }} tabIndex={0} role="button" aria-label={`${nm(r)}, ${metricName} ${pts(r.metric)}, ${fmtN(r.bbe)} balls in play`}
            onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect(r.batterId) } }}>
            <rect x={0} y={y - 13} width={W} height={RH - 2} rx={4} fill={sel ? '#FFF1EA' : 'transparent'} stroke={sel ? ORANGE : 'none'} />
            <text x={8} y={y + 1} fontSize={13.5} fontWeight={800} fill={INK}>{nm(r)}</text>
            <text x={L - 10} y={y + 4} textAnchor="end" fontSize={11} fill={BODY}>{r.team ?? ''}</text>
            {a != null && end != null && <line x1={X(a)} x2={X(end)} y1={y} y2={y} stroke={r.metric >= 0 ? '#F9A98B' : '#A8A090'} strokeWidth={4} strokeLinecap="round" />}
            {a != null && <circle cx={X(a)} cy={y} r={5.5} fill="#fff" stroke={XW} strokeWidth={2}><title>{`Statcast xwOBA: ${w3(a)}`}</title></circle>}
            {r.woba != null && <circle cx={X(r.woba)} cy={y} r={5} fill={INK}><title>{`What happened (wOBA on contact): ${w3(r.woba)}`}</title></circle>}
            {open && r.sxwoba != null && <polygon points={`${X(r.sxwoba)},${y - 7.5} ${X(r.sxwoba) + 7.5},${y} ${X(r.sxwoba)},${y + 7.5} ${X(r.sxwoba) - 7.5},${y}`} fill={ORANGE} stroke={INK} strokeWidth={1}><title>{`sxwOBA: ${w3(r.sxwoba)}`}</title></polygon>}
            <text x={cPull} y={y + 4} textAnchor="end" fontSize={12.5} fill={INK} style={{ fontVariantNumeric: 'tabular-nums' }}>{r.eb == null ? '—' : `${(r.eb * 100).toFixed(1)}%`}</text>
            <text x={cMetric} y={y + 4} textAnchor="end" fontSize={13} fontWeight={800} fill={r.metric >= 0 ? ORANGE_TEXT : BODY} style={{ fontVariantNumeric: 'tabular-nums' }}>{pts(r.metric)}</text>
            <text x={cN} y={y + 4} textAnchor="end" fontSize={12} fill={BODY} style={{ fontVariantNumeric: 'tabular-nums' }}>{fmtN(r.bbe)}</text>
          </g>
        )
      })}
    </svg>
  )
}

// ---------- beeswarm: the whole league on one line ----------

type Dot = { x: number; y: number; r: Placed }

function swarm(rows: Placed[], X: (v: number) => number, radius: number): Dot[] {
  const placed: Dot[] = []
  for (const r of [...rows].sort((a, b) => a.metric - b.metric)) {
    const x = X(r.metric)
    let y = 0, k = 0
    const clash = (yy: number) => placed.some(p => (p.x - x) ** 2 + (p.y - yy) ** 2 < (2 * radius + 0.6) ** 2)
    while (clash(y) && k < 200) { k++; y = (k % 2 ? 1 : -1) * Math.ceil(k / 2) * (radius * 0.9) }
    placed.push({ x, y, r })
  }
  return placed
}

export function Beeswarm({ rows, selectedId, onSelect, open, metricName }: { rows: Placed[]; selectedId: number | null; onSelect: (id: number) => void; open: boolean; metricName: string }) {
  if (rows.length === 0) return <div style={{ fontSize: 14, color: BODY }}>No hitters meet the filters.</div>
  const W = 940, H = 330, L = 40, R = 40, cy = 150
  const lim = Math.max(0.03, Math.ceil(Math.max(...rows.map(r => Math.abs(r.metric))) * 50) / 50)
  const X = (v: number) => L + ((v + lim) / (2 * lim)) * (W - L - R)
  const dots = swarm(rows, X, 4.4)
  const ticks: number[] = []
  for (let t = -lim; t <= lim + 1e-9; t += 0.02) ticks.push(Math.round(t * 100) / 100)
  const sel = dots.find(d => d.r.batterId === selectedId)
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={`Beeswarm of ${rows.length} hitters by ${metricName.toLowerCase()}, each dot one hitter`} style={{ display: 'block' }}>
      <line x1={X(0)} x2={X(0)} y1={20} y2={H - 38} stroke={INK} strokeDasharray="4 4" />
      {ticks.map(t => <text key={t} x={X(t)} y={H - 14} textAnchor="middle" fontSize={11} fill={BODY}>{t === 0 ? '0' : `${t > 0 ? '+' : '−'}${Math.abs(Math.round(t * 1000))}`}</text>)}
      <line x1={L} x2={W - R} y1={H - 34} y2={H - 34} stroke={LINE} />
      {dots.map(d => (
        <circle key={`${d.r.batterId}-${d.r.season}`} cx={d.x} cy={cy + d.y} r={4.4} fill={d.r.metric >= 0 ? ORANGE : GREY} fillOpacity={0.9} stroke="#fff" strokeWidth={0.8} onClick={() => onSelect(d.r.batterId)} style={{ cursor: 'pointer' }}>
          <title>{`${nm(d.r)} (${d.r.team ?? '—'}): ${pts(d.r.metric)}, n = ${fmtN(d.r.bbe)} balls in play`}</title>
        </circle>
      ))}
      {sel && <g pointerEvents="none"><circle cx={sel.x} cy={cy + sel.y} r={9} fill="none" stroke={INK} strokeWidth={2.5} /><text x={sel.x} y={cy + sel.y - 14} textAnchor="middle" fontSize={12.5} fontWeight={800} fill={INK} stroke="#fff" strokeWidth={3} paintOrder="stroke">{nm(sel.r)}</text></g>}
      <text x={L} y={H - 1} fontSize={10.5} fill={BODY}>{open ? 'direction hurt him' : 'results below Statcast'}</text>
      <text x={W - R} y={H - 1} textAnchor="end" fontSize={10.5} fill={BODY}>{open ? 'direction helped him' : 'results above Statcast'}</text>
    </svg>
  )
}

// ---------- jitter by park ----------

const med = (a: number[]) => { const s = [...a].sort((x, y) => x - y), m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2 }

export function ParkJitter({ rows, selectedId, onSelect, metricName }: { rows: Placed[]; selectedId: number | null; onSelect: (id: number) => void; metricName: string }) {
  const by = new Map<string, Placed[]>()
  for (const r of rows) { if (r.team) by.set(r.team, [...(by.get(r.team) ?? []), r]) }
  const groups = [...by.entries()].filter(([, g]) => g.length >= 3).map(([team, g]) => ({ team, g, m: med(g.map(r => r.metric)) })).sort((a, b) => b.m - a.m)
  if (groups.length === 0) return <div style={{ fontSize: 14, color: BODY }}>Too few hitters to group by park with these filters.</div>
  const W = 940, H = 300, L = 46, R = 10, T = 14, B = 34
  const lim = Math.max(0.03, Math.ceil(Math.max(...rows.map(r => Math.abs(r.metric))) * 50) / 50)
  const Y = (v: number) => T + ((lim - v) / (2 * lim)) * (H - T - B)
  const step = (W - L - R) / groups.length
  const ticks: number[] = []
  for (let t = -lim; t <= lim + 1e-9; t += 0.02) ticks.push(Math.round(t * 100) / 100)
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={`Hitters grouped by home park, ${metricName.toLowerCase()}, with each park's median`} style={{ display: 'block' }}>
      {ticks.map(t => <g key={t}><line x1={L} x2={W - R} y1={Y(t)} y2={Y(t)} stroke={t === 0 ? INK : LINE} strokeDasharray={t === 0 ? '4 4' : undefined} /><text x={L - 6} y={Y(t) + 4} textAnchor="end" fontSize={10.5} fill={BODY}>{t === 0 ? '0' : `${t > 0 ? '+' : '−'}${Math.abs(Math.round(t * 1000))}`}</text></g>)}
      {groups.map((p, i) => {
        const cx = L + step * (i + 0.5)
        return (
          <g key={p.team}>
            {p.g.map(r => <circle key={`${r.batterId}-${r.season}`} cx={cx + (((r.batterId * 9301) % 100) / 100 - 0.5) * step * 0.7} cy={Y(r.metric)} r={r.batterId === selectedId ? 6 : 3.6} fill={r.metric >= 0 ? ORANGE : GREY} fillOpacity={0.85} stroke={r.batterId === selectedId ? INK : 'none'} strokeWidth={2} onClick={() => onSelect(r.batterId)} style={{ cursor: 'pointer' }}><title>{`${nm(r)} (${p.team}): ${pts(r.metric)}, n = ${fmtN(r.bbe)}`}</title></circle>)}
            <line x1={cx - step * 0.38} x2={cx + step * 0.38} y1={Y(p.m)} y2={Y(p.m)} stroke={INK} strokeWidth={2.5}><title>{`${p.team} median ${pts(p.m)} across ${p.g.length} hitters`}</title></line>
            <text x={cx} y={H - 14} textAnchor="middle" fontSize={10.5} fontWeight={700} fill={INK}>{p.team}</text>
          </g>
        )
      })}
    </svg>
  )
}
