'use client'

// src/components/pitch-shape/dash/DialStudio.tsx
//
// "Dial in a shape" (George, 2026-12-11): pick a pitcher and one of his pitches, then move its ride, run, arm angle and speed and see, as you move, what league pitches
// at that setting have actually produced, next to what they produced at his current setting; the arm figure from the Pitching Lab moving with the arm angle; the pitchers who throw
// near the dial and the other pitches they throw, because a shape's results lean on the rest of the arsenal.
//
// Nothing here forecasts. Every figure is a count of what happened to league pitches inside a window around a setting (the 2 in ride x 2 in run x 10 degree x 2 mph bins of
// pitch_shape_bins, the same pack the map's dial uses), with the sample shown and thin cells left blank. A setting nobody has thrown says so instead of filling a number in.
// State lives in the address (who, hb, ivb, arm, mph) via replaceState, so the link copies. Plain props in, no fetching.
import { useEffect, useMemo, useRef, useState } from 'react'
import { C } from '@/components/team/ui'
import { ReleaseFigure } from '@/components/pitching-lab/dashboard/ArsenalCharts'
import type { ReleaseSpot } from '@/lib/pitching-lab/arsenal'
import type { FinderPack } from './dashCharts'
import { DIAL_INFO, DIAL_MEASURES, fmtDial, fmtDialDelta, type DialMeasure } from './dialMap'

export type DialRow = { id: number; name: string; team: string; hb: number; ivb: number; velo: number | null; slot: number | null; n: number; whiff: number | null; swings: number; xwoba: number | null; pa: number; saved: number | null }
export type DialArs = { id: number; t: string; n: number; s: number; velo: number; ivb: number; hb: number; slot: number }
export type DialInit = { who: number | null; hb: number | null; ivb: number | null; arm: number | null; mph: number | null }
type Pt = { hb: number; ivb: number; arm: number; mph: number }

// the windows around a setting: a bin counts when its centre is within WIN_SHAPE in of the ride / run, its 10 degree band overlaps arm +/- WIN_ARM, its 2 mph band overlaps mph +/- WIN_MPH
const WIN_SHAPE = 2, WIN_ARM = 5, WIN_MPH = 1
/** a pitcher counts as "near the dial" inside these */
const NEAR = { shape: 2.5, arm: 10, mph: 2.5 }

type Res = { v: number | null; n: number }
function resultsAt(pack: FinderPack, p: Pt): { by: Record<DialMeasure, Res>; pitches: number } {
  const s = new Array(12).fill(0)
  for (const r of pack.rows) {
    const ivbC = r[2] * pack.binIvb + pack.binIvb / 2, hbC = r[3] * pack.binHb + pack.binHb / 2
    if (Math.abs(ivbC - p.ivb) > WIN_SHAPE || Math.abs(hbC - p.hb) > WIN_SHAPE) continue
    if (!(r[0] < p.arm + WIN_ARM && r[0] + 10 > p.arm - WIN_ARM)) continue
    if (!(r[1] < p.mph + WIN_MPH && r[1] + 2 > p.mph - WIN_MPH)) continue
    for (let j = 4; j < 12; j++) s[j] += r[j]
  }
  const by = {} as Record<DialMeasure, Res>
  for (const k of DIAL_MEASURES) {
    const inf = DIAL_INFO[k], den = s[inf.den], num = s[inf.num] / (inf.scaled ?? 1)
    by[k] = { v: den >= inf.gate ? num / den : null, n: Math.round(den) }
  }
  return { by, pitches: s[4] }
}

const r1 = (v: number) => Math.round(v * 10) / 10
const n0 = (v: number) => Math.round(v).toLocaleString('en-US')
const pctTxt = (v: number | null) => (v == null ? '—' : `${(100 * v).toFixed(0)}%`)
const f3 = (v: number | null) => (v == null ? '—' : v.toFixed(3).replace(/^0/, ''))

export default function DialStudio({ pack, rows, ars, type, lc, hand, centre, init, names, lockedNote, pitchHref, typeLabel }: {
  pack: FinderPack; rows: DialRow[]; ars: DialArs[]; type: string; lc: string; hand: 'L' | 'R'; centre: { hb: number; ivb: number }; init: DialInit
  names: Record<string, string>; lockedNote: boolean; /** a link with __ID__ where the pitcher's id goes (a function cannot cross from the server) */ pitchHref: string; typeLabel: string
}) {
  const byId = useMemo(() => new Map(rows.map(r => [r.id, r])), [rows])
  const med = (xs: number[], d: number) => (xs.length ? [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)] : d)
  const lg = useMemo(() => ({ arm: med(rows.flatMap(r => (r.slot == null ? [] : [r.slot])), 40), mph: med(rows.flatMap(r => (r.velo == null ? [] : [r.velo])), 93) }), [rows]) // eslint-disable-line react-hooks/exhaustive-deps
  const [who, setWho] = useState<number | null>(init.who != null && byId.has(init.who) ? init.who : null)
  const him = who != null ? byId.get(who) ?? null : null
  const start = (r: DialRow | null): Pt => ({ hb: r ? r1(r.hb) : r1(centre.hb), ivb: r ? r1(r.ivb) : r1(centre.ivb), arm: r?.slot != null ? Math.round(r.slot) : Math.round(lg.arm), mph: r?.velo != null ? r1(r.velo) : r1(lg.mph) })
  const [cur, setCur] = useState<Pt>(() => ({ ...start(him), ...(init.hb != null ? { hb: init.hb } : {}), ...(init.ivb != null ? { ivb: init.ivb } : {}), ...(init.arm != null ? { arm: init.arm } : {}), ...(init.mph != null ? { mph: init.mph } : {}) }))
  const home = useMemo(() => start(him), [him]) // eslint-disable-line react-hooks/exhaustive-deps
  const [query, setQuery] = useState(him?.name ?? '')

  // the address follows the dial (replaceState: no history entry per drag)
  useEffect(() => {
    const u = new URL(window.location.href)
    if (who != null) u.searchParams.set('who', String(who)); else u.searchParams.delete('who')
    u.searchParams.set('hb', String(cur.hb)); u.searchParams.set('ivb', String(cur.ivb)); u.searchParams.set('arm', String(cur.arm)); u.searchParams.set('mph', String(cur.mph))
    window.history.replaceState(null, '', u.toString())
  }, [who, cur])

  const choose = (r: DialRow | null) => { setWho(r ? r.id : null); setQuery(r?.name ?? ''); setCur(start(r)) }
  const onQuery = (v: string) => { setQuery(v); const m = rows.find(r => r.name.toLowerCase() === v.trim().toLowerCase()); if (m) choose(m) }

  // ---- ranges for the sliders ----
  const rg = useMemo(() => {
    const ext = (f: (r: DialRow) => number | null, pad: number, lo: number, hi: number) => { const v = rows.flatMap(r => { const x = f(r); return x == null ? [] : [x] }); return v.length ? [Math.max(lo, Math.floor(Math.min(...v) - pad)), Math.min(hi, Math.ceil(Math.max(...v) + pad))] as [number, number] : [lo, hi] as [number, number] }
    return { ivb: ext(r => r.ivb, 4, -10, 30), hb: ext(r => r.hb, 4, -30, 30), arm: [10, 85] as [number, number], mph: ext(r => r.velo, 3, 60, 105) }
  }, [rows])

  // ---- results at the dial and at his current setting ----
  const here = useMemo(() => resultsAt(pack, cur), [pack, cur])
  const was = useMemo(() => (him ? resultsAt(pack, home) : null), [pack, him, home])
  const leagueAll = useMemo(() => {
    const s = new Array(12).fill(0)
    for (const r of pack.rows) for (let j = 4; j < 12; j++) s[j] += r[j]
    const o = {} as Record<DialMeasure, number | null>
    for (const k of DIAL_MEASURES) { const inf = DIAL_INFO[k]; o[k] = s[inf.den] >= inf.gate ? s[inf.num] / (inf.scaled ?? 1) / s[inf.den] : null }
    return o
  }, [pack])

  // ---- pitchers near the dial, and what else they throw ----
  const near = useMemo(() => rows.filter(r => r.id !== who && r.velo != null && r.slot != null
    && Math.abs(r.hb - cur.hb) <= NEAR.shape && Math.abs(r.ivb - cur.ivb) <= NEAR.shape && Math.abs((r.slot as number) - cur.arm) <= NEAR.arm && Math.abs((r.velo as number) - cur.mph) <= NEAR.mph)
    .map(r => ({ r, d: Math.hypot((r.hb - cur.hb) / NEAR.shape, (r.ivb - cur.ivb) / NEAR.shape, ((r.slot as number) - cur.arm) / NEAR.arm, ((r.velo as number) - cur.mph) / NEAR.mph) }))
    .sort((a, b) => a.d - b.d), [rows, who, cur])
  const arsOf = useMemo(() => { const m = new Map<number, DialArs[]>(); for (const a of ars) (m.get(a.id) ?? (m.set(a.id, []), m.get(a.id)!)).push(a); for (const l of m.values()) l.sort((x, y) => y.s - x.s); return m }, [ars])
  const others = (id: number) => (arsOf.get(id) ?? []).filter(a => a.t !== type)
  const mix = useMemo(() => {
    // average usage of each other pitch among the pitchers near the dial (0 for those who do not throw it)
    const types = new Map<string, number>()
    for (const { r } of near) for (const a of others(r.id)) types.set(a.t, (types.get(a.t) ?? 0) + a.s)
    const out = [...types.entries()].map(([t, sum]) => ({ t, avg: near.length ? sum / near.length : 0 })).sort((a, b) => b.avg - a.avg)
    return out
  }, [near, arsOf, type]) // eslint-disable-line react-hooks/exhaustive-deps
  const mine = him ? others(him.id) : []

  // ---- the movement picture (drag the dot) ----
  const W = 320, M = 30
  const sx = (hb: number) => M + ((hb - rg.hb[0]) / (rg.hb[1] - rg.hb[0])) * (W - M - 8), sy = (ivb: number) => W - M - ((ivb - rg.ivb[0]) / (rg.ivb[1] - rg.ivb[0])) * (W - M - 8)
  const box = useRef<SVGSVGElement>(null), drag = useRef(false)
  const move = (e: React.PointerEvent) => {
    if (!drag.current || !box.current) return
    const b = box.current.getBoundingClientRect(), x = ((e.clientX - b.left) / b.width) * W, y = ((e.clientY - b.top) / b.height) * W
    const hb = rg.hb[0] + ((x - M) / (W - M - 8)) * (rg.hb[1] - rg.hb[0]), ivb = rg.ivb[0] + ((W - M - y) / (W - M - 8)) * (rg.ivb[1] - rg.ivb[0])
    setCur(c => ({ ...c, hb: r1(Math.max(rg.hb[0], Math.min(rg.hb[1], hb))), ivb: r1(Math.max(rg.ivb[0], Math.min(rg.ivb[1], ivb))) }))
  }
  const ticks = (a: number, b: number, step: number) => { const t: number[] = []; for (let v = Math.ceil(a / step) * step; v <= b; v += step) t.push(v); return t }

  // ---- the arm figure: shoulder centered on the rubber, hand swings to 3B side (RHP) or 1B side (LHP) ----
  const g = hand === 'R' ? 1 : -1
  const hand0 = (arm: number) => { const a = (arm * Math.PI) / 180; return { x: -g * 2.1 * Math.cos(a), z: 4.5 + 2.1 * Math.sin(a) } }
  const spots: ReleaseSpot[] = [
    { code: type, n: 1, x: hand0(cur.arm).x, z: hand0(cur.arm).z, arm: cur.arm, ext: null, pts: [] },
    ...(him ? [{ code: 'cur', n: 1, x: hand0(home.arm).x, z: hand0(home.arm).z, arm: home.arm, ext: null, pts: [] as [number, number][] }] : []),
  ]

  const moved = him && (cur.hb !== home.hb || cur.ivb !== home.ivb || cur.arm !== home.arm || cur.mph !== home.mph)
  const delta = (a: number, b: number, unit: string, d = 1) => `${a - b >= 0 ? '+' : '−'}${Math.abs(a - b).toFixed(d)}${unit}`
  const slider = (label: string, key: keyof Pt, [lo, hi]: [number, number], step: number, unit: string, d: number, his: number | null) => (
    <label className="dl-sl">
      <span className="dl-sl-h"><b>{label}</b><em>{cur[key].toFixed(d)}{unit}{his != null && cur[key] !== his ? <small> · {delta(cur[key], his, unit, d)} from his {his.toFixed(d)}{unit}</small> : him && his != null ? <small> · his current</small> : null}</em></span>
      <input type="range" min={lo} max={hi} step={step} value={cur[key]} onChange={e => setCur(c => ({ ...c, [key]: Number(e.target.value) }))} aria-label={`${label}${unit ? ` (${unit.trim()})` : ''}`} />
      {his != null && <span className="dl-tick" style={{ left: `${((his - lo) / (hi - lo)) * 100}%` }} aria-hidden />}
    </label>
  )

  const noOne = here.pitches < 100 && near.length === 0

  return (
    <div className="dl">
      <div className="psd-grid psd-fill">
        <section className="psd-card">
          <div className="psd-ch"><b>Pitcher and pitch</b><span>{typeLabel}, {hand === 'L' ? 'left-handers' : 'right-handers'}</span></div>
          <div className="dl-pick">
            <input list="dl-names" value={query} onChange={e => onQuery(e.target.value)} placeholder="Choose a pitcher" aria-label="Choose a pitcher" />
            <datalist id="dl-names">{rows.map(r => <option key={r.id} value={r.name} />)}</datalist>
            {him && <button type="button" onClick={() => choose(null)}>League average</button>}
          </div>
          <p className="psd-note">{him ? `${him.name} (${him.team}): ${n0(him.n)} ${lc}s this season, ${him.velo?.toFixed(1)} mph from a ${him.slot != null ? Math.round(him.slot) : '—'}° arm angle.` : `No pitcher chosen: the dial starts at the middle of the league’s ${lc}s. Choose a pitcher to begin from his own setting.`}</p>
          <div className="dl-sliders">
            {slider('Ride', 'ivb', rg.ivb, 0.1, ' in', 1, him ? home.ivb : null)}
            {slider('Run, arm side', 'hb', rg.hb, 0.1, ' in', 1, him ? home.hb : null)}
            {slider('Arm angle', 'arm', rg.arm, 1, '°', 0, him ? home.arm : null)}
            {slider('Speed', 'mph', rg.mph, 0.1, ' mph', 1, him ? home.mph : null)}
          </div>
          {moved && <button type="button" className="dl-reset" onClick={() => setCur(home)}>Back to his setting</button>}
        </section>

        <section className="psd-card">
          <div className="psd-ch"><b>Where the pitch moves</b><span>drag the orange dot</span></div>
          <svg ref={box} viewBox={`0 0 ${W} ${W}`} className="dl-plane" role="img" aria-label={`Ride ${cur.ivb} inches and run ${cur.hb} inches for the dial, among ${rows.length} pitchers`}
            onPointerDown={e => { drag.current = true; (e.currentTarget as SVGSVGElement).setPointerCapture(e.pointerId); move(e) }} onPointerMove={move} onPointerUp={() => { drag.current = false }} onPointerCancel={() => { drag.current = false }}>
            {ticks(rg.ivb[0], rg.ivb[1], 5).map(v => <g key={`i${v}`}><line x1={M} x2={W - 8} y1={sy(v)} y2={sy(v)} stroke={C.line} /><text x={M - 4} y={sy(v) + 3} fontSize={9} textAnchor="end" fill={C.mute}>{v}</text></g>)}
            {ticks(rg.hb[0], rg.hb[1], 5).map(v => <g key={`h${v}`}><line y1={8} y2={W - M} x1={sx(v)} x2={sx(v)} stroke={C.line} /><text x={sx(v)} y={W - M + 12} fontSize={9} textAnchor="middle" fill={C.mute}>{v}</text></g>)}
            <text x={M} y={W - 4} fontSize={9} fill={C.faint}>← glove-side run · arm-side run → (in)</text>
            <text transform={`rotate(-90 9 ${W / 2})`} x={9} y={W / 2} fontSize={9} textAnchor="middle" fill={C.faint}>ride (in)</text>
            {rows.map(r => <circle key={r.id} cx={sx(r.hb)} cy={sy(r.ivb)} r={2.4} fill={near.some(n => n.r.id === r.id) ? C.orange : C.stone} fillOpacity={near.some(n => n.r.id === r.id) ? 0.9 : 0.45} />)}
            {him && <circle cx={sx(home.hb)} cy={sy(home.ivb)} r={7} fill="none" stroke={C.ink} strokeWidth={2} />}
            {him && moved && <line x1={sx(home.hb)} y1={sy(home.ivb)} x2={sx(cur.hb)} y2={sy(cur.ivb)} stroke={C.ink} strokeDasharray="3 3" />}
            <circle cx={sx(cur.hb)} cy={sy(cur.ivb)} r={8} fill={C.orange} stroke={C.card} strokeWidth={2} style={{ cursor: 'grab' }} />
          </svg>
          <div className="psd-legend"><span><i style={{ background: C.orange }} />the dial</span>{him && <span><i style={{ background: C.card, border: `2px solid ${C.ink}` }} />{him.name.split(' ').slice(-1)[0]}’s setting</span>}<span><i style={{ background: C.stone }} />other pitchers’ averages</span><span>orange small: near the dial</span></div>
        </section>

        <section className="psd-card">
          <div className="psd-ch"><b>Arm angle</b><span>{cur.arm}°{him && cur.arm !== home.arm ? ` · his ${home.arm}°` : ''}</span></div>
          <div className="dl-fig"><ReleaseFigure spots={spots} throws={hand} sel={type} width={360} names={names} /></div>
          <p className="psd-note">0° is sidearm, 90° over the top. The shoulder stays put and the hand swings with the angle{him ? '; the faint arm is his current slot' : ''}.</p>
        </section>

        <section className="psd-card">
          <div className="psd-ch"><b>What league {lc}s got at this dial</b><span>{n0(here.pitches)} pitches in the window</span></div>
          <div className="psd-scroll"><table className="psd-table dl-res">
            <thead><tr><th>Result</th><th>At the dial</th>{was && <th>At his setting</th>}{was && <th>Difference</th>}<th>League</th></tr></thead>
            <tbody>
              {DIAL_MEASURES.map(k => {
                const a = here.by[k], b = was?.by[k] ?? null, inf = DIAL_INFO[k]
                const d = a.v != null && b?.v != null ? a.v - b.v : null
                const better = d == null ? null : inf.lowerBetter ? d < 0 : d > 0
                return (
                  <tr key={k} className={a.v == null ? 'thin' : ''}>
                    <td><b>{inf.tab}</b></td>
                    <td><b>{fmtDial(k, a.v)}</b> <small>{a.v == null ? `under ${inf.gate} ${inf.count}` : `${n0(a.n)} ${inf.count}`}</small></td>
                    {was && <td>{fmtDial(k, b?.v)} <small>{b?.v == null ? `under ${inf.gate}` : n0(b.n)}</small></td>}
                    {was && <td style={{ color: better == null || Math.abs(d as number) < (k === 'xwcon' ? 0.003 : 0.002) ? undefined : better ? C.goodText : C.badText }}>{d == null ? '—' : <b>{fmtDialDelta(k, d)}</b>}</td>}
                    <td>{fmtDial(k, leagueAll[k])}</td>
                  </tr>
                )
              })}
            </tbody>
          </table></div>
          {him && (
            <p className="psd-note">His own {lc}s this season: {pctTxt(him.whiff)} whiffs per swing ({n0(him.swings)} swings), {f3(him.xwoba)} xwOBA allowed ({n0(him.pa)} PA).</p>
          )}
          <p className="psd-note">Window: bins within {WIN_SHAPE} in of the ride and run, the {cur.arm}° ± {WIN_ARM}° arm angle and {cur.mph.toFixed(1)} ± {WIN_MPH} mph. What happened to league pitches there, not what would happen to his. Under the gate a result is left blank. Red = better for the pitcher.</p>
          {noOne && <p className="dl-warn">Few league pitches fall in this window and no pitcher on the board throws near it. A big move like this has almost no history behind it, so read the blanks as “not enough pitches”, not as zero.</p>}
        </section>

        <section className="psd-card">
          <div className="psd-ch"><b>Pitchers near this dial</b><span>{near.length ? `${Math.min(8, near.length)} closest of ${near.length}` : 'none'}</span></div>
          {near.length === 0 ? <p className="psd-note">No other pitcher’s average sits within {NEAR.shape} in of this ride and run, {NEAR.arm}° of this arm angle and {NEAR.mph} mph.</p> : (
            <div className="dl-list">
              {near.slice(0, 8).map(({ r }) => {
                const o = others(r.id).slice(0, 3)
                return (
                  <a key={r.id} className="dl-row" href={pitchHref.replace('__ID__', String(r.id))}>
                    <span className="dl-who"><b>{r.name}</b><small>{r.team} · {r.velo?.toFixed(1)} mph · {r.slot != null ? Math.round(r.slot) : '—'}° · {r.ivb.toFixed(1)} / {r.hb.toFixed(1)}</small></span>
                    <span className="dl-res"><b>{pctTxt(r.whiff)}</b><small>whiffs · {n0(r.swings)} swings</small></span>
                    <span className="dl-oth">{o.length ? o.map(a => `${a.t} ${Math.round(100 * a.s)}%`).join(' · ') : lockedNote ? 'other pitches: Pro' : 'only this pitch'}</span>
                  </a>
                )
              })}
            </div>
          )}
        </section>

        <section className="psd-card">
          <div className="psd-ch"><b>The rest of the arsenal</b><span>usage of his other pitches, against pitchers near the dial</span></div>
          {lockedNote && <p className="psd-note">Other pitch types are in Pro. The four-seam and sweeper are free.</p>}
          {!him ? <p className="psd-note">Choose a pitcher to see his other pitches next to those of the pitchers near the dial.</p> : (
            <>
              <div className="dl-mix">
                {[...new Set([...mine.map(a => a.t), ...mix.map(m => m.t)])].slice(0, 7).map(t => {
                  const m = mine.find(a => a.t === t), avg = mix.find(x => x.t === t)?.avg ?? 0
                  return (
                    <div key={t} className="dl-mix-row">
                      <span className="dl-mix-l"><b>{names[t] ?? t}</b><small>{m ? `${m.velo.toFixed(1)} mph · ${m.ivb.toFixed(1)} / ${m.hb.toFixed(1)} in · ${Math.round(m.slot)}°` : 'he does not throw it'}</small></span>
                      <span className="dl-mix-b" aria-hidden>
                        <i className="a" style={{ width: `${Math.min(100, (m?.s ?? 0) * 100 * 1.6)}%` }} />
                        <i className="b" style={{ width: `${Math.min(100, avg * 100 * 1.6)}%` }} />
                      </span>
                      <span className="dl-mix-n"><b>{m ? `${Math.round(100 * m.s)}%` : '0%'}</b><small>near: {Math.round(100 * avg)}%</small></span>
                    </div>
                  )
                })}
              </div>
              <div className="psd-legend"><span><i style={{ background: C.orange }} />{him.name.split(' ').slice(-1)[0]}’s share of his pitches</span><span><i style={{ background: C.blue }} />average among the {near.length} pitchers near the dial (0 for those who do not throw it)</span></div>
              <p className="psd-note">The same shape comes with different companions. This lays his other pitches beside what the pitchers near the dial throw; it does not say which mix works.</p>
            </>
          )}
        </section>
      </div>
    </div>
  )
}
