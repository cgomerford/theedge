'use client'

// src/components/bullpen/PitcherDetail.tsx
//
// Under the relay web for a chosen pitcher (approved mockup v3, George 2026-12-10): six tiles, "Handedness or pressure?" (his relief
// entries by how many of his first 3 batters were same-side x pressure), the score x inning grid of his entries, who he took over from and
// handed to (with the handedness of each handoff), and the full bullpen orders he was part of. Counts only, each with its sample.

import { Fragment } from 'react'
import { C } from '@/components/team/ui'
import { ip, lastName, lineTxt, marginTxt, ord, pct, PR_NAME, sum, type App, type Edge, type Game, type Node } from './model'

const PR_COL = [C.stone, C.blue, C.bad]

function PBar({ pr }: { pr: number[] }) {
  const t = pr[0] + pr[1] + pr[2] || 1
  return (
    <span className="bp-pbar" title={`High ${pr[2]}, Medium ${pr[1]}, Low ${pr[0]}`}>
      {[2, 1, 0].map(i => <span key={i} style={{ width: `${pr[i] / t * 100}%`, background: PR_COL[i] }} />)}
    </span>
  )
}
const WL = ({ w, l }: { w: number; l: number }) => <span className="num"><b style={{ color: C.goodText }}>{w}</b>–<b style={{ color: C.badText }}>{l}</b></span>

function SameCell({ rows }: { rows: App[] }) {
  const s = sum(rows, a => a.same), nf = sum(rows, a => a.nf), ch = rows.filter(a => a.chance != null)
  const c = ch.length ? sum(ch, a => a.chance ?? 0) / ch.length : null
  if (!nf) return <td>–</td>
  const d = c == null ? 0 : s / nf - c
  const col = d >= 0.1 ? C.orangeText : d <= -0.1 ? C.blueText : C.body
  return <td className="num" style={{ whiteSpace: 'nowrap' }}><b style={{ color: col }}>{pct(s / nf)}</b> <span className="bp-foot">vs {c == null ? '–' : pct(c)} · {nf} batters</span></td>
}

function Heat({ k, max, children }: { k: number; max: number; children: React.ReactNode }) {
  return <td className="bp-c" style={{ background: k ? `color-mix(in srgb, ${C.orange} ${Math.round(8 + 50 * k / max)}%, transparent)` : 'transparent' }}>{children}</td>
}

export default function PitcherDetail({ node, byId, games, edges, club, onSelect, litEdge }: {
  node: Node; byId: Map<number, Node>; games: Game[]; edges: Edge[]; club: string; onSelect: (id: number) => void; litEdge: string | null
}) {
  const n = node
  const mine = games.flatMap(g => g.p.filter(a => a.id === n.id)), rel = mine.filter(a => !a.gs), use = n.sp ? mine : rel
  const w = mine.filter(a => a.g.won).length, outs = sum(use, a => a.outs), bf = sum(use, a => a.bf)
  const pr = [0, 0, 0]; rel.forEach(a => pr[a.pr ?? 0]++)
  const ir = sum(rel, a => a.ir), irs = sum(rel, a => a.irs)
  const rs = sum(rel, a => a.same), rnf = sum(rel, a => a.nf), rch = rel.filter(a => a.chance != null)
  const rc = rch.length ? sum(rch, a => a.chance ?? 0) / rch.length : null
  const inE = edges.filter(e => e.b === n.id).sort((a, b) => b.n - a.n), outE = edges.filter(e => e.a === n.id).sort((a, b) => b.n - a.n)
  const dec = ([['sv', 'SV'], ['hld', 'HLD'], ['bs', 'BS'], ['w', 'W'], ['l', 'L']] as const)
    .map(([k, lbl]) => [lbl, sum(mine, a => a[k])] as const).filter(([, v]) => v).map(([lbl, v]) => `${lbl} ${v}`).join(' · ') || 'none'
  const ln = lastName(n.name), sideWord = n.hand === 'L' ? 'left' : 'right'

  const MB: [string, (m: number) => boolean][] = [['Up 4+', m => m >= 4], ['Up 2–3', m => m >= 2 && m <= 3], ['Up 1', m => m === 1], ['Tied', m => m === 0], ['Down 1', m => m === -1], ['Down 2+', m => m <= -2]]
  const IB: [string, (i: number) => boolean][] = [['6th or earlier', i => i <= 6], ['7th', i => i === 7], ['8th', i => i === 8], ['9th', i => i === 9], ['10th+', i => i >= 10]]
  const maxCell = Math.max(1, ...MB.flatMap(([, mf]) => IB.map(([, f]) => rel.filter(a => mf(a.margin) && f(a.inn)).length)))
  const cell = (c: App[], max: number) => {
    const k = c.length, cw = c.filter(a => a.g.won).length
    return <Heat k={k} max={max}>{k || ''}{k > 0 && <small>{sum(c, a => a.r)} R · {club} {cw}–{k - cw}</small>}</Heat>
  }

  const chainMap = new Map<string, { seq: number[]; games: Game[] }>()
  for (const a of mine) {
    const seq = a.g.p.filter(p => !p.gs || p.id === n.id).map(p => p.id), key = seq.join('>')
    const c = chainMap.get(key) ?? { seq, games: [] }
    c.games.push(a.g); chainMap.set(key, c)
  }
  const chains = [...chainMap.values()].sort((a, b) => b.games.length - a.games.length)
  const once = chains.filter(c => c.games.length === 1).length

  const handRow = (e: Edge, other: Node, rows: App[], extra?: React.ReactNode) => (
    <tr key={`${e.a}>${e.b}`} className={`${e.n < 3 ? 'bp-thin' : ''} ${litEdge === `${e.a}>${e.b}` ? 'bp-lit' : ''}`}>
      <td className="bp-who" onClick={() => onSelect(other.id)}>{other.name}{other.pos && <> <span className="bp-tag bp-tag-pos">POS</span></>}</td>
      <td>{other.hand}</td><td className="r num">{e.n}</td><td><PBar pr={e.pr} /></td><SameCell rows={rows} />
      <td><WL w={e.w} l={e.l} /></td><td className="num" style={{ whiteSpace: 'nowrap' }}>{lineTxt(rows)}</td>{extra}
    </tr>
  )

  return (
    <section className="bp-card bp-detail">
      <div className="bp-dhead">
        <h3>{n.name}</h3>
        <span className={`bp-tag ${n.pos ? 'bp-tag-pos' : ''}`}>{n.pos ? 'Position player' : n.sp ? 'Starter' : 'Reliever'}</span>
        <span className="bp-tag">{n.hand}HP</span>
        <span className="bp-foot">{n.apps} appearances{n.gs ? `, ${n.gs} as the first ${club} pitcher` : ''} · {dec}</span>
      </div>
      <div className="bp-tiles">
        <div className="bp-tile"><b className="num">{n.relief}</b><span>relief appearances</span><em>avg entry: {n.relief ? `${ord(Math.round(n.inn))} inning` : '–'}</em></div>
        <div className="bp-tile"><b className="num">{pr[2]}</b><span>high-pressure entries</span><em><PBar pr={pr} /> H {pr[2]} · M {pr[1]} · L {pr[0]}</em></div>
        <div className="bp-tile"><b className="num">{rnf ? pct(rs / rnf) : '–'}</b><span>of first 3 batters were same-side</span><em>{rnf ? `lineup alone: ${rc == null ? '–' : pct(rc)} · ${rnf} batters` : 'no relief entries'}</em></div>
        <div className="bp-tile"><b className="num">{w}–{mine.length - w}</b><span>{club} record when he pitched</span><em>{mine.length} games</em></div>
        <div className="bp-tile"><b className="num">{outs ? (sum(use, a => a.r) * 27 / outs).toFixed(2) : '–'}</b><span>runs allowed per 9{n.sp ? '' : ' in relief'}</span><em>{sum(use, a => a.r)} R in {ip(outs)} IP · K−BB {bf ? `${((sum(use, a => a.k) - sum(use, a => a.bb)) / bf * 100).toFixed(1)}%` : '–'}</em></div>
        <div className="bp-tile"><b className="num">{ir ? `${ir - irs}/${ir}` : '–'}</b><span>inherited runners he stranded</span><em>{ir ? `${Math.round((ir - irs) / ir * 100)}% kept off the board` : 'inherited none'}</em></div>
      </div>

      {rel.length > 0 && <>
        <div className="bp-block">
          <p className="bp-sub">Handedness or pressure?</p>
          <p className="bp-subq">His relief entries split two ways: did he come in to face mostly same-side hitters ({n.hand === 'L' ? 'lefty on lefty' : 'righty on righty'}), and how much pressure was there? Lineup alone = the share of the opponent&apos;s 9 starters who bat {sideWord}-handed against a {n.hand === 'L' ? 'lefty' : 'righty'} (switch hitters never do).</p>
          <div className="bp-tscroll"><table className="bp-grid"><thead><tr><th>First 3 batters he faced</th>{[2, 1, 0].map(i => <th key={i} className="bp-c">{PR_NAME[i]} pressure</th>)}<th className="r">Total</th></tr></thead>
            <tbody>{([['2 or 3 of first 3 same-side', (a: App) => a.same >= 2], ['0 or 1 same-side', (a: App) => a.same < 2]] as const).map(([lbl, f]) => {
              const r = rel.filter(f)
              return <tr key={lbl}><td style={{ fontWeight: 700 }}>{lbl}</td>{[2, 1, 0].map(i => <Fragment key={i}>{cell(r.filter(a => a.pr === i), Math.max(1, rel.length / 2))}</Fragment>)}<td className="r num">{r.length}</td></tr>
            })}</tbody></table></div>
        </div>
        <div className="bp-block">
          <p className="bp-sub">The situations he came into</p>
          <p className="bp-subq">Every relief entry by the score and inning when he threw his first pitch, with the runs he allowed and the {club}&apos; record.</p>
          <div className="bp-tscroll"><table className="bp-grid"><thead><tr><th>Score when he came in</th>{IB.map(([l]) => <th key={l} className="bp-c">{l}</th>)}<th className="r">Total</th></tr></thead>
            <tbody>{MB.map(([ml, mf]) => {
              const rowA = rel.filter(a => mf(a.margin))
              return <tr key={ml}><td style={{ fontWeight: 700 }}>{ml}</td>{IB.map(([l, f]) => <Fragment key={l}>{cell(rowA.filter(a => f(a.inn)), maxCell)}</Fragment>)}<td className="r num">{rowA.length}</td></tr>
            })}</tbody></table></div>
        </div>
      </>}

      <div className="bp-block bp-tables">
        <div>
          <p className="bp-sub">Took over from</p>
          <p className="bp-subq">Who handed {ln} the ball, and how {ln} did after: the pressure, how many of his first 3 batters were same-side, and his line.</p>
          <div className="bp-tscroll"><table><thead><tr><th>Pitcher</th><th>Hand</th><th className="r">Times</th><th>Pressure</th><th>{ln}&apos;s first 3: same-side</th><th>{club}</th><th>{ln} after taking over</th></tr></thead>
            <tbody>{inE.length ? inE.map(e => handRow(e, byId.get(e.a)!, e.list.map(h => h.B))) : <tr><td colSpan={7} className="bp-foot">Always the first {club} pitcher.</td></tr>}</tbody></table></div>
        </div>
        <div>
          <p className="bp-sub">Handed the ball to</p>
          <p className="bp-subq">Who came in after {ln}: their hand, how many of their first 3 batters were same-side, and their line.</p>
          <div className="bp-tscroll"><table><thead><tr><th>Pitcher</th><th>Hand</th><th className="r">Times</th><th>Pressure</th><th>Their first 3: same-side</th><th>{club}</th><th>Their line after</th><th className="r">Runners left → scored</th></tr></thead>
            <tbody>{outE.length ? outE.map(e => handRow(e, byId.get(e.b)!, e.list.map(h => h.B), <td className="r num">{e.ir} → {e.irs}</td>)) : <tr><td colSpan={8} className="bp-foot">He finished every game he pitched in.</td></tr>}</tbody></table></div>
        </div>
      </div>

      <div className="bp-block">
        <p className="bp-sub">The chains he was part of</p>
        <p className="bp-subq">The full bullpen order in each game he pitched{n.sp ? ', from him onward' : ''}, grouped when the same order repeated. L / R = throwing hand.</p>
        <div className="bp-tscroll"><table><thead><tr><th>Bullpen order</th><th className="r">Games</th><th>{club}</th><th className="r">Bullpen IP</th><th className="r">Bullpen R</th><th>First reliever came in</th></tr></thead>
          <tbody>{chains.slice(0, 10).map(c => {
            const gw = c.games.filter(g => g.won).length, bp = c.games.flatMap(g => g.p.filter(p => !p.gs))
            const sits = c.games.map(g => { const f = g.p.find(p => !p.gs); return f ? `${ord(f.inn)}, ${marginTxt(f.margin)}` : '' })
            return (
              <tr key={c.seq.join('>')} className={c.games.length < 2 ? 'bp-thin' : ''}>
                <td><div className="bp-chain">{c.seq.map((id, i) => <Fragment key={`${id}-${i}`}>{i > 0 && <span className="bp-arrow">→</span>}
                  <button className={`bp-chip ${id === n.id ? 'bp-chip-me' : ''}`} onClick={() => onSelect(id)}>{lastName(byId.get(id)?.name ?? '')} <small>{byId.get(id)?.hand}</small></button></Fragment>)}</div></td>
                <td className="r num">{c.games.length}</td><td><WL w={gw} l={c.games.length - gw} /></td><td className="r num">{ip(sum(bp, a => a.outs))}</td><td className="r num">{sum(bp, a => a.r)}</td>
                <td style={{ whiteSpace: 'nowrap' }}>{sits.slice(0, 3).join(' · ')}{sits.length > 3 ? ' …' : ''}</td>
              </tr>
            )
          })}</tbody></table></div>
        <p className="bp-foot" style={{ marginTop: 8 }}>{chains.length} different orders in all{once ? `; ${once} were used only once (greyed)` : ''}. Showing the 10 most used.</p>
      </div>
      <p className="bp-foot">Same-side: <b style={{ color: C.orangeText }}>orange</b> = 10+ points above what the lineup alone gives, <b style={{ color: C.blueText }}>blue</b> = 10+ points below. Pressure bars: High red, Medium blue, Low grey. Greyed rows are under 3 handoffs. A reliever&apos;s season is a few dozen innings: read these as what happened, not as a settled skill level.</p>
    </section>
  )
}

