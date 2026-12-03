'use client'
// The Pull-Air Lab mockup: league quadrant plot + discovery pills + plain-English card, then the hitter story (Overall, Spray & hexbin, Stadium fit, Pull groundball tax). Real 2026 data; hand-drawn SVG.
// Colour polarity is locked as asked: RED = good for the hitter (higher EV90, positive gap), BLUE = poor. Everything is a description of balls already hit; nothing looks forward.
import { useEffect, useMemo, useState } from 'react'
import { C, SANS } from '@/components/team/ui'
import XMark from '@/components/XMark'
import PlayerPhoto from '@/components/pitch-shape/PlayerPhoto'
import { corrWord, linFit, noiseBand, pearson, spread, POLAR_R, polarHexCorners, shrink, stability, LINE_CENTRES, ZONES } from '@/lib/pull-air/math'

type Hitter = { id: number; name: string; team: string; stand: string; bbe: number; woba: number; xwoba: number; pullAir: number; pullAirN: number; pullFly: number; pullGb: number; ev90: number; pa: number; wobaPA: number; xwobaPA: number }
type Data = { season: number; m: number; league: { pullAir: number; pullGb: number; woba: number; xwoba: number; bbe: number }; parks: Record<string, { line: (number | null)[]; nHr: number }>; hitters: Hitter[] }
type Cat = { n: number; woba: number; xwoba: number | null } | null
type Detail = { cats: { pullFly: Cat; pullMid: Cat; cenAir: Cat; pullGb: Cat; all: Cat }; trend: { m: string; n: number; pullAir: number; pullGb: number }[]; hexes: { air: number[][]; fly: number[][] }; zones: { air: Record<string, number[]>; fly: Record<string, number[]> }; fit: Record<string, number[]>; home: string | null }

const RED = [200, 55, 45], BLUE = [43, 108, 176], MID = [244, 241, 234]
const mix = (a: number[], b: number[], t: number) => `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(',')})`
/** v in [-1, 1]: blue below zero, red above, cream in the middle */
const diverge = (v: number) => (v >= 0 ? mix(MID, RED, Math.min(1, v)) : mix(MID, BLUE, Math.min(1, -v)))
const f3 = (v: number | null | undefined) => (v == null ? '—' : v.toFixed(3).replace(/^0\./, '.').replace(/^-0\./, '−.'))
const sg3 = (v: number) => `${v < 0 ? '−' : '+'}${Math.abs(v).toFixed(3).replace(/^0/, '')}`
const pc = (v: number, d = 1) => `${(v * 100).toFixed(d)}%`
const q = (a: number[], p: number) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))] }

const CFG = { specialist: 0.23, beating: 0.03, taxLo: 0.13, taxHi: 0.20, verdictGap: 0.025 }
type Pill = 'all' | 'spec' | 'beat' | 'tax' | 'hiev'

export default function PullAirMockup({ data }: { data: Data }) {
  const mu = data.league.pullAir
  const [basis, setBasis] = useState<'pa' | 'con'>('pa')   // pa = Savant's season wOBA and xwOBA over all plate appearances; con = wOBAcon and xwOBAcon (balls in play only)
  const rows = useMemo(() => data.hitters.map(h => { const w = basis === 'pa' ? h.wobaPA : h.woba, x = basis === 'pa' ? h.xwobaPA : h.xwoba; return { ...h, woba: w, xwoba: x, reg: shrink(h.pullAir, h.bbe, mu, data.m), gap: w - x } }), [data, mu, basis])
  const bl = basis === 'pa' ? 'all plate appearances' : 'on contact', bs = basis === 'pa' ? '' : ' con'
  const ev = useMemo(() => rows.map(r => r.ev90), [rows])
  const evLo = q(ev, 0.05), evHi = q(ev, 0.95), evMid = q(ev, 0.5), evQ75 = q(ev, 0.75)
  const gbQ75 = q(rows.map(r => r.pullGb), 0.75)
  const [pill, setPill] = useState<Pill>('all')
  const [selId, setSelId] = useState<number>(() => rows.reduce((b, r) => (r.gap > b.gap && r.bbe >= 250 ? r : b), rows[0]).id)
  const sel = rows.find(r => r.id === selId) ?? rows[0]
  const match = (r: (typeof rows)[number]) => pill === 'all' ? true : pill === 'spec' ? r.reg >= CFG.specialist : pill === 'beat' ? r.gap >= CFG.beating : pill === 'tax' ? r.reg >= CFG.taxLo && r.reg <= CFG.taxHi && r.pullGb >= gbQ75 : r.ev90 >= evQ75 && r.gap < 0
  const counts = { spec: rows.filter(r => r.reg >= CFG.specialist).length, beat: rows.filter(r => r.gap >= CFG.beating).length, tax: rows.filter(r => r.reg >= CFG.taxLo && r.reg <= CFG.taxHi && r.pullGb >= gbQ75).length, hiev: rows.filter(r => r.ev90 >= evQ75 && r.gap < 0).length }
  const [picks, setPicks] = useState<number[]>([])
  const [pickText, setPickText] = useState('')
  const addPick = (txt: string) => { const h = rows.find(x => x.name.toLowerCase() === txt.trim().toLowerCase()); if (h) { setPicks(p => p.includes(h.id) || p.length >= 8 ? p : [...p, h.id]); setSelId(h.id); setPickText('') } else setPickText(txt) }
  const vis = rows.filter(match)
  const rXY = pearson(vis.map(r => r.reg), vis.map(r => r.gap)), rEV = pearson(vis.map(r => r.ev90), vis.map(r => r.gap)), fit = linFit(vis.map(r => r.reg), vis.map(r => r.gap))
  const rXW = pearson(vis.map(r => r.xwoba), vis.map(r => r.gap)), rEVxw = pearson(vis.map(r => r.ev90), vis.map(r => r.xwoba)), band = noiseBand(vis.length)
  const [detail, setDetail] = useState<Record<string, Detail> | null>(null)
  useEffect(() => { fetch('/dev/pull-air-detail.json').then(r => r.json()).then(setDetail).catch(e => console.error('[PullAirMockup] detail load failed:', e)) }, [])
  const d = detail?.[String(sel.id)]

  // ---- the quadrant plot
  const W = 880, Ht = 470, L = 62, R = 18, T = 16, B = 50
  const xMin = 0.05, xMax = Math.max(0.3, ...rows.map(r => r.reg)) + 0.01
  const gMax = Math.max(0.12, ...rows.map(r => Math.abs(r.gap))) + 0.01
  const X = (v: number) => L + ((v - xMin) / (xMax - xMin)) * (W - L - R)
  const Y = (v: number) => T + ((gMax - v) / (2 * gMax)) * (Ht - T - B)
  const placed = (() => {
    const base = picks.map(id => rows.find(x => x.id === id)).filter((x): x is (typeof rows)[number] => !!x).map(r => ({ r, ox: X(r.reg), oy: Y(r.gap) }))
    const pos = spread(base.map(b => ({ x: b.ox, y: b.oy })), 66, { x0: L + 24, y0: T + 24, x1: W - R - 24, y1: Ht - B - 40 })
    return base.map((b, i) => ({ ...b, x: pos[i].x, y: pos[i].y }))
  })()
  const evT = (v: number) => (v - evMid) / (evHi - evMid > evMid - evLo ? evHi - evMid : evMid - evLo)

  const verdict = (r: (typeof rows)[number]) => r.gap >= CFG.verdictGap ? (r.reg >= CFG.specialist ? 'Beats xwOBA via pull-side air' : 'Beats xwOBA') : r.gap <= -CFG.verdictGap ? (r.ev90 >= evQ75 ? 'Hard contact, trailing xwOBA' : 'Trails xwOBA') : 'In line with xwOBA'
  const story = (r: (typeof rows)[number]) => {
    const evWord = r.ev90 >= evQ75 ? 'among the hardest in the league' : r.ev90 <= q(ev, 0.25) ? 'softer than most' : 'around the middle'
    const dir = r.gap >= CFG.verdictGap ? 'ahead of' : r.gap <= -CFG.verdictGap ? 'behind' : 'close to'
    return `${r.name} hit ${pc(r.pullAir)} of his ${r.bbe} balls in play in the air to his pull side (${pc(r.reg)} once shrunk toward the league ${pc(mu)}, so a small sample is not over-read). His exit velocity at the 90th percentile is ${r.ev90.toFixed(1)} mph, ${evWord}. His wOBA ${bl} is ${f3(r.woba)}, ${dir} the ${f3(r.xwoba)} that exit velocity and launch angle alone would score: a gap of ${sg3(r.gap)}. Statcast’s xwOBA ignores the direction a ball is hit, so a gap built by pulling fly balls shows up here and not there.`
  }

  const [tab, setTab] = useState<'overall' | 'spray' | 'park' | 'tax'>('overall')
  useEffect(() => { const ids = (new URLSearchParams(window.location.search).get('picks') ?? '').split(',').map(Number).filter(n => rows.some(r => r.id === n)).slice(0, 8); if (ids.length) setPicks(ids) }, [rows])   // mockup convenience: ?picks=id,id opens with players chosen
  useEffect(() => { const t = window.location.hash.replace('#', ''); if (t === 'spray' || t === 'park' || t === 'tax') setTab(t) }, [])
  const card: React.CSSProperties = { background: '#fff', border: `1px solid ${C.line}`, borderRadius: 6, padding: 18 }
  const kick: React.CSSProperties = { fontSize: 11, fontWeight: 800, letterSpacing: '.14em', textTransform: 'uppercase', color: '#B83A0E' }

  return (
    <div style={{ background: C.cream, minHeight: '100vh', fontFamily: SANS, color: C.ink }}>
      <style>{`.pa-grid{display:grid;grid-template-columns:minmax(0,1fr) 340px;gap:20px;align-items:start}.pa-tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(110px,1fr));gap:8px}@media(max-width:1000px){.pa-grid{grid-template-columns:1fr}}.pa-pill{border:1px solid ${C.line};background:#fff;border-radius:6px;padding:8px 14px;font-weight:800;font-size:13.5px;cursor:pointer;font-family:inherit;color:${C.ink}}.pa-pill[aria-pressed=true]{background:${C.ink};color:#fff;border-color:${C.ink}}.pa-tab{border:0;background:none;padding:10px 14px;font-weight:800;font-size:14.5px;cursor:pointer;font-family:inherit;color:${C.mute};border-bottom:3px solid transparent}.pa-tab[aria-selected=true]{color:${C.ink};border-bottom-color:${C.orange}}`}</style>
      <div style={{ maxWidth: 1800, margin: '0 auto', padding: '28px 32px 60px' }}>
        <div style={{ background: C.yellow, color: C.ink, borderRadius: 6, padding: '8px 14px', fontSize: 13, fontWeight: 800, marginBottom: 18 }}>MOCKUP on real {data.season} data ({data.league.bbe.toLocaleString('en-US')} balls in play, {rows.length} hitters with {150}+). Not linked anywhere. wOBA and xwOBA are Savant’s {data.season} season numbers, matched to its leaderboard; the switch above the chart chooses all plate appearances or balls in play only (wOBAcon).</div>
        <div style={kick}><XMark />Pull-Air Lab</div>
        <h1 style={{ margin: '4px 0 6px', fontSize: 'clamp(30px,4.6vw,48px)', fontWeight: 800, letterSpacing: '-.02em', lineHeight: 1.05 }}>Who beats xwOBA by pulling the ball in the air?</h1>
        <p style={{ margin: '0 0 18px', maxWidth: 1000, fontSize: 15, color: '#5b5347', lineHeight: 1.55 }}>Statcast’s xwOBA scores a batted ball on exit velocity and launch angle and ignores direction. The gap between what a hitter produced and what xwOBA says is where direction shows up. Each dot is a hitter; the vertical axis is that gap, the horizontal axis is how often he pulls the ball in the air, and the colour is how hard he hits it.</p>

        <div className="pa-grid">
          <div style={card}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 18, flexWrap: 'wrap', alignItems: 'flex-start', marginBottom: 12 }}>
              <div style={{ flex: '1 1 260px', fontSize: 13, color: C.mute, lineHeight: 1.5 }}>Each dot is a hitter. Dotted line = best fit through the {vis.length} hitters in view. Headshots are the players you chose; a thin line ties each back to its dot when they had to be moved apart.</div>
              <div style={{ flex: '1 1 560px', maxWidth: 720, background: C.soft, borderRadius: 6, padding: '12px 14px' }}>
                <div style={kick}>Correlation with the gap · {vis.length} hitters</div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginTop: 6 }}>
                  {([['Pull Air%', rXY], ['EV90', rEV]] as [string, number | null][]).map(([k, v]) => (
                    <div key={k}>
                      <div style={{ fontSize: 26, fontWeight: 800, lineHeight: 1.1 }}>r = {v == null ? '—' : v.toFixed(2)}</div><div style={{ fontSize: 12.5, color: C.mute, fontWeight: 700, marginTop: 2 }}>{k} · {v == null ? '' : corrWord(v)} · accounts for {v == null ? '' : `${(v * v * 100).toFixed(0)}%`} of the differences</div>
                    </div>))}
                </div>
                <p style={{ fontSize: 12.5, color: '#3d372e', lineHeight: 1.55, margin: '8px 0 0' }}>
                  <b>What r is.</b> It runs from −1 to +1; 0 means no straight-line link and ±1 a perfect one. “% of the differences” is r squared: how much of the difference between hitters’ gaps that one measure accounts for. With {vis.length} hitters, anything inside ±{band.toFixed(2)} can happen by chance alone.
                  {rXY != null && <> <b>Pull Air% (r = {rXY.toFixed(2)}).</b> Hitters who pull more balls in the air tend to beat xwOBA by slightly more, but the link is {Math.abs(rXY) <= band ? 'inside the chance band' : 'only just outside the chance band'} and explains little. Why: xwOBA already pays a pulled fly ball for its speed and angle, so direction is only part of what is left in the gap, and a hitter’s gap over a few hundred balls is noisy.</>}
                  {rEV != null && <> <b>EV90 (r = {rEV.toFixed(2)}).</b> Harder hitters tend to trail xwOBA by more. Part of this is arithmetic, not skill: the gap is wOBA minus xwOBA, and the hardest hitters have the highest xwOBA (r = {rEVxw == null ? '—' : rEVxw.toFixed(2)} between EV90 and xwOBA), so any ordinary run of outs on hard-hit balls shows up as a negative gap. {rXW != null && <>xwOBA alone has r = {rXW.toFixed(2)} with the gap.</>} It does not mean hitting the ball hard is bad.</>}
                </p>
              </div>
            </div>
            <svg viewBox={`0 0 ${W} ${Ht}`} style={{ width: '100%', height: 'auto', display: 'block' }} role="img" aria-label="Pull Air percent against the wOBA minus xwOBA gap, coloured by 90th percentile exit velocity">
              <rect x={L} y={T} width={W - L - R} height={Ht - T - B} fill="#FBFAF6" stroke={C.line} />
              <line x1={L} x2={W - R} y1={Y(0)} y2={Y(0)} stroke={C.ink} strokeWidth={1.2} />
              <line x1={X(mu)} x2={X(mu)} y1={T} y2={Ht - B} stroke={C.mute} strokeDasharray="4 4" />
              <line x1={X(CFG.specialist)} x2={X(CFG.specialist)} y1={T} y2={Ht - B} stroke="#B83A0E" strokeDasharray="4 4" />
              <text x={X(mu) + 5} y={Ht - B - 7} fontSize={11} fontWeight={700} fill={C.mute}>league {pc(mu)}</text>
              <text x={X(CFG.specialist) + 5} y={Ht - B - 7} fontSize={11} fontWeight={700} fill="#B83A0E">specialist {pc(CFG.specialist, 0)}</text>
              {[-0.1, -0.05, 0, 0.05, 0.1].filter(v => Math.abs(v) < gMax).map(v => <text key={v} x={L - 8} y={Y(v) + 4} fontSize={11} textAnchor="end" fill={C.mute}>{v === 0 ? '0' : sg3(v)}</text>)}
              {[0.1, 0.15, 0.2, 0.25, 0.3].filter(v => v < xMax).map(v => <text key={v} x={X(v)} y={Ht - B + 18} fontSize={11} textAnchor="middle" fill={C.mute}>{pc(v, 0)}</text>)}
              <text x={(L + W - R) / 2} y={Ht - 8} fontSize={12} fontWeight={800} textAnchor="middle" fill={C.ink}>Pull Air% (shrunk toward the league rate, M = {data.m})</text>
              <text transform={`translate(14 ${(T + Ht - B) / 2}) rotate(-90)`} fontSize={12} fontWeight={800} textAnchor="middle" fill={C.ink}>wOBA − xwOBA, {bl}</text>
              {rows.filter(r => !match(r)).map(r => <circle key={r.id} cx={X(r.reg)} cy={Y(r.gap)} r={3.2} fill="#d9d4c8" opacity={0.6} onClick={() => setSelId(r.id)} style={{ cursor: 'pointer' }} />)}
              {rows.filter(match).map(r => <circle key={r.id} cx={X(r.reg)} cy={Y(r.gap)} r={r.id === sel.id ? 7 : 4.6} fill={diverge(evT(r.ev90))} stroke={r.id === sel.id ? C.ink : 'rgba(0,0,0,.35)'} strokeWidth={r.id === sel.id ? 2.5 : 0.7} onClick={() => setSelId(r.id)} style={{ cursor: 'pointer' }}><title>{`${r.name}: Pull Air ${pc(r.reg)}, gap ${sg3(r.gap)}, EV90 ${r.ev90}`}</title></circle>)}
              {fit && pill !== undefined && <line x1={X(xMin)} x2={X(xMax)} y1={Y(fit.a + fit.b * xMin)} y2={Y(fit.a + fit.b * xMax)} stroke={C.ink} strokeWidth={1.6} strokeDasharray="2 5" opacity={0.7} />}
              {placed.map(({ r, x, y, ox, oy }) => (
                <g key={r.id} onClick={() => setSelId(r.id)} style={{ cursor: 'pointer' }}>
                  {Math.hypot(x - ox, y - oy) > 4 && <line x1={ox} y1={oy} x2={x} y2={y} stroke={C.ink} strokeWidth={1.2} />}
                  <circle cx={ox} cy={oy} r={3.2} fill={C.ink} />
                  <circle cx={x} cy={y} r={19.5} fill={diverge(evT(r.ev90))} stroke={C.ink} strokeWidth={r.id === sel.id ? 2.5 : 1.2} />
                  <foreignObject x={x - 17} y={y - 17} width={34} height={34}><PlayerPhoto id={r.id} size={34} /></foreignObject>
                  <text x={x} y={y + 33} fontSize={11.5} fontWeight={800} textAnchor="middle" fill={C.ink} stroke="#FBFAF6" strokeWidth={3} paintOrder="stroke">{r.name.split(' ').slice(-1)[0]}</text>
                </g>))}
              {!picks.includes(sel.id) && <text x={X(sel.reg) + 10} y={Y(sel.gap) - 8} fontSize={12.5} fontWeight={800} fill={C.ink} stroke="#FBFAF6" strokeWidth={3} paintOrder="stroke">{sel.name}</text>}
            </svg>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, margin: '8px 0 12px', fontSize: 12, color: C.mute, flexWrap: 'wrap' }}>
              <b style={{ color: C.ink }}>Colour = EV90</b>
              <span>{evLo.toFixed(0)} mph</span>
              <i style={{ width: 220, height: 12, borderRadius: 3, background: `linear-gradient(90deg, ${diverge(-1)}, ${diverge(0)}, ${diverge(1)})`, display: 'inline-block' }} />
              <span>{evHi.toFixed(0)} mph</span>
              <span>· red = harder, blue = softer; the middle is the median ({evMid.toFixed(1)}). Grey dots are outside the chosen pill. Dotted line = best-fit line through the dots in view; r is the correlation across them (a description of this season, not a cause).</span>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', margin: '0 0 12px' }}>
              <span style={{ fontSize: 12.5, fontWeight: 800, color: C.mute }}>Gap basis</span>
              {([['pa', 'All plate appearances'], ['con', 'On contact only']] as const).map(([k, l]) => <button key={k} className="pa-pill" aria-pressed={basis === k} onClick={() => setBasis(k)}>{l}</button>)}
              <span style={{ fontSize: 12, color: C.mute }}>{basis === 'pa' ? `Savant’s wOBA and xwOBA over every plate appearance (walks and strikeouts included), ${rows.length} hitters.` : 'Savant’s wOBAcon and xwOBAcon: balls in play only.'}</span>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', margin: '0 0 12px' }}>
              <label style={{ fontSize: 12.5, fontWeight: 800, color: C.mute }}>Show players with headshots (up to 8)
                <input list="pa-names" value={pickText} placeholder="Type a name…" onChange={e => addPick(e.target.value)} style={{ border: `1px solid ${C.line}`, borderRadius: 4, padding: '7px 10px', fontFamily: 'inherit', fontSize: 14, marginLeft: 8, width: 210 }} /></label>
              <datalist id="pa-names">{rows.map(r => <option key={r.id} value={r.name} />)}</datalist>
              {picks.map(id => { const r = rows.find(x => x.id === id); return r ? <button key={id} className="pa-pill" onClick={() => setPicks(p => p.filter(x => x !== id))} title="Remove">{r.name} ×</button> : null })}
              {picks.length > 0 && <button className="pa-pill" onClick={() => setPicks([])}>Clear</button>}
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {([['all', 'All hitters'], ['spec', `Pull-Air Specialists (≥23%) · ${counts.spec}`], ['beat', `Beating xwOBA (+) · ${counts.beat}`], ['tax', `Pull Groundball Tax (13–20%) · ${counts.tax}`], ['hiev', `High EV90, Trailing xwOBA · ${counts.hiev}`]] as [Pill, string][]).map(([k, l]) => <button key={k} className="pa-pill" aria-pressed={pill === k} onClick={() => setPill(k)}>{l}</button>)}
            </div>
            <p style={{ fontSize: 12, color: C.mute, margin: '10px 0 0', lineHeight: 1.5 }}>Rules: Specialist = shrunk Pull Air% of 23% or more. Beating = gap of +.030 or more. Pull Groundball Tax = shrunk Pull Air% of 13–20% and a pulled-grounder rate in the top quarter of the league. High EV90, Trailing = EV90 in the top quarter and a negative gap. Pulled = the outer third of the field on his pull side; air = launch angle 10° or more. Source: Statcast via Baseball Savant, {data.season} regular season.</p>
          </div>

          <aside style={{ ...card, position: 'sticky', top: 16 }}>
            <div style={kick}>What this hitter is doing</div>
            <div style={{ fontSize: 26, fontWeight: 800, letterSpacing: '-.01em', margin: '4px 0 2px' }}>{sel.name}</div>
            <div style={{ fontSize: 13, color: C.mute, marginBottom: 10 }}>{sel.team} · bats {sel.stand} · {sel.bbe} balls in play</div>
            <span style={{ display: 'inline-block', background: sel.gap >= CFG.verdictGap ? diverge(0.85) : sel.gap <= -CFG.verdictGap ? diverge(-0.85) : C.soft, color: Math.abs(sel.gap) >= CFG.verdictGap ? '#fff' : C.ink, borderRadius: 6, padding: '5px 10px', fontWeight: 800, fontSize: 13 }}>{verdict(sel)}</span>
            <p style={{ fontSize: 14, lineHeight: 1.6, color: '#3d372e', margin: '12px 0' }}>{story(sel)}</p>
            <div className="pa-tiles">
              {[[`wOBA${bs}`, f3(sel.woba)], [`xwOBA${bs}`, f3(sel.xwoba)], ['Gap', sg3(sel.gap)], ['Pull Air%', pc(sel.reg)], ['EV90', sel.ev90.toFixed(1)], ['Stability', stability(sel.bbe)]].map(([k, v]) => <div key={k} style={{ background: C.soft, borderRadius: 6, padding: '8px 10px' }}><div style={{ fontSize: 18, fontWeight: 800 }}>{v}</div><div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '.1em', textTransform: 'uppercase', color: C.mute }}>{k}</div></div>)}
            </div>
            <a href="#story" style={{ display: 'inline-block', marginTop: 12, background: C.ink, color: '#fff', borderRadius: 4, padding: '9px 14px', fontWeight: 800, fontSize: 13.5, textDecoration: 'none' }}>Open his story ↓</a>
            <div style={{ marginTop: 12 }}><select value={sel.id} onChange={e => setSelId(Number(e.target.value))} style={{ width: '100%', border: `1px solid ${C.line}`, borderRadius: 4, padding: '8px 10px', fontFamily: 'inherit', fontSize: 14 }}>{[...rows].sort((a, b) => a.name.localeCompare(b.name)).map(r => <option key={r.id} value={r.id}>{r.name} · {r.team}</option>)}</select></div>
          </aside>
        </div>

        <section style={{ marginTop: 20 }}>
          <div style={card}>
            <div style={kick}>Where {sel.name} does it</div>
            <h3 style={{ margin: '2px 0 10px', fontSize: 22, fontWeight: 800 }}>The same hitter, on the field: where the gap lives</h3>
            {d ? <PolarMap d={d} data={data} sel={sel} /> : <p style={{ color: C.mute }}>Loading his balls…</p>}
          </div>
        </section>

        <section id="story" style={{ marginTop: 34 }}>
          <div style={{ background: '#fff', border: `1px solid ${C.line}`, borderTop: `5px solid ${C.orange}`, borderRadius: 6, padding: '16px 20px' }}>
            <div style={kick}><XMark />Hitter story</div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', flexWrap: 'wrap', gap: 10 }}>
              <h2 style={{ margin: '2px 0', fontSize: 34, fontWeight: 800, letterSpacing: '-.02em' }}>{sel.name}</h2>
              <span style={{ background: sel.gap >= CFG.verdictGap ? diverge(0.85) : sel.gap <= -CFG.verdictGap ? diverge(-0.85) : C.soft, color: Math.abs(sel.gap) >= CFG.verdictGap ? '#fff' : C.ink, borderRadius: 6, padding: '6px 12px', fontWeight: 800, fontSize: 14 }}>{verdict(sel)}</span>
            </div>
            <div className="pa-tiles" style={{ marginTop: 8 }}>
              {[['Balls in play', String(sel.bbe)], [`wOBA${bs}`, f3(sel.woba)], [`xwOBA${bs}`, f3(sel.xwoba)], ['wOBA − xwOBA', sg3(sel.gap)], ['Pull Air% (shrunk)', pc(sel.reg)], ['Pull Air% (raw)', pc(sel.pullAir)], ['EV90', `${sel.ev90.toFixed(1)} mph`]].map(([k, v]) => <div key={k} style={{ background: C.soft, borderRadius: 6, padding: '8px 12px' }}><div style={{ fontSize: 22, fontWeight: 800 }}>{v}</div><div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '.1em', textTransform: 'uppercase', color: C.mute }}>{k}</div></div>)}
            </div>
            <p style={{ margin: '10px 0 0', fontSize: 12.5, color: C.mute }}>Pull Air% is {stability(sel.bbe)} at {sel.bbe} balls in play (settles around 80–160). Plate appearances are not in this table, so the 200–240 PA mark for xwOBA is not shown.</p>
          </div>
          <div role="tablist" style={{ display: 'flex', gap: 4, borderBottom: `1px solid ${C.line}`, margin: '18px 0 14px', flexWrap: 'wrap' }}>
            {([['overall', 'Overall'], ['spray', 'Spray & hexbin map'], ['park', 'Stadium fit'], ['tax', 'Pull groundball tax']] as const).map(([k, l]) => <button key={k} role="tab" className="pa-tab" aria-selected={tab === k} onClick={() => setTab(k)}>{l}</button>)}
          </div>
          {!d ? <div style={card}>Loading his balls…</div> : tab === 'overall' ? <Overall d={d} sel={sel} league={data.league} card={card} kick={kick} /> : tab === 'spray' ? <Spray d={d} data={data} sel={sel} card={card} kick={kick} /> : tab === 'park' ? <Park d={d} data={data} sel={sel} card={card} kick={kick} /> : <Tax d={d} sel={sel} league={data.league} card={card} kick={kick} />}
          <p style={{ fontSize: 12, color: C.mute, marginTop: 14 }}>Source: Statcast via Baseball Savant, {data.season} regular season, balls in play only. Plate appearances, walks and strikeouts are not part of this snapshot.</p>
        </section>
      </div>
    </div>
  )
}

type Common = { card: React.CSSProperties; kick: React.CSSProperties }
type SelRow = Hitter & { reg: number; gap: number }

function Overall({ d, sel, league, card, kick }: { d: Detail; sel: SelRow; league: Data['league'] } & Common) {
  const rows: [string, Cat][] = [['Pulled fly balls (20°+)', d.cats.pullFly], ['Pulled air, 10–20°', d.cats.pullMid], ['Centre and oppo air balls', d.cats.cenAir], ['Pulled groundballs', d.cats.pullGb], ['All balls in play', d.cats.all]]
  const mx = 1.1
  return (
    <div style={card}>
      <div style={kick}>The question</div>
      <h3 style={{ margin: '2px 0 12px', fontSize: 22, fontWeight: 800 }}>Where does {sel.name.split(' ').slice(-1)[0]}’s wOBA beat or trail xwOBA?</h3>
      {rows.map(([k, c]) => c ? (
        <div key={k} style={{ display: 'grid', gridTemplateColumns: '210px 1fr 150px', gap: 12, alignItems: 'center', padding: '8px 0', borderTop: `1px solid ${C.soft}` }}>
          <div><b style={{ fontSize: 14 }}>{k}</b><div style={{ fontSize: 12, color: C.mute }}>{c.n} balls{c.n < 30 ? ' · thin' : ''}</div></div>
          <svg viewBox="0 0 400 34" style={{ width: '100%', height: 34, opacity: c.n < 30 ? 0.45 : 1 }}>
            <rect x={0} y={4} width={(c.woba / mx) * 400} height={11} fill={C.orange} /><rect x={0} y={19} width={((c.xwoba ?? 0) / mx) * 400} height={11} fill={C.ink} />
          </svg>
          <div style={{ fontSize: 13 }}><span style={{ color: '#B83A0E', fontWeight: 800 }}>wOBA {f3(c.woba)}</span><br /><span style={{ fontWeight: 800 }}>xwOBA {f3(c.xwoba)}</span> · <b style={{ color: c.xwoba != null && c.woba - c.xwoba >= 0 ? diverge(0.9) : diverge(-0.9) }}>{c.xwoba == null ? '' : sg3(c.woba - c.xwoba)}</b></div>
        </div>) : null)}
      <p style={{ fontSize: 12.5, color: C.mute, margin: '10px 0 0' }}>Orange bar = what happened (wOBA on contact). Black bar = what exit velocity and launch angle alone score (xwOBA). Gap colour: red above, blue below. League on contact: wOBA {f3(league.woba)}, xwOBA {f3(league.xwoba)}.</p>
    </div>
  )
}

function FieldSvg({ children, h = 470 }: { children: React.ReactNode; h?: number }) {
  return (
    <svg viewBox={`-260 -20 520 ${h}`} style={{ width: '100%', maxWidth: 760, height: 'auto', display: 'block', margin: '0 auto' }}>
      <g transform="scale(1,-1) translate(0,-440)">
        <path d={`M0 0 L${-330 * Math.sin(Math.PI / 4)} ${330 * Math.cos(Math.PI / 4)} A330 330 0 0 1 ${330 * Math.sin(Math.PI / 4)} ${330 * Math.cos(Math.PI / 4)} Z`} fill="none" />
        {children}
      </g>
    </svg>
  )
}

function Spray({ d, data, sel, card, kick }: { d: Detail; data: Data; sel: SelRow } & Common) {
  return (
    <div style={card}>
      <div style={kick}>The question</div>
      <h3 style={{ margin: '2px 0 10px', fontSize: 22, fontWeight: 800 }}>Where on the field does the gap live?</h3>
      <PolarMap d={d} data={data} sel={sel} />
    </div>
  )
}

/** the polar hexbin map (spray angle against distance, bent onto the field) with the foul-line zones beside it */
function PolarMap({ d, data, sel }: { d: Detail; data: Data; sel: SelRow }) {
  const [bucket, setBucket] = useState<'air' | 'fly'>('air')
  const [metric, setMetric] = useState<'gap' | 'woba'>('gap')
  const hex = d.hexes[bucket]
  const poly = (c: { x: number; y: number }[]) => c.map(p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')
  const val = (h: number[]) => metric === 'gap' ? (h[3] > 0 ? h[4] / h[2] - h[5] / h[3] : null) : h[4] / h[2] - data.league.woba
  const scale = metric === 'gap' ? 0.35 : 0.4
  const pullSign = sel.stand === 'L' ? 1 : -1   // a left-handed hitter pulls toward right field (positive angle)
  const wedge = (from: number, to: number) => { const pts = Array.from({ length: 13 }, (_, i) => { const a = ((from + ((to - from) * i) / 12) * Math.PI) / 180; return `${(450 * Math.sin(a)).toFixed(1)},${(450 * Math.cos(a)).toFixed(1)}` }); return `M0,0 L${pts.join(' L')} Z` }
  const maxN = Math.max(1, ...hex.map(h => h[2]))
  const z = d.zones[bucket]
  const total = Object.values(z).reduce((a, v) => a + v[0], 0)
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1.5fr) minmax(300px,1fr)', gap: 22, alignItems: 'start' }} className="pa-map-grid">
      <style>{`@media(max-width:1000px){.pa-map-grid{grid-template-columns:1fr !important}}`}</style>
      <div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
          {([['air', 'All air balls (LA ≥ 10°)'], ['fly', 'Fly balls only (LA ≥ 20°)']] as const).map(([k, l]) => <button key={k} className="pa-pill" aria-pressed={bucket === k} onClick={() => setBucket(k)}>{l}</button>)}
          <span style={{ width: 12 }} />
          {([['gap', 'wOBA − xwOBA gap'], ['woba', 'Actual wOBA']] as const).map(([k, l]) => <button key={k} className="pa-pill" aria-pressed={metric === k} onClick={() => setMetric(k)}>{l}</button>)}
        </div>
        <svg viewBox="-340 -30 680 500" style={{ width: '100%', maxWidth: 720, height: 'auto', display: 'block', margin: '0 auto' }} role="img" aria-label="Polar hexbin map of his air balls, coloured by gap or wOBA">
          <g transform="scale(1,-1) translate(0,-440)">
            <path d={wedge(pullSign * 30, pullSign * 45)} fill={C.orange} opacity={0.13} />
            <path d={wedge(pullSign * 15, pullSign * 30)} fill={C.orange} opacity={0.06} />
            {[150, 250, 350, 420].map(rr => <path key={rr} d={`M${-rr * Math.sin(Math.PI / 4)} ${rr * Math.cos(Math.PI / 4)} A${rr} ${rr} 0 0 1 ${rr * Math.sin(Math.PI / 4)} ${rr * Math.cos(Math.PI / 4)}`} fill="none" stroke={C.line} />)}
            {hex.map(h => { const v = val(h); const thin = h[2] < 4; return <polygon key={`${h[0]},${h[1]}`} points={poly(polarHexCorners(h[0], h[1], POLAR_R * (0.5 + 0.5 * Math.sqrt(h[2] / maxN))))} fill={v == null ? C.soft : diverge(v / scale)} opacity={thin ? 0.3 : 0.95} stroke="#fff" strokeWidth={0.6}><title>{`${h[2]} balls · wOBA ${f3(h[4] / h[2])}${h[3] ? ` · xwOBA ${f3(h[5] / h[3])}` : ''}${thin ? ' · thin' : ''}`}</title></polygon> })}
            {[-30, -15, 0, 15, 30].map(a => <line key={a} x1={0} y1={0} x2={450 * Math.sin((a * Math.PI) / 180)} y2={450 * Math.cos((a * Math.PI) / 180)} stroke={C.line} strokeDasharray="3 4" />)}
            <path d="M0 0 L-318 318 M0 0 L318 318" stroke={C.ink} strokeWidth={1.2} />
          </g>
          {[200, 300, 400].map(rr => <text key={rr} x={4} y={430 - rr + 12} fontSize={10.5} fill={C.mute} stroke="#fff" strokeWidth={3} paintOrder="stroke">{rr} ft</text>)}
          {[-30, -15, 0, 15, 30].map(a => <text key={a} x={455 * Math.sin((a * Math.PI) / 180) * 1.0} y={440 - 455 * Math.cos((a * Math.PI) / 180) + 0} fontSize={10.5} textAnchor="middle" fill={C.mute} stroke="#fff" strokeWidth={3} paintOrder="stroke">{a === 0 ? 'centre' : `${Math.abs(a)}° ${a * pullSign > 0 ? 'oppo' : 'pull'}`}</text>)}
          <text x={pullSign * 330} y={14} fontSize={12} fontWeight={800} textAnchor={pullSign < 0 ? 'start' : 'end'} fill="#B83A0E">Pull side: foul-line zones shaded</text>
        </svg>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, justifyContent: 'center', fontSize: 12, color: C.mute, marginTop: 6, flexWrap: 'wrap' }}>
          <span>{metric === 'gap' ? `−${scale.toFixed(2)}` : f3(data.league.woba - scale)}</span><i style={{ width: 200, height: 12, borderRadius: 3, background: `linear-gradient(90deg, ${diverge(-1)}, ${diverge(0)}, ${diverge(1)})`, display: 'inline-block' }} /><span>{metric === 'gap' ? `+${scale.toFixed(2)}` : f3(data.league.woba + scale)}</span>
          <span>· {metric === 'gap' ? 'cell wOBA minus xwOBA (red = beat it)' : `cell wOBA against the league ${f3(data.league.woba)} on contact (red = above)`}. Cell size = how many balls (bigger = more); faint = under 4 balls. Shaded orange = the pull side’s foul-line zones. {total} balls; he bats {sel.stand}.</span>
        </div>
      </div>
      <div>
        <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '.14em', textTransform: 'uppercase', color: '#B83A0E', marginBottom: 6 }}>Foul-line zones</div>
        {ZONES.map(([k, label, sub]) => { const v = z[k]; const w = v[0] ? v[2] / v[0] : null; const x = v[1] ? v[3] / v[1] : null; const g = w != null && x != null ? w - x : null; return (
          <div key={k} style={{ display: 'grid', gridTemplateColumns: '1fr 54px 64px', gap: 8, alignItems: 'center', padding: '7px 0', borderTop: `1px solid ${C.soft}`, opacity: v[0] < 10 ? 0.5 : 1 }}>
            <div><b style={{ fontSize: 14 }}>{label}</b><div style={{ fontSize: 11.5, color: C.mute }}>{sub} · {v[0]} balls{v[0] < 10 ? ' · thin' : ''}</div></div>
            <div style={{ fontSize: 12.5, textAlign: 'right' }}>{f3(w)}<div style={{ fontSize: 10.5, color: C.mute }}>wOBA</div></div>
            <div style={{ fontSize: 15, fontWeight: 800, textAlign: 'right', color: g == null ? C.mute : g >= 0 ? '#B02E24' : '#2B6CB0' }}>{g == null ? '—' : sg3(g)}<div style={{ fontSize: 10.5, color: C.mute, fontWeight: 600 }}>vs xwOBA</div></div>
          </div>) })}
        <p style={{ fontSize: 12, color: C.mute, margin: '8px 0 0', lineHeight: 1.5 }}>Zones are cut by how far toward his pull side the ball went, in degrees from the middle of the field. Each row is his {bucket === 'air' ? 'air balls (10°+)' : 'fly balls (20°+)'} only. Fewer than 10 balls is drawn faint.</p>
      </div>
    </div>
  )
}

function Park({ d, data, sel, card, kick }: { d: Detail; data: Data; sel: SelRow } & Common) {
  const codes = Object.keys(data.parks).sort()
  const [park, setPark] = useState(d.home && data.parks[d.home] ? d.home : codes[0])
  useEffect(() => { if (d.home && data.parks[d.home]) setPark(d.home) }, [d.home, data.parks])
  const line = data.parks[park].line
  const f = d.fit[park] ?? [0, 0, 0, 0]
  const ranked = codes.map(c => ({ c, v: d.fit[c] })).filter(x => x.v && x.v[3] >= 10).sort((a, b) => b.v[2] / b.v[3] - a.v[2] / a.v[3])
  const path = LINE_CENTRES.map((a, i) => line[i] == null ? null : [line[i]! * Math.sin((a * Math.PI) / 180), line[i]! * Math.cos((a * Math.PI) / 180)]).filter(Boolean) as number[][]
  const hex = d.hexes.fly
  return (
    <div style={card}>
      <div style={kick}>The question</div>
      <h3 style={{ margin: '2px 0 10px', fontSize: 22, fontWeight: 800 }}>How would his fly balls line up against another park’s home-run line?</h3>
      <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginBottom: 10, flexWrap: 'wrap' }}>
        <label style={{ fontSize: 13, fontWeight: 800, color: C.mute }}>Park <select value={park} onChange={e => setPark(e.target.value)} style={{ border: `1px solid ${C.line}`, borderRadius: 4, padding: '7px 10px', fontFamily: 'inherit', fontSize: 14, marginLeft: 6 }}>{codes.map(c => <option key={c} value={c}>{c}{c === d.home ? ' (his club)' : ''}</option>)}</select></label>
        <span style={{ fontSize: 13, color: '#3d372e' }}>{f[1] ? <><b>{f[0]}</b> of his <b>{f[1]}</b> fly balls ({pc(f[0] / f[1], 0)}) went at least as far as {park}’s home-run line at that angle{f[3] ? <>; pulled fly balls: <b>{f[2]}</b> of <b>{f[3]}</b> ({pc(f[2] / f[3], 0)})</> : null}.</> : 'No usable line for this park.'}</span>
      </div>
      <div className="pa-grid" style={{ gridTemplateColumns: 'minmax(0,1fr) 300px' }}>
        <div>
          <FieldSvg>
            <path d="M0 0 L-250 250 M0 0 L250 250" stroke={C.mute} strokeWidth={1} />
            {hex.map(h => <polygon key={`${h[0]},${h[1]}`} points={polarHexCorners(h[0], h[1]).map(p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')} fill={C.orange} opacity={Math.min(0.85, 0.12 + h[2] * 0.07)} stroke="#fff" strokeWidth={0.5} />)}
            <polyline points={path.map(p => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ')} fill="none" stroke={C.ink} strokeWidth={2.5} strokeDasharray="7 4" />
          </FieldSvg>
          <p style={{ fontSize: 12, color: C.mute, margin: '6px 0 0' }}>Orange hexagons: where his fly balls (20°+) landed, darker = more. Dashed line: {park}’s observed home-run line, the 10th-percentile distance of home runs hit there at each angle, 2023–2026 ({data.parks[park].nHr} home runs). It is where balls have actually left the yard, not a surveyed fence, so wall height is not shown; a gap in the line means fewer than 8 home runs there.</p>
        </div>
        <div>
          <div style={{ ...kick, marginBottom: 6 }}>Pulled fly balls past the line, by park</div>
          {ranked.slice(0, 5).map(x => <Row key={x.c} c={x.c} v={x.v} on={x.c === park} set={setPark} />)}
          <div style={{ fontSize: 12, color: C.mute, margin: '4px 0' }}>…</div>
          {ranked.slice(-3).map(x => <Row key={x.c} c={x.c} v={x.v} on={x.c === park} set={setPark} />)}
          <p style={{ fontSize: 12, color: C.mute, margin: '8px 0 0' }}>A division and schedule summary needs the schedule table and is not in this snapshot. Parks need 10+ of his pulled fly balls with a known line. {sel.name.split(' ').slice(-1)[0]} bats {sel.stand}.</p>
        </div>
      </div>
    </div>
  )
}
function Row({ c, v, on, set }: { c: string; v: number[]; on: boolean; set: (c: string) => void }) {
  const p = v[2] / v[3]
  return <button onClick={() => set(c)} style={{ display: 'grid', gridTemplateColumns: '44px 1fr 60px', gap: 8, alignItems: 'center', width: '100%', border: 0, background: on ? C.soft : 'transparent', padding: '5px 6px', cursor: 'pointer', fontFamily: 'inherit', borderRadius: 4 }}><b style={{ textAlign: 'left', fontSize: 13 }}>{c}</b><i style={{ height: 8, background: C.line, borderRadius: 2, display: 'block' }}><i style={{ display: 'block', height: 8, width: `${p * 100}%`, background: C.orange, borderRadius: 2 }} /></i><span style={{ fontSize: 12.5, fontWeight: 800 }}>{v[2]}/{v[3]}</span></button>
}

function Tax({ d, sel, league, card, kick }: { d: Detail; sel: SelRow; league: Data['league'] } & Common) {
  const t = d.trend
  const W = 760, H = 220, L = 44, R = 12, T = 12, B = 30
  const mxv = Math.max(0.4, ...t.map(x => Math.max(x.pullAir, x.pullGb))) + 0.02
  const X = (i: number) => L + (t.length < 2 ? 0 : (i / (t.length - 1)) * (W - L - R)), Y = (v: number) => T + ((mxv - v) / mxv) * (H - T - B)
  const line = (k: 'pullAir' | 'pullGb') => t.map((x, i) => `${X(i)},${Y(x[k])}`).join(' ')
  const gb = d.cats.pullGb
  return (
    <div style={card}>
      <div style={kick}>The question</div>
      <h3 style={{ margin: '2px 0 10px', fontSize: 22, fontWeight: 800 }}>Is he lifting to the pull side or rolling over?</h3>
      <div className="pa-tiles" style={{ marginBottom: 12 }}>
        {[['Pulled air', `${pc(sel.pullAir)}`, `league ${pc(league.pullAir)}`], ['Pulled groundballs', pc(sel.pullGb), `league ${pc(league.pullGb)}`], ['Pulled grounders: wOBA', f3(gb?.woba), gb ? `xwOBA ${f3(gb.xwoba)} · ${gb.n} balls` : ''], ['Air to grounder, pulled', sel.pullGb > 0 ? (sel.pullAir / sel.pullGb).toFixed(2) : '—', 'pulled air per pulled grounder']].map(([k, v, s]) => <div key={k} style={{ background: C.soft, borderRadius: 6, padding: '8px 12px' }}><div style={{ fontSize: 22, fontWeight: 800 }}>{v}</div><div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '.1em', textTransform: 'uppercase', color: C.mute }}>{k}</div><div style={{ fontSize: 11.5, color: C.mute }}>{s}</div></div>)}
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: 'auto', display: 'block' }} role="img" aria-label="Pulled air rate and pulled groundball rate by month">
        {[0, 0.1, 0.2, 0.3, 0.4].filter(v => v < mxv).map(v => <g key={v}><line x1={L} x2={W - R} y1={Y(v)} y2={Y(v)} stroke={C.line} /><text x={L - 6} y={Y(v) + 4} fontSize={10.5} textAnchor="end" fill={C.mute}>{pc(v, 0)}</text></g>)}
        <polyline points={line('pullAir')} fill="none" stroke={C.orange} strokeWidth={2.6} /><polyline points={line('pullGb')} fill="none" stroke={C.ink} strokeWidth={2.6} strokeDasharray="6 3" />
        {t.map((x, i) => <g key={x.m} opacity={x.n < 30 ? 0.4 : 1}><circle cx={X(i)} cy={Y(x.pullAir)} r={3.5} fill={C.orange} /><circle cx={X(i)} cy={Y(x.pullGb)} r={3.5} fill={C.ink} /><text x={X(i)} y={H - 10} fontSize={10.5} textAnchor="middle" fill={C.mute}>{x.m.slice(5)}<tspan x={X(i)} dy={0} /></text><title>{`${x.m}: ${x.n} balls, pulled air ${pc(x.pullAir)}, pulled grounders ${pc(x.pullGb)}`}</title></g>)}
      </svg>
      <p style={{ fontSize: 12.5, color: C.mute, margin: '6px 0 0' }}><b style={{ color: '#B83A0E' }}>Solid orange</b> = pulled air balls per ball in play; <b style={{ color: C.ink }}>dashed black</b> = pulled grounders. By month; a month with fewer than 30 balls is drawn faint. The “tax” is the pulled-grounder wOBA against its xwOBA: a ball pulled on the ground is worth less than xwOBA says only when that gap is negative.</p>
    </div>
  )
}
