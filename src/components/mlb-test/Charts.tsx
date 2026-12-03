'use client'

import { useState } from 'react'
import { Bar, BarChart, CartesianGrid, Cell, LabelList, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'

// The dashboard charts for The MLB test. Plain data in, pixels out: the server page works out every number, nothing is computed here but display scaling.
// RULE FOR EVERY CHART HERE: the plate appearances behind a bar or point are printed under it (and in its tooltip), because a rate with no sample beside it can mislead. A bar built on fewer than
// SMALL plate appearances is drawn faded and starred, so a thin sample never looks like a verdict.
//   OpponentMix   100%-stacked bars, one per level: the share of his plate appearances against each kind of opponent (more orange = tougher opposition).
//   LevelLine     one measure (chosen from a short list) at each level, ending in the majors when he has played there.
//   GroupBars     his on-base percentage against each kind of opponent, with his overall mark as a dashed line.
//   CallUpPairs   his last stretch in the minors beside his first stretch in the majors, the same number of plate appearances each.
//   RollingForm   his rolling on-base percentage across every minor-league plate appearance, with a line where he moved up a level.

const INK = '#1A1A1A', ORANGE = '#FF5722', LINE = '#e7e2d8', MUTE = '#8a8275'
const FONT = 'var(--font-redhat), system-ui, sans-serif'
const SMALL = 50
const GROUP_COLOR: Record<string, string> = { not_reached: '#d9d3c4', brief: '#b9b09b', regular: '#F7A27F', established: '#F4723E', star: '#C73A0A' }
const tipStyle = { borderRadius: 6, border: `1px solid ${LINE}`, fontFamily: FONT, fontSize: 13 }
const axisBase = { tickLine: false, axisLine: { stroke: LINE } }
const yTick = { fontSize: 12, fill: MUTE, fontFamily: FONT }

/** An x-axis tick with the label and, on a second line, the plate appearances behind it. */
type TickP = { x?: number | string; y?: number | string; payload?: { value?: unknown } }
function PaTick({ x, y, payload, pas, unit }: TickP & { pas: Record<string, number>; unit: string }) {
  const v = String(payload?.value ?? '')
  const n = pas[v]
  return (
    <g transform={`translate(${x},${y})`}>
      <text dy={14} textAnchor="middle" fill={MUTE} fontSize={12} fontFamily={FONT}>{v}</text>
      <text dy={29} textAnchor="middle" fill={INK} fontSize={11} fontWeight={700} fontFamily={FONT}>{n != null ? `${n.toLocaleString('en-US')} ${unit}${n < SMALL ? ' *' : ''}` : ''}</text>
    </g>
  )
}
const paAxis = (pas: Record<string, number>, unit: string) => ({ ...axisBase, interval: 0 as const, height: 46, tick: (p: TickP) => <PaTick {...p} pas={pas} unit={unit} /> })

function Legend({ items }: { items: { label: string; color: string }[] }) {
  return (
    <div style={{ display: 'flex', gap: '4px 14px', flexWrap: 'wrap', marginTop: 6, fontSize: 12, color: MUTE }}>
      {items.map(i => <span key={i.label} style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><span style={{ width: 10, height: 10, borderRadius: 2, background: i.color }} />{i.label}</span>)}
    </div>
  )
}
const Foot = ({ children }: { children: React.ReactNode }) => <p style={{ margin: '4px 0 0', fontSize: 12, color: MUTE }}>{children}</p>

// ── competition mix ────────────────────────────────────────────────────────────
export type MixRow = { level: string; label: string; pa: number } & Record<string, number | string>
export function OpponentMix({ data, groups, unit = 'PA' }: { data: MixRow[]; groups: { key: string; label: string }[]; unit?: string }) {
  const pas = Object.fromEntries(data.map(d => [d.label, d.pa]))
  return (
    <div>
      <div style={{ width: '100%', height: 276 }}>
        <ResponsiveContainer>
          <BarChart data={data} margin={{ top: 8, right: 8, bottom: 4, left: 0 }} stackOffset="expand">
            <CartesianGrid stroke={LINE} vertical={false} />
            <XAxis dataKey="label" {...paAxis(pas, unit)} />
            <YAxis tick={yTick} {...axisBase} width={40} tickFormatter={v => `${Math.round(Number(v) * 100)}%`} />
            <Tooltip cursor={{ fill: '#FAF8F3' }} contentStyle={tipStyle} formatter={(v, nme, item) => { const row = item.payload as MixRow; return [`${Number(v).toLocaleString('en-US')} ${unit} (${Math.round((Number(v) / row.pa) * 100)}%)`, String(nme)] }} labelFormatter={(l, items) => `${l}${items?.[0] ? ` · ${(items[0].payload as MixRow).pa.toLocaleString('en-US')} ${unit}` : ''}`} />
            {groups.map(g => <Bar key={g.key} dataKey={g.key} name={g.label} stackId="a" fill={GROUP_COLOR[g.key]} isAnimationActive={false} />)}
          </BarChart>
        </ResponsiveContainer>
      </div>
      <Legend items={groups.map(g => ({ label: g.label, color: GROUP_COLOR[g.key] }))} />
    </div>
  )
}

// ── level by level ──────────────────────────────────────────────────────────────
export type LevelRow = { level: string; label: string; pa: number; obp: number | null; slg: number | null; ops: number | null; kPct: number | null; bbPct: number | null; mlbShare: number | null; major?: boolean }
const METRICS: { key: 'obp' | 'slg' | 'ops' | 'kPct' | 'bbPct' | 'mlbShare'; label: string; pct: boolean }[] = [
  { key: 'obp', label: 'On-base percentage', pct: false }, { key: 'slg', label: 'Slugging', pct: false }, { key: 'ops', label: 'OPS', pct: false },
  { key: 'kPct', label: 'Strikeout %', pct: true }, { key: 'bbPct', label: 'Walk %', pct: true }, { key: 'mlbShare', label: 'Share against major-league-level opponents', pct: true },
]
export function LevelLine({ data, pitcher, unit = 'PA' }: { data: LevelRow[]; pitcher?: boolean; unit?: string }) {
  const [m, setM] = useState<(typeof METRICS)[number]['key']>('ops')
  const meta = METRICS.find(x => x.key === m)!
  const fmt = (v: number | null) => (v == null ? '—' : meta.pct ? `${(v * 100).toFixed(1)}%` : v.toFixed(3).replace(/^0/, ''))
  const rows = data.map(d => ({ ...d, value: d[m] }))
  const pas = Object.fromEntries(data.map(d => [d.label, d.pa]))
  const name = (k: string) => (pitcher && (k === 'obp' || k === 'slg' || k === 'ops') ? `${METRICS.find(x => x.key === k)!.label} against` : METRICS.find(x => x.key === k)!.label)
  return (
    <div>
      <select aria-label="Measure" value={m} onChange={e => setM(e.target.value as typeof m)} style={{ height: 34, padding: '0 8px', border: `1px solid ${LINE}`, borderRadius: 6, background: '#fff', font: 'inherit', fontSize: 14, fontWeight: 700, color: INK, marginBottom: 8 }}>
        {METRICS.map(x => <option key={x.key} value={x.key}>{name(x.key)}</option>)}
      </select>
      <div style={{ width: '100%', height: 262 }}>
        <ResponsiveContainer>
          <BarChart data={rows} margin={{ top: 18, right: 8, bottom: 4, left: 0 }}>
            <CartesianGrid stroke={LINE} vertical={false} />
            <XAxis dataKey="label" {...paAxis(pas, unit)} />
            <YAxis tick={yTick} {...axisBase} width={44} tickFormatter={v => fmt(Number(v))} domain={[0, 'auto']} />
            <Tooltip cursor={{ fill: '#FAF8F3' }} contentStyle={tipStyle} formatter={v => [fmt(Number(v)), name(m)]} labelFormatter={(l, items) => `${l}${items?.[0] ? ` · ${(items[0].payload as LevelRow).pa.toLocaleString('en-US')} ${unit}` : ''}`} />
            <Bar dataKey="value" radius={[4, 4, 0, 0]} isAnimationActive={false}>
              {rows.map(r => <Cell key={r.level} fill={r.major ? INK : ORANGE} fillOpacity={r.pa < SMALL ? 0.35 : 1} />)}
              <LabelList dataKey="value" position="top" formatter={(v: unknown) => fmt(typeof v === 'number' ? v : null)} style={{ fontSize: 12, fontWeight: 700, fill: INK, fontFamily: FONT }} />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <Foot>Orange is the minor leagues, black the majors. * = under {SMALL} {unit}: read as a count of what happened, not a verdict.</Foot>
    </div>
  )
}

// ── against each kind of opponent ───────────────────────────────────────────────
export type GroupRow = { key: string; label: string; pa: number; obp: number | null }
export function GroupBars({ data, overall, pitcher, unit = 'PA' }: { data: GroupRow[]; overall: number | null; pitcher?: boolean; unit?: string }) {
  const fmt = (v: number | null) => (v == null ? '—' : v.toFixed(3).replace(/^0/, ''))
  const pas = Object.fromEntries(data.map(d => [d.label, d.pa]))
  return (
    <div>
      <div style={{ width: '100%', height: 276 }}>
        <ResponsiveContainer>
          <BarChart data={data} margin={{ top: 20, right: 8, bottom: 4, left: 0 }}>
            <CartesianGrid stroke={LINE} vertical={false} />
            <XAxis dataKey="label" {...paAxis(pas, unit)} />
            <YAxis tick={yTick} {...axisBase} width={44} tickFormatter={v => fmt(Number(v))} domain={[0, 'auto']} />
            <Tooltip cursor={{ fill: '#FAF8F3' }} contentStyle={tipStyle} formatter={v => [fmt(Number(v)), pitcher ? 'On-base percentage against' : 'On-base percentage']} labelFormatter={(l, items) => `${l}${items?.[0] ? ` · ${(items[0].payload as GroupRow).pa.toLocaleString('en-US')} ${unit}` : ''}`} />
            {overall != null && <ReferenceLine y={overall} stroke={INK} strokeDasharray="4 4" label={{ value: `overall ${fmt(overall)}`, position: 'insideTopRight', fontSize: 11, fill: INK, fontFamily: FONT }} />}
            <Bar dataKey="obp" radius={[4, 4, 0, 0]} isAnimationActive={false}>
              {data.map(d => <Cell key={d.key} fill={GROUP_COLOR[d.key]} fillOpacity={d.pa < SMALL ? 0.35 : 1} />)}
              <LabelList dataKey="obp" position="top" formatter={(v: unknown) => fmt(typeof v === 'number' ? v : null)} style={{ fontSize: 12, fontWeight: 700, fill: INK, fontFamily: FONT }} />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <Foot>* = under {SMALL} {unit}, drawn faded. The dashed line is his overall mark over every {unit} shown.</Foot>
    </div>
  )
}

// ── before and after the call-up ────────────────────────────────────────────────
export type PairLine = { avg: number | null; obp: number | null; slg: number | null; ops: number | null; kPct: number | null; bbPct: number | null }
export function CallUpPairs({ minors, majors, minorsPa, majorsPa, minorsLabel, pitcher, unit = 'PA' }: { minors: PairLine; majors: PairLine; minorsPa: number; majorsPa: number; minorsLabel: string; pitcher?: boolean; unit?: string }) {
  const f3 = (v: number | null) => (v == null ? '—' : v.toFixed(3).replace(/^0/, ''))
  const fp = (v: number | null) => (v == null ? '—' : `${(v * 100).toFixed(1)}%`)
  const minLabel = `${minorsLabel} (${minorsPa.toLocaleString('en-US')} ${unit})`, majLabel = `The majors (${majorsPa.toLocaleString('en-US')} ${unit})`
  const rate = [['AVG', 'avg'], ['OBP', 'obp'], ['SLG', 'slg'], ['OPS', 'ops']] as const
  const share = [['K%', 'kPct'], ['BB%', 'bbPct']] as const
  const mk = (defs: readonly (readonly [string, keyof PairLine])[]) => defs.map(([label, k]) => ({ label, minors: minors[k], majors: majors[k] }))
  const panel = (rows: ReturnType<typeof mk>, fmt: (v: number | null) => string) => (
    <div style={{ width: '100%', height: 232 }}>
      <ResponsiveContainer>
        <BarChart data={rows} margin={{ top: 18, right: 8, bottom: 4, left: 0 }} barGap={4}>
          <CartesianGrid stroke={LINE} vertical={false} />
          <XAxis dataKey="label" tick={{ fontSize: 12, fill: MUTE, fontFamily: FONT }} {...axisBase} />
          <YAxis tick={yTick} {...axisBase} width={44} tickFormatter={v => fmt(Number(v))} domain={[0, 'auto']} />
          <Tooltip cursor={{ fill: '#FAF8F3' }} contentStyle={tipStyle} formatter={(v, nme) => [fmt(Number(v)), nme === 'minors' ? minLabel : majLabel]} />
          <Bar dataKey="minors" name="minors" fill={ORANGE} radius={[4, 4, 0, 0]} isAnimationActive={false}><LabelList dataKey="minors" position="top" formatter={(v: unknown) => fmt(typeof v === 'number' ? v : null)} style={{ fontSize: 11, fontWeight: 700, fill: INK, fontFamily: FONT }} /></Bar>
          <Bar dataKey="majors" name="majors" fill={INK} radius={[4, 4, 0, 0]} isAnimationActive={false}><LabelList dataKey="majors" position="top" formatter={(v: unknown) => fmt(typeof v === 'number' ? v : null)} style={{ fontSize: 11, fontWeight: 700, fill: INK, fontFamily: FONT }} /></Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
  return (
    <div>
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,2fr) minmax(0,1fr)', gap: 14 }} className="mt-pair">
        <div>{panel(mk(rate), f3)}</div>
        <div>{panel(mk(share), fp)}</div>
      </div>
      <Legend items={[{ label: minLabel, color: ORANGE }, { label: majLabel, color: INK }]} />
      <Foot>{pitcher ? 'Rates are against him.' : 'Rates are his.'} Both stretches are the same number of {unit} where he has that many; a smaller one is shown with its own count.</Foot>
    </div>
  )
}

// ── rolling form ───────────────────────────────────────────────────────────────
export type RollRow = { i: number; date: string; level: string; label: string; obp: number | null }
export type LevelMark = { i: number; label: string }
export function RollingForm({ data, marks, window, total, pitcher, unit = 'PA' }: { data: RollRow[]; marks: LevelMark[]; window: number; total: number; pitcher?: boolean; unit?: string }) {
  const fmt = (v: number | null) => (v == null ? '—' : v.toFixed(3).replace(/^0/, ''))
  return (
    <div>
      <div style={{ width: '100%', height: 264 }}>
        <ResponsiveContainer>
          <LineChart data={data} margin={{ top: 22, right: 12, bottom: 18, left: 0 }}>
            <CartesianGrid stroke={LINE} vertical={false} />
            <XAxis dataKey="i" type="number" domain={['dataMin', 'dataMax']} tick={yTick} {...axisBase} label={{ value: `${unit} number, oldest to newest (${total.toLocaleString('en-US')} ${unit} in all)`, position: 'insideBottom', offset: -8, fontSize: 11, fill: MUTE, fontFamily: FONT }} />
            <YAxis tick={yTick} {...axisBase} width={44} tickFormatter={v => fmt(Number(v))} domain={['auto', 'auto']} />
            <Tooltip contentStyle={tipStyle} formatter={v => [fmt(Number(v)), pitcher ? 'On-base percentage against' : 'On-base percentage']} labelFormatter={(l, items) => { const r = items?.[0]?.payload as RollRow | undefined; return `${unit} ${l} · ${r?.label ?? ''} · ${r?.date ?? ''} · over the last ${window} ${unit}` }} />
            {marks.map(m => <ReferenceLine key={m.i + m.label} x={m.i} stroke={MUTE} strokeDasharray="3 3" label={{ value: m.label, position: 'top', fontSize: 11, fill: INK, fontFamily: FONT }} />)}
            <Line dataKey="obp" stroke={ORANGE} strokeWidth={2.5} dot={false} isAnimationActive={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <Foot>Each point is the {pitcher ? 'on-base percentage against him' : 'on-base percentage'} over the previous {window} {unit}, so the first point is at {unit} {window}. Dashed lines mark where he started at a new level.</Foot>
    </div>
  )
}

// ── against his league ─────────────────────────────────────────────────────────
export type EdgeRow = { level: string; label: string; pa: number; edge: number | null; rel: number | null; major?: boolean }
/** How much better (+) or worse (−) than the average player at each level, on OPS, ending in the majors. The comparison that makes a line at one level readable beside another. */
export function EdgeBars({ data, noun, unit = 'PA' }: { data: EdgeRow[]; noun: string; unit?: string }) {
  const pas = Object.fromEntries(data.map(d => [d.label, d.pa]))
  const pctFmt = (v: number | null) => (v == null ? '—' : `${v >= 0 ? '+' : '−'}${Math.abs(Math.round(v * 100))}%`)
  return (
    <div>
      <div style={{ width: '100%', height: 276 }}>
        <ResponsiveContainer>
          <BarChart data={data} margin={{ top: 20, right: 8, bottom: 4, left: 0 }}>
            <CartesianGrid stroke={LINE} vertical={false} />
            <XAxis dataKey="label" {...paAxis(pas, unit)} />
            <YAxis tick={yTick} {...axisBase} width={48} tickFormatter={v => pctFmt(Number(v))} />
            <Tooltip cursor={{ fill: '#FAF8F3' }} contentStyle={tipStyle} formatter={(v, _n, item) => [`${pctFmt(Number(v))} (relative OPS ${(item.payload as EdgeRow).rel?.toFixed(2) ?? '—'})`, `Compared with ${noun}`]} labelFormatter={(l, items) => `${l}${items?.[0] ? ` · ${(items[0].payload as EdgeRow).pa.toLocaleString('en-US')} ${unit}` : ''}`} />
            <ReferenceLine y={0} stroke={INK} />
            <Bar dataKey="edge" radius={[4, 4, 0, 0]} isAnimationActive={false}>
              {data.map(d => <Cell key={d.level} fill={d.major ? INK : (d.edge ?? 0) >= 0 ? ORANGE : '#b9b09b'} fillOpacity={d.pa < SMALL ? 0.35 : 1} />)}
              <LabelList dataKey="edge" position="top" formatter={(v: unknown) => pctFmt(typeof v === 'number' ? v : null)} style={{ fontSize: 12, fontWeight: 700, fill: INK, fontFamily: FONT }} />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <Foot>Above the line is better than {noun} at that level, on OPS. Orange is the minor leagues, black the majors; grey is below average. * = under {SMALL} {unit}, drawn faded.</Foot>
    </div>
  )
}

// ── one measure per level, with its sample ─────────────────────────────────────
export type ValueRow = { key: string; label: string; n: number; value: number | null; major?: boolean }
/** One measure at each level, ending in the majors when he has been there, with the sample (plate appearances or balls in play) printed under each bar.
 *  kind 'edge' draws a ratio against the league as +/- percent around a zero line (power against the league's); 'pct' draws a plain percentage (ground-ball rate). */
export function ValueBars({ data, kind, unit, small = SMALL, note }: { data: ValueRow[]; kind: 'edge' | 'pct'; unit: string; small?: number; note?: string }) {
  const pas = Object.fromEntries(data.map(d => [d.label, d.n]))
  const fmt = (v: number | null) => (v == null ? '—' : kind === 'edge' ? `${v >= 0 ? '+' : '−'}${Math.abs(Math.round(v * 100))}%` : `${Math.round(v * 100)}%`)
  return (
    <div>
      <div style={{ width: '100%', height: 262 }}>
        <ResponsiveContainer>
          <BarChart data={data} margin={{ top: 20, right: 8, bottom: 4, left: 0 }}>
            <CartesianGrid stroke={LINE} vertical={false} />
            <XAxis dataKey="label" {...paAxis(pas, unit)} />
            <YAxis tick={yTick} {...axisBase} width={46} tickFormatter={v => fmt(Number(v))} domain={kind === 'pct' ? [0, 'auto'] : ['auto', 'auto']} />
            <Tooltip cursor={{ fill: '#FAF8F3' }} contentStyle={tipStyle} formatter={v => [fmt(Number(v)), kind === 'edge' ? 'Power against the league' : 'Ground balls']} labelFormatter={(l, items) => `${l}${items?.[0] ? ` · ${(items[0].payload as ValueRow).n.toLocaleString('en-US')} ${unit}` : ''}`} />
            {kind === 'edge' && <ReferenceLine y={0} stroke={INK} />}
            <Bar dataKey="value" radius={[4, 4, 0, 0]} isAnimationActive={false}>
              {data.map(d => <Cell key={d.key} fill={d.major ? INK : ORANGE} fillOpacity={d.n < small ? 0.35 : 1} />)}
              <LabelList dataKey="value" position="top" formatter={(v: unknown) => fmt(typeof v === 'number' ? v : null)} style={{ fontSize: 12, fontWeight: 700, fill: INK, fontFamily: FONT }} />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <Foot>{note ? `${note} ` : ''}* = under {small} {unit}, drawn faded. Orange is the minor leagues, black the majors.</Foot>
    </div>
  )
}
