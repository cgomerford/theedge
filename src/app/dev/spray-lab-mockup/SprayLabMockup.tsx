'use client'
// The Spray Lab mockup: strike-zone and pitch-type filters on the left, the field in the middle (2D spray with a polar histogram, or 3D flight paths), the weather simulator on the right.
// Real 2026 balls in play for ten hitters. The flight arcs come from a physics model (src/lib/spray-lab/ballFlightPhysics.ts), NOT from tracked flight data: Statcast gives launch speed, angle and spray, not spin or the real weather.
import { useEffect, useMemo, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import { C, SANS } from '@/components/team/ui'
import XMark from '@/components/XMark'
import { NEUTRAL, carryFt, type Weather } from '@/lib/spray-lab/ballFlightPhysics'

const FlightScene = dynamic(() => import('./FlightScene'), { ssr: false, loading: () => <div style={{ height: 360, background: '#0e1116', borderRadius: 6 }} /> })

type Ball = { x: number; y: number; ang: number; dist: number; la: number; ev: number; wv: number; xw: number | null; event: string; pt: string | null; px: number | null; pz: number | null; top: number | null; bot: number | null; home: string; i: number }
type Hitter = { id: number; name: string; team: string; stand: string; balls: Ball[] }
type Parks = Record<string, { line: (number | null)[]; nHr: number }>
type Raw = [number, number, number, number, number, number | null, string, string | null, number | null, number | null, number | null, number | null, string]

const f3 = (v: number | null | undefined) => (v == null ? '—' : v.toFixed(3).replace(/^0\./, '.').replace(/^-0\./, '−.'))
const sg3 = (v: number) => `${v < 0 ? '−' : '+'}${Math.abs(v).toFixed(3).replace(/^0/, '')}`
const RED = [200, 55, 45], BLUE = [43, 108, 176], MID = [244, 241, 234]
const mix = (a: number[], b: number[], t: number) => `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(',')})`
const diverge = (v: number) => (v >= 0 ? mix(MID, RED, Math.min(1, v)) : mix(MID, BLUE, Math.min(1, -v)))
const card: React.CSSProperties = { background: '#fff', border: `1px solid ${C.line}`, borderRadius: 6, padding: 14 }
const kick: React.CSSProperties = { fontSize: 10, fontWeight: 800, letterSpacing: '.14em', textTransform: 'uppercase', color: '#B83A0E' }
const btn = (on = false): React.CSSProperties => ({ fontFamily: SANS, fontWeight: 800, fontSize: 12.5, padding: '6px 12px', borderRadius: 6, cursor: 'pointer', border: `1px solid ${on ? C.ink : C.line}`, background: on ? C.ink : '#fff', color: on ? '#fff' : C.ink })
const mean = (a: number[]) => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : NaN)
const PILLS: { k: string; l: string; codes: string[] }[] = [
  { k: 'FF', l: '4-Seam', codes: ['FF'] }, { k: 'SL', l: 'Slider', codes: ['SL'] }, { k: 'SI', l: 'Sinker', codes: ['SI'] }, { k: 'CH', l: 'Changeup', codes: ['CH'] }, { k: 'CU', l: 'Curveball', codes: ['CU', 'KC'] }, { k: 'OT', l: 'Other', codes: [] },
]
const pillOf = (pt: string | null) => (pt == null ? null : PILLS.find(p => p.codes.includes(pt))?.k ?? 'OT')
const HALF = 0.83
/** zone cell 0..8 (row 0 = top, column 0 = the catcher's left) or -1 when the pitch crossed outside the zone; null when the pitch location is unknown */
function zoneOf(b: Ball): number | null | -1 {
  if (b.px == null || b.pz == null || b.top == null || b.bot == null) return null
  const t = (b.pz - b.bot) / (b.top - b.bot)
  if (Math.abs(b.px) > HALF || t < 0 || t > 1) return -1
  const col = b.px < -HALF / 3 ? 0 : b.px > HALF / 3 ? 2 : 1, row = t > 2 / 3 ? 0 : t > 1 / 3 ? 1 : 2
  return row * 3 + col
}
const isPulled = (b: Ball, stand: string) => (stand === 'R' ? b.ang < -15 : b.ang > 15)
const isFly = (b: Ball) => b.la >= 20 && b.la <= 55

/** the park's observed home-run line at a field angle: linear between the 10-degree bins (-40..40), flat beyond; null if the park has no line */
function wallAt(line: (number | null)[], ang: number): number | null {
  const pts = line.map((d, i) => (d == null ? null : [-40 + i * 10, d] as [number, number])).filter((p): p is [number, number] => !!p)
  if (!pts.length) return null
  if (ang <= pts[0][0]) return pts[0][1]
  if (ang >= pts[pts.length - 1][0]) return pts[pts.length - 1][1]
  for (let i = 1; i < pts.length; i++) if (ang <= pts[i][0]) { const [a0, d0] = pts[i - 1], [a1, d1] = pts[i]; return d0 + ((d1 - d0) * (ang - a0)) / (a1 - a0) }
  return null
}

export default function SprayLabMockup({ parks }: { parks: Parks }) {
  const [hitters, setHitters] = useState<Hitter[] | null>(null)
  const [hid, setHid] = useState(670541)
  const [cells, setCells] = useState<number[]>([])
  const [types, setTypes] = useState<string[]>([])
  const [mode, setMode] = useState<'2d' | '3d'>('2d')
  const [chosen, setChosen] = useState<number[]>([])
  const [wx, setWx] = useState<Weather>({ ...NEUTRAL })
  const [error, setError] = useState('')

  useEffect(() => {
    fetch('/dev/spray-lab-mockup.json').then(r => r.json()).then((j: { hitters: { id: number; name: string; team: string; stand: string; balls: Raw[] }[] }) => {
      setHitters(j.hitters.map(h => ({ ...h, balls: h.balls.filter(r => r[0] != null && r[1] != null && r[2] != null && r[3] != null).map((r, i): Ball => {
        const x = 2.5 * (r[0] - 125.42), y = 2.5 * (198.27 - r[1])
        return { x, y, ang: (Math.atan2(x, y) * 180) / Math.PI, dist: Math.hypot(x, y), la: r[2], ev: r[3], wv: r[4], xw: r[5], event: r[6], pt: r[7], px: r[8], pz: r[9], top: r[10], bot: r[11], home: r[12], i }
      }) })))
    }).catch(() => setError('The snapshot file could not be loaded. Run scripts/build_spray_lab_mockup_snapshot.py.'))
  }, [])

  // a link can carry the view (?mode=3d&top=1&wind=15&dir=0&temp=70&alt=5200&hitter=id), so a mockup state can be shared
  const [pre, setPre] = useState<URLSearchParams | null>(null)
  useEffect(() => { const q = new URLSearchParams(window.location.search); setPre(q); if (q.get('mode') === '3d') setMode('3d'); if (q.get('hitter')) setHid(+q.get('hitter')!); const n = (k: string, d: number) => (q.get(k) != null ? +q.get(k)! : d); setWx({ windMph: n('wind', 0), windDirDeg: n('dir', 0), tempF: n('temp', 70), altitudeFt: n('alt', 0) }) }, [])
  const h = hitters?.find(x => x.id === hid)
  const [park, setPark] = useState<string>('')
  const homeTeam = useMemo(() => { if (!h) return ''; const c: Record<string, number> = {}; h.balls.forEach(b => { c[b.home] = (c[b.home] || 0) + 1 }); return Object.entries(c).sort((a, b) => b[1] - a[1])[0]?.[0] ?? '' }, [h])
  useEffect(() => { setPark(homeTeam); setChosen([]); setCells([]); setTypes([]) }, [homeTeam, hid])
  const fired = useRef(false)

  // the zone filter alone (what the pitch badges are computed on), then the full filter
  const zoneBalls = useMemo(() => (h ? h.balls.filter(b => { if (!cells.length) return true; const z = zoneOf(b); return z != null && z >= 0 && cells.includes(z) }) : []), [h, cells])
  const bs = useMemo(() => (types.length ? zoneBalls.filter(b => types.includes(pillOf(b.pt) ?? '')) : zoneBalls), [zoneBalls, types])
  const fly = useMemo(() => bs.filter(isFly), [bs])
  const line = parks[park]?.line ?? []
  const wall = useMemo(() => { const out: [number, number][] = []; for (let a = -45; a <= 45; a += 5) { const d = wallAt(line, a); if (d != null) out.push([a, d]) } return out }, [line])

  // the counterfactual: model carry in the dialled weather against neutral air, on each fly ball; real HRs are kept as the anchor
  const cf = useMemo(() => {
    const neutral = new Map<number, number>()
    let gained = 0, lost = 0, hrs = 0; const deltas: number[] = []
    for (const b of fly) {
      const lau = { evMph: b.ev, laDeg: b.la, sprayDeg: b.ang }
      const n = carryFt(lau), w = carryFt(lau, wx); neutral.set(b.i, n); deltas.push(w - n)
      const wl = wallAt(parks[b.home]?.line ?? [], b.ang)
      if (b.event === 'home_run') hrs++
      if (wl != null) { const hn = n >= wl, hw = w >= wl; if (!hn && hw) gained++; if (hn && !hw) lost++ }
    }
    return { hrs, sim: hrs + gained - lost, gained, lost, avg: mean(deltas), n: fly.length }
  }, [fly, wx, parks])

  useEffect(() => { if (!fired.current && pre?.get('top') && fly.length && homeTeam && park === homeTeam) { fired.current = true; setChosen([...fly].sort((a, b) => b.dist - a.dist).slice(0, 10).map(b => b.i)) } })
  const top10 = () => setChosen([...fly].sort((a, b) => b.dist - a.dist).slice(0, 10).map(b => b.i))
  const arcs = useMemo(() => (h ? chosen.map(i => h.balls[i]).filter(Boolean).map(b => ({ id: b.i, launch: { evMph: b.ev, laDeg: b.la, sprayDeg: b.ang } })) : []), [h, chosen])
  const toggle = (i: number) => setChosen(c => (c.includes(i) ? c.filter(x => x !== i) : [...c, i]))
  const neutralWx = JSON.stringify(wx) === JSON.stringify(NEUTRAL)

  if (error) return <div style={{ padding: 40, fontFamily: SANS }}>{error}</div>
  if (!h) return <div style={{ padding: 40, fontFamily: SANS, color: C.mute }}>Loading balls in play…</div>

  const woba = mean(bs.map(b => b.wv)), xw = mean(bs.filter(b => b.xw != null).map(b => b.xw as number))
  const pullAir = bs.length ? bs.filter(b => isPulled(b, h.stand) && b.la >= 10).length / bs.length : NaN
  const cellStat = (z: number) => { const s = h.balls.filter(b => zoneOf(b) === z && (!types.length || types.includes(pillOf(b.pt) ?? ''))); return { n: s.length, gap: s.length ? mean(s.map(b => b.wv)) - mean(s.filter(b => b.xw != null).map(b => b.xw as number)) : NaN } }
  const selBall = chosen.length === 1 ? h.balls[chosen[0]] : null

  return (
    <div style={{ background: C.cream, minHeight: '100vh', fontFamily: SANS, color: C.ink }}>
      <style>{`.sl-grid{display:grid;grid-template-columns:290px minmax(0,1fr) 310px;gap:16px;align-items:start}@media(max-width:1150px){.sl-grid{grid-template-columns:1fr}}`}</style>
      <div style={{ maxWidth: 1800, margin: '0 auto', padding: '24px 32px 60px' }}>
        <div style={{ background: C.yellow, borderRadius: 6, padding: '8px 14px', fontSize: 13, fontWeight: 800, marginBottom: 18 }}>MOCKUP on real 2026 balls in play for ten hitters. The 3D arcs are a physics model from launch speed, angle and spray (spin is assumed, the weather is the one you set); they are not tracked flight paths. Not linked anywhere.</div>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 14, flexWrap: 'wrap', alignItems: 'flex-end', marginBottom: 14 }}>
          <div><div style={kick}><XMark />Spray Lab</div><h1 style={{ margin: '4px 0 0', fontSize: 'clamp(28px,4vw,44px)', fontWeight: 800, letterSpacing: '-.02em', lineHeight: 1.05 }}>{h.name}: where the contact goes, and what the weather would change</h1></div>
          <label style={{ fontSize: 12.5, fontWeight: 800, color: C.mute }}>Hitter{' '}<select value={hid} onChange={e => setHid(+e.target.value)} style={{ fontFamily: SANS, fontSize: 13, fontWeight: 700, border: `1px solid ${C.line}`, borderRadius: 6, padding: '6px 8px', background: '#fff' }}>{hitters!.map(x => <option key={x.id} value={x.id}>{x.name} · {x.team} · bats {x.stand}</option>)}</select></label>
        </div>

        <div className="sl-grid">
          {/* ---------- left: what was thrown ---------- */}
          <div style={{ display: 'grid', gap: 14, minWidth: 0 }}>
            <div style={card}>
              <div style={kick}>Where the pitch crossed the plate</div>
              <p style={{ fontSize: 12, color: C.mute, margin: '4px 0 8px', lineHeight: 1.45 }}>Catcher’s view. Choose cells to keep only balls hit off pitches there. Colour = his wOBAcon minus xwOBAcon in that cell; the number is balls in play.</p>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,minmax(0,1fr))', gap: 4 }}>
                {Array.from({ length: 9 }, (_, z) => { const s = cellStat(z), on = cells.includes(z); return (
                  <button key={z} onClick={() => setCells(c => (c.includes(z) ? c.filter(x => x !== z) : [...c, z]))} aria-pressed={on} style={{ aspectRatio: '1', border: on ? `2px solid ${C.ink}` : `1px solid ${C.line}`, borderRadius: 4, cursor: 'pointer', fontFamily: SANS, background: s.n >= 8 && !isNaN(s.gap) ? diverge(s.gap / 0.35) : C.soft, opacity: s.n < 8 ? 0.55 : 1 }}>
                    <div style={{ fontSize: 15, fontWeight: 800 }}>{s.n}</div><div style={{ fontSize: 10.5, fontWeight: 700 }}>{s.n >= 8 && !isNaN(s.gap) ? sg3(s.gap) : 'thin'}</div>
                  </button>) })}
              </div>
              <div style={{ marginTop: 8, display: 'flex', gap: 6 }}><button style={btn()} onClick={() => setCells([])}>All pitches</button><span style={{ fontSize: 12, color: C.mute, alignSelf: 'center' }}>{cells.length ? `${cells.length} cell${cells.length > 1 ? 's' : ''}` : 'whole zone and beyond'}</span></div>
            </div>
            <div style={card}>
              <div style={kick}>Pitch type</div>
              <p style={{ fontSize: 12, color: C.mute, margin: '4px 0 8px', lineHeight: 1.45 }}>Badge = wOBAcon minus xwOBAcon on balls hit off that pitch type (in the zone cells you chose). Greyed under 10 balls.</p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {PILLS.map(p => { const s = zoneBalls.filter(b => pillOf(b.pt) === p.k), g = s.length ? mean(s.map(b => b.wv)) - mean(s.filter(b => b.xw != null).map(b => b.xw as number)) : NaN, on = types.includes(p.k); return (
                  <button key={p.k} onClick={() => setTypes(t => (t.includes(p.k) ? t.filter(x => x !== p.k) : [...t, p.k]))} aria-pressed={on} style={{ ...btn(on), opacity: s.length < 10 ? 0.55 : 1, display: 'inline-flex', gap: 6, alignItems: 'center' }}>
                    {p.l}<span style={{ background: s.length >= 10 && !isNaN(g) ? diverge(g / 0.35) : C.soft, color: C.ink, borderRadius: 4, padding: '1px 5px', fontSize: 11 }}>{s.length >= 10 && !isNaN(g) ? sg3(g) : s.length}</span>
                  </button>) })}
              </div>
            </div>
            <div style={card}>
              <div style={kick}>Pull-Air metric card</div>
              <div style={{ fontSize: 12, color: C.mute, margin: '2px 0 8px' }}>{bs.length} balls in play after the filters (on contact)</div>
              {[['wOBAcon', woba, C.orange], ['xwOBAcon', xw, C.ink]].map(([l, v, c]) => <div key={l as string} style={{ display: 'grid', gridTemplateColumns: '74px 1fr 46px', gap: 8, alignItems: 'center', fontSize: 12.5, fontWeight: 700, margin: '4px 0' }}><span>{l as string}</span><span style={{ background: C.soft, height: 12, borderRadius: 3 }}><span style={{ display: 'block', height: 12, borderRadius: 3, background: c as string, width: `${Math.min(100, ((v as number) || 0) / 0.8 * 100)}%` }} /></span><b style={{ textAlign: 'right' }}>{f3(v as number)}</b></div>)}
              <div style={{ marginTop: 8, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <span style={{ background: bs.length >= 10 ? diverge((woba - xw) / 0.2) : C.soft, borderRadius: 6, padding: '3px 9px', fontWeight: 800, fontSize: 13 }}>{bs.length >= 10 ? `${sg3(woba - xw)} gap` : 'thin sample'}</span>
                <span style={{ fontSize: 12.5, fontWeight: 700 }}>Pull air {isNaN(pullAir) ? '—' : `${(pullAir * 100).toFixed(1)}%`}</span>
              </div>
              <p style={{ fontSize: 11.5, color: C.mute, margin: '8px 0 0', lineHeight: 1.45 }}>Pull air = balls pulled more than 15° and hit at 10°+ launch angle, per ball in play. Reached-on-error balls are scored as outs, as Savant does.</p>
            </div>
          </div>

          {/* ---------- centre: the field ---------- */}
          <div style={{ ...card, minWidth: 0 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', alignItems: 'center', marginBottom: 10 }}>
              <div style={{ display: 'flex', gap: 6 }}><button style={btn(mode === '2d')} onClick={() => setMode('2d')}>2D Spray &amp; Distribution</button><button style={btn(mode === '3d')} onClick={() => setMode('3d')}>3D Flight Path</button></div>
              <label style={{ fontSize: 12.5, fontWeight: 800, color: C.mute }}>Park line{' '}<select value={park} onChange={e => setPark(e.target.value)} style={{ fontFamily: SANS, fontSize: 12.5, fontWeight: 700, border: `1px solid ${C.line}`, borderRadius: 6, padding: '4px 6px', background: '#fff' }}>{Object.keys(parks).sort().map(t => <option key={t}>{t}</option>)}</select></label>
            </div>
            {mode === '2d'
              ? <Field2D bs={bs} wall={wall} chosen={chosen} toggle={toggle} stand={h.stand} />
              : <div>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginBottom: 8 }}>
                    <button style={btn()} onClick={top10}>Show the 10 longest fly balls</button><button style={btn()} onClick={() => setChosen([])}>Clear</button>
                    <span style={{ fontSize: 12.5, color: C.mute }}>{fly.length} fly balls (20°–55°) after the filters · {chosen.length ? `${chosen.length} drawn` : 'choose a dot in 2D, or use the button'}</span>
                  </div>
                  <FlightScene arcs={arcs} weather={wx} wall={wall} />
                  <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', fontSize: 12.5, fontWeight: 700, margin: '8px 0 0', alignItems: 'center' }}>
                    <span><i style={{ display: 'inline-block', width: 26, borderTop: '3px solid #22d3ee', verticalAlign: 'middle', marginRight: 6 }} />Model arc, neutral air (70°F, sea level, no wind)</span>
                    <span><i style={{ display: 'inline-block', width: 26, borderTop: '3px dashed #f59e0b', verticalAlign: 'middle', marginRight: 6 }} />Same ball in the weather you set{neutralWx ? ' (none set yet: it overlaps)' : ''}</span>
                  </div>
                  {selBall && <p style={{ fontSize: 12.5, margin: '8px 0 0', color: '#5b5347' }}>{selBall.ev.toFixed(1)} mph at {selBall.la}°: hit distance on the chart {Math.round(selBall.dist)} ft, model carry in neutral air {Math.round(carryFt({ evMph: selBall.ev, laDeg: selBall.la, sprayDeg: selBall.ang }))} ft, in your weather {Math.round(carryFt({ evMph: selBall.ev, laDeg: selBall.la, sprayDeg: selBall.ang }, wx))} ft.</p>}
                </div>}
            <p style={{ fontSize: 11.5, color: C.mute, margin: '10px 0 0', lineHeight: 1.5 }}>Source: Baseball Savant {2026} batted balls (hit location, exit velocity, launch angle, wOBA, xwOBA) joined to pitch location and type; park lines are the 10th-percentile home-run distance per 10° bin, 2023–26. Our data has no fence heights, so the 3D wall is drawn at a fixed 10 ft for scale.</p>
          </div>

          {/* ---------- right: weather ---------- */}
          <div style={{ display: 'grid', gap: 14 }}>
            <WeatherPanel wx={wx} set={setWx} />
            <div style={card}>
              <div style={kick}>What the weather would change</div>
              <p style={{ fontSize: 12, color: C.mute, margin: '4px 0 8px', lineHeight: 1.45 }}>On the {cf.n} fly balls after the filters, each judged against its own park’s home-run line.</p>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                <div style={{ background: C.soft, borderRadius: 6, padding: 10 }}><div style={{ fontSize: 11, fontWeight: 800, color: C.mute }}>Actual HRs</div><div style={{ fontSize: 30, fontWeight: 800 }}>{cf.hrs}</div></div>
                <div style={{ background: neutralWx ? C.soft : '#FFF1EA', borderRadius: 6, padding: 10 }}><div style={{ fontSize: 11, fontWeight: 800, color: C.mute }}>Simulated HRs</div><div style={{ fontSize: 30, fontWeight: 800, color: '#B83A0E' }}>{cf.sim}</div></div>
              </div>
              <div style={{ marginTop: 8, fontSize: 13, fontWeight: 700 }}>Average distance change: <b style={{ fontSize: 17 }}>{isNaN(cf.avg) ? '—' : `${cf.avg >= 0 ? '+' : '−'}${Math.abs(cf.avg).toFixed(1)} ft`}</b></div>
              <div style={{ fontSize: 12, color: C.mute, marginTop: 4 }}>{cf.gained} balls carried over the line, {cf.lost} held in.</div>
              <p style={{ fontSize: 11.5, color: C.mute, margin: '8px 0 0', lineHeight: 1.45 }}>Method: the model carries every fly ball in neutral air and in your weather; the difference moves it over or back from the park line. Simulated HRs = actual HRs + balls gained − balls lost. A description of what the weather does to balls already hit, not of future games.</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

function Field2D({ bs, wall, chosen, toggle, stand }: { bs: Ball[]; wall: [number, number][]; chosen: number[]; toggle: (i: number) => void; stand: string }) {
  const bins = Array.from({ length: 6 }, (_, k) => ({ lo: -45 + k * 15, n: 0 }))
  bs.forEach(b => { const k = Math.floor((b.ang + 45) / 15); if (k >= 0 && k < 6) bins[k].n++ })
  const mx = Math.max(1, ...bins.map(b => b.n))
  const pt = (a: number, d: number) => [d * Math.sin((a * Math.PI) / 180), -d * Math.cos((a * Math.PI) / 180)]
  const wedge = (lo: number, hi: number, r: number) => { const p0 = pt(lo, r), p1 = pt(hi, r); return `M0 0 L${p0[0]} ${p0[1]} A${r} ${r} 0 0 1 ${p1[0]} ${p1[1]} Z` }
  const b = 63.64
  return (
    <svg viewBox="-340 -440 680 480" style={{ width: '100%', maxWidth: 820, height: 'auto', display: 'block', margin: '0 auto' }} role="img" aria-label="Spray chart with a polar histogram behind the dots">
      <path d={wedge(-45, 45, 400)} fill="#F4F1EA" />
      {bins.map(k => <path key={k.lo} d={wedge(k.lo, k.lo + 15, 40 + (k.n / mx) * 330)} fill="#FF5722" opacity={0.2} stroke="#FF5722" strokeOpacity={0.55} />)}
      {bins.map(k => { const m = pt(k.lo + 7.5, 40 + (k.n / mx) * 330 + 12); return <text key={'t' + k.lo} x={m[0]} y={m[1]} fontSize={11} fontWeight={800} textAnchor="middle" fill="#B83A0E" stroke="#FAF8F3" strokeWidth={3} paintOrder="stroke">{k.n}</text> })}
      <path d={`M0 0 L${pt(-45, 330)[0]} ${pt(-45, 330)[1]} M0 0 L${pt(45, 330)[0]} ${pt(45, 330)[1]}`} stroke="#8a8275" strokeWidth={1.2} fill="none" />
      <path d={`M0 0 L${b} ${-b} L0 ${-2 * b} L${-b} ${-b} Z`} fill="none" stroke="#a89e8c" />
      {wall.length > 1 && <polyline points={wall.map(([a, d]) => pt(a, d).join(',')).join(' ')} fill="none" stroke={C.ink} strokeWidth={1.6} strokeDasharray="6 4" />}
      {bs.filter(x => x.y > -10 && Math.abs(x.ang) <= 55).map(x => { const on = chosen.includes(x.i); const g = x.xw == null ? 0 : x.wv - x.xw; return <circle key={x.i} cx={x.x} cy={-x.y} r={on ? 6 : 3.3} fill={diverge(g / 0.8)} stroke={on ? C.ink : 'rgba(0,0,0,.35)'} strokeWidth={on ? 2 : 0.5} opacity={0.92} onClick={() => toggle(x.i)} style={{ cursor: 'pointer' }}><title>{`${x.event.replace(/_/g, ' ')}: ${x.ev.toFixed(1)} mph, ${x.la}°, ${Math.round(x.dist)} ft`}</title></circle> })}
      <text x={-325} y={30} fontSize={11} fill={C.mute}>Wedges = how many balls went each 15° (pull side: {stand === 'R' ? 'left' : 'right'} field). Dot colour = actual wOBA minus xwOBA on that ball: red above, blue below. Dashed = park’s observed home-run line.</text>
    </svg>
  )
}

function WeatherPanel({ wx, set }: { wx: Weather; set: (w: Weather) => void }) {
  const ref = useRef<SVGSVGElement>(null)
  const drag = (e: React.PointerEvent) => {
    if (e.type === 'pointermove' && e.buttons !== 1) return
    const r = ref.current!.getBoundingClientRect(), dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2)
    set({ ...wx, windDirDeg: Math.round(((Math.atan2(dx, -dy) * 180) / Math.PI + 360) % 360) })
  }
  const a = (wx.windDirDeg * Math.PI) / 180, L = 52
  const word = wx.windMph === 0 ? 'calm' : (() => { const d = ((wx.windDirDeg + 360) % 360); return d < 30 || d > 330 ? 'blowing out to centre' : d > 150 && d < 210 ? 'blowing in from centre' : d < 180 ? 'blowing toward right field' : 'blowing toward left field' })()
  const sl = (label: string, v: number, min: number, max: number, unit: string, on: (n: number) => void) => <label style={{ display: 'block', margin: '10px 0 0', fontSize: 12.5, fontWeight: 800 }}>{label}: <b>{v}{unit}</b><input type="range" min={min} max={max} value={v} onChange={e => on(+e.target.value)} style={{ width: '100%' }} /></label>
  return (
    <div style={card}>
      <div style={kick}>Weather simulator</div>
      <div style={{ display: 'flex', gap: 12, alignItems: 'center', marginTop: 6 }}>
        <svg ref={ref} width={130} height={130} viewBox="-65 -65 130 130" onPointerDown={e => { (e.target as Element).setPointerCapture?.(e.pointerId); drag(e) }} onPointerMove={drag} style={{ touchAction: 'none', cursor: 'grab', flexShrink: 0 }} role="slider" aria-label="Wind direction" aria-valuenow={wx.windDirDeg}>
          <circle r={60} fill="#fff" stroke={C.line} strokeWidth={2} /><circle r={30} fill="none" stroke={C.soft} />
          <text y={-47} fontSize={10} fontWeight={800} textAnchor="middle" fill={C.mute}>CF</text><text x={50} y={4} fontSize={10} fontWeight={800} textAnchor="middle" fill={C.mute}>RF</text><text x={-50} y={4} fontSize={10} fontWeight={800} textAnchor="middle" fill={C.mute}>LF</text><text y={55} fontSize={10} fontWeight={800} textAnchor="middle" fill={C.mute}>HOME</text>
          {wx.windMph > 0 && <g><line x1={-Math.sin(a) * L * 0.4} y1={Math.cos(a) * L * 0.4} x2={Math.sin(a) * L} y2={-Math.cos(a) * L} stroke="#FF5722" strokeWidth={4} strokeLinecap="round" /><circle cx={Math.sin(a) * L} cy={-Math.cos(a) * L} r={5} fill="#FF5722" /></g>}
        </svg>
        <div style={{ fontSize: 12.5, lineHeight: 1.45 }}><b>{wx.windMph} mph</b>, {word}.<br /><span style={{ color: C.mute }}>Drag the dial to turn the wind; the dot is where it blows toward.</span></div>
      </div>
      {sl('Wind', wx.windMph, 0, 25, ' mph', n => set({ ...wx, windMph: n }))}
      {sl('Temperature', wx.tempF, 40, 105, '°F', n => set({ ...wx, tempF: n }))}
      {sl('Altitude', wx.altitudeFt, 0, 5280, ' ft', n => set({ ...wx, altitudeFt: n }))}
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
        <button style={btn(wx.altitudeFt === 0)} onClick={() => set({ ...wx, altitudeFt: 0 })}>Sea Level</button>
        <button style={btn(wx.altitudeFt === 5200)} onClick={() => set({ ...wx, altitudeFt: 5200 })}>Coors Field</button>
        <button style={{ ...btn(), marginLeft: 'auto' }} onClick={() => set({ ...NEUTRAL })}>Neutral Weather</button>
      </div>
    </div>
  )
}
