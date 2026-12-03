'use client'

// src/components/tto-lab/Dashboard.tsx
//
// The dashboard pieces of the Three True Outcomes Lab that follow the filters and the selection: the KPI strip, the "Hitters in this area" table (what a click on the triangle pins), the profile of
// the hitter in focus, and three linked charts (TTO share against wOBA, the spread of TTO share, the mix of outcomes). Everything is computed by the parent from the stored hitters and passed in as plain
// data; nothing is fetched here. Every number carries its sample, and a missing number is a dash, never a stand-in. Describes hitters who already played; nothing looks forward.

import { Bar, BarChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis } from 'recharts'
import { C, Card, Foot } from '@/components/team/ui'
import { TRI_COLOR } from '@/components/tto-lab/Triangle'
import { METRIC, type Dot, type MetricKey } from '@/lib/tto-lab/model'

const pct1 = (v: number | null | undefined) => (v == null ? '—' : `${(v * 100).toFixed(1)}%`)
const woba = (v: number | null | undefined) => (v == null ? '—' : v.toFixed(3).replace(/^0/, ''))
const fmt = (n: number) => n.toLocaleString('en-US')
const K_ = ({ children }: { children: React.ReactNode }) => <div style={{ fontSize: 10, letterSpacing: '.12em', fontWeight: 700, color: C.mute, textTransform: 'uppercase' }}>{children}</div>

/** PA-weighted mean of a rate over hitters that have it: the league figure for the hitters shown (so it follows the minimum-PA filter) */
export function weighted(dots: Dot[], key: MetricKey): number | null {
  let w = 0, s = 0
  for (const d of dots) { const v = d.v[key]; if (v != null) { w += d.pa; s += d.pa * v } }
  return w > 0 ? s / w : null
}

// ---------- KPI strip ----------

export function KpiStrip({ dots, season, minPa, ttoCut, levelLabel = 'MLB' }: { dots: Dot[]; season: number; minPa: number; ttoCut: number | null; levelLabel?: string }) {
  const pa = dots.reduce((a, d) => a + d.pa, 0)
  const tiles: [string, string, string, string?][] = [
    ['Hitters', fmt(dots.length), `${levelLabel} · ${minPa}+ PA · ${season}`],
    ['Strikeout rate', pct1(weighted(dots, 'k')), `of ${fmt(pa)} PA`, TRI_COLOR[0]],
    ['Walk rate', pct1(weighted(dots, 'bb')), `of ${fmt(pa)} PA`, TRI_COLOR[1]],
    ['Home run rate', pct1(weighted(dots, 'hr')), `of ${fmt(pa)} PA`, TRI_COLOR[2]],
    ['TTO share', pct1(weighted(dots, 'tto')), 'strikeouts + walks + home runs'],
    ['wOBA', woba(weighted(dots, 'woba')), 'PA-weighted average'],
    ['Top TTO quarter', ttoCut == null ? '—' : `${(ttoCut * 100).toFixed(1)}%+`, ttoCut == null ? 'too few hitters' : `${fmt(dots.filter(d => (d.v.tto ?? 0) >= ttoCut).length)} hitters at or above`],
  ]
  return (
    <div className="ttl-kpis" role="group" aria-label="League summary for the hitters shown">
      {tiles.map(([k, v, s, col]) => (
        <div key={k} className="ttl-kpi" style={col ? { borderTop: `3px solid ${col}` } : { borderTop: `3px solid ${C.line}` }}>
          <K_>{k}</K_>
          <div className="ttl-kv">{v}</div>
          <div className="ttl-ks">{s}</div>
        </div>
      ))}
    </div>
  )
}

// ---------- the mix bar: a hitter's strikeouts, walks and home runs as shares of the three ----------

export function MixBar({ shares, height = 10 }: { shares: [number, number, number]; height?: number }) {
  return (
    <div role="img" aria-label={`Strikeouts ${Math.round(shares[0] * 100)}%, walks ${Math.round(shares[1] * 100)}%, home runs ${Math.round(shares[2] * 100)}% of the three`} title={`K ${Math.round(shares[0] * 100)}% · BB ${Math.round(shares[1] * 100)}% · HR ${Math.round(shares[2] * 100)}%`}
      style={{ display: 'flex', height, borderRadius: 3, overflow: 'hidden', minWidth: 80 }}>
      {shares.map((s2, i) => <div key={i} style={{ flex: s2, background: TRI_COLOR[i] }} />)}
    </div>
  )
}

// ---------- the table under a click ----------

export type PinSort = 'name' | 'pa' | 'tto' | 'metric'

export function AreaPanel({ pinned, top, metric, focusId, sort, onSort, onFocus, onClear, areaCount }: {
  pinned: Dot[]; top: Dot[]; metric: MetricKey; focusId: number | null; sort: PinSort; onSort: (s: PinSort) => void; onFocus: (id: number) => void; onClear: () => void; areaCount: number
}) {
  const m = METRIC[metric]
  const empty = pinned.length === 0
  const rows = empty ? top : [...pinned].sort((a, b) => sort === 'name' ? a.name.localeCompare(b.name) : sort === 'pa' ? b.pa - a.pa : sort === 'tto' ? (b.v.tto ?? -1) - (a.v.tto ?? -1) : (b.v[metric] ?? -Infinity) - (a.v[metric] ?? -Infinity))
  const th = (key: PinSort, label: string, right = true) => (
    <th className={right ? 'r' : ''}><button type="button" onClick={() => onSort(key)} aria-pressed={!empty && sort === key} style={{ all: 'unset', cursor: empty ? 'default' : 'pointer', fontWeight: !empty && sort === key ? 800 : 700, color: !empty && sort === key ? C.ink : C.mute }}>{label}{!empty && sort === key ? ' ↓' : ''}</button></th>
  )
  return (
    <Card style={{ minHeight: 420 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' }}>
        <div>
          <K_>{empty ? 'Click a hexagon to pin the hitters there' : `Hitters in ${areaCount} area${areaCount === 1 ? '' : 's'} you clicked`}</K_>
          <div style={{ fontWeight: 800, fontSize: 18, marginTop: 2 }}>{empty ? 'Until then: the highest TTO shares' : `${pinned.length} hitter${pinned.length === 1 ? '' : 's'}`}</div>
        </div>
        {!empty && <button type="button" onClick={onClear} style={{ border: `1px solid ${C.line}`, background: '#fff', borderRadius: 6, padding: '5px 12px', fontWeight: 700, fontSize: 12.5, cursor: 'pointer', fontFamily: 'inherit' }}>Clear</button>}
      </div>
      <div style={{ overflowX: 'auto', marginTop: 8 }}>
        <table className="ttl-tbl" style={{ minWidth: 460 }}>
          <thead><tr>{th('name', 'Hitter', false)}<th>Mix of the three</th>{th('pa', 'PA')}{th('tto', 'TTO')}{th('metric', m.label)}</tr></thead>
          <tbody>{rows.slice(0, 14).map(d => (
            <tr key={d.id} className={d.id === focusId ? 'me' : ''} onClick={() => onFocus(d.id)}>
              <td><b>{d.name}</b> <span className="m">{d.team ?? ''}</span></td>
              <td><MixBar shares={d.shares} /></td>
              <td className="r">{fmt(d.pa)}</td><td className="r">{pct1(d.v.tto)}</td><td className="r hi">{d.v[metric] == null ? '—' : m.format(d.v[metric] as number)}</td>
            </tr>))}</tbody>
        </table>
      </div>
      {!empty && pinned.length > 14 && <div className="ttl-s" style={{ marginTop: 6 }}>Showing 14 of {pinned.length}; sort to bring others up.</div>}
      <Foot>{empty ? 'Click a hexagon on the triangle and the hitters inside that ring are listed here and marked on it. Hold Shift to include another area. Click a name to see him in the profile.' : 'Mix of the three: strikeouts (purple), walks (green), home runs (orange), each as a share of the three added together. Click a name to focus him.'}</Foot>
    </Card>
  )
}

// ---------- the hitter in focus ----------

export type SeasonPoint = { season: number; pa: number; tto: number | null; thin: boolean }

export function ProfileCard({ me, rankTto, rankMetric, metric, of, league, points, onClear }: {
  me: Dot | null; rankTto: number | null; rankMetric: number | null; metric: MetricKey; of: number
  league: [number, number, number] | null; points: SeasonPoint[]; onClear: () => void
}) {
  if (!me) return (
    <Card title="Hitter profile" style={{ borderRadius: 6, marginTop: 12 }}>
      <div style={{ fontSize: 13, color: C.mute, lineHeight: 1.5 }}>Choose a hitter in “Find a hitter”, or click a name in the table, and his profile appears here: where he ranks, his mix against the league and his TTO share by season.</div>
    </Card>
  )
  const m = METRIC[metric]
  return (
    <Card style={{ borderRadius: 6, marginTop: 12, borderTop: `4px solid ${C.orange}` }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
        <div><div style={{ fontWeight: 800, fontSize: 20, lineHeight: 1.15 }}>{me.name}</div><div className="ttl-s">{me.team ?? ''} · {fmt(me.pa)} PA · {fmt(me.bbe)} batted balls · {me.season}</div></div>
        <button type="button" onClick={onClear} aria-label="Clear the hitter in focus" style={{ all: 'unset', cursor: 'pointer', color: C.mute, fontWeight: 800, fontSize: 18, lineHeight: 1 }}>×</button>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, margin: '10px 0' }}>
        <div className="ttl-stat"><K_>TTO share</K_><div style={{ fontWeight: 800, fontSize: 22 }}>{pct1(me.v.tto)}</div><div className="ttl-s">{rankTto == null ? '—' : `${rankTto} of ${fmt(of)} hitters`}</div></div>
        <div className="ttl-stat"><K_>{m.label}</K_><div style={{ fontWeight: 800, fontSize: 22 }}>{me.v[metric] == null ? '—' : m.format(me.v[metric] as number)}</div><div className="ttl-s">{rankMetric == null ? '—' : `${rankMetric} of ${fmt(of)} hitters`}</div></div>
      </div>
      <K_>His mix against the league (of the three)</K_>
      {(['Strikeouts', 'Walks', 'Home runs'] as const).map((l, i) => (
        <div key={l} style={{ display: 'grid', gridTemplateColumns: '78px 1fr 44px', gap: 8, alignItems: 'center', fontSize: 12.5, margin: '5px 0' }}>
          <b style={{ color: TRI_COLOR[i] }}>{l}</b>
          <div style={{ position: 'relative', height: 12, background: C.soft, borderRadius: 3 }}>
            <div style={{ width: `${me.shares[i] * 100}%`, height: '100%', background: TRI_COLOR[i], borderRadius: 3 }} />
            {league && <div title={`League ${Math.round(league[i] * 100)}%`} style={{ position: 'absolute', top: -2, bottom: -2, left: `${league[i] * 100}%`, width: 2, background: C.ink }} />}
          </div>
          <span style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums', fontWeight: 700 }}>{Math.round(me.shares[i] * 100)}%</span>
        </div>
      ))}
      <div className="ttl-s">The black tick is the league mix for the hitters shown.</div>
      <div style={{ marginTop: 10 }}><K_>TTO share by season</K_></div>
      {points.length === 0 ? <div className="ttl-s">No other seasons stored.</div> : points.map(p => (
        <div key={p.season} style={{ display: 'grid', gridTemplateColumns: '40px 1fr 96px', gap: 8, alignItems: 'center', fontSize: 12.5, margin: '5px 0', color: p.thin ? C.faint : C.ink }}>
          <b>{p.season}</b>
          <div style={{ height: 10, background: C.soft, borderRadius: 3 }}><div style={{ width: `${Math.min(100, (p.tto ?? 0) * 100 / 0.6 )}%`, height: '100%', background: p.thin ? C.faint : C.orange, borderRadius: 3 }} /></div>
          <span style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{pct1(p.tto)} · {fmt(p.pa)} PA{p.thin ? ' · thin' : ''}</span>
        </div>
      ))}
    </Card>
  )
}

// ---------- three linked charts ----------

type Pt = { x: number; y: number; name: string }

export function LinkedCharts({ all, pinned, me, ttoCut, league, showScatter = true }: { showScatter?: boolean; all: Dot[]; pinned: Dot[]; me: Dot | null; ttoCut: number | null; league: { k: number | null; bb: number | null; hr: number | null } }) {
  const to = (d: Dot): Pt | null => (d.v.tto != null && d.v.woba != null ? { x: d.v.tto * 100, y: d.v.woba, name: d.name } : null)
  const grey = all.map(to).filter((p): p is Pt => p != null)
  const pin = pinned.map(to).filter((p): p is Pt => p != null)
  const foc = me ? [to(me)].filter((p): p is Pt => p != null) : []
  const BIN = 2.5
  const pinIds = new Set(pinned.map(d => d.id))
  const bins = new Map<number, { x: number; rest: number; pinned: number }>()
  for (const d of all) { if (d.v.tto == null) continue; const b = Math.floor((d.v.tto * 100) / BIN) * BIN, e = bins.get(b) ?? { x: b, rest: 0, pinned: 0 }; if (pinIds.has(d.id)) e.pinned++; else e.rest++; bins.set(b, e) }
  const hist = [...bins.values()].sort((a, b) => a.x - b.x)
  const sel = pinned.length ? pinned : me ? [me] : []
  const selLabel = pinned.length ? `the ${pinned.length} pinned hitter${pinned.length === 1 ? '' : 's'}` : me ? me.name : ''
  const rates: [string, number | null, number | null, string][] = [['Strikeouts', weighted(sel, 'k'), league.k, TRI_COLOR[0]], ['Walks', weighted(sel, 'bb'), league.bb, TRI_COLOR[1]], ['Home runs', weighted(sel, 'hr'), league.hr, TRI_COLOR[2]]]
  const max = Math.max(0.01, ...rates.flatMap(r => [r[1] ?? 0, r[2] ?? 0])) * 1.15
  return (
    <div className="ttl-charts">
      {showScatter && <Card title="TTO share against wOBA">
        <div style={{ height: 250 }}>
          <ResponsiveContainer>
            <ScatterChart margin={{ top: 8, right: 12, bottom: 4, left: -6 }}>
              <CartesianGrid stroke={C.line} />
              <XAxis type="number" dataKey="x" name="TTO share" unit="%" domain={['auto', 'auto']} tick={{ fontSize: 11 }} />
              <YAxis type="number" dataKey="y" name="wOBA" domain={['auto', 'auto']} tickFormatter={(v: number) => v.toFixed(3).replace(/^0/, '')} tick={{ fontSize: 11 }} />
              <Tooltip cursor={{ strokeDasharray: '3 3' }} content={({ payload }) => { const p = payload?.[0]?.payload as Pt | undefined; return p ? <div style={{ background: '#fff', border: `1px solid ${C.line}`, borderRadius: 6, padding: '6px 10px', fontSize: 12 }}><b>{p.name}</b><br />TTO share {p.x.toFixed(1)}% · wOBA {woba(p.y)}</div> : null }} />
              <Scatter data={grey} fill={C.faint} fillOpacity={0.45} isAnimationActive={false} />
              <Scatter data={pin} fill={C.ink} isAnimationActive={false} />
              <Scatter data={foc} fill={C.yellow} stroke={C.ink} isAnimationActive={false} />
            </ScatterChart>
          </ResponsiveContainer>
        </div>
        <Foot>Each dot is one hitter with {fmt(grey.length)} shown. Grey: everyone; black: pinned; yellow: the hitter in focus.</Foot>
      </Card>}
      <Card title="How TTO share is distributed">
        <div style={{ height: 250 }}>
          <ResponsiveContainer>
            <BarChart data={hist} margin={{ top: 8, right: 12, bottom: 4, left: -14 }} barCategoryGap={1}>
              <CartesianGrid stroke={C.line} vertical={false} />
              <XAxis dataKey="x" tickFormatter={(v: number) => `${v}%`} tick={{ fontSize: 11 }} interval={1} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
              <Tooltip formatter={(v: unknown, n: unknown) => [String(v), n === 'pinned' ? 'pinned hitters' : 'other hitters']} labelFormatter={l => `${l}% to ${Number(l) + BIN}%`} />
              <Bar dataKey="rest" stackId="a" fill={C.soft} stroke={C.line} isAnimationActive={false} />
              <Bar dataKey="pinned" stackId="a" fill={C.orange} isAnimationActive={false} />
              {ttoCut != null && <ReferenceLine x={Math.floor((ttoCut * 100) / BIN) * BIN} stroke={C.ink} strokeDasharray="4 3" label={{ value: 'top quarter →', fontSize: 11, position: 'top' }} />}
            </BarChart>
          </ResponsiveContainer>
        </div>
        <Foot>Hitters per 2.5-point band of TTO share, {fmt(all.length)} hitters. Orange: pinned hitters. The dashed line is where the top quarter starts.</Foot>
      </Card>
      <Card title="Strikeout, walk and home run rate">
        {sel.length === 0 ? <div style={{ fontSize: 13, color: C.mute, lineHeight: 1.5, padding: '8px 0' }}>Pin an area on the triangle, or choose a hitter, to compare his or their rates with the league.</div> : (
          <div>
            <div className="ttl-s" style={{ marginBottom: 6 }}>{selLabel} against the league (per plate appearance, PA-weighted)</div>
            {rates.map(([l, v, lg, col]) => (
              <div key={l} style={{ display: 'grid', gridTemplateColumns: '78px 1fr 90px', gap: 8, alignItems: 'center', margin: '12px 0', fontSize: 13 }}>
                <b style={{ color: col }}>{l}</b>
                <div style={{ position: 'relative', height: 16, background: C.soft, borderRadius: 3 }}>
                  <div style={{ width: `${((v ?? 0) / max) * 100}%`, height: '100%', background: col, borderRadius: 3 }} />
                  {lg != null && <div title={`League ${pct1(lg)}`} style={{ position: 'absolute', top: -3, bottom: -3, left: `${(lg / max) * 100}%`, width: 2, background: C.ink }} />}
                </div>
                <span style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}><b>{pct1(v)}</b> <span style={{ color: C.faint }}>vs {pct1(lg)}</span></span>
              </div>
            ))}
          </div>
        )}
        <Foot>The black tick is the league rate for the hitters shown ({fmt(all.length)}). Rates are per plate appearance.</Foot>
      </Card>
    </div>
  )
}
