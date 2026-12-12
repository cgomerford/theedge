'use client'

// src/components/bullpen/tabs/FinderTab.tsx
//
// Bullpen Lab: "Which relievers elsewhere fit what this bullpen is short of?" As charts (George, 2026-12-10):
//   Where the club is thin: three bullets, the club against the MLB bullpen, each with its numbers.
//   Relievers on other clubs: a scatter of every reliever with 10+ relief entries, regressed strikeout-minus-walk rate across and the share of
//   his entries that met the High pressure rule up; colour = hand, size = batters faced, a dark ring = fits a thin spot; this club's own
//   relievers drawn as hollow rings for reference. Tap a dot for his card with Show math.
// Regression (CLAUDE.md 10.4): R(n) = n / (n + M), regressed = R x observed + (1 - R) x prior, n = batters faced, prior = the MLB reliever rate.
// A description of what each arm did, not a forecast. The full table sits under "Show the numbers".

import { useMemo, useState } from 'react'
import { CartesianGrid, ReferenceLine, ResponsiveContainer, Scatter, ScatterChart, XAxis, YAxis, ZAxis } from 'recharts'
import { C } from '@/components/team/ui'
import { TeamBadge } from '@/components/front-office/pitching/Avatar'
import type { LeagueReliever } from '@/lib/bullpen/data'
import type { TeamStyle } from '../LeagueView'
import { Grid, Key, Panel } from '../charts'
import { ip, pct, sum, type Game, type Node } from '../model'

const M = 150 // batters faced; our working stabilisation constant for K-BB% (K% settles near 70 BF, BB% near 170)
type Row = { r: LeagueReliever; obs: number; R: number; reg: number; fits: string[]; own: boolean }

export default function FinderTab({ relievers, teamId, club, games, byId, teams }: {
  relievers: LeagueReliever[]; teamId: number; club: string; games: Game[]; byId: Map<number, Node>; teams: TeamStyle[]
}) {
  const [hand, setHand] = useState<'any' | 'L' | 'R'>('any')
  const [usage, setUsage] = useState<'any' | 'low'>('any')
  const [pick, setPick] = useState<number | null>(null)
  const [showMath, setShowMath] = useState<number | null>(null)

  const lg = useMemo(() => {
    const bf = sum(relievers, r => r.bf), kbb = bf ? (sum(relievers, r => r.k) - sum(relievers, r => r.bb)) / bf : 0
    const hp = sum(relievers, r => r.hp), hpL = sum(relievers.filter(r => r.hand === 'L'), r => r.hp)
    return { kbb, hpL: hp ? hpL / hp : 0, irs: sum(relievers, r => r.ir) ? sum(relievers, r => r.irs) / sum(relievers, r => r.ir) : 0 }
  }, [relievers])

  const relief = games.flatMap(g => g.p.filter(a => !a.gs))
  const hpApps = relief.filter(a => a.pr === 2)
  const hpL = hpApps.length ? hpApps.filter(a => a.hand === 'L').length / hpApps.length : 0
  const top3 = [...new Set(hpApps.map(a => a.id))].map(id => ({ id, rows: relief.filter(a => a.id === id), n: hpApps.filter(a => a.id === id).length })).sort((a, b) => b.n - a.n).slice(0, 3)
  const top3Rows = top3.flatMap(t => t.rows), top3Bf = sum(top3Rows, a => a.bf)
  const top3Kbb = top3Bf ? (sum(top3Rows, a => a.k) - sum(top3Rows, a => a.bb)) / top3Bf : 0
  const ir = sum(relief, a => a.ir), irs = sum(relief, a => a.irs)

  const thin = [
    { label: 'High-pressure entries to lefties', v: hpL, m: lg.hpL, short: hpL < lg.hpL - 0.05, n: `${hpApps.length} high-pressure entries`, low: false },
    { label: `Strikeouts minus walks, ${club} top 3 high-pressure arms`, v: top3Kbb, m: lg.kbb, short: top3Kbb < lg.kbb, n: `${top3Bf} batters faced · MLB = all relievers`, low: false },
    { label: 'Inherited runners who scored', v: ir ? irs / ir : 0, m: lg.irs, short: ir > 0 && irs / ir > lg.irs + 0.03, n: `${irs} of ${ir}`, low: true },
  ]

  const all: Row[] = relievers.map(r => {
    const obs = r.bf ? (r.k - r.bb) / r.bf : 0, R = r.bf / (r.bf + M), reg = R * obs + (1 - R) * lg.kbb
    const fits: string[] = []
    if (r.teamId !== teamId) {
      if (thin[0].short && r.hand === 'L') fits.push('Lefty')
      if (thin[1].short && reg > top3Kbb) fits.push(`K−BB above ${club} top 3`)
      if (thin[2].short && r.ir >= 5 && r.irs / r.ir < lg.irs) fits.push('Strands inherited runners')
    }
    return { r, obs, R, reg, fits, own: r.teamId === teamId }
  })
  const pass = (x: Row) => (hand === 'any' || x.r.hand === hand) && (usage === 'any' || x.r.hp / x.r.apps < 0.15)
  const others = all.filter(x => !x.own && pass(x))
  const own = all.filter(x => x.own)
  const rows = [...others].sort((a, b) => b.fits.length - a.fits.length || b.reg - a.reg).slice(0, 40)
  const pt = (x: Row) => ({ x: Math.round(x.reg * 1000) / 10, y: Math.round((x.r.hp / x.r.apps) * 1000) / 10, z: x.r.bf, row: x })
  const sel = all.find(x => x.r.id === pick) ?? rows[0] ?? null
  const abbrev = new Map(teams.map(t => [t.id, t.abbrev]))
  const xs = all.map(x => x.reg * 100), ys = all.map(x => (x.r.hp / x.r.apps) * 100)
  const x0 = Math.floor(Math.min(...xs, 0) / 5) * 5, x1 = Math.ceil(Math.max(...xs, 20) / 5) * 5, y1 = Math.ceil(Math.max(...ys, 30) / 10) * 10

  const Dot = (props: { cx?: number; cy?: number; payload?: { row: Row; z: number } }) => {
    const { cx = 0, cy = 0, payload } = props
    if (!payload) return <g />
    const x = payload.row, r = 3 + Math.sqrt(payload.z) / 4, on = x.r.id === sel?.r.id
    const fill = x.own ? C.card : x.r.hand === 'L' ? C.blue : C.orange
    return (
      <g style={{ cursor: 'pointer' }} onClick={() => setPick(x.r.id)}>
        <circle cx={cx} cy={cy} r={Math.max(r, 10)} style={{ fill: 'transparent' }} />
        <circle cx={cx} cy={cy} r={r} strokeWidth={on ? 3 : x.own ? 2 : x.fits.length ? 2 : 1}
          style={{ fill, fillOpacity: x.own ? 1 : x.fits.length ? 0.9 : 0.45, stroke: on ? C.ink : x.own ? C.ink : x.fits.length ? C.ink : C.card }} />
        {(on || x.own) && <text x={cx + r + 3} y={cy + 4} fontSize={10} fontWeight={800} stroke={C.card} strokeWidth={3} paintOrder="stroke" style={{ fill: C.ink }}>{x.r.name.split(' ').slice(-1)[0]}</text>}
      </g>
    )
  }

  const MathLine = ({ x }: { x: Row }) => (
    <p className="bp-foot" style={{ color: C.body, fontSize: 12, margin: '8px 0 0' }}>
      n = {x.r.bf} batters faced · strikeouts {x.r.k} − walks {x.r.bb} = {x.r.k - x.r.bb} · observed {pct(x.obs)} · M = {M} · R = n / (n + M) = {x.R.toFixed(2)} ·
      prior = MLB reliever K−BB% {pct(lg.kbb)} · regressed = {x.R.toFixed(2)} × {pct(x.obs)} + {(1 - x.R).toFixed(2)} × {pct(lg.kbb)} = <b>{pct(x.reg)}</b>
    </p>
  )

  return (
    <Grid>
      <Panel wide kicker="Where they're vulnerable" title={`Where the ${club} bullpen is thin`}
        q="Three counts set against the whole MLB bullpen."
        tip="Dark tick = MLB; dot = this club. An orange top edge marks where the club is on the short side; only those spots tag arms as fits below.">
        <div className="bp-bullets">
          {thin.map(t => {
            const span = Math.max(0.5, Math.ceil(Math.max(t.v, t.m) * 1.4 * 10) / 10)
            return (
              <div key={t.label} className="bp-bullet" style={{ borderTopColor: t.short ? C.orange : C.line }}>
                <div className="l">{t.label}</div>
                <div className="v num" style={{ color: t.short ? C.orangeText : C.ink }}>{pct(t.v)}</div>
                <div className="bp-btrack">
                  <span className="m" style={{ left: `${(t.m / span) * 100}%` }} data-tip={`MLB: ${pct(t.m)}`} />
                  <span className="me" style={{ left: `${Math.min(100, (t.v / span) * 100)}%`, background: t.short ? C.orange : C.stone }} data-tip={`${club}: ${pct(t.v)}\n${t.n}`} />
                </div>
                <div className="bp-baxis"><span>0%</span><span>{Math.round(span * 100)}%</span></div>
                <div className="bp-foot">MLB {pct(t.m)} · {t.n}{t.low ? ' · lower is better' : ''}</div>
              </div>
            )
          })}
        </div>
        {top3.length > 0 && <p className="bp-foot" style={{ marginTop: 8 }}>{club} top 3 high-pressure arms: {top3.map(t => `${byId.get(t.id)?.name ?? t.id} (${t.n})`).join(', ')}.</p>}
      </Panel>

      <Panel wide kicker="Matchup notes" title="Relievers on other clubs"
        q={`Who strikes batters out and limits walks, and how much did his own club trust him in tight spots? Arms that fit a ${club} thin spot are ringed.`}
        head={<div className="bp-fchips">
          {(['any', 'L', 'R'] as const).map(h => <button key={h} className={`bp-fchip ${hand === h ? 'on' : ''}`} onClick={() => setHand(h)}>{h === 'any' ? 'Either hand' : h === 'L' ? 'Lefties' : 'Righties'}</button>)}
          <button className={`bp-fchip ${usage === 'low' ? 'on' : ''}`} onClick={() => setUsage(usage === 'low' ? 'any' : 'low')}>Rarely in high-pressure spots</button>
        </div>}
        tip={`Across = strikeout-minus-walk rate pulled toward the MLB reliever rate for small samples (so a hot month on 40 batters does not look like a full season); up = share of his entries that met the High pressure rule. Bigger dot = more batters faced. Hollow rings with names = the ${club}’s own relievers, for reference. Tap a dot.`}
        how={['The dashed lines are the MLB reliever rate across and the middle reliever up.', 'Upper right: good rates and often used in tight spots. Lower right: good rates, rarely used in tight spots by their own club.']}
        numbers={<table>
          <thead><tr><th>Pitcher</th><th>Club</th><th>Hand</th><th className="r">Entries</th><th className="r">IP</th><th className="r">K−BB%</th><th className="r">Regressed</th><th className="r">Runs / 9</th><th className="r">Inherited scored</th><th className="r">High-pressure entries</th><th className="r">7th or later</th><th>Fits</th><th /></tr></thead>
          <tbody>{rows.map(x => [
            <tr key={x.r.id}>
              <td style={{ fontWeight: 700 }}>{x.r.name}</td>
              <td><span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}><TeamBadge id={x.r.teamId} size={20} />{x.r.team}</span></td>
              <td>{x.r.hand}</td><td className="r num">{x.r.apps}</td><td className="r num">{ip(x.r.outs)}</td>
              <td className="r num">{pct(x.obs)}</td><td className="r num" style={{ fontWeight: 800, color: x.reg > lg.kbb ? C.orangeText : C.body }}>{pct(x.reg)}</td>
              <td className="r num">{x.r.outs ? (x.r.r * 27 / x.r.outs).toFixed(2) : '–'}</td><td className="r num">{x.r.ir ? `${x.r.irs}/${x.r.ir}` : '–'}</td>
              <td className="r num">{x.r.hp} ({pct(x.r.hp / x.r.apps)})</td><td className="r num">{pct(x.r.late / x.r.apps)}</td>
              <td style={{ whiteSpace: 'nowrap' }}>{x.fits.join(' · ')}</td>
              <td><button className="bp-linkbtn" onClick={() => setShowMath(showMath === x.r.id ? null : x.r.id)}>{showMath === x.r.id ? 'Hide math' : 'Show math'}</button></td>
            </tr>,
            showMath === x.r.id && <tr key={`${x.r.id}-m`}><td colSpan={13} className="bp-math"><MathLine x={x} /></td></tr>,
          ])}</tbody>
        </table>}
        src={`Relievers with 10+ relief entries this season; his club is the one he pitched for most recently. Fits: Lefty = left-handed; K−BB above the top 3 = his regressed rate beats the ${club} top 3 high-pressure arms; Strands inherited runners = 5+ inherited, fewer scored than the MLB rate. M = ${M} batters faced is our working stabilisation constant. Contracts, health and options are not in these numbers.`}>
        <Key items={[[C.orange, 'Right-handed', 'dot'], [C.blue, 'Left-handed', 'dot'], [C.ink, 'Fits a thin spot', 'ring'], [C.ink, `${club} reliever`, 'ring']]} />
        <div className="bp-scroll"><div style={{ minWidth: 560, height: 460 }}>
          <ResponsiveContainer width="100%" height="100%">
            <ScatterChart margin={{ top: 12, right: 24, bottom: 32, left: 4 }}>
              <CartesianGrid style={{ stroke: C.line }} />
              <XAxis type="number" dataKey="x" domain={[x0, x1]} tickFormatter={v => `${v}%`} tick={{ fontSize: 11, fill: C.mute }} stroke={C.lineStrong}
                label={{ value: 'Strikeouts minus walks, regressed →', position: 'bottom', offset: 12, fontSize: 12, fontWeight: 700, fill: C.body }} />
              <YAxis type="number" dataKey="y" domain={[0, y1]} tickFormatter={v => `${v}%`} tick={{ fontSize: 11, fill: C.mute }} stroke={C.lineStrong} width={48}
                label={{ value: 'High-pressure share of entries →', angle: -90, position: 'insideLeft', offset: 8, dy: 100, fontSize: 12, fontWeight: 700, fill: C.body }} />
              <ZAxis type="number" dataKey="z" range={[20, 200]} />
              <ReferenceLine x={Math.round(lg.kbb * 1000) / 10} strokeDasharray="4 4" style={{ stroke: C.stone }} />
              <ReferenceLine y={Math.round(([...ys].sort((a, b) => a - b)[Math.floor(ys.length / 2)] ?? 0) * 10) / 10} strokeDasharray="4 4" style={{ stroke: C.stone }} />
              <Scatter data={others.map(pt)} shape={Dot} isAnimationActive={false} />
              <Scatter data={own.map(pt)} shape={Dot} isAnimationActive={false} />
            </ScatterChart>
          </ResponsiveContainer>
        </div></div>
        {sel && (
          <div className="bp-pick">
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <TeamBadge id={sel.r.teamId} size={28} />
              <b style={{ fontSize: 15 }}>{sel.r.name}</b>
              <span className="bp-tag">{sel.r.hand}HP · {abbrev.get(sel.r.teamId) ?? sel.r.team}</span>
              {sel.fits.map(f => <span key={f} className="bp-tag" style={{ background: C.orangeTint, color: C.orangeText }}>{f}</span>)}
            </div>
            <div className="num" style={{ marginTop: 4, color: C.body }}>
              {sel.r.apps} relief entries · {ip(sel.r.outs)} IP · runs per 9 {sel.r.outs ? (sel.r.r * 27 / sel.r.outs).toFixed(2) : '–'} · K−BB {pct(sel.obs)} (regressed <b style={{ color: C.ink }}>{pct(sel.reg)}</b>) ·
              {' '}{sel.r.hp} high-pressure entries ({pct(sel.r.hp / sel.r.apps)}) · inherited {sel.r.ir ? `${sel.r.irs} of ${sel.r.ir} scored` : 'none'}
            </div>
            <details className="bp-read"><summary>Show math</summary><MathLine x={sel} /></details>
          </div>
        )}
      </Panel>
    </Grid>
  )
}
