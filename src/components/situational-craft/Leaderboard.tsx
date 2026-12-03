'use client'

// src/components/situational-craft/Leaderboard.tsx
//
// The sortable Situational Craft table for the 30 clubs or the hitters in view. Colour pills are percentiles within the pool (clubs: all 30; hitters: 100+ runners-on PAs), Savant-style:
// slate = low, terracotta = high; for strikeouts and double plays low is the good end, so their colours run the other way. Environment columns are runs, not percentiles. Thin samples are greyed and starred.

import { useMemo, useState } from 'react'
import { percentile } from '@/lib/situational-craft/blend'
import { BODY, GREY, INK, LINE, NEG_STOPS, POS_STOPS, SOFT, fmtN, ramp } from '../spray-lab/format'
import { pct, sgn, type Row } from './model'

type Col = { k: string; label: string; title?: string; get: (r: Row) => number | null; fmt: (v: number | null, r: Row) => string; pill?: 'pct' | 'pct-low' | 'runs'; teams?: boolean; hitters?: boolean; left?: boolean }

function Pill({ text, t, dim }: { text: string; t: number | null; dim?: boolean }) {
  // t: -1 (strongest slate) .. 0 (neutral) .. 1 (strongest terracotta)
  const bg = t == null ? SOFT : t >= 0 ? ramp(POS_STOPS, t) : ramp(NEG_STOPS, -t)
  return <span style={{ display: 'inline-block', minWidth: 52, textAlign: 'center', padding: '2px 7px', borderRadius: 4, background: bg, color: t != null && Math.abs(t) > 0.5 ? '#fff' : INK, fontWeight: 800, fontVariantNumeric: 'tabular-nums', opacity: dim ? 0.55 : 1 }}>{text}</span>
}

export default function Leaderboard({ rows, xsit, xsitOther, parkActual, isTeam, selected, onSelect }: {
  rows: Row[]; xsit: Map<string, number>; xsitOther: Map<string, number>; parkActual: boolean; isTeam: boolean; selected: string | null; onSelect: (k: string) => void
}) {
  const [sort, setSort] = useState<{ k: string; dir: 1 | -1 }>({ k: 'xsit', dir: -1 })
  const cols: Col[] = useMemo(() => ([] as Col[]).concat([
    { k: 'pa', label: 'PA', get: r => r.pa, fmt: v => (v == null ? '—' : fmtN(v)) },
    { k: 'paRob', label: 'Runners-on PA', get: r => r.paRob, fmt: v => (v == null ? '—' : fmtN(v)) },
    { k: 'xsit', label: 'xSit+ v2', title: 'Descriptive blend of the pillars, 100 = average of the pool', get: r => xsit.get(r.key) ?? null, fmt: v => (v == null ? '—' : v.toFixed(0)), pill: 'pct' },
    { k: 'sva', label: 'SVA (runs)', title: 'Runs beyond what contact quality and the base-out mix explain', get: r => r.sva, fmt: v => sgn(v), pill: 'pct' },
    { k: 'total', label: 'Env. bias (runs)', title: 'Runs the runners, arms, range and parks moved; observed minus this = environment-adjusted', get: r => r.total, fmt: v => sgn(v), pill: 'runs' },
    { k: 'xre', label: parkActual ? 'xRE24 park-actual' : 'xRE24 neutral', get: r => (parkActual ? r.xrePark : r.xre), fmt: v => sgn(v), pill: 'pct' },
    { k: 'spray', label: 'ΔSpray (°)', title: 'Degrees toward the opposite field with a runner to move, same pitch type and location (shrunk)', get: r => r.spray, fmt: v => sgn(v, 1), pill: 'pct' },
    { k: 'oppo', label: 'Oppo%', get: r => r.oppo, fmt: v => pct(v) },
    { k: 'ld', label: 'LD%', get: r => r.ld, fmt: v => pct(v), pill: 'pct' },
    { k: 'kPct', label: 'K%', get: r => r.kPct, fmt: v => pct(v), pill: 'pct-low', hitters: true },
    { k: 'twoK', label: '2K-SVA', title: 'Runs per 100 two-strike PAs beyond contact quality', get: r => r.twoK, fmt: v => sgn(v, 2), pill: 'pct' },
    { k: 'gidp', label: 'GIDP', get: r => r.gidp, fmt: v => (v == null ? '—' : String(v)), pill: 'pct-low' },
    { k: 'gidpRate', label: 'GIDP / 100', title: 'Double plays per 100 balls in play with a runner on first and fewer than two outs', get: r => r.gidpRate, fmt: v => (v == null ? '—' : v.toFixed(1)), pill: 'pct-low' },
    { k: 'sfsh', label: 'SF / SH', get: r => (r.sf ?? 0) + (r.sh ?? 0), fmt: (_, r) => `${r.sf ?? 0} / ${r.sh ?? 0}`, hitters: true },
    { k: 'prodOut', label: 'Productive outs', get: r => r.prodOut, fmt: v => pct(v), pill: 'pct', teams: true },
    { k: 'parkDelta', label: 'Park-actual − neutral', title: 'xSit+ v2 scored in the parks where the balls were hit, minus the all-parks version', get: r => { const a = parkActual ? xsit.get(r.key) : xsitOther.get(r.key), b = parkActual ? xsitOther.get(r.key) : xsit.get(r.key); return a != null && b != null ? a - b : null }, fmt: v => sgn(v, 1), pill: 'runs' },
  ] satisfies Col[]).filter(c => (isTeam ? !c.hitters : !c.teams)), [xsit, xsitOther, parkActual, isTeam])

  const pools = useMemo(() => {
    const m = new Map<string, number[]>()
    for (const c of cols) if (c.pill === 'pct' || c.pill === 'pct-low') m.set(c.k, rows.filter(r => r.inPool).map(c.get).filter((v): v is number => v != null))
    return m
  }, [cols, rows])
  const runsFull = useMemo(() => {
    const m = new Map<string, number>()
    for (const c of cols) if (c.pill === 'runs') m.set(c.k, Math.max(1e-6, ...rows.map(r => Math.abs(c.get(r) ?? 0))))
    return m
  }, [cols, rows])

  const sorted = useMemo(() => {
    const c = cols.find(x => x.k === sort.k)
    const val = (r: Row) => (sort.k === 'name' ? r.name : c?.get(r) ?? -Infinity)
    return [...rows].sort((a, b) => { const x = val(a), y = val(b); return (x < y ? -1 : x > y ? 1 : 0) * sort.dir })
  }, [rows, cols, sort])

  const th = (k: string, text: string, title?: string, left = false) => (
    <th key={k} title={title} onClick={() => setSort(s => ({ k, dir: s.k === k ? (s.dir === 1 ? -1 : 1) : -1 }))} aria-sort={sort.k === k ? (sort.dir === 1 ? 'ascending' : 'descending') : 'none'}
      style={{ textAlign: left ? 'left' : 'right', padding: '8px 9px', fontSize: 10.5, letterSpacing: '.07em', textTransform: 'uppercase', color: sort.k === k ? INK : BODY, fontWeight: 800, cursor: 'pointer', whiteSpace: 'nowrap', borderBottom: `2px solid ${LINE}`, position: 'sticky', top: 0, background: '#fff', zIndex: 1 }}>
      {text}{sort.k === k ? (sort.dir === 1 ? ' ▲' : ' ▼') : ''}
    </th>
  )
  const td: React.CSSProperties = { padding: '6px 9px', textAlign: 'right', fontVariantNumeric: 'tabular-nums', fontSize: 13.5, color: INK, borderBottom: `1px solid ${SOFT}`, whiteSpace: 'nowrap' }

  return (
    <div style={{ overflow: 'auto', maxHeight: 660, border: `1px solid ${LINE}`, borderRadius: 6 }}>
      <style>{'.sc-tr:hover td{background:#FAF8F3}.sc-tr[aria-selected=true] td{background:#FFF1EB}'}</style>
      <table style={{ borderCollapse: 'collapse', width: '100%', minWidth: 1180 }}>
        <thead><tr>
          {th('name', isTeam ? 'Club' : 'Hitter', undefined, true)}
          {!isTeam && <th style={{ textAlign: 'left', padding: '8px 9px', fontSize: 10.5, letterSpacing: '.07em', textTransform: 'uppercase', color: BODY, fontWeight: 800, borderBottom: `2px solid ${LINE}`, position: 'sticky', top: 0, background: '#fff', zIndex: 1 }}>Club</th>}
          {cols.map(c => th(c.k, c.label, c.title))}
        </tr></thead>
        <tbody>
          {sorted.slice(0, 500).map(r => (
            <tr key={r.key} className="sc-tr" aria-selected={selected === r.key} onClick={() => onSelect(r.key)} style={{ cursor: 'pointer', color: r.thin ? GREY : INK }}>
              <td style={{ ...td, textAlign: 'left', fontWeight: 800, color: r.thin ? GREY : INK }}>{r.name}{r.thin ? ' *' : ''}</td>
              {!isTeam && <td style={{ ...td, textAlign: 'left', color: BODY }}>{r.team}</td>}
              {cols.map(c => {
                const v = c.get(r), text = c.fmt(v, r)
                if (!c.pill || v == null) return <td key={c.k} style={td}>{text}</td>
                if (c.pill === 'runs') return <td key={c.k} style={td}><Pill text={text} t={v / (runsFull.get(c.k) ?? 1)} dim={r.thin} /></td>
                const p = percentile(pools.get(c.k) ?? [], v)
                const t = p == null ? null : ((c.pill === 'pct-low' ? 100 - p : p) - 50) / 50
                return <td key={c.k} style={td} title={p != null ? `${c.pill === 'pct-low' ? 100 - p : p}th percentile` : undefined}><Pill text={text} t={t} dim={r.thin} /></td>
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
