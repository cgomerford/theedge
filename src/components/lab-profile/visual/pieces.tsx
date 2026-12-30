'use client'
// src/components/lab-profile/visual/pieces.tsx
//
// Shared pieces for the Batting Lab Swing and Contact tabs (build brief 2026-12-30): plain SVG drawn from props.
// Every chart is drawn at the width it is shown at, so its text never shrinks on a phone. Each is one keyboard stop: arrow keys move between its marks,
// and the mark's numbers appear in the line underneath on hover, tap or arrow key.
import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'
import { SANS } from '@/components/team/ui'
import type { Bins, Side, ZoneBox } from '@/lib/lab-profile/hitter-visual'

/* ------------------------------------------------------------------ colours: fixed by the brief, the same meaning everywhere */
export const MLB = '#c3c8d2'
const DOT = ['#f04e14', '#1d4ed8', '#8f98a8'], TEXT = ['#c83b0e', '#1d4ed8', '#667085']   // this season, last season, two seasons ago
export const INK = '#1d1d1f', MUTE = '#66666c', GRID = '#ececf0'
export const seasonColor = (season: number, latest: number) => DOT[Math.min(latest - season, 2)]
export const seasonText = (season: number, latest: number) => TEXT[Math.min(latest - season, 2)]

const rgb = (h: string) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16))
export const mix = (a: string, b: string, t: number) => { const x = rgb(a), y = rgb(b); return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * t)).join(',')})` }
/** Blue below the middle, orange above it. lo, mid and hi are fixed per measure and never fitted to the player. */
export const diverge = (v: number, lo: number, mid: number, hi: number) => {
  const t = v < mid ? Math.max((v - mid) / (mid - lo), -1) : Math.min((v - mid) / (hi - mid), 1)
  return { fill: t < 0 ? mix('#f6f6f8', '#1d4ed8', -t) : mix('#f6f6f8', '#f04e14', t), dark: t < -0.72 }
}

export const pct = (v: number | null | undefined, d = 0) => (v == null ? '–' : `${(v * 100).toFixed(d)}%`)
export const num = (v: number | null | undefined, d = 1, unit = '') => (v == null ? '–' : `${v.toFixed(d)}${unit}`)
export const f3 = (v: number | null | undefined) => (v == null ? '–' : v.toFixed(3).replace(/^0/, ''))
export const change = (a: number | null | undefined, b: number | null | undefined, d: number, unit = '', times = 1) => {
  if (a == null || b == null) return ''
  // The change between the two figures as printed, so the sum on the page always works.
  const v = Number((a * times).toFixed(d)) - Number((b * times).toFixed(d))
  return `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(d)}${unit}`
}
export const MONTH: Record<string, string> = { '03': 'Mar', '04': 'Apr', '05': 'May', '06': 'Jun', '07': 'Jul', '08': 'Aug', '09': 'Sep', '10': 'Oct' }

export const CSS = `
.hv{display:grid;grid-template-columns:minmax(0,1fr);gap:20px;font-family:${SANS};font-variant-numeric:tabular-nums;color:${INK};font-size:14px;line-height:1.5}
.hv section{border:1px solid #e8e8ed;border-radius:6px;background:#fff;padding:20px 22px;min-width:0}
.hv h3{margin:0;font-size:20px;line-height:1.25;font-weight:800;letter-spacing:-.015em}.hv h4{margin:0 0 4px;font-size:14px;font-weight:700}
.hv-head{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px 20px;margin-bottom:14px}
.hv-key{display:flex;flex-wrap:wrap;gap:6px 18px;font-size:14px;font-weight:700}.hv-key span{display:inline-flex;align-items:center;gap:7px}.hv-key i{width:14px;height:14px;border-radius:50%}
.hv-tog{display:flex;flex-wrap:wrap;gap:6px}
.hv-tog button{min-height:44px;padding:0 14px;border:1px solid #d8d8df;border-radius:6px;background:#fff;color:${INK};font:inherit;font-size:13px;font-weight:700;cursor:pointer}
.hv-tog button[aria-pressed=true]{border-color:#1d4ed8;background:#eff6ff;color:#1e40af}
.hv button:focus-visible,.hv svg:focus-visible,.hv summary:focus-visible{outline:2px solid #1d4ed8;outline-offset:2px;border-radius:4px}
.hv svg{display:block;width:100%;height:auto;touch-action:manipulation}.hv svg text{font-family:inherit}
.hv-read{min-height:20px;margin:6px 0 0;font-size:13px;font-weight:600;color:${INK}}.hv-note{margin:10px 0 0;font-size:13px;color:${MUTE}}
.hv-two{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px 32px}
.hv-three{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);gap:18px 26px}.hv-three>div{min-width:0}
.hv-slopes{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:18px 22px;border-top:1px solid #e8e8ed;margin-top:14px;padding-top:16px}
.hv-yr{font-size:16px;font-weight:800}
@media(max-width:760px){.hv section{padding:16px 14px}.hv-two{grid-template-columns:minmax(0,1fr)}
.hv-three{grid-auto-columns:82%;overflow-x:auto;scroll-snap-type:x mandatory;padding-bottom:6px}.hv-three>div{scroll-snap-align:start;order:var(--o)}.hv-three.one{grid-auto-columns:100%}
.hv-slopes{grid-template-columns:repeat(2,minmax(0,1fr))}}
`

/* ------------------------------------------------------------------ one chart: measured width, one tab stop, a line of numbers underneath */
export type Marks = { on: number | null; at: (i: number) => { onPointerEnter: () => void; onClick: () => void } }
export function Chart({ label, height, marks = [], cols = 1, start = 640, max, line = true, children }: {
  label: string; height: number | ((w: number) => number); marks?: string[]; /** marks per row, so up and down arrows work on a grid */ cols?: number
  start?: number; max?: number; line?: boolean; children: (w: number, m: Marks) => ReactNode
}) {
  const box = useRef<HTMLDivElement>(null), [w, setW] = useState(start), [on, setOn] = useState<number | null>(null), id = useId()
  useEffect(() => {
    const el = box.current
    if (!el) return
    const ro = new ResizeObserver(() => { if (el.clientWidth) setW(el.clientWidth) })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const h = typeof height === 'function' ? height(w) : height, live = on != null && on < marks.length ? on : null
  const key = (e: KeyboardEvent) => {
    const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: cols, ArrowUp: -cols }[e.key]
    if (e.key === 'Escape') return setOn(null)
    if (!step || !marks.length) return
    e.preventDefault()
    setOn(live == null ? 0 : Math.min(Math.max(live + step, 0), marks.length - 1))
  }
  return (
    <div ref={box} style={{ maxWidth: max }}>
      <svg viewBox={`0 0 ${w} ${h}`} role="img" aria-label={label} aria-describedby={line ? id : undefined} tabIndex={marks.length ? 0 : undefined}
        onKeyDown={key} onFocus={e => { if (e.currentTarget.matches(':focus-visible')) setOn(v => v ?? 0) }} onPointerLeave={e => { if (e.pointerType === 'mouse') setOn(null) }}>
        {children(w, { on: live, at: i => ({ onPointerEnter: () => setOn(i), onClick: () => setOn(i) }) })}
      </svg>
      {line && <p id={id} className="hv-read" aria-live="polite">{live == null ? '' : marks[live]}</p>}
    </div>
  )
}

export const T = ({ x, y, s = 13, w = 600, c = MUTE, a = 'middle', halo, children }: { x: number; y: number; s?: number; w?: number; c?: string; a?: 'start' | 'middle' | 'end'; halo?: boolean; children: ReactNode }) => (
  <text x={x} y={y} fontSize={s} fontWeight={w} fill={c} textAnchor={a} {...(halo ? { paintOrder: 'stroke', stroke: '#fff', strokeWidth: 5, strokeLinejoin: 'round' as const } : {})}>{children}</text>
)

/* ------------------------------------------------------------------ keys and buttons */
export function SeasonKey({ seasons, extra }: { seasons: number[]; extra?: { label: string; color: string }[] }) {
  const latest = Math.max(...seasons)
  return <div className="hv-key">{seasons.map(s => <span key={s}><i style={{ background: seasonColor(s, latest) }} />{s}</span>)}{extra?.map(x => <span key={x.label}><i style={{ background: x.color }} />{x.label}</span>)}</div>
}
export function ChipToggle<K extends string>({ label, options, value, set }: { label: string; options: readonly (readonly [K, string])[]; value: K; set: (k: K) => void }) {
  return <div className="hv-tog" role="group" aria-label={label}>{options.map(([k, l]) => <button key={k} type="button" aria-pressed={k === value} onClick={() => set(k)}>{l}</button>)}</div>
}
export function Scale({ from, to, lo, mid, hi }: { from: string; to: string; lo: string; mid: string; hi: string }) {
  return <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 600 }}><span>{from}</span><svg width={120} height={12} style={{ width: 120, height: 12 }} aria-hidden="true">{Array.from({ length: 24 }, (_, i) => { const t = i / 23; return <rect key={i} x={i * 5} width={5.5} height={12} fill={t < 0.5 ? mix(lo, mid, t * 2) : mix(mid, hi, t * 2 - 1)} /> })}</svg><span>{to}</span></div>
}
/** Three seasons side by side; on a phone they scroll sideways with the current one first. */
export function Seasons<X extends { season: number }>({ rows, children }: { rows: X[]; children: (x: X) => ReactNode }) {
  const latest = Math.max(...rows.map(r => r.season))
  return <div className={`hv-three${rows.length === 1 ? ' one' : ''}`}>{rows.map((r, i) => <div key={r.season} style={{ '--o': rows.length - i } as CSSProperties}><div className="hv-yr" style={{ color: seasonText(r.season, latest) }}>{r.season}</div>{children(r)}</div>)}</div>
}

/* ------------------------------------------------------------------ SeasonSlope */
export function SeasonSlope({ title, points, d, unit = '', times = 1, mlb, range }: {
  title: string; points: { season: number; v: number | null }[]; d: number; unit?: string; /** 100 for a share */ times?: number; mlb?: number | null
  /** The league's 10th to 90th percentile. It sets the step size, so one hitter's small change is never drawn bigger than another's. */
  range: number | null
}) {
  const latest = Math.max(...points.map(p => p.season)), real = points.filter((p): p is { season: number; v: number } => p.v != null), one = points.length === 1
  // A unit that is a word goes in the title, so three values fit side by side on a phone.
  const word = unit.startsWith(' '), show = (v: number) => `${(v * times).toFixed(d)}${word ? '' : unit}`
  const dots = [...real.map(p => ({ k: String(p.season), v: p.v, c: seasonColor(p.season, latest) })), ...(one && mlb != null ? [{ k: 'MLB', v: mlb, c: MLB }] : [])]
  const cur = points[points.length - 1], prev = points.find(p => p.season === cur.season - 1)
  const mid = dots.length ? (Math.min(...dots.map(p => p.v)) + Math.max(...dots.map(p => p.v))) / 2 : 0, reach = dots.length ? Math.max(...dots.map(p => p.v)) - mid : 0
  const per = Math.min(range ? 110 / range : Infinity, reach ? 30 / reach : Infinity)
  const y = (v: number) => 66 - (v - mid) * (Number.isFinite(per) ? per : 0)
  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}><span style={{ fontWeight: 700 }}>{title}{word ? `,${unit}` : ''}</span><span style={{ color: MUTE }}>{prev ? change(cur.v, prev.v, d, times === 100 ? ' pts' : unit, times) : ''}</span></div>
      <Chart label={`${title}${word ? `,${unit}` : ''}: ${points.map(p => `${p.season} ${p.v == null ? 'not measured' : show(p.v)}`).join(', ')}${mlb != null ? `, MLB middle ${show(mlb)}` : ''}`} height={128} start={200} line={false}>
        {w => {
          const cols = one ? 2 : points.length, x = (i: number) => (cols === 1 ? w / 2 : 26 + (i * (w - 52)) / (cols - 1)), at = (k: string) => (k === 'MLB' ? 1 : points.findIndex(p => String(p.season) === k))
          return <>
            {!one && <polyline points={real.map(p => `${x(at(String(p.season)))},${y(p.v)}`).join(' ')} fill="none" stroke="#cfd4de" strokeWidth={3} />}
            {dots.map(p => <g key={p.k}><circle cx={x(at(p.k))} cy={y(p.v)} r={7} fill={p.c} /><T x={x(at(p.k))} y={y(p.v) - 14} s={15} w={800} c={INK}>{show(p.v)}</T></g>)}
            {points.map((p, i) => <g key={p.season}>{p.v == null && <T x={x(i)} y={66}>–</T>}<T x={x(i)} y={122} s={12}>{p.season}</T></g>)}
            {one && mlb != null && <T x={x(1)} y={122} s={12}>MLB</T>}
          </>
        }}
      </Chart>
    </div>
  )
}

/* ------------------------------------------------------------------ ZoneGrid */
export type ZoneMeasure = { key: string; label: string; min: number; n: (b: ZoneBox) => number; v: (b: ZoneBox, all: ZoneBox[]) => number; text: (v: number) => string; scale: [number, number, number]; unit: string }
export function ZoneGrid({ boxes, m, title }: { boxes: ZoneBox[]; m: ZoneMeasure; title: string }) {
  const where = (i: number) => { const r = Math.floor(i / 5), c = i % 5; return `${r === 0 ? 'Above the zone' : r === 4 ? 'Below the zone' : ['High', 'Middle', 'Low'][r - 1]}, ${c === 0 ? 'off the plate left' : c === 4 ? 'off the plate right' : ['left', 'center', 'right'][c - 1]}` }
  const cells = boxes.map(b => { const n = m.n(b); return { n, v: n >= m.min ? m.v(b, boxes) : null } })
  return (
    <Chart label={`${title}, catcher's view, 25 boxes`} height={w => Math.round(Math.min(w, 340) * 1.06)} start={260} max={340} cols={5}
      marks={cells.map((c, i) => `${where(i)}: ${c.v == null ? `blank, ${c.n} ${m.unit}` : `${m.label.toLowerCase()} ${m.text(c.v)}, ${c.n} ${m.unit}`}`)}>
      {(w, mk) => {
        const s = (w - 8) / 5, x = (c: number) => 4 + c * s
        return <>
          {cells.map((c, i) => {
            const col = c.v == null ? { fill: '#fafafc', dark: false } : diverge(c.v, ...m.scale), cx = x(i % 5), cy = x(Math.floor(i / 5))
            return <g key={i} {...mk.at(i)}><rect x={cx + 1.5} y={cy + 1.5} width={s - 3} height={s - 3} rx={3} fill={col.fill} stroke={mk.on === i ? INK : 'none'} strokeWidth={2} />
              {c.v != null && <T x={cx + s / 2} y={cy + s / 2 + 5} s={14} w={700} c={col.dark ? '#fff' : INK}>{m.text(c.v)}</T>}</g>
          })}
          <rect x={x(1)} y={x(1)} width={s * 3} height={s * 3} fill="none" stroke={INK} strokeWidth={2.5} pointerEvents="none" />
          <path d={`M${w / 2 - 32} ${w + 1}h64l-6 6l-26 7l-26 -7z`} fill="#fff" stroke="#aeaeb2" strokeWidth={1.5} />
        </>
      }}
    </Chart>
  )
}

/* ------------------------------------------------------------------ Ridge */
export type RidgeRow = { key: string; label: string; sub?: string; bins: Bins; color: string; text?: string; mean: number | null; right?: string; hollow?: boolean }
/** Filled curves in rows on one shared axis. The curve is the share of swings per bin, evened out over its two neighbours; all rows share one height scale. */
export function Ridge({ rows, domain, ticks, tick, line, rightTitle, label, fmt, pad = [92, 92], small = [58, 52], ends }: {
  rows: RidgeRow[]; domain: [number, number]; ticks: number[]; tick: (v: number) => string; line?: number; rightTitle?: string; label: string; fmt: (v: number) => string; pad?: [number, number]; /** side space on a phone */ small?: [number, number]; ends?: [string, string]
}) {
  const curves = rows.map(r => {
    if (!r.bins) return []
    const { lo, w, c } = r.bins, n = c.reduce((a, b) => a + b, 0), g = (i: number) => c[i] ?? 0
    return Array.from({ length: c.length + 4 }, (_, k) => k - 2).map(i => [lo + w * (i + 0.5), (g(i - 1) + 2 * g(i) + g(i + 1)) / 4 / n / w] as [number, number])
  })
  const top = Math.max(...curves.flat().map(p => p[1]), 1e-9), step = rows.length > 4 ? 58 : 84, peak = step * 1.12, base0 = peak + 26
  return (
    <Chart label={`${label}: ${rows.map(r => `${r.label} ${r.mean == null ? 'not measured' : fmt(r.mean)}`).join(', ')}`} height={base0 + (rows.length - 1) * step + (ends ? 52 : 30)} start={860}
      marks={rows.map(r => `${r.label}: average ${r.mean == null ? '–' : fmt(r.mean)}${r.right ? `, ${r.right}${rightTitle ? ` ${rightTitle}` : ''}` : ''}${r.sub ? `, ${r.sub}` : ''}`)}>
      {(w, m) => {
        const [l, rr] = w < 520 ? small : pad
        const x = (v: number) => l + ((Math.min(Math.max(v, domain[0]), domain[1]) - domain[0]) / (domain[1] - domain[0])) * (w - l - rr), end = base0 + (rows.length - 1) * step
        return <>
          {ticks.map(t => <g key={t}><line x1={x(t)} x2={x(t)} y1={24} y2={end} stroke={t === line ? INK : GRID} strokeWidth={t === line ? 2 : 1.5} strokeDasharray={t === line ? '5 5' : undefined} /><T x={x(t)} y={end + 20}>{w < 520 ? t : tick(t)}</T></g>)}
          {rightTitle && <T x={w} y={14} a="end" w={700} c="#4a4a4f">{rightTitle}</T>}
          {rows.map((r, i) => {
            const b = base0 + i * step, pts = curves[i].filter(p => p[0] >= domain[0] && p[0] <= domain[1])
            return <g key={r.key} {...m.at(i)}>
              <rect x={0} y={b - step} width={w} height={step} fill="transparent" />
              {pts.length > 1 && <path d={`M${x(pts[0][0])} ${b}${pts.map(p => `L${x(p[0]).toFixed(1)} ${(b - (p[1] / top) * peak).toFixed(1)}`).join('')}L${x(pts[pts.length - 1][0])} ${b}Z`} fill={r.hollow ? '#fff' : r.color} fillOpacity={r.hollow ? 0.7 : 0.82} stroke={r.hollow ? r.color : m.on === i ? INK : '#fff'} strokeWidth={2} strokeLinejoin="round" />}
              {r.mean != null && <><line x1={x(r.mean)} x2={x(r.mean)} y1={b - 20} y2={b} stroke={INK} strokeWidth={2} />{!r.right && w >= 520 ? null : <T x={x(r.mean)} y={b - 26} s={w < 520 ? 14 : 17} w={800} c={INK} halo>{r.mean.toFixed(1)}</T>}</>}
              <T x={0} y={b - (r.sub ? 14 : 4)} s={w < 520 ? 14 : 17} w={800} c={r.text ?? INK} a="start" halo>{r.label}</T>
              {r.sub && <T x={0} y={b + 2} s={12} a="start" halo>{w < 520 ? r.sub.replace(/ full swings| swings/, '') : r.sub}</T>}
              <T x={w} y={b - 4} s={w < 520 ? 14 : 18} w={800} c={r.text ?? INK} a="end" halo>{r.right ?? (r.mean == null ? '–' : w < 520 ? '' : fmt(r.mean))}</T>
            </g>
          })}
          {ends && <><T x={l} y={end + 42} a="start">{ends[0]}</T><T x={w - rr} y={end + 42} a="end">{ends[1]}</T></>}
        </>
      }}
    </Chart>
  )
}

export const SIDE_OPTIONS = [['L', 'Batting left'], ['R', 'Batting right']] as const satisfies readonly (readonly [Side, string])[]
