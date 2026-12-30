'use client'

// src/components/bullpen/charts.tsx
//
// Bullpen Lab chart kit (George, 2026-12-10: "full of data visualisations not text and tables… same premise of pitch shape dashboard").
// The panel frame (title, the question, the chart, a one-line tip, "How to read this", "Show the numbers", source), the two-column panel grid
// (a half panel left without a partner takes the full row, so no card sits next to blank space) and small hand-drawn marks shared by the tabs:
// sparkline, ranked bars, the 30-club rank strip, the reliever x date heat calendar. Hand SVG/HTML or Recharts only; colours from C only.
// Every mark that holds a number carries data-tip, read by ChartTips (src/components/league-landscape/interactive.tsx) on hover and on tap.

import { Children, cloneElement, isValidElement, useEffect, useRef, useState, type ReactElement, type ReactNode } from 'react'
import { C, percentileBand } from '@/components/team/ui'
import { dayNum, ip, lastName, marginTxt, ord, PR_NAME, sum, type Game, type Node } from './model'

/* ------------------------------------------------------------------ frame */

export type PanelProps = {
  title: string; kicker?: string; q?: ReactNode; tip?: ReactNode; how?: string[]; numbers?: ReactNode; src?: ReactNode
  head?: ReactNode; wide?: boolean; children: ReactNode
}
export function Panel({ title, kicker, q, tip, how, numbers, src, head, wide, children }: PanelProps) {
  return (
    <section className={`bp-card bp-panel${wide ? ' bp-wide' : ''}`}>
      {kicker && <div className="bp-kicker">{kicker}</div>}
      <div className="bp-ph"><h2>{title}</h2>{head}</div>
      {q && <p className="bp-pq">{q}</p>}
      <div className="bp-pbody">{children}</div>
      {tip && <p className="bp-tip">{tip}</p>}
      {how && how.length > 0 && <details className="bp-read"><summary>How to read this</summary><ul>{how.map(h => <li key={h}>{h}</li>)}</ul></details>}
      {numbers && <details className="bp-read"><summary>Show the numbers</summary><div className="bp-tscroll">{numbers}</div></details>}
      {src && <p className="bp-foot" style={{ marginTop: 8 }}>{src}</p>}
    </section>
  )
}

/** Two half panels a row; a run of halves with an odd count gives its last one the full row. */
export function Grid({ children }: { children: ReactNode }) {
  const kids = Children.toArray(children).filter(isValidElement) as ReactElement<{ wide?: boolean }>[]
  const out: { el: ReactElement<{ wide?: boolean }>; wide: boolean }[] = []
  let run: ReactElement<{ wide?: boolean }>[] = []
  const flush = () => { run.forEach((el, i) => out.push({ el, wide: run.length % 2 === 1 && i === run.length - 1 })); run = [] }
  for (const el of kids) { if (el.props.wide) { flush(); out.push({ el, wide: true }) } else run.push(el) }
  flush()
  return <div className="bp-panels">{out.map(({ el, wide }) => cloneElement(el, { wide }))}</div>
}

export function Key({ items }: { items: [color: string, label: string, kind?: 'dot' | 'ring' | 'line' | 'dash'][] }) {
  return (
    <div className="bp-ckey">
      {items.map(([c, l, k]) => (
        <span key={l}>
          {k === 'ring' ? <i className="bp-kdot" style={{ background: C.card, border: `2px solid ${c}`, borderRadius: 6 }} />
            : k === 'line' ? <i className="bp-kline" style={{ borderTopColor: c }} />
              : k === 'dash' ? <i className="bp-kline" style={{ borderTopColor: c, borderTopStyle: 'dashed' }} />
                : <i className="bp-kdot" style={{ background: c, borderRadius: k === 'dot' ? 6 : 2 }} />}
          {l}
        </span>
      ))}
    </div>
  )
}

/** Container width, for charts drawn in plain pixels (so text never scales with the viewBox). */
export function useWidth<T extends HTMLElement>(): [React.RefObject<T | null>, number] {
  const ref = useRef<T>(null)
  const [w, setW] = useState(0)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(e => setW(Math.round(e[0].contentRect.width)))
    ro.observe(el)
    setW(Math.round(el.getBoundingClientRect().width))   // eslint-disable-line react-hooks/set-state-in-effect -- first measure after mount
    return () => ro.disconnect()
  }, [])
  return [ref, w]
}

/* ------------------------------------------------------------------ colour */

/** One-hue sequential scale (cream to orange) for counts; 0 = the empty fill. */
export const heat = (t: number) => (t <= 0 ? C.sand : `color-mix(in srgb, ${C.orange} ${Math.round(14 + 78 * Math.min(1, t))}%, ${C.card})`)
/** Fixed categorical order for named series (pitchers): colours follow the entity, never its rank. "Others" is always stone. */
export const SERIES = [C.orange, C.blue, C.yellow] as const
export const OTHERS = C.stone

/* ------------------------------------------------------------------ marks */

export function Spark({ values, label }: { values: (number | null)[]; label: string }) {
  const pts = values.map((v, i) => [i, v] as const).filter((p): p is readonly [number, number] => p[1] != null && Number.isFinite(p[1]))
  if (pts.length < 2) return <span className="bp-spark" />
  const lo = Math.min(...pts.map(p => p[1])), hi = Math.max(...pts.map(p => p[1])), W = 120, H = 28
  const X = (i: number) => 3 + (i / Math.max(1, values.length - 1)) * (W - 6)
  const Y = (v: number) => H - 4 - (hi === lo ? 0.5 : (v - lo) / (hi - lo)) * (H - 8)
  const d = pts.map((p, k) => `${k ? 'L' : 'M'}${X(p[0]).toFixed(1)},${Y(p[1]).toFixed(1)}`).join('')
  const last = pts[pts.length - 1]
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="bp-spark" role="img" aria-label={label}>
      <path d={d} style={{ fill: 'none', stroke: C.orange }} strokeWidth={1.5} strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={X(last[0])} cy={Y(last[1])} r={2.5} style={{ fill: C.orangeText }} />
    </svg>
  )
}

export type BarPart = { v: number; color: string; tip?: string; label?: string }
export type BarRow = { key: string | number; label: ReactNode; text: string; tip: string; parts: BarPart[]; thin?: boolean; onClick?: () => void; bold?: boolean }
/** Horizontal bars (stacked when a row has several parts), scaled to the largest row unless max is given. */
export function HBars({ rows, max, pct100 }: { rows: BarRow[]; max?: number; pct100?: boolean }) {
  const top = max ?? Math.max(1, ...rows.map(r => sum(r.parts, p => p.v)))
  return (
    <div className="bp-hbars">
      {rows.map(r => {
        const tot = sum(r.parts, p => p.v)
        return (
          <div key={r.key} className={`bp-hbar${r.thin ? ' bp-thinrow' : ''}`}>
            {r.onClick ? <button className="bp-hl" onClick={r.onClick} style={r.bold ? { fontWeight: 800 } : undefined}>{r.label}</button> : <span className="bp-hl" style={r.bold ? { fontWeight: 800 } : undefined}>{r.label}</span>}
            <span className="bp-htrack" data-tip={r.tip}>
              {r.parts.map((p, i) => p.v > 0 && (
                <span key={i} className="bp-hseg" data-tip={p.tip ?? r.tip}
                  style={{ width: `${(p.v / (pct100 ? tot || 1 : top)) * 100}%`, background: p.color }}>{p.label && <em>{p.label}</em>}</span>
              ))}
            </span>
            <span className="bp-hv num">{r.text}{r.thin && <span className="bp-thin">thin</span>}</span>
          </div>
        )
      })}
    </div>
  )
}

export type RankRow = {
  key: string; label: string; sub: string; better: 'high' | 'low'; fmt: (v: number) => string
  pts: { id: number; abbrev: string; v: number; n: string }[]; me: number
}
/** Each count, every club as a small dot along one line (better to the right), this club large in its percentile colour. */
export function RankStrip({ rows }: { rows: RankRow[] }) {
  return (
    <div className="bp-rank">
      {rows.map(r => {
        const vs = r.pts.map(p => p.v), lo = Math.min(...vs), hi = Math.max(...vs)
        const X = (v: number) => { const t = hi === lo ? 0.5 : (v - lo) / (hi - lo); return 3 + (r.better === 'high' ? t : 1 - t) * 94 }
        const order = [...r.pts].sort((a, b) => (r.better === 'high' ? b.v - a.v : a.v - b.v))
        const rank = order.findIndex(p => p.id === r.me) + 1, N = r.pts.length
        const me = r.pts.find(p => p.id === r.me)
        const tone = percentileBand(N > 1 && rank ? Math.round(((N - rank) / (N - 1)) * 99) : 50)
        const mid = order[Math.floor((N - 1) / 2)]
        return (
          <div key={r.key} className="bp-rrow">
            <div className="bp-rl"><b>{r.label}</b><span>{r.sub}</span></div>
            <div className="bp-rtrack">
              {mid && <span className="bp-rmid" style={{ left: `${X(mid.v)}%` }} />}
              {r.pts.filter(p => p.id !== r.me).map(p => (
                <i key={p.id} style={{ left: `${X(p.v)}%` }} data-tip={`${p.abbrev}: ${r.fmt(p.v)}\n${p.n}`} />
              ))}
              {me && <b style={{ left: `${X(me.v)}%`, background: tone.bar }} data-tip={`${me.abbrev}: ${r.fmt(me.v)}\n${ord(rank)} of ${N} · ${me.n}`}>{me.abbrev}</b>}
            </div>
            <div className="bp-rv"><b className="num" style={{ color: tone.fg }}>{me ? r.fmt(me.v) : '–'}</b><span className="num">{rank ? `${ord(rank)} of ${N}` : 'no data'}</span></div>
          </div>
        )
      })}
      <div className="bp-raxis"><span>← worse</span><span>| MLB middle club</span><span>better →</span></div>
    </div>
  )
}

/* ------------------------------------------------------------------ the heat calendar */

export const CAL_MAX = 35
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const dateOf = (n: number) => new Date(n * 86_400_000).toISOString().slice(0, 10)

/** Reliever x day: each cell one day, shaded by the pitches he threw (a doubleheader sums). Off days (no club game) are left blank. */
export function WorkCalendar({ games, byId, ids, from, to, mark, onSelect }: {
  games: Game[]; byId: Map<number, Node>; ids: number[]; from: string; to: string; mark?: string; onSelect: (id: number) => void
}) {
  const [ref, w] = useWidth<HTMLDivElement>()
  const d0 = dayNum(from), d1 = dayNum(to), days = Math.max(1, d1 - d0 + 1)
  const gameDays = new Set(games.map(g => dayNum(g.date)))
  const cell = new Map<string, { p: number; n: number; known: boolean; lines: string[] }>()
  for (const g of games) {
    const d = dayNum(g.date)
    if (d < d0 || d > d1) continue
    for (const a of g.p) {
      if (a.gs) continue
      const k = `${a.id}|${d}`, c = cell.get(k) ?? { p: 0, n: 0, known: true, lines: [] }
      c.p += a.pitches ?? 0; c.n++; if (a.pitches == null) c.known = false
      c.lines.push(`v ${g.opp}: ${a.pitches ?? '?'} pitches · ${ip(a.outs)} IP · ${a.r} R · in ${ord(a.inn)}, ${marginTxt(a.margin)}${a.pr != null ? ` · ${PR_NAME[a.pr]} pressure` : ''}`)
      cell.set(k, c)
    }
  }
  const max = CAL_MAX   // a fixed scale, so a typical 15-pitch outing reads clearly and 35+ is the darkest
  const narrow = w > 0 && w < 600
  const L = narrow ? 92 : 132, top = 18, rh = 18
  const cw = Math.max(5, Math.min(52, Math.floor(((w || 900) - L - 4) / days)))
  const W = L + days * cw + 4, H = top + ids.length * rh + 4
  const months: { x: number; t: string }[] = []
  for (let d = d0; d <= d1; d++) { const s = dateOf(d); if (d === d0 || s.endsWith('-01')) months.push({ x: L + (d - d0) * cw, t: cw >= 14 ? `${MON[Number(s.slice(5, 7)) - 1]} ${Number(s.slice(8))}` : MON[Number(s.slice(5, 7)) - 1] }) }
  if (cw >= 14) for (let d = d0 + 7; d <= d1; d += 7) months.push({ x: L + (d - d0) * cw, t: `${MON[Number(dateOf(d).slice(5, 7)) - 1]} ${Number(dateOf(d).slice(8))}` })
  return (
    <div ref={ref} className="bp-scroll">
      {ids.length === 0 ? <p className="bp-foot">No relief outings in this window.</p> : (
        <svg width={W} height={H} className="bp-svg" role="img" aria-label="Pitches thrown by each reliever, day by day">
          {months.map(m => <text key={`${m.x}${m.t}`} x={m.x} y={11} fontSize={10} fontWeight={700} style={{ fill: C.mute }}>{m.t}</text>)}
          {ids.map((id, r) => {
            const y = top + r * rh, n = byId.get(id)
            return (
              <g key={id}>
                <text x={0} y={y + 12} fontSize={11} fontWeight={700} style={{ fill: C.ink, cursor: 'pointer' }} onClick={() => onSelect(id)}>
                  {narrow ? lastName(n?.name ?? String(id)) : (n?.name ?? id)}
                </text>
                {Array.from({ length: days }, (_, i) => {
                  const d = d0 + i, c = cell.get(`${id}|${d}`)
                  if (!c && !gameDays.has(d)) return null
                  return <rect key={i} x={L + i * cw} y={y + 1} width={Math.max(1, cw - 1)} height={rh - 3} rx={1.5}
                    style={{ fill: c ? (c.known ? heat(Math.max(0.12, c.p / max)) : C.stone) : C.sand }}
                    data-tip={c ? `${n?.name ?? id} · ${dateOf(d)}\n${c.lines.join('\n')}` : undefined} />
                })}
              </g>
            )
          })}
          {mark && dayNum(mark) >= d0 && dayNum(mark) <= d1 && (
            <line x1={L + (dayNum(mark) - d0 + 1) * cw - 0.5} x2={L + (dayNum(mark) - d0 + 1) * cw - 0.5} y1={top - 4} y2={H} style={{ stroke: C.orangeText }} strokeWidth={1.5} strokeDasharray="3 2" />
          )}
        </svg>
      )}
    </div>
  )
}

export function HeatScale({ max, unit }: { max: number; unit: string }) {
  return (
    <div className="bp-ckey">
      <span><i className="bp-kdot" style={{ background: C.sand }} />Club game, did not pitch</span>
      <span style={{ gap: 2 }}>{[0.1, 0.35, 0.6, 0.85, 1].map(t => <i key={t} className="bp-kdot" style={{ background: heat(t), marginRight: 0 }} />)}<span style={{ marginLeft: 6 }}>1 to {max}+ {unit}</span></span>
      <span><i className="bp-kdot" style={{ background: C.stone }} />Pitched, count missing</span>
    </div>
  )
}

/* ------------------------------------------------------------------ CSS */

export const CHART_CSS = `
.bp-panels { display: grid; grid-template-columns: minmax(0,1fr); gap: 16px; }
.bp-panel { padding: 16px; min-width: 0; display: flex; flex-direction: column; }
.bp-ph { display: flex; gap: 12px; align-items: baseline; justify-content: space-between; flex-wrap: wrap; }
.bp-ph h2 { margin: 0; font-size: 18px; font-weight: 800; letter-spacing: -.01em; }
.bp-pq { font-size: 13px; color: ${C.body}; margin: 4px 0 12px; max-width: 1000px; }
.bp-pbody { min-width: 0; }
.bp-tip { font-size: 12px; color: ${C.mute}; margin: 8px 0 0; line-height: 1.5; }
.bp-tip b { color: ${C.ink}; }
.bp-read { margin-top: 8px; border-top: 1px solid ${C.line}; }
.bp-read summary { cursor: pointer; font-size: 12px; font-weight: 800; color: ${C.orangeText}; min-height: 44px; display: flex; align-items: center; }
.bp-read ul { margin: 0 0 4px; padding-left: 16px; font-size: 12px; color: ${C.body}; line-height: 1.6; }
.bp-svg { display: block; font-variant-numeric: tabular-nums; }
.bp-svg text { font-family: inherit; }
.bp-ckey { display: flex; flex-wrap: wrap; gap: 8px 16px; font-size: 12px; color: ${C.body}; font-weight: 600; margin: 0 0 8px; }
.bp-ckey > span { display: inline-flex; align-items: center; }
.bp-kdot { display: inline-block; width: 12px; height: 12px; margin-right: 6px; box-sizing: border-box; flex: none; }
.bp-kline { display: inline-block; width: 18px; height: 0; border-top: 2px solid; margin-right: 6px; }
.bp-spark { display: block; width: 100%; height: 28px; margin-top: 4px; }
.bp-hbars { display: flex; flex-direction: column; gap: 4px; }
.bp-hbar { display: grid; grid-template-columns: 132px minmax(0,1fr) 150px; gap: 8px; align-items: center; min-height: 28px; }
.bp-hl { font: inherit; font-size: 12px; font-weight: 700; color: ${C.ink}; background: none; border: none; padding: 0; text-align: left; cursor: pointer; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-height: 28px; }
span.bp-hl { cursor: default; display: flex; align-items: center; }
.bp-htrack { display: flex; gap: 2px; height: 14px; background: ${C.sand}; border-radius: 2px; overflow: hidden; }
.bp-hseg { display: flex; align-items: center; height: 100%; min-width: 2px; overflow: hidden; }
.bp-hseg:first-child { border-radius: 2px 0 0 2px; }
.bp-hseg em { font-style: normal; font-size: 10px; font-weight: 800; color: ${C.ink}; padding-left: 4px; white-space: nowrap; }
.bp-hv { font-size: 11px; font-weight: 600; color: ${C.body}; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.bp-thinrow .bp-htrack, .bp-thinrow .bp-hl { opacity: .5; }
.bp-thin { font-size: 9px; font-weight: 800; color: ${C.faint}; border: 1px solid ${C.line}; border-radius: 4px; padding: 0 4px; margin-left: 4px; text-transform: uppercase; letter-spacing: .06em; }
.bp-rank { display: flex; flex-direction: column; gap: 4px; }
.bp-rrow { display: grid; grid-template-columns: 200px minmax(0,1fr) 92px; gap: 12px; align-items: center; min-height: 44px; border-bottom: 1px solid ${C.line}; }
.bp-rl b { display: block; font-size: 13px; }
.bp-rl span { font-size: 10px; color: ${C.faint}; }
.bp-rtrack { position: relative; height: 28px; }
.bp-rtrack::before { content: ''; position: absolute; left: 0; right: 0; top: 13px; height: 2px; background: ${C.line}; border-radius: 1px; }
.bp-rtrack i { position: absolute; top: 9px; width: 10px; height: 10px; margin-left: -5px; border-radius: 5px; background: ${C.stone}; opacity: .55; border: 1px solid ${C.card}; box-sizing: border-box; }
.bp-rtrack b { position: absolute; top: 1px; min-width: 34px; height: 26px; margin-left: -17px; border-radius: 6px; color: ${C.card}; font-size: 10px; font-weight: 800; display: flex; align-items: center; justify-content: center; border: 2px solid ${C.card}; box-sizing: border-box; z-index: 2; }
.bp-rmid { position: absolute; top: 5px; width: 2px; height: 18px; margin-left: -1px; background: ${C.mute}; }
.bp-rv { text-align: right; }
.bp-rv b { display: block; font-size: 16px; font-weight: 800; }
.bp-rv span { font-size: 11px; color: ${C.mute}; font-weight: 600; }
.bp-raxis { display: grid; grid-template-columns: 200px 1fr 1fr 1fr 92px; font-size: 10px; color: ${C.faint}; font-weight: 700; padding-top: 4px; }
.bp-raxis span:nth-child(1) { grid-column: 2; } .bp-raxis span:nth-child(2) { text-align: center; } .bp-raxis span:nth-child(3) { text-align: right; }
.bp-kgrid { display: grid; grid-template-columns: repeat(5, minmax(0,1fr)); gap: 12px; margin-bottom: 16px; }
.bp-k { background: ${C.card}; border: 1px solid ${C.line}; border-radius: 6px; padding: 12px; min-width: 0; }
.bp-k .l { font-size: 10px; font-weight: 800; letter-spacing: .08em; text-transform: uppercase; color: ${C.mute}; }
.bp-k .v { font-size: 26px; font-weight: 800; line-height: 1.15; display: flex; align-items: baseline; gap: 8px; flex-wrap: wrap; }
.bp-k .v small { font-size: 11px; font-weight: 800; padding: 1px 6px; border-radius: 6px; }
.bp-k .s { font-size: 11px; color: ${C.faint}; }
.bp-butter { display: grid; grid-template-columns: minmax(0,1fr) 120px minmax(0,1fr); gap: 4px 8px; align-items: center; }
.bp-butter .bp-bh { font-size: 10px; font-weight: 800; letter-spacing: .08em; text-transform: uppercase; color: ${C.mute}; }
.bp-bt { display: flex; align-items: center; gap: 6px; min-height: 28px; }
.bp-bt.l { flex-direction: row-reverse; }
.bp-bt span.bar { height: 14px; border-radius: 2px; min-width: 2px; }
.bp-bt em { font-style: normal; font-size: 11px; color: ${C.body}; white-space: nowrap; }
.bp-bn { font: inherit; font-size: 12px; font-weight: 700; background: none; border: none; color: ${C.ink}; text-align: center; cursor: pointer; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-height: 28px; padding: 0; }
.bp-bo { display: grid; grid-template-columns: 64px repeat(3, minmax(0,1fr)); gap: 4px; align-items: stretch; }
.bp-bo .h { font-size: 10px; font-weight: 800; letter-spacing: .08em; text-transform: uppercase; color: ${C.mute}; text-align: center; }
.bp-bo .rl { display: flex; align-items: center; gap: 6px; font-size: 11px; font-weight: 700; color: ${C.body}; }
.bp-bo .c { border-radius: 4px; min-height: 36px; display: flex; flex-direction: column; align-items: center; justify-content: center; font-size: 13px; font-weight: 800; color: ${C.ink}; }
.bp-bo .c small { font-size: 10px; font-weight: 600; color: ${C.body}; }
.bp-z { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 12px; }
.bp-zm { border: 1px solid ${C.line}; border-radius: 6px; padding: 8px; text-align: center; }
.bp-zm.thinbox { opacity: .5; }
.bp-zm h4 { margin: 0 0 4px; font-size: 12px; font-weight: 800; }
.bp-zm p { margin: 4px 0 0; font-size: 11px; color: ${C.body}; }
.bp-zgrid { display: grid; grid-template-columns: repeat(5, 1fr); grid-template-rows: repeat(5, 22px); gap: 2px; max-width: 150px; margin: 0 auto; }
.bp-zgrid span { border-radius: 2px; font-size: 9px; font-weight: 800; display: flex; align-items: center; justify-content: center; color: ${C.ink}; }
.bp-zgrid span.in { outline: 1px solid ${C.ink}; outline-offset: -1px; }
.bp-dumb { display: flex; flex-direction: column; gap: 2px; }
.bp-drow { display: grid; grid-template-columns: 132px minmax(0,1fr) 96px; gap: 8px; align-items: center; min-height: 30px; }
.bp-dtrack { position: relative; height: 22px; }
.bp-dtrack::before { content: ''; position: absolute; left: 0; right: 0; top: 10px; height: 1px; background: ${C.line}; }
.bp-dtrack .seg { position: absolute; top: 9px; height: 3px; background: ${C.lineStrong}; border-radius: 2px; }
.bp-dtrack .dot { position: absolute; top: 4px; width: 14px; height: 14px; margin-left: -7px; border-radius: 7px; box-sizing: border-box; border: 2px solid ${C.card}; }
.bp-dtrack .dot.hollow { background: ${C.card} !important; }
.bp-dtrack .zero { position: absolute; top: 0; bottom: 0; width: 1px; background: ${C.mute}; }
.bp-daxis { position: relative; height: 16px; }
.bp-daxis em { position: absolute; font-style: normal; font-size: 10px; color: ${C.mute}; transform: translateX(-50%); white-space: nowrap; }
.bp-ribbon { display: flex; gap: 2px; min-height: 52px; }
.bp-ribbon > div { border-radius: 4px; padding: 4px 6px; min-width: 0; overflow: hidden; display: flex; flex-direction: column; justify-content: center; }
.bp-ribbon b { font-size: 12px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.bp-ribbon small { font-size: 10px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.bp-bullets { display: grid; grid-template-columns: repeat(3, minmax(0,1fr)); gap: 16px; }
.bp-bullet { border: 1px solid ${C.line}; border-top: 4px solid; border-radius: 6px; padding: 12px; }
.bp-bullet .l { font-size: 12px; font-weight: 700; color: ${C.mute}; }
.bp-bullet .v { font-size: 26px; font-weight: 800; }
.bp-btrack { position: relative; height: 26px; margin: 8px 0 2px; }
.bp-btrack::before { content: ''; position: absolute; left: 0; right: 0; top: 11px; height: 4px; background: ${C.sand}; border-radius: 2px; }
.bp-btrack .m { position: absolute; top: 2px; width: 2px; height: 22px; margin-left: -1px; background: ${C.ink}; }
.bp-btrack .me { position: absolute; top: 6px; width: 14px; height: 14px; margin-left: -7px; border-radius: 7px; border: 2px solid ${C.card}; box-sizing: border-box; }
.bp-baxis { display: flex; justify-content: space-between; font-size: 10px; color: ${C.faint}; }
.bp-hand { margin-top: 12px; border-top: 1px solid ${C.line}; padding-top: 8px; }
.bp-hand-g { display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 8px 24px; }
.bp-rk4 { display: grid; grid-template-columns: repeat(4, minmax(0,1fr)); gap: 16px; }
.bp-rkcol { min-width: 0; }
.bp-rkrow { display: grid; grid-template-columns: 34px minmax(0,1fr) 48px; gap: 6px; align-items: center; height: 15px; font-size: 10px; cursor: pointer; }
.bp-rkrow .ab { font-weight: 700; color: ${C.mute}; }
.bp-rkrow .v { text-align: right; color: ${C.body}; }
.bp-rkrow .tr { position: relative; height: 9px; }
.bp-rkrow .tr i { position: absolute; top: 0; height: 9px; }
.bp-rkrow .tr i.b { border-radius: 2px; }
.bp-rkrow .tr i.z { width: 1px; background: ${C.mute}; top: -3px; height: 15px; }
.bp-rkrow.on { height: 20px; }
.bp-rkrow.on .ab, .bp-rkrow.on .v { color: ${C.ink}; font-weight: 800; font-size: 11px; }
.bp-rkrow.on .tr i.b { height: 13px; top: -2px; }
.bp-pick { margin-top: 12px; border: 1px solid ${C.line}; border-left: 4px solid ${C.orange}; border-radius: 6px; padding: 12px; font-size: 13px; }
@media (min-width: 1200px) { .bp-panels { grid-template-columns: repeat(2, minmax(0,1fr)); } .bp-wide { grid-column: 1 / -1; } }
@media (max-width: 1300px) { .bp-kgrid { grid-template-columns: repeat(3, minmax(0,1fr)); } .bp-rk4 { grid-template-columns: repeat(2, minmax(0,1fr)); } }
@media (max-width: 900px) {
  .bp-kgrid { grid-template-columns: repeat(2, minmax(0,1fr)); }
  .bp-kgrid > :last-child:nth-child(odd) { grid-column: 1 / -1; }
  .bp-ribbon { overflow-x: auto; } .bp-ribbon > div { min-width: 72px !important; flex-shrink: 0; }
  .bp-bullets { grid-template-columns: minmax(0,1fr); }
  .bp-rk4 { grid-template-columns: minmax(0,1fr); }
  .bp-rkrow { height: 22px; } .bp-rkrow.on { height: 26px; }
  .bp-hbar { grid-template-columns: 96px minmax(0,1fr) 96px; }
  .bp-hl, .bp-bn { min-height: 44px; }
  .bp-rrow { grid-template-columns: minmax(0,1fr) 84px; grid-template-areas: 'l v' 't t'; padding: 4px 0; }
  .bp-rl { grid-area: l; } .bp-rv { grid-area: v; } .bp-rtrack { grid-area: t; }
  .bp-raxis { grid-template-columns: 1fr 1fr 1fr; } .bp-raxis span:nth-child(1) { grid-column: 1; }
  .bp-drow { grid-template-columns: 92px minmax(0,1fr) 72px; }
  .bp-butter { grid-template-columns: minmax(0,1fr) 84px minmax(0,1fr); }
  .bp-bt em { font-size: 10px; }
}
`
