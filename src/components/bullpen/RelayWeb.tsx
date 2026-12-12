'use client'

// src/components/bullpen/RelayWeb.tsx
//
// The Bullpen Lab's relay web (approved mockup v3, George 2026-12-10). One square per pitcher, placed left to right by the inning he usually
// came in (starters in a column on the left); one line per handoff (A handed the ball to B), width = times, colour = the inning band most of
// those handoffs fell in. With a pitcher chosen, the SAME look draws only the games he pitched in, every hop; everyone else disappears.
// On phones a chosen pitcher's chain becomes a stacked list (the web is too wide to read at 390px).
// George, 2026-12-10: every line carries its handoff count and how those games ended for the club ("16 · 11–5" with a small won/lost bar),
// and the chains run on to two end points on the right, "Club won" and "Club lost" (a line from each game's last pitcher, width = games).
// With a pitcher chosen (a starter especially), his own handoffs are the first read: always drawn, whatever the 3+ setting, at full strength
// and on top, and listed beside the web ("Handed the ball to", "Took over from"); the later hops in his games stay, fainter.

import { useMemo } from 'react'
import { C } from '@/components/team/ui'
import { HBars } from './charts'
import { buildEdges, domIdx, lastName, ord, PR_NAME, type Edge, type Game, type Node } from './model'

const BAND_COL = [C.stone, C.ink, C.orange]
const PR_COL = [C.stone, C.blue, C.bad]
const W = 1240, H = 640, TOP = 56, BOT = 600
const X_STOPS: [number, number][] = [[2, 190], [5, 300], [6, 380], [7, 520], [8, 880], [9, 985], [10, 1055]]

function xOf(inn: number): number {
  if (inn <= X_STOPS[0][0]) return X_STOPS[0][1]
  for (let i = 1; i < X_STOPS.length; i++) {
    const [a, pa] = X_STOPS[i - 1], [b, pb] = X_STOPS[i]
    if (inn <= b) return pa + (inn - a) / (b - a) * (pb - pa)
  }
  return X_STOPS[X_STOPS.length - 1][1]
}
const size = (n: Node) => 8 + Math.sqrt(n.apps) * 2.4

/** Fixed positions from the whole season, so a chosen pitcher's chain keeps everyone where they were. */
function layout(nodes: Node[]): Map<number, { x: number; y: number }> {
  const pos = new Map<number, { x: number; y: number }>()
  const sps = nodes.filter(n => n.sp).sort((a, b) => b.gs - a.gs)
  sps.forEach((n, i) => pos.set(n.id, { x: 70, y: TOP + 30 + i * ((BOT - TOP - 40) / Math.max(1, sps.length - 1)) }))
  const midY = (TOP + BOT) / 2, placed: { x: number; y: number }[] = []
  for (const n of nodes.filter(n => !n.sp).sort((a, b) => b.apps - a.apps)) {
    const x = xOf(n.inn)
    let best: { x: number; y: number } | null = null
    for (let k = 0; k < 40 && !best; k++) {
      const y = midY + Math.ceil(k / 2) * 30 * (k % 2 ? -1 : 1)
      if (y < TOP + 10 || y > BOT - 10) continue
      if (placed.every(p => Math.abs(p.x - x) > 96 || Math.abs(p.y - y) > 58)) best = { x, y }
    }
    best = best ?? { x, y: midY }
    pos.set(n.id, best); placed.push(best)
  }
  return pos
}

export default function RelayWeb({ club, nodes, edges, games, selected, minN, onSelect, onEdge }: {
  club: string; nodes: Node[]; edges: Edge[]; games: Game[]; selected: number | null; minN: number
  onSelect: (id: number | null) => void; onEdge: (e: Edge) => void
}) {
  const byId = useMemo(() => new Map(nodes.map(n => [n.id, n])), [nodes])
  const pos = useMemo(() => layout(nodes), [nodes])
  // chosen pitcher: the handoffs from the games he pitched in only
  const gs = useMemo(() => (selected == null ? games : games.filter(g => g.p.some(a => a.id === selected))), [games, selected])
  const src = useMemo(() => (selected == null ? edges : buildEdges(gs)), [edges, gs, selected])
  const direct = (e: Edge) => selected != null && (e.a === selected || e.b === selected)
  // The 3+ / All setting applies to every line, his own included (George, 2026-12-10); his own are drawn last, so they sit on top.
  // The ranked lists under the web still name every handoff, so nothing is lost.
  const shown = src.filter(e => e.n >= minN).sort((a, b) => Number(direct(a)) - Number(direct(b)) || a.n - b.n)
  // How each game ended, from its last pitcher.
  const ends = useMemo(() => {
    const m = new Map<number, { w: number; l: number }>()
    for (const g of gs) { const last = g.p[g.p.length - 1]; if (!last) continue; const v = m.get(last.id) ?? { w: 0, l: 0 }; if (g.won) v.w++; else v.l++; m.set(last.id, v) }
    return m
  }, [gs])
  const onIds = selected == null ? null : new Set([selected, ...shown.flatMap(e => [e.a, e.b])])
  // Outcome lines start only from a square that is drawn, and follow the same 3+ / All setting.
  const endLines = [...ends.entries()].flatMap(([id, v]) => ([[id, 1, v.w], [id, 0, v.l]] as [number, 0 | 1, number][]))
    .filter(([id, , n]) => n > 0 && n >= minN && pos.has(id) && (!onIds || onIds.has(id)))
  const won = gs.filter(g => g.won).length, lost = gs.length - won
  const OUT = [{ y: BOT - 150, label: `${club} lost`, n: lost, col: C.bad }, { y: TOP + 150, label: `${club} won`, n: won, col: C.good }]
  const OX = 1180

  // Label placement: along the curve, the first spot that clears every square and every label already placed.
  const boxes: { x: number; y: number; w: number; h: number }[] = []
  for (const n of nodes) { if (onIds && !onIds.has(n.id)) continue; const p = pos.get(n.id); if (!p) continue; const s = size(n); boxes.push({ x: p.x - s / 2 - 4, y: p.y - s / 2 - 4, w: s + 8, h: s + 22 }) }
  OUT.forEach(o => boxes.push({ x: OX - 50, y: o.y - 18, w: 100, h: 36 }))
  // A label that cannot find a clear spot is left off rather than overlap (its line still reads in full on tap).
  const place = (S: [number, number], Q: [number, number], T: [number, number], w: number): [number, number] | null => {
    const at = (t: number): [number, number] => [(1 - t) ** 2 * S[0] + 2 * (1 - t) * t * Q[0] + t * t * T[0], (1 - t) ** 2 * S[1] + 2 * (1 - t) * t * Q[1] + t * t * T[1]]
    const hit = (x: number, y: number) => boxes.some(b => x + w / 2 > b.x && x - w / 2 < b.x + b.w && y + 9 > b.y && y - 9 < b.y + b.h)
    for (const t of [0.5, 0.42, 0.58, 0.34, 0.66, 0.26, 0.74, 0.2, 0.8]) for (const off of [0, 7, -7]) {
      const [x, y0] = at(t), y = y0 + off
      if (!hit(x, y)) { boxes.push({ x: x - w / 2, y: y - 9, w, h: 18 }); return [x, y] }
    }
    return null
  }
  const curve = (pa: { x: number; y: number }, pb: { x: number; y: number }, ra: number, rb: number) => {
    const dx = pb.x - pa.x, dy = pb.y - pa.y, len = Math.hypot(dx, dy) || 1
    const S: [number, number] = [pa.x + dx / len * ra, pa.y + dy / len * ra], T: [number, number] = [pb.x - dx / len * rb, pb.y - dy / len * rb]
    const bow = dx >= 0 ? 0.18 : 0.45
    const Q: [number, number] = [(S[0] + T[0]) / 2 - dy * bow, (S[1] + T[1]) / 2 + dx * bow]
    return { S, Q, T, d: `M${S[0]},${S[1]} Q${Q[0]},${Q[1]} ${T[0]},${T[1]}` }
  }
  // Labels are placed strongest first (his own handoffs, then the most-used), so the important ones get the clear spots.
  const labelAt = new Map<string, [number, number] | null>()
  const drawn = shown.map(e => {
    const A = byId.get(e.a), B = byId.get(e.b), pa = pos.get(e.a), pb = pos.get(e.b)
    if (!A || !B || !pa || !pb) return null
    return { e, A, B, ...curve(pa, pb, size(A) / 2, size(B) / 2 + 4) }
  }).filter(Boolean) as { e: Edge; A: Node; B: Node; S: [number, number]; Q: [number, number]; T: [number, number]; d: string }[]
  const endDrawn = endLines.map(([id, w, n]) => {
    const p = pos.get(id)!, o = OUT[w], nd = byId.get(id)
    return { id, w, n, nd, ...curve(p, { x: OX - 46, y: o.y }, nd ? size(nd) / 2 : 6, 4) }
  })
  ;[...drawn].sort((a, b) => Number(direct(b.e)) - Number(direct(a.e)) || b.e.n - a.e.n).forEach(x => {
    labelAt.set(`${x.e.a}>${x.e.b}`, place(x.S, x.Q, x.T, 38))
  })
  ;[...endDrawn].filter(x => x.n >= 2).sort((a, b) => b.n - a.n).forEach(x => labelAt.set(`end${x.id}|${x.w}`, place(x.S, x.Q, x.T, 22)))
  const hidden = [...labelAt.values()].filter(v => v == null).length

  const Label = ({ k, e, strong, faint }: { k: string; e: Edge; strong: boolean; faint: boolean }) => {
    const at = labelAt.get(k)
    if (!at) return null
    const txt = `${e.n}×`, bw = 26
    return (
      <g transform={`translate(${at[0]},${at[1]})`} opacity={faint ? 0.55 : 1} style={{ pointerEvents: 'none' }}>
        <text y={-1} textAnchor="middle" fontSize={strong ? 12.5 : 11} fontWeight={800} className="bp-lbl" style={{ fill: C.ink }}>{txt}</text>
        <rect x={-bw / 2 - 1} y={3} width={bw + 2} height={5} rx={1.5} style={{ fill: C.card }} />
        <rect x={-bw / 2} y={4} width={bw * e.w / Math.max(1, e.n)} height={3} style={{ fill: C.good }} />
        <rect x={-bw / 2 + bw * e.w / Math.max(1, e.n)} y={4} width={bw * e.l / Math.max(1, e.n)} height={3} style={{ fill: C.bad }} />
      </g>
    )
  }

  return (
    <>
      <div className={`bp-scroll ${selected != null ? 'bp-has-chain' : ''}`}>
        <svg viewBox={`0 0 ${W} ${H}`} className="bp-web" role="img" aria-label="Pitching handoffs" onClick={() => onSelect(null)}>
          <defs>
            {[...BAND_COL, C.good, C.bad].map((c, i) => (
              <marker key={i} id={`bp-ar${i}`} viewBox="0 0 10 10" refX={9} refY={5} markerWidth={9} markerHeight={9} markerUnits="userSpaceOnUse" orient="auto">
                <path d="M0,0 L10,5 L0,10 z" style={{ fill: c }} />
              </marker>
            ))}
          </defs>
          <text x={70} y={24} textAnchor="middle" fontSize={11} fontWeight={800} letterSpacing=".1em" style={{ fill: C.mute }}>STARTERS</text>
          <text x={OX} y={24} textAnchor="middle" fontSize={11} fontWeight={800} letterSpacing=".1em" style={{ fill: C.mute }}>HOW IT ENDED</text>
          {[3, 4, 5, 6, 7, 8, 9, 10].map(i => (
            <g key={i}>
              <line x1={xOf(i)} x2={xOf(i)} y1={34} y2={610} style={{ stroke: C.line }} />
              <text x={xOf(i)} y={24} textAnchor="middle" fontSize={11} fontWeight={700} style={{ fill: C.mute }}>{i === 10 ? '10th+' : ord(i)}</text>
            </g>
          ))}
          <text x={xOf(10)} y={632} textAnchor="end" fontSize={11} fontWeight={600} style={{ fill: C.faint }}>Average inning entered in relief →</text>
          {endDrawn.map(x => (
            <path key={`end${x.id}|${x.w}`} d={x.d} fill="none" strokeWidth={Math.min(10, 1 + Math.sqrt(x.n) * 1.3)} opacity={selected != null && x.id !== selected ? 0.18 : 0.3}
              markerEnd={`url(#bp-ar${x.w ? 3 : 4})`} style={{ stroke: x.w ? C.good : C.bad }}
              data-tip={`${x.nd?.name ?? x.id} finished ${x.n} game${x.n > 1 ? 's' : ''} the ${club} ${x.w ? 'won' : 'lost'}${selected != null ? ' (of his games)' : ''}`} />
          ))}
          {drawn.map(({ e, A, B, d }) => {
            const bd = domIdx(e.bk), mine = direct(e), dim = selected != null && !mine
            return (
              <g key={`${e.a}>${e.b}`}>
                <path d={d} fill="none" strokeWidth={Math.min(12, 1 + Math.sqrt(e.n) * 1.6)} strokeDasharray={e.n < 3 ? '5 4' : undefined}
                  opacity={mine ? 0.95 : dim ? 0.28 : 0.5} markerEnd={`url(#bp-ar${bd})`} style={{ stroke: BAND_COL[bd] }} />
                <path d={d} fill="none" stroke="transparent" strokeWidth={14} style={{ cursor: 'pointer' }} data-tip={`${A.name} → ${B.name}\n${e.n} time${e.n === 1 ? '' : 's'}, ${club} ${e.w}–${e.l}`}
                  onClick={ev => { ev.stopPropagation(); onEdge(e) }}><title>{`${A.name} → ${B.name}: handed off ${e.n} times · ${club} ${e.w}–${e.l}`}</title></path>
              </g>
            )
          })}
          {OUT.map(o => (
            <g key={o.label} transform={`translate(${OX},${o.y})`}>
              <rect x={-46} y={-16} width={92} height={32} rx={6} strokeWidth={2} style={{ fill: C.card, stroke: o.col }} />
              <text y={-2} textAnchor="middle" fontSize={11} fontWeight={800} style={{ fill: C.ink }}>{o.label}</text>
              <text y={11} textAnchor="middle" fontSize={10} fontWeight={600} style={{ fill: C.mute }}>{o.n} game{o.n === 1 ? '' : 's'}</text>
            </g>
          ))}
          {drawn.map(({ e }) => <Label key={`l${e.a}>${e.b}`} k={`${e.a}>${e.b}`} e={e} strong={direct(e)} faint={selected != null && !direct(e)} />)}
          {endDrawn.map(x => { const at = labelAt.get(`end${x.id}|${x.w}`); return at ? (
            <text key={`le${x.id}|${x.w}`} x={at[0]} y={at[1] + 4} textAnchor="middle" fontSize={11} fontWeight={800} className="bp-lbl"
              opacity={selected != null && x.id !== selected ? 0.55 : 1} style={{ fill: x.w ? C.goodText : C.badText, pointerEvents: 'none' }}>{x.n}</text>
          ) : null })}
          {nodes.filter(n => !onIds || onIds.has(n.id)).map(n => {
            const p = pos.get(n.id)!, s = size(n), isSel = n.id === selected
            return (
              <g key={n.id} transform={`translate(${p.x},${p.y})`} style={{ cursor: 'pointer' }} onClick={ev => { ev.stopPropagation(); onSelect(n.id) }}>
                <rect x={-s / 2} y={-s / 2} width={s} height={s} rx={3} strokeWidth={isSel ? 2 : 1.2} strokeDasharray={n.pos ? '3 2' : undefined}
                  style={{ fill: isSel ? C.orange : n.sp && !n.pos ? C.sand : C.card, stroke: isSel ? C.orangeText : n.pos ? C.faint : C.ink }} />
                <text y={s / 2 + 13} textAnchor="middle" fontSize={11.5} fontWeight={isSel ? 800 : 700} className="bp-lbl" style={{ fill: n.pos ? C.faint : C.ink }}>
                  {lastName(n.name)} <tspan fontWeight={600} style={{ fill: C.mute }}>{n.apps}</tspan>
                </text>
                {n.pos && <text y={s / 2 + 25} textAnchor="middle" fontSize={9} fontWeight={800} style={{ fill: C.blueText }}>POS</text>}
              </g>
            )
          })}
        </svg>
      </div>
      {hidden > 0 && <p className="bp-foot" style={{ margin: '4px 0 0' }}>{hidden} label{hidden === 1 ? '' : 's'} on crowded lines left off rather than overlap: tap a line for its numbers{selected != null ? '; the lists below name every handoff' : ''}.</p>}
      {selected != null && <HandList club={club} src={src} byId={byId} selected={selected} gs={gs} ends={ends.get(selected) ?? null} onSelect={onSelect} onEdge={onEdge} />}
      {selected != null && <PhoneChain club={club} shown={shown.filter(e => !direct(e))} byId={byId} onSelect={onSelect} onEdge={onEdge} />}
    </>
  )
}

/** The chosen pitcher's own handoffs, ranked: who he handed the ball to (and, for a reliever, who he took it from), with how those games ended. */
function HandList({ club, src, byId, selected, gs, ends, onSelect, onEdge }: {
  club: string; src: Edge[]; byId: Map<number, Node>; selected: number; gs: Game[]; ends: { w: number; l: number } | null
  onSelect: (id: number) => void; onEdge: (e: Edge) => void
}) {
  const n = byId.get(selected)
  if (!n) return null
  const to = src.filter(e => e.a === selected).sort((a, b) => b.n - a.n)
  const from = src.filter(e => e.b === selected).sort((a, b) => b.n - a.n)
  const max = Math.max(1, ...to.map(e => e.n), ...from.map(e => e.n), ends ? ends.w + ends.l : 0)
  const rows = (list: Edge[], other: 'a' | 'b') => list.map(e => {
    const o = byId.get(e[other])
    return {
      key: `${e.a}>${e.b}`, label: o?.name ?? e[other], text: `${e.n} time${e.n === 1 ? '' : 's'} · ${e.w}–${e.l}`,
      tip: `${byId.get(e.a)?.name} → ${byId.get(e.b)?.name}
Handed off ${e.n} times · ${club} won ${e.w}, lost ${e.l}`,
      onClick: () => { onEdge(e); onSelect(e[other]) },
      parts: [{ v: e.w, color: C.good, tip: `${club} won ${e.w} of these ${e.n}` }, { v: e.l, color: C.bad, tip: `${club} lost ${e.l} of these ${e.n}` }],
    }
  })
  return (
    <div className="bp-hand">
      <div className="bp-ckey"><span><i className="bp-kdot" style={{ background: C.good }} />{club} won that game</span><span><i className="bp-kdot" style={{ background: C.bad }} />{club} lost</span><span>Bar length = times; text = times · won–lost</span></div>
      <div className="bp-hand-g">
        {to.length > 0 && <div><div className="bp-mh">{lastName(n.name)} handed the ball to</div><HBars rows={rows(to, 'b')} max={max} /></div>}
        {!n.sp && from.length > 0 && <div><div className="bp-mh">{lastName(n.name)} took over from</div><HBars rows={rows(from, 'a')} max={max} /></div>}
        {ends && ends.w + ends.l > 0 && <div><div className="bp-mh">He finished the game</div><HBars max={max} rows={[{
          key: 'end', label: 'Last pitcher', text: `${ends.w + ends.l} time${ends.w + ends.l === 1 ? '' : 's'} · ${ends.w}–${ends.l}`,
          tip: `${n.name} was the last ${club} pitcher in ${ends.w + ends.l} games
${club} won ${ends.w}, lost ${ends.l}`,
          parts: [{ v: ends.w, color: C.good }, { v: ends.l, color: C.bad }],
        }]} /></div>}
      </div>
      <p className="bp-foot">{gs.length} games with {n.name}; the {club} went {gs.filter(g => g.won).length}–{gs.filter(g => !g.won).length} in them.</p>
    </div>
  )
}

/** Phones: the later hops in his games (his own handoffs are in the list above), as tappable rows. */
function PhoneChain({ club, shown, byId, onSelect, onEdge }: {
  club: string; shown: Edge[]; byId: Map<number, Node>; onSelect: (id: number) => void; onEdge: (e: Edge) => void
}) {
  const later = [...shown].sort((a, b) => b.n - a.n).slice(0, 8)
  const max = Math.max(1, ...later.map(e => e.n))
  if (!later.length) return null
  return (
    <div className="bp-mchain">
      <div className="bp-mh">Then, in those games</div>
      {later.map(e => (
        <button key={`${e.a}>${e.b}`} className={`bp-mrow ${e.n < 3 ? 'bp-thin' : ''}`} onClick={() => { onEdge(e); onSelect(e.b) }}>
          <b>{byId.get(e.a)?.name} → {byId.get(e.b)?.name}</b>
          <small>Handed off {e.n} times · {club} {e.w}–{e.l} · {e.pr[2]} high-pressure</small>
          <span className="bp-mbar" style={{ width: `${e.n / max * 100}%`, background: PR_COL[domIdx(e.pr)] }} />
        </button>
      ))}
      <p className="bp-foot">Bar colour: pressure when the next pitcher came in ({PR_NAME[2]} red, {PR_NAME[1]} blue, {PR_NAME[0]} grey).</p>
    </div>
  )
}
