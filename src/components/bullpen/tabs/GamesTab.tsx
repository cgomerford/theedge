'use client'

// src/components/bullpen/tabs/GamesTab.tsx
//
// Bullpen Lab, game level: "How did the bullpen work, game by game, batter by batter?" As charts (George, 2026-12-10):
//   The season in relief: one bar per game (relief innings), orange when the club won and stone when it lost; tap a bar to open that game.
//   One game: the score as each batter came up (the club's margin, step by step), coloured by the pitcher on the mound, runs marked; and the
//   relief chain as a ribbon (width = batters faced, colour = the pressure he came into).
// A filterable game list sits beside the game; the plate-by-plate table is under "Show the numbers". From bullpen_apps and bullpen_pas.

import { useState } from 'react'
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { C } from '@/components/team/ui'
import { Key, Panel, SERIES, useWidth } from '../charts'
import { BASES_NAME, ip, lastName, marginTxt, ord, PR_NAME, type Game, type Node, type Pa } from '../model'

type Filter = 'all' | 'won' | 'lost' | 'bs' | 'hp'
const FILTERS: [Filter, string][] = [['all', 'All games'], ['won', 'Won'], ['lost', 'Lost'], ['bs', 'A blown save'], ['hp', 'High-pressure relief']]
const evName = (e: string) => e.replace(/_/g, ' ')
const PR_COL = [C.stone, C.orange, C.orangeText]

function MarginChart({ game, pas, byId, club }: { game: Game; pas: Pa[]; byId: Map<number, Node>; club: string }) {
  const [ref, w] = useWidth<HTMLDivElement>()
  const rows = [...pas].sort((a, b) => a.ab - b.ab)
  if (!rows.length) return <div ref={ref}><p className="bp-foot">The plate-by-plate rows for this game are not loaded yet.</p></div>
  const order = game.p.map(a => a.id)
  const colOf = (id: number) => { const i = order.indexOf(id); return i === 0 ? C.stone : SERIES[(i - 1) % SERIES.length] }
  const W = Math.max(560, w || 800), Hh = 236, L = 34, R = 12, T = 34, B = 28
  const ms = rows.map(p => p.margin), lo = Math.min(-1, ...ms) - 0.5, hi = Math.max(1, ...ms) + 0.5
  const X = (i: number) => L + (i / Math.max(1, rows.length)) * (W - L - R), Y = (m: number) => T + ((hi - m) / (hi - lo)) * (Hh - T - B)
  const ticks = Array.from({ length: Math.floor(hi) - Math.ceil(lo) + 1 }, (_, i) => Math.ceil(lo) + i).filter(t => Math.abs(t) % (hi - lo > 10 ? 2 : 1) === 0)
  const innings = rows.map((p, i) => ({ i, inn: p.inning })).filter((x, k, a) => k === 0 || a[k - 1].inn !== x.inn)
  const segs = rows.map((p, i) => ({ p, i })).filter((x, k, a) => k === 0 || a[k - 1].p.pitcher !== x.p.pitcher)
  return (
    <div ref={ref} className="bp-scroll">
      <svg width={W} height={Hh} className="bp-svg" role="img" aria-label="The score as each batter came up">
        {ticks.map(t => <g key={t}><line x1={L} x2={W - R} y1={Y(t)} y2={Y(t)} style={{ stroke: t === 0 ? C.mute : C.line }} strokeWidth={t === 0 ? 1.5 : 1} />
          <text x={L - 6} y={Y(t) + 4} textAnchor="end" fontSize={10} style={{ fill: C.mute }}>{t > 0 ? `+${t}` : t}</text></g>)}
        {innings.map(x => <g key={x.i}><line x1={X(x.i)} x2={X(x.i)} y1={T} y2={Hh - B} style={{ stroke: C.line }} strokeDasharray="2 3" />
          <text x={X(x.i) + 3} y={Hh - B + 14} fontSize={10} fontWeight={700} style={{ fill: C.mute }}>{ord(x.inn)}</text></g>)}
        {rows.map((p, i) => (
          <g key={p.ab}>
            <line x1={X(i)} x2={X(i + 1)} y1={Y(p.margin)} y2={Y(p.margin)} strokeWidth={4} strokeLinecap="round" style={{ stroke: colOf(p.pitcher) }} />
            {i > 0 && rows[i - 1].margin !== p.margin && <line x1={X(i)} x2={X(i)} y1={Y(rows[i - 1].margin)} y2={Y(p.margin)} strokeWidth={1.5} style={{ stroke: C.lineStrong }} />}
            {p.runs > 0 && <circle cx={X(i + 0.5)} cy={Y(p.margin) + 12} r={4 + p.runs} style={{ fill: C.bad, stroke: C.card }} strokeWidth={1.5} />}
            <rect x={X(i)} y={T} width={Math.max(4, X(i + 1) - X(i))} height={Hh - T - B} style={{ fill: 'transparent' }}
              data-tip={`${ord(p.inning)}, ${p.outs} out, ${BASES_NAME[p.bases].toLowerCase()} · ${club} ${marginTxt(p.margin)}\n${byId.get(p.pitcher)?.name} v #${p.spot || '?'} hitter (${p.stand || '?'})\n${evName(p.event)}${p.runs ? ` · ${p.runs} run${p.runs > 1 ? 's' : ''} scored` : ''}`} />
          </g>
        ))}
        {segs.map(({ p, i }, k) => {
          // a name too close to the one before drops to a second line, so names never overlap
          const close = k > 0 && X(i) - X(segs[k - 1].i) < 64
          return <text key={`s${i}`} x={X(i) + 2} y={close && k % 2 ? T + 6 : T - 8} fontSize={10} fontWeight={800} stroke={C.card} strokeWidth={3} paintOrder="stroke" style={{ fill: C.ink }}>{lastName(byId.get(p.pitcher)?.name ?? '')}</text>
        })}
        <text x={2} y={10} fontSize={10} style={{ fill: C.faint }}>{club} margin (up = ahead)</text>
      </svg>
    </div>
  )
}

export default function GamesTab({ games, pas, byId, club, focus, onSelect }: {
  games: Game[]; pas: Pa[]; byId: Map<number, Node>; club: string; focus: number | null; onSelect: (id: number) => void
}) {
  const [filter, setFilter] = useState<Filter>('all')
  const [pk, setPk] = useState<number | null>(null)
  const list = games.filter(g => (focus == null || g.p.some(a => a.id === focus)) && (
    filter === 'all' || (filter === 'won' && g.won) || (filter === 'lost' && !g.won) ||
    (filter === 'bs' && g.p.some(a => a.bs > 0)) || (filter === 'hp' && g.p.some(a => !a.gs && a.pr === 2))
  )).sort((a, b) => b.date.localeCompare(a.date) || b.pk - a.pk)
  const game = list.find(g => g.pk === pk) ?? list[0]
  const gPas = game ? pas.filter(p => p.pk === game.pk) : []
  const season = [...list].reverse().map(g => ({ pk: g.pk, d: g.date.slice(5), date: g.date, opp: g.opp, won: g.won, score: `${g.rs}–${g.ra}`, ip: Math.round(g.p.filter(a => !a.gs).reduce((s, a) => s + a.outs, 0) / 3 * 10) / 10, n: g.p.filter(a => !a.gs).length }))
  const relief = game ? game.p.filter(a => !a.gs) : []

  return (
    <div className="bp-panels" style={{ gridTemplateColumns: 'minmax(0,1fr)' }}>
      <Panel kicker="The story so far" title="The season in relief"
        q={`How much did the ${club} use the bullpen, game by game?`}
        head={<div className="bp-fchips">{FILTERS.map(([k, l]) => <button key={k} className={`bp-fchip ${filter === k ? 'on' : ''}`} onClick={() => { setFilter(k); setPk(null) }}>{l}</button>)}</div>}
        tip={`One bar per game${focus != null ? ` with ${byId.get(focus)?.name}` : ''}: relief innings. Orange = the ${club} won, stone = lost; the dark bar is the game open below. Tap a bar to open it.`}>
        <Key items={[[C.orange, `${club} won`], [C.stone, `${club} lost`], [C.ink, 'Open below']]} />
        {season.length ? (
          <div className="bp-scroll"><div style={{ height: 180, minWidth: Math.max(320, season.length * 5) }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={season} margin={{ top: 4, right: 4, bottom: 0, left: -24 }} barCategoryGap={1}
                onClick={(s: { activeTooltipIndex?: number | string | null }) => { const i = Number(s?.activeTooltipIndex); if (Number.isFinite(i) && season[i]) setPk(season[i].pk) }}>
                <CartesianGrid vertical={false} style={{ stroke: C.line }} />
                <XAxis dataKey="d" tick={{ fontSize: 10, fill: C.mute }} stroke={C.lineStrong} minTickGap={28} />
                <YAxis tick={{ fontSize: 10, fill: C.mute }} stroke={C.lineStrong} allowDecimals={false} />
                <Tooltip contentStyle={{ borderRadius: 6, border: `1px solid ${C.lineStrong}`, fontSize: 12 }} cursor={{ fill: C.soft }}
                  formatter={(v, _k, p) => [`${v} relief IP · ${(p?.payload as { n?: number })?.n ?? 0} relievers`, '']}
                  labelFormatter={(_l, p) => { const g = p?.[0]?.payload as { date?: string; opp?: string; won?: boolean; score?: string } | undefined; return g ? `${g.date} v ${g.opp} · ${g.won ? 'W' : 'L'} ${g.score}` : '' }} />
                <Bar dataKey="ip" isAnimationActive={false} radius={[1, 1, 0, 0]} style={{ cursor: 'pointer' }}>
                  {season.map(g => <Cell key={g.pk} fill={g.pk === game?.pk ? C.ink : g.won ? C.orange : C.stone} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div></div>
        ) : <p className="bp-foot">No games match this filter.</p>}
      </Panel>

      <div className="bp-games">
        <section className="bp-card bp-detail" style={{ marginTop: 0 }}>
          <p className="bp-foot" style={{ margin: '0 0 8px' }}>{list.length} games{focus != null ? ` with ${byId.get(focus)?.name}` : ''}, newest first.</p>
          <div className="bp-glist">
            {list.map(g => (
              <button key={g.pk} className={`bp-grow ${game?.pk === g.pk ? 'on' : ''}`} onClick={() => setPk(g.pk)}>
                <span className="num">{g.date.slice(5)}</span>
                <span>v {g.opp}</span>
                <b className="num" style={{ color: g.won ? C.goodText : C.badText }}>{g.won ? 'W' : 'L'} {g.rs}–{g.ra}</b>
                <small>{g.p.filter(a => !a.gs).map(a => lastName(byId.get(a.id)?.name ?? '')).join(' → ')}</small>
              </button>
            ))}
          </div>
        </section>

        {game ? (
          <Panel kicker="Situational" title={`${game.date} v ${game.opp} · ${club} ${game.won ? 'won' : 'lost'} ${game.rs}–${game.ra}`}
            q="The score as each batter came up while the club was pitching, and who was on the mound."
            tip="Line = the club’s margin before each batter (up = ahead), coloured by pitcher: stone for the starter, then each reliever in turn. Red dots = runs scored on that batter. Tap anywhere on the line for the plate appearance."
            numbers={gPas.length ? <table className="bp-tl-t"><tbody>{[...gPas].sort((a, b) => a.ab - b.ab).map(p => (
              <tr key={p.ab}><td>{lastName(byId.get(p.pitcher)?.name ?? '')}</td><td className="num">{ord(p.inning)}</td><td className="num">{p.outs} out</td><td>{BASES_NAME[p.bases]}</td>
                <td className="num">{marginTxt(p.margin)}</td><td>{p.spot ? `#${p.spot}` : ''} ({p.stand || '?'})</td>
                <td style={{ fontWeight: 700, color: p.runs ? C.badText : C.ink }}>{evName(p.event)}{p.runs ? ` · ${p.runs} R` : ''}</td></tr>
            ))}</tbody></table> : undefined}>
            <MarginChart game={game} pas={gPas} byId={byId} club={club} />
            <div className="bp-mh" style={{ marginTop: 12 }}>The relief chain · width = batters faced, colour = pressure when he came in</div>
            {relief.length ? (
              <div className="bp-ribbon">
                {relief.map(a => (
                  <div key={a.id} style={{ flex: `${a.bf} 1 0`, minWidth: 64, background: `color-mix(in srgb, ${PR_COL[a.pr ?? 0]} 20%, ${C.card})`, borderTop: `4px solid ${PR_COL[a.pr ?? 0]}`, cursor: 'pointer' }}
                    onClick={() => onSelect(a.id)}
                    data-tip={`${byId.get(a.id)?.name}\nIn: ${ord(a.inn)}, ${a.outsIn} out, ${marginTxt(a.margin)}${a.ir ? `, ${a.ir} on` : ''} · ${a.pr != null ? PR_NAME[a.pr] : ''} pressure\n${ip(a.outs)} IP · ${a.h} H · ${a.r} R · ${a.bb} BB · ${a.k} K${a.pitches ? ` · ${a.pitches} pitches` : ''}${a.ir ? `\nInherited ${a.ir}, ${a.irs} scored` : ''}${a.sv ? ' · SV' : ''}${a.hld ? ' · HLD' : ''}${a.bs ? ' · BS' : ''}`}>
                    <b>{lastName(byId.get(a.id)?.name ?? '')}</b>
                    <small className="num" style={{ color: C.body }}>{ord(a.inn)} · {ip(a.outs)} IP · {a.r} R</small>
                  </div>
                ))}
              </div>
            ) : <p className="bp-foot">The starter went the distance.</p>}
            <Key items={[[PR_COL[2], 'High pressure'], [PR_COL[1], 'Medium'], [PR_COL[0], 'Low']]} />
            <p className="bp-foot">{relief.length} relievers faced {relief.reduce((s, a) => s + a.bf, 0)} batters. Starter: {byId.get(game.p[0]?.id)?.name} · {ip(game.p[0]?.outs ?? 0)} IP · {game.p[0]?.r ?? 0} R.</p>
          </Panel>
        ) : <p className="bp-empty">No games match this filter.</p>}
      </div>
    </div>
  )
}
