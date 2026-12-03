'use client'
// The Pro Dashboard mockup: slicers across the top, a canvas of tiles (scatter, bars, histogram, table, KPI), a fields pane on the right.
// Clicking a dot, bar or row selects that hitter in EVERY tile (cross-highlight); slicers filter every tile. Save keeps the layout in this browser, Share copies a link that carries it, Export draws the canvas to a PNG.
// Real 2026 data: one dataset is live here (hitters, Savant wOBA / xwOBA and the Pull-Air fields); the other datasets from the chart builder are listed but not wired in this mockup.
import { useEffect, useMemo, useRef, useState } from 'react'
import { toPng } from 'html-to-image'
import { C, SANS } from '@/components/team/ui'
import XMark from '@/components/XMark'

type H = { id: number; name: string; team: string; stand: string; bbe: number; woba: number; xwoba: number; pullAir: number; pullFly: number; pullGb: number; ev90: number; pa: number; wobaPA: number; xwobaPA: number }
type Row = H & { gapCon: number; gapPA: number }
type Kind = 'scatter' | 'bars' | 'hist' | 'table' | 'kpi'
type Tile = { id: string; kind: Kind; x: string; y: string; color: string; span: 1 | 2 }
type Slicers = { team: string; stand: string; minBbe: number }

const pct = (v: number) => `${(v * 100).toFixed(1)}%`
const w3 = (v: number) => v.toFixed(3).replace(/^0\./, '.').replace(/^-0\./, '−.')
const FIELDS: { k: keyof Row; l: string; f: (v: number) => string; group: string }[] = [
  { k: 'pullAir', l: 'Pull Air%', f: pct, group: 'Direction' }, { k: 'pullFly', l: 'Pull fly ball%', f: pct, group: 'Direction' }, { k: 'pullGb', l: 'Pull groundball%', f: pct, group: 'Direction' },
  { k: 'ev90', l: 'EV90 (mph)', f: v => v.toFixed(1), group: 'Contact' }, { k: 'bbe', l: 'Balls in play', f: v => String(Math.round(v)), group: 'Sample' }, { k: 'pa', l: 'Plate appearances', f: v => String(Math.round(v)), group: 'Sample' },
  { k: 'wobaPA', l: 'wOBA', f: w3, group: 'All plate appearances' }, { k: 'xwobaPA', l: 'xwOBA', f: w3, group: 'All plate appearances' }, { k: 'gapPA', l: 'wOBA − xwOBA', f: w3, group: 'All plate appearances' },
  { k: 'woba', l: 'wOBAcon', f: w3, group: 'On contact' }, { k: 'xwoba', l: 'xwOBAcon', f: w3, group: 'On contact' }, { k: 'gapCon', l: 'wOBAcon − xwOBAcon', f: w3, group: 'On contact' },
]
const FD = new Map(FIELDS.map(f => [f.k as string, f]))
const KINDS: { k: Kind; l: string }[] = [{ k: 'scatter', l: 'Scatter' }, { k: 'bars', l: 'Top 15 bars' }, { k: 'hist', l: 'Histogram' }, { k: 'table', l: 'Table' }, { k: 'kpi', l: 'Number' }]
const DATASETS: { group: string; items: { label: string; live: boolean }[] }[] = [
  { group: 'Hitters', items: [{ label: 'Hitters 2026: Savant wOBA, xwOBA and Pull-Air fields', live: true }, { label: 'Every hitter metric (60+ stats)', live: false }, { label: 'Hitter percentile ranks', live: false }, { label: 'Bat tracking', live: false }] },
  { group: 'Pitchers', items: [{ label: 'Every pitcher metric (70+ stats)', live: false }, { label: 'Pitch arsenal, one row per pitch type', live: false }, { label: 'Pitch shape by pitch type', live: false }] },
  { group: 'Teams', items: [{ label: 'Team batting and pitching', live: false }, { label: 'Team situations (count, outs, runners)', live: false }] },
  { group: 'Ball level', items: [{ label: 'Every ball in play with hit location', live: false }] },
]
const STORE = 'x9_dashboard_mockup_v1'
let seq = 10
const newId = () => 't' + seq++
const starter = (): Tile[] => [
  { id: 't1', kind: 'scatter', x: 'pullAir', y: 'gapPA', color: 'ev90', span: 2 },
  { id: 't2', kind: 'bars', x: 'gapPA', y: 'gapPA', color: 'ev90', span: 1 },
  { id: 't3', kind: 'hist', x: 'pullAir', y: 'pullAir', color: 'ev90', span: 1 },
  { id: 't4', kind: 'table', x: 'gapPA', y: 'pullAir', color: 'ev90', span: 2 },
]
const RED = [200, 55, 45], BLUE = [43, 108, 176], MID = [244, 241, 234]
const mix = (a: number[], b: number[], t: number) => `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(',')})`
const diverge = (v: number) => (v >= 0 ? mix(MID, RED, Math.min(1, v)) : mix(MID, BLUE, Math.min(1, -v)))
const quant = (a: number[], p: number) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))] }
const card: React.CSSProperties = { background: '#fff', border: `1px solid ${C.line}`, borderRadius: 6, padding: 14 }
const kick: React.CSSProperties = { fontSize: 10, fontWeight: 800, letterSpacing: '.14em', textTransform: 'uppercase', color: '#B83A0E' }
const sel$: React.CSSProperties = { fontFamily: SANS, fontSize: 12.5, fontWeight: 700, border: `1px solid ${C.line}`, borderRadius: 6, padding: '5px 8px', background: '#fff', color: C.ink, maxWidth: '100%' }
const btn = (on = false): React.CSSProperties => ({ fontFamily: SANS, fontWeight: 800, fontSize: 12.5, padding: '6px 12px', borderRadius: 6, cursor: 'pointer', border: `1px solid ${on ? C.ink : C.line}`, background: on ? C.ink : '#fff', color: on ? '#fff' : C.ink })

export default function DashboardMockup({ hitters, season }: { hitters: H[]; season: number }) {
  const all: Row[] = useMemo(() => hitters.map(h => ({ ...h, gapCon: h.woba - h.xwoba, gapPA: h.wobaPA - h.xwobaPA })), [hitters])
  const teams = useMemo(() => Array.from(new Set(all.map(r => r.team))).sort(), [all])
  const [tiles, setTiles] = useState<Tile[]>(starter)
  const [name, setName] = useState('My dashboard')
  const [sl, setSl] = useState<Slicers>({ team: 'all', stand: 'all', minBbe: 150 })
  const [picked, setPicked] = useState<number[]>([])
  const [only, setOnly] = useState(false)
  const [active, setActive] = useState('t1')
  const [note, setNote] = useState('')
  const canvas = useRef<HTMLDivElement>(null)

  useEffect(() => {
    try {
      const fromUrl = new URLSearchParams(window.location.search).get('d')
      const raw = fromUrl ? atob(fromUrl) : localStorage.getItem(STORE)
      const s = raw ? JSON.parse(raw) : null
      if (s && Array.isArray(s.tiles) && s.tiles.every((t: Tile) => FD.has(t.x) && FD.has(t.y) && FD.has(t.color))) { setTiles(s.tiles); setName(String(s.name || 'My dashboard')); if (s.sl) setSl(s.sl); if (Array.isArray(s.picked)) setPicked(s.picked) }
    } catch { /* blocked storage or a bad link: keep the starter dashboard */ }
  }, [])

  const rows = useMemo(() => all.filter(r => r.bbe >= sl.minBbe && (sl.team === 'all' || r.team === sl.team) && (sl.stand === 'all' || r.stand === sl.stand)), [all, sl])
  const vis = only && picked.length ? rows.filter(r => picked.includes(r.id)) : rows
  const toggle = (id: number) => setPicked(p => (p.includes(id) ? p.filter(x => x !== id) : [...p, id]))
  const upd = (id: string, patch: Partial<Tile>) => setTiles(t => t.map(x => (x.id === id ? { ...x, ...patch } : x)))
  const state = () => JSON.stringify({ tiles, name, sl, picked })
  const flash = (m: string) => { setNote(m); setTimeout(() => setNote(''), 3500) }
  const save = () => { try { localStorage.setItem(STORE, state()); flash('Saved in this browser. The real page saves to your account.') } catch { flash('This browser blocked saving.') } }
  const share = async () => { try { await navigator.clipboard.writeText(`${window.location.origin}${window.location.pathname}?d=${btoa(state())}`); flash('Link copied. It carries the layout, slicers and chosen hitters.') } catch { flash('Could not copy the link.') } }
  const exportPng = async () => { if (!canvas.current) return; try { const url = await toPng(canvas.current, { pixelRatio: 2, backgroundColor: '#FAF8F3' }); const a = document.createElement('a'); a.href = url; a.download = `${name.replace(/\W+/g, '-').toLowerCase() || 'dashboard'}.png`; a.click() } catch { flash('The PNG could not be drawn.') } }
  const ctx = { vis, picked, toggle }
  const activeTile = tiles.find(t => t.id === active)

  return (
    <div style={{ background: C.cream, minHeight: '100vh', fontFamily: SANS, color: C.ink }}>
      <style>{`.db-grid{display:grid;grid-template-columns:minmax(0,1fr) 270px;gap:18px;align-items:start}.db-canvas{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}@media(max-width:1000px){.db-grid{grid-template-columns:1fr}.db-canvas{grid-template-columns:1fr}.db-canvas>*{grid-column:auto!important}}`}</style>
      <div style={{ maxWidth: 1800, margin: '0 auto', padding: '24px 32px 60px' }}>
        <div style={{ background: C.yellow, borderRadius: 6, padding: '8px 14px', fontSize: 13, fontWeight: 800, marginBottom: 18 }}>MOCKUP on real {season} data ({all.length} hitters, Savant wOBA and xwOBA). Only the hitter dataset is wired here; the others in the list are part of the build. Not linked anywhere.</div>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap', alignItems: 'flex-end', marginBottom: 14 }}>
          <div>
            <div style={kick}><XMark />Dashboard <span style={{ background: C.yellow, color: C.ink, borderRadius: 4, padding: '1px 6px', marginLeft: 6 }}>PRO</span></div>
            <input value={name} onChange={e => setName(e.target.value)} aria-label="Dashboard name" style={{ fontFamily: SANS, fontSize: 'clamp(26px,3.6vw,40px)', fontWeight: 800, letterSpacing: '-.02em', border: 0, borderBottom: `2px dashed ${C.line}`, background: 'transparent', color: C.ink, padding: '2px 0', width: 'min(640px,100%)' }} />
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            {note && <span style={{ fontSize: 12.5, color: '#B83A0E', fontWeight: 700 }}>{note}</span>}
            <button style={btn()} onClick={save}>Save</button><button style={btn()} onClick={share}>Share link</button><button style={btn(true)} onClick={exportPng}>Export PNG</button>
          </div>
        </div>

        <div style={{ ...card, display: 'flex', gap: 16, flexWrap: 'wrap', alignItems: 'center', marginBottom: 14 }}>
          <span style={kick}>Slicers</span>
          <label style={{ fontSize: 12.5, fontWeight: 800, color: C.mute }}>Dataset{' '}
            <select style={sel$} defaultValue="live" aria-label="Dataset">
              {DATASETS.map(g => <optgroup key={g.group} label={g.group}>{g.items.map((d, i) => <option key={d.label} value={d.live ? 'live' : g.group + i} disabled={!d.live}>{d.label}{d.live ? '' : ' (in the build)'}</option>)}</optgroup>)}
            </select>
          </label>
          <label style={{ fontSize: 12.5, fontWeight: 800, color: C.mute }}>Team{' '}<select style={sel$} value={sl.team} onChange={e => setSl({ ...sl, team: e.target.value })}><option value="all">All clubs</option>{teams.map(t => <option key={t}>{t}</option>)}</select></label>
          <span style={{ display: 'inline-flex', gap: 6, alignItems: 'center', fontSize: 12.5, fontWeight: 800, color: C.mute }}>Bats {['all', 'L', 'R', 'S'].map(s => <button key={s} style={btn(sl.stand === s)} onClick={() => setSl({ ...sl, stand: s })}>{s === 'all' ? 'All' : s}</button>)}</span>
          <label style={{ fontSize: 12.5, fontWeight: 800, color: C.mute, display: 'inline-flex', gap: 8, alignItems: 'center' }}>Min balls in play {sl.minBbe}<input type="range" min={150} max={500} step={25} value={sl.minBbe} onChange={e => setSl({ ...sl, minBbe: +e.target.value })} /></label>
          <span style={{ fontSize: 12.5, color: C.mute, marginLeft: 'auto' }}>{rows.length} hitters pass · {picked.length} chosen
            {picked.length > 0 && <> · <button style={{ ...btn(only), padding: '3px 9px' }} onClick={() => setOnly(!only)}>Only chosen</button> <button style={{ ...btn(), padding: '3px 9px' }} onClick={() => { setPicked([]); setOnly(false) }}>Clear</button></>}</span>
        </div>

        <div className="db-grid">
          <div ref={canvas} style={{ background: C.cream, padding: 2 }}>
            <div className="db-canvas">
              {tiles.map(t => (
                <div key={t.id} style={{ ...card, gridColumn: t.span === 2 ? 'span 2' : 'auto', outline: t.id === active ? `2px solid ${C.orange}` : 'none' }} onClick={() => setActive(t.id)}>
                  <TileHead t={t} upd={upd} remove={() => setTiles(x => x.filter(y => y.id !== t.id))} />
                  <Visual t={t} {...ctx} />
                </div>
              ))}
              {tiles.length === 0 && <div style={{ ...card, gridColumn: 'span 2', color: C.mute }}>No tiles yet. Use New tile in the fields pane.</div>}
            </div>
            <p style={{ fontSize: 12, color: C.mute, margin: '12px 0 0', lineHeight: 1.5 }}>Source: Baseball Savant {season} season leaderboards (wOBA, xwOBA, wOBAcon, xwOBAcon) and x9Lab batted-ball rows (Pull Air%, EV90). Red = high on the colour field, blue = low. Click any dot, bar or row to follow a hitter across every tile.</p>
          </div>

          <aside style={{ ...card, position: 'sticky', top: 12 }}>
            <div style={kick}>New tile</div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', margin: '8px 0 14px' }}>
              {KINDS.map(k => <button key={k.k} style={btn()} onClick={() => { const id = newId(); setTiles(t => [...t, { id, kind: k.k, x: 'pullAir', y: 'gapPA', color: 'ev90', span: k.k === 'scatter' || k.k === 'table' ? 2 : 1 }]); setActive(id) }}>+ {k.l}</button>)}
            </div>
            <div style={kick}>Fields</div>
            <p style={{ fontSize: 12, color: C.mute, margin: '4px 0 8px', lineHeight: 1.45 }}>{activeTile ? `Send a field to the outlined tile: X, Y or colour.` : 'Click a tile first.'}</p>
            {['Direction', 'Contact', 'All plate appearances', 'On contact', 'Sample'].map(g => (
              <div key={g} style={{ marginBottom: 8 }}>
                <div style={{ fontSize: 10.5, fontWeight: 800, color: C.faint, letterSpacing: '.1em', textTransform: 'uppercase' }}>{g}</div>
                {FIELDS.filter(f => f.group === g).map(f => (
                  <div key={f.k} style={{ display: 'flex', alignItems: 'center', gap: 4, padding: '4px 0', borderTop: `1px solid ${C.soft}`, fontSize: 12.5, fontWeight: 700 }}>
                    <span style={{ flex: 1 }}>{f.l}</span>
                    {(['x', 'y', 'color'] as const).map(ch => <button key={ch} disabled={!activeTile} title={`Use as ${ch === 'color' ? 'colour' : ch.toUpperCase()}`} onClick={() => activeTile && upd(activeTile.id, { [ch]: f.k } as Partial<Tile>)} style={{ ...btn(activeTile?.[ch] === f.k), padding: '1px 6px', fontSize: 10.5 }}>{ch === 'color' ? 'C' : ch.toUpperCase()}</button>)}
                  </div>
                ))}
              </div>
            ))}
          </aside>
        </div>
      </div>
    </div>
  )
}

function TileHead({ t, upd, remove }: { t: Tile; upd: (id: string, p: Partial<Tile>) => void; remove: () => void }) {
  const f = (k: string) => FD.get(k)?.l ?? k
  const title = t.kind === 'scatter' ? `${f(t.y)} by ${f(t.x)}` : t.kind === 'bars' ? `Top 15 on ${f(t.x)}` : t.kind === 'hist' ? `Range of ${f(t.x)}` : t.kind === 'kpi' ? `Average ${f(t.x)}` : `Hitters by ${f(t.x)}`
  const opts = (v: string, on: (k: string) => void, label: string) => <label style={{ fontSize: 11, fontWeight: 800, color: C.mute }}>{label}{' '}<select style={{ ...sel$, fontSize: 11.5, padding: '2px 4px' }} value={v} onChange={e => on(e.target.value)}>{FIELDS.map(x => <option key={x.k} value={x.k}>{x.l}</option>)}</select></label>
  return (
    <div style={{ marginBottom: 8 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'baseline' }}>
        <b style={{ fontSize: 15, fontWeight: 800 }}>{title}</b>
        <span style={{ display: 'inline-flex', gap: 4 }}>
          <button style={{ ...btn(), padding: '1px 7px', fontSize: 11 }} onClick={() => upd(t.id, { span: t.span === 2 ? 1 : 2 })}>{t.span === 2 ? 'Narrow' : 'Wide'}</button>
          <button style={{ ...btn(), padding: '1px 7px', fontSize: 11 }} aria-label="Remove tile" onClick={remove}>Remove</button>
        </span>
      </div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 6 }}>
        <select style={{ ...sel$, fontSize: 11.5, padding: '2px 4px' }} value={t.kind} onChange={e => upd(t.id, { kind: e.target.value as Kind })}>{KINDS.map(k => <option key={k.k} value={k.k}>{k.l}</option>)}</select>
        {opts(t.x, k => upd(t.id, { x: k }), t.kind === 'scatter' ? 'X' : 'Field')}
        {t.kind === 'scatter' && opts(t.y, k => upd(t.id, { y: k }), 'Y')}
        {t.kind !== 'kpi' && opts(t.color, k => upd(t.id, { color: k }), 'Colour')}
      </div>
    </div>
  )
}

type Ctx = { vis: Row[]; picked: number[]; toggle: (id: number) => void }

function Visual({ t, vis, picked, toggle }: { t: Tile } & Ctx) {
  const fx = FD.get(t.x)!, fy = FD.get(t.y)!, fc = FD.get(t.color)!
  const val = (r: Row, k: string) => r[k as keyof Row] as number
  const cLo = quant(vis.map(r => val(r, t.color)), 0.05), cHi = quant(vis.map(r => val(r, t.color)), 0.95), cMid = quant(vis.map(r => val(r, t.color)), 0.5)
  const col = (r: Row) => diverge((val(r, t.color) - cMid) / Math.max(1e-9, val(r, t.color) >= cMid ? cHi - cMid : cMid - cLo))
  const dim = picked.length > 0
  if (vis.length === 0) return <div style={{ color: C.mute, fontSize: 13, padding: '20px 0' }}>No hitters pass the slicers. Nothing is drawn.</div>

  if (t.kind === 'kpi') {
    const pool = picked.length ? vis.filter(r => picked.includes(r.id)) : vis
    const avg = pool.reduce((s, r) => s + val(r, t.x), 0) / pool.length
    return <div><div style={{ fontSize: 44, fontWeight: 800, letterSpacing: '-.02em' }}>{fx.f(avg)}</div><div style={{ fontSize: 12.5, color: C.mute }}>{picked.length ? `${pool.length} chosen hitters` : `${pool.length} hitters`} · league {fx.f(vis.reduce((s, r) => s + val(r, t.x), 0) / vis.length)}</div></div>
  }
  if (t.kind === 'scatter') {
    const W = 640, Ht = 320, L = 52, R = 14, T = 12, B = 40
    const xs = vis.map(r => val(r, t.x)), ys = vis.map(r => val(r, t.y))
    const pad = (a: number[]) => { const lo = Math.min(...a), hi = Math.max(...a), p = (hi - lo) * 0.05 || 0.01; return [lo - p, hi + p] }
    const [x0, x1] = pad(xs), [y0, y1] = pad(ys)
    const X = (v: number) => L + ((v - x0) / (x1 - x0)) * (W - L - R), Y = (v: number) => T + (1 - (v - y0) / (y1 - y0)) * (Ht - T - B)
    const ticks = (lo: number, hi: number) => [0, 1, 2, 3, 4].map(i => lo + ((hi - lo) * i) / 4)
    const named = vis.filter(r => picked.includes(r.id))
    return (
      <svg viewBox={`0 0 ${W} ${Ht}`} style={{ width: '100%', height: 'auto', display: 'block' }} role="img" aria-label={`${fy.l} against ${fx.l}`}>
        {ticks(y0, y1).map((v, i) => <g key={i}><line x1={L} x2={W - R} y1={Y(v)} y2={Y(v)} stroke={C.soft} /><text x={L - 6} y={Y(v) + 4} fontSize={11} textAnchor="end" fill={C.mute}>{fy.f(v)}</text></g>)}
        {ticks(x0, x1).map((v, i) => <text key={i} x={X(v)} y={Ht - B + 16} fontSize={11} textAnchor="middle" fill={C.mute}>{fx.f(v)}</text>)}
        <text x={(L + W - R) / 2} y={Ht - 6} fontSize={12} fontWeight={800} textAnchor="middle" fill={C.ink}>{fx.l}</text>
        <text transform={`translate(13 ${(T + Ht - B) / 2}) rotate(-90)`} fontSize={12} fontWeight={800} textAnchor="middle" fill={C.ink}>{fy.l}</text>
        {vis.map(r => { const on = picked.includes(r.id); return <circle key={r.id} cx={X(val(r, t.x))} cy={Y(val(r, t.y))} r={on ? 6.5 : 4} fill={col(r)} opacity={dim && !on ? 0.28 : 0.95} stroke={on ? C.ink : 'rgba(0,0,0,.3)'} strokeWidth={on ? 2 : 0.6} onClick={() => toggle(r.id)} style={{ cursor: 'pointer' }}><title>{`${r.name}: ${fx.l} ${fx.f(val(r, t.x))}, ${fy.l} ${fy.f(val(r, t.y))}`}</title></circle> })}
        {named.map(r => <text key={r.id} x={X(val(r, t.x)) + 9} y={Y(val(r, t.y)) - 8} fontSize={12} fontWeight={800} fill={C.ink} stroke="#fff" strokeWidth={3} paintOrder="stroke">{r.name}</text>)}
      </svg>
    )
  }
  if (t.kind === 'bars') {
    const top = [...vis].sort((a, b) => val(b, t.x) - val(a, t.x)).slice(0, 15)
    const mx = Math.max(...top.map(r => Math.abs(val(r, t.x)))) || 1
    return (
      <div>{top.map(r => { const on = picked.includes(r.id), v = val(r, t.x); return (
        <button key={r.id} onClick={() => toggle(r.id)} style={{ display: 'grid', gridTemplateColumns: '130px 1fr 54px', gap: 8, alignItems: 'center', width: '100%', border: 0, background: on ? C.soft : 'transparent', padding: '3px 4px', cursor: 'pointer', fontFamily: SANS, opacity: dim && !on ? 0.45 : 1, textAlign: 'left' }}>
          <span style={{ fontSize: 12.5, fontWeight: on ? 800 : 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.name}</span>
          <span style={{ background: C.soft, height: 12, borderRadius: 3 }}><span style={{ display: 'block', height: 12, borderRadius: 3, width: `${Math.max(2, (Math.abs(v) / mx) * 100)}%`, background: col(r) }} /></span>
          <span style={{ fontSize: 12.5, fontWeight: 800, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{fx.f(v)}</span>
        </button>) })}</div>
    )
  }
  if (t.kind === 'hist') {
    const xs = vis.map(r => val(r, t.x)), lo = Math.min(...xs), hi = Math.max(...xs), nb = 20, w = (hi - lo) / nb || 1
    const bins = Array.from({ length: nb }, () => ({ n: 0, p: 0 }))
    vis.forEach(r => { const b = Math.min(nb - 1, Math.floor((val(r, t.x) - lo) / w)); bins[b].n++; if (picked.includes(r.id)) bins[b].p++ })
    const mx = Math.max(...bins.map(b => b.n)), W = 420, Ht = 200, L = 28, B = 28, bw = (W - L - 6) / nb
    return (
      <svg viewBox={`0 0 ${W} ${Ht}`} style={{ width: '100%', height: 'auto', display: 'block' }} role="img" aria-label={`Histogram of ${fx.l}`}>
        {bins.map((b, i) => <g key={i}><rect x={L + i * bw + 1} y={Ht - B - (b.n / mx) * (Ht - B - 10)} width={bw - 2} height={(b.n / mx) * (Ht - B - 10)} fill={dim ? '#d9d4c8' : C.orange} /><rect x={L + i * bw + 1} y={Ht - B - (b.p / mx) * (Ht - B - 10)} width={bw - 2} height={(b.p / mx) * (Ht - B - 10)} fill={C.ink} /></g>)}
        <text x={L} y={Ht - 10} fontSize={11} fill={C.mute}>{fx.f(lo)}</text><text x={W - 6} y={Ht - 10} fontSize={11} textAnchor="end" fill={C.mute}>{fx.f(hi)}</text>
        <text x={W / 2} y={Ht - 10} fontSize={11} fontWeight={800} textAnchor="middle" fill={C.ink}>{fx.l}{dim ? ' · black = chosen hitters' : ''}</text>
        <text x={4} y={14} fontSize={11} fill={C.mute}>{mx}</text>
      </svg>
    )
  }
  const sorted = [...vis].sort((a, b) => val(b, t.x) - val(a, t.x)).slice(0, 12)
  const cols = Array.from(new Set([t.x, t.y, t.color]))
  return (
    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5 }}>
      <thead><tr style={{ textAlign: 'left', color: C.mute, fontSize: 11 }}><th style={{ padding: '3px 4px' }}>Hitter</th><th>Club</th>{cols.map(k => <th key={k} style={{ textAlign: 'right' }}>{FD.get(k)?.l}</th>)}</tr></thead>
      <tbody>{sorted.map(r => { const on = picked.includes(r.id); return (
        <tr key={r.id} onClick={() => toggle(r.id)} style={{ cursor: 'pointer', background: on ? C.soft : 'transparent', opacity: dim && !on ? 0.5 : 1, borderTop: `1px solid ${C.soft}` }}>
          <td style={{ padding: '4px', fontWeight: 800 }}>{r.name}</td><td>{r.team}</td>{cols.map(k => <td key={k} style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums', fontWeight: k === t.x ? 800 : 600 }}>{FD.get(k)!.f(val(r, k))}</td>)}
        </tr>) })}</tbody>
    </table>
  )
}
