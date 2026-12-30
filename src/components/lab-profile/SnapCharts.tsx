'use client'

// src/components/lab-profile/SnapCharts.tsx
//
// The Snapshot's charts (layout D), drawn as plain SVG at the exact size of the space they are given, so text never stretches. Each is a function of width and height.
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { C } from '@/components/team/ui'
import { pitchColor } from '@/lib/lab/pitch-meta'
import { scoutGrade, type LogSummary, type ShapePool } from '@/lib/pitching-lab/dashboard'
import type { MetricDef } from '@/lib/lab-profile/metrics'
import type { Ball, SnapshotLog, SwarmMetric } from '@/lib/lab-profile/data'   // types only

/** Measures its box and draws at that size. Before the browser has measured it (server HTML), it draws at the guess `w0` x `h0`. */
export function Plot({ w0, h0, label, className = '', children }: { w0: number; h0: number; label?: string; className?: string; children: (w: number, h: number) => ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const [s, setS] = useState({ w: w0, h: h0 })
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(() => { const w = Math.floor(el.clientWidth), h = Math.floor(el.clientHeight); if (w > 20 && h > 10) setS(o => (o.w === w && o.h === h ? o : { w, h })) })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return <div ref={ref} className={`el ${className}`}><svg width={s.w} height={s.h} viewBox={`0 0 ${s.w} ${s.h}`} {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}>{children(s.w, s.h)}</svg></div>
}

export function T({ x, y, children, s = 12, w = 600, f = C.mute, a = 'start', halo }: { x: number; y: number; children: ReactNode; s?: number; w?: number; f?: string; a?: 'start' | 'middle' | 'end'; halo?: string }) {
  return <text x={x} y={y} fontSize={s} fontWeight={w} fill={f} textAnchor={a} {...(halo ? { stroke: halo, strokeWidth: 4, strokeLinejoin: 'round' as const, paintOrder: 'stroke' } : {})}>{children}</text>
}
const f3 = (v: number) => (v < 0 ? '-' : '') + Math.abs(v).toFixed(3).replace(/^0/, '')
const p0 = (v: number) => `${Math.round(v * 100)}%`
const mn = (m: string) => (m === 'Mar–Apr' ? 'Apr' : m.slice(0, 3))

/** Ring, text and fill for a percentile (DESIGN_SYSTEM §0.5). */
export const band = (p: number | null): [string, string, string] => (p == null ? [C.stone, C.body, C.sand] : p >= 90 ? [C.orangeText, C.orangeText, C.orangeTint] : p >= 67 ? [C.orange, C.orangeText, C.orangeTint] : p >= 34 ? [C.stone, C.body, C.sand] : p >= 10 ? [C.blue, C.blueText, C.blueTint] : [C.blueText, C.blueText, C.blueTint])

/* ------------------------------------------------------------------ one stat: everyone as dots, him as the numbered circle */
export function Bees({ d, m, scale, dashed, W, H }: { d: SwarmMetric; m: MetricDef; scale: 'pct' | 'grade'; dashed: boolean; W: number; H: number }) {
  const vs = d.vals.filter((v): v is number => v != null)
  if (d.value == null) return <T x={0} y={H / 2 + 4}>Not on this season’s stored leaderboard</T>
  const me = d.value, lo = Math.min(me, ...vs), hi = Math.max(me, ...vs), big = H > 36, r = big ? 1.7 : 1.35, col = r * 2 + 0.4, pad = 15
  const x = (v: number) => { const t = hi > lo ? (v - lo) / (hi - lo) : 0.5; return pad + (m.lowerBetter ? 1 - t : t) * (W - 2 * pad) }
  const bins = new Map<number, number>()
  for (const v of vs) { const q = Math.round(x(v) / col); bins.set(q, (bins.get(q) ?? 0) + 1) }
  const step = Math.min(r * 2 + 0.3, (H - 6) / Math.max(1, ...bins.values()))
  let p = ''
  for (const [q, n] of bins) for (let i = 0; i < n; i++) p += `M${(q * col).toFixed(1)} ${(H / 2 + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * step).toFixed(1)}h0`
  const t = band(m.lowerBetter === null ? null : d.pct), mark = d.pct == null ? '–' : scale === 'grade' && m.lowerBetter !== null && d.share != null ? scoutGrade(d.share).grade : d.pct
  return <>
    {vs.length > 0 && <line x1={x(d.median)} x2={x(d.median)} y1={0} y2={H} stroke={C.mute} />}
    <path d={p} stroke={C.stone} strokeWidth={r * 2} strokeLinecap="round" strokeOpacity={0.75} />
    <circle cx={x(me)} cy={H / 2} r={big ? 14 : 12.5} fill={t[2]} stroke={t[0]} strokeWidth={2.5} strokeDasharray={dashed ? '4 3' : undefined} />
    <T x={x(me)} y={H / 2 + 4.3} a="middle" w={800} f={t[1]} s={big ? 13 : 12}>{mark}</T>
  </>
}

/* ------------------------------------------------------------------ pitchers: how each pitch moves */
export function MovePlot({ L, pool, sel, onPick, W, H }: { L: LogSummary; pool: Record<string, ShapePool>; sel: string; onPick: (c: string) => void; W: number; H: number }) {
  const types = L.types.filter(t => t.ivb != null && t.hb != null)
  const reach = Math.max(24, ...types.map(t => Math.abs(t.hb!) + 3)), up = Math.max(21, ...types.map(t => t.ivb! + 3)), down = Math.min(-17, ...types.map(t => t.ivb! - 3))
  const px = 26, py = 24, s = Math.min((W - px * 2) / (reach * 2), (H - py * 2) / (up - down)), cx = W / 2, cy = py + (H - 2 * py) / 2 + (s * (down + up)) / 2
  const x = (v: number) => cx + v * s, y = (v: number) => cy - v * s
  const range = (lo: number, hi: number) => { const o: number[] = []; for (let v = Math.ceil(lo / 10) * 10; v <= hi; v += 10) o.push(v); return o }
  const xs = range(-(W / 2 - px) / s, (W / 2 - px) / s), ys = range(-(H - py - cy) / s, (cy - py / 2) / s)
  const g = pool[sel]?.range, on = types.find(t => t.code === sel)
  const near = g ? types.some(q => Math.hypot(x(q.hb!) - x(g.mx), y(q.ivb!) - y(g.my)) < 34) : false
  // Labels that would sit on each other are nudged apart, with a line back to the true spot.
  const n = types.map(t => ({ t, x: x(t.hb!), y: y(t.ivb!), ox: x(t.hb!), oy: y(t.ivb!) }))
  for (let i = 0; i < 60; i++) for (const a of n) for (const b of n) if (a !== b) { const dx = a.x - b.x, dy = a.y - b.y, q = Math.hypot(dx, dy) || 1; if (q < 30) { a.x += ((dx || 1) / q) * ((30 - q) / 2); a.y += (dy / q) * ((30 - q) / 2) } }
  return <>
    {xs.map(v => <g key={`x${v}`}><line x1={x(v)} x2={x(v)} y1={8} y2={H - 20} stroke={v ? C.line : C.stone} /><T x={x(v)} y={H - 6} a="middle" s={11}>{v > 0 ? `+${v}` : v}</T></g>)}
    {ys.map(v => <g key={`y${v}`}><line x1={8} x2={W - 8} y1={y(v)} y2={y(v)} stroke={v ? C.line : C.stone} />{v !== 0 && <T x={10} y={y(v) - 4} s={11}>{`${v > 0 ? '+' : ''}${v} in`}</T>}</g>)}
    <T x={cx + 6} y={18}>↑ rises more</T><T x={cx + 6} y={H - 26}>↓ sinks more</T><T x={10} y={cy + 16}>← glove side</T><T x={W - 10} y={cy + 16} a="end">arm side →</T>
    {g && [[2.146, 0.1], [1.177, 0.16]].map(([q, o]) => <ellipse key={q} cx={x(g.mx)} cy={y(g.my)} rx={g.a * q * s} ry={g.b * q * s} transform={`rotate(${-g.ang} ${x(g.mx)} ${y(g.my)})`} fill={pitchColor(sel)} fillOpacity={o} stroke={C.mute} strokeDasharray="3 3" />)}
    {[...types].sort((a, b) => Number(a.code === sel) - Number(b.code === sel)).map(t => <path key={t.code} d={t.pts.slice(0, 180).map(([a, b]) => `M${x(a).toFixed(1)} ${y(b).toFixed(1)}h0`).join('')} stroke={pitchColor(t.code)} strokeWidth={5} strokeLinecap="round" strokeOpacity={t.code === sel ? 0.75 : 0.28} />)}
    {g && on && <T x={x(g.mx)} y={near ? y(g.my) - g.b * 2.146 * s - 6 : y(g.my) + 4} a="middle" s={11} w={700} f={C.body} halo={C.card}>league</T>}
    {n.map(a => { const o = a.t.code === sel; return (
      <g key={a.t.code} onClick={() => onPick(a.t.code)} style={{ cursor: 'pointer' }}>
        {Math.hypot(a.x - a.ox, a.y - a.oy) > 4 && <line x1={a.ox} y1={a.oy} x2={a.x} y2={a.y} stroke={C.ink} />}
        <circle cx={a.x} cy={a.y} r={22} fill="transparent" />
        <circle cx={a.x} cy={a.y} r={o ? 15 : 13} fill={o ? C.orangeTint : C.card} stroke={pitchColor(a.t.code)} strokeWidth={o ? 4 : 3} strokeDasharray={a.t.n < 100 ? '3 2' : undefined} />
        <T x={a.x} y={a.y + 4} a="middle" s={11} w={800} f={C.ink}>{a.t.code}</T>
      </g>) })}
  </>
}

/** One pitch's average speed each month. A hollow dot is a month with under 25 of them. */
export function SpeedLine({ code, by, months, league, W, H }: { code: string; by: { label: string; mph: number; n: number }[]; months: string[]; league: number | null; W: number; H: number }) {
  if (!by.length) return null
  const vs = [...by.map(d => d.mph), ...(league != null ? [league] : [])], lo = Math.min(...vs) - 0.4, hi = Math.max(...vs) + 0.4, col = pitchColor(code)
  const x = (i: number) => 34 + (i * (W - 68)) / Math.max(1, months.length - 1), y = (v: number) => 30 + ((hi - v) / (hi - lo)) * (H - 62)
  const pt = by.map(d => ({ d, x: x(months.indexOf(d.label)), y: y(d.mph) }))
  const clear = (p?: { y: number }) => (p && league != null ? Math.abs(p.y - y(league) - 6) : 0), onLeft = by[0].label !== months[0] || clear(pt[0]) > clear(pt[pt.length - 1])   // the league label goes where the line is further away
  return <>
    {league != null && <line x1={8} x2={W - 8} y1={y(league)} y2={y(league)} stroke={C.mute} strokeDasharray="4 3" />}
    {months.map((m, i) => <T key={m} x={x(i)} y={H - 6} a="middle" s={11}>{mn(m)}</T>)}
    <polyline fill="none" stroke={col} strokeWidth={2.5} points={pt.map(p => `${p.x},${p.y}`).join(' ')} />
    {pt.map(p => <g key={p.d.label}><circle cx={p.x} cy={p.y} r={4.5} fill={p.d.n < 25 ? C.card : col} stroke={p.d.n < 25 ? col : C.ink} strokeWidth={p.d.n < 25 ? 2 : 0.7} /><T x={p.x} y={p.y - 9} a="middle" s={11} w={800} f={C.ink} halo={C.card}>{p.d.mph.toFixed(1)}</T></g>)}
    {league != null && <T x={onLeft ? 8 : W - 8} y={y(league) + 13} a={onLeft ? 'start' : 'end'} s={11} halo={C.card}>{`league ${league.toFixed(1)}`}</T>}
  </>
}

/* ------------------------------------------------------------------ hitters */
export function SprayPlot({ balls, match, W, H }: { balls: Ball[]; match: (b: Ball) => boolean; W: number; H: number }) {
  const s = Math.min((W - 8) / 590, (H - 40) / 455), cx = W / 2, cy = Math.min(H - 14, (H + 470 * s) / 2), x = (v: number) => cx + v * s, y = (v: number) => cy - v * s, e = Math.SQRT1_2 * 430
  // Which side is "pulled" depends on where he bats from; a switch hitter pulls to both, so the shares go in the list only.
  const pulled = balls.filter(b => b.dir === 'pull'), left = pulled.filter(b => b.x < 0).length, side = !pulled.length ? 0 : left === pulled.length ? -1 : left === 0 ? 1 : 0
  const share = (d: Ball['dir']) => p0(balls.filter(b => b.dir === d).length / balls.length)
  const marks: [Ball['dir'], number, string][] = [...(side ? [['pull', side * 31, 'Pulled'], ['oppo', -side * 31, 'Opposite']] as [Ball['dir'], number, string][] : []), ['center', 0, 'Middle']]
  const rank = { out: 0, hit: 1, hr: 2 }, w = (15 * Math.PI) / 180
  return <>
    <path d={`M${x(0)} ${y(0)}L${x(-e)} ${y(e)}M${x(0)} ${y(0)}L${x(e)} ${y(e)}`} stroke={C.stone} />
    <path d={`M${x(0)} ${y(0)}L${x(-63.6)} ${y(63.6)}L${x(0)} ${y(127.3)}L${x(63.6)} ${y(63.6)}Z`} fill={C.sand} stroke={C.lineStrong} />
    {[200, 300, 400].map(r => { const q = r * Math.SQRT1_2; return <g key={r}><path d={`M${x(-q)} ${y(q)}A${r * s} ${r * s} 0 0 1 ${x(q)} ${y(q)}`} fill="none" stroke={C.lineStrong} />{r < 400 && <T x={x(q) + 6} y={y(q) + 13} s={11} halo={C.card}>{`${r} ft`}</T>}</g> })}
    {[-1, 1].map(q => <line key={q} x1={x(q * Math.sin(w) * 130)} y1={y(Math.cos(w) * 130)} x2={x(q * Math.sin(w) * 430)} y2={y(Math.cos(w) * 430)} stroke={C.lineStrong} strokeDasharray="4 4" />)}
    {[...balls].sort((a, b) => rank[a.end] - rank[b.end]).map((b, i) => { const on = match(b), k = rank[b.end]; return <circle key={i} cx={Math.max(8, Math.min(W - 8, x(b.x)))} cy={Math.max(8, y(b.y))} r={[4, 5, 6.5][k]} fill={[C.stone, C.orange, C.orangeText][k]} fillOpacity={on ? [0.6, 0.85, 1][k] : 0.1} stroke={C.card} strokeWidth={on ? 1 : 0} /> })}
    {marks.map(([k, a, l]) => { const q = (a * Math.PI) / 180, R = k === 'center' ? 440 : 447; return <T key={k} x={Math.max(48, Math.min(W - 54, x(Math.sin(q) * R)))} y={y(Math.cos(q) * R) + (k === 'center' ? 0 : -4)} a="middle" s={13} w={800} f={C.ink} halo={C.card}>{`${l} ${share(k)}`}</T> })}
  </>
}

export function ExitHist({ balls, W, H }: { balls: Ball[]; W: number; H: number }) {
  const evs = balls.filter(b => b.ev != null), lo = 45, hi = 120, w = 5, n = (hi - lo) / w, bins = Array.from({ length: n }, () => [0, 0])
  for (const b of evs) { const q = bins[Math.max(0, Math.min(n - 1, Math.floor((b.ev! - lo) / w)))]; q[0]++; if (b.end !== 'out') q[1]++ }
  const mx = Math.max(1, ...bins.map(q => q[0])), x = (v: number) => 8 + ((v - lo) / (hi - lo)) * (W - 16), y = (v: number) => H - 20 - (v / mx) * (H - 46)
  return <>
    {bins.map((q, i) => { const X = x(lo + i * w) + 1, ww = x(lo + (i + 1) * w) - X - 1; return q[0] ? <g key={i}><rect x={X} width={ww} y={y(q[0])} height={H - 20 - y(q[0])} fill={C.stone} /><rect x={X} width={ww} y={y(q[1])} height={H - 20 - y(q[1])} fill={C.orange} /></g> : null })}
    <line x1={8} x2={W - 8} y1={H - 20} y2={H - 20} stroke={C.stone} /><line x1={x(95)} x2={x(95)} y1={16} y2={H - 20} stroke={C.ink} strokeDasharray="3 3" />
    <T x={x(95) - 6} y={15} a="end" s={11} f={C.ink} w={700}>{`${evs.length ? p0(evs.filter(b => b.ev! >= 95).length / evs.length) : '–'} hard-hit (95+) →`}</T>
    {[60, 80, 100, 120].map(v => <T key={v} x={Math.min(x(v), W - 14)} y={H - 5} a="middle" s={11}>{v}</T>)}
  </>
}

const day = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
export function RollLine({ roll, gap, league, W, H }: { roll: number[]; gap: SnapshotLog['gap']; league: number; W: number; H: number }) {
  const n = roll.length, last = 49 + n, lo = Math.min(league, ...roll) - 0.02, hi = Math.max(league, ...roll) + 0.03
  const x = (pa: number) => 10 + ((pa - 50) / Math.max(1, last - 50)) * (W - 24), y = (v: number) => 22 + ((hi - v) / (hi - lo)) * (H - 48)
  const top = roll.indexOf(Math.max(...roll)), end = roll[n - 1], ticks = (last < 350 ? [50, 100, 150, 200, 250, 300] : [50, 150, 250, 350, 450, 550, 650]).filter(q => q < last - 20)
  return <>
    <line x1={8} x2={W - 8} y1={y(league)} y2={y(league)} stroke={C.mute} strokeDasharray="4 3" /><T x={10} y={y(league) + 14} s={11} halo={C.card}>{`league middle ${f3(league)}`}</T>
    <polyline fill="none" stroke={C.orange} strokeWidth={2.5} points={roll.map((v, i) => `${x(i + 50).toFixed(1)},${y(v).toFixed(1)}`).join(' ')} />
    {gap && gap.pa > 50 && gap.pa < last && (() => { const q = x(gap.pa), right = q < W * 0.4; return <><line x1={q} x2={q} y1={8} y2={H - 24} stroke={C.stone} /><T x={right ? q + 6 : q - 6} y={H - 32} a={right ? 'start' : 'end'} s={11} halo={C.card}>{`no games ${day(gap.from)} to ${day(gap.to)}`}</T></> })()}
    {top < n - 12 && <g><circle cx={x(top + 50)} cy={y(roll[top])} r={4.5} fill={C.orange} stroke={C.card} /><T x={Math.max(20, x(top + 50))} y={y(roll[top]) - 9} a="middle" s={13} w={800} f={C.ink} halo={C.card}>{f3(roll[top])}</T></g>}
    <circle cx={x(last)} cy={y(end)} r={4.5} fill={C.orange} stroke={C.card} /><T x={W - 6} y={y(end) + (y(end) > H - 60 ? -10 : 19)} a="end" s={13} w={800} f={C.ink} halo={C.card}>{f3(end)}</T>
    {ticks.map(q => <T key={q} x={x(q)} y={H - 6} a={q === 50 ? 'start' : 'middle'} s={11}>{q === 50 ? '50 PA' : q}</T>)}
  </>
}

export function MonthLines({ months, era, xw, W, H }: { months: SnapshotLog['months']; era: number | null; xw: number | null; W: number; H: number }) {
  const stacked = W < 520, half = stacked ? W : W / 2, hh = stacked ? H / 2 : H
  const one = (X: number, Y: number, k: 'era' | 'xw', label: string, season: number | null, f: (v: number) => string) => {
    const vs = [...months.map(m => m[k]), ...(season != null ? [season] : [])], lo = Math.min(...vs), hi = Math.max(...vs), n = months.length
    const x = (i: number) => (n === 1 ? X + half / 2 : X + 24 + (i * (half - 60)) / (n - 1)), y = (v: number) => Y + 46 + (hi > lo ? (hi - v) / (hi - lo) : 0.5) * (hh - 92)
    return <g key={k}>
      <T x={X} y={Y + 14} s={13} w={800} f={C.ink}>{label}</T>
      {season != null && <><line x1={X} x2={X + half - 24} y1={y(season)} y2={y(season)} stroke={C.mute} strokeDasharray="4 3" /><T x={X + half - 24} y={Y + 14} a="end" s={11}>{`${half < 430 ? '- - ' : 'dashed: '}season ${f(season)}`}</T></>}
      <polyline fill="none" stroke={C.orange} strokeWidth={2.5} points={months.map((m, i) => `${x(i)},${y(m[k])}`).join(' ')} />
      {months.map((m, i) => { const v = m[k], around = ((months[i - 1]?.[k] ?? v) + (months[i + 1]?.[k] ?? v)) / 2; return <g key={m.label}><circle cx={x(i)} cy={y(v)} r={4.5} fill={C.orange} stroke={C.card} /><T x={x(i)} y={y(v) + (around > v ? 20 : -9)} a="middle" w={800} f={C.ink} halo={C.card}>{f(v)}</T><T x={x(i)} y={Y + hh - 8} a="middle" s={11}>{mn(m.label)}</T></g> })}
    </g>
  }
  return <>{one(0, 0, 'era', 'ERA', era, v => v.toFixed(2))}{one(stacked ? 0 : half, stacked ? hh : 0, 'xw', 'xwOBA allowed', xw, f3)}</>
}

/* ------------------------------------------------------------------ actual beside expected, on the league's range */
export function PairBar({ a, e, W }: { a: SwarmMetric; e: SwarmMetric; W: number }) {
  if (a.value == null || e.value == null) return null
  const vs = [...a.vals, ...e.vals, a.value, e.value].filter((v): v is number => v != null), lo = Math.min(...vs), hi = Math.max(...vs), x = (v: number) => 8 + ((v - lo) / (hi - lo || 1)) * (W - 16)
  return <>
    <line x1={0} x2={W} y1={13} y2={13} stroke={C.lineStrong} strokeWidth={2} /><line x1={x(a.median)} x2={x(a.median)} y1={4} y2={22} stroke={C.mute} />
    <line x1={x(a.value)} x2={x(e.value)} y1={13} y2={13} stroke={C.orangeBorder} strokeWidth={5} /><circle cx={x(e.value)} cy={13} r={5.5} fill={C.card} stroke={C.orange} strokeWidth={3} /><circle cx={x(a.value)} cy={13} r={5.5} fill={C.ink} />
  </>
}

/* ------------------------------------------------------------------ everyone on one map */
export type MapPoint = { n: string; x: number; y: number }
export type MapSpec = { pts: MapPoint[]; me: MapPoint; near: MapPoint[]; mx: number; my: number; flipX: boolean; flipY: boolean; xt: number[]; yt: number[]; yf: (v: number) => string; xl: string; yl: string; corners: [string, string, string, string] }
export function LeagueMapPlot({ m, tapped, onTap, W, H }: { m: MapSpec; tapped: MapPoint | null; onTap: (p: MapPoint | null) => void; W: number; H: number }) {
  const l = 44, r = 14, t = 14, b = 38, xs = [...m.pts.map(p => p.x), m.me.x], ys = [...m.pts.map(p => p.y), m.me.y], x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys)
  const x = (v: number) => { const q = (v - x0) / (x1 - x0); return l + 10 + (m.flipX ? 1 - q : q) * (W - l - r - 20) }, y = (v: number) => { const q = (v - y0) / (y1 - y0); return t + 34 + (m.flipY ? q : 1 - q) * (H - t - b - 66) }
  const mx = x(m.mx), my = y(m.my), X = x(m.me.x), Y = y(m.me.y), small = W < 700
  const corner: [number, number, 'start' | 'end', number][] = [[l + 8, t + 18, 'start', 0], [W - r - 8, t + 18, 'end', 1], [l + 8, H - b - 10, 'start', 2], [W - r - 8, H - b - 10, 'end', 3]]
  const tag = (p: MapPoint, px: number, py: number) => py < t + 80 ? <T x={px > W * 0.75 ? px - 15 : px + 15} y={py + 5} a={px > W * 0.75 ? 'end' : 'start'} s={14} w={800} f={C.ink} halo={C.card}>{p.n}</T>
    : <><line x1={px} y1={py - 8} x2={px} y2={py - 34} stroke={C.ink} /><T x={px} y={py - 40} a={px > W * 0.8 ? 'end' : px < W * 0.2 ? 'start' : 'middle'} s={14} w={800} f={C.ink} halo={C.card}>{p.n}</T></>
  const click = (e: React.MouseEvent<SVGRectElement>) => {
    const box = e.currentTarget.ownerSVGElement!.getBoundingClientRect(), cx = e.clientX - box.left, cy = e.clientY - box.top
    let hit: MapPoint | null = null, best = 22
    for (const p of m.pts) { const d = Math.hypot(x(p.x) - cx, y(p.y) - cy); if (d < best) { best = d; hit = p } }
    onTap(hit)
  }
  return <>
    <rect x={mx} y={t} width={Math.max(0, W - r - mx)} height={Math.max(0, my - t)} fill={C.orangeTint} /><rect x={l} y={my} width={Math.max(0, mx - l)} height={Math.max(0, H - b - my)} fill={C.blueTint} /><rect x={l} y={t} width={W - l - r} height={H - t - b} fill="none" stroke={C.lineStrong} />
    <line x1={mx} x2={mx} y1={t} y2={H - b} stroke={C.stone} /><line x1={l} x2={W - r} y1={my} y2={my} stroke={C.stone} />
    {m.xt.filter(v => v > x0 && v < x1).map(v => <T key={`x${v}`} x={x(v)} y={H - b + 16} a="middle">{p0(v)}</T>)}{m.yt.filter(v => v > y0 && v < y1).map(v => <T key={`y${v}`} x={l - 6} y={y(v) + 4} a="end">{m.yf(v)}</T>)}
    <T x={W - r} y={H - 5} a="end" w={700} f={C.body}>{m.xl}</T>{W >= 520 && <T x={l} y={H - 5} w={700} f={C.body}>{m.yl}</T>}
    <path d={m.pts.map(p => `M${x(p.x).toFixed(1)} ${y(p.y).toFixed(1)}h0`).join('')} stroke={C.stone} strokeOpacity={0.55} strokeWidth={W < 520 ? 6 : 9} strokeLinecap="round" />
    {corner.filter(c => !small || c[3] === 1 || c[3] === 2).map(([cx, cy, a, i]) => <T key={i} x={cx} y={cy} a={a} s={W < 520 ? 11 : 13} w={800} f={i === 1 ? C.orangeText : i === 2 ? C.blueText : C.body} halo={i === 1 ? C.orangeTint : i === 2 ? C.blueTint : C.card}>{m.corners[i]}</T>)}
    {m.near.map(p => <circle key={p.n} cx={x(p.x)} cy={y(p.y)} r={6} fill={C.ink} stroke={C.card} strokeWidth={1.5} />)}
    <circle cx={X} cy={Y} r={9} fill={C.orange} stroke={C.card} strokeWidth={2.5} />
    {tapped ? <><circle cx={x(tapped.x)} cy={y(tapped.y)} r={7} fill={C.card} stroke={C.ink} strokeWidth={3} />{tag(tapped, x(tapped.x), y(tapped.y))}</> : tag(m.me, X, Y)}
    <rect x={l} y={t} width={W - l - r} height={H - t - b} fill="transparent" onClick={click} />
  </>
}
