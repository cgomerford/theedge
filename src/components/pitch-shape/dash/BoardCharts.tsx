'use client'

// src/components/pitch-shape/dash/BoardCharts.tsx
//
// Pitch Shape Lab dashboard (v4): the charts that sit on top of the league sub-pages (George, 2026-12-10: "make sure all of the sub pages have visualisations"). One scatter, drawn
// from the board the server already read (results.ts BoardRow), so nothing is fetched here: dots are HTML spans placed by percent (crisp at any width), reference lines an SVG
// underneath. Tap or hover a dot for its numbers; the card under the chart has a button to open his story, so nothing depends on hover. Describes what happened; no forecast.
import { useMemo, useState } from 'react'
import { C, percentileBand } from '@/components/team/ui'
import type { Board, BoardRow } from '@/lib/pitch-shape/results'
import { MATCHED_LEVEL_RUNS } from '@/lib/pitch-shape/results-math'
import { Face } from './storyKit'

export type Pt = {
  id: number; x: number; y: number
  /** dot fill; hollow dots (thin samples) use it as the ring */
  fill: string; r?: number; hollow?: boolean
  name: string; team: string
  /** the lines shown in the tap card */
  lines: string[]
}

type Ref = { kind: 'diag'; band?: number; label?: string } | { kind: 'x' | 'y'; at: number; label: string }

const nice = (lo: number, hi: number, n = 5) => {
  const span = hi - lo || 1, step0 = span / n, mag = 10 ** Math.floor(Math.log10(step0))
  const step = [1, 2, 2.5, 5, 10].map(m => m * mag).find(s => s >= step0) ?? step0
  const out: number[] = []
  for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) out.push(Math.round(v / step) * step)
  return out
}

export function Scatter({ pts, xLabel, yLabel, fmtX, fmtY, refs = [], labelIds = [], onOpen, flipY = false, square = false, caption, corner }: {
  pts: Pt[]; xLabel: string; yLabel: string; fmtX: (v: number) => string; fmtY: (v: number) => string
  refs?: Ref[]; labelIds?: number[]; onOpen: (id: number) => void
  /** draw the y axis upside down (ERA: lower is better, so better sits at the top) */
  flipY?: boolean
  /** same scale on both axes (the diagonal then means "equal") */
  square?: boolean
  caption: string
  /** small plain-text notes pinned in the four corners, e.g. which quadrant means what */
  corner?: { tl?: string; tr?: string; bl?: string; br?: string }
}) {
  const [tip, setTip] = useState<number | null>(null)
  const dom = useMemo(() => {
    if (!pts.length) return null
    let x0 = Math.min(...pts.map(p => p.x)), x1 = Math.max(...pts.map(p => p.x)), y0 = Math.min(...pts.map(p => p.y)), y1 = Math.max(...pts.map(p => p.y))
    for (const r of refs) { if (r.kind === 'x') { x0 = Math.min(x0, r.at); x1 = Math.max(x1, r.at) } if (r.kind === 'y') { y0 = Math.min(y0, r.at); y1 = Math.max(y1, r.at) } }
    if (square) { const lo = Math.min(x0, y0), hi = Math.max(x1, y1); x0 = y0 = lo; x1 = y1 = hi }
    const px = (x1 - x0) * 0.06 || 1, py = (y1 - y0) * 0.06 || 1
    return { x0: x0 - px, x1: x1 + px, y0: y0 - py, y1: y1 + py }
  }, [pts, refs, square])
  if (!dom || !pts.length) return <p style={{ fontSize: 13, color: C.body, margin: 0 }}>Nobody on this board has both numbers yet. Nothing is estimated in their place.</p>
  const X = (v: number) => ((v - dom.x0) / (dom.x1 - dom.x0)) * 100
  const Y = (v: number) => (flipY ? (v - dom.y0) / (dom.y1 - dom.y0) : 1 - (v - dom.y0) / (dom.y1 - dom.y0)) * 100
  const xt = nice(dom.x0, dom.x1), yt = nice(dom.y0, dom.y1)
  const sel = tip != null ? pts.find(p => p.id === tip) ?? null : null
  const labelled = new Set(labelIds)
  // the mini card sits beside the dot, flipped left near the right edge and above near the bottom, so it never leaves the plot
  const cardPos = sel ? { left: X(sel.x), top: Y(sel.y), flipX: X(sel.x) > 60, flipY: Y(sel.y) > 55 } : null
  return (
    <figure className="bc-fig" style={{ margin: 0 }} onMouseLeave={() => setTip(null)}>
      <div className="bc-wrap">
        <div className="bc-ylab">{yLabel}</div>
        <div className="bc-plot" role="img" aria-label={caption}>
          {yt.map(t => <span key={`y${t}`} className="bc-yt" style={{ top: `${Y(t)}%` }}>{fmtY(t)}</span>)}
          {xt.map(t => <span key={`x${t}`} className="bc-xt" style={{ left: `${X(t)}%` }}>{fmtX(t)}</span>)}
          <svg className="bc-svg" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
            {yt.map(t => <line key={`gy${t}`} x1={0} x2={100} y1={Y(t)} y2={Y(t)} stroke={C.line} strokeWidth={1} vectorEffect="non-scaling-stroke" />)}
            {xt.map(t => <line key={`gx${t}`} y1={0} y2={100} x1={X(t)} x2={X(t)} stroke={C.line} strokeWidth={1} vectorEffect="non-scaling-stroke" />)}
            {refs.map((r, i) => {
              if (r.kind === 'diag') {
                const lo = Math.max(dom.x0, dom.y0), hi = Math.min(dom.x1, dom.y1), b = r.band ?? 0
                return <g key={i}>
                  {b > 0 && <polygon points={`${X(lo)},${Y(lo + b)} ${X(hi)},${Y(hi + b)} ${X(hi)},${Y(hi - b)} ${X(lo)},${Y(lo - b)}`} fill={C.sand} />}
                  <line x1={X(lo)} y1={Y(lo)} x2={X(hi)} y2={Y(hi)} stroke={C.stone} strokeWidth={1.5} strokeDasharray="5 4" vectorEffect="non-scaling-stroke" />
                </g>
              }
              return r.kind === 'x'
                ? <line key={i} x1={X(r.at)} x2={X(r.at)} y1={0} y2={100} stroke={C.stone} strokeWidth={1.5} strokeDasharray="5 4" vectorEffect="non-scaling-stroke" />
                : <line key={i} y1={Y(r.at)} y2={Y(r.at)} x1={0} x2={100} stroke={C.stone} strokeWidth={1.5} strokeDasharray="5 4" vectorEffect="non-scaling-stroke" />
            })}
          </svg>
          {refs.map((r, i) => r.kind === 'x' ? <span key={`rl${i}`} className="bc-ref" style={{ left: `${X(r.at)}%`, top: 2 }}>{r.label}</span>
            : r.kind === 'y' ? <span key={`rl${i}`} className="bc-ref" style={{ top: `${Y(r.at)}%`, right: 4 }}>{r.label}</span> : null)}
          {corner?.tl && <span className="bc-corner" style={{ left: 6, top: 4 }}>{corner.tl}</span>}
          {corner?.tr && <span className="bc-corner" style={{ right: 6, top: 4, textAlign: 'right' }}>{corner.tr}</span>}
          {corner?.bl && <span className="bc-corner" style={{ left: 6, bottom: 4 }}>{corner.bl}</span>}
          {corner?.br && <span className="bc-corner" style={{ right: 6, bottom: 4, textAlign: 'right' }}>{corner.br}</span>}
          {pts.map(p => {
            const d = p.r ?? 8
            return <button key={p.id} type="button" className={`bc-dot${tip === p.id ? ' on' : ''}`} aria-label={`${p.name}: ${p.lines.join(', ')}`}
              onClick={() => setTip(t => (t === p.id ? null : p.id))} onMouseEnter={() => setTip(p.id)} onFocus={() => setTip(p.id)}
              style={{ left: `${X(p.x)}%`, top: `${Y(p.y)}%`, width: d, height: d, background: p.hollow ? C.card : p.fill, borderColor: p.hollow ? p.fill : C.card }} />
          })}
          {pts.filter(p => labelled.has(p.id) && p.id !== tip).map(p => <span key={`l${p.id}`} className={`bc-lab${X(p.x) > 75 ? ' left' : ''}`} style={{ left: `${X(p.x)}%`, top: `${Y(p.y)}%` }}>{p.name.split(' ').slice(-1)[0]}</span>)}
          {sel && cardPos && (
            <div className="bc-mini" role="dialog" aria-label={`${sel.name}`} onMouseEnter={() => setTip(sel.id)}
              style={{ left: `${cardPos.left}%`, top: `${cardPos.top}%`, transform: `translate(${cardPos.flipX ? 'calc(-100% - 12px)' : '12px'}, ${cardPos.flipY ? 'calc(-100% + 8px)' : '-8px'})` }}>
              <Face id={sel.id} name={sel.name} team={sel.team} size={36} />
              <div className="bc-lines">{sel.lines.map((l, i) => <span key={i}>{l}</span>)}</div>
              <button type="button" className="bc-open" onClick={() => onOpen(sel.id)}>Open his story →</button>
            </div>
          )}
        </div>
      </div>
      <div className="bc-xlab">{xLabel}</div>
      <details className="bc-cap"><summary>How to read this</summary>{caption}</details>
    </figure>
  )
}

// ---- the four league charts ----------------------------------------------------------------------------------------------------------------------------------------------

const f2 = (v: number) => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(2)
const era = (v: number) => v.toFixed(2)
const ownSaved = (r: BoardRow) => (r.small ? r.ownRaw.saved : r.own.saved)
/** the label set: the n furthest from the reference on each side */
const extremes = (pts: Pt[], key: (p: Pt) => number, n = 4) => { const s = [...pts].sort((a, b) => key(a) - key(b)); return [...s.slice(0, n), ...s.slice(-n)].map(p => p.id) }

/** Leaderboard: his runs saved per 100 against what league pitches with his shape saved. On the dashed line his results matched his shape; the shaded band is the ±0.4 "about level" zone. */
export function LeaderboardChart({ board, lc, onOpen }: { board: Board; lc: string; onOpen: (id: number) => void }) {
  const pts: Pt[] = board.rows.flatMap(r => {
    const own = ownSaved(r), shape = r.shape.saved
    if (own == null || shape == null || r.gap == null) return []
    // colour is the board's verdict on the sample-weighted gap, so a big raw gap on a thin sample stays grey, exactly as in the table
    const fill = r.verdict === 'ahead' ? C.good : r.verdict === 'behind' ? C.bad : C.stone
    return [{ id: r.pitcherId, x: shape, y: own, fill, hollow: r.small, name: r.name, team: r.teamAbbr, lines: [`His runs saved ${f2(own)} per 100`, `His shape’s ${f2(shape)}`, `Raw gap ${f2(own - shape)}`, `Weighted gap ${f2(r.gap)}`, `${r.pitches.toLocaleString()} pitches${r.small ? ' · small sample' : ''}`] }]
  })
  const weighted = new Map(board.rows.map(r => [r.pitcherId, r.gap ?? 0]))
  return <Scatter pts={pts} square refs={[{ kind: 'diag' }]} labelIds={extremes(pts, p => weighted.get(p.id) ?? 0)} onOpen={onOpen}
    xLabel={`What league ${lc}s with his shape saved, runs per 100 →`} yLabel={`His own runs saved per 100 →`} fmtX={f2} fmtY={f2}
    corner={{ tl: 'Above the line: his results ran ahead of his shape', br: 'Below: his results trailed his shape' }}
    caption={`${pts.length} pitchers. Dashed line: his results equal what pitches with his shape, speed and arm angle produced. Colour is the gap after weighting by his sample (R = n / (n + M)), so a thin sample far from the line can stay grey: green more than ${MATCHED_LEVEL_RUNS} runs per 100 ahead, red more than that behind, grey about level; hollow dots are small samples. The four furthest each way after weighting are named. His results are this season (${board.season}).`} />
}

/** Pitchers: every pitcher's average shape on the movement plot, coloured by Shape Score (orange high, blue low) and sized by how many he threw. */
export function MovementChart({ board, lc, onOpen }: { board: Board; lc: string; onOpen: (id: number) => void }) {
  const maxN = Math.max(1, ...board.rows.map(r => r.pitches))
  const pts: Pt[] = board.rows.map(r => ({
    id: r.pitcherId, x: r.hb, y: r.ivb, fill: r.score != null ? percentileBand(r.score).bar : C.faint, hollow: r.pitches < 300, r: 6 + 10 * Math.sqrt(r.pitches / maxN), name: r.name, team: r.teamAbbr,
    lines: [`Ride ${r.ivb.toFixed(1)} in, run ${r.hb.toFixed(1)} in`, r.velo != null ? `${r.velo.toFixed(1)} mph` : '', r.score != null ? `Shape Score ${r.score}` : 'No Shape Score', `${r.pitches.toLocaleString()} pitches`].filter(Boolean),
  }))
  const top = [...board.rows].filter(r => r.score != null).sort((a, b) => (b.score as number) - (a.score as number)).slice(0, 6).map(r => r.pitcherId)
  return <Scatter pts={pts} refs={[]} labelIds={top} onOpen={onOpen}
    xLabel="Run, inches (arm side →)" yLabel="Ride, inches →" fmtX={v => v.toFixed(0)} fmtY={v => v.toFixed(0)}
    caption={`${pts.length} pitchers’ average ${lc}. Colour is the Shape Score (1 to 99, orange high, blue low, from the runs league pitches with that shape saved); bigger dots threw more; a hollow ring is a thin sample (under 300 pitches), so treat it with care. The six highest scores are named.`} />
}

/** Behind their shape: Shape Score against ERA (upside down, so lower ERA sits higher). Top right: a shape that has done well for the league, with a high ERA. */
export function BehindChart({ board, lc, onOpen }: { board: Board; lc: string; onOpen: (id: number) => void }) {
  const pts: Pt[] = board.rows.flatMap(r => {
    const e = r.stats?.era, ip = r.stats?.ip ?? 0
    if (r.score == null || e == null) return []
    return [{ id: r.pitcherId, x: r.score, y: e, fill: percentileBand(r.score).bar, hollow: ip < 20, name: r.name, team: r.teamAbbr,
      lines: [`Shape Score ${r.score}`, `ERA ${era(e)}${r.stats?.xera != null ? ` · xERA ${era(r.stats.xera)}` : ''}`, `${ip.toFixed(1)} innings${ip < 20 ? ' · small sample' : ''}`] }]
  })
  const eras = pts.map(p => p.y).sort((a, b) => a - b), med = eras.length ? eras[Math.floor(eras.length / 2)] : 4
  const behind = pts.filter(p => p.x >= 67 && p.y > med).sort((a, b) => b.y - a.y).slice(0, 8).map(p => p.id)
  return <Scatter pts={pts} flipY refs={[{ kind: 'x', at: 67, label: 'Score 67' }, { kind: 'y', at: med, label: `Median ERA ${era(med)}` }]} labelIds={behind} onOpen={onOpen}
    xLabel="Shape Score of his average shape (1 to 99) →" yLabel="Season ERA (lower is higher up) →" fmtX={v => v.toFixed(0)} fmtY={era}
    corner={{ br: 'Strong shape, ERA above the median: results behind the shape', tr: 'Strong shape, ERA below the median' }}
    caption={`${pts.length} pitchers with an ERA. Lines: Shape Score 67 (the top third of ${lc} shapes) and the median ERA of these pitchers. The bottom-right corner holds the pitchers whose ERA trailed a strong shape; the eight with the highest ERA there are named. Hollow dots: under 20 innings. ERA covers every pitch he threw, not just the ${lc}.`} />
}

/** Fantasy: ERA against xERA. Above the line his ERA ran higher than the contact he allowed; below it, lower. */
export function FantasyChart({ board, onOpen }: { board: Board; onOpen: (id: number) => void }) {
  const pts: Pt[] = board.rows.flatMap(r => {
    const e = r.stats?.era, x = r.stats?.xera
    if (e == null || x == null) return []
    const thin = (r.stats?.xeraPa ?? 999) < 100 || (r.stats?.ip ?? 0) < 20
    return [{ id: r.pitcherId, x, y: e, fill: e - x > 0.5 ? C.bad : e - x < -0.5 ? C.good : C.stone, hollow: thin, name: r.name, team: r.teamAbbr,
      lines: [`ERA ${era(e)}`, `xERA ${era(x)}`, `${(r.stats?.ip ?? 0).toFixed(1)} innings${r.owned != null ? ` · rostered ${r.owned.toFixed(0)}%` : ''}${thin ? ' · small sample' : ''}`] }]
  })
  return <Scatter pts={pts} square refs={[{ kind: 'diag', band: 0.5 }]} labelIds={extremes(pts, p => p.y - p.x)} onOpen={onOpen}
    xLabel="xERA (from the contact he allowed) →" yLabel="ERA →" fmtX={era} fmtY={era}
    corner={{ tl: 'Above the line: ERA higher than his xERA', br: 'Below: ERA lower than his xERA' }}
    caption={`${pts.length} pitchers with both. Dashed line: ERA equals xERA; shaded band: within half a run. Red: ERA more than 0.50 above xERA; green: more than 0.50 below. Hollow dots: under 20 innings or 100 plate appearances behind the xERA. Season to date; what happened, not what comes next.`} />
}

export const BOARD_CHART_CSS = `
.bc-wrap{display:grid;grid-template-columns:16px 1fr;gap:4px}
.bc-ylab{writing-mode:vertical-rl;transform:rotate(180deg);font-size:11px;font-weight:600;color:${C.mute};text-align:center}
.bc-plot{position:relative;height:clamp(240px,26vw,320px);margin:0 0 20px 34px;border-left:1px solid ${C.lineStrong};border-bottom:1px solid ${C.lineStrong}}
.bc-svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
.bc-yt{position:absolute;right:calc(100% + 6px);transform:translateY(-50%);font-size:11px;color:${C.mute};font-variant-numeric:tabular-nums;white-space:nowrap}
.bc-xt{position:absolute;top:calc(100% + 4px);transform:translateX(-50%);font-size:11px;color:${C.mute};font-variant-numeric:tabular-nums}
.bc-ref{position:absolute;font-size:11px;font-weight:700;color:${C.body};background:${C.card};padding:0 4px;transform:translate(4px,-50%);white-space:nowrap}
.bc-corner{position:absolute;max-width:40%;font-size:11px;font-weight:600;color:${C.mute};line-height:1.3;pointer-events:none}
.bc-dot{position:absolute;transform:translate(-50%,-50%);border-radius:50%;border:1.5px solid;padding:0;cursor:pointer;opacity:.9}
.bc-dot:hover,.bc-dot.on{outline:2px solid ${C.ink};outline-offset:1px;z-index:3;opacity:1}
.bc-lab{position:absolute;transform:translate(7px,-50%);font-size:11px;font-weight:700;color:${C.ink};background:rgba(255,255,255,.85);padding:0 3px;border-radius:3px;pointer-events:none;white-space:nowrap;z-index:2}
.bc-lab.left{transform:translate(calc(-100% - 7px),-50%)}
.bc-xlab{font-size:11px;font-weight:600;color:${C.mute};text-align:center;margin-left:54px}
.bc-mini{position:absolute;z-index:6;width:230px;background:${C.card};border:1px solid ${C.lineStrong};border-radius:6px;padding:10px 12px;display:grid;gap:6px;font-size:12px;color:${C.ink};pointer-events:auto}
.bc-mini .st-face b{font-size:13px;display:block}.bc-mini .st-face small{display:flex;align-items:center;gap:4px;color:${C.mute};font-size:11px}
.bc-lines{display:grid;gap:2px;color:${C.body};font-variant-numeric:tabular-nums}
.bc-open{min-height:32px;padding:0 10px;border-radius:6px;border:1px solid ${C.orangeBorder};background:${C.orangeTint};color:${C.orangeText};font-weight:700;font-size:12px;cursor:pointer;font-family:inherit;justify-self:start}
.bc-cap{margin-top:6px;font-size:12px;line-height:1.5;color:${C.mute};max-width:1000px}
.bc-cap summary{cursor:pointer;font-weight:700;color:${C.body};min-height:28px;display:flex;align-items:center}
.bc-chartcard{background:${C.card};border:1px solid ${C.line};border-radius:6px;padding:12px 16px;margin:0 0 16px}
.bc-chartcard h3{margin:0;font-size:15px;font-weight:700;color:${C.ink};display:inline}
.bc-chartcard .bc-q{margin:0 0 8px;font-size:13px;color:${C.body};display:inline;margin-left:8px}
.bc-chartcard .bc-head{margin:0 0 10px}
.bc-headrow{display:flex;justify-content:space-between;align-items:center;gap:12px}
.psd-classic .bc-chartcard{border:0;border-bottom:1px solid ${C.line};border-radius:0;padding:0 0 12px;margin:0 0 16px;position:sticky;left:0}
@media(max-width:600px){.bc-plot{height:260px;margin-left:30px}.bc-corner{display:none}.bc-dot{min-width:12px;min-height:12px}.bc-mini{width:min(220px,80vw);left:50% !important;transform:translate(-50%,14px) !important}.bc-chartcard .bc-q{display:block;margin-left:0}}
`
