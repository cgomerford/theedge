'use client'

// src/components/bullpen/tabs/MatchupsTab.tsx
//
// Bullpen Lab: "Who did each reliever face, and in what spots?" From bullpen_pas (one row per plate appearance), as charts (George, 2026-12-10):
//   Hitter side: a butterfly per reliever, plate appearances against left-handed hitters to the left and right-handed to the right; the
//   same-side bar is orange, the other blue; strikeout and on-base share at the end of each bar.
//   The spots they walked into: relief entries by runners (a small diamond per base state) and outs, shaded by count; runs in the rest of the
//   inning on tap.
//   Who came up first: the lineup spot of each entry's first batter, top / middle / bottom of the order, as split bars.
// focus = one pitcher (the reliever view) or null (the whole bullpen). Counts only, each with its sample; the tables sit under "Show the numbers".

import { C } from '@/components/team/ui'
import { Grid, HBars, Key, Panel, heat } from '../charts'
import { BASES_NAME, lastName, paLine, pct, SPOT_NAME, spotGroup, type Game, type Node, type Pa } from '../model'

const THIN_PA = 30
const SPOT_COL = [C.orange, C.stone, C.blue]

function Diamond({ bases }: { bases: number }) {
  const b = (on: boolean) => ({ fill: on ? C.orange : C.card, stroke: on ? C.orangeText : C.lineStrong })
  return (
    <svg width={26} height={20} viewBox="0 0 26 20" aria-hidden>
      <rect x={17} y={7} width={6} height={6} transform="rotate(45 20 10)" style={b(!!(bases & 1))} strokeWidth={1} />
      <rect x={10} y={1} width={6} height={6} transform="rotate(45 13 4)" style={b(!!(bases & 2))} strokeWidth={1} />
      <rect x={3} y={7} width={6} height={6} transform="rotate(45 6 10)" style={b(!!(bases & 4))} strokeWidth={1} />
    </svg>
  )
}

export default function MatchupsTab({ games, pas, byId, club, focus, onSelect }: {
  games: Game[]; pas: Pa[]; byId: Map<number, Node>; club: string; focus: number | null; onSelect: (id: number) => void
}) {
  const relief = games.flatMap(g => g.p.filter(a => !a.gs && (focus == null || a.id === focus)))
  const reliefIds = new Set(relief.map(a => a.id))
  const pasBy = new Map<string, Pa[]>()
  for (const p of pas) { const k = `${p.pk}|${p.pitcher}`; const l = pasBy.get(k) ?? []; l.push(p); pasBy.set(k, l) }
  const entryKeys = new Set(relief.map(a => `${a.g.pk}|${a.id}`))
  const myPas = pas.filter(p => reliefIds.has(p.pitcher) && entryKeys.has(`${p.pk}|${p.pitcher}`))
  const ids = [...reliefIds].map(id => ({ id, n: myPas.filter(p => p.pitcher === id).length })).filter(x => x.n > 0).sort((a, b) => b.n - a.n).slice(0, 14).map(x => x.id)

  const entries = relief.map(a => {
    const l = [...(pasBy.get(`${a.g.pk}|${a.id}`) ?? [])].sort((x, y) => x.ab - y.ab)
    const first = l[0]
    const rest = first ? pas.filter(p => p.pk === first.pk && p.inning === first.inning && p.ab >= first.ab) : []
    return { a, first, runs: rest.reduce((s, p) => s + p.runs, 0) }
  }).filter((e): e is { a: typeof e.a; first: Pa; runs: number } => !!e.first)

  // butterfly
  const sideRows = ids.map(id => {
    const n = byId.get(id), mine = myPas.filter(p => p.pitcher === id)
    return { id, n, L: paLine(mine.filter(p => p.stand === 'L')), R: paLine(mine.filter(p => p.stand === 'R')), all: mine.length, same: mine.filter(p => p.stand === n?.hand).length }
  })
  const maxSide = Math.max(1, ...sideRows.flatMap(r => [r.L.n, r.R.n]))
  const side = (l: ReturnType<typeof paLine>) => `${l.n} PA · K ${pct(l.kPct)} · on base ${pct(l.onBase)}`

  // base-out grid
  const cell = (b: number, o: number) => entries.filter(e => e.first.bases === b && e.first.outs === o)
  const maxState = Math.max(1, ...[0, 1, 2].flatMap(o => BASES_NAME.map((_, b) => cell(b, o).length)))
  const who = focus != null ? `${byId.get(focus)?.name}’s` : `${club}`

  return (
    <Grid>
      <Panel wide kicker="Matchup notes" title="Hitter side"
        q={`How many left- and right-handed hitters did ${focus != null ? byId.get(focus)?.name : `each ${club} reliever`} face, and how did those go?`}
        tip={`Left of the names = plate appearances against left-handed hitters, right = right-handed. Orange = the same side as the pitcher (lefty v lefty, righty v righty), blue = the other side. Faded rows have under ${THIN_PA} plate appearances on that side.`}
        how={['Switch hitters count on the side they batted from.', 'On base = hits, walks and hit by pitch over plate appearances; K = strikeouts over plate appearances.']}
        numbers={<table>
          <thead><tr><th>Pitcher</th><th>Hand</th><th>Against left-handed hitters</th><th>Against right-handed hitters</th><th className="r">Same-side share</th></tr></thead>
          <tbody>{sideRows.map(r => <tr key={r.id}><td className="bp-who" onClick={() => onSelect(r.id)}>{r.n?.name}</td><td>{r.n?.hand}</td><td className="num">{r.L.n ? side(r.L) : '–'}</td><td className="num">{r.R.n ? side(r.R) : '–'}</td><td className="r num">{r.all ? pct(r.same / r.all) : '–'}</td></tr>)}</tbody>
        </table>}>
        <Key items={[[C.orange, 'Same side as the pitcher'], [C.blue, 'Other side']]} />
        {sideRows.length ? (
          <div className="bp-butter">
            <span className="bp-bh" style={{ textAlign: 'right' }}>← v left-handed hitters</span><span /><span className="bp-bh">v right-handed hitters →</span>
            {sideRows.map(r => {
              const bar = (l: ReturnType<typeof paLine>, s: 'L' | 'R') => {
                const same = r.n?.hand === s
                return (
                  <div className={`bp-bt ${s === 'L' ? 'l' : ''}`} style={{ opacity: l.n < THIN_PA ? 0.5 : 1 }}>
                    <span className="bar" style={{ width: `${(l.n / maxSide) * 70}%`, background: same ? C.orange : C.blue }}
                      data-tip={`${r.n?.name} v ${s === 'L' ? 'left' : 'right'}-handed hitters\n${side(l)}\n${l.k} K · ${l.bb} BB · ${l.h} H (${l.hr} HR)${l.n < THIN_PA ? '\nThin sample' : ''}`} />
                    <em className="num">{l.n ? `${l.n} · OB ${pct(l.onBase)}` : '–'}</em>
                  </div>
                )
              }
              return [
                <div key={`${r.id}L`}>{bar(r.L, 'L')}</div>,
                <button key={`${r.id}n`} className="bp-bn" onClick={() => onSelect(r.id)}>{lastName(r.n?.name ?? '')} <span style={{ color: C.mute, fontWeight: 600 }}>{r.n?.hand}</span></button>,
                <div key={`${r.id}R`}>{bar(r.R, 'R')}</div>,
              ]
            })}
          </div>
        ) : <p className="bp-foot">No plate appearances in relief yet.</p>}
      </Panel>

      <Panel kicker="Situational" title="The spots they walked into"
        q={`${who} relief entries by the runners on base and outs when the reliever came in.`}
        tip="Darker = more entries (on a square-root scale, so the rarer spots still show). The small number is runs per entry in the rest of that inning. Each row is a base state (filled bases have a runner). Tap a cell for the runs that scored in the rest of that inning."
        how={['Runs in the rest of the inning count every run from his first batter to the end of that inning, including runs charged to the pitcher before him.']}
        numbers={<table className="bp-mx">
          <thead><tr><th>Runners on</th>{[0, 1, 2].map(o => <th key={o} className="bp-c">{o} out</th>)}<th className="r">Total</th></tr></thead>
          <tbody>{BASES_NAME.map((nm, b) => <tr key={nm}><td>{nm}</td>{[0, 1, 2].map(o => { const c = cell(b, o), r = c.reduce((s, e) => s + e.runs, 0); return <td key={o} className="bp-c">{c.length || ''}{c.length > 0 && <small>{r} R</small>}</td> })}<td className="r num">{entries.filter(e => e.first.bases === b).length}</td></tr>)}</tbody>
        </table>}>
        <div className="bp-bo">
          <span /><span className="h">0 out</span><span className="h">1 out</span><span className="h">2 out</span>
          {BASES_NAME.map((nm, b) => [
            <span key={`l${b}`} className="rl"><Diamond bases={b} />{nm}</span>,
            ...[0, 1, 2].map(o => {
              const c = cell(b, o), runs = c.reduce((s, e) => s + e.runs, 0)
              return (
                <span key={`${b}-${o}`} className="c" style={{ background: c.length ? heat(Math.sqrt(c.length / maxState)) : C.sand }}
                  data-tip={`${nm}, ${o} out\n${c.length} relief entr${c.length === 1 ? 'y' : 'ies'}${c.length ? `\n${runs} runs in the rest of the inning (${(runs / c.length).toFixed(2)} a time)` : ''}`}>
                  {c.length || ''}{c.length > 0 && <small>{(runs / c.length).toFixed(1)} R</small>}
                </span>
              )
            }),
          ])}
        </div>
      </Panel>

      <Panel kicker="Matchup notes" title="Who came up first"
        q="When each reliever came in, where in the order was the first batter he faced?"
        tip="Each bar is one reliever’s entries, split by the lineup spot of his first batter: top (1–3) orange, middle (4–6) stone, bottom (7–9) blue."
        numbers={<table>
          <thead><tr><th>Pitcher</th><th className="r">Entries</th>{SPOT_NAME.map(s => <th key={s} className="r">{s}</th>)}<th className="r">First batter: K / on base</th></tr></thead>
          <tbody>{ids.map(id => { const e = entries.filter(x => x.a.id === id), f = e.map(x => x.first), l = paLine(f)
            return <tr key={id}><td className="bp-who" onClick={() => onSelect(id)}>{byId.get(id)?.name}</td><td className="r num">{e.length}</td>
              {[0, 1, 2].map(g => <td key={g} className="r num">{f.filter(p => spotGroup(p.spot) === g).length}</td>)}<td className="r num">{l.n ? `${pct(l.kPct)} / ${pct(l.onBase)}` : '–'}</td></tr> })}</tbody>
        </table>}>
        <Key items={SPOT_NAME.map((s, i) => [SPOT_COL[i], s] as [string, string])} />
        <HBars pct100 rows={[{ id: null as number | null, label: focus != null ? 'His entries' : `All ${club}`, list: entries }, ...ids.map(id => ({ id, label: byId.get(id)?.name ?? String(id), list: entries.filter(x => x.a.id === id) }))].map(r => {
          const f = r.list.map(x => x.first), l = paLine(f)
          return {
            key: r.id ?? 'all', label: r.label, bold: r.id == null, onClick: r.id != null ? () => onSelect(r.id!) : undefined, thin: r.list.length < 10,
            text: `${r.list.length} entries · K ${l.n ? pct(l.kPct) : '–'}`, tip: `${r.label}\n${r.list.length} entries · first batter: K ${pct(l.kPct)}, on base ${pct(l.onBase)}`,
            parts: [0, 1, 2].map(g => { const k = f.filter(p => spotGroup(p.spot) === g).length; return { v: k, color: SPOT_COL[g], tip: `${r.label}: ${SPOT_NAME[g]}\n${k} of ${r.list.length} entries` } }),
          }
        })} />
      </Panel>
    </Grid>
  )
}
