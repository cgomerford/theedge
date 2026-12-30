'use client'

// src/components/bullpen/LeagueView.tsx
//
// Bullpen Lab, MLB view (George, 2026-12-10: "league wide view needs more colour"). Each club on two counts: how often its relievers faced
// same-side hitters in their first 3 batters, above what the opponent's lineup alone gives; and how much of its high-pressure work went to
// its top 3 arms. Dots are the clubs in their own colours, with 95% bars (1.96 x standard error) so a small gap is not over-read.
// Recharts only (DESIGN_SYSTEM 6). Tap a dot or a row: the readout works on tap, nothing is hover-only.

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { CartesianGrid, ErrorBar, ReferenceArea, ReferenceLine, ResponsiveContainer, Scatter, ScatterChart, XAxis, YAxis } from 'recharts'
import { C } from '@/components/team/ui'
import { TeamBadge } from '@/components/front-office/pitching/Avatar'
import type { ClubRelief, ClubRow, LeagueBullpen } from '@/lib/bullpen/data'
import { pct } from './model'

export type TeamStyle = { id: number; abbrev: string; name: string; short: string; primary: string; text: string }

const median = (a: number[]) => { const s = [...a].sort((p, q) => p - q); return (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2 }

export default function LeagueView({ league, teams, current, clubs: relief }: { league: LeagueBullpen; teams: TeamStyle[]; current: number; clubs: ClubRelief[] }) {
  const style = useMemo(() => new Map(teams.map(t => [t.id, t])), [teams])
  const clubs = league.clubs.filter(c => c.n > 0 && c.top3 != null)
  const [sel, setSel] = useState<number>(clubs.some(c => c.teamId === current) ? current : clubs[0]?.teamId)
  const pts = clubs.map(c => ({ c, x: (c.obs - c.chance) * 100, y: (c.top3 ?? 0) * 100, ex: 1.96 * c.gapSe * 100, ey: 1.96 * (c.top3Se ?? 0) * 100 }))
  if (!pts.length) return null
  const mx = median(pts.map(p => p.x)), my = median(pts.map(p => p.y))
  const x0 = Math.floor(Math.min(...pts.map(p => p.x - p.ex)) - 0.5), x1 = Math.ceil(Math.max(...pts.map(p => p.x + p.ex)) + 0.5)
  const y0 = Math.floor((Math.min(...pts.map(p => p.y - p.ey)) - 2) / 5) * 5, y1 = Math.ceil((Math.max(...pts.map(p => p.y + p.ey)) + 2) / 5) * 5
  const totN = clubs.reduce((s, c) => s + c.n, 0)
  const lgObs = clubs.reduce((s, c) => s + c.obs * c.n, 0) / totN, lgCh = clubs.reduce((s, c) => s + c.chance * c.n, 0) / totN
  const lgGap = (lgObs - lgCh) * 100
  const lgTop = clubs.reduce((s, c) => s + (c.top3 ?? 0) * c.hpn, 0) / clubs.reduce((s, c) => s + c.hpn, 0) * 100
  const most = [...pts].sort((a, b) => b.x - a.x)[0], least = [...pts].sort((a, b) => a.x - b.x)[0]
  const conc = [...pts].sort((a, b) => b.y - a.y)[0], spreadOut = [...pts].sort((a, b) => a.y - b.y)[0]
  const sc = clubs.find(c => c.teamId === sel) ?? clubs[0]
  const st = style.get(sc.teamId)

  const Dot = (props: { cx?: number; cy?: number; payload?: { c: ClubRow } }) => {
    const { cx = 0, cy = 0, payload } = props
    if (!payload) return <g />
    const t = style.get(payload.c.teamId), on = payload.c.teamId === sel, r = on ? 17 : 14
    return (
      <g style={{ cursor: 'pointer' }} onClick={() => setSel(payload.c.teamId)}>
        {on && <circle cx={cx} cy={cy} r={r + 4} style={{ fill: C.orange }} />}
        <circle cx={cx} cy={cy} r={r} style={{ fill: t?.primary ?? C.ink, stroke: C.card }} strokeWidth={1.5} />
        <text x={cx} y={cy + 3.5} textAnchor="middle" fontSize={on ? 10.5 : 9.5} fontWeight={800} style={{ fill: t?.text ?? C.card }}>{t?.abbrev ?? payload.c.team}</text>
        <title>{t?.name ?? payload.c.team}</title>
      </g>
    )
  }

  const Kpi = ({ label, value, sub, team }: { label: string; value: string; sub: string; team?: number }) => {
    const t = team != null ? style.get(team) : undefined
    return (
      <div className="bp-kpi" style={t ? { background: t.primary, color: t.text, borderColor: t.primary } : undefined}>
        <span className="bp-kpi-l" style={t ? { color: t.text, opacity: 0.85 } : undefined}>{label}</span>
        <b className="num">{value}</b>
        <span className="bp-kpi-s" style={t ? { color: t.text, opacity: 0.85 } : undefined}>{t && <span style={{ verticalAlign: -5, marginRight: 6, display: 'inline-flex' }}><TeamBadge id={t.id} size={20} /></span>}{sub}</span>
      </div>
    )
  }

  return (
    <div>
      <div className="bp-kpis">
        <Kpi label="MLB relievers faced same-side" value={pct(lgObs)} sub={`lineup alone ${pct(lgCh)} · gap +${lgGap.toFixed(1)} pts · ${totN.toLocaleString()} entries`} />
        <Kpi label="Matched hands most" value={`+${most.x.toFixed(1)}`} sub={`${style.get(most.c.teamId)?.short ?? most.c.team} · points above lineup`} team={most.c.teamId} />
        <Kpi label="Matched hands least" value={`${least.x >= 0 ? '+' : ''}${least.x.toFixed(1)}`} sub={`${style.get(least.c.teamId)?.short ?? least.c.team} · points above lineup`} team={least.c.teamId} />
        <Kpi label="Pressure to the same 3 arms" value={pct((conc.c.top3 ?? 0))} sub={`${style.get(conc.c.teamId)?.short ?? conc.c.team} · MLB ${lgTop.toFixed(0)}%`} team={conc.c.teamId} />
        <Kpi label="Pressure shared out most" value={pct((spreadOut.c.top3 ?? 0))} sub={`${style.get(spreadOut.c.teamId)?.short ?? spreadOut.c.team} · top 3 share`} team={spreadOut.c.teamId} />
      </div>

      <GapExplainer sc={sc} st={st} most={most.c} least={least.c} mid={[...pts].sort((a, b) => Math.abs(a.x) - Math.abs(b.x))[0].c} style={style} />

      <section className="bp-card bp-webcard">
        <div className="bp-key" style={{ marginBottom: 8 }}>
          <span><i className="bp-sw" style={{ background: C.orangeTint, borderColor: C.orangeBorder }} />Matched hands more, same few arms got the pressure</span>
          <span><i className="bp-sw" style={{ background: C.blueTint, borderColor: C.blue }} />Matched hands less, pressure shared out</span>
          <span><i className="bp-sw bp-sw-line" />95% range of each count</span>
        </div>
        <div className="bp-scroll">
          <div style={{ minWidth: 600, height: 560 }}>
            <ResponsiveContainer width="100%" height="100%">
              <ScatterChart margin={{ top: 16, right: 24, bottom: 36, left: 8 }}>
                <ReferenceArea x1={mx} x2={x1} y1={my} y2={y1} ifOverflow="hidden" style={{ fill: C.orangeTint }} fillOpacity={1} />
                <ReferenceArea x1={x0} x2={mx} y1={y0} y2={my} ifOverflow="hidden" style={{ fill: C.blueTint }} fillOpacity={1} />
                <CartesianGrid style={{ stroke: C.line }} />
                <XAxis type="number" dataKey="x" domain={[x0, x1]} tickCount={x1 - x0 + 1} allowDecimals={false}
                  tickFormatter={v => `${v > 0 ? '+' : ''}${v}`} tick={{ fontSize: 11, fill: C.mute }} stroke={C.lineStrong}
                  label={{ value: 'Matchup gap: same-side hitters faced above the lineup alone, in points →', position: 'bottom', offset: 16, fontSize: 12, fontWeight: 700, fill: C.body }} />
                <YAxis type="number" dataKey="y" domain={[y0, y1]} tickFormatter={v => `${v}%`} tick={{ fontSize: 11, fill: C.mute }} stroke={C.lineStrong} width={64}
                  label={{ value: 'High-pressure entries to its top 3 arms →', angle: -90, position: 'insideLeft', offset: 6, dy: 120, fontSize: 12, fontWeight: 700, fill: C.body }} />
                <ReferenceLine x={mx} strokeDasharray="4 4" style={{ stroke: C.stone }} />
                <ReferenceLine y={my} strokeDasharray="4 4" style={{ stroke: C.stone }} />
                <ReferenceLine x={0} style={{ stroke: C.mute }} />
                <Scatter data={pts} shape={Dot} isAnimationActive={false} onClick={(d: { payload?: { c: ClubRow } }) => d?.payload && setSel(d.payload.c.teamId)}>
                  <ErrorBar dataKey="ex" direction="x" width={0} strokeWidth={2} style={{ stroke: C.stone }} opacity={0.6} />
                  <ErrorBar dataKey="ey" direction="y" width={0} strokeWidth={2} style={{ stroke: C.stone }} opacity={0.6} />
                </Scatter>
              </ScatterChart>
            </ResponsiveContainer>
          </div>
        </div>
        {st && (
          <div className="bp-readcard" style={{ background: st.primary, color: st.text }}>
            <TeamBadge id={sc.teamId} size={44} />
            <div>
              <b style={{ fontSize: 16 }}>{st.name}</b>
              <div style={{ fontSize: 13, lineHeight: 1.5 }}>
                {sc.n} relief entries. {pct(sc.obs)} of the first 3 batters each reliever faced were same-side, against {pct(sc.chance)} from the opponent&apos;s
                lineup alone: a matchup gap of {((sc.obs - sc.chance) * 100).toFixed(1)} points (95% range ±{(1.96 * sc.gapSe * 100).toFixed(1)}).
                {sc.ln ? ` Lefty relievers: ${pct(sc.lobs ?? 0)} vs ${pct(sc.lch ?? 0)} over ${sc.ln} entries.` : ''} {sc.hpn} high-pressure entries,
                {' '}{pct(sc.top3 ?? 0)} of them to {sc.topNames.map(([nm, v]) => `${nm} (${v})`).join(', ')}.
              </div>
            </div>
            {st.id !== current && <Link href={`/mlb/lab/bullpen?team=${st.abbrev}&season=${league.season}`} className="bp-readlink" style={{ color: st.text, borderColor: st.text }}>Open {st.short}&apos;s relay web →</Link>}
          </div>
        )}
        <p className="bp-foot" style={{ marginTop: 8 }}>Dashed lines = the MLB middle (median) on each count; the solid line is no gap. Bars on each disc = the 95% range (1.96 × standard error), so two clubs whose ranges overlap are not clearly different.</p>
      </section>

      <RankedClubs league={pts.map(p => ({ id: p.c.teamId, gap: p.x, top: p.y }))} relief={relief} style={style} current={current} onPick={setSel} />

      <details className="bp-card bp-detail bp-read" style={{ paddingTop: 0 }}>
        <summary>Show the numbers: all 30 clubs</summary>
        <p className="bp-sub">All 30 clubs</p>
        <p className="bp-subq">Sorted by the matchup gap (same-side share minus lineup alone; see above). Bars are set against the MLB average: orange above, blue below. Lefty relievers are shown separately, because that is where clubs chase the matchup most. Tap a club to see it on the chart.</p>
        <div className="bp-tscroll">
          <table>
            <thead><tr><th>Club</th><th className="r">Relief entries</th><th className="r">Same-side (first 3)</th><th className="r">Lineup alone</th><th>Matchup gap (points)</th><th className="r">Lefty relievers: same-side</th><th className="r">High-pressure entries</th><th>Top 3 share</th><th>Top 3 high-pressure arms</th></tr></thead>
            <tbody>
              {[...pts].sort((a, b) => b.x - a.x).map(({ c, x, y }) => {
                const t = style.get(c.teamId), on = c.teamId === sel
                return (
                  <tr key={c.teamId} className={on ? 'bp-lit' : ''} onClick={() => setSel(c.teamId)} style={{ cursor: 'pointer' }}>
                    <td style={{ borderLeft: `4px solid ${t?.primary ?? C.line}`, whiteSpace: 'nowrap', fontWeight: 800 }}>
                      <span style={{ verticalAlign: -7, marginRight: 8, display: 'inline-flex' }}><TeamBadge id={c.teamId} size={24} disc={false} /></span>{t?.short ?? c.team}
                    </td>
                    <td className="r num">{c.n}</td><td className="r num">{pct(c.obs)}</td><td className="r num">{pct(c.chance)}</td>
                    <td><DivBar v={x} avg={lgGap} span={Math.max(...pts.map(p => Math.abs(p.x - lgGap)))} label={`${x >= 0 ? '+' : ''}${x.toFixed(1)}`} /></td>
                    <td className="r num">{c.ln ? <>{pct(c.lobs ?? 0)} vs {pct(c.lch ?? 0)} <span className="bp-foot">({c.ln})</span></> : '–'}</td>
                    <td className="r num">{c.hpn}</td>
                    <td><DivBar v={y} avg={lgTop} span={Math.max(...pts.map(p => Math.abs(p.y - lgTop)))} label={`${y.toFixed(0)}%`} /></td>
                    <td style={{ whiteSpace: 'nowrap' }}>{c.topNames.map(([nm, v]) => `${nm.split(' ').slice(-1)[0]} ${v}`).join(' · ')}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  )
}

/** Four rankings of the 30 clubs side by side: one thin bar per club, sorted, this club in its own colours, the MLB middle marked. */
function RankedClubs({ league, relief, style, current, onPick }: {
  league: { id: number; gap: number; top: number }[]; relief: ClubRelief[]; style: Map<number, TeamStyle>; current: number; onPick: (id: number) => void
}) {
  const sets: { title: string; sub: string; better: 'high' | 'low' | null; fmt: (v: number) => string; rows: { id: number; v: number; n: string }[] }[] = [
    { title: 'Matchup gap', sub: 'same-side hitters above the lineup alone, points', better: null, fmt: v => `${v >= 0 ? '+' : ''}${v.toFixed(1)}`, rows: league.map(r => ({ id: r.id, v: r.gap, n: '' })) },
    { title: 'Pressure to the top 3 arms', sub: 'share of high-pressure entries', better: null, fmt: v => `${v.toFixed(0)}%`, rows: league.map(r => ({ id: r.id, v: r.top, n: '' })) },
    { title: 'Relief runs per 9', sub: 'lower is better', better: 'low', fmt: v => v.toFixed(2), rows: relief.filter(c => c.outs).map(c => ({ id: c.teamId, v: (c.r * 27) / c.outs, n: `${Math.floor(c.outs / 3)} IP` })) },
    { title: 'Strikeouts minus walks', sub: 'per batter faced, higher is better', better: 'high', fmt: v => `${(v * 100).toFixed(1)}%`, rows: relief.filter(c => c.bf).map(c => ({ id: c.teamId, v: (c.k - c.bb) / c.bf, n: `${c.bf} batters` })) },
  ]
  return (
    <section className="bp-card bp-detail">
      <div className="bp-kicker">Matchup notes</div>
      <p className="bp-sub" style={{ marginTop: 4 }}>Every club, ranked four ways</p>
      <p className="bp-subq">One bar per club, longest at the top; the highlighted bar is this club. The first two describe how a club used its bullpen (neither end is better); the last two are results. Tap a bar for the club and its number.</p>
      <div className="bp-rk4">
        {sets.map(s => {
          const sorted = [...s.rows].sort((a, b) => (s.better === 'low' ? a.v - b.v : b.v - a.v))
          const lo = Math.min(0, ...sorted.map(r => r.v)), hi = Math.max(...sorted.map(r => r.v), 0.0001)
          const mid = sorted[Math.floor((sorted.length - 1) / 2)]
          return (
            <div key={s.title} className="bp-rkcol">
              <b style={{ fontSize: 13 }}>{s.title}</b>
              <div className="bp-foot" style={{ marginBottom: 6 }}>{s.sub}</div>
              {sorted.map((r, i) => {
                const t = style.get(r.id), on = r.id === current
                const left = ((Math.min(0, r.v) - lo) / (hi - lo)) * 100, width = (Math.abs(r.v) / (hi - lo)) * 100
                return (
                  <div key={r.id} className={`bp-rkrow${on ? ' on' : ''}`} onClick={() => onPick(r.id)}
                    data-tip={`${t?.name ?? r.id}: ${s.fmt(r.v)}
${i + 1} of ${sorted.length}${r.n ? ` · ${r.n}` : ''}`}>
                    <span className="ab">{t?.abbrev ?? r.id}</span>
                    <span className="tr">
                      {lo < 0 && <i className="z" style={{ left: `${((0 - lo) / (hi - lo)) * 100}%` }} />}
                      <i className="b" style={{ left: `${left}%`, width: `${Math.max(1, width)}%`, background: on ? (t?.primary ?? C.orange) : r.id === mid?.id ? C.mute : C.stone }} />
                    </span>
                    <span className="v num">{s.fmt(r.v)}</span>
                  </div>
                )
              })}
            </div>
          )
        })}
      </div>
      <p className="bp-foot" style={{ marginTop: 8 }}>The darker grey bar is the middle club. Matchup gap and top-3 share as in the chart above; runs and strikeouts minus walks count every relief appearance, for the club he pitched for that day.</p>
    </section>
  )
}

const gapOf = (c: ClubRow) => (c.obs - c.chance) * 100
const signed = (v: number) => `${v >= 0 ? '+' : ''}${v.toFixed(1)}`

/** "How the matchup gap works": the sum for the chosen club, then how to read big, near-zero and negative gaps (real clubs). Every number
 *  comes from the same ClubRow the chart and table use, so the explanation can never disagree with them. */
function GapExplainer({ sc, st, most, least, mid, style }: {
  sc: ClubRow; st: TeamStyle | undefined; most: ClubRow; least: ClubRow; mid: ClubRow; style: Map<number, TeamStyle>
}) {
  const name = (c: ClubRow) => style.get(c.teamId)?.short ?? c.team
  const gap = gapOf(sc)
  const Box = ({ v, l, tint }: { v: string; l: string; tint?: { bg: string; fg: string } }) => (
    <div className="bp-gx-box" style={tint ? { background: tint.bg, color: tint.fg, borderColor: tint.bg } : undefined}>
      <b className="num">{v}</b><span style={tint ? { color: tint.fg, opacity: 0.9 } : undefined}>{l}</span>
    </div>
  )
  const read: [ClubRow, string][] = [
    [most, 'Big and positive: relievers were often brought in to face same-side hitters, the classic "lefty to face the lefties" move.'],
    [mid, 'Near zero: relievers faced about the mix the lineup would give anyway. Handedness was not what decided who came in.'],
    [least, 'Low or negative: relievers faced no more same-side hitters than chance, or fewer.'],
  ]
  return (
    <section className="bp-card bp-gx">
      <div className="bp-kicker">How the matchup gap works</div>
      <p className="bp-sub" style={{ marginTop: 4 }}>Did relievers come in to face same-side hitters more often than chance?</p>
      <div className="bp-gx-sum">
        <Box v={pct(sc.obs)} l={`of the first 3 batters each ${name(sc)} reliever faced batted on his side (lefty v lefty, righty v righty)`} />
        <span className="bp-gx-op">−</span>
        <Box v={pct(sc.chance)} l="lineup alone: the share of the opponent's 9 starters on his side, what chance would give (switch hitters never count)" />
        <span className="bp-gx-op">=</span>
        <Box v={`${signed(gap)} pts`} l={`${name(sc)}'s matchup gap, over ${sc.n} relief entries (95% range ±${(1.96 * sc.gapSe * 100).toFixed(1)})`}
          tint={st ? { bg: st.primary, fg: st.text } : undefined} />
      </div>
      <div className="bp-gx-read">
        {read.map(([c, txt]) => (
          <div key={c.teamId} className="bp-gx-ex" style={{ borderLeftColor: style.get(c.teamId)?.primary ?? C.line }}>
            <b>{name(c)} <span className="num">{signed(gapOf(c))}</span></b>
            <span>{txt}</span>
          </div>
        ))}
      </div>
      <p className="bp-foot" style={{ margin: '8px 0 0' }}>
        &quot;Points&quot; because it is one share minus another: going from 45% to 47% is 2 points, not a 2% rise. Each club has only about 1,500 batters behind
        its number, so gaps within 2 or 3 points of each other are normal noise; tap a club on the chart to see its 95% range.
      </p>
    </section>
  )
}

/** A bar from the MLB average: orange to the right when above, blue to the left when below. */
function DivBar({ v, avg, span, label }: { v: number; avg: number; span: number; label: string }) {
  const d = v - avg, w = span ? Math.abs(d) / span * 50 : 0
  return (
    <span className="bp-div">
      <span className="bp-div-track">
        <span className="bp-div-mid" />
        <span style={{ position: 'absolute', top: 0, bottom: 0, left: d >= 0 ? '50%' : `${50 - w}%`, width: `${w}%`, background: d >= 0 ? C.orange : C.blue, borderRadius: 2 }} />
      </span>
      <b className="num">{label}</b>
    </span>
  )
}
