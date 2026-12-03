'use client'

// src/components/situational-craft/DangerZone.tsx
//
// "The tag-up danger zone": for a caught fly with a runner on third and one out, the chance the runner scores (or the expected run change) by distance, for a weak arm, the measured league-average arm at the
// chosen spot, an elite arm and a custom arm. Reads src/lib/situational-craft/sacfly_danger_zone_grid.json (Model B, pipeline/export_v2.py; code-split import, no service call). The band marks 230-285 ft, where
// the arm moves the result most; the dashed marker is the 50/50 distance at the average arm, which moves with runner speed and field sector. Describes past plays.

import { useEffect, useMemo, useState } from 'react'
import { CartesianGrid, Line, LineChart, ReferenceArea, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { breakEven, flyRuns, pScore, type DangerGrid } from '@/lib/situational-craft/sim4c'
import { BODY, GREY, INK, LINE, ORANGE, ORANGE_TEXT, SOFT } from '../spray-lab/format'

const WEAK = 80, ELITE = 98
// 2026 arm strength from Baseball Savant's outfield arm leaderboard (checked 2026-11-20)
const NAMED: { label: string; mph: number }[] = [{ label: 'Jac Caglianone 98.7', mph: 98.7 }, { label: 'Juan Soto 85.7', mph: 85.7 }]
const field: React.CSSProperties = { padding: '7px 9px', border: `1px solid ${LINE}`, borderRadius: 4, fontFamily: 'inherit', fontSize: 13.5, background: '#fff', color: INK }
const chip = (on: boolean): React.CSSProperties => ({ padding: '5px 10px', borderRadius: 6, fontSize: 12.5, fontWeight: 700, border: `1px solid ${on ? INK : LINE}`, background: on ? INK : '#fff', color: on ? '#fff' : INK, cursor: 'pointer', fontFamily: 'inherit' })

export default function DangerZone() {
  const [g, setG] = useState<DangerGrid | null>(null)
  const [err, setErr] = useState(false)
  const [sector, setSector] = useState('CF')
  const [speed, setSpeed] = useState(27)
  const [custom, setCustom] = useState(92)
  const [mode, setMode] = useState<'p' | 'runs'>('p')
  const [at, setAt] = useState(260)

  useEffect(() => {
    let live = true
    import('@/lib/situational-craft/sacfly_danger_zone_grid.json').then(m => { if (live) setG(m.default as unknown as DangerGrid) }).catch(() => { if (live) setErr(true) })
    return () => { live = false }
  }, [])

  const avg = g ? (sector === 'LF' ? g.arm_baselines.lf : sector === 'RF' ? g.arm_baselines.rf : g.arm_baselines.cf) : 87.3
  const data = useMemo(() => {
    if (!g) return []
    const y = (p: number) => (mode === 'p' ? p * 100 : flyRuns(g, p))
    const out = []
    for (let d = g.dist[0]; d <= g.dist[g.dist.length - 1]; d += 2) {
      out.push({ d, weak: y(pScore(g, sector, d, WEAK, speed)), avg: y(pScore(g, sector, d, avg, speed)), elite: y(pScore(g, sector, d, ELITE, speed)), custom: y(pScore(g, sector, d, custom, speed)) })
    }
    return out
  }, [g, sector, speed, custom, avg, mode])
  const be = g ? breakEven(g, sector, avg, speed) : null

  if (err) return <p style={{ margin: 0, fontSize: 14, color: BODY }}>The chart could not load its lookup table just now. Try again shortly.</p>
  if (!g) return <p style={{ margin: 0, fontSize: 14, color: BODY }}>Loading the lookup table…</p>
  const pw = pScore(g, sector, at, WEAK, speed), pa = pScore(g, sector, at, avg, speed), pe = pScore(g, sector, at, ELITE, speed), pc = pScore(g, sector, at, custom, speed)
  const gapRuns = flyRuns(g, pw) - flyRuns(g, pe)
  const fmt = (v: number) => (mode === 'p' ? `${v.toFixed(0)}%` : `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(2)}`)

  return (
    <div>
      <style>{'.dz{display:grid;grid-template-columns:minmax(0,1fr) 300px;gap:22px}@media(max-width:1000px){.dz{grid-template-columns:minmax(0,1fr)}}'}</style>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, alignItems: 'center', marginBottom: 12 }}>
        <div role="group" aria-label="Field sector" style={{ display: 'flex', gap: 6 }}>{['LF', 'CF', 'RF'].map(s => <button key={s} type="button" style={chip(sector === s)} onClick={() => setSector(s)} aria-pressed={sector === s}>{s}</button>)}</div>
        <div role="group" aria-label="Chart shows" style={{ display: 'flex', gap: 6 }}>
          <button type="button" style={chip(mode === 'p')} onClick={() => setMode('p')} aria-pressed={mode === 'p'}>Chance he scores</button>
          <button type="button" style={chip(mode === 'runs')} onClick={() => setMode('runs')} aria-pressed={mode === 'runs'}>Expected runs</button>
        </div>
        <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 700, color: INK }}>Runner speed
          <input type="range" min={23} max={30.5} step={0.5} value={speed} onChange={e => setSpeed(Number(e.target.value))} style={{ accentColor: ORANGE }} />
          <span style={{ fontVariantNumeric: 'tabular-nums', minWidth: 58 }}>{speed.toFixed(1)} ft/s</span>
        </label>
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', marginBottom: 12 }}>
        <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 700, color: INK }}>Custom outfielder arm
          <input type="range" min={78} max={100} step={0.1} value={custom} onChange={e => setCustom(Number(e.target.value))} style={{ accentColor: ORANGE }} />
          <span style={{ fontVariantNumeric: 'tabular-nums', minWidth: 62 }}>{custom.toFixed(1)} mph</span>
        </label>
        {[{ label: `LF avg ${g.arm_baselines.lf.toFixed(1)}`, mph: g.arm_baselines.lf }, { label: `CF avg ${g.arm_baselines.cf.toFixed(1)}`, mph: g.arm_baselines.cf }, { label: `RF avg ${g.arm_baselines.rf.toFixed(1)}`, mph: g.arm_baselines.rf }, ...NAMED].map(c => (
          <button key={c.label} type="button" style={chip(Math.abs(custom - c.mph) < 0.05)} onClick={() => setCustom(Math.round(c.mph * 10) / 10)}>{c.label}</button>
        ))}
      </div>

      <div className="dz">
        <div style={{ minWidth: 0 }}>
          <div style={{ width: '100%', height: 380 }}>
            <ResponsiveContainer>
              <LineChart data={data} margin={{ top: 10, right: 18, bottom: 26, left: 4 }}
                onMouseMove={(s: unknown) => { const l = Number((s as { activeLabel?: number | string })?.activeLabel); if (Number.isFinite(l)) setAt(l) }}>
                <CartesianGrid stroke={SOFT} />
                <ReferenceArea x1={230} x2={285} fill={ORANGE} fillOpacity={0.08} label={{ value: 'The arm danger zone, 230-285 ft', position: 'insideTop', fontSize: 11, fill: ORANGE_TEXT }} />
                {be != null && <ReferenceLine x={be} stroke={INK} strokeDasharray="4 3" label={{ value: `50/50 at ${be} ft`, position: 'insideBottomRight', fontSize: 11, fill: INK }} />}
                <ReferenceLine x={at} stroke={GREY} />
                <XAxis type="number" dataKey="d" domain={[200, 340]} ticks={[200, 220, 240, 260, 280, 300, 320, 340]} tick={{ fontSize: 11, fill: BODY }} label={{ value: 'Fly ball distance (ft)', position: 'bottom', offset: 6, fontSize: 11, fill: BODY }} />
                <YAxis domain={mode === 'p' ? [0, 100] : [-0.6, 0.25]} tickFormatter={(v: number) => (mode === 'p' ? `${v}%` : v.toFixed(1))} tick={{ fontSize: 11, fill: BODY }} width={44} />
                <Tooltip content={() => null} cursor={false} />
                <Line dataKey="weak" stroke="#5C6B73" strokeWidth={2} dot={false} isAnimationActive={false} name={`Weak arm ${WEAK}`} />
                <Line dataKey="avg" stroke={INK} strokeWidth={3} strokeDasharray="7 4" dot={false} isAnimationActive={false} name="League average" />
                <Line dataKey="elite" stroke="#B83B1A" strokeWidth={2} dot={false} isAnimationActive={false} name={`Elite arm ${ELITE}`} />
                <Line dataKey="custom" stroke={ORANGE} strokeWidth={3} dot={false} isAnimationActive={false} name="Custom arm" />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, fontSize: 12.5, color: BODY, marginTop: 2 }}>
            {[{ c: '#5C6B73', t: `Weak arm, ${WEAK} mph` }, { c: INK, t: `League average ${sector}, ${avg.toFixed(1)} mph (dashed)` }, { c: '#B83B1A', t: `Elite arm, ${ELITE} mph` }, { c: ORANGE, t: `Custom, ${custom.toFixed(1)} mph` }].map(x => (
              <span key={x.t} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><span style={{ width: 18, height: 3, background: x.c, display: 'inline-block' }} />{x.t}</span>
            ))}
          </div>
        </div>
        <div style={{ border: `1px solid ${LINE}`, borderRadius: 6, padding: '12px 14px', background: '#fff', alignSelf: 'start' }}>
          <div style={{ fontSize: 11, letterSpacing: '.12em', fontWeight: 800, color: ORANGE_TEXT, textTransform: 'uppercase' }}>At {at} ft to {sector}</div>
          <table style={{ width: '100%', borderCollapse: 'collapse', marginTop: 6 }}>
            <tbody>
              {[{ t: `Weak ${WEAK}`, p: pw }, { t: `Average ${avg.toFixed(1)}`, p: pa }, { t: `Elite ${ELITE}`, p: pe }, { t: `Custom ${custom.toFixed(1)}`, p: pc }].map(r => (
                <tr key={r.t}><td style={{ padding: '4px 0', fontSize: 13, color: BODY }}>{r.t} mph</td>
                  <td style={{ padding: '4px 0', textAlign: 'right', fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}>{(r.p * 100).toFixed(0)}%</td>
                  <td style={{ padding: '4px 0 4px 10px', textAlign: 'right', color: BODY, fontVariantNumeric: 'tabular-nums', fontSize: 13 }}>{fmt(mode === 'p' ? r.p * 100 : flyRuns(g, r.p))}{mode === 'p' ? '' : ' runs'}</td></tr>
              ))}
            </tbody>
          </table>
          <div style={{ marginTop: 8, padding: '8px 10px', background: SOFT, borderRadius: 6, fontSize: 13, lineHeight: 1.5, color: INK }}>
            Weak arm vs elite arm: <b style={{ fontVariantNumeric: 'tabular-nums' }}>{gapRuns >= 0 ? '+' : '−'}{Math.abs(gapRuns).toFixed(3)} runs</b> on the same fly.
          </div>
          <p style={{ margin: '8px 0 0', fontSize: 12.5, lineHeight: 1.5, color: BODY }}>xRE24 neutral credits the hitter along the dashed line only: the same fly is worth the same to him whoever is throwing.</p>
          <p style={{ margin: '6px 0 0', fontSize: 12, color: BODY }}>Move across the chart to read any distance.</p>
        </div>
      </div>
      <p style={{ margin: '10px 0 0', fontSize: 11.5, lineHeight: 1.55, color: GREY, maxWidth: 1000 }}>
        Source and method: Statcast caught outfield flies (150 ft and deeper) with a runner on third and fewer than two outs, 2021-{g.season_matrices}. A gradient-boosted classifier of “the runner scored” on distance, launch angle,
        direction, runner sprint speed, outfield arm strength and range, and ballpark, with physics constraints (deeper and faster never lower the chance; stronger arms and more range never raise it). One out, 0 OAA, every park averaged;
        all three outfielders at the arm shown. A runner who does not score is valued as holding third. League-average arms are measured from Savant for {g.season_matrices}. Model estimate.
      </p>
    </div>
  )
}
